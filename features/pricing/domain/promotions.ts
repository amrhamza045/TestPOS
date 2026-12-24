/**
 * Automatic promotions (pure).
 *
 * Kinds
 *   season_sale   percentOff on every matching unit (e.g. 30% off all SS27 shirts)
 *   second_piece  percentOff on every second matching unit (2nd piece half price)
 *   buy_x_get_y   buy buyQty, get getQty cheapest units free
 *   bundle        one unit from each bundleScopes slot for bundlePriceCents
 *
 * Stacking rules
 *   1. A unit is discounted by at most one promotion.
 *   2. Promotions run in priority order (lower number first).
 *   3. stackable = false: the promotion takes the whole line. Other promotions
 *      cannot apply to that line.
 *   4. stackable = true: the promotion may share a line with other stackable
 *      promotions, but only on units no other promotion has taken.
 *   5. allowManualDiscount = false: a manual line discount is not allowed on
 *      lines this promotion touched.
 */

export type PromotionKind = 'season_sale' | 'second_piece' | 'buy_x_get_y' | 'bundle';

export interface PromotionScope {
  category?: string;
  brand?: string;
  season?: string;
  productIds?: string[];
}

export interface Promotion {
  id: string;
  name: string;
  kind: PromotionKind;
  scope: PromotionScope;
  /** season_sale, second_piece: percentage 0–100 */
  percentOff?: number;
  /** buy_x_get_y */
  buyQty?: number;
  getQty?: number;
  /** bundle */
  bundleScopes?: PromotionScope[];
  bundlePriceCents?: number;
  stackable: boolean;
  allowManualDiscount: boolean;
  priority: number;
  startsAt?: number;
  endsAt?: number;
  active: boolean;
}

export interface PromotionLineInput {
  id: string;
  productId: string;
  category?: string;
  brand?: string;
  season?: string;
  priceCents: number;
  quantity: number;
}

export interface AppliedPromotion {
  promotionId: string;
  name: string;
  cents: number;
}

export interface PromotionEvaluation {
  byLine: Map<string, AppliedPromotion[]>;
  manualAllowed: Map<string, boolean>;
}

interface Unit {
  lineIndex: number;
  priceCents: number;
  used: boolean;
}

export function promotionIsLive(p: Promotion, now: number): boolean {
  if (!p.active) return false;
  if (p.startsAt !== undefined && now < p.startsAt) return false;
  if (p.endsAt !== undefined && now > p.endsAt) return false;
  return true;
}

/** An empty scope matches every line. Every set field must match. */
export function lineMatchesScope(line: PromotionLineInput, scope: PromotionScope): boolean {
  if (scope.category !== undefined && line.category !== scope.category) return false;
  if (scope.brand !== undefined && line.brand !== scope.brand) return false;
  if (scope.season !== undefined && line.season !== scope.season) return false;
  if (scope.productIds !== undefined && !scope.productIds.includes(line.productId)) return false;
  return true;
}

