/**
 * What the cashier sees about a returning customer at checkout: visits, spend,
 * and the size they buy most. Pure: takes order summaries, returns figures.
 */

export interface InsightItem {
  name: string;
  quantity: number;
  /** Size as sold, e.g. "M" — empty when the line had no size. */
  size?: string;
}

export interface InsightOrder {
  createdAt: number;
  total: number;
  status: string;
  items: InsightItem[];
}

export interface PurchaseInsights {
  orderCount: number;
  totalSpend: number;
  lastVisit: number | null;
  /** Most frequently bought size, by quantity. Ties go to the most recent purchase. */
  preferredSize: string | null;
}

/** Orders that never completed do not count as purchases. */
const COUNTED_STATUSES = new Set(['paid', 'completed', 'fulfilled', 'refunded', 'partially_refunded']);

/** Reads a size out of an order line's option summary, e.g. "Size: M / Color: Red". */
export function sizeFromOptionSummary(summary?: string | null): string | undefined {
  if (!summary) return undefined;
  const match = summary.match(/Size:\s*([^/]+)/i);
  const size = match?.[1]?.trim();
  return size ? size : undefined;
}

export function summarizePurchases(orders: InsightOrder[]): PurchaseInsights {
  const counted = orders.filter(o => COUNTED_STATUSES.has(o.status));
  const sizeCounts = new Map<string, { qty: number; last: number }>();

  for (const order of counted) {
    for (const item of order.items) {
      if (!item.size) continue;
      const current = sizeCounts.get(item.size) ?? { qty: 0, last: 0 };
      sizeCounts.set(item.size, { qty: current.qty + item.quantity, last: Math.max(current.last, order.createdAt) });
    }
  }

  let preferredSize: string | null = null;
  let best = { qty: 0, last: 0 };
  for (const [size, stats] of sizeCounts) {
    if (stats.qty > best.qty || (stats.qty === best.qty && stats.last > best.last)) {
      preferredSize = size;
      best = stats;
    }
  }

  return {
    orderCount: counted.length,
    totalSpend: counted.reduce((sum, o) => sum + o.total, 0),
    lastVisit: counted.length > 0 ? Math.max(...counted.map(o => o.createdAt)) : null,
    preferredSize,
  };
}

/**
 * Placeholder login key for a customer known only by phone. The customer table
 * is keyed by email, so a phone-only customer gets a stable, clearly synthetic one.
 */
export function phoneCustomerKey(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `phone-${digits}@no-email.local`;
}

export const isPhoneCustomerKey = (email: string) => email.endsWith('@no-email.local');

/** A phone number has at least six digits; anything shorter is a typo. */
export function isPlausiblePhone(phone: string): boolean {
  return phone.replace(/\D/g, '').length >= 6;
}

/**
 * Two phone numbers refer to the same person when their last nine digits agree. That copes
 * with a leading country code on one side only ("+20 100 123 4567" vs "0100 123 4567").
 * Numbers shorter than six digits are never matched, so a stray digit cannot match everyone.
 * Canonical implementation for the C3 customer identity contract; returns re-export it.
 */
export function phonesMatch(a: string, b: string): boolean {
  const da = a.replace(/\D/g, '');
  const db = b.replace(/\D/g, '');
  if (da.length < 6 || db.length < 6) return false;
  const n = Math.min(9, da.length, db.length);
  return da.slice(-n) === db.slice(-n);
}
