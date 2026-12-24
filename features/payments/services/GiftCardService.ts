/**
 * Gift cards on the register: sell, check balance, redeem against a sale, and
 * reverse a redemption when the sale is voided. Every change is a ledger row,
 * and redeems on one card run one at a time, so two tills cannot spend the same money.
 */
import { db } from '../../../shared/utils/db';
import { randomHex } from '../../../shared/utils/crypto';
import { withKeyedLock } from '../../../shared/utils/keyedLock';
import { normalizeGiftCardCode } from '../domain/tenders';

/** Why a gift card action was refused. The screens map `code` to a translated message. */
export type GiftCardErrorCode = 'invalid_amount' | 'not_found' | 'no_balance' | 'already_reversed' | 'not_redeemable';

export class GiftCardError extends Error {
  constructor(readonly code: GiftCardErrorCode) {
    super(code);
    this.name = 'GiftCardError';
  }
}

export interface GiftCardRedemption {
  /** Ledger id; needed to reverse the redemption. */
  entryId: string;
  /** What the card actually paid. May be less than requested when the balance is lower. */
  appliedCents: number;
  balanceCents: number;
}

export interface GiftCardServiceInterface {
  /** Sells a card and returns its code, shown to the customer and printed. */
  issue(amountCents: number, issuedToEmail?: string | null): Promise<string>;
  /** Remaining balance, or null when there is no such card. */
  balanceCents(code: string): Promise<number | null>;
  /** Spends up to `requestedCents` from the card. Throws when the card is unknown, void or empty. */
  redeem(code: string, requestedCents: number, orderId: string): Promise<GiftCardRedemption>;
  /** Puts back a redemption. A redemption can be reversed only once. */
  reverse(entryId: string): Promise<void>;
}

/** Ledger row id. Random, not time-based, so rows from two tills never collide. */
const newLedgerId = (): string => randomHex(16);

/** Plain 16-character code in four groups, e.g. "7F3A-91C0-2B6E-D408". Drawn from the CSPRNG: codes are spendable. */
export function newGiftCardCode(): string {
  const hex = randomHex(8).toUpperCase();
  return hex.match(/.{4}/g)!.join('-');
}

export class GiftCardService implements GiftCardServiceInterface {
  async issue(amountCents: number, issuedToEmail?: string | null): Promise<string> {
    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      throw new GiftCardError('invalid_amount');
    }
    const now = Date.now();
    // Stored without dashes, the same form lookups normalise to. The customer gets the dashed form.
    let displayCode = newGiftCardCode();
    let code = normalizeGiftCardCode(displayCode);
    // A collision is astronomically unlikely, but a card must never overwrite another.
    while (await db.getFirstAsync(`SELECT code FROM gift_cards WHERE code = ?`, [code])) {
      displayCode = newGiftCardCode();
      code = normalizeGiftCardCode(displayCode);
    }
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `INSERT INTO gift_cards (code, initial_cents, balance_cents, status, issued_to_email, created_at, updated_at)
         VALUES (?, ?, ?, 'active', ?, ?, ?)`,
        [code, amountCents, amountCents, issuedToEmail ?? null, now, now]
      );
      await db.runAsync(`INSERT INTO gift_card_ledger (id, code, kind, delta_cents, created_at) VALUES (?, ?, 'issue', ?, ?)`, [
        newLedgerId(),
        code,
        amountCents,
        now,
      ]);
    });
    return displayCode;
  }

  async balanceCents(code: string): Promise<number | null> {
    const row = await db.getFirstAsync<{ balance_cents: number }>(`SELECT balance_cents FROM gift_cards WHERE code = ?`, [
      normalizeGiftCardCode(code),
    ]);
    return row ? row.balance_cents : null;
  }

  redeem(code: string, requestedCents: number, orderId: string): Promise<GiftCardRedemption> {
    const key = normalizeGiftCardCode(code);
    if (!Number.isInteger(requestedCents) || requestedCents <= 0) {
      return Promise.reject(new GiftCardError('invalid_amount'));
    }
    return withKeyedLock(`gift-card:${key}`, async () => {
      const card = await db.getFirstAsync<{ balance_cents: number; status: string }>(
        `SELECT balance_cents, status FROM gift_cards WHERE code = ?`,
        [key]
      );
      if (!card || card.status !== 'active') throw new GiftCardError('not_found');
      if (card.balance_cents <= 0) throw new GiftCardError('no_balance');

      const applied = Math.min(requestedCents, card.balance_cents);
      const entryId = newLedgerId();
      const now = Date.now();
      await db.withTransactionAsync(async () => {
        await db.runAsync(`UPDATE gift_cards SET balance_cents = balance_cents - ?, updated_at = ? WHERE code = ?`, [applied, now, key]);
        await db.runAsync(
          `INSERT INTO gift_card_ledger (id, code, kind, delta_cents, order_id, created_at) VALUES (?, ?, 'redeem', ?, ?, ?)`,
          [entryId, key, -applied, orderId, now]
        );
      });
      return { entryId, appliedCents: applied, balanceCents: card.balance_cents - applied };
    });
  }

  async reverse(entryId: string): Promise<void> {
    const entry = await db.getFirstAsync<{ code: string; delta_cents: number; kind: string }>(
      `SELECT code, delta_cents, kind FROM gift_card_ledger WHERE id = ?`,
      [entryId]
    );
    if (!entry || entry.kind !== 'redeem') throw new GiftCardError('not_redeemable');

    await withKeyedLock(`gift-card:${entry.code}`, async () => {
      const already = await db.getFirstAsync(`SELECT id FROM gift_card_ledger WHERE reverses_id = ?`, [entryId]);
      if (already) throw new GiftCardError('already_reversed');
      const now = Date.now();
      const amount = -entry.delta_cents;
      await db.withTransactionAsync(async () => {
        await db.runAsync(`UPDATE gift_cards SET balance_cents = balance_cents + ?, updated_at = ? WHERE code = ?`, [
          amount,
          now,
          entry.code,
        ]);
        await db.runAsync(
          `INSERT INTO gift_card_ledger (id, code, kind, delta_cents, reverses_id, created_at) VALUES (?, ?, 'reverse', ?, ?, ?)`,
          [newLedgerId(), entry.code, amount, entryId, now]
        );
      });
    });
  }
}

export const giftCardService: GiftCardServiceInterface = new GiftCardService();
