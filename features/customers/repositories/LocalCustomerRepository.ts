/**
 * LocalCustomerRepository
 *
 * Persistent local customer profiles — the authoritative source for
 * purchase history, loyalty, and store credit, independent of platform.
 *
 * Table: local_customers (created in dbSchema v6)
 */

import { db } from '../../../shared/utils/db';
import { generateUUID } from '../../../shared/utils/uuid';
import { phonesMatch } from '../domain/purchaseInsights';

export interface LocalCustomerRow {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  notes: string | null;
  segment: string | null;
  total_orders: number;
  total_spend: number; // stored as dollars (REAL)
  created_at: number;
  updated_at: number;
}

export interface LocalCustomer {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  notes: string | null;
  segment: string | null;
  totalOrders: number;
  totalSpend: number;
  createdAt: number;
  updatedAt: number;
}

export interface UpsertLocalCustomerInput {
  email: string;
  name?: string | null;
  phone?: string | null;
  notes?: string | null;
  segment?: string | null;
}

export interface UpdateLocalCustomerInput {
  name?: string | null;
  phone?: string | null;
  notes?: string | null;
  segment?: string | null;
}

export interface RekeyCustomerInput {
  id: string;
  oldEmail: string;
  newEmail: string;
  phone: string;
  name?: string | null;
  notes?: string | null;
  segment?: string | null;
}

/**
 * Local tables keyed by `customer_email`. Phone-only customers use their
 * synthetic email as the identity key for orders, loyalty, and store credit,
 * so a phone change must move every one of these rows to the new key in the
 * same transaction — otherwise history splits across the old/new keys.
 * (The migration-only `orders_v13` temp table is deliberately excluded.)
 */
const CUSTOMER_EMAIL_TABLES = [
  'orders',
  'loyalty_accounts',
  'loyalty_transactions',
  'store_credit_ledger',
  'held_sales',
  'layaways',
  'baskets',
] as const;

