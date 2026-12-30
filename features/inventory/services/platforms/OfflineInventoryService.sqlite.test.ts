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

  it('C1: retrying the same sale line does not move stock twice', async () => {
    const line = {
      productId: 'shirt',
      variantId: 'shirt-s',
      quantity: -2,
      adjustment: true,
      reason: 'sale' as const,
      referenceType: 'order' as const,
      referenceId: 'o1',
    };

    const first = await service.updateInventory([line]);
    const second = await service.updateInventory([line]);

    expect(first).toEqual({ successful: 1, failed: 0, errors: [] });
    expect(second).toEqual({ successful: 1, failed: 0, skipped: 1, errors: [] });
    expect(await stockOf('shirt-s')).toBe(2);
    expect(await stockMovementRepository.hasLineMovement('order', 'o1', 'sale', 'shirt', 'shirt-s')).toBe(true);
    expect(await stockMovementRepository.hasLineMovement('order', 'o1', 'sale', 'shirt', 'shirt-m')).toBe(false);
    expect((await stockMovementRepository.queryMovements({ reason: 'sale' })).totalCount).toBe(1);
  });

  it('C1: retrying a partially failed sale applies only the missing line', async () => {
    const first = await service.updateInventory([
      {
        productId: 'shirt',
        variantId: 'shirt-s',
        quantity: -1,
        adjustment: true,
        reason: 'sale',
        referenceType: 'order',
        referenceId: 'o2',
      },
      {
        productId: 'shirt',
        variantId: 'missing',
        quantity: -1,
        adjustment: true,
        reason: 'sale',
        referenceType: 'order',
        referenceId: 'o2',
      },
    ]);
    expect(first.failed).toBe(1);
    expect(await stockOf('shirt-s')).toBe(3);

    const retry = await service.updateInventory([
      {
        productId: 'shirt',
        variantId: 'shirt-s',
        quantity: -1,
        adjustment: true,
        reason: 'sale',
        referenceType: 'order',
        referenceId: 'o2',
      },
      {
        productId: 'shirt',
        variantId: 'shirt-m',
        quantity: -1,
        adjustment: true,
        reason: 'sale',
        referenceType: 'order',
        referenceId: 'o2',
      },
    ]);

    expect(retry).toEqual({ successful: 2, failed: 0, skipped: 1, errors: [] });
    expect(await stockOf('shirt-s')).toBe(3);
    expect(await stockOf('shirt-m')).toBe(6);
  });

  it('C1: duplicate lines within a single call both apply, but the whole call is idempotent on retry', async () => {
    const lines = [
      {
        productId: 'shirt',
        variantId: 'shirt-s',
        quantity: -1,
        adjustment: true,
        reason: 'sale' as const,
        referenceType: 'order' as const,
        referenceId: 'o4',
      },
      {
        productId: 'shirt',
        variantId: 'shirt-s',
        quantity: -1,
        adjustment: true,
        reason: 'sale' as const,
        referenceType: 'order' as const,
        referenceId: 'o4',
      },
    ];

    await service.updateInventory(lines);
    expect(await stockOf('shirt-s')).toBe(2);

    const retry = await service.updateInventory(lines);
    expect(retry.skipped).toBe(2);
    expect(await stockOf('shirt-s')).toBe(2);
  });

  it('C1: return and exchange-reversal lines are idempotent per reason', async () => {
    const returnLine = {
      productId: 'shirt',
      variantId: 'shirt-m',
      quantity: 2,
      adjustment: true,
      reason: 'return' as const,
      referenceType: 'return' as const,
      referenceId: 'r10',
    };
    await service.updateInventory([returnLine]);
    const returnRetry = await service.updateInventory([returnLine]);
    expect(returnRetry.skipped).toBe(1);
    expect(await stockOf('shirt-m')).toBe(9);

    const reversalLine = {
      productId: 'shirt',
      variantId: 'shirt-m',
      quantity: -2,
      adjustment: true,
      reason: 'exchange' as const,
      referenceType: 'return' as const,
      referenceId: 'r10',
    };
    await service.updateInventory([reversalLine]);
    await service.updateInventory([reversalLine]);
    expect(await stockOf('shirt-m')).toBe(7);
  });

  it('C1: offline- prefixed and unprefixed product ids share one idempotent line', async () => {
    const saleLine = (productId: string, variantId: string, referenceId: string) => ({
      productId,
      variantId,
      quantity: -2,
      adjustment: true,
      reason: 'sale' as const,
      referenceType: 'order' as const,
      referenceId,
    });

    // Prefixed first, unprefixed retry: must skip, not double-apply.
    const first = await service.updateInventory([saleLine('offline-shirt', 'shirt-s', 'o-prefix')]);
    const second = await service.updateInventory([saleLine('shirt', 'shirt-s', 'o-prefix')]);
    expect(first).toEqual({ successful: 1, failed: 0, errors: [] });
    expect(second).toEqual({ successful: 1, failed: 0, skipped: 1, errors: [] });
    expect(await stockOf('shirt-s')).toBe(2);
    expect(await stockMovementRepository.hasLineMovement('order', 'o-prefix', 'sale', 'shirt', 'shirt-s')).toBe(true);
    expect((await stockMovementRepository.queryMovements({ productId: 'shirt', reason: 'sale' })).totalCount).toBe(1);

    // Reverse order on another order/variant: unprefixed first, prefixed retry.
    const third = await service.updateInventory([saleLine('shirt', 'shirt-m', 'o-prefix-2')]);
    const fourth = await service.updateInventory([saleLine('offline-shirt', 'shirt-m', 'o-prefix-2')]);
    expect(third.successful).toBe(1);
    expect(fourth.skipped).toBe(1);
    expect(await stockOf('shirt-m')).toBe(5);
  });

  it('C1: updates without a reference always apply', async () => {
    await service.updateInventory([{ productId: 'shirt', variantId: 'shirt-s', quantity: -1, adjustment: true, reason: 'sale' }]);
    const second = await service.updateInventory([
      { productId: 'shirt', variantId: 'shirt-s', quantity: -1, adjustment: true, reason: 'sale' },
    ]);

    expect(second.skipped).toBeUndefined();
    expect(await stockOf('shirt-s')).toBe(2);
  });

  it('C1: purchase_receive against the same PO can arrive in parts', async () => {
    await service.updateInventory([
      {
        productId: 'shirt',
        variantId: 'shirt-s',
        quantity: 2,
        adjustment: true,
        reason: 'purchase_receive',
        referenceType: 'purchase_order',
        referenceId: 'po1',
      },
    ]);
    await service.updateInventory([
      {
        productId: 'shirt',
        variantId: 'shirt-s',
        quantity: 3,
        adjustment: true,
        reason: 'purchase_receive',
        referenceType: 'purchase_order',
        referenceId: 'po1',
      },
    ]);

    expect(await stockOf('shirt-s')).toBe(9);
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
