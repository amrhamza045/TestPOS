import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { lightColors } from '../../../shared/utils/theme';
import InventoryItemCard from './InventoryItemCard';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (key === 'inventory.inStockCount') return `${params?.count} in stock`;
      if (key === 'inventory.createPO') return 'Create PO';
      if (key === 'inventory.reorderNeeded') return `Reorder needed (≤ ${params?.point})`;
      if (key === 'inventory.skuLabel') return 'SKU';
      if (key === 'inventory.adjust') return 'Adjust';
      if (key === 'common.edit') return 'Edit';
      return key;
    },
  }),
}));

describe('InventoryItemCard', () => {
  it('renders item stock badge, reorder alert, and triggers quick adjustment & Create PO', async () => {
    const onAdjustQuantity = jest.fn();
    const onCreatePO = jest.fn();
    const item = { productId: 'p1', name: 'Filter Coffee', sku: 'FC-1', quantity: 3, reorderPoint: 5, reorderQty: 20 };

    const tree = await renderUi(
      <InventoryItemCard
        item={item}
        isEditing={false}
        editQuantity=""
        inventoryLoading={false}
        onEditQuantityChange={jest.fn()}
        onStartEdit={jest.fn()}
        onCancelEdit={jest.fn()}
        onSaveQuantity={jest.fn()}
        onAdjustQuantity={onAdjustQuantity}
        onCreatePO={onCreatePO}
      />
    );
    expect(hasText(tree, 'Filter Coffee')).toBe(true);
    expect(hasText(tree, '3 in stock')).toBe(true);
    expect(hasText(tree, 'Reorder needed (≤ 5)')).toBe(true);

    await pressByText(tree, '+');
    expect(onAdjustQuantity).toHaveBeenCalledWith('p1', 1, undefined);

    await pressByText(tree, 'Create PO');
    expect(onCreatePO).toHaveBeenCalledWith(item);
  });
});
