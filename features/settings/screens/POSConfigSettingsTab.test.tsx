import React from 'react';
import { renderUi, hasText, act } from '../../../tests/testUtils';
import POSConfigSettingsTab from './POSConfigSettingsTab';

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (k: string) => k }),
}));

jest.mock('../../platform-clients/services/config/POSConfigService', () => ({
  DEFAULT_AUTO_LOCK_MINUTES: 5,
  posConfig: {
    values: {
      storeName: 'Main Flagship',
      storeAddress: '10 Oxford St',
      storePhone: '02079460000',
      taxRate: 0.2,
      currencySymbol: '£',
      maxSyncRetries: 3,
      drawerOpenOnCash: true,
      autoLockMinutes: 5,
    },
    updateAll: jest.fn(),
  },
}));

jest.mock('../../customers/services/loyalty/LoyaltyService', () => ({
  loyaltyService: {
    getConfig: jest.fn().mockResolvedValue({ enabled: true, earnRate: 100, redeemRate: 1, expiryDays: 365 }),
  },
}));

jest.mock('../../customers/services/customer/StoreCreditService', () => ({
  storeCreditService: {
    isEnabled: jest.fn().mockResolvedValue(true),
  },
}));

describe('POSConfigSettingsTab', () => {
  it('loads store details, tax rate, and loyalty settings', async () => {
    const tree = await renderUi(<POSConfigSettingsTab />);
    expect(hasText(tree, 'settings.posConfig.storeInfo')).toBe(true);
  });
  // Switches appear in TENDER_METHODS order: cash, card, store_credit, loyalty, gift_card.
  const TENDER_ORDER = ['cash', 'card', 'store_credit', 'loyalty', 'gift_card'];
  const tenderSwitches = (tree: Awaited<ReturnType<typeof renderUi>>) =>
    tree.root.findAll(
      n => n.props.accessibilityLabel === 'settings.posConfig.payments.enabled' && typeof n.props.onValueChange === 'function'
    );

  it('shows a switch for every payment method, all on by default', async () => {
    const tree = await renderUi(<POSConfigSettingsTab />);
    const switches = tenderSwitches(tree);
    expect(switches).toHaveLength(TENDER_ORDER.length);
    for (const sw of switches) {
      expect(sw.props.value).toBe(true);
    }
  });

  it('turning a payment method off switches it off without touching the others', async () => {
    const tree = await renderUi(<POSConfigSettingsTab />);
    const cardIndex = TENDER_ORDER.indexOf('card');

    await act(async () => {
      tenderSwitches(tree)[cardIndex].props.onValueChange(false);
    });

    const after = tenderSwitches(tree);
    expect(after[cardIndex].props.value).toBe(false);
    expect(after[TENDER_ORDER.indexOf('cash')].props.value).toBe(true);
    expect(after[TENDER_ORDER.indexOf('gift_card')].props.value).toBe(true);
  });

  it('saves chosen currencyCode and matching derived currencySymbol', async () => {
    const { posConfig } = require('../../platform-clients/services/config/POSConfigService');
    const { pressByText } = require('../../../tests/testUtils');
    const tree = await renderUi(<POSConfigSettingsTab />);

    await pressByText(tree, 'Egyptian Pound (E£)');
    await pressByText(tree, 'settings.scanner.saveChanges');

    expect(posConfig.updateAll).toHaveBeenCalledWith(
      expect.objectContaining({
        currencyCode: 'EGP',
        currencySymbol: 'E£',
      })
    );
  });
});
