import type { SQLiteDatabase } from 'expo-sqlite';

jest.mock('expo-sqlite', () => {
  const { openDb } = require('../../../tests/helpers/nodeSqliteAdapter');
  const real = openDb();
  return {
    openDatabaseAsync: jest.fn(async () => real),
    openDatabaseSync: jest.fn(() => real),
  };
});

let counter = 0;
jest.mock('../../../shared/utils/uuid', () => ({
  generateUUID: () => `c-uuid-${++counter}`,
}));

jest.mock('../../../shared/services/audit/AuditLogService', () => ({
  auditLogService: { log: jest.fn().mockResolvedValue(undefined) },
}));

const mockUpdateInventory = jest.fn().mockResolvedValue({ successful: 1, failed: 0, errors: [] });
jest.mock('../../inventory/services/InventoryServiceFactory', () => ({
  InventoryServiceFactory: {
    getInstance: () => ({
      getService: () => ({ updateInventory: mockUpdateInventory }),
    }),
  },
}));

jest.mock('../../authentication/services/permissions/PermissionService', () => ({
  permissionService: { can: jest.fn().mockResolvedValue(true) },
}));

import { db } from '../../../shared/utils/db';
import { initializeSchema } from '../../../shared/utils/dbSchema';
import { permissionService } from '../../authentication/services/permissions/PermissionService';
import { inventoryCountService } from './InventoryCountService';
import { ECommercePlatform } from '../../../shared/utils/platforms';

const realDb = db as unknown as SQLiteDatabase;

describe('InventoryCountService', () => {
  beforeEach(async () => {
    await initializeSchema(realDb);
    await realDb.runAsync('DELETE FROM inventory_count_items');
    await realDb.runAsync('DELETE FROM inventory_counts');
    jest.clearAllMocks();
    (permissionService.can as jest.Mock).mockResolvedValue(true);
    mockUpdateInventory.mockResolvedValue({ successful: 1, failed: 0, errors: [] });
  });

  it('snapshots items, pushes stock_count variance adjustments, and blocks double finalise', async () => {
    const countId = await inventoryCountService.startCount(
      [
        { productId: 'p1', variantId: 'v1', productName: 'Polo S', sku: 'PL-S', expectedQty: 10 },
        { productId: 'p2', variantId: null, productName: 'Polo M', expectedQty: 5 },
      ],
      'mgr-1'
    );
    const items = await inventoryCountService.findCountItems(countId);
    await inventoryCountService.updateCountedQty(items[0].id, 8);
    // Uncounted line excluded

    const res = await inventoryCountService.finaliseCount(countId, ECommercePlatform.OFFLINE, 'mgr-1');
    expect(res.success).toBe(true);
    expect(res.adjustedLines).toBe(1);
    expect(res.totalVariance).toBe(-2);
    expect(mockUpdateInventory).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          productId: 'p1',
          variantId: 'v1',
          quantity: 8,
          adjustment: false,
          reason: 'stock_count',
          referenceType: 'inventory_count',
          referenceId: countId,
        }),
      ])
    );

    const retry = await inventoryCountService.finaliseCount(countId, ECommercePlatform.OFFLINE, 'mgr-1');
    expect(retry.success).toBe(false);
  });

  it('discards an in-progress count without pushing inventory and rejects missing actor', async () => {
    const countId = await inventoryCountService.startCount([{ productId: 'p1', productName: 'Item', expectedQty: 4 }], 'mgr-1');
    await expect(inventoryCountService.discardCount(countId)).rejects.toThrow(/inventory:count/);
    await inventoryCountService.discardCount(countId, 'mgr-1');
    expect((await inventoryCountService.findCountById(countId))?.status).toBe('discarded');
    expect(mockUpdateInventory).not.toHaveBeenCalled();
  });
});
