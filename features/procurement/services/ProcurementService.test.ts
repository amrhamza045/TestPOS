/**
 * ProcurementService & ProcurementRepository real-SQLite tests:
 * - PRO-01 receiving validation & atomicity
 * - PO creation, draft editing, submit/cancel RBAC & lifecycle guards
 * - Direct quick purchase with immediate payment & AP partial→paid ledger
 * - Vendor return (debit note) return-qty caps, double-confirm lock, RBAC
 * - upsertInventoryConfig PK conflict regression (variantId null & non-null)
 * - Reporting queries (summary, spend by vendor/product, open/overdue, fill rate, unit cost map)
 */
import type { SQLiteDatabase } from 'expo-sqlite';

jest.mock('expo-sqlite', () => {
  const { openDb } = require('../../../tests/helpers/nodeSqliteAdapter');
  const real = openDb();
  return {
    openDatabaseAsync: jest.fn(async () => real),
    openDatabaseSync: jest.fn(() => real),
  };
});

let uuidCounter = 0;
jest.mock('../../../shared/utils/uuid', () => ({
  generateUUID: () => `mock-uuid-${++uuidCounter}`,
}));

jest.mock('../../../shared/services/audit/AuditLogService', () => ({
  auditLogService: { log: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../../../shared/services/notifications/NotificationService', () => ({
  notificationService: { notify: jest.fn() },
}));

const mockUpdateInventory = jest.fn().mockResolvedValue({ successful: 1, failed: 0, errors: [] });
jest.mock('../../inventory/services/InventoryServiceFactory', () => ({
  InventoryServiceFactory: {
    getInstance: () => ({
      getService: () => ({ updateInventory: mockUpdateInventory }),
    }),
  },
}));

jest.mock('../../catalogue/services/product/ProductServiceFactory', () => ({
  ProductServiceFactory: {
    getInstance: () => ({
      getService: () => ({
        getProductById: jest.fn().mockResolvedValue(null),
        updateProduct: jest.fn().mockResolvedValue(undefined),
      }),
    }),
  },
}));

jest.mock('../../authentication/services/permissions/PermissionService', () => ({
  permissionService: { can: jest.fn().mockResolvedValue(true) },
}));

import { db } from '../../../shared/utils/db';
import { initializeSchema } from '../../../shared/utils/dbSchema';
import { permissionService } from '../../authentication/services/permissions/PermissionService';
import { procurementRepository } from '../repositories/ProcurementRepository';
import { procurementService } from './ProcurementService';
import { ECommercePlatform } from '../../../shared/utils/platforms';

const realDb = db as unknown as SQLiteDatabase;

async function createOrderedPo(productId = 'p-1') {
  const poId = await procurementRepository.createPO({
    vendorId: 'v-1',
    expectedDate: null,
    notes: null,
    createdBy: 'mgr-1',
    totalAmount: 50,
    subtotal: 50,
    items: [{ productId, variantId: null, productName: `Product ${productId}`, orderedQty: 10, unitCost: 5, lineTotal: 50 }],
  });
  await procurementRepository.updatePOStatus(poId, 'ordered', Date.now());
  const items = await procurementRepository.findPOItems(poId);
  return { poId, itemId: items[0].id };
}

async function resetTables() {
  await initializeSchema(realDb);
  await realDb.runAsync('DELETE FROM purchase_payments');
  await realDb.runAsync('DELETE FROM vendor_return_items');
  await realDb.runAsync('DELETE FROM vendor_returns');
  await realDb.runAsync('DELETE FROM purchase_order_items');
  await realDb.runAsync('DELETE FROM purchase_orders');
  await realDb.runAsync('DELETE FROM vendors');
  await realDb.runAsync('DELETE FROM product_inventory_config');
  jest.clearAllMocks();
  (permissionService.can as jest.Mock).mockResolvedValue(true);
  mockUpdateInventory.mockResolvedValue({ successful: 1, failed: 0, errors: [] });
}

describe('PRO-01 — receiving validates the PO before writing', () => {
  beforeEach(resetTables);

  it('rejects a line that belongs to a different PO — both POs stay untouched', async () => {
    const a = await createOrderedPo('p-a');
    const b = await createOrderedPo('p-b');

    const result = await procurementService.receivePO(a.poId, [{ itemId: b.itemId, receiveNow: 5 }], ECommercePlatform.OFFLINE, 'mgr-1');

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/does not belong/);
    expect((await procurementRepository.findPOItems(b.poId))[0].received_qty).toBe(0);
    expect((await procurementRepository.findPOById(a.poId))!.status).toBe('ordered');
  });

  it('rejects receiving on a cancelled PO', async () => {
    const { poId, itemId } = await createOrderedPo();
    await procurementRepository.updatePOStatus(poId, 'cancelled');

    const result = await procurementService.receivePO(poId, [{ itemId, receiveNow: 10 }], ECommercePlatform.OFFLINE, 'mgr-1');

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/cannot receive/);
    expect((await procurementRepository.findPOItems(poId))[0].received_qty).toBe(0);
    expect((await procurementRepository.findPOById(poId))!.status).toBe('cancelled');
  });

  it('rejects receiving on a draft PO', async () => {
    const poId = await procurementRepository.createPO({
      vendorId: null,
      items: [{ productId: 'p-1', variantId: null, productName: 'P', orderedQty: 10, unitCost: 1 }],
    });
    const items = await procurementRepository.findPOItems(poId);

    const result = await procurementService.receivePO(poId, [{ itemId: items[0].id, receiveNow: 10 }], ECommercePlatform.OFFLINE, 'mgr-1');

    expect(result.success).toBe(false);
    expect((await procurementRepository.findPOItems(poId))[0].received_qty).toBe(0);
  });

  it('rejects receiving more than the ordered quantity — no partial write', async () => {
    const { poId, itemId } = await createOrderedPo();
    await procurementRepository.incrementReceivedQty(itemId, 8);

    const result = await procurementService.receivePO(poId, [{ itemId, receiveNow: 5 }], ECommercePlatform.OFFLINE, 'mgr-1');

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/exceeds/);
    expect((await procurementRepository.findPOItems(poId))[0].received_qty).toBe(8);
  });

  it('rejects non-finite quantities', async () => {
    const { poId, itemId } = await createOrderedPo();

    const result = await procurementService.receivePO(
      poId,
      [{ itemId, receiveNow: Number.POSITIVE_INFINITY }],
      ECommercePlatform.OFFLINE,
      'mgr-1'
    );

    expect(result.success).toBe(false);
    expect((await procurementRepository.findPOItems(poId))[0].received_qty).toBe(0);
  });

  it('a retried receive after success fails closed instead of double-crediting', async () => {
    const { poId, itemId } = await createOrderedPo();

    const first = await procurementService.receivePO(poId, [{ itemId, receiveNow: 10 }], ECommercePlatform.OFFLINE, 'mgr-1');
    expect(first.success).toBe(true);
    expect(first.newStatus).toBe('received');

    const retry = await procurementService.receivePO(poId, [{ itemId, receiveNow: 10 }], ECommercePlatform.OFFLINE, 'mgr-1');
    expect(retry.success).toBe(false);
    expect((await procurementRepository.findPOItems(poId))[0].received_qty).toBe(10);
  });

  it('a valid partial receive increments once, stays partially_received, and passes movement metadata', async () => {
    const { poId, itemId } = await createOrderedPo();

    const result = await procurementService.receivePO(
      poId,
      [{ itemId, receiveNow: 4, rejectedQty: 1 }],
      ECommercePlatform.OFFLINE,
      'mgr-1'
    );

    expect(result.success).toBe(true);
    expect(result.newStatus).toBe('partially_received');
    const saved = (await procurementRepository.findPOItems(poId))[0];
    expect(saved.received_qty).toBe(4);
    expect(saved.rejected_qty).toBe(1);
    expect(mockUpdateInventory).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          productId: 'p-1',
          quantity: 4,
          adjustment: true,
          reason: 'purchase_receive',
          referenceType: 'purchase_order',
          referenceId: poId,
        }),
      ])
    );
  });
});

