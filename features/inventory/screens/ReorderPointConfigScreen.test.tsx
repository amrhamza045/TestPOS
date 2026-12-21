import React from 'react';
import { renderUi, hasText } from '../../../tests/testUtils';
import { lightColors } from '../../../shared/utils/theme';
import ReorderPointConfigScreen from './ReorderPointConfigScreen';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      const map: Record<string, string> = {
        'inventory.reorder.title': 'Reorder Point Configuration',
        'inventory.reorder.subtitle': 'Set reorder thresholds',
        'inventory.noProductsTitle': 'No Products Found',
        'inventory.inStockCount': `${params?.count} in stock`,
        'inventory.skuLabel': 'SKU',
        'inventory.reorder.reorderAtPrefix': 'Reorder at:',
        'inventory.reorder.reorderQtyPrefix': 'Reorder qty:',
        'inventory.reorder.vendorPrefix': 'Supplier:',
      };
      return map[key] ?? key;
    },
  }),
}));

let mockProducts = [{ id: 'p1', name: 'Oat Milk', sku: 'OM-1', stock: 12 }];

jest.mock('../../catalogue/hooks/useProducts', () => ({
  useProductsForDisplay: () => ({
    products: mockProducts,
    isLoading: false,
  }),
}));

jest.mock('../../procurement/services/VendorService', () => ({
  vendorService: {
    findAll: jest.fn().mockResolvedValue([{ id: 'v1', name: 'Dairy Co' }]),
  },
}));

jest.mock('../../procurement/services/ProcurementService', () => ({
  procurementService: {
    getAllReorderConfigs: jest
      .fn()
      .mockResolvedValue([{ product_id: 'p1', variant_id: '', reorder_point: 10, reorder_qty: 24, default_vendor_id: 'v1' }]),
    setReorderPoint: jest.fn().mockResolvedValue(undefined),
  },
}));

describe('ReorderPointConfigScreen', () => {
  beforeEach(() => {
    mockProducts = [{ id: 'p1', name: 'Oat Milk', sku: 'OM-1', stock: 12 }];
  });

  it('loads and displays product reorder point configurations and vendor name', async () => {
    const tree = await renderUi(<ReorderPointConfigScreen />);
    expect(hasText(tree, 'Reorder Point Configuration')).toBe(true);
    expect(hasText(tree, 'Oat Milk')).toBe(true);
    expect(hasText(tree, 'Dairy Co')).toBe(true);
  });

  it('shows empty state instead of spinning forever when no products exist', async () => {
    mockProducts = [];
    const tree = await renderUi(<ReorderPointConfigScreen />);
    expect(hasText(tree, 'No Products Found')).toBe(true);
  });
});
