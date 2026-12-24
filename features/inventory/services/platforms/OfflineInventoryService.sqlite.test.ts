/**
 * Stock on real SQLite (node:sqlite): sales deduct, returns restock or audit
 * damage, nothing goes negative, and catalogue saves never overwrite counts.
 */
import { initializeSchema } from '../../../../shared/utils/dbSchema';
import { openDb } from '../../../../tests/helpers/nodeSqliteAdapter';

const mockDbState: { db: unknown } = { db: null };
jest.mock('../../../../shared/utils/db', () => ({
  get db() {
    return mockDbState.db;
  },
}));

const { OfflineInventoryService } = require('./OfflineInventoryService') as typeof import('./OfflineInventoryService');

const { productVariantRepository } =
  require('../../../catalogue/repositories/ProductVariantRepository') as typeof import('../../../catalogue/repositories/ProductVariantRepository');

const { stockMovementRepository } = require('../StockMovementRepository') as typeof import('../StockMovementRepository');

describe('OfflineInventoryService on SQLite', () => {
  let service: InstanceType<typeof OfflineInventoryService>;

  const stockOf = async (variantId: string) => (await productVariantRepository.findById(variantId))!.inventory_quantity;

  beforeEach(async () => {
    mockDbState.db = openDb();
    await initializeSchema(mockDbState.db as never);
    await productVariantRepository.upsertMany([
      { id: 'shirt-s', productId: 'shirt', title: 'S', sku: 'SH-S', price: 20, inventoryQuantity: 4, position: 0 },
      { id: 'shirt-m', productId: 'shirt', title: 'M', sku: 'SH-M', price: 20, inventoryQuantity: 7, position: 1 },
    ]);
    service = new OfflineInventoryService();
    await service.initialize();
  });

  it('a sale deducts the sold quantity and records a sale movement', async () => {
    const result = await service.updateInventory([
      {
        productId: 'shirt',
        variantId: 'shirt-s',
        quantity: -2,
        adjustment: true,
        reason: 'sale',
        referenceType: 'order',
        referenceId: 'o1',
      },
    ]);

    expect(result).toEqual({ successful: 1, failed: 0, errors: [] });
    expect(await stockOf('shirt-s')).toBe(2);
    expect(await stockMovementRepository.hasMovement('order', 'o1', 'sale')).toBe(true);
  });

  it('a saleable return adds the quantity back', async () => {
    await service.updateInventory([{ productId: 'shirt', variantId: 'shirt-m', quantity: -1, adjustment: true, reason: 'sale' }]);
    await service.updateInventory([
      {
        productId: 'shirt',
        variantId: 'shirt-m',
        quantity: 1,
        adjustment: true,
        reason: 'return',
        referenceType: 'return',
        referenceId: 'r1',
      },
    ]);

    expect(await stockOf('shirt-m')).toBe(7);
    expect(await stockMovementRepository.hasMovement('return', 'r1', 'return')).toBe(true);
  });

  it('a damaged return leaves stock unchanged but is recorded as damage', async () => {
    await service.updateInventory([
      {
        productId: 'shirt',
        variantId: 'shirt-s',
        quantity: 0,
        adjustment: true,
        reason: 'damage',
        referenceType: 'return',
        referenceId: 'r2',
      },
    ]);

    expect(await stockOf('shirt-s')).toBe(4);
    expect(await stockMovementRepository.hasMovement('return', 'r2', 'damage')).toBe(true);
  });

  it('stock never goes below zero', async () => {
    await service.updateInventory([{ productId: 'shirt', variantId: 'shirt-s', quantity: -10, adjustment: true, reason: 'sale' }]);

    expect(await stockOf('shirt-s')).toBe(0);
  });

  it('a product-level update applies to the first variant', async () => {
    await service.updateInventory([{ productId: 'shirt', quantity: -1, adjustment: true, reason: 'sale' }]);

    expect(await stockOf('shirt-s')).toBe(3);
    expect(await stockOf('shirt-m')).toBe(7);
  });

  it('an absolute count sets the quantity', async () => {
    await service.updateInventory([{ productId: 'shirt', variantId: 'shirt-m', quantity: 9, reason: 'stock_count' }]);

    expect(await stockOf('shirt-m')).toBe(9);
  });

  it('an unknown variant fails on its own line and does not touch the others', async () => {
    const result = await service.updateInventory([
      { productId: 'shirt', variantId: 'missing', quantity: -1, adjustment: true, reason: 'sale' },
      { productId: 'shirt', variantId: 'shirt-s', quantity: -1, adjustment: true, reason: 'sale' },
    ]);

    expect(result.failed).toBe(1);
    expect(result.successful).toBe(1);
    expect(await stockOf('shirt-s')).toBe(3);
  });

  it('reports one stock line per variant', async () => {
    const result = await service.getInventory(['shirt']);

    expect(result.items.map(i => [i.variantId, i.quantity])).toEqual([
      ['shirt-s', 4],
      ['shirt-m', 7],
    ]);
  });

  it('a catalogue save with preserveStock keeps counted stock but updates metadata', async () => {
    await productVariantRepository.upsertMany(
      [{ id: 'shirt-s', productId: 'shirt', title: 'S', sku: 'SH-S', price: 25, inventoryQuantity: 99, position: 0 }],
      { preserveStock: true }
    );

    const row = await productVariantRepository.findById('shirt-s');
    expect(row!.inventory_quantity).toBe(4);
    expect(row!.price).toBe(25);
  });
});
