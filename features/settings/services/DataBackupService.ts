import { LATEST_DB_VERSION } from '../../../shared/utils/dbSchema';
import { LoggerFactory } from '../../../shared/services/logger/LoggerFactory';

const logger = LoggerFactory.getInstance().createLogger('DataBackupService');

export const BACKUP_FORMAT = 'testpos-backup';
export const BACKUP_VERSION = 1;

/**
 * Allowlisted store tables exported and restored in dependency order.
 * Transient transport queues (pending_ops, webhook_deliveries) are omitted.
 */
export const BACKUP_TABLES = [
  'settings',
  'key_value_store',
  'categories',
  'tax_profiles',
  'products',
  'product_variants',
  'product_inventory_config',
  'users',
  'permission_sets',
  'permission_overrides',
  'user_permission_sets',
  'local_customers',
  'loyalty_accounts',
  'loyalty_transactions',
  'store_credit_ledger',
  'orders',
  'order_items',
  'returns',
  'stock_movements',
  'return_policies',
  'promotions',
  'gift_cards',
  'gift_card_ledger',
  'held_sales',
  'layaways',
  'layaway_payments',
  'alteration_requests',
  'vendors',
  'purchase_orders',
  'purchase_order_items',
  'purchase_payments',
  'inventory_counts',
  'inventory_count_items',
  'transfer_orders',
  'transfer_order_items',
  'vendor_returns',
  'vendor_return_items',
] as const;

export type BackupTableName = (typeof BACKUP_TABLES)[number];

const BACKUP_TABLE_SET = new Set<string>(BACKUP_TABLES);
const SAFE_IDENTIFIER = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export type BackupRow = Record<string, string | number | null>;

export interface StoreBackupPayload {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  dbVersion: number;
  exportedAt: string;
  tables: Partial<Record<BackupTableName, BackupRow[]>>;
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  payload?: StoreBackupPayload;
  tableCount?: number;
  rowCount?: number;
}

export interface RestoreResult {
  success: boolean;
  restoredTables: number;
  restoredRows: number;
  error?: string;
}

export interface BackupDatabaseLike {
  getAllAsync<T>(sql: string): Promise<T[]>;
  getFirstAsync<T>(sql: string, params: (string | number | null)[]): Promise<T | null>;
  runAsync(sql: string, params: (string | number | null)[]): Promise<unknown>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPrimitiveValue(value: unknown): value is string | number | null {
  return value === null || typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value));
}

async function tableExists(database: BackupDatabaseLike, table: string): Promise<boolean> {
  const row = await database.getFirstAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", [table]);
  return !!row;
}

/**
 * Validate a parsed JSON backup payload before any database writes occur.
 * Rejects unknown table names, malformed rows, and backups from newer schemas.
 */
export function validateBackupPayload(raw: unknown): BackupValidationResult {
  if (!isPlainObject(raw)) {
    return { valid: false, error: 'Backup file must be a JSON object.' };
  }
  if (raw.format !== BACKUP_FORMAT) {
    return { valid: false, error: 'Invalid backup file format.' };
  }
  if (raw.version !== BACKUP_VERSION) {
    return { valid: false, error: 'Unsupported backup file version.' };
  }
  if (typeof raw.dbVersion !== 'number' || !Number.isInteger(raw.dbVersion) || raw.dbVersion < 0) {
    return { valid: false, error: 'Backup file is missing a valid database version.' };
  }
  if (raw.dbVersion > LATEST_DB_VERSION) {
    return {
      valid: false,
      error: `Backup was created with a newer app version (schema v${raw.dbVersion} > v${LATEST_DB_VERSION}). Update the app before restoring.`,
    };
  }
  if (typeof raw.exportedAt !== 'string' || raw.exportedAt.trim().length === 0) {
    return { valid: false, error: 'Backup file is missing export timestamp.' };
  }
  if (!isPlainObject(raw.tables)) {
    return { valid: false, error: 'Backup file is missing table data.' };
  }

  let tableCount = 0;
  let rowCount = 0;
  const validatedTables: Partial<Record<BackupTableName, BackupRow[]>> = {};

  for (const [tableName, rows] of Object.entries(raw.tables)) {
    if (!BACKUP_TABLE_SET.has(tableName)) {
      return { valid: false, error: `Backup contains an unsupported table: ${tableName}` };
    }
    if (!Array.isArray(rows)) {
      return { valid: false, error: `Table "${tableName}" must be an array of rows.` };
    }
    const validatedRows: BackupRow[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (!isPlainObject(row)) {
        return { valid: false, error: `Row ${i + 1} in "${tableName}" is not an object.` };
      }
      const cleanRow: BackupRow = {};
      for (const [col, val] of Object.entries(row)) {
        if (!SAFE_IDENTIFIER.test(col)) {
          return { valid: false, error: `Invalid column name "${col}" in table "${tableName}".` };
        }
        if (!isPrimitiveValue(val)) {
          return { valid: false, error: `Invalid value in "${tableName}.${col}" at row ${i + 1}.` };
        }
        cleanRow[col] = val;
      }
      validatedRows.push(cleanRow);
      rowCount++;
    }
    validatedTables[tableName as BackupTableName] = validatedRows;
    tableCount++;
  }

  return {
    valid: true,
    tableCount,
    rowCount,
    payload: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      dbVersion: raw.dbVersion,
      exportedAt: raw.exportedAt,
      tables: validatedTables,
    },
  };
}

