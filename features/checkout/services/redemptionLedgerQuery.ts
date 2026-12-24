/**
 * Finds balance debits (points, store credit, gift card money) made for a set of
 * orders that have no reversal yet. Reads the three ledgers directly, so a debit is
 * found even when the order never saved the tender line that describes it.
 */
import { db } from '../../../shared/utils/db';
import { RedemptionRef } from '../domain/redemptionLines';

export interface UnreversedRedemption extends RedemptionRef {
  orderId: string;
}

export interface RedemptionLedgerQuery {
  unreversedRedemptionsFor(orderIds: string[]): Promise<UnreversedRedemption[]>;
}

/** SQLite implementation over the local ledgers. */
export const sqliteRedemptionLedgerQuery: RedemptionLedgerQuery = {
  async unreversedRedemptionsFor(orderIds) {
    if (orderIds.length === 0) return [];
    const marks = orderIds.map(() => '?').join(',');

    const storeCredit = await db.getAllAsync<{ id: string; order_id: string }>(
      `SELECT s.id, s.order_id FROM store_credit_ledger s
        WHERE s.type = 'redeem' AND s.order_id IN (${marks})
          AND NOT EXISTS (SELECT 1 FROM store_credit_ledger r WHERE r.reverses_id = s.id)`,
      orderIds
    );
    const loyalty = await db.getAllAsync<{ id: string; order_id: string }>(
      `SELECT t.id, t.order_id FROM loyalty_transactions t
        WHERE t.type = 'redeem' AND t.order_id IN (${marks})
          AND NOT EXISTS (SELECT 1 FROM loyalty_transactions r WHERE r.reverses_id = t.id)`,
      orderIds
    );
    const giftCards = await db.getAllAsync<{ id: string; order_id: string }>(
      `SELECT g.id, g.order_id FROM gift_card_ledger g
        WHERE g.kind = 'redeem' AND g.order_id IN (${marks})
          AND NOT EXISTS (SELECT 1 FROM gift_card_ledger r WHERE r.reverses_id = g.id)`,
      orderIds
    );

    return [
      ...loyalty.map(r => ({ kind: 'loyalty' as const, id: r.id, orderId: r.order_id })),
      ...storeCredit.map(r => ({ kind: 'store_credit' as const, id: r.id, orderId: r.order_id })),
      ...giftCards.map(r => ({ kind: 'gift_card' as const, id: r.id, orderId: r.order_id })),
    ];
  },
};
