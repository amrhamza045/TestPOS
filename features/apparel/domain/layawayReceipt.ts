/**
 * Receipt for a layaway deposit. A deposit is not a sale, so the receipt carries no sale barcode
 * and shows the layaway position (total, paid so far, balance due).
 */
import type { ReceiptData } from '../../hardware/services/printer/PrinterTypes';
import type { ReceiptLanguage } from '../../hardware/services/printer/ReceiptConfigService';
import { receiptLabels } from '../../hardware/domain/receiptDocument';

export interface LayawayDepositPayment {
  layawayId: string;
  /** Amount of this deposit */
  amount: number;
  method: string;
  /** Layaway total and what is still owed after this deposit */
  total: number;
  paid: number;
  balance: number;
  dueDate?: Date;
  customerName?: string;
}

export interface LayawayReceiptContext {
  cashierName: string;
  currencySymbol: string;
  language: ReceiptLanguage;
  date: Date;
  returnWindowDays?: number;
}

export function buildLayawayDepositReceipt(payment: LayawayDepositPayment, context: LayawayReceiptContext): ReceiptData {
  const labels = receiptLabels(context.language);
  return {
    orderId: payment.layawayId,
    layawayDeposit: true,
    items: [{ name: labels.layawayDeposit, quantity: 1, price: payment.amount }],
    subtotal: payment.amount,
    tax: 0,
    total: payment.amount,
    paymentMethod: payment.method,
    date: context.date,
    cashierName: context.cashierName,
    customerName: payment.customerName,
    currencySymbol: context.currencySymbol,
    layaway: {
      total: payment.total,
      paid: payment.paid,
      balance: payment.balance,
      dueDate: payment.dueDate?.toLocaleDateString(),
    },
    returnWindowDays: context.returnWindowDays,
  };
}
