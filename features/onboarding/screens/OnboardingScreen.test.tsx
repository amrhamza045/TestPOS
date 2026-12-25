import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import OnboardingScreen from './OnboardingScreen';

const mockSetIsOnboarded = jest.fn();
jest.mock('../contexts/OnboardingProvider', () => ({
  useOnboardingContext: () => ({ setIsOnboarded: mockSetIsOnboarded }),
}));

jest.mock('../../platform-clients/hooks/useEcommerceSettings', () => ({
  useEcommerceSettings: () => ({
    saveSettings: jest.fn().mockResolvedValue(true),
    updateSettings: jest.fn(),
  }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (k: string) => k }),
}));

jest.mock('../../../shared/hooks/useLogger', () => ({
  useLogger: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }),
}));

jest.mock('../services/SetupProgressService', () => ({
  setupProgressService: {
    completePhase: jest.fn().mockResolvedValue(undefined),
    markOnboardingComplete: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../platform-clients/services/platform/PlatformCapabilityService', () => ({
  platformCapabilityService: {
    setPlatform: jest.fn(),
    getCapabilities: () => ({
      discounts: 'supported',
      giftCards: 'unsupported',
      refunds: 'supported',
      loyalty: 'unsupported',
      storeCredit: 'unsupported',
    }),
  },
}));

jest.mock('./PlatformSelectionStep', () => {
  const R = require('react');
  return ({ onSelectPlatform }: { onSelectPlatform: (id: string) => void }) =>
    R.createElement(
      'Button',
      { title: 'PickShopify', onPress: () => onSelectPlatform('shopify') },
      R.createElement('Text', null, 'PickShopify')
    );
});

jest.mock('./PlatformConfigurationStep', () => {
  const R = require('react');
  return ({ onComplete }: { onComplete: () => void }) =>
    R.createElement(
      'Button',
      { title: 'FinishPlatformConfig', onPress: onComplete },
      R.createElement('Text', null, 'FinishPlatformConfig')
    );
});

jest.mock('./AdminUserStep', () => {
  const R = require('react');
  return ({ onComplete }: { onComplete: () => void }) =>
    R.createElement('Button', { title: 'FinishAdminUser', onPress: onComplete }, R.createElement('Text', null, 'FinishAdminUser'));
});

jest.mock('./PaymentProviderStep', () => {
  const R = require('react');
  return ({ onNext }: { onNext: () => void }) =>
    R.createElement('Button', { title: 'FinishPaymentStep', onPress: onNext }, R.createElement('Text', null, 'FinishPaymentStep'));
});

jest.mock('./PrinterSetupStep', () => {
  const R = require('react');
  return ({ onSkip }: { onSkip: () => void }) =>
    R.createElement('Button', { title: 'SkipPrinterStep', onPress: onSkip }, R.createElement('Text', null, 'SkipPrinterStep'));
});

jest.mock('./ScannerSetupStep', () => {
  const R = require('react');
  return ({ onComplete }: { onComplete: () => void }) =>
    R.createElement('Button', { title: 'FinishScannerStep', onPress: onComplete }, R.createElement('Text', null, 'FinishScannerStep'));
});

jest.mock('./OfflineSetupStep', () => {
  const R = require('react');
  return ({ onComplete }: { onComplete: (cfg: unknown) => void }) =>
    R.createElement(
      'Button',
      {
        title: 'FinishOfflineSetup',
        onPress: () => onComplete({ storeName: 'My Shop', storeAddress: 'Main St', currency: 'EGP', taxRate: '14', categories: [] }),
      },
      R.createElement('Text', null, 'FinishOfflineSetup')
    );
});

const mockUpdateAll = jest.fn().mockResolvedValue(undefined);
jest.mock('../../platform-clients/services/config/POSConfigService', () => ({
  posConfig: {
    updateAll: (...args: unknown[]) => mockUpdateAll(...args),
  },
}));

describe('OnboardingScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('starts directly in offline setup, saves tax rate, creates admin user, and completes without platform picker', async () => {
    const tree = await renderUi(<OnboardingScreen />);
    expect(hasText(tree, 'FinishOfflineSetup')).toBe(true);
    expect(hasText(tree, 'PickShopify')).toBe(false);

    await pressByText(tree, 'FinishOfflineSetup');
    expect(mockUpdateAll).toHaveBeenCalledWith(
      expect.objectContaining({
        storeName: 'My Shop',
        taxRate: 0.14,
        currencySymbol: 'E£',
      })
    );
    expect(hasText(tree, 'FinishAdminUser')).toBe(true);

    await pressByText(tree, 'FinishAdminUser');
    expect(mockSetIsOnboarded).toHaveBeenCalledWith(true);
  });
});
