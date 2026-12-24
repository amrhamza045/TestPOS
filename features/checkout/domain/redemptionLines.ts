/**
 * Tender lines that debit a customer balance (points, store credit, gift card)
 * when they are added at checkout. Each one must be put back if the sale is
 * abandoned or the line is removed. Pure: no storage.
 */

export type RedemptionKind = 'loyalty' | 'store_credit' | 'gift_card';

export interface RedemptionRef {
  kind: RedemptionKind;
  /** Ledger id to reverse: loyalty transaction, store credit entry or gift card entry. */
  id: string;
}

const NOTE_PATTERNS: Record<RedemptionKind, RegExp> = {
  loyalty: /Loyalty redemption: (.+)/,
  store_credit: /Store credit redemption: (.+)/,
  gift_card: /Gift card redemption: (.+)/,
};

/** Reads the redemption reference from a payment line's note. Null for any other line. */
export function redemptionRef(line: { method: string; note?: string | null }): RedemptionRef | null {
  if (!line.note) return null;
  for (const kind of Object.keys(NOTE_PATTERNS) as RedemptionKind[]) {
    if (line.method !== kind) continue;
    const match = line.note.match(NOTE_PATTERNS[kind]);
    if (match) return { kind, id: match[1].trim() };
  }
  return null;
}
