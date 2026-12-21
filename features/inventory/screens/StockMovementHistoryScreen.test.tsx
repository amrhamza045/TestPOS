import React from 'react';
import { renderUi, hasText } from '../../../tests/testUtils';
import { lightColors } from '../../../shared/utils/theme';
import StockMovementHistoryScreen from './StockMovementHistoryScreen';

jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { productId: 'p1', variantId: 'v1', itemName: 'Wool Coat — L' } }),
}));

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({
    t: (key: string) =>
      ({
        'inventory.history.title': 'Stock Movements',
        'inventory.history.entries': 'Entries',
        'inventory.history.inUnits': 'In',
        'inventory.history.outUnits': 'Out',
        'inventory.history.netUnits': 'Net',
        'inventory.history.allReasons': 'All Reasons',
        'inventory.reasons.purchase_receive': 'Purchase Received',
        'inventory.skuLabel': 'SKU',
        'inventory.costLabel': 'Cost',
      })[key] ?? key,
  }),
}));

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

jest.mock('../services/InventoryReportingService', () => ({
  inventoryReportingService: {
    getStockMovements: jest.fn().mockResolvedValue({
      movements: [
        {
          id: 'm1',
          product_id: 'p1',
          variant_id: 'v1',
          sku: 'WC-L',
          delta: 10,
          quantity_before: 2,
          quantity_after: 12,
          reason: 'purchase_receive',
          reference_type: 'purchase_order',
          reference_id: 'po-12345678',
          unit_cost_cents: 4500,
          notes: 'Initial delivery',
          actor_id: 'u1',
          created_at: 1700000000000,
        },
      ],
      totalCount: 1,
      summaryByReason: {
        purchase_receive: { count: 1, netDelta: 10, inUnits: 10, outUnits: 0 },
      },
    }),
  },
}));

describe('StockMovementHistoryScreen', () => {
  it('renders movement ledger rows, summary totals, and unit cost', async () => {
    const tree = await renderUi(<StockMovementHistoryScreen />);
    expect(hasText(tree, 'Stock Movements')).toBe(true);
    expect(hasText(tree, 'Wool Coat — L')).toBe(true);
    expect(hasText(tree, 'Purchase Received')).toBe(true);
    expect(hasText(tree, '+10')).toBe(true);
    expect(hasText(tree, '2 → 12')).toBe(true);
    expect(hasText(tree, '£45.00')).toBe(true);
    expect(hasText(tree, 'Initial delivery')).toBe(true);
  });
});
