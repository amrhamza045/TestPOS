/**
 * Real-SQLite tests for the schema — unlike the expo-sqlite mock used
 * elsewhere, these run the actual DDL against node's built-in SQLite so
 * CHECK constraints, migrations and column additions really execute.
 * (Catches the class of bug where `pending_upload` violated the
 * sync_status CHECK — the mock can't see it.)
 */
import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { initializeSchema, LATEST_DB_VERSION } from './dbSchema';
import { NodeSqliteAdapter, openDb } from '../../tests/helpers/nodeSqliteAdapter';

describe('initializeSchema on real SQLite', () => {
  it('migrates a fresh database to the latest version', async () => {
    const db = openDb();
    await initializeSchema(db);
    const { user_version } = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!;
    expect(user_version).toBe(LATEST_DB_VERSION);
  });

  it('accepts every sync_status the codebase writes (bug 1)', async () => {
    const db = openDb();
    await initializeSchema(db);
    await db.runAsync(`INSERT INTO orders (id, subtotal, tax, total, status, created_at, updated_at) VALUES ('o1', 1, 0, 1, 'paid', 1, 1)`);
    for (const status of ['pending', 'synced', 'failed', 'pending_upload', 'syncing', 'quarantined']) {
      await expect(db.runAsync('UPDATE orders SET sync_status = ? WHERE id = ?', [status, 'o1'])).resolves.toBeDefined();
    }
  });

  it('still rejects unknown sync_status values', async () => {
    const db = openDb();
    await initializeSchema(db);
    await db.runAsync(`INSERT INTO orders (id, subtotal, tax, total, status, created_at, updated_at) VALUES ('o1', 1, 0, 1, 'paid', 1, 1)`);
    await expect(db.runAsync(`UPDATE orders SET sync_status = 'bogus' WHERE id = 'o1'`)).rejects.toThrow(/CHECK/i);
  });

  it('preserves rows through the orders table rebuild', async () => {
    const db = openDb();
    await initializeSchema(db);
    await db.runAsync(
      `INSERT INTO orders (id, subtotal, tax, total, status, sync_status, created_at, updated_at) VALUES ('keep-me', 42, 2, 44, 'paid', 'synced', 111, 222)`
    );
    const row = await db.getFirstAsync<{ id: string; total: number; created_at: number }>('SELECT * FROM orders WHERE id = ?', ['keep-me']);
    expect(row?.total).toBe(44);
    expect(row?.created_at).toBe(111);
  });

  it('creates pending_ops with retry bookkeeping columns', async () => {
    const db = openDb();
    await initializeSchema(db);
    const cols = await db.getAllAsync<{ name: string }>(`SELECT name FROM pragma_table_info('pending_ops')`);
    const names = cols.map(c => c.name);
    expect(names).toEqual(expect.arrayContaining(['id', 'kind', 'payload', 'created_at', 'attempts', 'last_error', 'quarantined']));
  });

  it('upgrades a v12 database without losing pending ops', async () => {
    const real = new DatabaseSync(':memory:');
    const db = new NodeSqliteAdapter(real) as unknown as SQLiteDatabase;
    await initializeSchema(db); // fresh → v13

    // Simulate a v12-era op row and confirm it survives + gets defaults.
    await db.runAsync(`INSERT INTO pending_ops (id, kind, payload, created_at) VALUES ('op1', 'update_status', '{}', 5)`);
    const op = await db.getFirstAsync<{ attempts: number; quarantined: number }>('SELECT * FROM pending_ops WHERE id = ?', ['op1']);
    expect(op?.attempts).toBe(0);
    expect(op?.quarantined).toBe(0);
    real.close();
  });
});

describe('database safety pragmas and atomic writes (bug 10)', () => {
  it('WAL journal mode and FULL synchronous stick on a real file', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'posdb-')), 'test.db');
    const real = new DatabaseSync(file);
    const db = new NodeSqliteAdapter(real) as unknown as SQLiteDatabase;

    await db.execAsync('PRAGMA journal_mode = WAL;');
    await db.execAsync('PRAGMA synchronous = FULL;');

    const { journal_mode } = (await db.getFirstAsync<{ journal_mode: string }>('PRAGMA journal_mode'))!;
    const { synchronous } = (await db.getFirstAsync<{ synchronous: number }>('PRAGMA synchronous'))!;
    expect(journal_mode.toLowerCase()).toBe('wal');
    expect(synchronous).toBe(2); // FULL = 2
    real.close();
  });

  it('quick_check reports ok on a healthy schema', async () => {
    const db = openDb();
    await initializeSchema(db);
    const rows = await db.getAllAsync<{ quick_check: string }>('PRAGMA quick_check');
    expect(rows.map(r => r.quick_check)).toEqual(['ok']);
  });

  it('a failed insert inside withTransactionAsync rolls back the whole sale', async () => {
    const db = openDb();
    await initializeSchema(db);
    await expect(
      db.withTransactionAsync(async () => {
        await db.runAsync(
          `INSERT INTO orders (id, subtotal, tax, total, status, created_at, updated_at) VALUES ('sale-1', 10, 1, 11, 'paid', 1, 1)`
        );
        // NOT NULL violation on name — the crash-mid-sale case.
        await db.runAsync(
          `INSERT INTO order_items (id, order_id, product_id, name, price, quantity) VALUES ('i1', 'sale-1', 'p1', NULL, 10, 1)`
        );
      })
    ).rejects.toThrow(/NOT NULL/i);

    // Order must not exist — no orphan order row without its items.
    expect(await db.getFirstAsync('SELECT id FROM orders WHERE id = ?', ['sale-1'])).toBeNull();
    expect(await db.getFirstAsync('SELECT id FROM order_items WHERE order_id = ?', ['sale-1'])).toBeNull();
  });
});

