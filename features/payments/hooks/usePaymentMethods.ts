import { useCallback, useEffect, useState } from 'react';
import { paymentMethodsConfigService } from '../services/PaymentMethodsConfigService';
import type { CustomPaymentMethod } from '../domain/customPaymentMethods';

export type PaymentMethodsStatus = 'loading' | 'ready' | 'error';

/** Owner-defined payment methods, loaded from the versioned store. */
export function usePaymentMethods() {
  const [methods, setMethods] = useState<CustomPaymentMethod[]>(() => paymentMethodsConfigService.list());
  const [status, setStatus] = useState<PaymentMethodsStatus>('loading');

  const reload = useCallback(async () => {
    try {
      setMethods(await paymentMethodsConfigService.load());
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { methods, status, reload };
}
