import React from 'react';
import { renderUi, hasText, pressByText, fireEvent, act } from '../../../tests/testUtils';
import { CouponField } from './CouponField';

describe('CouponField', () => {
  it('sends the trimmed code and clears the input on success', async () => {
    const onApply = jest.fn(async () => undefined);
    const tree = await renderUi(<CouponField onApply={onApply} />);
    await act(async () => {
      fireEvent.changeText(tree.getByLabelText('pricing.coupon.label'), '  SUMMER10 ');
    });
    await pressByText(tree, 'pricing.coupon.apply');

    expect(onApply).toHaveBeenCalledWith('SUMMER10');
    expect(tree.getByLabelText('pricing.coupon.label').props.value).toBe('');
  });

  it('shows a translated refusal and keeps the code for correction', async () => {
    const onApply = jest.fn(async () => {
      throw new Error('Discount expired');
    });
    const tree = await renderUi(<CouponField onApply={onApply} />);
    await act(async () => {
      fireEvent.changeText(tree.getByLabelText('pricing.coupon.label'), 'OLD');
    });
    await pressByText(tree, 'pricing.coupon.apply');

    expect(hasText(tree, 'pricing.coupon.errors.invalid')).toBe(true);
    expect(hasText(tree, 'Discount expired')).toBe(false);
    expect(tree.getByLabelText('pricing.coupon.label').props.value).toBe('OLD');
  });

  it('passes the checkout refusal keys through', async () => {
    const onApply = jest.fn(async () => {
      throw new Error('pricing.coupon.errors.afterPayment');
    });
    const tree = await renderUi(<CouponField onApply={onApply} />);
    await act(async () => {
      fireEvent.changeText(tree.getByLabelText('pricing.coupon.label'), 'X');
    });
    await pressByText(tree, 'pricing.coupon.apply');

    expect(hasText(tree, 'pricing.coupon.errors.afterPayment')).toBe(true);
  });

  it('rejects an empty code without calling the service', async () => {
    const onApply = jest.fn(async () => undefined);
    const tree = await renderUi(<CouponField onApply={onApply} />);
    await pressByText(tree, 'pricing.coupon.apply');

    expect(onApply).not.toHaveBeenCalled();
    expect(hasText(tree, 'pricing.coupon.errors.empty')).toBe(true);
  });
});
