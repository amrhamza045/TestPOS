/**
 * Pricing engine (pure, integer cents).
 *
 * Order of operations for a sale:
 *   1. Automatic promotions (promotions.ts) take their amount off each line.
 *   2. A manual line discount applies to what is left on that line, unless a
 *      promotion on the line forbids manual discounts.
 *   3. A cart-level discount (coupon, redemption or manual) is shared across
 *      the lines in proportion to what each line still costs.
 *   4. Tax is charged on the net amount of each line, after all of the above.
 *
 * Totals: subtotal = list value; discounts = promotions + line + cart;
 * total = subtotal - discounts + tax.
 */
import type { AppliedPromotion, Promotion } from './promotions';
import { evaluatePromotions } from './promotions';

export type ManualDiscountKind = 'percent' | 'amount';

export interface ManualDiscount {
  kind: ManualDiscountKind;
  /** Percent (0–100] when kind is 'percent'; cents when kind is 'amount'. */
  value: number;
  /** Required: why the discount was given. Shown on receipts and reports. */
  reason: string;
  /** Manager who approved a discount above the cashier limit. */
  approvedBy?: string;
}

/** A cart-level discount: a manual one, a coupon, or a loyalty/store-credit redemption. */
export interface CartDiscount extends ManualDiscount {
  source: 'manual' | 'coupon' | 'redemption';
  code?: string;
}

/** Largest percentage a cashier may give without manager approval. */
export const CASHIER_DISCOUNT_LIMIT_PCT = 10;

export interface PricingLine {
  id: string;
  productId: string;
  category?: string;
  brand?: string;
  season?: string;
  /** List price per unit, in cents. */
  priceCents: number;
  quantity: number;
  taxable: boolean;
  /** Tax rate as a decimal (0.2 = 20%). 0 when the line has no local rate. */
  taxRate: number;
  lineDiscount?: ManualDiscount;
}

export interface LinePricing {
  id: string;
  grossCents: number;
  promotions: AppliedPromotion[];
  promotionCents: number;
  lineDiscountCents: number;
  cartDiscountCents: number;
  netCents: number;
  taxCents: number;
  /** False when a promotion on this line forbids manual discounts. */
  manualDiscountAllowed: boolean;
}

export interface PricingResult {
  lines: LinePricing[];
  subtotalCents: number;
  promotionCents: number;
  lineDiscountCents: number;
  cartDiscountCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
}

export class DiscountValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DiscountValidationError';
  }
}

/** Thrown when a discount is above the cashier limit and no manager approved it. */
export class DiscountApprovalRequiredError extends Error {
  constructor(message = `A discount above ${CASHIER_DISCOUNT_LIMIT_PCT}% needs manager approval`) {
    super(message);
    this.name = 'DiscountApprovalRequiredError';
  }
}

/** Checks a manual discount's shape. Throws DiscountValidationError. */
export function validateManualDiscount(d: ManualDiscount): void {
  if (!d.reason || d.reason.trim().length === 0) {
    throw new DiscountValidationError('A discount needs a reason');
  }
  if (d.kind === 'percent') {
    if (!Number.isFinite(d.value) || d.value <= 0 || d.value > 100) {
      throw new DiscountValidationError('Discount percentage must be above 0 and at most 100');
    }
  } else if (!Number.isInteger(d.value) || d.value <= 0) {
    throw new DiscountValidationError('Discount amount must be a positive number of cents');
  }
}

/** Amount a manual discount takes off `baseCents`, never more than the base. */
export function manualDiscountCents(baseCents: number, d: ManualDiscount): number {
  if (baseCents <= 0) return 0;
  const raw = d.kind === 'percent' ? Math.round((baseCents * d.value) / 100) : d.value;
  return Math.max(0, Math.min(baseCents, raw));
}

/**
 * True when a discount needs a manager. Percentages above the cashier limit
 * need approval; amounts need approval when they exceed the limit share of the base.
 */
