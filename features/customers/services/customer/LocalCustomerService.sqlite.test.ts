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
});
