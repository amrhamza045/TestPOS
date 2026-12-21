import { useMemo } from 'react';
import { useEcommerceSettings } from './useEcommerceSettings';
import { CURRENCIES, getCurrencyInfo } from '../../../shared/utils/currency';
import { posConfig } from '../services/config/POSConfigService';

/**
 * Hook that returns currency information for the currently configured currency.
 * Returns an object with symbol, code, and full currency info.
 * Falls back to GBP if no currency is configured.
 */
export const useCurrency = () => {
  const { ecommerceSettings } = useEcommerceSettings();

  const currencyData = useMemo(() => {
    const posCode = CURRENCIES.find(c => c.symbol === posConfig.values.currencySymbol)?.code;
    const code = ecommerceSettings?.offline?.currency || posCode || 'GBP';
    const info = getCurrencyInfo(code);
    const symbol = info?.symbol || posConfig.values.currencySymbol || '£';

    return {
      code,
      symbol,
      info,
    };
  }, [ecommerceSettings?.offline?.currency, posConfig.values.currencySymbol]);

  return currencyData;
};
