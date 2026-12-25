import { useEffect, useMemo, useState } from 'react';
import { useEcommerceSettings } from './useEcommerceSettings';
import { posConfig } from '../services/config/POSConfigService';
import { resolveStoreCurrency } from '../services/config/StoreCurrency';

/**
 * Hook that returns currency information for the currently configured currency.
 * Reads canonical `pos.currencyCode` first (with legacy `offline.currency` and
 * unambiguous symbol fallbacks) and updates whenever POS settings change.
 * Falls back to GBP (£) if no currency is configured.
 */
export const useCurrency = () => {
  const { ecommerceSettings } = useEcommerceSettings();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (typeof posConfig.subscribe !== 'function') return undefined;
    return posConfig.subscribe(() => setVersion(v => v + 1));
  }, []);

  const posCurrencyCode = posConfig.values.currencyCode;
  const posCurrencySymbol = posConfig.values.currencySymbol;
  const legacyOfflineCurrency = ecommerceSettings?.offline?.currency;

  return useMemo(() => {
    void version;
    return resolveStoreCurrency({
      posCurrencyCode,
      posCurrencySymbol,
      legacyOfflineCurrency,
    });
  }, [posCurrencyCode, posCurrencySymbol, legacyOfflineCurrency, version]);
};