/**
 * Export all existing allowlisted local store tables into a portable JSON payload.
 */
export async function exportStoreBackup(database: BackupDatabaseLike): Promise<StoreBackupPayload> {
  const versionRow = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  const dbVersion = versionRow?.user_version ?? LATEST_DB_VERSION;
  const tables: Partial<Record<BackupTableName, BackupRow[]>> = {};

  for (const table of BACKUP_TABLES) {
    if (!(await tableExists(database, table))) continue;
    const rows = await database.getAllAsync<BackupRow>(`SELECT * FROM "${table}"`);
    tables[table] = rows;
  }

  logger.info('Store backup exported', { tableCount: Object.keys(tables).length });

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    dbVersion,
    exportedAt: new Date().toISOString(),
    tables,
  };
}

/**
 * Restore a validated backup payload atomically inside a single SQLite transaction.
 * If any write fails, the transaction rolls back so existing data is preserved.
 */
export async function restoreStoreBackup(database: BackupDatabaseLike, raw: unknown): Promise<RestoreResult> {
  const validation = validateBackupPayload(raw);
  if (!validation.valid || !validation.payload) {
    return {
      success: false,
      restoredTables: 0,
      restoredRows: 0,
      error: validation.error ?? 'Invalid backup payload.',
    };
  }

  const { payload } = validation;
  let restoredTables = 0;
  let restoredRows = 0;

  try {
    await database.withTransactionAsync(async () => {
      // Clear tables present in the backup in reverse dependency order
      const presentTables: BackupTableName[] = [];
      for (const table of BACKUP_TABLES) {
        if (payload.tables[table] === undefined) continue;
        if (!(await tableExists(database, table))) continue;
        presentTables.push(table);
      }

      for (let i = presentTables.length - 1; i >= 0; i--) {
        await database.runAsync(`DELETE FROM "${presentTables[i]}"`, []);
      }

      // Re-insert rows in forward dependency order with parameterized queries
      for (const table of presentTables) {
        const rows = payload.tables[table] ?? [];
        for (const row of rows) {
          const cols = Object.keys(row);
          if (cols.length === 0) continue;
          const placeholders = cols.map(() => '?').join(', ');
          const quotedCols = cols.map(c => `"${c}"`).join(', ');
          const values = cols.map(c => row[c]);
          await database.runAsync(`INSERT INTO "${table}" (${quotedCols}) VALUES (${placeholders})`, values);
          restoredRows++;
        }
        restoredTables++;
      }
    });

    logger.info('Store backup restored', { restoredTables, restoredRows });
    return { success: true, restoredTables, restoredRows };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to restore backup.';
    logger.error({ message: 'Store backup restore failed — rolled back' }, err instanceof Error ? err : new Error(String(err)));
    return { success: false, restoredTables: 0, restoredRows: 0, error: message };
  }
}

export function buildBackupFilename(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
  return `testpos-backup-${stamp}.json`;
}
