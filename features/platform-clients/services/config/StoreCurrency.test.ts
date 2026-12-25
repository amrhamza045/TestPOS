jest.mock('./EcommerceSettingsStorage', () => ({
  EcommerceSettingsStorage: {
    load: jest.fn(),
  },
}));

const mockValues: { currencyCode?: string; currencySymbol?: string } = {};
jest.mock('./POSConfigService', () => ({
  posConfig: {
    get values() {
      return mockValues;
    },
  },
}));

import { EcommerceSettingsStorage } from './EcommerceSettingsStorage';
import { getStoreCurrency, getStoreCurrencyCode, resolveStoreCurrency } from './StoreCurrency';

describe('StoreCurrency', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete mockValues.currencyCode;
    delete mockValues.currencySymbol;
  });

  it('prefers canonical pos.currencyCode over legacy offline.currency', async () => {
    mockValues.currencyCode = 'egp';
    (EcommerceSettingsStorage.load as jest.Mock).mockResolvedValue({ offline: { currency: 'USD' } });
    await expect(getStoreCurrencyCode()).resolves.toBe('EGP');
  });

  it('falls back to legacy offline.currency when pos.currencyCode is missing', async () => {
    (EcommerceSettingsStorage.load as jest.Mock).mockResolvedValue({ offline: { currency: 'eur' } });
    await expect(getStoreCurrencyCode()).resolves.toBe('EUR');
  });

  it('throws when neither canonical nor legacy currency is configured', async () => {
    (EcommerceSettingsStorage.load as jest.Mock).mockResolvedValue({ offline: {} });
    await expect(getStoreCurrencyCode()).rejects.toThrow('Store currency is not configured');
  });

  it('ignores ambiguous symbols (like ¥) when resolving fallback code', () => {
    expect(resolveStoreCurrency({ posCurrencySymbol: '¥' }).code).toBe('GBP');
    expect(resolveStoreCurrency({ posCurrencySymbol: 'E£' }).code).toBe('EGP');
    mockValues.currencyCode = 'CNY';
    expect(getStoreCurrency()).toMatchObject({ code: 'CNY', symbol: '¥' });
  });
});
