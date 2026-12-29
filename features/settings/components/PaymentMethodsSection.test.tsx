import React from 'react';
import { renderUi, hasText, pressByText, act } from '../../../tests/testUtils';
import { PaymentMethodsSection } from './PaymentMethodsSection';

jest.mock('../../../shared/hooks/useTranslate', () => ({ useTranslate: () => ({ t: (k: string) => k }) }));

const mockReload = jest.fn();
jest.mock('../../payments/hooks/usePaymentMethods', () => ({
  usePaymentMethods: () => ({ methods: [], status: 'ready', reload: mockReload }),
}));

jest.mock('../../payments/services/PaymentMethodsConfigService', () => {
  class PaymentMethodsError extends Error {
    constructor(public readonly code: string) {
      super(code);
    }
  }
  return {
    PaymentMethodsError,
    paymentMethodsConfigService: { add: jest.fn(), update: jest.fn(), remove: jest.fn() },
  };
});

import { paymentMethodsConfigService, PaymentMethodsError } from '../../payments/services/PaymentMethodsConfigService';

const field = (tree: Awaited<ReturnType<typeof renderUi>>, label: string) =>
  tree.root.findAll(
    (n: { props: Record<string, unknown> }) => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function'
  )[0];

describe('PaymentMethodsSection', () => {
  beforeEach(() => jest.clearAllMocks());

  it('saves a new method with the owner’s names and switches', async () => {
    (paymentMethodsConfigService.add as jest.Mock).mockResolvedValue({ id: 'pm_1' });
    const tree = await renderUi(<PaymentMethodsSection />);
    act(() => field(tree, 'paymentMethods.fields.nameEn').props.onChangeText('InstaPay'));
    act(() => field(tree, 'paymentMethods.fields.nameAr').props.onChangeText('انستاباي'));
    await pressByText(tree, 'paymentMethods.form.add');
    expect(paymentMethodsConfigService.add).toHaveBeenCalledWith({
      nameEn: 'InstaPay',
      nameAr: 'انستاباي',
      requiresReference: true,
      requiresPhoto: false,
      enabled: true,
      showAtCheckout: true,
    });
    expect(mockReload).toHaveBeenCalled();
  });

  it('shows the translated reason when the service refuses the method', async () => {
    (paymentMethodsConfigService.add as jest.Mock).mockRejectedValue(new PaymentMethodsError('nameArRequired'));
    const tree = await renderUi(<PaymentMethodsSection />);
    act(() => field(tree, 'paymentMethods.fields.nameEn').props.onChangeText('Vodafone Cash'));
    await pressByText(tree, 'paymentMethods.form.add');
    expect(hasText(tree, 'paymentMethods.errors.nameArRequired')).toBe(true);
    expect(mockReload).not.toHaveBeenCalled();
  });
});
