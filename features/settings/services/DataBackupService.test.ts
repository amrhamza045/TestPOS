jest.mock('../../../shared/services/logger/LoggerFactory', () => ({
  LoggerFactory: {
    getInstance: () => ({
      createLogger: () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
    }),
  },
}));

import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  buildBackupFilename,
  exportStoreBackup,
  restoreStoreBackup,
  validateBackupPayload,
  type BackupDatabaseLike,
  type BackupRow,
} from './DataBackupService';
import { LATEST_DB_VERSION } from '../../../shared/utils/dbSchema';

function createInMemoryDb(
  initial: Record<string, BackupRow[]>,
  options?: { failOnInsertTable?: string }
): {
  db: BackupDatabaseLike;
  store: Record<string, BackupRow[]>;
} {
  const store: Record<string, BackupRow[]> = {};
  for (const [k, rows] of Object.entries(initial)) {
    store[k] = rows.map(r => ({ ...r }));
  }

  const db: BackupDatabaseLike = {
    async getFirstAsync<T>(sql: string, params?: (string | number | null)[]): Promise<T | null> {
      if (sql.includes('PRAGMA user_version')) {
        return { user_version: LATEST_DB_VERSION } as unknown as T;
      }
      if (sql.includes('sqlite_master') && params?.[0]) {
        return Object.prototype.hasOwnProperty.call(store, String(params[0])) ? ({ name: String(params[0]) } as unknown as T) : null;
      }
      return null;
    },
    async getAllAsync<T>(sql: string): Promise<T[]> {
      const match = /SELECT \* FROM "([^"]+)"/.exec(sql);
      if (!match) return [];
      return (store[match[1]] ?? []).map(r => ({ ...r })) as unknown as T[];
    },
    async runAsync(sql: string, params?: (string | number | null)[]): Promise<unknown> {
      const delMatch = /DELETE FROM "([^"]+)"/.exec(sql);
      if (delMatch) {
        store[delMatch[1]] = [];
        return;
      }
      const insMatch = /INSERT INTO "([^"]+)" \(([^)]+)\) VALUES/.exec(sql);
      if (insMatch) {
        const table = insMatch[1];
        if (options?.failOnInsertTable === table) {
          throw new Error(`Simulated insert failure in ${table}`);
        }
        const cols = insMatch[2].split(',').map(c => c.trim().replace(/^"|"$/g, ''));
        const row: BackupRow = {};
        cols.forEach((col, i) => {
          row[col] = params?.[i] ?? null;
        });
        store[table] = store[table] ?? [];
        store[table].push(row);
      }
    },
    async withTransactionAsync(task: () => Promise<void>): Promise<void> {
      const snapshot = JSON.stringify(store);
      try {
        await task();
      } catch (err) {
        const restored = JSON.parse(snapshot) as Record<string, BackupRow[]>;
        for (const k of Object.keys(store)) delete store[k];
        Object.assign(store, restored);
        throw err;
      }
    },
  };

  return { db, store };
}

describe('DataBackupService', () => {
  it('exports and restores store data cleanly in a round-trip', async () => {
    const source = createInMemoryDb({
      settings: [{ key: 'pos.currencyCode', value: 'EGP', updated_at: 100 }],
      products: [{ id: 'p1', name: 'قميص قطن', price: 250, stock_quantity: 5, created_at: 1, updated_at: 1 }],
      orders: [{ id: 'o1', total: 250, status: 'paid', payment_method: 'cash', created_at: 10, updated_at: 10 }],
      non_allowlisted_table: [{ id: 'ignored' }],
    });

    const backup = await exportStoreBackup(source.db);
    expect(backup.format).toBe(BACKUP_FORMAT);
    expect(backup.version).toBe(BACKUP_VERSION);
    expect(backup.tables.products).toHaveLength(1);
    expect(backup.tables.orders).toHaveLength(1);
    expect((backup.tables as Record<string, unknown>).non_allowlisted_table).toBeUndefined();

    const target = createInMemoryDb({
      settings: [{ key: 'pos.currencyCode', value: 'GBP', updated_at: 50 }],
      products: [],
      orders: [],
    });

    const result = await restoreStoreBackup(target.db, backup);
    expect(result).toEqual({ success: true, restoredTables: 3, restoredRows: 3 });
    expect(target.store.settings[0].value).toBe('EGP');
    expect(target.store.products[0].name).toBe('قميص قطن');
    expect(target.store.orders[0].total).toBe(250);
  });

  it('rejects unknown tables, malformed JSON shapes, and newer schema versions', () => {
    expect(validateBackupPayload(null).valid).toBe(false);
    expect(validateBackupPayload({ format: 'wrong', version: 1 }).valid).toBe(false);
    expect(
      validateBackupPayload({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        dbVersion: LATEST_DB_VERSION + 1,
        exportedAt: new Date().toISOString(),
        tables: {},
      }).valid
    ).toBe(false);
    expect(
      validateBackupPayload({
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        dbVersion: LATEST_DB_VERSION,
        exportedAt: new Date().toISOString(),
        tables: { users_evil: [] },
      }).valid
    ).toBe(false);
  });

  it('rolls back existing data if restoring a table fails mid-transaction', async () => {
    const target = createInMemoryDb(
      {
        settings: [{ key: 'pos.currencyCode', value: 'EGP', updated_at: 1 }],
        orders: [{ id: 'existing-order', total: 99, status: 'paid', payment_method: 'cash', created_at: 1, updated_at: 1 }],
      },
      { failOnInsertTable: 'orders' }
    );

    const backup = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      dbVersion: LATEST_DB_VERSION,
      exportedAt: new Date().toISOString(),
      tables: {
        settings: [{ key: 'pos.currencyCode', value: 'USD', updated_at: 2 }],
        orders: [{ id: 'new-order', total: 50, status: 'paid', payment_method: 'cash', created_at: 2, updated_at: 2 }],
      },
    };

    const result = await restoreStoreBackup(target.db, backup);
    expect(result.success).toBe(false);
    expect(result.error).toContain('Simulated insert failure');
    expect(target.store.settings[0].value).toBe('EGP');
    expect(target.store.orders[0].id).toBe('existing-order');
  });

  it('generates a readable timestamped backup filename', () => {
    const filename = buildBackupFilename(new Date(2026, 11, 26, 14, 5));
    expect(filename).toBe('testpos-backup-2026-12-26_14-05.json');
  });
});
