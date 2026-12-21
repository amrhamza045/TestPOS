import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import { lightColors } from '../../../shared/utils/theme';
import InventoryScreen from './InventoryScreen';

import { mockNavigate } from '../../../tests/__mocks__/uiMocks';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({
    t: (key: string, params?: Record<string, string | number>) => {
      const map: Record<string, string> = {
        'inventory.title': 'Inventory',
        'inventory.inStockCount': `${params?.count} in stock`,
        'inventory.createPO': 'Create PO',
        'inventory.reorderNeeded': `Reorder needed (≤ ${params?.point})`,
        'inventory.filters.all': `All (${params?.count})`,
        'inventory.filters.low': `Low Stock (${params?.count})`,
        'inventory.filters.out': `Out of Stock (${params?.count})`,
        'inventory.summary.totalItems': 'Total Items',
        'inventory.summary.totalUnits': 'Total Units',
        'inventory.summary.lowStock': 'Low Stock',
        'inventory.summary.outOfStock': 'Out of Stock',
        'inventory.adjust': 'Adjust',
        'common.edit': 'Edit',
      };
      return map[key] ?? key;
    },
  }),
}));

const mockProducts = [
  {
    id: 'p1',
    name: 'Cold Brew',
    sku: 'CB-1',
    price: 4.5,
    variants: undefined as
      | undefined
      | Array<{ id: string; title: string; sku: string; barcode?: string; price: number; inventoryQuantity: number; costPrice?: number }>,
  },
];
const mockFetchProducts = jest.fn();
const mockLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };

jest.mock('../../../shared/hooks/useLogger', () => ({
  useLogger: () => mockLogger,
}));

jest.mock('../../catalogue/hooks/useProducts', () => ({
  useProductsForDisplay: () => ({
    products: mockProducts,
    isLoading: false,
    refresh: mockFetchProducts,
  }),
}));

jest.mock('../../platform-clients/hooks/useActivePlatform', () => ({
  useActivePlatform: () => ({ platform: 'offline', isResolved: true }),
}));

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

jest.mock('../../authentication/contexts/AuthProvider', () => ({
  useAuthContext: () => ({ user: { id: 'u1', role: 'manager' } }),
}));

jest.mock('../../authentication/services/permissions/PermissionService', () => ({
  permissionService: {
    can: jest.fn().mockResolvedValue(true),
  },
}));

const mockAdjustInventory = jest.fn().mockResolvedValue(true);
const mockGetInventory = jest.fn().mockResolvedValue({
  items: [{ productId: 'p1', sku: 'CB-1', quantity: 5, updatedAt: new Date() }],
});

jest.mock('../hooks/useInventory', () => ({
  useInventory: () => ({
    isLoading: false,
    error: null,
    getInventory: mockGetInventory,
    adjustInventory: mockAdjustInventory,
    setInventoryQuantity: jest.fn().mockResolvedValue(true),
  }),
}));

jest.mock('../hooks/useInventoryScanner', () => ({
  useInventoryScanner: () => ({ scanModeActive: false, toggleScanMode: jest.fn() }),
}));

const mockGetAllReorderConfigs = jest
  .fn()
  .mockResolvedValue([{ product_id: 'p1', variant_id: '', reorder_point: 8, reorder_qty: 24, default_vendor_id: 'ven-1', updated_at: 1 }]);
jest.mock('../../procurement/services/ProcurementService', () => ({
  procurementService: {
    getAllReorderConfigs: () => mockGetAllReorderConfigs(),
  },
}));

describe('InventoryScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockProducts.length = 1;
    mockProducts[0] = { id: 'p1', name: 'Cold Brew', sku: 'CB-1', price: 4.5, variants: undefined };
    mockGetInventory.mockResolvedValue({
      items: [{ productId: 'p1', sku: 'CB-1', quantity: 5, updatedAt: new Date() }],
    });
  });

  it('loads and displays inventory items, honors reorder point, adjusts quantity, and passes prefillItem to PurchaseOrders', async () => {
    const tree = await renderUi(<InventoryScreen />);
    expect(hasText(tree, 'Cold Brew')).toBe(true);
    expect(hasText(tree, '5 in stock')).toBe(true);
    expect(hasText(tree, 'Low Stock (1)')).toBe(true);

    await pressByText(tree, '+');
    expect(mockAdjustInventory).toHaveBeenCalledWith('p1', 1, undefined, {
      sku: 'CB-1',
      reason: 'manual_adjustment',
      actorId: 'u1',
    });

    await pressByText(tree, 'Create PO');
    expect(mockNavigate).toHaveBeenCalledWith('More', {
      screen: 'PurchaseOrders',
      params: {
        mode: 'create',
        prefillItem: expect.objectContaining({
          productId: 'p1',
          productName: 'Cold Brew',
          sku: 'CB-1',
          suggestedQty: 24,
          vendorId: 'ven-1',
        }),
      },
    });
  });

  it('expands multi-variant products into separate rows with variant quantities', async () => {
    mockProducts[0] = {
      id: 'p1',
      name: 'Cotton Tee',
      sku: 'TEE',
      price: 20,
      variants: [
        { id: 'v1', title: 'S', sku: 'TEE-S', barcode: '111', price: 20, inventoryQuantity: 3, costPrice: 8 },
        { id: 'v2', title: 'L', sku: 'TEE-L', barcode: '222', price: 20, inventoryQuantity: 15, costPrice: 8 },
      ],
    };
    mockGetInventory.mockResolvedValue({
      items: [
        { productId: 'p1', variantId: 'v1', sku: 'TEE-S', quantity: 3, updatedAt: new Date() },
        { productId: 'p1', variantId: 'v2', sku: 'TEE-L', quantity: 15, updatedAt: new Date() },
      ],
    });

    const tree = await renderUi(<InventoryScreen />);
    expect(hasText(tree, 'Cotton Tee — S')).toBe(true);
    expect(hasText(tree, 'Cotton Tee — L')).toBe(true);
    expect(hasText(tree, '3 in stock')).toBe(true);
    expect(hasText(tree, '15 in stock')).toBe(true);
  });
});
