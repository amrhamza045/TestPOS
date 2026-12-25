import React from 'react';
import { Alert } from 'react-native';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import OfflineSetupStep, { OfflineStoreConfig } from './OfflineSetupStep';

describe('OfflineSetupStep', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('requires store name, validates tax rate, and allows finishing without categories or products', async () => {
    const onComplete = jest.fn();
    const emptyConfig: OfflineStoreConfig = { storeName: '', storeAddress: '', categories: [], currency: 'GBP', taxRate: '0' };

    const emptyTree = await renderUi(
      <OfflineSetupStep config={emptyConfig} setConfig={jest.fn()} onBack={jest.fn()} onComplete={onComplete} />
    );
    expect(hasText(emptyTree, 'Set Up Your Store')).toBe(true);

    await pressByText(emptyTree, 'Continue');
    expect(Alert.alert).toHaveBeenCalledWith('Validation', 'Please enter your store name.');
    expect(onComplete).not.toHaveBeenCalled();

    const invalidTaxConfig: OfflineStoreConfig = {
      storeName: 'Corner Café',
      storeAddress: '1 High St',
      currency: 'EGP',
      taxRate: '150',
      categories: [],
    };
    const invalidTaxTree = await renderUi(
      <OfflineSetupStep config={invalidTaxConfig} setConfig={jest.fn()} onBack={jest.fn()} onComplete={onComplete} />
    );
    await pressByText(invalidTaxTree, 'Continue');
    expect(Alert.alert).toHaveBeenCalledWith('Validation', 'Tax rate must be a number between 0 and 100.');
    expect(onComplete).not.toHaveBeenCalled();

    const validConfig: OfflineStoreConfig = {
      storeName: 'Corner Café',
      storeAddress: '1 High St',
      currency: 'EGP',
      taxRate: '14',
      categories: [],
    };
    const validTree = await renderUi(
      <OfflineSetupStep config={validConfig} setConfig={jest.fn()} onBack={jest.fn()} onComplete={onComplete} />
    );
    await pressByText(validTree, 'Continue');
    expect(onComplete).toHaveBeenCalledWith(validConfig);
  });
});
