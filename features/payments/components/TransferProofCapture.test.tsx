import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { TransferProofCapture } from './TransferProofCapture';

jest.mock('../../../shared/hooks/useTranslate', () => ({ useTranslate: () => ({ t: (k: string) => k }) }));
jest.mock('expo-camera', () => {
  const React = require('react');
  return {
    CameraView: React.forwardRef(() => null),
    useCameraPermissions: () => [{ granted: true }, jest.fn()],
  };
});
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  makeDirectoryAsync: jest.fn(async () => undefined),
  copyAsync: jest.fn(async () => undefined),
}));

describe('TransferProofCapture', () => {
  it('offers to take a photo when none is saved', async () => {
    const tree = await renderUi(<TransferProofCapture photoUri={null} onCapture={jest.fn()} onClear={jest.fn()} />);
    expect(hasText(tree, 'paymentMethods.proof.take')).toBe(true);
    expect(hasText(tree, 'paymentMethods.proof.retake')).toBe(false);
  });

  it('offers to retake or remove the photo once one is saved', async () => {
    const onClear = jest.fn();
    const tree = await renderUi(
      <TransferProofCapture photoUri="file:///docs/payment-proofs/proof-1.jpg" onCapture={jest.fn()} onClear={onClear} />
    );
    expect(hasText(tree, 'paymentMethods.proof.retake')).toBe(true);
    await pressByText(tree, 'paymentMethods.proof.remove');
    expect(onClear).toHaveBeenCalled();
  });
});