export function evaluatePromotions(lines: PromotionLineInput[], promotions: Promotion[], now: number): PromotionEvaluation {
  const units: Unit[] = [];
  lines.forEach((line, lineIndex) => {
    for (let q = 0; q < line.quantity; q++) units.push({ lineIndex, priceCents: line.priceCents, used: false });
  });

  const linePromoCount = new Array<number>(lines.length).fill(0);
  const byLineIndex = new Map<number, AppliedPromotion[]>();
  const manualBlocked = new Set<number>();

  const record = (lineIndex: number, promo: Promotion, cents: number) => {
    if (cents <= 0) return;
    const list = byLineIndex.get(lineIndex) ?? [];
    const existing = list.find(a => a.promotionId === promo.id);
    if (existing) existing.cents += cents;
    else list.push({ promotionId: promo.id, name: promo.name, cents });
    byLineIndex.set(lineIndex, list);
    linePromoCount[lineIndex] += 1;
    if (!promo.allowManualDiscount) manualBlocked.add(lineIndex);
  };

  /** Units a promotion may use: in scope, not used, and the line allows it. */
  const eligibleUnits = (promo: Promotion, scope: PromotionScope): Unit[] =>
    units
      .filter(u => !u.used)
      .filter(u => {
        if (!lineMatchesScope(lines[u.lineIndex], scope)) return false;
        // A non-stackable promotion needs a line with no other promotion on it.
        if (!promo.stackable && linePromoCount[u.lineIndex] > 0) return false;
        return true;
      })
      .sort((a, b) => b.priceCents - a.priceCents || a.lineIndex - b.lineIndex);

  const take = (unit: Unit, promo: Promotion, cents: number) => {
    unit.used = true;
    record(unit.lineIndex, promo, cents);
  };

  const ordered = promotions.filter(p => promotionIsLive(p, now)).sort((a, b) => a.priority - b.priority);

  for (const promo of ordered) {
    switch (promo.kind) {
      case 'season_sale': {
        const pct = promo.percentOff ?? 0;
        if (pct <= 0) break;
        for (const unit of eligibleUnits(promo, promo.scope)) {
          take(unit, promo, Math.round((unit.priceCents * pct) / 100));
        }
        break;
      }

      case 'second_piece': {
        const pct = promo.percentOff ?? 0;
        if (pct <= 0) break;
        // Pair the most expensive units; the second of each pair gets the discount.
        const list = eligibleUnits(promo, promo.scope);
        for (let i = 1; i < list.length; i += 2) {
          take(list[i], promo, Math.round((list[i].priceCents * pct) / 100));
        }
        break;
      }

      case 'buy_x_get_y': {
        const buy = promo.buyQty ?? 0;
        const get = promo.getQty ?? 0;
        if (buy <= 0 || get <= 0) break;
        const group = buy + get;
        const list = eligibleUnits(promo, promo.scope);
        // Full groups only. In each group the cheapest `get` units are free.
        const fullGroups = Math.floor(list.length / group);
        for (let g = 0; g < fullGroups; g++) {
          const start = g * group;
          for (let k = start + buy; k < start + group; k++) {
            take(list[k], promo, list[k].priceCents);
          }
        }
        break;
      }

      case 'bundle': {
        const slots = promo.bundleScopes ?? [];
        const bundlePrice = promo.bundlePriceCents ?? 0;
        if (slots.length < 2 || bundlePrice <= 0) break;
        // Keep forming bundles while every slot still has a unit to offer.
        for (;;) {
          const picked: Unit[] = [];
          for (const slot of slots) {
            const candidate = eligibleUnits(promo, slot).find(u => !u.used && !picked.includes(u));
            if (!candidate) break;
            picked.push(candidate);
          }
          if (picked.length < slots.length) break;

          const listTotal = picked.reduce((sum, u) => sum + u.priceCents, 0);
          const discount = listTotal - bundlePrice;
          if (discount <= 0) break;

          // Spread the bundle discount over the chosen units by price.
          const shares = allocate(
            discount,
            picked.map(u => u.priceCents)
          );
          picked.forEach((u, i) => take(u, promo, shares[i]));
        }
        break;
      }
    }
  }

  const byLine = new Map<string, AppliedPromotion[]>();
  const manualAllowed = new Map<string, boolean>();
  lines.forEach((line, i) => {
    byLine.set(line.id, byLineIndex.get(i) ?? []);
    manualAllowed.set(line.id, !manualBlocked.has(i));
  });
  return { byLine, manualAllowed };
}

/** Local copy of the largest-remainder split so this module stays dependency-free. */
function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || sum <= 0) return weights.map(() => 0);
  const exact = weights.map(w => (total * w) / sum);
  const out = exact.map(Math.floor);
  let rest = total - out.reduce((a, b) => a + b, 0);
  const order = exact.map((v, i) => ({ i, f: v - Math.floor(v) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    out[i] += 1;
    rest -= 1;
  }
  return out;
}
