/**
 * Receipt data for an exchange: the returned units shown as credits, the new items at their
 * tax-inclusive price, and the net due (negative when the store owes the customer).
 */
import type { ReceiptData, ReceiptItem } from '../../hardware/services/printer/PrinterTypes';
import type { ReturnLineInput } from '../services/exchange/ExchangeService';
import { exchangeLineGrossCents } from './exchangeTotals';
import type { BasketItem } from '../../basket/services/basket';
import { toDollars } from '../../../shared/utils/money';

export interface ExchangeReceiptSource {
  originalOrderId: string;
  returnItems: ReturnLineInput[];
  newItems: BasketItem[];
  netDue: number;
  payments: { method: string; amount: number }[];
}

export function buildExchangeReceipt(
  session: ExchangeReceiptSource,
  opts: { cashierName: string; date: Date; currencySymbol?: string }
): ReceiptData {
  const returned: ReceiptItem[] = session.returnItems.map(r => ({
    name: `Returned: ${r.productName}`,
    quantity: r.quantity,
    price: -r.refundAmount,
  }));
  const added: ReceiptItem[] = session.newItems.map(i => ({
    name: i.name,
    quantity: i.quantity,
    price: toDollars(exchangeLineGrossCents(i) / i.quantity),
    details: i.sku ? [`SKU: ${i.sku}`] : undefined,
  }));
  const newGross = toDollars(session.newItems.reduce((sum, i) => sum + exchangeLineGrossCents(i), 0));
  const paidMethods = session.payments.map(p => p.method);
  return {
    orderId: session.originalOrderId,
    items: [...returned, ...added],
    subtotal: newGross,
    tax: 0,
    total: session.netDue,
    paymentMethod: paidMethods.length > 1 ? 'split' : (paidMethods[0] ?? 'exchange'),
    paymentLines: session.payments.map(p => ({ method: p.method, amount: p.amount })),
    date: opts.date,
    cashierName: opts.cashierName,
    currencySymbol: opts.currencySymbol,
    exchange: true,
  };
}
