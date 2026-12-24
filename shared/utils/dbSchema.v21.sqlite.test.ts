/**
 * v21 — pricing schema on real SQLite: cart discount on baskets, discount
 * columns on orders and order items, and the automatic promotions table.
 */
import { initializeSchema, LATEST_DB_VERSION } from './dbSchema';
import { openDb } from '../../tests/helpers/nodeSqliteAdapter';

const columns = async (db: ReturnType<typeof openDb>, table: string) =>
  (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`)).map(c => c.name);

describe('v21 — pricing schema', () => {
  it('a fresh database has the discount columns and the promotions table', async () => {
    const db = openDb();
    await initializeSchema(db);

    expect(await columns(db, 'baskets')).toEqual(expect.arrayContaining(['cart_discount_json']));
    expect(await columns(db, 'orders')).toEqual(
      expect.arrayContaining(['line_discount_total', 'promotion_discount_total', 'cart_discount_reason', 'cart_discount_approved_by'])
    );
    expect(await columns(db, 'order_items')).toEqual(
      expect.arrayContaining([
        'line_discount',
        'line_discount_reason',
        'line_discount_approved_by',
        'promotion_discount',
        'promotion_labels',
      ])
    );
    const row = await db.getFirstAsync<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'promotions'`);
    expect(row?.name).toBe('promotions');
    const { user_version } = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!;
    expect(user_version).toBe(LATEST_DB_VERSION);
  });

  it('upgrades a v20 database, keeping existing orders with no discount', async () => {
    const db = openDb();
    await initializeSchema(db);
    // Rewind to v20: drop what v21 added, then stamp the older version.
    await db.execAsync(`
      DROP TABLE promotions;
      ALTER TABLE baskets DROP COLUMN cart_discount_json;
      ALTER TABLE orders DROP COLUMN line_discount_total;
      ALTER TABLE orders DROP COLUMN promotion_discount_total;
      ALTER TABLE orders DROP COLUMN cart_discount_reason;
      ALTER TABLE orders DROP COLUMN cart_discount_approved_by;
      ALTER TABLE order_items DROP COLUMN line_discount;
      ALTER TABLE order_items DROP COLUMN line_discount_reason;
      ALTER TABLE order_items DROP COLUMN line_discount_approved_by;
      ALTER TABLE order_items DROP COLUMN promotion_discount;
      ALTER TABLE order_items DROP COLUMN promotion_labels;
      PRAGMA user_version = 20;
    `);
    await db.runAsync(
      `INSERT INTO orders (id, subtotal, tax, total, status, created_at, updated_at) VALUES ('o-v20', 20, 0, 20, 'paid', 10, 10)`
    );

    await initializeSchema(db);

    const { user_version } = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!;
    expect(user_version).toBe(LATEST_DB_VERSION);
    const order = await db.getFirstAsync<{ total: number; line_discount_total: number | null; cart_discount_reason: string | null }>(
      'SELECT total, line_discount_total, cart_discount_reason FROM orders WHERE id = ?',
      ['o-v20']
    );
    expect(order).toEqual({ total: 20, line_discount_total: null, cart_discount_reason: null });
  });

  it('running the migration again on an up-to-date database changes nothing', async () => {
    const db = openDb();
    await initializeSchema(db);
    await db.runAsync(`INSERT INTO promotions (id, name, kind, created_at, updated_at) VALUES ('p1', 'Summer', 'season_sale', 1, 1)`);

    await expect(initializeSchema(db)).resolves.not.toThrow();

    const row = await db.getFirstAsync<{ name: string }>(`SELECT name FROM promotions WHERE id = 'p1'`);
    expect(row?.name).toBe('Summer');
  });

  it('rejects unknown promotion kinds and non-boolean flags', async () => {
    const db = openDb();
    await initializeSchema(db);

    await expect(
      db.runAsync(`INSERT INTO promotions (id, name, kind, created_at, updated_at) VALUES ('p2', 'x', 'free_lunch', 1, 1)`)
    ).rejects.toThrow();
    await expect(
      db.runAsync(`INSERT INTO promotions (id, name, kind, stackable, created_at, updated_at) VALUES ('p3', 'x', 'bundle', 7, 1, 1)`)
    ).rejects.toThrow();
  });
});
