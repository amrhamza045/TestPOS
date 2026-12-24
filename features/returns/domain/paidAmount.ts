/**
 * What the customer actually paid for each sale line, in cents.
 *
 * A line's paid amount is its gross less its own line discount and promotion discount, less
 * its share of the cart-level discount, plus tax on what is left. The order's stored
 * discount_amount already includes line and promotion discounts, so the cart-level part is
 * what remains after those are removed. Shares are allocated pro-rata and the last line takes
 * the rounding remainder, so the shares always add up exactly.
 */
import { toCents } from '../../../shared/utils/money';

export interface PaidLineInput {
  id: string;
  price: number;
  quantity: number;
  tax_rate?: number | null;
  line_discount?: number | null;
  promotion_discount?: number | null;
}

export interface PaidOrderInput {
  /** Every discount on the order: cart, line and promotion, major units. */
  discount_amount?: number | null;
}

export function paidCentsByLine(lines: PaidLineInput[], order: PaidOrderInput): Map<string, number> {
  const result = new Map<string, number>();
  if (lines.length === 0) return result;

  const gross = lines.map(l => toCents(l.price) * l.quantity);
  const ownDiscount = lines.map(l => toCents(l.line_discount ?? 0) + toCents(l.promotion_discount ?? 0));
  const net = gross.map((g, i) => Math.max(0, g - ownDiscount[i]));
  const netSum = net.reduce((sum, n) => sum + n, 0);

  const orderDiscount = toCents(order.discount_amount ?? 0);
  const ownDiscountSum = ownDiscount.reduce((sum, d) => sum + d, 0);
  const cartDiscount = Math.max(0, orderDiscount - ownDiscountSum);

  const cartShare = allocate(cartDiscount, net, netSum);

  lines.forEach((line, i) => {
    const afterCart = Math.max(0, net[i] - cartShare[i]);
    const tax = line.tax_rate != null ? Math.round(afterCart * line.tax_rate) : 0;
    result.set(line.id, afterCart + tax);
  });
  return result;
}

/** Pro-rata split of `total` over `weights`, exact to the cent (last share takes the remainder). */
function allocate(total: number, weights: number[], weightSum: number): number[] {
  if (total <= 0 || weightSum <= 0) return weights.map(() => 0);
  const shares: number[] = [];
  let used = 0;
  weights.forEach((w, i) => {
    if (i === weights.length - 1) {
      shares.push(total - used);
    } else {
      const share = Math.round((total * w) / weightSum);
      shares.push(share);
      used += share;
    }
  });
  return shares;
}
