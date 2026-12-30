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

    // Token order does not matter, and a name token can combine with a phone fragment.
    const reversed = await service.searchLocalCustomers('mona search');
    expect(reversed.some(c => c.email === 'search-mona@example.com')).toBe(true);
    const mixed = await service.searchLocalCustomers('search 0100');
    expect(mixed.some(c => c.email === 'search-mona@example.com')).toBe(true);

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
    // Normalized to digits-only, like quick-add stores it.
    expect((await service.findByEmail(key))?.phone).toBe('01004445555');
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
    expect((await service.findByEmail('real-rekey@example.com'))?.phone).toBe('201002223333');
    for (const table of LINKED_TABLES) {
      expect(await countForEmail(table, 'real-rekey@example.com')).toBe(1);
    }
  });

  it('rejects letters-only, too-short, and cleared phone input for phone-only customers (#19)', async () => {
    const service = LocalCustomerService.getInstance();
    const key = await service.quickAddByPhone('+20 100 121 9999', 'Phone Valid');
    const customer = await service.findByEmail(key);
    expect(customer).not.toBeNull();

    await expect(service.update(customer!.id, { phone: 'abcdef-ghijkl' }, 'tester')).rejects.toThrow('Enter a valid phone number');
    await expect(service.update(customer!.id, { phone: '12345' }, 'tester')).rejects.toThrow('Enter a valid phone number');
    // A phone-only customer's key derives from the number, so it cannot be cleared.
    await expect(service.update(customer!.id, { phone: null }, 'tester')).rejects.toThrow('Enter a valid phone number');

    expect((await service.findByEmail(key))?.phone).toBe('201001219999');
  });

  it('rejects letters-only and too-short phone input for real-email customers, leaving the stored number unchanged', async () => {
    const service = LocalCustomerService.getInstance();
    await service.upsert({ email: 'valid-phone@example.com', name: 'Valid Phone', phone: '0100 121 3434' });
    const customer = await service.findByEmail('valid-phone@example.com');
    expect(customer).not.toBeNull();

    await expect(service.update(customer!.id, { phone: 'abcdef-ghijkl' }, 'tester')).rejects.toThrow('Enter a valid phone number');
    await expect(service.update(customer!.id, { phone: '12345' }, 'tester')).rejects.toThrow('Enter a valid phone number');
    await expect(service.update(customer!.id, { phone: 'call-me' }, 'tester')).rejects.toThrow('Enter a valid phone number');

    expect((await service.findByEmail('valid-phone@example.com'))?.phone).toBe('0100 121 3434');

    // Clearing the phone remains allowed for real-email customers.
    await service.update(customer!.id, { phone: null }, 'tester');
    expect((await service.findByEmail('valid-phone@example.com'))?.phone).toBeNull();
  });

  it('normalizes a valid formatted number to digits-only, like quick-add (#19)', async () => {
    const service = LocalCustomerService.getInstance();
    await service.upsert({ email: 'format-real@example.com', name: 'Format Real', phone: '0100 000 1111' });
    const customer = await service.findByEmail('format-real@example.com');
    expect(customer).not.toBeNull();

    const result = await service.update(customer!.id, { phone: '+20 (100) 999-1212' }, 'tester');

    expect(result).toBe('format-real@example.com');
    expect((await service.findByEmail('format-real@example.com'))?.phone).toBe('201009991212');
  });

  it("blocks assigning another customer's number (in a different format) to a real-email customer (#19)", async () => {
    const service = LocalCustomerService.getInstance();
    await service.upsert({ email: 'owner@example.com', name: 'Owner', phone: '201006667777' });
    await service.upsert({ email: 'second@example.com', name: 'Second', phone: '0100 000 2222' });
    const second = await service.findByEmail('second@example.com');
    expect(second).not.toBeNull();

    await expect(service.update(second!.id, { phone: '+20 100 666 7777' }, 'tester')).rejects.toThrow(
      'A customer with this phone number already exists'
    );

    expect((await service.findByEmail('second@example.com'))?.phone).toBe('0100 000 2222');
  });

  it('createCustomer: creates a phone-only customer that appears in the list data (#manual-create)', async () => {
    const service = LocalCustomerService.getInstance();

    const result = await service.createCustomer({ name: 'Created Mona', phone: '+20 100 121 0001', notes: 'From list' });

    expect(result.created).toBe(true);
    expect(result.customer.email).toBe('phone-201001210001@no-email.local');
    expect(result.customer.name).toBe('Created Mona');
    expect(result.customer.phone).toBe('201001210001');
    expect(result.customer.notes).toBe('From list');
    expect((await service.findAll()).some(c => c.id === result.customer.id)).toBe(true);
  });

  it('createCustomer: reuses the existing customer for a known phone in another format, without renaming (#manual-create)', async () => {
    const service = LocalCustomerService.getInstance();
    const first = await service.createCustomer({ name: 'Reuse Mona', phone: '+20 100 121 0002' });
    expect(first.created).toBe(true);

    const second = await service.createCustomer({ name: 'Different Name', phone: '0100 121 0002' });

    expect(second.created).toBe(false);
    expect(second.duplicatePhone).toBeFalsy();
    expect(second.customer.id).toBe(first.customer.id);
    expect(second.customer.name).toBe('Reuse Mona');
    const matches = (await service.findAll()).filter(c => c.id === first.customer.id);
    expect(matches).toHaveLength(1);
  });

  it('createCustomer: flags when the phone belongs to a different customer than the email (#manual-create)', async () => {
    const service = LocalCustomerService.getInstance();
    const owner = await service.createCustomer({ name: 'Phone Owner', phone: '+20 100 121 0003' });

    const dup = await service.createCustomer({
      name: 'Email New',
      phone: '0100 121 0003',
      email: 'someone-else@example.com',
    });

    expect(dup.created).toBe(false);
    expect(dup.duplicatePhone).toBe(true);
    expect(dup.customer.id).toBe(owner.customer.id);
    expect(await service.findByEmail('someone-else@example.com')).toBeNull();
  });

  it('createCustomer: creates and reuses email customers (phone/notes optional) (#manual-create)', async () => {
    const service = LocalCustomerService.getInstance();

    const created = await service.createCustomer({ name: 'Email Exist', email: 'exist@example.com', notes: 'hello' });
    expect(created.created).toBe(true);
    expect(created.customer.email).toBe('exist@example.com');
    expect(created.customer.notes).toBe('hello');

    const again = await service.createCustomer({ name: 'Email Exist', email: 'EXIST@example.com' });
    expect(again.created).toBe(false);
    expect(again.customer.id).toBe(created.customer.id);
  });

  it('createCustomer: validates name, phone, and email (#manual-create)', async () => {
    const service = LocalCustomerService.getInstance();

    await expect(service.createCustomer({ phone: '+20 100 121 0004' })).rejects.toThrow('Enter the customer name');
    await expect(service.createCustomer({ name: 'No Contact' })).rejects.toThrow('Enter a valid phone number');
    await expect(service.createCustomer({ name: 'Short Phone', phone: '12345' })).rejects.toThrow('Enter a valid phone number');
    await expect(service.createCustomer({ name: 'Bad Email', email: 'not-an-email' })).rejects.toThrow('Enter a valid email address');
  });

  it('canonicalizes agreed segment casing and preserves custom Other values (#segments)', async () => {
    const service = LocalCustomerService.getInstance();
    await service.upsert({ email: 'seg-canonical@example.com', name: 'Seg Canonical' });
    const customer = await service.findByEmail('seg-canonical@example.com');
    expect(customer).not.toBeNull();

    await service.update(customer!.id, { segment: ' vip ' }, 'tester');
    expect((await service.findByEmail('seg-canonical@example.com'))?.segment).toBe('VIP');

    await service.update(customer!.id, { segment: 'regular' }, 'tester');
    expect((await service.findByEmail('seg-canonical@example.com'))?.segment).toBe('Regular');

    await service.update(customer!.id, { segment: '  Staff ' }, 'tester');
    expect((await service.findByEmail('seg-canonical@example.com'))?.segment).toBe('Staff');

    await service.update(customer!.id, { segment: '' }, 'tester');
    expect((await service.findByEmail('seg-canonical@example.com'))?.segment).toBeNull();
  });
});
