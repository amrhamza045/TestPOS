import type { SQLiteDatabase } from 'expo-sqlite';

jest.mock('expo-sqlite', () => {
  const { openDb } = require('../../../tests/helpers/nodeSqliteAdapter');
  const real = openDb();
  return {
    openDatabaseAsync: jest.fn(async () => real),
    openDatabaseSync: jest.fn(() => real),
  };
});

let counter = 0;
jest.mock('../../../shared/utils/uuid', () => ({
  generateUUID: () => `v-uuid-${++counter}`,
}));

jest.mock('../../../shared/services/audit/AuditLogService', () => ({
  auditLogService: { log: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../../authentication/services/permissions/PermissionService', () => ({
  permissionService: { can: jest.fn().mockResolvedValue(true) },
}));

import { db } from '../../../shared/utils/db';
import { initializeSchema } from '../../../shared/utils/dbSchema';
import { permissionService } from '../../authentication/services/permissions/PermissionService';
import { procurementRepository } from '../repositories/ProcurementRepository';
import { vendorService } from './VendorService';

const realDb = db as unknown as SQLiteDatabase;

describe('VendorService', () => {
  beforeEach(async () => {
    await initializeSchema(realDb);
    await realDb.runAsync('DELETE FROM purchase_orders');
    await realDb.runAsync('DELETE FROM vendor_returns');
    await realDb.runAsync('DELETE FROM vendors');
    jest.clearAllMocks();
    (permissionService.can as jest.Mock).mockResolvedValue(true);
  });

  it('enforces vendor:manage permission on create/update/softDelete', async () => {
    (permissionService.can as jest.Mock).mockResolvedValue(false);
    await expect(vendorService.create({ name: 'Blocked Ltd' }, 'cashier-1')).rejects.toThrow(/vendor:manage/);
    await expect(vendorService.update('v1', { name: 'X' }, 'cashier-1')).rejects.toThrow(/vendor:manage/);
    await expect(vendorService.softDelete('v1', 'cashier-1')).rejects.toThrow(/vendor:manage/);
  });

  it('rejects blank names, persists metadata, and computes AP stats', async () => {
    await expect(vendorService.create({ name: '   ' }, 'mgr-1')).rejects.toThrow(/name is required/i);

    const id = await vendorService.create({ name: 'Thread Co', paymentTerms: 'NET30', taxId: 'VAT-123', currency: 'GBP' }, 'mgr-1');
    await procurementRepository.createPO({
      vendorId: id,
      totalAmount: 120,
      paidAmount: 40,
      items: [{ productId: 'p1', productName: 'Denim', orderedQty: 4, unitCost: 30, lineTotal: 120 }],
    });

    const list = await vendorService.findAllWithStats();
    expect(list).toHaveLength(1);
    expect(list[0].payment_terms).toBe('NET30');
    expect(list[0].stats.totalOrdered).toBe(120);
    expect(list[0].stats.totalPaid).toBe(40);
    expect(list[0].stats.outstandingAP).toBe(80);
  });
});
