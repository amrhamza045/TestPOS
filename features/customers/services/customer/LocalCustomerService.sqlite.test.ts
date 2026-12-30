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

describe('LocalCustomerService.update permission enforcement (customer:edit)', () => {
  const CASHIER_ID = 'perm-test-cashier';
  const MANAGER_ID = 'perm-test-manager';
  const ADMIN_ID = 'perm-test-admin';

  beforeAll(async () => {
    await initializeSchema(db);
    const seedUsers: Array<[string, string]> = [
      [CASHIER_ID, 'cashier'],
      [MANAGER_ID, 'manager'],
      [ADMIN_ID, 'admin'],
    ];
    for (const [id, role] of seedUsers) {
      await db.runAsync(`INSERT INTO users (id, name, pin, role, is_active, created_at, updated_at) VALUES (?, ?, '0000', ?, 1, 0, 0)`, [
        id,
        `Perm ${role}`,
        role,
      ]);
    }
  });

  it('rejects cashier and anonymous edits, allows manager and admin', async () => {
    const service = LocalCustomerService.getInstance();
    const key = await service.quickAddByPhone('0100 999 8888', 'Perm Test');
    const customer = await service.findByEmail(key);
    expect(customer?.id).toBeTruthy();

    // Cashier: rejected by the service layer, record untouched
    await expect(service.update(customer!.id, { name: 'Cashier Edit' }, CASHIER_ID)).rejects.toThrow('Permission denied: customer:edit');
    expect((await service.findByEmail(key))?.name).toBe('Perm Test');

    // No identified actor: fail-closed
    await expect(service.update(customer!.id, { name: 'Anonymous Edit' })).rejects.toThrow('Permission denied: customer:edit');

    // Manager: allowed
    await service.update(customer!.id, { name: 'Manager Edit' }, MANAGER_ID);
    expect((await service.findByEmail(key))?.name).toBe('Manager Edit');

    // Admin: allowed (admin bypass in PermissionService.resolve)
    await service.update(customer!.id, { name: 'Admin Edit' }, ADMIN_ID);
    expect((await service.findByEmail(key))?.name).toBe('Admin Edit');
  });
});