export function needsManagerApproval(d: ManualDiscount, baseCents: number, limitPct = CASHIER_DISCOUNT_LIMIT_PCT): boolean {
  if (d.kind === 'percent') return d.value > limitPct;
  return d.value > Math.floor((baseCents * limitPct) / 100);
}

/** Shares `total` across `weights` so the shares add up exactly (largest remainder). */
export function allocateProportionally(total: number, weights: number[]): number[] {
  const sumWeights = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || sumWeights <= 0) return weights.map(() => 0);

  const exact = weights.map(w => (total * w) / sumWeights);
  const floors = exact.map(Math.floor);
  let remaining = total - floors.reduce((a, b) => a + b, 0);

  const byRemainder = exact
    .map((value, index) => ({ index, frac: value - Math.floor(value) }))
    .sort((a, b) => b.frac - a.frac || a.index - b.index);

  for (const { index } of byRemainder) {
    if (remaining <= 0) break;
    floors[index] += 1;
    remaining -= 1;
  }
  return floors;
}

export interface PricingOptions {
  promotions?: Promotion[];
  cartDiscount?: CartDiscount;
  now?: number;
}

/** Prices a whole basket. Pure: same input, same output. */
export function priceBasket(lines: PricingLine[], options: PricingOptions = {}): PricingResult {
  const now = options.now ?? Date.now();
  const promo = evaluatePromotions(
    lines.map(l => ({
      id: l.id,
      productId: l.productId,
      category: l.category,
      brand: l.brand,
      season: l.season,
      priceCents: l.priceCents,
      quantity: l.quantity,
    })),
    options.promotions ?? [],
    now
  );

  // Step 2: manual line discounts on what is left after promotions.
  const afterPromo = lines.map(line => {
    const gross = line.priceCents * line.quantity;
    const promotions = promo.byLine.get(line.id) ?? [];
    const promotionCents = promotions.reduce((sum, p) => sum + p.cents, 0);
    const manualDiscountAllowed = promo.manualAllowed.get(line.id) ?? true;
    const base = gross - promotionCents;
    const lineDiscountCents = line.lineDiscount && manualDiscountAllowed ? manualDiscountCents(base, line.lineDiscount) : 0;
    return { line, gross, promotions, promotionCents, manualDiscountAllowed, lineDiscountCents, base: base - lineDiscountCents };
  });

  // Step 3: cart-level discount, shared across lines by what each still costs.
  const cartBase = afterPromo.reduce((sum, r) => sum + r.base, 0);
  const cartTotalCents = options.cartDiscount ? manualDiscountCents(cartBase, options.cartDiscount) : 0;
  const cartShares = allocateProportionally(
    cartTotalCents,
    afterPromo.map(r => r.base)
  );

  // Step 4: net and tax per line.
  const result: LinePricing[] = afterPromo.map((r, i) => {
    const netCents = r.base - cartShares[i];
    const taxCents = r.line.taxable && r.line.taxRate > 0 ? Math.round(netCents * r.line.taxRate) : 0;
    return {
      id: r.line.id,
      grossCents: r.gross,
      promotions: r.promotions,
      promotionCents: r.promotionCents,
      lineDiscountCents: r.lineDiscountCents,
      cartDiscountCents: cartShares[i],
      netCents,
      taxCents,
      manualDiscountAllowed: r.manualDiscountAllowed,
    };
  });

  const sum = (f: (r: LinePricing) => number) => result.reduce((acc, r) => acc + f(r), 0);
  const subtotalCents = sum(r => r.grossCents);
  const promotionCents = sum(r => r.promotionCents);
  const lineDiscountCents = sum(r => r.lineDiscountCents);
  const cartDiscountCents = sum(r => r.cartDiscountCents);
  const taxCents = sum(r => r.taxCents);
  const discountCents = promotionCents + lineDiscountCents + cartDiscountCents;

  return {
    lines: result,
    subtotalCents,
    promotionCents,
    lineDiscountCents,
    cartDiscountCents,
    discountCents,
    taxCents,
    totalCents: Math.max(0, subtotalCents - discountCents + taxCents),
  };
}
