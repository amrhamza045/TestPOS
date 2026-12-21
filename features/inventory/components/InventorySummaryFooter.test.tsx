import React from 'react';
import { renderUi, hasText } from '../../../tests/testUtils';
import { lightColors } from '../../../shared/utils/theme';
import InventorySummaryFooter from './InventorySummaryFooter';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({
    t: (key: string) =>
      ({
        'inventory.summary.totalItems': 'Total Items',
        'inventory.summary.totalUnits': 'Total Units',
        'inventory.summary.lowStock': 'Low Stock',
        'inventory.summary.outOfStock': 'Out of Stock',
      })[key] ?? key,
  }),
}));

describe('InventorySummaryFooter', () => {
  it('returns null when empty and renders summary counts including total units when populated', async () => {
    const emptyTree = await renderUi(<InventorySummaryFooter items={[]} />);
    expect(emptyTree.toJSON()).toBeNull();

    const tree = await renderUi(
      <InventorySummaryFooter
        items={[
          { productId: '1', name: 'A', quantity: 15 },
          { productId: '2', name: 'B', quantity: 3 },
          { productId: '3', name: 'C', quantity: 0 },
        ]}
      />
    );
    expect(hasText(tree, 'Total Items')).toBe(true);
    expect(hasText(tree, 'Total Units')).toBe(true);
    expect(hasText(tree, '18')).toBe(true);
    expect(hasText(tree, 'Low Stock')).toBe(true);
    expect(hasText(tree, 'Out of Stock')).toBe(true);
  });
});