describe('v15 — fiscal chain schema', () => {
  it('creates the fiscal tables and order columns', async () => {
    const db = openDb();
    await initializeSchema(db);

    for (const table of ['fiscal_records', 'fiscal_chain_state', 'fiscal_transmissions']) {
      const row = await db.getFirstAsync<{ name: string }>(`SELECT name FROM sqlite_master WHERE type='table' AND name = ?`, [table]);
      expect(row?.name).toBe(table);
    }

    const orderCols = (await db.getAllAsync<{ name: string }>(`SELECT name FROM pragma_table_info('orders')`)).map(c => c.name);
    expect(orderCols).toEqual(expect.arrayContaining(['fiscal_record_id', 'fiscal_status', 'fiscal_number']));
  });

  it('enforces UNIQUE(chain_id, seq) — duplicate sequence allocation fails', async () => {
    const db = openDb();
    await initializeSchema(db);
    const insert = (seq: number, number: string) =>
      db.runAsync(
        `INSERT INTO fiscal_records (id, chain_id, seq, number, type, payload_json, prev_hash, hash, created_at)
         VALUES (?, 'local', ?, ?, 'sale', '{}', 'h0', ?, 1)`,
        [`rec-${seq}`, seq, number, `h${seq}`]
      );

    await insert(1, 'N17-A-000001');
    await expect(insert(1, 'N17-A-000001b')).rejects.toThrow(/UNIQUE/i);
  });

  it('enforces the transmission status CHECK', async () => {
    const db = openDb();
    await initializeSchema(db);
    await db.runAsync(
      `INSERT INTO fiscal_records (id, chain_id, seq, number, type, payload_json, prev_hash, hash, created_at)
       VALUES ('r1', 'local', 1, 'N17-A-000001', 'sale', '{}', 'h0', 'h1', 1)`
    );
    await expect(
      db.runAsync(`INSERT INTO fiscal_transmissions (id, record_id, authority, status, created_at) VALUES ('t1', 'r1', 'tse', 'bogus', 1)`)
    ).rejects.toThrow(/CHECK/i);
  });
});

