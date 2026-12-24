/**
 * What a receipt shows for one line: the list value, the discounts that were
 * actually taken off it, and the amount paid. Works for a basket line and for a
 * stored order line. Pure: the caller turns the result into translated text.
 */
import { multiplyMoney, roundMoney, sumMoney } from '../../../shared/utils/money';

export interface ReceiptPricingItem {
  price: number;
  quantity: number;
  /** Snapshot written by the pricing engine (basket lines and rebuilt order lines). */
  pricing?: {
    promotions: { name: string; amount: number }[];
    promotionAmount: number;
    lineDiscountAmount: number;
  };
  /** The manual line discount, when there is one (its reason is printed). */
  lineDiscount?: { reason?: string } | null;
}

export type ReceiptDiscountDetail =
  | { kind: 'was'; amount: number }
  | { kind: 'promotion'; name: string; amount: number }
  | { kind: 'discount'; reason?: string; amount: number };

export interface ReceiptLineAmounts {
  /** List value: price × quantity */
  gross: number;
  /** Line discount plus promotions */
  discount: number;
  /** What the line costs after discounts, before tax */
  net: number;
}

export function receiptLineAmounts(item: ReceiptPricingItem): ReceiptLineAmounts {
  const gross = multiplyMoney(item.price, item.quantity);
  const discount = sumMoney([item.pricing?.lineDiscountAmount ?? 0, item.pricing?.promotionAmount ?? 0]);
  return { gross, discount, net: Math.max(0, roundMoney(gross - discount)) };
}

/** Discount lines to print under an item. Empty when the line was sold at list price. */
export function receiptDiscountDetails(item: ReceiptPricingItem): ReceiptDiscountDetail[] {
  const { gross, discount } = receiptLineAmounts(item);
  if (discount <= 0) return [];

  const details: ReceiptDiscountDetail[] = [{ kind: 'was', amount: gross }];
  for (const promo of item.pricing?.promotions ?? []) {
    if (promo.amount > 0) details.push({ kind: 'promotion', name: promo.name, amount: promo.amount });
  }
  const lineDiscount = item.pricing?.lineDiscountAmount ?? 0;
  if (lineDiscount > 0) {
    details.push({ kind: 'discount', reason: item.lineDiscount?.reason, amount: lineDiscount });
  }
  return details;
}

type Translate = (key: string, params?: Record<string, string>) => string;

/**
 * Printed text for the discount lines under an item. `format` is the currency
 * formatter for the amounts; `t` is the translation function for the labels.
 */
export function receiptDiscountLines(item: ReceiptPricingItem, symbol: string, t: Translate): string[] {
  const money = (amount: number) => `${symbol}${amount.toFixed(2)}`;
  return receiptDiscountDetails(item).map(detail => {
    switch (detail.kind) {
      case 'was':
        return t('pricing.receipt.was', { amount: money(detail.amount) });
      case 'promotion':
        return t('pricing.receipt.promotion', { name: detail.name, amount: `-${money(detail.amount)}` });
      case 'discount':
        return detail.reason
          ? t('pricing.receipt.discountReason', { reason: detail.reason, amount: `-${money(detail.amount)}` })
          : t('pricing.receipt.discount', { amount: `-${money(detail.amount)}` });
    }
  });
}
