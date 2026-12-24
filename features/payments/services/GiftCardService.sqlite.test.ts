/**
 * Gift cards on real SQLite: the balance is the ledger, a card never goes
 * negative, and a redemption can be reversed exactly once.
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
import { GiftCardService, newGiftCardCode } from './GiftCardService';

describe('GiftCardService on SQLite', () => {
  const service = new GiftCardService();

  beforeAll(async () => {
    await initializeSchema(db);
  });

  it('issues a card with its full value and records the issue in the ledger', async () => {
    const code = await service.issue(5000, 'ana@example.com');

    expect(code).toMatch(/^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/);
    expect(await service.balanceCents(code)).toBe(5000);
    const ledger = await db.getAllAsync<{ kind: string; delta_cents: number }>(
      `SELECT kind, delta_cents FROM gift_card_ledger WHERE code = ?`,
      [code.replace(/-/g, '')]
    );
    expect(ledger).toEqual([{ kind: 'issue', delta_cents: 5000 }]);
  });

  it('refuses a card worth nothing', async () => {
    await expect(service.issue(0)).rejects.toMatchObject({ code: 'invalid_amount' });
  });

  it('redeems against a typed code, ignoring case and dashes', async () => {
    const code = await service.issue(3000);
    const typed = code.replace(/-/g, '').toLowerCase();

    const result = await service.redeem(typed, 1200, 'order-1');

    expect(result.appliedCents).toBe(1200);
    expect(result.balanceCents).toBe(1800);
    expect(await service.balanceCents(code)).toBe(1800);
  });

  it('pays only what the card holds when asked for more, and then refuses', async () => {
    const code = await service.issue(2000);

    const first = await service.redeem(code, 5000, 'order-2');
    expect(first.appliedCents).toBe(2000);
    expect(await service.balanceCents(code)).toBe(0);

    await expect(service.redeem(code, 100, 'order-3')).rejects.toMatchObject({ code: 'no_balance' });
  });

  it('refuses an unknown card', async () => {
    await expect(service.redeem('0000-0000-0000-0000', 100, 'order-4')).rejects.toMatchObject({ code: 'not_found' });
    expect(await service.balanceCents('0000-0000-0000-0000')).toBeNull();
  });

  it('reverses a redemption, restoring the balance, and only once', async () => {
    const code = await service.issue(4000);
    const redemption = await service.redeem(code, 1500, 'order-5');

    await service.reverse(redemption.entryId);
    expect(await service.balanceCents(code)).toBe(4000);

    await expect(service.reverse(redemption.entryId)).rejects.toMatchObject({ code: 'already_reversed' });
    expect(await service.balanceCents(code)).toBe(4000);
  });

  it('two tills spending the same card at once cannot overspend it', async () => {
    const code = await service.issue(5000);

    const results = await Promise.allSettled([service.redeem(code, 4000, 'till-a'), service.redeem(code, 4000, 'till-b')]);

    const paid = results.reduce((sum, r) => sum + (r.status === 'fulfilled' ? r.value.appliedCents : 0), 0);
    expect(paid).toBe(5000);
    expect(await service.balanceCents(code)).toBe(0);
    expect(results.filter(r => r.status === 'rejected')).toHaveLength(0);
  });

  it('a generated code has four groups of four hex characters', () => {
    expect(newGiftCardCode()).toMatch(/^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/);
  });
});
