import React from 'react';
import { renderUi, pressByText, act } from '../../../tests/testUtils';
import { SplitTenderStep } from './SplitTenderStep';
import type { CustomPaymentMethod } from '../../payments/domain/customPaymentMethods';

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}));
jest.mock('../../platform-clients/hooks/useCurrency', () => ({ useCurrency: () => ({ code: 'EGP', symbol: 'E£' }) }));
jest.mock('../../payments/components/TransferProofCapture', () => ({
  TransferProofCapture: (props: { onCapture: (uri: string) => void }) => {
    const React = require('react');
    const RN = require('react-native');
    return React.createElement(
      RN.Pressable,
      { accessibilityLabel: 'stub-capture', onPress: () => props.onCapture('file:///docs/payment-proofs/proof-1.jpg') },
      React.createElement(RN.Text, null, 'stub')
    );
  },
}));

const insta: CustomPaymentMethod = {
  id: 'pm_1',
  nameEn: 'InstaPay',
  nameAr: 'انستاباي',
  requiresReference: true,
  requiresPhoto: false,
  enabled: true,
  showAtCheckout: true,
};
const vodafone: CustomPaymentMethod = {
  ...insta,
  id: 'pm_2',
  nameEn: 'Vodafone Cash',
  nameAr: 'فودافون كاش',
  requiresReference: false,
  requiresPhoto: true,
};

const base = {
  visible: true,
  orderTotal: 50,
  paymentLines: [],
  splitAmountStr: '50',
  onSplitAmountChange: jest.fn(),
  splitMethod: 'cash' as const,
  onSplitMethodChange: jest.fn(),
  paymentMode: 'cash_only' as const,
  loyaltyPoints: 0,
  storeCreditDollars: 0,
  error: null,
  isProcessing: false,
  onCompleteSplit: jest.fn(),
  onBack: jest.fn(),
  onCancel: jest.fn(),
};

const fieldByLabel = (tree: Awaited<ReturnType<typeof renderUi>>, label: string) =>
  tree.root.findAll(
    (n: { props: Record<string, unknown> }) => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function'
  )[0];

describe('SplitTenderStep custom payment methods', () => {
  it('offers the store methods alongside the built-in tenders', async () => {
    const tree = await renderUi(<SplitTenderStep {...base} customMethods={[insta, vodafone]} onAddPaymentLine={jest.fn()} />);
    const text = JSON.stringify(tree.toJSON());
    expect(text).toContain('InstaPay');
    expect(text).toContain('Vodafone Cash');
  });

  it('adds a line tagged with the method and its reference', async () => {
    const onAddPaymentLine = jest.fn();
    const tree = await renderUi(<SplitTenderStep {...base} customMethods={[insta]} onAddPaymentLine={onAddPaymentLine} />);
    await pressByText(tree, 'InstaPay');
    act(() => fieldByLabel(tree, 'paymentMethods.reference.label').props.onChangeText('  abc123 '));
    await pressByText(tree, 'payment.split.addPayment');
    expect(onAddPaymentLine).toHaveBeenCalledWith({
      method: 'other',
      amount: 50,
      customMethodId: 'pm_1',
      customMethodName: 'InstaPay',
      reference: 'abc123',
    });
  });

  it('does not add a method that needs a reference until one is typed', async () => {
    const onAddPaymentLine = jest.fn();
    const tree = await renderUi(<SplitTenderStep {...base} customMethods={[insta]} onAddPaymentLine={onAddPaymentLine} />);
    await pressByText(tree, 'InstaPay');
    await pressByText(tree, 'payment.split.addPayment');
    expect(onAddPaymentLine).not.toHaveBeenCalled();
  });

  it('does not add a method that needs a photo until one is taken', async () => {
    const onAddPaymentLine = jest.fn();
    const tree = await renderUi(<SplitTenderStep {...base} customMethods={[vodafone]} onAddPaymentLine={onAddPaymentLine} />);
    await pressByText(tree, 'Vodafone Cash');
    await pressByText(tree, 'payment.split.addPayment');
    expect(onAddPaymentLine).not.toHaveBeenCalled();

    const capture = tree.root.findAll((n: { props: Record<string, unknown> }) => n.props.accessibilityLabel === 'stub-capture')[0];
    act(() => capture.props.onPress());
    await pressByText(tree, 'payment.split.addPayment');
    expect(onAddPaymentLine).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'other', customMethodId: 'pm_2', proofPhotoUri: 'file:///docs/payment-proofs/proof-1.jpg' })
    );
  });

  it('keeps built-in tenders working when no custom method is picked', async () => {
    const onAddPaymentLine = jest.fn();
    const tree = await renderUi(<SplitTenderStep {...base} customMethods={[insta]} onAddPaymentLine={onAddPaymentLine} />);
    await pressByText(tree, 'payment.split.addPayment');
    expect(onAddPaymentLine).toHaveBeenCalledWith({ method: 'cash', amount: 50 });
  });
});

describe('SplitTenderStep opened from a saved method on the first screen', () => {
  it('starts with that method selected and adds it with its reference', async () => {
    const onAddPaymentLine = jest.fn();
    const tree = await renderUi(
      <SplitTenderStep {...base} splitAmountStr="50" customMethods={[insta]} initialCustomId="pm_1" onAddPaymentLine={onAddPaymentLine} />
    );
    act(() => fieldByLabel(tree, 'paymentMethods.reference.label').props.onChangeText('XYZ9'));
    await pressByText(tree, 'payment.split.addPayment');
    expect(onAddPaymentLine).toHaveBeenCalledWith(expect.objectContaining({ method: 'other', customMethodId: 'pm_1', reference: 'XYZ9' }));
  });
});
