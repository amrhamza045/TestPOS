import { CURRENCIES, CurrencyInfo, getCurrencyInfo } from '../../../../shared/utils/currency';
import { EcommerceSettingsStorage } from './EcommerceSettingsStorage';
import { posConfig } from './POSConfigService';

export interface StoreCurrency {
  code: string;
  symbol: string;
  info: CurrencyInfo | undefined;
}

function normalizeValidCode(raw: string | undefined | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const upper = raw.trim().toUpperCase();
  return getCurrencyInfo(upper) ? upper : undefined;
}

function codeFromSymbol(symbol: string | undefined | null): string | undefined {
  if (!symbol || typeof symbol !== 'string') return undefined;
  const matches = CURRENCIES.filter(c => c.symbol === symbol);
  return matches.length === 1 ? matches[0].code : undefined;
}

/**
 * Resolve the effective currency from canonical `pos.currencyCode`,
 * falling back to legacy `offline.currency`, an unambiguous symbol match,
 * and finally `'GBP'` / `'£'` for UI display.
 */
export function resolveStoreCurrency(options: {
  posCurrencyCode?: string | null;
  posCurrencySymbol?: string | null;
  legacyOfflineCurrency?: string | null;
}): StoreCurrency {
  const code =
    normalizeValidCode(options.posCurrencyCode) ||
    normalizeValidCode(options.legacyOfflineCurrency) ||
    codeFromSymbol(options.posCurrencySymbol) ||
    'GBP';
  const info = getCurrencyInfo(code);
  const symbol = info?.symbol || options.posCurrencySymbol || '£';
  return { code, symbol, info };
}

/** Synchronous currency lookup for non-React services (e.g. receipt builders). */
export const getStoreCurrency = (): StoreCurrency =>
  resolveStoreCurrency({
    posCurrencyCode: posConfig.values.currencyCode,
    posCurrencySymbol: posConfig.values.currencySymbol,
  });

/**
 * ISO currency code of the store, as configured in settings.
 * Checks canonical `pos.currencyCode` first, then legacy `offline.currency`.
 * Throws when neither is configured so money is never moved in an assumed currency.
 */
export const getStoreCurrencyCode = async (): Promise<string> => {
  const canonical = normalizeValidCode(posConfig.values.currencyCode);
  if (canonical) return canonical;

  const settings = await EcommerceSettingsStorage.load<{ offline?: { currency?: string } }>();
  const legacy = normalizeValidCode(settings?.offline?.currency);
  if (legacy) return legacy;

  throw new Error('Store currency is not configured');
};
