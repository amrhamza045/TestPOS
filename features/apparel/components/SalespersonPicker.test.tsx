import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { SalespersonPicker } from './SalespersonPicker';

const people = [
  { id: 'p1', name: 'Sara', active: true },
  { id: 'p2', name: 'Omar', active: false },
  { id: 'p3', name: 'Lina', active: true },
];

function fakeService(active: (typeof people)[number] | null = null) {
  return {
    list: jest.fn(async () => people),
    getActiveForSale: jest.fn(async () => active),
    setActiveForSale: jest.fn(async () => undefined),
  };
}

describe('SalespersonPicker', () => {
  it('offers only active salespeople', async () => {
    const tree = await renderUi(<SalespersonPicker service={fakeService()} />);
    expect(hasText(tree, 'Sara')).toBe(true);
    expect(hasText(tree, 'Lina')).toBe(true);
    expect(hasText(tree, 'Omar')).toBe(false);
  });

  it('sets the chosen salesperson for the sale and reports it', async () => {
    const service = fakeService();
    const onChange = jest.fn();
    const tree = await renderUi(<SalespersonPicker service={service} onChange={onChange} />);
    await pressByText(tree, 'Lina');
    expect(service.setActiveForSale).toHaveBeenCalledWith('p3');
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'p3' }));
  });

  it('clears the salesperson with "No salesperson"', async () => {
    const service = fakeService(people[0]);
    const tree = await renderUi(<SalespersonPicker service={service} />);
    await pressByText(tree, 'apparel.salesperson.none');
    expect(service.setActiveForSale).toHaveBeenCalledWith(null);
  });
});
