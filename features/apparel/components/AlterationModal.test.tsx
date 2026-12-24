import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { AlterationModal } from './AlterationModal';

const alteration = (status: string) => ({
  id: 'alt-1',
  orderId: 'o1',
  productName: 'Trousers',
  note: 'Hem 3cm',
  fee: 12,
  status,
  createdAt: new Date(),
});

function fakeService(status = 'in_progress') {
  return {
    create: jest.fn(async () => alteration('requested')),
    listOpen: jest.fn(async () => [alteration(status)]),
    updateStatus: jest.fn(async () => alteration('ready')),
  } as unknown as { create: jest.Mock; listOpen: jest.Mock; updateStatus: jest.Mock };
}

const order = {
  id: 'order-12345678',
  items: [{ id: 'l1', name: 'Trousers' }],
} as never;

describe('AlterationModal', () => {
  it('lists open requests with their note and fee', async () => {
    const tree = await renderUi(<AlterationModal visible onClose={jest.fn()} orders={[]} service={fakeService()} />);
    expect(hasText(tree, 'Hem 3cm')).toBe(true);
    expect(hasText(tree, 'apparel.alteration.statusLine')).toBe(true);
  });

  it('moves a request to its next status', async () => {
    const service = fakeService('in_progress');
    const tree = await renderUi(<AlterationModal visible onClose={jest.fn()} orders={[]} service={service} />);
    await pressByText(tree, 'apparel.alteration.move.ready');

    expect(service.updateStatus).toHaveBeenCalledWith('alt-1', 'ready');
  });

  it('will not create a request until an order and an item are chosen', async () => {
    const service = fakeService();
    const tree = await renderUi(<AlterationModal visible onClose={jest.fn()} orders={[order]} service={service} />);
    await pressByText(tree, 'apparel.alteration.create');

    expect(service.create).not.toHaveBeenCalled();
    expect(hasText(tree, 'apparel.alteration.errors.pickItem')).toBe(true);
  });
});
