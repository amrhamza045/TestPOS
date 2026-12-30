/**
 * Phone quick-add on real SQLite: a customer with no email is stored under the
 * synthetic phone key, and adding the same phone twice does not make a duplicate.
 */
jest.mock('expo-sqlite', () => {
  const { openDb } = require('../../../../tests/helpers/nodeSqliteAdapter');
  const real = openDb();
  return {
    openDatabaseAsync: jest.fn(async () => real),
    openDatabaseSync: jest.fn(() => real),
  };
});

import { db } from '../../../../shared/utils/db';
import { initializeSchema } from '../../../../shared/utils/dbSchema';
import { LocalCustomerService } from './LocalCustomerService';

describe('LocalCustomerService.quickAddByPhone on SQLite', () => {
  beforeAll(async () => {
    await initializeSchema(db);
  });

  const seedLinkedRecords = async (email: string, tag: string) => {
    await db.runAsync(
      `INSERT INTO orders (id, subtotal, tax, total, customer_email, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [`order-${tag}`, 10, 0, 10, email, 'paid', 1, 1]
    );
    await db.runAsync(
      `INSERT INTO loyalty_accounts (id, customer_email, balance, lifetime_earned, tier, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [`loyalty-acct-${tag}`, email, 150, 150, 'Gold', 1, 1]
    );
    await db.runAsync(
      `INSERT INTO loyalty_transactions (id, customer_email, type, points, order_id, reason, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [`loyalty-tx-${tag}`, email, 'earn', 150, `order-${tag}`, 'earn', 'test', 1]
    );
    await db.runAsync(
      `INSERT INTO store_credit_ledger (id, customer_email, type, amount_cents, order_id, reason, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [`sc-${tag}`, email, 'issue', 500, `order-${tag}`, 'issue', 'test', 1]
    );
    await db.runAsync(`INSERT INTO held_sales (id, name, items_json, customer_email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`, [
      `held-${tag}`,
      'Held sale',
      '[]',
      email,
      1,
      1,
    ]);
  };

  const countForEmail = async (table: string, email: string): Promise<number> => {
    const row = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE customer_email = ?`, [email]);
    return row?.n ?? 0;
  };

  const LINKED_TABLES = ['orders', 'loyalty_accounts', 'loyalty_transactions', 'store_credit_ledger', 'held_sales'] as const;

  it('creates a phone-only customer under the synthetic key and returns it', async () => {
    const service = LocalCustomerService.getInstance();

    const key = await service.quickAddByPhone('+20 100 123 4567', 'Mona');

    expect(key).toBe('phone-201001234567@no-email.local');
    const row = await db.getFirstAsync<{ name: string; phone: string }>(`SELECT name, phone FROM local_customers WHERE email = ?`, [key]);
    expect(row).toEqual({ name: 'Mona', phone: '201001234567' });
  });

  it('adding the same phone again updates the same customer', async () => {
    const service = LocalCustomerService.getInstance();

    const first = await service.quickAddByPhone('01001234567');
    const second = await service.quickAddByPhone('0100-123-4567', 'Mona Ali');

    expect(second).toBe(first);
    const count = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM local_customers WHERE email = ?`, [first]);
    expect(count?.n).toBe(1);
  });

  it('refuses a phone number that is too short', async () => {
    await expect(LocalCustomerService.getInstance().quickAddByPhone('123')).rejects.toThrow('Enter a valid phone number');
  });

  it('reuses the same customer when the number is added in another format (C3)', async () => {
    const service = LocalCustomerService.getInstance();

    const first = await service.quickAddByPhone('+20 100 555 0001', 'Mona Sh');
    const second = await service.quickAddByPhone('0100-555-0001', 'Mona Ali');

    expect(second).toBe(first);
    const countLocalFormat = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM local_customers WHERE email = ?`, [
      'phone-01005550001@no-email.local',
    ]);
    expect(countLocalFormat?.n).toBe(0);
    const row = await db.getFirstAsync<{ name: string }>(`SELECT name FROM local_customers WHERE email = ?`, [first]);
    expect(row?.name).toBe('Mona Ali');
  });

  it('reuses an existing email customer whose phone matches (C3)', async () => {
    const service = LocalCustomerService.getInstance();
    await service.upsert({ email: 'sara@example.com', phone: '0100 777 8888', name: 'Sara' });

    const key = await service.quickAddByPhone('+20 100 777 8888', 'Sara K');

    expect(key).toBe('sara@example.com');
    const phoneKeyRow = await db.getFirstAsync<{ n: number }>(`SELECT COUNT(*) AS n FROM local_customers WHERE email = ?`, [
      'phone-201007778888@no-email.local',
    ]);
    expect(phoneKeyRow?.n).toBe(0);
    const row = await db.getFirstAsync<{ name: string }>(`SELECT name FROM local_customers WHERE email = ?`, ['sara@example.com']);
    expect(row?.name).toBe('Sara K');
  });

  it('searches local customers by name and by phone format, without matching synthetic keys (C3)', async () => {
    const service = LocalCustomerService.getInstance();
    // Self-contained rows so this test also passes when run on its own (-t).
    await service.upsert({ email: 'search-mona@example.com', name: 'Search Mona', phone: '0100 123 4567' });
    const phoneOnlyKey = await service.quickAddByPhone('+20 100 999 8888', 'Search Phoneonly');

    const byName = await service.searchLocalCustomers('search mona');
    expect(byName.some(c => c.email === 'search-mona@example.com')).toBe(true);

    const byPhone = await service.searchLocalCustomers('+20 100 123 4567');
    expect(byPhone.some(c => c.email === 'search-mona@example.com')).toBe(true);

    const byPhoneOnlyPhone = await service.searchLocalCustomers('0100 999 8888');
    expect(byPhoneOnlyPhone.some(c => c.email === phoneOnlyKey)).toBe(true);

    // A stray digit in a name query must not match every phone containing it.
    const byStrayDigit = await service.searchLocalCustomers('search 2');
    expect(byStrayDigit.some(c => c.email === 'search-mona@example.com')).toBe(false);

    const bySyntheticKey = await service.searchLocalCustomers('no-email');
    expect(bySyntheticKey).toEqual([]);
  });

  it('rekeys orders, loyalty, and store credit atomically when a phone-only number changes (#19)', async () => {
    const service = LocalCustomerService.getInstance();
    const oldKey = await service.quickAddByPhone('+20 100 111 2222', 'Rekey Mona');
    await seedLinkedRecords(oldKey, 'rekey1');
    const customer = await service.findByEmail(oldKey);
    expect(customer).not.toBeNull();

    const newKey = await service.update(customer!.id, { phone: '0100 999 7777', name: 'Rekey Mona Updated', segment: 'VIP' }, 'tester');

    expect(newKey).toBe('phone-01009997777@no-email.local');
    expect(await service.findByEmail(oldKey)).toBeNull();
    const moved = await service.findByEmail(newKey);
    expect(moved?.id).toBe(customer!.id);
    expect(moved?.phone).toBe('01009997777');
    expect(moved?.name).toBe('Rekey Mona Updated');
    expect(moved?.segment).toBe('VIP');

    for (const table of LINKED_TABLES) {
      expect(await countForEmail(table, oldKey)).toBe(0);
      expect(await countForEmail(table, newKey)).toBe(1);
    }

    const history = await service.getOrderHistory(newKey);
    expect(history.map(o => o.orderId)).toEqual(['order-rekey1']);
  });

  it('blocks a phone change to a number owned by another customer, with no partial moves (#19)', async () => {
    const service = LocalCustomerService.getInstance();
    const oldKey = await service.quickAddByPhone('+20 100 333 4444', 'Block Mona');
    await seedLinkedRecords(oldKey, 'block1');
    await service.quickAddByPhone('+20 100 777 0000', 'Other Person');
    const customer = await service.findByEmail(oldKey);
    expect(customer).not.toBeNull();

    await expect(service.update(customer!.id, { phone: '0100 777 0000' }, 'tester')).rejects.toThrow(
      'A customer with this phone number already exists'
    );

    const still = await service.findByEmail(oldKey);
    expect(still?.phone).toBe('201003334444');
    expect(await service.findByEmail('phone-01007770000@no-email.local')).toBeNull();
    for (const table of LINKED_TABLES) {
      expect(await countForEmail(table, oldKey)).toBe(1);
      expect(await countForEmail(table, 'phone-01007770000@no-email.local')).toBe(0);
    }
  });

  it('rolls back every table when the rekey transaction fails mid-way (#19)', async () => {
    const service = LocalCustomerService.getInstance();
    const oldKey = await service.quickAddByPhone('+20 100 555 6666', 'Rollback Mona');
    await seedLinkedRecords(oldKey, 'rollback1');
    const newKey = 'phone-01001239876@no-email.local';
    // Orphan loyalty account under the NEW key: updating loyalty_accounts in
    // the rekey transaction violates its UNIQUE(customer_email) constraint,
    // after local_customers/orders have already been updated in the txn.
    await db.runAsync(
      `INSERT INTO loyalty_accounts (id, customer_email, balance, lifetime_earned, tier, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ['loyalty-orphan', newKey, 10, 10, 'Bronze', 1, 1]
    );
    const customer = await service.findByEmail(oldKey);
    expect(customer).not.toBeNull();

    await expect(service.update(customer!.id, { phone: '0100 123 9876', name: 'Should Not Save' }, 'tester')).rejects.toThrow();

    const still = await service.findByEmail(oldKey);
    expect(still?.phone).toBe('201005556666');
    expect(still?.name).toBe('Rollback Mona');
    expect(await service.findByEmail(newKey)).toBeNull();
    for (const table of LINKED_TABLES) {
      expect(await countForEmail(table, oldKey)).toBe(1);
    }
    expect(await countForEmail('orders', newKey)).toBe(0);
    expect(await countForEmail('loyalty_transactions', newKey)).toBe(0);
    expect(await countForEmail('store_credit_ledger', newKey)).toBe(0);
    // Only the pre-existing orphan remains under the new key.
    expect(await countForEmail('loyalty_accounts', newKey)).toBe(1);
  });

  it('does not rekey when only the format of the same number changes (#19)', async () => {
    const service = LocalCustomerService.getInstance();
    const key = await service.quickAddByPhone('+20 100 444 5555', 'Format Mona');
    await seedLinkedRecords(key, 'format1');
    const customer = await service.findByEmail(key);
    expect(customer).not.toBeNull();

    const result = await service.update(customer!.id, { phone: '0100 444 5555' }, 'tester');

    expect(result).toBe(key);
    expect((await service.findByEmail(key))?.phone).toBe('0100 444 5555');
    expect(await service.findByEmail('phone-01004445555@no-email.local')).toBeNull();
    expect(await countForEmail('orders', key)).toBe(1);
  });

  it('does not rekey a real-email customer when their phone field changes (#19)', async () => {
    const service = LocalCustomerService.getInstance();
    await service.upsert({ email: 'real-rekey@example.com', name: 'Real Rekey', phone: '0100 111 0000' });
    await seedLinkedRecords('real-rekey@example.com', 'real1');
    const customer = await service.findByEmail('real-rekey@example.com');
    expect(customer).not.toBeNull();

    const result = await service.update(customer!.id, { phone: '+20 100 222 3333' }, 'tester');

    expect(result).toBe('real-rekey@example.com');
    expect((await service.findByEmail('real-rekey@example.com'))?.phone).toBe('+20 100 222 3333');
    for (const table of LINKED_TABLES) {
      expect(await countForEmail(table, 'real-rekey@example.com')).toBe(1);
    }
  });
});
