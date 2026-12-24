/**
 * Store credit and loyalty points on real SQLite, through the same services the
 * checkout uses: a redemption debits the balance, reversing it restores the
 * balance, and a second reversal restores nothing more.
 */
jest.mock('expo-sqlite', () => {
  const { openDb } = require('../../../tests/helpers/nodeSqliteAdapter');
  const real = openDb();
  return {
    openDatabaseAsync: jest.fn(async () => real),
    openDatabaseSync: jest.fn(() => real),
  };
});

import { db } from '../../../shared/utils/db';
import { initializeSchema } from '../../../shared/utils/dbSchema';
import { storeCreditService } from './customer/StoreCreditService';
import { getStoreCreditRepository } from '../repositories/StoreCreditRepository';
import { loyaltyService } from './loyalty/LoyaltyService';

const EMAIL = 'ana@example.com';

describe('store credit and loyalty redemption end to end', () => {
  beforeAll(async () => {
    await initializeSchema(db);
    await storeCreditService.setEnabled(true);
  });

  it('store credit: redeem debits, reversing restores once, a repeat restores nothing', async () => {
    // Seeded straight into the ledger: issuing through the service needs a permissioned manager.
    await getStoreCreditRepository().appendEntry(EMAIL, 'issue', 2000, null, 'test top-up', 'test-setup');

    const redeemed = await storeCreditService.redeem(EMAIL, 'order-cr-1', 1200);
    expect(redeemed.redeemedCents).toBe(1200);
    expect(await storeCreditService.getBalanceCents(EMAIL)).toBe(800);

    await storeCreditService.reverseRedemption(redeemed.entryId);
    expect(await storeCreditService.getBalanceCents(EMAIL)).toBe(2000);

    await storeCreditService.reverseRedemption(redeemed.entryId);
    expect(await storeCreditService.getBalanceCents(EMAIL)).toBe(2000);
  });

  it('loyalty: points convert at the store redeem rate, and reversing restores them', async () => {
    await loyaltyService.updateConfig({ enabled: true, earnRate: 100, redeemRate: 2 });
    await loyaltyService.earnPoints(EMAIL, 'order-earn-1', 50); // 5000 cents at 100 cents/point = 50 points
    expect((await loyaltyService.getBalance(EMAIL)).points).toBe(50);

    // 1000 cents at 2 cents per point needs 500 points.
    const points = await loyaltyService.pointsForCents(1000);
    expect(points).toBe(500);

    // Only 50 points exist, so the redemption clamps to the balance.
    const result = await loyaltyService.redeemPoints(EMAIL, 'order-redeem-1', points);
    expect(result.discountDollars).toBe(1);
    expect((await loyaltyService.getBalance(EMAIL)).points).toBe(0);

    await loyaltyService.reverseRedemption(result.transactionId);
    expect((await loyaltyService.getBalance(EMAIL)).points).toBe(50);
    await loyaltyService.reverseRedemption(result.transactionId);
    expect((await loyaltyService.getBalance(EMAIL)).points).toBe(50);
  });

  it('loyalty: points never buy more discount than the amount asked', async () => {
    await loyaltyService.updateConfig({ redeemRate: 3 });
    // 1000 cents at 3 cents per point: 333 points give 999 cents, never 1000+.
    expect(await loyaltyService.pointsForCents(1000)).toBe(333);
  });
});
