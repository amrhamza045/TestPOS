import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import InventoryCountScreen from './InventoryCountScreen';
import { inventoryCountService } from '../services/InventoryCountService';

import { useRoute } from '../../../tests/__mocks__/uiMocks';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: require('../../../shared/utils/theme').lightColors }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({
    t: (key: string, params?: Record<string, unknown>) => (params?.id ? `${key}:${params.id}` : key),
  }),
}));

jest.mock('../../authentication/contexts/AuthProvider', () => ({
  useAuthContext: () => ({ user: { id: 'u1', role: 'admin' } }),
}));

jest.mock('../../platform-clients/hooks/useEcommerceSettings', () => ({
  useEcommerceSettings: () => ({ ecommerceSettings: { platform: 'offline' } }),
}));

jest.mock('../services/InventoryCountService', () => ({
  inventoryCountService: {
    findAllCounts: jest.fn(),
    findCountItems: jest.fn(),
    findCountById: jest.fn(),
    startCount: jest.fn(),
    updateCountedQty: jest.fn(),
    finaliseCount: jest.fn(),
    discardCount: jest.fn(),
  },
}));

describe('InventoryCountScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useRoute as jest.Mock).mockReturnValue({ key: 'count', name: 'InventoryCount', params: undefined });
    (inventoryCountService.findAllCounts as jest.Mock).mockResolvedValue([
      { id: 'cnt-87654321', status: 'in_progress', started_by: 'u1', started_at: 1700000000000, completed_at: null, notes: null },
    ]);
    (inventoryCountService.findCountItems as jest.Mock).mockResolvedValue([
      {
        id: 'ci-1',
        count_id: 'cnt-87654321',
        product_id: 'p1',
        variant_id: null,
        product_name: 'Chai Syrup',
        sku: 'CS-1',
        expected_qty: 12,
        counted_qty: 11,
      },
    ]);
  });

  it('lists count sessions with Start Count button and opens active session on tap', async () => {
    const tree = await renderUi(<InventoryCountScreen />);
    expect(hasText(tree, 'purchases.count.startBtn')).toBe(true);
    expect(hasText(tree, 'purchases.count.sessionTitle:87654321')).toBe(true);

    await pressByText(tree, 'purchases.count.sessionTitle:87654321');
    expect(hasText(tree, 'Chai Syrup')).toBe(true);
    expect(hasText(tree, 'purchases.count.finalise')).toBe(true);
  });
});
