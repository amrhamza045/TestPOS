import React, { act } from 'react';
import { createRoot } from 'test-renderer';
import { useCurrency } from './useCurrency';
import { useEcommerceSettings } from './useEcommerceSettings';

const mockValues: { currencyCode?: string; currencySymbol?: string } = {};
const listeners = new Set<() => void>();

jest.mock('./useEcommerceSettings', () => ({
  useEcommerceSettings: jest.fn(),
}));

jest.mock('../services/config/POSConfigService', () => ({
  posConfig: {
    get values() {
      return mockValues;
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  },
}));

function mountHook() {
  let latest: ReturnType<typeof useCurrency> | null = null;
  function Harness() {
    latest = useCurrency();
    return null;
  }
  act(() => {
    createRoot().render(React.createElement(Harness));
  });
  return { get: () => latest! };
}

describe('useCurrency', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete mockValues.currencyCode;
    delete mockValues.currencySymbol;
    listeners.clear();
  });

  it('defaults to GBP (£) when no currency is configured', () => {
    (useEcommerceSettings as jest.Mock).mockReturnValue({ ecommerceSettings: { offline: {} } });
    const { get } = mountHook();
    expect(get().code).toBe('GBP');
    expect(get().symbol).toBe('£');
  });

  it('prefers posConfig.currencyCode over legacy offline.currency', () => {
    mockValues.currencyCode = 'EGP';
    mockValues.currencySymbol = '£';
    (useEcommerceSettings as jest.Mock).mockReturnValue({ ecommerceSettings: { offline: { currency: 'USD' } } });
    const { get } = mountHook();
    expect(get().code).toBe('EGP');
    expect(get().symbol).toBe('E£');
    expect(get().info?.code).toBe('EGP');
  });

  it('falls back to legacy offline.currency when posConfig.currencyCode is unset or invalid', () => {
    mockValues.currencyCode = 'INVALID';
    (useEcommerceSettings as jest.Mock).mockReturnValue({ ecommerceSettings: { offline: { currency: 'USD' } } });
    const { get } = mountHook();
    expect(get().code).toBe('USD');
    expect(get().symbol).toBe('$');
  });

  it('updates reactively when posConfig notifies subscribers', () => {
    (useEcommerceSettings as jest.Mock).mockReturnValue({ ecommerceSettings: { offline: {} } });
    const { get } = mountHook();
    expect(get().code).toBe('GBP');

    act(() => {
      mockValues.currencyCode = 'EUR';
      for (const listener of listeners) listener();
    });
    expect(get().code).toBe('EUR');
    expect(get().symbol).toBe('€');
  });
});
