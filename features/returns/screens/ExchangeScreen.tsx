import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useNavigation, useRoute, RouteProp, useIsFocused } from '@react-navigation/native';
import { lightColors, spacing, typography, borderRadius } from '../../../shared/utils/theme';
import { formatMoney, toCents, toDollars } from '../../../shared/utils/money';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { useAuthContext } from '../../authentication/contexts/AuthProvider';
import { useManagerApproval } from '../../authentication/hooks/useManagerApproval';
import { useActivePlatform } from '../../platform-clients/hooks/useActivePlatform';
import { useProductsForDisplay } from '../../catalogue/hooks/useProducts';
import { ReturnService } from '../services/refunds/RefundService';
import { ExchangeService, ExchangeSession, ReturnLineInput } from '../services/exchange/ExchangeService';
import { PaymentMethod } from '../../orders-sync/services/order/order';
import { BasketServiceFactory } from '../../basket/services/BasketServiceFactory';
import { generateUUID } from '../../../shared/utils/uuid';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { LineSwapModal } from '../../basket/components/LineSwapModal';
import type { SwapTarget } from '../../apparel/domain/lineSwap';
import type { PolicyOverride } from '../services/refunds/RefundService';
import { buildSwapReturnLine } from '../domain/exchangeSwap';
import { buildExchangeReceipt } from '../domain/exchangeReceipt';
import { exchangeLineTaxFields } from '../domain/exchangeTax';
import { PrinterServiceFactory } from '../../hardware/services/printer/PrinterServiceFactory';
import { ExchangeRestockChooser } from '../components/ExchangeRestockChooser';
import { PolicyOverridePanel } from '../components/PolicyOverridePanel';
import type { MoreStackParamList } from '../../../app/navigation/types';
import { ExchangeStepIndicator, ExchangeStep } from '../components/ExchangeStepIndicator';
import { ExchangeReturnItemsStep, ReturnableItem } from '../components/ExchangeReturnItemsStep';
import { ExchangeAddItemsStep, ExchangeProductInput } from '../components/ExchangeAddItemsStep';
import { ExchangeSettleStep } from '../components/ExchangeSettleStep';

type ExchangeScreenRouteProp = RouteProp<MoreStackParamList, 'Exchange'>;

type ReturnQty = Record<string, number>;

