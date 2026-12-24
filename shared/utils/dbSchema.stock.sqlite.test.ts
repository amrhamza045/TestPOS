/**
 * v19 — single source of truth for variant stock.
 * Runs the real DDL and the KV → product_variants data migration on node's SQLite.
 */
import { initializeSchema, LATEST_DB_VERSION, migrateOfflineStockToVariants } from './dbSchema';
import { openDb } from '../../tests/helpers/nodeSqliteAdapter';

const seedKv = async (db: ReturnType<typeof openDb>, key: string, value: unknown) => {
  await db.runAsync(
    'INSERT INTO key_value_store (key, value, created_at, updated_at) VALUES (?, ?, 1, 1) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, JSON.stringify(value)]
  );
};

const catalogue = [
  {
    id: 'shirt',
    title: 'Oxford shirt',
    variants: [
      { id: 'shirt-s', title: 'S', sku: 'SH-S', barcode: '111', price: 20, inventoryQuantity: 4 },
      { id: 'shirt-m', title: 'M', sku: 'SH-M', barcode: '222', price: 20, inventoryQuantity: 7 },
    ],
  },
  {
    id: 'mug',
    title: 'Mug',
    variants: [{ id: 'mug-1', title: 'Default', sku: 'MUG', barcode: '333', price: 5, inventoryQuantity: 9 }],
  },
];

describe('schema v19 — variant stock', () => {
  it('reaches the latest version on a fresh database', async () => {
    const db = openDb();
    await initializeSchema(db);
    const { user_version } = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!;
    expect(user_version).toBe(LATEST_DB_VERSION);
    expect(LATEST_DB_VERSION).toBeGreaterThanOrEqual(19);
  });

  it('drops the products foreign key from product_variants (offline catalogue has no products row)', async () => {
    const db = openDb();
    await initializeSchema(db);
    const fks = await db.getAllAsync('PRAGMA foreign_key_list(product_variants)');
    expect(fks).toHaveLength(0);
    await expect(
      db.runAsync(
        `INSERT INTO product_variants (id, product_id, title, price, created_at, updated_at) VALUES ('v1', 'no-such-product', 'S', 1, 1, 1)`
      )
    ).resolves.toBeDefined();
  });

  it('moves catalogue stock into variant rows and applies the inventory ledger on top', async () => {
    const db = openDb();
    await initializeSchema(db);
    await seedKv(db, 'offline_local_products', catalogue);
    await seedKv(db, 'offline_local_inventory', {
      'shirt::shirt-s': { quantity: 2 }, // sales moved this below the catalogue value
      'shirt::shirt-m': { quantity: 7 },
      mug: { quantity: 11 }, // legacy product-level key → first variant
    });

    const report = await migrateOfflineStockToVariants(db);

    expect(report).toEqual({ variantsWritten: 3, ledgerApplied: 3, orphanLedgerEntries: 0 });
    const qty = async (id: string) =>
      (await db.getFirstAsync<{ inventory_quantity: number }>('SELECT inventory_quantity FROM product_variants WHERE id = ?', [id]))!
        .inventory_quantity;
    expect(await qty('shirt-s')).toBe(2);
    expect(await qty('shirt-m')).toBe(7);
    expect(await qty('mug-1')).toBe(11);
  });

  it('removes stock from the catalogue blob and deletes the ledger key', async () => {
    const db = openDb();
    await initializeSchema(db);
    await seedKv(db, 'offline_local_products', catalogue);
    await seedKv(db, 'offline_local_inventory', { mug: { quantity: 1 } });

    await migrateOfflineStockToVariants(db);

    const blob = await db.getFirstAsync<{ value: string }>("SELECT value FROM key_value_store WHERE key = 'offline_local_products'");
    expect(blob!.value).not.toMatch(/inventoryQuantity/);
    expect(blob!.value).toMatch(/"sku":"SH-S"/); // metadata kept
    const ledger = await db.getFirstAsync("SELECT key FROM key_value_store WHERE key = 'offline_local_inventory'");
    expect(ledger).toBeNull();
  });

  it('counts ledger entries whose variant no longer exists instead of inventing a row', async () => {
    const db = openDb();
    await initializeSchema(db);
    await seedKv(db, 'offline_local_products', catalogue);
    await seedKv(db, 'offline_local_inventory', { 'shirt::gone': { quantity: 5 } });

    const report = await migrateOfflineStockToVariants(db);

    expect(report.orphanLedgerEntries).toBe(1);
    expect(report.ledgerApplied).toBe(0);
  });

  it('is idempotent: a second run changes nothing', async () => {
    const db = openDb();
    await initializeSchema(db);
    await seedKv(db, 'offline_local_products', catalogue);
    await seedKv(db, 'offline_local_inventory', { mug: { quantity: 3 } });
    await migrateOfflineStockToVariants(db);

    const second = await migrateOfflineStockToVariants(db);

    expect(second).toEqual({ variantsWritten: 3, ledgerApplied: 0, orphanLedgerEntries: 0 });
    const row = await db.getFirstAsync<{ inventory_quantity: number }>(
      "SELECT inventory_quantity FROM product_variants WHERE id = 'mug-1'"
    );
    expect(row!.inventory_quantity).toBe(3);
  });
});
