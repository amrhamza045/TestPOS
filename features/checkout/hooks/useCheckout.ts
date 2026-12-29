/**
 * useCheckout
 *
 * Shared checkout + payment-method-change logic consumed by both
 * BasketContent (desktop sidebar) and Basket (mobile panel).
 *
 * Implements the full flow from the checkout spec:
 *  - startCheckout → creates platform draft order
 *  - cancelDraftOrder → returns to basket for editing
 *  - markPaymentProcessing → locks the order
 *  - completePayment → records payment, clears basket
 *  - cancelOrder → hard cancel after markPaymentProcessing
 *
 * Payment method change mid-checkout (spec 2.7):
 *  - Before "Pay" tapped: pure local state, no API calls
 *  - After markPaymentProcessing: cancelOrder → restart checkout
 *  - On cash tender back button: setStep('method'), no API call
 */

import { useState, useCallback, useMemo, useRef } from 'react';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { usePayment } from '../../payments/hooks/usePayment';
import { cashDrawerServiceFactory } from '../../hardware/services/drawer/CashDrawerServiceFactory';
import { PrinterServiceFactory } from '../../hardware/services/printer/PrinterServiceFactory';
import { customerDisplayServiceFactory } from '../../hardware/services/display/CustomerDisplayServiceFactory';
import { keyValueRepository } from '../../../shared/repositories/KeyValueRepository';
import { PaymentSelection } from '../components/CheckoutModal';
import { PaymentLine } from '../../orders-sync/services/order/order';
import { generateUUID } from '../../../shared/utils/uuid';
import { loyaltyService } from '../../customers/services/loyalty/LoyaltyService';
import { storeCreditService } from '../../customers/services/customer/StoreCreditService';
import { toCents, toDollars } from '../../../shared/utils/money';
import { giftCardService } from '../../payments/services/GiftCardService';
import { reverseRedemptionLines } from '../services/redemptionReversal';
import { CardVoider, isCardChargeLine, voidCardCharges } from '../services/cardChargeVoid';
import { normalizeGiftCardCode } from '../../payments/domain/tenders';
import { TenderLineInput, isGiftCardSaleLine, giftCardErrorKey } from '../domain/tenderLine';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { Alert } from 'react-native';
import { useLogger } from '../../../shared/hooks/useLogger';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { useManagerApproval } from '../../authentication/hooks/useManagerApproval';
import { useBasketState } from '../../basket/contexts/BasketStateProvider';
import { useBasketActions } from '../../basket/contexts/BasketActionsProvider';
import { useCheckoutContext } from '../contexts/CheckoutProvider';
import { posConfig } from '../../platform-clients/services/config/POSConfigService';
import { receiptConfigService } from '../../hardware/services/printer/ReceiptConfigService';
import { receiptPrintItemFields } from '../../hardware/domain/receiptDocument';
import { resolveReturnWindowDays } from '../../returns/domain/returnPolicy';

export type TenderShortcut = 'cash' | 'card' | 'method';

interface UseCheckoutOptions {
  platform?: ECommercePlatform;
  onSuccess?: (orderId: string) => void;
}

/** Loads the active payment service lazily, so the checkout module does not import it eagerly. */
async function loadPaymentVoider(): Promise<CardVoider> {
  return (await import('../../payments/services/PaymentService')).default;
}

