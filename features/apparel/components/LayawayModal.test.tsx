import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { LayawayModal } from './LayawayModal';

const open = (over: Record<string, unknown> = {}) => ({
  id: 'lay-1',
  items: [{ name: 'Coat' }],
  total: 100,
  amountPaid: 40,
  balanceDue: 60,
  status: 'open',
  payments: [],
  createdAt: new Date(),
  ...over,
});

function fakeService(list = [open()]) {
  return {
    create: jest.fn(async () => open({ id: 'lay-2' })),
    listOpen: jest.fn(async () => list),
    addPayment: jest.fn(async () => open()),
    complete: jest.fn(async () => open({ status: 'completed' })),
    cancel: jest.fn(async () => ({ layaway: open({ status: 'cancelled' }), refundDue: 40 })),
  } as unknown as { create: jest.Mock; listOpen: jest.Mock; addPayment: jest.Mock; complete: jest.Mock; cancel: jest.Mock };
}

describe('LayawayModal', () => {
  it('lists open layaways with paid and balance', async () => {
    const tree = await renderUi(
      <LayawayModal visible onClose={jest.fn()} basketItems={[]} onClearBasket={jest.fn()} service={fakeService()} />
    );
    expect(hasText(tree, 'Coat')).toBe(true);
    expect(hasText(tree, 'apparel.layaway.balance')).toBe(true);
  });

  it('cancels a selected layaway and shows the refund due', async () => {
    const service = fakeService();
    const tree = await renderUi(<LayawayModal visible onClose={jest.fn()} basketItems={[]} onClearBasket={jest.fn()} service={service} />);
    await pressByText(tree, 'Coat');
    await pressByText(tree, 'apparel.layaway.cancel');

    expect(service.cancel).toHaveBeenCalledWith('lay-1');
    expect(hasText(tree, 'apparel.layaway.refundDue')).toBe(true);
  });

  it('offers completion only when the balance is zero and settlement is available', async () => {
    const paid = fakeService([open({ balanceDue: 0, amountPaid: 100 })]);
    const settle = jest.fn(async () => 'order-9');
    const tree = await renderUi(
      <LayawayModal visible onClose={jest.fn()} basketItems={[]} onClearBasket={jest.fn()} service={paid} settle={settle} />
    );
    await pressByText(tree, 'Coat');
    await pressByText(tree, 'apparel.layaway.complete');

    expect(paid.complete).toHaveBeenCalledWith('lay-1', settle);
  });

  it('hides completion while a balance is still due', async () => {
    const tree = await renderUi(
      <LayawayModal visible onClose={jest.fn()} basketItems={[]} onClearBasket={jest.fn()} service={fakeService()} settle={jest.fn()} />
    );
    await pressByText(tree, 'Coat');
    expect(hasText(tree, 'apparel.layaway.complete')).toBe(false);
  });
});
