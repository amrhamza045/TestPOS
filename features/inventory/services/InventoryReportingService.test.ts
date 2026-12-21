import type { SQLiteDatabase } from 'expo-sqlite';

jest.mock('expo-sqlite', () => {
  const { openDb } = require('../../../tests/helpers/nodeSqliteAdapter');
  const real = openDb();
  return {
    openDatabaseAsync: jest.fn(async () => real),
    openDatabaseSync: jest.fn(() => real),
  };
});

jest.mock('../../../shared/services/logger/LoggerFactory', () => ({
  LoggerFactory: {
    getInstance: () => ({
      createLogger: () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
    }),
  },
}));

const mockGetInventory = jest.fn();
jest.mock('./InventoryServiceFactory', () => ({
  InventoryServiceFactory: {
    getInstance: () => ({
      getService: () => ({ getInventory: mockGetInventory }),
    }),
  },
}));

const mockGetAllReorderConfigs = jest.fn();
jest.mock('../../procurement/services/ProcurementService', () => ({
  procurementService: {
    getAllReorderConfigs: () => mockGetAllReorderConfigs(),
  },
}));

import { db } from '../../../shared/utils/db';
import { initializeSchema } from '../../../shared/utils/dbSchema';
import { stockMovementRepository } from './StockMovementRepository';
import { InventoryReportingService } from './InventoryReportingService';

const realDb = db as unknown as SQLiteDatabase;

describe('InventoryReportingService', () => {
  let service: InventoryReportingService;

  beforeEach(async () => {
    jest.clearAllMocks();
    await initializeSchema(realDb);
    await realDb.runAsync('DELETE FROM stock_movements');
    await realDb.runAsync('DELETE FROM product_variants');
    service = new InventoryReportingService();
  });

  it('computes retail/cost valuation using money.ts and honestly reports missing costPrice', async () => {
    mockGetInventory.mockResolvedValue({
      items: [
        { productId: 'p1', variantId: 'v1', quantity: 10 },
        { productId: 'p1', variantId: 'v2', quantity: 0 },
        { productId: 'p2', variantId: 'v3', quantity: 4 },
      ],
    });
    mockGetAllReorderConfigs.mockResolvedValue([
      { product_id: 'p1', variant_id: 'v1', reorder_point: 12, reorder_qty: 20, default_vendor_id: 'ven-1', updated_at: 1 },
    ]);

    const report = await service.getStockValuation([
      {
        id: 'p1',
        title: 'Classic Tee',
        productType: 'Apparel',
        variants: [
          { id: 'v1', title: 'S', sku: 'TEE-S', price: 20, costPrice: 7.5, inventoryQuantity: 10, trackInventory: true },
          { id: 'v2', title: 'M', sku: 'TEE-M', price: 20, inventoryQuantity: 0, trackInventory: true },
        ],
      },
      {
        id: 'p2',
        title: 'Gift Card',
        productType: 'Cards',
        variants: [{ id: 'v3', title: 'Default', price: 50, inventoryQuantity: 4, trackInventory: false }],
      },
    ]);

    expect(report.totalSkus).toBe(2);
    expect(report.totalUnits).toBe(10);
    expect(report.totalRetailValue).toBe(200);
    expect(report.totalCostValue).toBe(75);
    expect(report.missingCostCount).toBe(1);
    expect(report.costCoveragePct).toBe(50);

    const lowOut = await service.getLowAndOutOfStock([
      {
        id: 'p1',
        title: 'Classic Tee',
        productType: 'Apparel',
        variants: [
          { id: 'v1', title: 'S', sku: 'TEE-S', price: 20, costPrice: 7.5, inventoryQuantity: 10, trackInventory: true },
          { id: 'v2', title: 'M', sku: 'TEE-M', price: 20, inventoryQuantity: 0, trackInventory: true },
        ],
      },
    ]);
    expect(lowOut.lowStock.map(i => i.variantId)).toEqual(['v1']);
    expect(lowOut.outOfStock.map(i => i.variantId)).toEqual(['v2']);
    expect(lowOut.reorderAlerts.map(i => i.variantId)).toEqual(['v1']);
  });

  it('queries stock movements with reason aggregation', async () => {
    await stockMovementRepository.recordMovements([
      {
        productId: 'p1',
        variantId: 'v1',
        sku: 'TEE-S',
        delta: 10,
        quantityBefore: 0,
        quantityAfter: 10,
        reason: 'purchase_receive',
        referenceType: 'purchase_order',
        referenceId: 'po-1',
        unitCost: 7.5,
      },
      {
        productId: 'p1',
        variantId: 'v1',
        sku: 'TEE-S',
        delta: -2,
        quantityBefore: 10,
        quantityAfter: 8,
        reason: 'damage',
      },
    ]);

    const result = await service.getStockMovements({ productId: 'p1', variantId: 'v1' });
    expect(result.totalCount).toBe(2);
    expect(result.movements[0].unit_cost_cents === 750 || result.movements[1].unit_cost_cents === 750).toBe(true);
    expect(result.summaryByReason.purchase_receive).toEqual({ count: 1, netDelta: 10, inUnits: 10, outUnits: 0 });
    expect(result.summaryByReason.damage).toEqual({ count: 1, netDelta: -2, inUnits: 0, outUnits: 2 });
  });
});
