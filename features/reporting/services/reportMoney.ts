import { getCurrencyInfo } from '../../../shared/utils/currency';
import { toCents, toDollars, roundMoney } from '../../../shared/utils/money';

/** ISO 4217 minor-unit exponent for the currency (defaults to 2). */
export function getCurrencyDecimals(currencyCode: string = 'GBP'): number {
  return getCurrencyInfo(currencyCode)?.decimals ?? 2;
}

function getMinorFactor(currencyCode: string = 'GBP'): number {
  return 10 ** getCurrencyDecimals(currencyCode);
}

/**
 * Convert a major-unit monetary value to integer minor units for the given currency.
 * Delegates to shared/utils/money.ts for standard 2-decimal currencies (ADR-006).
 */
export function toMinorUnits(amount: number, currencyCode: string = 'GBP'): number {
  if (!Number.isFinite(amount)) return 0;
  const decimals = getCurrencyDecimals(currencyCode);
  if (decimals === 2) return toCents(amount);
  const factor = getMinorFactor(currencyCode);
  return Math.round(amount * factor);
}

/** Convert integer minor units back to major units for the given currency. */
export function fromMinorUnits(minor: number, currencyCode: string = 'GBP'): number {
  if (!Number.isFinite(minor)) return 0;
  const decimals = getCurrencyDecimals(currencyCode);
  if (decimals === 2) return toDollars(minor);
  const factor = getMinorFactor(currencyCode);
  return Math.round(minor) / factor;
}

/** Round a monetary amount to the currency's ISO 4217 minor units. */
export function roundCurrencyMoney(amount: number, currencyCode: string = 'GBP'): number {
  if (!Number.isFinite(amount)) return 0;
  const decimals = getCurrencyDecimals(currencyCode);
  if (decimals === 2) return roundMoney(amount);
  return fromMinorUnits(toMinorUnits(amount, currencyCode), currencyCode);
}

/** Integer-safe division of minor units by count (e.g. AOV). */
export function divideMinorUnits(totalMinor: number, count: number, currencyCode: string = 'GBP'): number {
  if (count <= 0 || !Number.isFinite(totalMinor)) return 0;
  return fromMinorUnits(Math.round(totalMinor / count), currencyCode);
}

/** Format a monetary value for CSV using the currency's minor-unit precision. */
export function formatCsvMoney(amount: number, currencyCode: string = 'GBP'): string {
  const decimals = getCurrencyDecimals(currencyCode);
  return roundCurrencyMoney(amount, currencyCode).toFixed(decimals);
}

/** Percentage rounded to 1 decimal place (0 when denominator <= 0). */
export function safePercent(part: number, total: number): number {
  if (total <= 0 || !Number.isFinite(part) || !Number.isFinite(total)) return 0;
  return Math.round((part / total) * 1000) / 10;
}

/**
 * Period-over-period percentage delta rounded to 1 decimal place.
 * Returns null when previous is 0 (avoids misleading Infinity%).
 */
export function percentDelta(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) {
    return null;
  }
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}
