import React from 'react';
import { renderUi, hasText } from '../../../tests/testUtils';
import { SalespersonPicker } from './SalespersonPicker';

describe('SalespersonPicker with no salespeople', () => {
  it('renders nothing, so stores without salespeople see no extra control', async () => {
    const service = {
      list: jest.fn(async () => []),
      getActiveForSale: jest.fn(async () => null),
      setActiveForSale: jest.fn(async () => undefined),
    };
    const tree = await renderUi(<SalespersonPicker service={service} />);
    expect(hasText(tree, 'apparel.salesperson')).toBe(false);
  });
});