const ExchangeScreen: React.FC = () => {
  const navigation = useNavigation();
  const route = useRoute<ExchangeScreenRouteProp>();
  const currency = useCurrency();
  const { user } = useAuthContext();

  const orderId = route.params?.orderId ?? '';
  const { requestApprovalDetailed } = useManagerApproval();

  // Catalogue products for the exchange add-items step — the same display
  // products the sale grid uses, resolved for the active platform.
  const isFocused = useIsFocused();
  const { platform: activePlatform, isResolved: isPlatformResolved } = useActivePlatform(undefined, isFocused);
  const { products: catalogueProducts, isLoading: isLoadingProducts } = useProductsForDisplay(
    isPlatformResolved ? (activePlatform ?? null) : null,
    null
  );
  const exchangeProducts = useMemo(
    () =>
      catalogueProducts.flatMap(p => {
        if (p.variants && p.variants.length > 1) {
          return p.variants
            .filter(v => v.isAvailable)
            .map(v => ({
              id: p.id,
              name: `${p.name} — ${v.title}`,
              price: v.price,
              variantId: v.id,
              sku: v.sku || p.sku,
              taxProfileId: p.taxProfileId,
            }));
        }
        return [
          {
            id: p.id,
            name: p.name,
            price: p.price,
            variantId: p.variantId,
            sku: p.sku,
            taxProfileId: p.taxProfileId,
          },
        ];
      }),
    [catalogueProducts]
  );

  const [step, setStep] = useState<ExchangeStep>('select_returns');
  const [returnableItems, setReturnableItems] = useState<ReturnableItem[]>([]);
  const [returnQtys, setReturnQtys] = useState<ReturnQty>({});
  const [session, setSession] = useState<ExchangeSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useTranslate();
  // Two-tap swap: the sold line being swapped (tap 1 opens the size/colour grid, tap 2 picks a cell)
  const [swapSource, setSwapSource] = useState<ReturnableItem | null>(null);
  // Returned lines the return policy blocked on the last attempt; a manager override is offered
  const [policyBlockedIds, setPolicyBlockedIds] = useState<string[]>([]);

  // Settle step state
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('cash');
  const [settleAmountStr, setSettleAmountStr] = useState('');

  // Load returnable items on mount
  useEffect(() => {
    if (!orderId) {
      setError('No order ID provided');
      setIsLoading(false);
      return;
    }

    const load = async () => {
      try {
        const items = await ReturnService.getInstance().getReturnableItems(orderId);
        setReturnableItems(items);
        const initial: ReturnQty = {};
        items.forEach(i => {
          initial[i.orderItemId] = 0;
        });
        setReturnQtys(initial);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load order items');
      } finally {
        setIsLoading(false);
      }
    };

    load();
  }, [orderId]);

  const getExchangeService = useCallback(async (): Promise<ExchangeService> => {
    const container = await BasketServiceFactory.getInstance().getServices();
    return ExchangeService.getInstance(ReturnService.getInstance(), container.checkoutService);
  }, []);

  // ── Step 1: Select return items ──────────────────────────────────────

  const handleReturnQtyChange = useCallback(
    (orderItemId: string, delta: number) => {
      setReturnQtys(prev => {
        const item = returnableItems.find(i => i.orderItemId === orderItemId);
        if (!item) return prev;
        const current = prev[orderItemId] ?? 0;
        const next = Math.max(0, Math.min(item.returnableQuantity, current + delta));
        return { ...prev, [orderItemId]: next };
      });
    },
    [returnableItems]
  );

  const handleNextFromReturns = useCallback(async () => {
    const selectedItems: ReturnLineInput[] = returnableItems
      .filter(i => (returnQtys[i.orderItemId] ?? 0) > 0)
      .map(i => {
        const quantity = returnQtys[i.orderItemId];
        return {
          orderItemId: i.orderItemId,
          productId: i.productId,
          variantId: i.variantId ?? undefined,
          productName: i.name,
          quantity,
          price: i.price,
          // The exchange credit is what was actually paid for the returned
          // share of the line — discount and tax allocated (RET-03).
          refundAmount: toDollars(Math.round((toCents(i.refundableAmount) * quantity) / i.returnableQuantity)),
        };
      });

    if (selectedItems.length === 0) {
      setError('Select at least one item to return');
      return;
    }

    setError(null);
    const svc = await getExchangeService();
    const newSession = svc.createSession(orderId, selectedItems);
    setSession(newSession);
    setStep('add_items');
  }, [returnableItems, returnQtys, orderId, getExchangeService]);

  // ── Step 2: Add new items ────────────────────────────────────────────

  /** Tax on new exchange lines follows the basket rule, so the price difference includes tax. */
  const exchangeTax = async (taxProfileId?: string): Promise<{ taxable: boolean; taxRate?: number }> => {
    const { resolveOfflineTaxRate } = await import('../../platform-clients/services/tax/OfflineTaxResolver');
    return exchangeLineTaxFields(await resolveOfflineTaxRate(taxProfileId));
  };

  const handleAddProduct = useCallback(
    async (product: ExchangeProductInput) => {
      if (!session) return;
      const svc = await getExchangeService();
      const item = {
        id: generateUUID(),
        productId: product.id,
        variantId: product.variantId,
        sku: product.sku,
        name: product.name,
        price: product.price,
        quantity: 1,
        ...(await exchangeTax(product.taxProfileId)),
      };
      setSession(svc.addItem(session, item));
    },
    [session, getExchangeService]
  );

  /** Tap 2 of the two-tap swap: one unit goes back and the chosen size/colour is taken, in a new exchange. */
  const handleSwapTarget = useCallback(
    async (source: ReturnableItem, target: SwapTarget) => {
      const svc = await getExchangeService();
      const returnLine = buildSwapReturnLine(source);
      // The swap keeps the same product, so it uses that product's tax profile
      const taxProfileId = catalogueProducts.find(p => p.id === source.productId)?.taxProfileId;
      const replacement = {
        id: generateUUID(),
        productId: source.productId,
        variantId: target.variantId,
        sku: target.sku,
        name: source.name,
        price: target.price,
        quantity: 1,
        ...(await exchangeTax(taxProfileId)),
      };
      setSession(svc.addItem(svc.createSession(orderId ?? '', [returnLine]), replacement));
      setPolicyBlockedIds([]);
      setStep('settle');
    },
    [getExchangeService, orderId, catalogueProducts]
  );

  const handleSetRestock = useCallback(
    async (index: number, restock: boolean) => {
      if (!session) return;
      const svc = await getExchangeService();
      setSession(svc.setReturnRestock(session, index, restock));
    },
    [session, getExchangeService]
  );

  const handleRemoveNewItem = useCallback(
    async (itemId: string) => {
      if (!session) return;
      const svc = await getExchangeService();
      setSession(svc.removeItem(session, itemId));
    },
    [session, getExchangeService]
  );

  const handleNextFromItems = useCallback(() => {
    setError(null);
    setStep('settle');
  }, []);

  // ── Step 3: Settle ───────────────────────────────────────────────────

  const handleAddPayment = useCallback(async () => {
    if (!session) return;
    const amount = parseFloat(settleAmountStr);
    if (isNaN(amount) || amount <= 0) {
      setError('Enter a valid amount');
      return;
    }
    const remaining = session.remainingDue;
    if (amount > remaining + 0.001) {
      setError(`Amount exceeds remaining due (${formatMoney(remaining, currency.code)})`);
      return;
    }
    setError(null);
    const svc = await getExchangeService();
    setSession(svc.addPayment(session, { method: settleMethod, amount }));
    setSettleAmountStr('');
  }, [session, settleAmountStr, settleMethod, currency.code, getExchangeService]);

  const handleRemovePayment = useCallback(
    async (paymentId: string) => {
      if (!session) return;
      const svc = await getExchangeService();
      setSession(svc.removePayment(session, paymentId));
    },
    [session, getExchangeService]
  );

  /** Prints the exchange receipt: returned units as credits, new items at tax-inclusive prices. */
  const printExchangeReceipt = async (sess: ExchangeSession) => {
    const printer = PrinterServiceFactory.getInstance();
    if (!printer.isConnectedToPrinter()) {
      Alert.alert(t('returns.exchange.noPrinter'));
      return;
    }
    const receipt = buildExchangeReceipt(sess, {
      cashierName: user?.username ?? 'Unknown',
      date: new Date(),
      currencySymbol: currency.symbol,
    });
    const ok = await printer.printReceipt(receipt);
    if (!ok) Alert.alert(t('returns.exchange.printFailed'));
  };

  /** Settles the exchange. Runs the restock check, the exchange approval, then the return policy. */
  const submitExchange = async (policyOverride?: PolicyOverride) => {
    if (!session) return;
    if (Math.abs(session.remainingDue) > 0.01) {
      setError('Exchange is not fully settled');
      return;
    }
    if (session.returnItems.some(i => typeof i.restock !== 'boolean')) {
      setError(t('returns.restock.required'));
      return;
    }

    setIsProcessing(true);
    setError(null);
    try {
      // 'exchange:process' defaults to manager — cashiers get the approval
      // modal; the approver's id is passed on so the service can re-verify
      // it at the boundary (RET-02).
      const approval = await requestApprovalDetailed('exchange:process');
      if (!approval.approved) {
        setError('Exchange requires manager approval');
        return;
      }

      const svc = await getExchangeService();
      const completed = session;
      const result = await svc.confirm(completed, user?.id, user?.username, {
        approvedByUserId: approval.approvingUserId,
        policyOverride,
      });
      if (result.success) {
        setPolicyBlockedIds([]);
        Alert.alert(
          'Exchange Complete',
          `Exchange completed successfully.${result.newOrderId ? `\nNew order: #${result.newOrderId.slice(-8)}` : ''}${result.creditOwed ? (result.cashRefundRecorded === false ? `\nCash refund owed (record manually): ${formatMoney(result.creditOwed, currency.code)}` : `\nCash refund recorded: ${formatMoney(result.creditOwed, currency.code)}`) : ''}`,
          [
            { text: t('returns.exchange.printReceipt'), onPress: () => void printExchangeReceipt(completed) },
            { text: 'OK', onPress: () => navigation.goBack() },
          ]
        );
      } else if (result.errorCode === 'policy_blocked') {
        setPolicyBlockedIds(result.blockedOrderItemIds ?? []);
        setError(result.error ?? 'Exchange blocked by return policy');
      } else {
        setError(result.error ?? 'Exchange failed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Exchange failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCompleteExchange = () => submitExchange();

  /** A manager approves the policy override with a reason; the service re-checks both. */
  const handleOverrideExchange = async (reason: string) => {
    const approval = await requestApprovalDetailed('return:override');
    const approver = approval.approvingUserId ?? user?.id;
    if (!approval.approved || !approver) {
      setError(t('returns.policy.overrideDenied'));
      return;
    }
    await submitExchange({ approvedByUserId: approver, reason });
  };

  // ── Render ───────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={lightColors.primary} />
      </View>
    );
  }

  if (!orderId) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>No order selected. Please open an exchange from Order History.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ExchangeStepIndicator step={step} />

      {error && (
        <View style={styles.errorBanner}>
          <MaterialIcons name="error-outline" size={16} color={lightColors.error} />
          <Text style={styles.errorBannerText}>{error}</Text>
          <TouchableOpacity onPress={() => setError(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <MaterialIcons name="close" size={16} color={lightColors.error} />
          </TouchableOpacity>
        </View>
      )}

      {step === 'select_returns' && (
        <ExchangeReturnItemsStep
          orderId={orderId}
          items={returnableItems}
          quantities={returnQtys}
          currencyCode={currency.code}
          onQuantityChange={handleReturnQtyChange}
          onNext={handleNextFromReturns}
          onSwap={item => setSwapSource(item)}
        />
      )}

      {session && (step === 'add_items' || step === 'settle') && (
        <ExchangeRestockChooser returnItems={session.returnItems} onChange={handleSetRestock} />
      )}

      {step === 'add_items' && session && (
        <ExchangeAddItemsStep
          session={session}
          currencyCode={currency.code}
          products={exchangeProducts}
          isLoadingProducts={isLoadingProducts}
          onAddProduct={handleAddProduct}
          onRemoveItem={handleRemoveNewItem}
          onNext={handleNextFromItems}
        />
      )}

      {step === 'settle' && session && (
        <ExchangeSettleStep
          session={session}
          currencyCode={currency.code}
          settleMethod={settleMethod}
          settleAmountStr={settleAmountStr}
          isProcessing={isProcessing}
          onMethodChange={setSettleMethod}
          onAmountChange={setSettleAmountStr}
          onAddPayment={handleAddPayment}
          onRemovePayment={handleRemovePayment}
          onComplete={handleCompleteExchange}
        />
      )}

      {step === 'settle' && policyBlockedIds.length > 0 && (
        <PolicyOverridePanel
          blockedLabels={(session?.returnItems ?? []).filter(r => policyBlockedIds.includes(r.orderItemId)).map(r => r.productName)}
          busy={isProcessing}
          onConfirm={handleOverrideExchange}
          onCancel={() => setPolicyBlockedIds([])}
        />
      )}

      <LineSwapModal
        visible={swapSource !== null}
        onClose={() => setSwapSource(null)}
        item={
          swapSource
            ? { id: swapSource.orderItemId, productId: swapSource.productId, variantId: swapSource.variantId ?? undefined, properties: {} }
            : null
        }
        onSwap={async (_itemId, target) => {
          if (swapSource) {
            await handleSwapTarget(swapSource, target);
            setSwapSource(null);
          }
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: lightColors.background,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    margin: spacing.md,
    marginBottom: 0,
    padding: spacing.sm,
    backgroundColor: lightColors.error + '15',
    borderRadius: borderRadius.sm,
  },
  errorBannerText: {
    flex: 1,
    color: lightColors.error,
    fontSize: typography.fontSize.sm,
  },
  errorText: {
    color: lightColors.error,
    fontSize: typography.fontSize.md,
    textAlign: 'center',
  },
});

export default ExchangeScreen;
