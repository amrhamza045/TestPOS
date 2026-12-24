/**
 * Tender methods a sale can be paid with, and which of them the store has
 * switched on. Pure: no storage, no UI.
 */

export const TENDER_METHODS = ['cash', 'card', 'store_credit', 'loyalty', 'gift_card'] as const;
export type TenderMethod = (typeof TENDER_METHODS)[number];

/** Tenders the method picker offers before the split-payment step. */
export const PRIMARY_TENDERS: TenderMethod[] = ['cash', 'card'];

/** A tender is offered only when the store has it switched on. Absent setting = everything on. */
export function enabledTenders(configured?: readonly TenderMethod[]): TenderMethod[] {
  if (!configured) return [...TENDER_METHODS];
  return TENDER_METHODS.filter(m => configured.includes(m));
}

/**
 * The tender preselected at checkout: the configured default when it is still
 * switched on, otherwise the first switched-on primary tender, otherwise cash.
 */
export function defaultTender(enabled: readonly TenderMethod[], configuredDefault?: TenderMethod): TenderMethod {
  if (configuredDefault && enabled.includes(configuredDefault)) return configuredDefault;
  const primary = PRIMARY_TENDERS.find(m => enabled.includes(m));
  return primary ?? 'cash';
}

/** Gift-card codes are typed by hand at the till: ignore case, spaces and dashes. */
export function normalizeGiftCardCode(input: string): string {
  return input.replace(/[\s-]/g, '').toUpperCase();
}

/** Parses a typed money amount such as "25" or "25.5". Null when it is not a positive amount. */
export function parseGiftCardAmount(input: string): number | null {
  const trimmed = input.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value > 0 ? value : null;
}
