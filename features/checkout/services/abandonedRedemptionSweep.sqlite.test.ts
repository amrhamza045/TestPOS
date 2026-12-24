/**
 * Startup sweep on real SQLite.
 *
 * 'pending' and 'processing' are the unpaid states of a till order. A completed sale is
 * 'paid' and is never swept. The sweep finds debits from the ledgers, so a debit made just
 * before a crash (before its tender line was saved) is still put back.
 */
jest.mock('expo-sqlite', () => {
  const { openDb } = require('../../../tests/helpers/nodeSqliteAdapter');
  const real = openDb();
  return {
    openDatabaseAsync: jest.fn(async () => real),
    openDatabaseSync: jest.fn(() => real),
  };
});

import { getOrderRepository, CreateOrderInput } from '../../orders-sync/repositories/OrderRepository';
import { db } from '../../../shared/utils/db';
import { initializeSchema } from '../../../shared/utils/dbSchema';
import { getStoreCreditRepository } from '../../customers/repositories/StoreCreditRepository';
import { storeCreditService } from '../../customers/services/customer/StoreCreditService';
import { sweepAbandonedRedemptions, SweepScope } from './abandonedRedemptionSweep';

const EMAIL = 'sweep@example.com';
const TILL_A: SweepScope = { registerId: 'REG-A' };

async function balance(): Promise<number> {
  return storeCreditService.getBalanceCents(EMAIL);
}

function input(id: string, extra: Partial<CreateOrderInput> = {}): CreateOrderInput {
  return {
    id,
    platform: null,
    subtotal: 0,
    tax: 0,
    total: 0,
    discountAmount: null,
    discountCode: null,
    customerEmail: EMAIL,
    customerName: null,
    note: null,
    cashierId: null,
    cashierName: null,
    registerId: 'REG-A',
    ...extra,
  };
}

describe('sweepAbandonedRedemptions on SQLite', () => {
  const orders = getOrderRepository();

  beforeAll(async () => {
    await initializeSchema(db);
    await storeCreditService.setEnabled(true);
    await getStoreCreditRepository().appendEntry(EMAIL, 'issue', 10000, null, 'seed', 'test-setup');
  });

  /** An open order whose store credit debit was saved on its tender lines. */
  async function openOrderWithCredit(id: string, status: string, cents: number, extra: Partial<CreateOrderInput> = {}) {
    const redeemed = await storeCreditService.redeem(EMAIL, id, cents);
    const line = {
      id: `line-${id}`,
      method: 'store_credit',
      amount: redeemed.discountDollars,
      processedAt: Date.now(),
      note: `Store credit redemption: ${redeemed.entryId}`,
    };
    await orders.create(input(id, { ...extra, paymentsJson: JSON.stringify([line]) } as CreateOrderInput));
    await orders.updateStatus(id, status);
    return redeemed;
  }

  it('restores the debit of an abandoned checkout once and removes its saved line', async () => {
    const start = await balance();
    await openOrderWithCredit('sweep-open', 'pending', 1000);
    expect(await balance()).toBe(start - 1000);

    const first = await sweepAbandonedRedemptions(orders, TILL_A);
    expect(first.redemptionsReversed).toBe(1);
    expect(await balance()).toBe(start);
    expect((await orders.findById('sweep-open'))?.payments_json).toBeNull();

    const second = await sweepAbandonedRedemptions(orders, TILL_A);
    expect(second.redemptionsReversed).toBe(0);
    expect(await balance()).toBe(start);
  });

  it('finds a debit from the crash window, where the ledger was written but the line was not saved', async () => {
    const start = await balance();
    await orders.create(input('sweep-crash'));
    await orders.updateStatus('sweep-crash', 'processing');
    await storeCreditService.redeem(EMAIL, 'sweep-crash', 700);
    expect(await balance()).toBe(start - 700);

    const result = await sweepAbandonedRedemptions(orders, TILL_A);

    expect(result.redemptionsReversed).toBeGreaterThanOrEqual(1);
    expect(await balance()).toBe(start);
  });

  it('leaves a completed (paid) sale untouched', async () => {
    await openOrderWithCredit('sweep-paid', 'paid', 500);
    const before = await balance();

    await sweepAbandonedRedemptions(orders, TILL_A);

    expect(await balance()).toBe(before);
    expect((await orders.findById('sweep-paid'))?.payments_json).not.toBeNull();
  });

  it('only sweeps orders from this register', async () => {
    await openOrderWithCredit('sweep-other-till', 'pending', 300, { registerId: 'REG-B' });
    const before = await balance();

    await sweepAbandonedRedemptions(orders, TILL_A);

    expect(await balance()).toBe(before);
    expect((await orders.findById('sweep-other-till'))?.payments_json).not.toBeNull();
  });

  it('skips platform orders even when they are open', async () => {
    await openOrderWithCredit('sweep-platform', 'pending', 250, { platform: 'shopify' });
    const before = await balance();

    await sweepAbandonedRedemptions(orders, TILL_A);

    expect(await balance()).toBe(before);
    expect((await orders.findById('sweep-platform'))?.payments_json).not.toBeNull();
  });

  it('keeps a line whose reversal failed so the next start retries it', async () => {
    await openOrderWithCredit('sweep-fail', 'processing', 400);
    const failingReverser = {
      reverse: jest.fn(async () => {
        throw new Error('ledger locked');
      }),
    };

    const result = await sweepAbandonedRedemptions(orders, TILL_A, undefined, failingReverser);

    expect(result.redemptionFailures).toBeGreaterThanOrEqual(1);
    expect((await orders.findById('sweep-fail'))?.payments_json).toContain('Store credit redemption');

    const retry = await sweepAbandonedRedemptions(orders, TILL_A);
    expect(retry.redemptionsReversed).toBeGreaterThanOrEqual(1);
    expect((await orders.findById('sweep-fail'))?.payments_json).toBeNull();
  });

  it('lists card charges on open orders for review and never reverses them', async () => {
    const card = { id: 'line-card', method: 'card', amount: 12, processedAt: Date.now(), transactionId: 'TXN-42' };
    await orders.create(input('sweep-card', { paymentsJson: JSON.stringify([card]) } as CreateOrderInput));
    await orders.updateStatus('sweep-card', 'processing');

    const result = await sweepAbandonedRedemptions(orders, TILL_A);

    expect(result.cardChargesToReview).toEqual([{ orderId: 'sweep-card', transactionId: 'TXN-42' }]);
    expect((await orders.findById('sweep-card'))?.payments_json).toContain('TXN-42');
  });
});
