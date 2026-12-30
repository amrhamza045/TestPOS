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
});