describe('Phase 2 Purchase workflows, AP, vendor returns & reporting', () => {
  beforeEach(resetTables);

  it('creates draft PO with sequential number & landed cost, edits draft, submits, and blocks editing ordered PO', async () => {
    const poId = await procurementService.createPO({
      vendorId: 'v-1',
      createdBy: 'mgr-1',
      shippingCost: 10,
      discountAmount: 0,
      taxRate: 0.1,
      items: [{ productId: 'p1', productName: 'Classic Tee', orderedQty: 5, unitCost: 10 }],
    });

    const created = await procurementService.findPOById(poId);
    expect(created?.po_number).toMatch(/^PO-\d{4}-0001$/);
    expect(created?.subtotal).toBe(50);
    expect(created?.tax_amount).toBe(5);
    expect(created?.total_amount).toBe(65);
    expect((await procurementService.findPOItems(poId))[0].landed_unit_cost).toBe(12);

    await procurementService.updateDraftPO(
      poId,
      {
        vendorId: 'v-1',
        shippingCost: 0,
        items: [{ productId: 'p1', productName: 'Classic Tee', orderedQty: 4, unitCost: 12 }],
      },
      'mgr-1'
    );
    expect((await procurementService.findPOById(poId))?.total_amount).toBe(48);

    await procurementService.submitPO(poId, 'mgr-1');
    expect((await procurementService.findPOById(poId))?.status).toBe('ordered');
    await expect(
      procurementService.updateDraftPO(poId, { items: [{ productId: 'p1', productName: 'X', orderedQty: 1, unitCost: 1 }] }, 'mgr-1')
    ).rejects.toThrow(/draft/i);
  });

  it('runs quickPurchase with immediate payment and records partial→paid AP payments', async () => {
    const res = await procurementService.quickPurchase({
      vendorId: 'v-1',
      createdBy: 'mgr-1',
      platform: ECommercePlatform.OFFLINE,
      items: [{ productId: 'p1', productName: 'Hoodie', orderedQty: 3, unitCost: 20 }],
      immediatePayment: { amount: 25, method: 'cash' },
    });

    expect(res.success).toBe(true);
    const po = await procurementService.findPOById(res.poId!);
    expect(po?.order_type).toBe('quick_purchase');
    expect(po?.status).toBe('received');
    expect(po?.payment_status).toBe('partial');
    expect(po?.paid_amount).toBe(25);

    await procurementService.recordPayment({
      purchaseOrderId: res.poId!,
      amount: 35,
      method: 'bank_transfer',
      reference: 'TXN-9',
      recordedBy: 'mgr-1',
    });

    const updated = await procurementService.findPOById(res.poId!);
    expect(updated?.payment_status).toBe('paid');
    expect(updated?.paid_amount).toBe(60);
    expect((await procurementService.findPaymentsByPO(res.poId!)).length).toBe(2);
  });

  it('enforces RBAC on vendor returns, caps returnable qty, and prevents double confirmation', async () => {
    const { poId, itemId } = await createOrderedPo('p-1');
    await procurementService.receivePO(poId, [{ itemId, receiveNow: 6 }], ECommercePlatform.OFFLINE, 'mgr-1');

    (permissionService.can as jest.Mock).mockResolvedValueOnce(false);
    await expect(
      procurementService.createVendorReturn({
        purchaseOrderId: poId,
        vendorId: 'v-1',
        notes: null,
        createdBy: 'cashier-1',
        items: [{ productId: 'p-1', productName: 'Product p-1', returnQty: 1 }],
      })
    ).rejects.toThrow(/vendor_return:manage/);

    await expect(
      procurementService.createVendorReturn({
        purchaseOrderId: poId,
        vendorId: 'v-1',
        notes: null,
        createdBy: 'mgr-1',
        items: [{ productId: 'p-1', productName: 'Product p-1', returnQty: 7 }],
      })
    ).rejects.toThrow(/exceeds returnable/);

    const returnId = await procurementService.createVendorReturn({
      purchaseOrderId: poId,
      vendorId: 'v-1',
      notes: 'Damaged',
      createdBy: 'mgr-1',
      items: [{ productId: 'p-1', productName: 'Product p-1', returnQty: 2, reason: 'Torn' }],
    });

    const vr = await procurementRepository.findVendorReturnById(returnId);
    expect(vr?.total_credit).toBe(10);
    expect(vr?.debit_note_number).toMatch(/^DN-\d{4}-0001$/);

    const confirm1 = await procurementService.confirmVendorReturn(returnId, ECommercePlatform.OFFLINE, 'mgr-1');
    expect(confirm1.success).toBe(true);
    expect(mockUpdateInventory).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          productId: 'p-1',
          quantity: -2,
          adjustment: true,
          reason: 'vendor_return',
          referenceType: 'vendor_return',
          referenceId: returnId,
        }),
      ])
    );

    const confirm2 = await procurementService.confirmVendorReturn(returnId, ECommercePlatform.OFFLINE, 'mgr-1');
    expect(confirm2.success).toBe(false);
  });

  it('fixes upsertInventoryConfig PK conflict for both null and non-null variantId', async () => {
    await procurementRepository.upsertInventoryConfig('prod-1', null, 5, 20, 'v-1');
    await procurementRepository.upsertInventoryConfig('prod-1', null, 8, 25, 'v-2');
    await procurementRepository.upsertInventoryConfig('prod-1', 'var-m', 3, 12, 'v-1');

    const base = await procurementRepository.findInventoryConfig('prod-1', null);
    expect(base?.variant_id).toBe('');
    expect(base?.reorder_point).toBe(8);
    expect(base?.reorder_qty).toBe(25);
    expect(base?.default_vendor_id).toBe('v-2');

    const variant = await procurementRepository.findInventoryConfig('prod-1', 'var-m');
    expect(variant?.reorder_point).toBe(3);
  });

  it('computes purchase reporting queries and unitCostMap accurately', async () => {
    const vId = await procurementRepository.createVendor({ name: 'Cotton Mills' });
    const past = Date.now() - 86_400_000 * 5;
    const poId = await procurementService.createPO({
      vendorId: vId,
      createdBy: 'mgr-1',
      expectedDate: past,
      items: [{ productId: 'p-1', variantId: 'var-1', productName: 'Oxford Shirt', orderedQty: 10, unitCost: 15 }],
    });
    await procurementService.submitPO(poId, 'mgr-1');
    const items = await procurementService.findPOItems(poId);
    await procurementService.receivePO(poId, [{ itemId: items[0].id, receiveNow: 6 }], ECommercePlatform.OFFLINE, 'mgr-1');
    await procurementService.recordPayment({ purchaseOrderId: poId, amount: 50, method: 'cash', recordedBy: 'mgr-1' });

    const now = Date.now();
    const from = now - 86_400_000 * 30;
    const to = now + 86_400_000;

    const summary = await procurementService.getPurchaseSummary(from, to, now);
    expect(summary.totalPOs).toBe(1);
    expect(summary.openPOs).toBe(1);
    expect(summary.overduePOs).toBe(1);
    expect(summary.totalOrderedAmount).toBe(150);
    expect(summary.totalReceivedAmount).toBe(90);
    expect(summary.totalPaidAmount).toBe(50);
    expect(summary.totalOutstandingAP).toBe(100);

    const byVendor = await procurementService.getSpendByVendor(from, to);
    expect(byVendor[0].vendorName).toBe('Cotton Mills');
    expect(byVendor[0].outstandingBalance).toBe(100);

    const byProduct = await procurementService.getSpendByProduct(from, to);
    expect(byProduct[0].productName).toBe('Oxford Shirt');
    expect(byProduct[0].receivedQty).toBe(6);

    const open = await procurementService.getOpenAndOverduePOs(now);
    expect(open[0].isOverdue).toBe(true);

    const rvo = await procurementService.getGoodsReceivedVsOrdered(from, to);
    expect(rvo[0].fillRatePct).toBe(60);

    const costMap = await procurementService.getUnitCostMap();
    expect(costMap.get('p-1::var-1')).toBe(15);
    expect(costMap.get('p-1')).toBe(15);

    const csv = await procurementService.exportPurchaseOrdersCsv(from, to);
    expect(csv).toContain('Cotton Mills');
    expect(csv).toContain('150.00');
  });
});