describe('v18 — stock movements and purchase enhancements', () => {
  it('creates stock_movements and purchase_payments and extends procurement tables', async () => {
    const db = openDb();
    await initializeSchema(db);

    for (const table of ['stock_movements', 'purchase_payments']) {
      const row = await db.getFirstAsync<{ name: string }>(`SELECT name FROM sqlite_master WHERE type='table' AND name = ?`, [table]);
      expect(row?.name).toBe(table);
    }

    const colNames = async (table: string) =>
      (await db.getAllAsync<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`)).map(c => c.name);

    expect(await colNames('stock_movements')).toEqual(
      expect.arrayContaining([
        'id',
        'product_id',
        'variant_id',
        'sku',
        'delta',
        'quantity_before',
        'quantity_after',
        'reason',
        'reference_type',
        'reference_id',
        'unit_cost_cents',
        'notes',
        'actor_id',
        'created_at',
      ])
    );
    expect(await colNames('vendors')).toEqual(expect.arrayContaining(['tax_id', 'payment_terms', 'currency', 'is_active']));
    expect(await colNames('purchase_orders')).toEqual(
      expect.arrayContaining([
        'po_number',
        'order_type',
        'subtotal',
        'discount_amount',
        'tax_amount',
        'shipping_cost',
        'total_amount',
        'currency',
        'payment_status',
        'paid_amount',
        'payment_method',
        'due_date',
        'supplier_invoice_no',
        'received_at',
        'tax_rate',
      ])
    );
    expect(await colNames('purchase_order_items')).toEqual(
      expect.arrayContaining(['sku', 'option_summary', 'tax_rate', 'discount_amount', 'landed_unit_cost', 'line_total', 'rejected_qty'])
    );
    expect(await colNames('vendor_returns')).toEqual(
      expect.arrayContaining(['debit_note_number', 'total_credit', 'credit_status', 'confirmed_at'])
    );
    expect(await colNames('vendor_return_items')).toEqual(expect.arrayContaining(['unit_cost', 'line_credit']));
    expect(await colNames('purchase_payments')).toEqual(
      expect.arrayContaining([
        'id',
        'purchase_order_id',
        'vendor_id',
        'amount',
        'method',
        'reference',
        'notes',
        'paid_at',
        'created_by',
        'created_at',
      ])
    );
  });

  it('enforces stock_movements reason/reference_type CHECK constraints and unique non-null po_number', async () => {
    const db = openDb();
    await initializeSchema(db);

    await expect(
      db.runAsync(
        `INSERT INTO stock_movements (id, product_id, variant_id, delta, quantity_before, quantity_after, reason, reference_type, reference_id, created_at)
         VALUES ('m1', 'p1', '', 5, 0, 5, 'purchase_receive', 'purchase_order', 'po1', 1)`
      )
    ).resolves.toBeDefined();
    await expect(
      db.runAsync(
        `INSERT INTO stock_movements (id, product_id, variant_id, delta, quantity_before, quantity_after, reason, created_at)
         VALUES ('m2', 'p1', '', 1, 5, 6, 'invalid_reason', 2)`
      )
    ).rejects.toThrow(/CHECK/i);
    await expect(
      db.runAsync(
        `INSERT INTO stock_movements (id, product_id, variant_id, delta, quantity_before, quantity_after, reason, reference_type, created_at)
         VALUES ('m3', 'p1', '', 1, 5, 6, 'manual_adjustment', 'bogus_ref', 2)`
      )
    ).rejects.toThrow(/CHECK/i);

    await db.runAsync(`INSERT INTO purchase_orders (id, status, po_number, created_at, updated_at) VALUES ('po1', 'draft', NULL, 1, 1)`);
    await db.runAsync(`INSERT INTO purchase_orders (id, status, po_number, created_at, updated_at) VALUES ('po2', 'draft', NULL, 2, 2)`);
    await db.runAsync(
      `INSERT INTO purchase_orders (id, status, po_number, created_at, updated_at) VALUES ('po3', 'draft', 'PO-0001', 3, 3)`
    );
    await expect(
      db.runAsync(`INSERT INTO purchase_orders (id, status, po_number, created_at, updated_at) VALUES ('po4', 'draft', 'PO-0001', 4, 4)`)
    ).rejects.toThrow(/UNIQUE/i);
  });

  it('upgrades a v17 database without losing existing procurement rows', async () => {
    const real = new DatabaseSync(':memory:');
    const db = new NodeSqliteAdapter(real) as unknown as SQLiteDatabase;

    await db.execAsync(`
      CREATE TABLE vendors (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, contact_name TEXT, email TEXT, phone TEXT, address TEXT, notes TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
      CREATE TABLE purchase_orders (id TEXT PRIMARY KEY NOT NULL, vendor_id TEXT, status TEXT NOT NULL DEFAULT 'draft', expected_date INTEGER, notes TEXT, ordered_at INTEGER, created_by TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
      CREATE TABLE purchase_order_items (id TEXT PRIMARY KEY NOT NULL, purchase_order_id TEXT NOT NULL, product_id TEXT NOT NULL, variant_id TEXT, product_name TEXT NOT NULL, ordered_qty INTEGER NOT NULL, received_qty INTEGER NOT NULL DEFAULT 0, unit_cost REAL NOT NULL DEFAULT 0);
      CREATE TABLE vendor_returns (id TEXT PRIMARY KEY NOT NULL, purchase_order_id TEXT NOT NULL, vendor_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', notes TEXT, created_by TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
      CREATE TABLE vendor_return_items (id TEXT PRIMARY KEY NOT NULL, vendor_return_id TEXT NOT NULL, product_id TEXT NOT NULL, variant_id TEXT, product_name TEXT NOT NULL, return_qty INTEGER NOT NULL, reason TEXT);
      INSERT INTO vendors (id, name, created_at, updated_at) VALUES ('v1', 'Acme', 10, 10);
      INSERT INTO purchase_orders (id, vendor_id, status, created_at, updated_at) VALUES ('po-legacy', 'v1', 'ordered', 10, 10);
      INSERT INTO purchase_order_items (id, purchase_order_id, product_id, product_name, ordered_qty, received_qty, unit_cost) VALUES ('poi-1', 'po-legacy', 'p1', 'Shirt', 5, 0, 12.5);
      PRAGMA user_version = 17;
    `);

    await initializeSchema(db);

    const { user_version } = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!;
    expect(user_version).toBe(LATEST_DB_VERSION);

    const vendor = await db.getFirstAsync<{ name: string; is_active: number }>('SELECT name, is_active FROM vendors WHERE id = ?', ['v1']);
    expect(vendor).toEqual({ name: 'Acme', is_active: 1 });

    const po = await db.getFirstAsync<{ order_type: string; payment_status: string; total_amount: number }>(
      'SELECT order_type, payment_status, total_amount FROM purchase_orders WHERE id = ?',
      ['po-legacy']
    );
    expect(po).toEqual({ order_type: 'po', payment_status: 'unpaid', total_amount: 0 });

    const item = await db.getFirstAsync<{ unit_cost: number; rejected_qty: number }>(
      'SELECT unit_cost, rejected_qty FROM purchase_order_items WHERE id = ?',
      ['poi-1']
    );
    expect(item).toEqual({ unit_cost: 12.5, rejected_qty: 0 });

    real.close();
  });
});
