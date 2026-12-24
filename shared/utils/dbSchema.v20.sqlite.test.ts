/**
 * v20 — apparel selling schema on real SQLite: salesperson columns on sales,
 * held sales, layaways (+ payments) and alteration requests.
 */
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { initializeSchema, LATEST_DB_VERSION } from './dbSchema';
import { NodeSqliteAdapter, openDb } from '../../tests/helpers/nodeSqliteAdapter';

describe('v20 — apparel selling schema', () => {
  it('a fresh database gets the salesperson columns and the four apparel tables', async () => {
    const db = openDb();
    await initializeSchema(db);

    const orderCols = (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(orders)`)).map(c => c.name);
    const itemCols = (await db.getAllAsync<{ name: string }>(`PRAGMA table_info(order_items)`)).map(c => c.name);
    expect(orderCols).toEqual(expect.arrayContaining(['salesperson_id', 'salesperson_name']));
    expect(itemCols).toEqual(expect.arrayContaining(['salesperson_id', 'salesperson_name']));

    for (const table of ['held_sales', 'layaways', 'layaway_payments', 'alteration_requests']) {
      const row = await db.getFirstAsync<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`, [table]);
      expect(row?.name).toBe(table);
    }
  });

  it('upgrades a v19 database, keeping existing sales with no salesperson', async () => {
    const real = new DatabaseSync(':memory:');
    const db = new NodeSqliteAdapter(real) as unknown as SQLiteDatabase;

    await db.execAsync(`
      CREATE TABLE orders (id TEXT PRIMARY KEY NOT NULL, subtotal REAL NOT NULL, tax REAL NOT NULL, total REAL NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
      CREATE TABLE order_items (id TEXT PRIMARY KEY NOT NULL, order_id TEXT NOT NULL, product_id TEXT NOT NULL, name TEXT NOT NULL, price REAL NOT NULL, quantity INTEGER NOT NULL);
      INSERT INTO orders (id, subtotal, tax, total, status, created_at, updated_at) VALUES ('o-old', 20, 0, 20, 'paid', 10, 10);
      INSERT INTO order_items (id, order_id, product_id, name, price, quantity) VALUES ('oi-old', 'o-old', 'shirt', 'Shirt', 20, 1);
      PRAGMA user_version = 19;
    `);

    await initializeSchema(db);

    const { user_version } = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!;
    expect(user_version).toBe(LATEST_DB_VERSION);

    const order = await db.getFirstAsync<{ total: number; salesperson_id: string | null; salesperson_name: string | null }>(
      'SELECT total, salesperson_id, salesperson_name FROM orders WHERE id = ?',
      ['o-old']
    );
    expect(order).toEqual({ total: 20, salesperson_id: null, salesperson_name: null });

    const item = await db.getFirstAsync<{ name: string; salesperson_id: string | null }>(
      'SELECT name, salesperson_id FROM order_items WHERE id = ?',
      ['oi-old']
    );
    expect(item).toEqual({ name: 'Shirt', salesperson_id: null });

    real.close();
  });

  it('running the migration again on an up-to-date database changes nothing', async () => {
    const db = openDb();
    await initializeSchema(db);
    await db.runAsync(`INSERT INTO held_sales (id, name, items_json, created_at, updated_at) VALUES ('h1', 'Fitting room', '[]', 1, 1)`);

    await expect(initializeSchema(db)).resolves.not.toThrow();

    const row = await db.getFirstAsync<{ name: string }>(`SELECT name FROM held_sales WHERE id = 'h1'`);
    expect(row?.name).toBe('Fitting room');
  });

  it('rejects unknown held-sale and layaway statuses', async () => {
    const db = openDb();
    await initializeSchema(db);

    await expect(
      db.runAsync(`INSERT INTO held_sales (id, name, items_json, status, created_at, updated_at) VALUES ('h2', 'x', '[]', 'lost', 1, 1)`)
    ).rejects.toThrow();

    await expect(
      db.runAsync(`INSERT INTO layaways (id, items_json, total, status, created_at, updated_at) VALUES ('l2', '[]', 10, 'lost', 1, 1)`)
    ).rejects.toThrow();
  });

  it('deleting a layaway removes its payments', async () => {
    const real = new DatabaseSync(':memory:');
    const db = new NodeSqliteAdapter(real) as unknown as SQLiteDatabase;
    await initializeSchema(db);
    await db.execAsync('PRAGMA foreign_keys = ON');

    await db.runAsync(`INSERT INTO layaways (id, items_json, total, created_at, updated_at) VALUES ('l1', '[]', 100, 1, 1)`);
    await db.runAsync(`INSERT INTO layaway_payments (id, layaway_id, amount, method, created_at) VALUES ('p1', 'l1', 40, 'cash', 1)`);
    await db.runAsync(`INSERT INTO layaway_payments (id, layaway_id, amount, method, created_at) VALUES ('p2', 'l1', 20, 'card', 2)`);

    await db.runAsync(`DELETE FROM layaways WHERE id = 'l1'`);

    const left = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM layaway_payments WHERE layaway_id = 'l1'`);
    expect(left?.n).toBe(0);

    real.close();
  });
});
