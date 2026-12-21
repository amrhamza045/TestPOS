import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { lightColors } from '../../../shared/utils/theme';
import InventoryFilterTabs from './InventoryFilterTabs';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (key === 'inventory.filters.all') return `All (${params?.count})`;
      if (key === 'inventory.filters.low') return `Low Stock (${params?.count})`;
      if (key === 'inventory.filters.out') return `Out of Stock (${params?.count})`;
      return key;
    },
  }),
}));

describe('InventoryFilterTabs', () => {
  it('computes All, Low Stock (honoring reorderPoint), and Out of Stock counts and switches filter on tap', async () => {
    const onFilterChange = jest.fn();
    const items = [
      { productId: '1', name: 'A', quantity: 20, reorderPoint: 25 }, // low per reorderPoint
      { productId: '2', name: 'B', quantity: 4, reorderPoint: 2 }, // in stock per reorderPoint
      { productId: '3', name: 'C', quantity: 0 },
    ];
    const tree = await renderUi(<InventoryFilterTabs filter="all" items={items} onFilterChange={onFilterChange} />);
    expect(hasText(tree, 'All (3)')).toBe(true);
    expect(hasText(tree, 'Low Stock (1)')).toBe(true);
    expect(hasText(tree, 'Out of Stock (1)')).toBe(true);

    await pressByText(tree, 'Low Stock (1)');
    expect(onFilterChange).toHaveBeenCalledWith('low');
  });
});