export function useCheckout({ platform, onSuccess }: UseCheckoutOptions = {}) {
  const logger = useLogger('useCheckout');
  const currency = useCurrency();
  const { basketItems, total: basketTotal, subtotal: basketSubtotal, tax: basketTax, itemCount, basket } = useBasketState();
  const { clearBasket, applyCoupon: applyBasketCoupon } = useBasketActions();
  const {
    currentOrder,
    startCheckout,
    markPaymentProcessing,
    revertToDraft,
    recordPaymentAttempt,
    completePayment,
    cancelOrder,
    cancelDraftOrder,
  } = useCheckoutContext();

  // Once checkout has started, the order holds the authoritative amounts (including the tax the platform calculated).
  // Everything charged, tendered or displayed must use them, never the basket's pre-checkout figures.
  const total = currentOrder?.total ?? basketTotal;
  const subtotal = currentOrder?.subtotal ?? basketSubtotal;
  const tax = currentOrder?.tax ?? basketTax;

  const { processPayment, isTerminalConnected, getPaymentMode, getCurrentProvider } = usePayment();
  const { t } = useTranslate();
  const { requestApproval } = useManagerApproval();

  const [isProcessing, setIsProcessing] = useState(false);
  // Order whose failed card void the cashier has confirmed to leave for manual reversal
  const cardVoidConfirmRef = useRef<string | null>(null);
  const [checkoutVisible, setCheckoutVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The tender button that opened checkout — 'cash' jumps straight to tendering, 'card' pays immediately */
  const [initialTender, setInitialTender] = useState<'cash' | 'card' | null>(null);

  // ── Split tender state ───────────────────────────────────────────────
  const [splitMode, setSplitMode] = useState(false);
  const [paymentLines, setPaymentLines] = useState<PaymentLine[]>([]);
  const [splitCashTenderAmount, setSplitCashTenderAmount] = useState<number | null>(null);

  // ── Start checkout ────────────────────────────────────────────────────
  // The checkout UI opens immediately; the platform draft order is created in
  // parallel and the modal only enables payment actions once it is ready
  // (docs/specs/system/sales-screen-fast-path-ux.md §4.7).
  const handleStartCheckout = useCallback(
    async (tender: TenderShortcut = 'method') => {
      if (basketItems.length === 0) return;
      setError(null);
      setSplitMode(false);
      setPaymentLines([]);
      setSplitCashTenderAmount(null);
      setInitialTender(tender === 'method' ? null : tender);
      setCheckoutVisible(true);
      // Reopening an open order (modal was closed mid-checkout, or an
      // interrupted draft was resumed) reuses it — never create a second draft.
      if (currentOrder && (currentOrder.status === 'draft' || currentOrder.status === 'pending')) {
        // Rehydrate tender lines persisted before the interruption — card
        // lines carry their transaction ids, so resuming cannot re-charge
        // them (CHK-01).
        if (currentOrder.payments && currentOrder.payments.length > 0) {
          setPaymentLines(currentOrder.payments);
          setSplitMode(true);
        }
        return;
      }
      try {
        await startCheckout(platform);
      } catch (err) {
        setError((err as Error).message);
      }
    },
    [basketItems.length, startCheckout, platform, currentOrder]
  );

  // ── Coupon at checkout ───────────────────────────────────────────────
  // A coupon changes the total, so an open platform draft (which holds the
  // amounts it was created with) is replaced by a fresh one. Refused once any
  // tender has been taken, so money already collected is never re-priced.
  const applyCoupon = useCallback(
    async (code: string) => {
      if (paymentLines.length > 0) {
        throw new Error('pricing.coupon.errors.afterPayment');
      }
      if (currentOrder && currentOrder.status !== 'draft') {
        throw new Error('pricing.coupon.errors.locked');
      }
      await applyBasketCoupon(code);
      if (currentOrder?.status === 'draft') {
        await cancelDraftOrder();
        await startCheckout(platform);
      }
    },
    [paymentLines.length, currentOrder, applyBasketCoupon, cancelDraftOrder, startCheckout, platform]
  );

  // ── Cancel draft — return to basket for editing ──────────────────────
  // Called when cashier closes CheckoutModal before paying.
  // Card charges are voided first. If a void fails, the checkout stays open and the cashier
  // must cancel again to confirm that the charge is to be left for manual reversal.
  const handleCancelCheckout = useCallback(async () => {
    if (!currentOrder) {
      setCheckoutVisible(false);
      return;
    }

    const cardLines = paymentLines.filter(isCardChargeLine);
    if (cardLines.length > 0) {
      const failedVoids = await voidCardCharges(cardLines, await loadPaymentVoider());
      const voided = cardLines.filter(l => !failedVoids.includes(l.transactionId as string));
      if (voided.length > 0) {
        setPaymentLines(prev => prev.filter(p => !voided.some(v => v.id === p.id)));
      }
      if (failedVoids.length > 0) {
        if (cardVoidConfirmRef.current !== currentOrder.id) {
          cardVoidConfirmRef.current = currentOrder.id;
          logger.warn(`Cancel blocked: ${failedVoids.length} card void(s) failed`);
          setError(t('payment.cardVoid.confirmCancel', { ids: failedVoids.join(', ') }));
          return;
        }
        logger.warn(`Cashier confirmed cancel with ${failedVoids.length} card charge(s) left for manual reversal`);
      }
      cardVoidConfirmRef.current = null;
    }

    setCheckoutVisible(false);

    // Points, store credit and gift card money taken for this sale go back to the customer.
    // A failed reversal is kept for the cashier to see, not silently dropped.
    const failures = await reverseRedemptionLines(paymentLines.filter(l => !isCardChargeLine(l)));
    if (failures.length > 0) {
      logger.warn(`Checkout cancelled with ${failures.length} balance reversal(s) failing`);
      setError(t('payment.redemption.reversalFailed'));
    }
    setPaymentLines([]);

    try {
      if (currentOrder.status === 'draft') {
        // Soft cancel: delete draft, basket stays intact
        await cancelDraftOrder();
      } else if (currentOrder.status === 'processing') {
        // Hard cancel: payment was initiated, order must be cancelled
        await cancelOrder(currentOrder.id);
      }
      // 'pending' (offline fallback) — just close, no platform call needed
    } catch (err) {
      setError((err as Error).message);
    }
  }, [currentOrder, cancelDraftOrder, cancelOrder, paymentLines, logger, t]);

  // ── Gift cards sold in this sale ─────────────────────────────────────
  // A gift-card line on the basket becomes real cards only once the sale is paid,
  // so an abandoned sale never creates a card. The codes are shown to the cashier once.
  const issueGiftCards = useCallback(
    async (items: typeof basketItems) => {
      const codes: string[] = [];
      try {
        for (const item of items) {
          if (!isGiftCardSaleLine(item)) continue;
          for (let i = 0; i < item.quantity; i++) {
            codes.push(await giftCardService.issue(toCents(item.price), basket?.customerEmail ?? null));
          }
        }
      } catch (err) {
        logger.error({ message: 'Gift card issue failed after payment' }, err instanceof Error ? err : new Error(String(err)));
        Alert.alert(t('payment.giftCard.errors.issueFailed'), t(giftCardErrorKey((err as { code?: string }).code)));
        return;
      }
      if (codes.length > 0) {
        Alert.alert(t('payment.giftCard.issuedTitle'), t('payment.giftCard.issuedBody', { codes: codes.join('\n') }));
      }
    },
    [basket?.customerEmail, logger, t]
  );

  // ── Split tender helpers ─────────────────────────────────────────────
  const addPaymentLine = useCallback(
    async (line: TenderLineInput) => {
      if (!currentOrder) return;

      // For card/terminal in split mode, process payment first
      if (line.method === 'card' || line.method === 'card_terminal') {
        setIsProcessing(true);
        try {
          const response = await processPayment({
            amount: line.amount,
            reference: `ORDER-${currentOrder.id}-SPLIT-${paymentLines.length + 1}`,
            currency: currency.code,
            orderId: currentOrder.id,
            itemCount,
          });

          if (!response.success) {
            // An unknown outcome means the charge may already exist — persist
            // the attempt id so recovery can verify before any retry (CHK-01).
            if (response.outcome === 'unknown' && response.transactionId) {
              await recordPaymentAttempt(currentOrder.id, { transactionId: response.transactionId }).catch(() => {});
            }
            setError(
              response.outcome === 'unknown'
                ? 'Card payment outcome unknown — verify the charge before adding this tender again'
                : response.errorMessage || 'Card payment failed'
            );
            return;
          }

          // Add the successful card payment line
          const full: PaymentLine = {
            ...line,
            id: generateUUID(),
            processedAt: Date.now(),
            transactionId: response.transactionId,
            cardBrand: response.cardBrand,
            last4: response.last4,
          };
          const next = [...paymentLines, full];
          setPaymentLines(next);
          // Persist the charged line immediately — hook state alone would
          // lose the charge evidence on crash (CHK-01).
          await recordPaymentAttempt(currentOrder.id, { paymentLines: next }).catch(() => {});
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setIsProcessing(false);
        }
      } else if (line.method === 'cash') {
        // For cash in split mode, store the amount and let CheckoutModal handle tendering
        setSplitCashTenderAmount(line.amount);
      } else if (line.method === 'loyalty') {
        // Redeem loyalty points
        if (!basket?.customerEmail) {
          setError('Customer email required for loyalty redemption');
          return;
        }
        setIsProcessing(true);
        try {
          // Dollars → points at the store's redeem rate, rounded down so the points never overspend.
          const points = await loyaltyService.pointsForCents(toCents(line.amount));
          if (points <= 0) throw new Error('Insufficient loyalty points balance');
          const result = await loyaltyService.redeemPoints(basket.customerEmail, currentOrder.id, points);
          const full: PaymentLine = {
            method: 'loyalty',
            amount: result.discountDollars,
            id: generateUUID(),
            processedAt: Date.now(),
            note: `Loyalty redemption: ${result.transactionId}`,
          };
          const next = [...paymentLines, full];
          setPaymentLines(next);
          // The balance is already debited: persist the line now so a crash cannot lose it.
          await recordPaymentAttempt(currentOrder.id, { paymentLines: next }).catch(() => {});
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setIsProcessing(false);
        }
      } else if (line.method === 'store_credit') {
        // Redeem store credit
        if (!basket?.customerEmail) {
          setError('Customer email required for store credit redemption');
          return;
        }
        setIsProcessing(true);
        try {
          const result = await storeCreditService.redeem(basket.customerEmail, currentOrder.id, toCents(line.amount));
          const full: PaymentLine = {
            method: 'store_credit',
            amount: result.discountDollars,
            id: generateUUID(),
            processedAt: Date.now(),
            note: `Store credit redemption: ${result.entryId}`,
          };
          const next = [...paymentLines, full];
          setPaymentLines(next);
          // The balance is already debited: persist the line now so a crash cannot lose it.
          await recordPaymentAttempt(currentOrder.id, { paymentLines: next }).catch(() => {});
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setIsProcessing(false);
        }
      } else if (line.method === 'gift_card') {
        // Redeem a gift card for up to the amount asked. The code is used once and never stored on the order.
        if (!line.giftCardCode) {
          setError(t('payment.giftCard.errors.codeRequired'));
          return;
        }
        setIsProcessing(true);
        try {
          const result = await giftCardService.redeem(normalizeGiftCardCode(line.giftCardCode), toCents(line.amount), currentOrder.id);
          const full: PaymentLine = {
            method: 'gift_card',
            amount: toDollars(result.appliedCents),
            id: generateUUID(),
            processedAt: Date.now(),
            note: `Gift card redemption: ${result.entryId}`,
          };
          const next = [...paymentLines, full];
          setPaymentLines(next);
          // The balance is already debited: persist the line now so a crash cannot lose it.
          await recordPaymentAttempt(currentOrder.id, { paymentLines: next }).catch(() => {});
        } catch (err) {
          setError(t(giftCardErrorKey((err as { code?: string }).code)));
        } finally {
          setIsProcessing(false);
        }
      } else {
        // Other methods — add directly
        const full: PaymentLine = { ...line, id: generateUUID(), processedAt: Date.now() };
        const next = [...paymentLines, full];
        setPaymentLines(next);
        // Persist at once, so a crash keeps the reference and proof photo for this line
        await recordPaymentAttempt(currentOrder.id, { paymentLines: next }).catch(() => {});
      }
    },
    [currentOrder, processPayment, itemCount, basket?.customerEmail, currency.code, paymentLines, recordPaymentAttempt, t]
  );

  const confirmSplitCashPayment = useCallback(
    (tenderedAmount: number) => {
      if (splitCashTenderAmount === null) return;
      const full: PaymentLine = {
        method: 'cash',
        amount: splitCashTenderAmount,
        id: generateUUID(),
        processedAt: Date.now(),
        note: `Tendered: ${tenderedAmount.toFixed(2)}`,
      };
      setPaymentLines(prev => [...prev, full]);
      setSplitCashTenderAmount(null);
    },
    [splitCashTenderAmount]
  );

  const removePaymentLine = useCallback(
    async (lineId: string) => {
      const line = paymentLines.find(p => p.id === lineId);
      if (!line) return;

      // Spec 2.1.9: a card charge is voided before its line is removed. If the void fails the
      // charge still exists, so the line stays and the cashier is told to reverse it on the terminal.
      if (isCardChargeLine(line)) {
        const failed = await voidCardCharges([line], await loadPaymentVoider());
        if (failed.length > 0) {
          logger.warn(`Failed to void transaction ${line.transactionId}`);
          setError(t('payment.cardVoid.removeFailed', { id: line.transactionId }));
          return;
        }
      }

      // Put back any points, store credit or gift card money this line took
      const reversalFailures = await reverseRedemptionLines([line]);
      if (reversalFailures.length > 0) {
        logger.warn('Failed to reverse a removed payment line');
        setError(t('payment.redemption.reversalFailed'));
      }

      const next = paymentLines.filter(p => p.id !== lineId);
      setPaymentLines(next);
      if (currentOrder) {
        recordPaymentAttempt(currentOrder.id, { paymentLines: next }).catch(() => {});
      }
    },
    [paymentLines, logger, currentOrder, recordPaymentAttempt, t]
  );

  const remainingDue = useMemo(() => {
    const collected = paymentLines.filter(p => p.amount > 0).reduce((s, p) => s + p.amount, 0);
    return Math.max(0, total - collected);
  }, [paymentLines, total]);

  const handleCompleteSplit = useCallback(async () => {
    if (!currentOrder || remainingDue > 0.01) return;
    setIsProcessing(true);
    setError(null);
    try {
      await markPaymentProcessing(currentOrder.id);
      const primaryLine = paymentLines.find(p => p.amount > 0);
      const result = await completePayment(currentOrder.id, primaryLine?.method ?? 'other', primaryLine?.transactionId, paymentLines);
      if (result.success) {
        await issueGiftCards(basketItems);
        if (result.openDrawer) {
          cashDrawerServiceFactory
            .getService()
            .open()
            .catch(() => {});
        }

        customerDisplayServiceFactory
          .getService()
          .showThankYou()
          .catch(() => {});

        // Auto-print receipt for split tender
        try {
          const printerSettings = await keyValueRepository.getObject<{ printReceipts?: boolean }>('printerSettings');
          const printerFactory = PrinterServiceFactory.getInstance();
          if (printerSettings?.printReceipts !== false && printerFactory.isConnectedToPrinter()) {
            const order = currentOrder;
            if (order) {
              printerFactory
                .printReceipt({
                  orderId: order.id,
                  fiscalNumber: result.fiscalNumber,
                  fiscalQr: result.fiscalQr,
                  items: order.items.map(i => ({
                    name: i.name,
                    quantity: i.quantity,
                    price: i.price,
                    ...receiptPrintItemFields(i, posConfig.values.currencySymbol, receiptConfigService.getConfig().language),
                  })),
                  subtotal,
                  tax,
                  total,
                  paymentMethod: 'split',
                  paymentLines: paymentLines.map(p => ({
                    method: p.method,
                    amount: p.amount,
                    cardBrand: p.cardBrand,
                    last4: p.last4,
                  })),
                  date: new Date(),
                  cashierName: order.cashierName ?? 'Cashier',
                  customerName: order.customerName,
                  saleMode: order.saleMode,
                  returnWindowDays: resolveReturnWindowDays(posConfig.values.returnWindowDays),
                })
                .catch(() => {});
            }
          }
        } catch (err) {
          // Receipt printing is best-effort
          logger.error(err instanceof Error ? err.message : String(err));
        }

        await clearBasket().catch(() => {});
        setSplitMode(false);
        setPaymentLines([]);
        setCheckoutVisible(false);
        onSuccess?.(result.orderId);
      } else {
        // paymentRecorded — the charge is durably 'paid' (e.g. strict-fiscal
        // rejection); reverting to draft would make a paid sale retryable.
        if (!result.paymentRecorded && currentOrder.status === 'processing') {
          await revertToDraft(currentOrder.id).catch(() => {});
        }
        setError(result.error ?? 'Payment failed — try again or choose another method');
      }
    } catch (err) {
      if (currentOrder.status === 'processing') {
        await revertToDraft(currentOrder.id).catch(() => {});
      }
      setError((err as Error).message);
    } finally {
      setIsProcessing(false);
    }
  }, [
    currentOrder,
    basketItems,
    issueGiftCards,
    remainingDue,
    paymentLines,
    markPaymentProcessing,
    completePayment,
    revertToDraft,
    onSuccess,
    clearBasket,
    subtotal,
    tax,
    total,
    logger,
  ]);

  // ── Process payment ──────────────────────────────────────────────────
  const handlePayment = useCallback(
    async (selection: PaymentSelection) => {
      if (!currentOrder) return;

      setIsProcessing(true);
      setError(null);
      try {
        // Manager approval only applies when a threshold has been configured; there is no built-in default
        const highValueThreshold = posConfig.values.checkoutHighValueThreshold;

        if (typeof highValueThreshold === 'number' && highValueThreshold > 0 && total >= highValueThreshold) {
          logger.info(`High-value transaction detected (${total} >= ${highValueThreshold}), requesting manager approval`);
          const approved = await requestApproval('order:high_value');
          if (!approved) {
            setError('Manager approval required for high-value transactions');
            setIsProcessing(false);
            return;
          }
        }

        await markPaymentProcessing(currentOrder.id);

        // Show payment screen on customer display
        customerDisplayServiceFactory
          .getService()
          .showPayment(total, currency.code)
          .catch(() => {});

        let transactionId: string | undefined;

        // Card / terminal: go through PaymentService first
        if (selection.method === 'card' || selection.method === 'terminal') {
          const response = await processPayment({
            amount: total,
            // Stable per-order reference — a retry reuses the same attempt
            // key so provider-side dedupe can recognise it (CHK-01).
            reference: `ORDER-${currentOrder.id}`,
            currency: currency.code,
            orderId: currentOrder.id,
            itemCount,
            onPaymentAttempt: id => {
              recordPaymentAttempt(currentOrder.id, { transactionId: id }).catch(() => {});
            },
          });

          if (!response.success) {
            // Persist whatever attempt id came back — it is the only link to
            // a possibly-live charge at the processor (CHK-01).
            if (response.transactionId) {
              await recordPaymentAttempt(currentOrder.id, { transactionId: response.transactionId }).catch(() => {});
            }

            if (response.outcome === 'unknown') {
              // The charge may already exist — keep the order 'processing'
              // for interruption recovery; retrying could double-charge.
              setError(response.errorMessage || 'Payment outcome is unknown — the charge may have succeeded. Verify it before retrying.');
              return;
            }

            // Confirmed decline — keep the order alive and return it to
            // 'draft' so the cashier can retry or pick another tender (spec §4.7)
            await revertToDraft(currentOrder.id);
            setInitialTender(null);
            setError(response.errorMessage || 'Payment failed — try again or choose another method');
            return;
          }

          transactionId = response.transactionId;
        }

        const paymentMethod = selection.method === 'terminal' ? 'card_terminal' : selection.method;
        const result = await completePayment(currentOrder.id, paymentMethod, transactionId);

        if (result.success) {
          await issueGiftCards(basketItems);
          if (result.openDrawer) {
            cashDrawerServiceFactory
              .getService()
              .open()
              .catch(() => {});
          }

          // Show thank-you on customer display
          customerDisplayServiceFactory
            .getService()
            .showThankYou()
            .catch(() => {});

          // Auto-print receipt if printer is connected and printReceipts is enabled
          try {
            const printerSettings = await keyValueRepository.getObject<{ printReceipts?: boolean }>('printerSettings');
            const printerFactory = PrinterServiceFactory.getInstance();
            if (printerSettings?.printReceipts !== false && printerFactory.isConnectedToPrinter()) {
              const order = currentOrder;
              if (order) {
                printerFactory
                  .printReceipt({
                    orderId: order.id,
                    fiscalNumber: result.fiscalNumber,
                    fiscalQr: result.fiscalQr,
                    items: order.items.map(i => ({
                      name: i.name,
                      quantity: i.quantity,
                      price: i.price,
                      ...receiptPrintItemFields(i, posConfig.values.currencySymbol, receiptConfigService.getConfig().language),
                    })),
                    subtotal,
                    tax,
                    total,
                    paymentMethod: paymentMethod,
                    date: new Date(),
                    cashierName: order.cashierName ?? 'Cashier',
                    customerName: order.customerName,
                    saleMode: order.saleMode,
                    returnWindowDays: resolveReturnWindowDays(posConfig.values.returnWindowDays),
                  })
                  .catch(() => {});
              }
            }
          } catch {
            // Receipt printing is best-effort — never block the success path
          }

          await clearBasket().catch(() => {});
          setCheckoutVisible(false);
          onSuccess?.(result.orderId);
        } else {
          // The durable record failed. For card tenders the charge may already
          // exist — keep 'processing' for recovery rather than making it
          // retryable (CHK-01). Non-card tenders can safely return to draft,
          // unless the payment itself was already recorded (F04 strict fiscal).
          if (
            !result.paymentRecorded &&
            currentOrder.status === 'processing' &&
            selection.method !== 'card' &&
            selection.method !== 'terminal'
          ) {
            await revertToDraft(currentOrder.id).catch(() => {});
          }
          setError(result.error || 'Payment failed — try again or choose another method');
        }
      } catch (err) {
        // A thrown error mid-payment is an unknown outcome — the processor may
        // have been reached. For card tenders keep the order 'processing' for
        // recovery; cash-style tenders carry no external charge, so they can
        // safely return to draft (CHK-01).
        if (currentOrder.status === 'processing' && selection.method !== 'card' && selection.method !== 'terminal') {
          await revertToDraft(currentOrder.id).catch(() => {});
        }
        setError(
          selection.method === 'card' || selection.method === 'terminal'
            ? 'Payment outcome is unknown — the charge may have succeeded. Verify it before retrying.'
            : (err as Error).message
        );
      } finally {
        setIsProcessing(false);
      }
    },
    [
      currentOrder,
      basketItems,
      issueGiftCards,
      markPaymentProcessing,
      processPayment,
      completePayment,
      clearBasket,
      revertToDraft,
      recordPaymentAttempt,
      total,
      tax,
      itemCount,
      subtotal,
      onSuccess,
      logger,
      requestApproval,
      currency.code,
    ]
  );

  return {
    // State
    isProcessing,
    checkoutVisible,
    error,
    currentOrder,
    // Totals (from basket context — updated by draft order)
    total,
    subtotal,
    tax,
    itemCount,
    /** The tender button that opened checkout — consumed by CheckoutModal */
    initialTender,
    /** Draft order still being created on the platform — payment actions stay disabled */
    isDraftPending: checkoutVisible && !currentOrder,
    // Terminal
    terminalConnected: isTerminalConnected(),
    // Payment mode — drives which options CheckoutModal shows
    paymentMode: getPaymentMode(),
    activeProvider: getCurrentProvider(),
    // Actions
    handleStartCheckout,
    handleCancelCheckout,
    /** Apply a coupon at checkout; throws the refusal so the form can show it. */
    applyCoupon,
    /** The coupon code currently applied to the basket, if any. */
    couponCode: basket?.discountCode,
    handlePayment,
    clearError: () => setError(null),
    // Split tender
    splitMode,
    setSplitMode,
    paymentLines,
    addPaymentLine,
    removePaymentLine,
    remainingDue,
    handleCompleteSplit,
    splitCashTenderAmount,
    confirmSplitCashPayment,
  };
}