function mapRow(row: LocalCustomerRow): LocalCustomer {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    phone: row.phone,
    notes: row.notes,
    segment: row.segment,
    totalOrders: row.total_orders,
    totalSpend: row.total_spend,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class LocalCustomerRepository {
  /**
   * Upsert a customer by email.
   * Creates a new row if none exists; updates name if provided and non-empty.
   * Returns the customer id.
   */
  async upsert(input: UpsertLocalCustomerInput): Promise<string> {
    const existing = await this.findByEmail(input.email);
    const now = Date.now();

    if (existing) {
      if (input.name && input.name.trim()) {
        await db.runAsync('UPDATE local_customers SET name = ?, updated_at = ? WHERE id = ?', [input.name.trim(), now, existing.id]);
      }
      return existing.id;
    }

    const id = generateUUID();
    await db.runAsync(
      `INSERT INTO local_customers
         (id, email, name, phone, notes, segment, total_orders, total_spend, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
      [
        id,
        input.email.toLowerCase().trim(),
        input.name?.trim() ?? null,
        input.phone ?? null,
        input.notes ?? null,
        input.segment ?? null,
        now,
        now,
      ]
    );
    return id;
  }

  async findByEmail(email: string): Promise<LocalCustomer | null> {
    const row = await db.getFirstAsync<LocalCustomerRow>('SELECT * FROM local_customers WHERE email = ?', [email.toLowerCase().trim()]);
    return row ? mapRow(row) : null;
  }

  /**
   * Find a customer whose stored phone matches these digits under the C3
   * last-9-digits rule (see `phonesMatch`), so `+20 100…` and `0100…` resolve
   * to the same person. Exact digit matches rank first, then most recently
   * updated. Returns null for numbers with fewer than six digits.
   */
  async findByPhoneDigits(digits: string): Promise<LocalCustomer | null> {
    const normalized = digits.replace(/\D/g, '');
    if (normalized.length < 6) return null;

    const rows = await db.getAllAsync<LocalCustomerRow>(`SELECT * FROM local_customers WHERE phone IS NOT NULL AND phone <> ''`);
    const candidates = rows.map(mapRow).filter(c => phonesMatch(c.phone ?? '', normalized));
    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
      const exactA = (a.phone ?? '').replace(/\D/g, '') === normalized ? 0 : 1;
      const exactB = (b.phone ?? '').replace(/\D/g, '') === normalized ? 0 : 1;
      if (exactA !== exactB) return exactA - exactB;
      return b.updatedAt - a.updatedAt;
    });
    return candidates[0];
  }

  async findById(id: string): Promise<LocalCustomer | null> {
    const row = await db.getFirstAsync<LocalCustomerRow>('SELECT * FROM local_customers WHERE id = ?', [id]);
    return row ? mapRow(row) : null;
  }

  async findAll(segment?: string): Promise<LocalCustomer[]> {
    const rows = segment
      ? await db.getAllAsync<LocalCustomerRow>('SELECT * FROM local_customers WHERE segment = ? ORDER BY name ASC', [segment])
      : await db.getAllAsync<LocalCustomerRow>('SELECT * FROM local_customers ORDER BY name ASC');
    return rows.map(mapRow);
  }

  async update(id: string, input: UpdateLocalCustomerInput): Promise<void> {
    const now = Date.now();
    const fields: string[] = [];
    const values: unknown[] = [];

    if (input.name !== undefined) {
      fields.push('name = ?');
      values.push(input.name);
    }
    if (input.phone !== undefined) {
      fields.push('phone = ?');
      values.push(input.phone);
    }
    if (input.notes !== undefined) {
      fields.push('notes = ?');
      values.push(input.notes);
    }
    if (input.segment !== undefined) {
      fields.push('segment = ?');
      values.push(input.segment);
    }

    if (fields.length === 0) return;
    fields.push('updated_at = ?');
    values.push(now, id);

    await db.runAsync(`UPDATE local_customers SET ${fields.join(', ')} WHERE id = ?`, values as (string | number | null)[]);
  }

  /**
   * Atomically re-key a phone-only customer from oldEmail to newEmail and
   * apply the accompanying profile fields. Runs in one transaction: any
   * failure (e.g. a unique-constraint clash in loyalty_accounts) rolls back
   * every table, so records are never split across the old and new keys.
   */
  async rekeyCustomer(input: RekeyCustomerInput): Promise<void> {
    const now = Date.now();
    const oldEmail = input.oldEmail.toLowerCase().trim();
    const newEmail = input.newEmail.toLowerCase().trim();
    if (oldEmail === newEmail) return;

    const fields: string[] = ['email = ?', 'phone = ?'];
    const values: unknown[] = [newEmail, input.phone];
    if (input.name !== undefined) {
      fields.push('name = ?');
      values.push(input.name);
    }
    if (input.notes !== undefined) {
      fields.push('notes = ?');
      values.push(input.notes);
    }
    if (input.segment !== undefined) {
      fields.push('segment = ?');
      values.push(input.segment);
    }
    fields.push('updated_at = ?');
    values.push(now, input.id);

    await db.withTransactionAsync(async () => {
      await db.runAsync(`UPDATE local_customers SET ${fields.join(', ')} WHERE id = ?`, values as (string | number | null)[]);
      for (const table of CUSTOMER_EMAIL_TABLES) {
        await db.runAsync(`UPDATE ${table} SET customer_email = ? WHERE customer_email = ? COLLATE NOCASE`, [newEmail, oldEmail]);
      }
    });
  }

  /** Increment order count and add to total spend after a completed order */
  async recordOrder(email: string, orderTotal: number): Promise<void> {
    const now = Date.now();
    await db.runAsync(
      `UPDATE local_customers
       SET total_orders = total_orders + 1,
           total_spend  = total_spend + ?,
           updated_at   = ?
       WHERE email = ?`,
      [orderTotal, now, email.toLowerCase().trim()]
    );
  }
}

export const localCustomerRepository = new LocalCustomerRepository();
