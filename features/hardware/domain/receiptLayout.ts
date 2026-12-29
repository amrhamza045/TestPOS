/**
 * Which parts of a receipt a print mode shows. Shared by every printer backend so a gift
 * receipt never leaks prices on one printer and not another.
 */
import type { ReceiptData } from '../services/printer/PrinterTypes';

export type ReceiptTitle = 'gift' | 'exchange' | 'layaway' | null;

/** Printed titles. Receipt text is printed in English on every backend, like the rest of the receipt. */
export const RECEIPT_TITLES: Record<Exclude<ReceiptTitle, null>, string> = {
  gift: 'GIFT RECEIPT',
  exchange: 'EXCHANGE RECEIPT',
  layaway: 'LAYAWAY RECEIPT',
};

export interface ReceiptLayout {
  title: ReceiptTitle;
  showItemPrices: boolean;
  showTotals: boolean;
  showPayment: boolean;
}

export function receiptLayout(data: Pick<ReceiptData, 'gift' | 'exchange' | 'layawayDeposit'>): ReceiptLayout {
  if (data.gift) {
    return { title: 'gift', showItemPrices: false, showTotals: false, showPayment: false };
  }
  if (data.layawayDeposit) {
    return { title: 'layaway', showItemPrices: true, showTotals: true, showPayment: true };
  }
  return {
    title: data.exchange ? 'exchange' : null,
    showItemPrices: true,
    showTotals: true,
    showPayment: true,
  };
}
