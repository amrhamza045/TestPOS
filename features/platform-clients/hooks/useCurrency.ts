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
  const posSymbol = posConfig.values.currencySymbol;

  const currencyData = useMemo(() => {
    const posCode = CURRENCIES.find(c => c.symbol === posSymbol)?.code;
    const code = ecommerceSettings?.offline?.currency || posCode || 'GBP';
    const info = getCurrencyInfo(code);
    const symbol = info?.symbol || posSymbol || '£';

    return {
      code,
      symbol,
      info,
    };
  }, [ecommerceSettings?.offline?.currency, posSymbol]);

  return currencyData;
};
