import { voidCardCharges } from './cardChargeVoid';
import type { PaymentLine } from '../../orders-sync/services/order/order';

const card = (id: string, txn: string): PaymentLine =>
  ({ id, method: 'card', amount: 10, processedAt: 0, transactionId: txn }) as PaymentLine;
const cash = (id: string): PaymentLine => ({ id, method: 'cash', amount: 5, processedAt: 0 }) as PaymentLine;

describe('voidCardCharges', () => {
  it('voids each card charge and ignores cash lines', async () => {
    const voidTransaction = jest.fn(async () => ({ success: true }));
    const failed = await voidCardCharges([cash('c'), card('a', 'T1'), card('b', 'T2')], { voidTransaction } as never);
    expect(failed).toEqual([]);
    expect(voidTransaction).toHaveBeenCalledTimes(2);
  });

  it('reports charges that the terminal refused to void', async () => {
    const voidTransaction = jest.fn(async (txn: string) => ({ success: txn !== 'T2' }));
    const failed = await voidCardCharges([card('a', 'T1'), card('b', 'T2')], { voidTransaction } as never);
    expect(failed).toEqual(['T2']);
  });

  it('treats a thrown error as not voided', async () => {
    const voidTransaction = jest.fn(async () => {
      throw new Error('offline');
    });
    expect(await voidCardCharges([card('a', 'T1')], { voidTransaction } as never)).toEqual(['T1']);
  });

  it('treats a provider without void support as not voided', async () => {
    expect(await voidCardCharges([card('a', 'T1')], {})).toEqual(['T1']);
  });
});
