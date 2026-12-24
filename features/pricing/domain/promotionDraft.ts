/**
 * Promotion editor form ⇄ Promotion. Pure: strings in, a validated promotion
 * input out. Errors carry an i18n key, so the screen can show them in the
 * manager's language.
 */
import type { Promotion, PromotionKind, PromotionScope } from './promotions';

export interface ScopeDraft {
  category: string;
  brand: string;
  season: string;
}

export interface PromotionDraft {
  name: string;
  kind: PromotionKind;
  scope: ScopeDraft;
  percentOff: string;
  buyQty: string;
  getQty: string;
  /** Two slots: a bundle needs at least two different items. */
  bundle: [ScopeDraft, ScopeDraft];
  /** Bundle price in major units (dollars), as typed. */
  bundlePrice: string;
  /** YYYY-MM-DD, or empty for "no start". */
  startsOn: string;
  /** YYYY-MM-DD, inclusive, or empty for "no end". */
  endsOn: string;
  priority: string;
  stackable: boolean;
  allowManualDiscount: boolean;
  active: boolean;
}

/** Thrown for a field the manager must fix. `message` is an i18n key. */
export class PromotionDraftError extends Error {}

const EMPTY_SCOPE: ScopeDraft = { category: '', brand: '', season: '' };

export function emptyPromotionDraft(): PromotionDraft {
  return {
    name: '',
    kind: 'season_sale',
    scope: { ...EMPTY_SCOPE },
    percentOff: '',
    buyQty: '',
    getQty: '',
    bundle: [{ ...EMPTY_SCOPE }, { ...EMPTY_SCOPE }],
    bundlePrice: '',
    startsOn: '',
    endsOn: '',
    priority: '100',
    stackable: true,
    allowManualDiscount: true,
    active: true,
  };
}

function cleanScope(s: ScopeDraft): PromotionScope {
  const out: PromotionScope = {};
  if (s.category.trim()) out.category = s.category.trim();
  if (s.brand.trim()) out.brand = s.brand.trim();
  if (s.season.trim()) out.season = s.season.trim();
  return out;
}

const hasScope = (s: PromotionScope) => Object.keys(s).length > 0;

/** Local-midnight timestamp for a YYYY-MM-DD day. End dates are inclusive, so they run to the last millisecond. */
function parseDay(text: string, endOfDay: boolean): number | undefined {
  const v = text.trim();
  if (!v) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new PromotionDraftError('pricing.promotions.errors.date');
  const ms = new Date(`${v}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`).getTime();
  if (Number.isNaN(ms)) throw new PromotionDraftError('pricing.promotions.errors.date');
  return ms;
}

function formatDay(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Validates the form and returns a promotion input for PromotionService.save. Throws PromotionDraftError. */
export function toPromotionInput(d: PromotionDraft): Omit<Promotion, 'id'> {
  if (!d.name.trim()) throw new PromotionDraftError('pricing.promotions.errors.name');

  const priority = Number(d.priority);
  if (d.priority.trim() === '' || !Number.isInteger(priority)) {
    throw new PromotionDraftError('pricing.promotions.errors.priority');
  }

  const startsAt = parseDay(d.startsOn, false);
  const endsAt = parseDay(d.endsOn, true);
  if (startsAt !== undefined && endsAt !== undefined && endsAt < startsAt) {
    throw new PromotionDraftError('pricing.promotions.errors.dates');
  }

  const base = {
    name: d.name.trim(),
    kind: d.kind,
    stackable: d.stackable,
    allowManualDiscount: d.allowManualDiscount,
    priority,
    startsAt,
    endsAt,
    active: d.active,
  };
  const scope = cleanScope(d.scope);

  switch (d.kind) {
    case 'season_sale':
    case 'second_piece': {
      const percentOff = Number(d.percentOff);
      if (!(percentOff > 0 && percentOff <= 100)) throw new PromotionDraftError('pricing.promotions.errors.percent');
      if (!hasScope(scope)) throw new PromotionDraftError('pricing.promotions.errors.scope');
      return { ...base, scope, percentOff };
    }
    case 'buy_x_get_y': {
      const buyQty = Number(d.buyQty);
      const getQty = Number(d.getQty);
      if (!Number.isInteger(buyQty) || buyQty < 1 || !Number.isInteger(getQty) || getQty < 1) {
        throw new PromotionDraftError('pricing.promotions.errors.buyGet');
      }
      return { ...base, scope, buyQty, getQty };
    }
    case 'bundle': {
      const slots = d.bundle.map(cleanScope);
      if (!slots.every(hasScope)) throw new PromotionDraftError('pricing.promotions.errors.bundleSlots');
      const price = Number(d.bundlePrice);
      if (!(price > 0) || !Number.isFinite(price)) throw new PromotionDraftError('pricing.promotions.errors.bundlePrice');
      return { ...base, scope: {}, bundleScopes: slots, bundlePriceCents: Math.round(price * 100) };
    }
    default:
      throw new PromotionDraftError('pricing.promotions.errors.kind');
  }
}

/** Form values for an existing promotion, so it can be edited. */
export function promotionToDraft(p: Promotion): PromotionDraft {
  const slot = (s?: PromotionScope): ScopeDraft => ({
    category: s?.category ?? '',
    brand: s?.brand ?? '',
    season: s?.season ?? '',
  });
  const slots = p.bundleScopes ?? [];
  return {
    name: p.name,
    kind: p.kind,
    scope: slot(p.scope),
    percentOff: p.percentOff !== undefined ? String(p.percentOff) : '',
    buyQty: p.buyQty !== undefined ? String(p.buyQty) : '',
    getQty: p.getQty !== undefined ? String(p.getQty) : '',
    bundle: [slot(slots[0]), slot(slots[1])],
    bundlePrice: p.bundlePriceCents !== undefined ? (p.bundlePriceCents / 100).toFixed(2) : '',
    startsOn: p.startsAt !== undefined ? formatDay(p.startsAt) : '',
    endsOn: p.endsAt !== undefined ? formatDay(p.endsAt) : '',
    priority: String(p.priority),
    stackable: p.stackable,
    allowManualDiscount: p.allowManualDiscount,
    active: p.active,
  };
}
