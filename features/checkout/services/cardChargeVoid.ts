/**
 * Voids card charges that belong to a sale which is being removed or cancelled.
 * Returns the transaction ids that could not be voided, so the caller can decide
 * whether it is safe to continue. A charge with no void support counts as not voided.
 */
import type { PaymentLine } from '../../orders-sync/services/order/order';
import type { PaymentResponse } from '../../payments/services/PaymentServiceInterface';

export interface CardVoider {
  voidTransaction?(transactionId: string): Promise<PaymentResponse>;
}

export const isCardChargeLine = (line: PaymentLine): boolean =>
  (line.method === 'card' || line.method === 'card_terminal') && !!line.transactionId;

export async function voidCardCharges(lines: PaymentLine[], voider: CardVoider): Promise<string[]> {
  const failed: string[] = [];
  for (const line of lines.filter(isCardChargeLine)) {
    const txn = line.transactionId as string;
    try {
      if (!voider.voidTransaction) {
        failed.push(txn);
        continue;
      }
      const res = await voider.voidTransaction(txn);
      if (!res.success) failed.push(txn);
    } catch {
      failed.push(txn);
    }
  }
  return failed;
}
