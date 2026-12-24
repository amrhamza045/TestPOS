import React from 'react';
import { renderUi, hasText, pressByText, fireEvent, act } from '../../../tests/testUtils';
import { ManualDiscountModal } from './ManualDiscountModal';
import { DiscountApprovalRequiredError, DiscountValidationError } from '../domain/pricing';

const base = {
  visible: true,
  title: 'Item discount',
  currencySymbol: '$',
  onClose: jest.fn(),
};

describe('ManualDiscountModal', () => {
  it('applies a percent discount with its reason and closes', async () => {
    const apply = jest.fn(async () => undefined);
    const onClose = jest.fn();
    const tree = await renderUi(
      <ManualDiscountModal {...base} onClose={onClose} apply={apply} requestManagerApproval={async () => null} />
    );
    await act(async () => {
      fireEvent.changeText(tree.getByLabelText('pricing.discount.valueLabel'), '10');
    });
    await act(async () => {
      fireEvent.changeText(tree.getByLabelText('pricing.discount.reasonLabel'), 'Damaged packaging');
    });
    await pressByText(tree, 'pricing.discount.apply');

    expect(apply).toHaveBeenCalledWith({ kind: 'percent', value: 10, reason: 'Damaged packaging' });
    expect(onClose).toHaveBeenCalled();
  });

  it('asks a manager when the discount is above the cashier limit, then retries with the approver', async () => {
    const apply = jest
      .fn<Promise<void>, [unknown, string?]>()
      .mockRejectedValueOnce(new DiscountApprovalRequiredError())
      .mockResolvedValueOnce(undefined);
    const requestManagerApproval = jest.fn(async () => 'mgr-7');
    const tree = await renderUi(<ManualDiscountModal {...base} apply={apply} requestManagerApproval={requestManagerApproval} />);
    await act(async () => {
      fireEvent.changeText(tree.getByLabelText('pricing.discount.valueLabel'), '25');
    });
    await act(async () => {
      fireEvent.changeText(tree.getByLabelText('pricing.discount.reasonLabel'), 'Loyal customer');
    });
    await pressByText(tree, 'pricing.discount.apply');

    expect(requestManagerApproval).toHaveBeenCalled();
    expect(apply).toHaveBeenLastCalledWith({ kind: 'percent', value: 25, reason: 'Loyal customer' }, 'mgr-7');
  });

  it('keeps the modal open and explains when the manager refuses', async () => {
    const apply = jest.fn(async () => {
      throw new DiscountApprovalRequiredError();
    });
    const onClose = jest.fn();
    const tree = await renderUi(
      <ManualDiscountModal {...base} onClose={onClose} apply={apply} requestManagerApproval={async () => null} />
    );
    await act(async () => {
      fireEvent.changeText(tree.getByLabelText('pricing.discount.valueLabel'), '25');
    });
    await act(async () => {
      fireEvent.changeText(tree.getByLabelText('pricing.discount.reasonLabel'), 'Sale');
    });
    await pressByText(tree, 'pricing.discount.apply');

    expect(onClose).not.toHaveBeenCalled();
    expect(hasText(tree, 'pricing.discount.errors.approvalRefused')).toBe(true);
  });

  it('shows a translated message when the reason is missing', async () => {
    const apply = jest.fn(async () => {
      throw new DiscountValidationError('A discount needs a reason');
    });
    const tree = await renderUi(<ManualDiscountModal {...base} apply={apply} requestManagerApproval={async () => null} />);
    await act(async () => {
      fireEvent.changeText(tree.getByLabelText('pricing.discount.valueLabel'), '5');
    });
    await pressByText(tree, 'pricing.discount.apply');

    expect(hasText(tree, 'pricing.discount.errors.reason')).toBe(true);
  });

  it('rejects an empty or zero value before calling the service', async () => {
    const apply = jest.fn(async () => undefined);
    const tree = await renderUi(<ManualDiscountModal {...base} apply={apply} requestManagerApproval={async () => null} />);
    await pressByText(tree, 'pricing.discount.apply');

    expect(apply).not.toHaveBeenCalled();
    expect(hasText(tree, 'pricing.discount.errors.value')).toBe(true);
  });
});
