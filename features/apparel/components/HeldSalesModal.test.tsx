import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { HeldSalesModal } from './HeldSalesModal';

const held = {
  id: 'h1',
  name: 'Mrs Adel',
  items: [{ productId: 'dress', name: 'Dress', price: 80, quantity: 1, variantId: 'dress-s' }],
  createdAt: new Date('2026-12-20T10:00:00Z'),
};

function fakeService(sales = [held]) {
  return {
    hold: jest.fn(async () => held),
    list: jest.fn(async () => sales),
    resume: jest.fn(async () => held),
    cancel: jest.fn(async () => undefined),
  };
}

describe('HeldSalesModal', () => {
  it('lists held sales by name', async () => {
    const tree = await renderUi(
      <HeldSalesModal visible onClose={jest.fn()} basketItems={[]} onClearBasket={jest.fn()} onResume={jest.fn()} service={fakeService()} />
    );
    expect(hasText(tree, 'Mrs Adel')).toBe(true);
  });

  it('resumes into the basket first, then marks the sale resumed and closes', async () => {
    const service = fakeService();
    const onResume = jest.fn(async () => undefined);
    const onClose = jest.fn();
    const tree = await renderUi(
      <HeldSalesModal visible onClose={onClose} basketItems={[]} onClearBasket={jest.fn()} onResume={onResume} service={service} />
    );
    await pressByText(tree, 'apparel.hold.resume');

    expect(onResume).toHaveBeenCalledWith(held.items);
    expect(service.resume).toHaveBeenCalledWith('h1');
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps the held sale when the basket refuses the resume', async () => {
    const service = fakeService();
    const onResume = jest.fn(async () => {
      throw new Error('The current sale has items.');
    });
    const tree = await renderUi(
      <HeldSalesModal visible onClose={jest.fn()} basketItems={[]} onClearBasket={jest.fn()} onResume={onResume} service={service} />
    );
    await pressByText(tree, 'apparel.hold.resume');

    expect(service.resume).not.toHaveBeenCalled();
    expect(hasText(tree, 'The current sale has items.')).toBe(true);
  });

  it('asks for a name before holding', async () => {
    const service = fakeService([]);
    const tree = await renderUi(
      <HeldSalesModal
        visible
        onClose={jest.fn()}
        basketItems={[{ id: 'x', productId: 'p', name: 'P', price: 1, quantity: 1 } as never]}
        onClearBasket={jest.fn()}
        onResume={jest.fn()}
        service={service}
      />
    );
    await pressByText(tree, 'apparel.hold.holdAction');

    expect(service.hold).not.toHaveBeenCalled();
    expect(hasText(tree, 'apparel.hold.needName')).toBe(true);
  });
});
