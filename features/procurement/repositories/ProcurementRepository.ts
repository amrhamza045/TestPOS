/**
 * ProcurementRepository
 *
 * SQLite persistence for vendors, purchase orders, purchase order items,
 * purchase payments, inventory counts, inventory count items, transfer orders,
 * transfer order items, product inventory config (reorder points), vendor
 * returns, and vendor return items.
 *
 * Base tables created in dbSchema v7; extended with AP/financials/landed cost/
 * debit notes in dbSchema v18.
 */

import { db } from '../../../shared/utils/db';
import { generateUUID } from '../../../shared/utils/uuid';
import { addMoney, multiplyMoney, roundMoney, subtractMoney, sumMoney, toCents, toDollars } from '../../../shared/utils/money';
import { formatDebitNoteSequence, formatPODisplayNumber, formatPONumberSequence, isPOOverdue } from '../utils/purchasePricing';

// ── Vendor ────────────────────────────────────────────────────────────────

export interface VendorRow {
  id: string;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  tax_id: string | null;
  payment_terms: string | null;
  currency: string | null;
  is_active: number;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

export interface CreateVendorInput {
  name: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
  taxId?: string | null;
  paymentTerms?: string | null;
  currency?: string | null;
  isActive?: boolean;
}

export interface VendorBalanceSummary {
  vendorId: string;
  poCount: number;
  openPOCount: number;
  totalOrdered: number;
  totalPaid: number;
  outstandingAP: number;
  returnCredit: number;
}

// ── Purchase Order ────────────────────────────────────────────────────────

export type POStatus = 'draft' | 'ordered' | 'partially_received' | 'received' | 'cancelled';
export type POOrderType = 'po' | 'quick_purchase';
export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

export interface PurchaseOrderRow {
  id: string;
  po_number: string | null;
  order_type: POOrderType;
  vendor_id: string | null;
  status: POStatus;
  expected_date: number | null;
  notes: string | null;
  ordered_at: number | null;
  received_at: number | null;
  created_by: string | null;
  subtotal: number;
  discount_amount: number;
  tax_rate: number | null;
  tax_amount: number;
  shipping_cost: number;
  total_amount: number;
  currency: string | null;
  payment_status: PaymentStatus;
  paid_amount: number;
  payment_method: string | null;
  due_date: number | null;
  supplier_invoice_no: string | null;
  created_at: number;
  updated_at: number;
}

export interface PurchaseOrderItemRow {
  id: string;
  purchase_order_id: string;
  product_id: string;
  variant_id: string | null;
  product_name: string;
  sku: string | null;
  option_summary: string | null;
  ordered_qty: number;
  received_qty: number;
  rejected_qty: number;
  unit_cost: number;
  discount_amount: number;
  tax_rate: number | null;
  landed_unit_cost: number | null;
  line_total: number;
}

export interface POItemInput {
  productId: string;
  variantId?: string | null;
  productName: string;
  sku?: string | null;
  optionSummary?: string | null;
  orderedQty: number;
  unitCost: number;
  discountAmount?: number;
  taxRate?: number | null;
  landedUnitCost?: number | null;
  lineTotal?: number;
}

export interface CreatePOInput {
  vendorId?: string | null;
  poNumber?: string | null;
  orderType?: POOrderType;
  expectedDate?: number | null;
  dueDate?: number | null;
  supplierInvoiceNo?: string | null;
  notes?: string | null;
  createdBy?: string | null;
  subtotal?: number;
  discountAmount?: number;
  taxRate?: number | null;
  taxAmount?: number;
  shippingCost?: number;
  totalAmount?: number;
  currency?: string | null;
  paymentStatus?: PaymentStatus;
  paidAmount?: number;
  paymentMethod?: string | null;
  items: POItemInput[];
}

export interface UpdateDraftPOInput {
  vendorId?: string | null;
  expectedDate?: number | null;
  dueDate?: number | null;
  supplierInvoiceNo?: string | null;
  notes?: string | null;
  subtotal?: number;
  discountAmount?: number;
  taxRate?: number | null;
  taxAmount?: number;
  shippingCost?: number;
  totalAmount?: number;
  currency?: string | null;
  items: POItemInput[];
}

// ── Purchase Payments ─────────────────────────────────────────────────────

export interface PurchasePaymentRow {
  id: string;
  purchase_order_id: string;
  vendor_id: string | null;
  amount: number;
  method: string;
  reference: string | null;
  notes: string | null;
  paid_at: number;
  created_by: string | null;
  created_at: number;
}

export interface CreatePurchasePaymentInput {
  purchaseOrderId: string;
  vendorId?: string | null;
  amount: number;
  method: string;
  reference?: string | null;
  notes?: string | null;
  paidAt?: number;
  createdBy?: string | null;
}

// ── Inventory Count ───────────────────────────────────────────────────────

export type CountStatus = 'in_progress' | 'completed' | 'discarded';

export interface InventoryCountRow {
  id: string;
  status: CountStatus;
  started_by: string | null;
  started_at: number;
  completed_at: number | null;
  notes: string | null;
}

export interface InventoryCountItemRow {
  id: string;
  count_id: string;
  product_id: string;
  variant_id: string | null;
  product_name: string;
  sku: string | null;
  expected_qty: number;
  counted_qty: number | null;
}

// ── Transfer Order ────────────────────────────────────────────────────────

export type TransferStatus = 'draft' | 'in_transit' | 'received' | 'cancelled';

export interface TransferOrderRow {
  id: string;
  from_location: string;
  to_location: string;
  status: TransferStatus;
  notes: string | null;
  created_by: string | null;
  created_at: number;
  updated_at: number;
}

export interface TransferOrderItemRow {
  id: string;
  transfer_order_id: string;
  product_id: string;
  variant_id: string | null;
  product_name: string;
  transfer_qty: number;
}

// ── Product Inventory Config (reorder points) ─────────────────────────────

export interface ProductInventoryConfigRow {
  product_id: string;
  variant_id: string;
  reorder_point: number;
  reorder_qty: number;
  default_vendor_id: string | null;
  updated_at: number;
}

// ── Vendor Return ─────────────────────────────────────────────────────────

export type VendorReturnStatus = 'pending' | 'confirmed' | 'cancelled';
export type VendorCreditStatus = 'pending' | 'credited' | 'refunded';

export interface VendorReturnRow {
  id: string;
  purchase_order_id: string;
  vendor_id: string;
  debit_note_number: string | null;
  status: VendorReturnStatus;
  total_credit: number;
  credit_status: VendorCreditStatus;
  confirmed_at: number | null;
  notes: string | null;
  created_by: string | null;
  created_at: number;
  updated_at: number;
}

export interface VendorReturnItemRow {
  id: string;
  vendor_return_id: string;
  product_id: string;
  variant_id: string | null;
  product_name: string;
  return_qty: number;
  unit_cost: number;
  line_credit: number;
  reason: string | null;
}

// ── Reporting Types ───────────────────────────────────────────────────────

export interface PurchaseSummary {
  totalPOs: number;
  openPOs: number;
  overduePOs: number;
  receivedPOs: number;
  cancelledPOs: number;
  quickPurchaseCount: number;
  totalOrderedAmount: number;
  totalReceivedAmount: number;
  totalPaidAmount: number;
  totalOutstandingAP: number;
  totalVendorReturns: number;
  totalVendorReturnCredit: number;
}

export interface VendorSpendRow {
  vendorId: string;
  vendorName: string;
  poCount: number;
  totalOrdered: number;
  totalReceived: number;
  totalPaid: number;
  outstandingBalance: number;
  returnCredit: number;
}

export interface ProductSpendRow {
  productId: string;
  variantId: string | null;
  productName: string;
  sku: string | null;
  orderedQty: number;
  receivedQty: number;
  avgUnitCost: number;
  totalSpend: number;
}

export interface OpenPORow {
  poId: string;
  poNumber: string;
  vendorId: string | null;
  vendorName: string;
  status: POStatus;
  expectedDate: number | null;
  dueDate: number | null;
  isOverdue: boolean;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  orderedQtyTotal: number;
  receivedQtyTotal: number;
}

export interface ReceivedVsOrderedRow {
  poId: string;
  poNumber: string;
  vendorName: string;
  status: POStatus;
  orderedQty: number;
  receivedQty: number;
  fillRatePct: number;
  orderedValue: number;
  receivedValue: number;
}

// ── Helpers ───────────────────────────────────────────────────────────────

function itemEffectiveTotal(item: PurchaseOrderItemRow): number {
  return item.line_total > 0 ? item.line_total : multiplyMoney(item.unit_cost, item.ordered_qty);
}

function itemReceivedValue(item: PurchaseOrderItemRow): number {
  const unitBasis = item.landed_unit_cost && item.landed_unit_cost > 0 ? item.landed_unit_cost : item.unit_cost;
  return multiplyMoney(unitBasis, item.received_qty);
}

// ── Repository ────────────────────────────────────────────────────────────

export class ProcurementRepository {
  // ── Vendors ───────────────────────────────────────────────────────────

  async createVendor(input: CreateVendorInput): Promise<string> {
    const id = generateUUID();
    const now = Date.now();
    await db.runAsync(
      `INSERT INTO vendors
         (id, name, contact_name, email, phone, address, notes, tax_id, payment_terms, currency, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name.trim(),
        input.contactName ?? null,
        input.email ?? null,
        input.phone ?? null,
        input.address ?? null,
        input.notes ?? null,
        input.taxId ?? null,
        input.paymentTerms ?? null,
        input.currency ?? null,
        input.isActive === false ? 0 : 1,
        now,
        now,
      ]
    );
    return id;
  }

  async findAllVendors(options?: { includeInactive?: boolean }): Promise<VendorRow[]> {
    if (options?.includeInactive) {
      return db.getAllAsync<VendorRow>('SELECT * FROM vendors WHERE deleted_at IS NULL ORDER BY name ASC');
    }
    return db.getAllAsync<VendorRow>('SELECT * FROM vendors WHERE deleted_at IS NULL AND COALESCE(is_active, 1) = 1 ORDER BY name ASC');
  }

  async findVendorById(id: string): Promise<VendorRow | null> {
    return db.getFirstAsync<VendorRow>('SELECT * FROM vendors WHERE id = ?', [id]);
  }

  async updateVendor(id: string, input: Partial<CreateVendorInput>): Promise<void> {
    const now = Date.now();
    const fields: string[] = [];
    const values: Array<string | number | null> = [];
    if (input.name !== undefined) {
      fields.push('name = ?');
      values.push(input.name.trim());
    }
    if (input.contactName !== undefined) {
      fields.push('contact_name = ?');
      values.push(input.contactName);
    }
    if (input.email !== undefined) {
      fields.push('email = ?');
      values.push(input.email);
    }
    if (input.phone !== undefined) {
      fields.push('phone = ?');
      values.push(input.phone);
    }
    if (input.address !== undefined) {
      fields.push('address = ?');
      values.push(input.address);
    }
    if (input.notes !== undefined) {
      fields.push('notes = ?');
      values.push(input.notes);
    }
    if (input.taxId !== undefined) {
      fields.push('tax_id = ?');
      values.push(input.taxId);
    }
    if (input.paymentTerms !== undefined) {
      fields.push('payment_terms = ?');
      values.push(input.paymentTerms);
    }
    if (input.currency !== undefined) {
      fields.push('currency = ?');
      values.push(input.currency);
    }
    if (input.isActive !== undefined) {
      fields.push('is_active = ?');
      values.push(input.isActive ? 1 : 0);
    }
    if (!fields.length) return;
    fields.push('updated_at = ?');
    values.push(now, id);
    await db.runAsync(`UPDATE vendors SET ${fields.join(', ')} WHERE id = ?`, values);
  }

  async softDeleteVendor(id: string): Promise<void> {
    const now = Date.now();
    await db.runAsync('UPDATE vendors SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id]);
  }

  async getVendorBalances(): Promise<Map<string, VendorBalanceSummary>> {
    const [pos, returns] = await Promise.all([
      db.getAllAsync<PurchaseOrderRow>('SELECT * FROM purchase_orders WHERE vendor_id IS NOT NULL'),
      db.getAllAsync<VendorReturnRow>("SELECT * FROM vendor_returns WHERE status = 'confirmed'"),
    ]);

    const map = new Map<string, VendorBalanceSummary>();
    const ensure = (vendorId: string): VendorBalanceSummary => {
      let entry = map.get(vendorId);
      if (!entry) {
        entry = { vendorId, poCount: 0, openPOCount: 0, totalOrdered: 0, totalPaid: 0, outstandingAP: 0, returnCredit: 0 };
        map.set(vendorId, entry);
      }
      return entry;
    };

    for (const po of pos) {
      if (!po.vendor_id) continue;
      const entry = ensure(po.vendor_id);
      entry.poCount++;
      if (po.status === 'cancelled') continue;
      if (po.status === 'draft' || po.status === 'ordered' || po.status === 'partially_received') {
        entry.openPOCount++;
      }
      entry.totalOrdered = addMoney(entry.totalOrdered, po.total_amount ?? 0);
      entry.totalPaid = addMoney(entry.totalPaid, po.paid_amount ?? 0);
      entry.outstandingAP = Math.max(0, subtractMoney(entry.totalOrdered, entry.totalPaid));
    }

    for (const vr of returns) {
      const entry = ensure(vr.vendor_id);
      entry.returnCredit = addMoney(entry.returnCredit, vr.total_credit ?? 0);
    }

    return map;
  }

  // ── Purchase Orders ───────────────────────────────────────────────────

  async getNextPONumber(year: number = new Date().getFullYear()): Promise<string> {
    const prefix = `PO-${year}-`;
    const row = await db.getFirstAsync<{ max_num: string | null }>(
      'SELECT MAX(po_number) AS max_num FROM purchase_orders WHERE po_number LIKE ?',
      [`${prefix}%`]
    );
    const prev = row?.max_num ? parseInt(row.max_num.slice(prefix.length), 10) : 0;
    const next = Number.isFinite(prev) && prev > 0 ? prev + 1 : 1;
    return formatPONumberSequence(year, next);
  }

  async getNextDebitNoteNumber(year: number = new Date().getFullYear()): Promise<string> {
    const prefix = `DN-${year}-`;
    const row = await db.getFirstAsync<{ max_num: string | null }>(
      'SELECT MAX(debit_note_number) AS max_num FROM vendor_returns WHERE debit_note_number LIKE ?',
      [`${prefix}%`]
    );
    const prev = row?.max_num ? parseInt(row.max_num.slice(prefix.length), 10) : 0;
    const next = Number.isFinite(prev) && prev > 0 ? prev + 1 : 1;
    return formatDebitNoteSequence(year, next);
  }

  async createPO(input: CreatePOInput): Promise<string> {
    const id = generateUUID();
    const now = Date.now();
    const poNumber = input.poNumber ?? (await this.getNextPONumber(new Date(now).getFullYear()));
    const fallbackTotal = sumMoney(input.items.map(i => i.lineTotal ?? multiplyMoney(i.unitCost, i.orderedQty)));

    await db.runAsync(
      `INSERT INTO purchase_orders (
         id, po_number, order_type, vendor_id, status, expected_date, due_date, supplier_invoice_no, notes,
         created_by, subtotal, discount_amount, tax_rate, tax_amount, shipping_cost, total_amount,
         currency, payment_status, paid_amount, payment_method, created_at, updated_at
       ) VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        poNumber,
        input.orderType ?? 'po',
        input.vendorId ?? null,
        input.expectedDate ?? null,
        input.dueDate ?? null,
        input.supplierInvoiceNo ?? null,
        input.notes ?? null,
        input.createdBy ?? null,
        roundMoney(input.subtotal ?? fallbackTotal),
        roundMoney(input.discountAmount ?? 0),
        input.taxRate ?? null,
        roundMoney(input.taxAmount ?? 0),
        roundMoney(input.shippingCost ?? 0),
        roundMoney(input.totalAmount ?? fallbackTotal),
        input.currency ?? null,
        input.paymentStatus ?? 'unpaid',
        roundMoney(input.paidAmount ?? 0),
        input.paymentMethod ?? null,
        now,
        now,
      ]
    );
    await this.insertPOItems(id, input.items);
    return id;
  }

  private async insertPOItems(poId: string, items: ReadonlyArray<POItemInput>): Promise<void> {
    for (const item of items) {
      const itemId = generateUUID();
      const lineTotal = item.lineTotal ?? multiplyMoney(item.unitCost, item.orderedQty);
      await db.runAsync(
        `INSERT INTO purchase_order_items (
           id, purchase_order_id, product_id, variant_id, product_name, sku, option_summary,
           ordered_qty, received_qty, rejected_qty, unit_cost, discount_amount, tax_rate, landed_unit_cost, line_total
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?)`,
        [
          itemId,
          poId,
          item.productId,
          item.variantId ?? null,
          item.productName,
          item.sku ?? null,
          item.optionSummary ?? null,
          item.orderedQty,
          roundMoney(item.unitCost),
          roundMoney(item.discountAmount ?? 0),
          item.taxRate ?? null,
          item.landedUnitCost !== undefined && item.landedUnitCost !== null ? roundMoney(item.landedUnitCost) : roundMoney(item.unitCost),
          roundMoney(lineTotal),
        ]
      );
    }
  }

  async updateDraftPO(id: string, input: UpdateDraftPOInput): Promise<void> {
    const now = Date.now();
    const fallbackTotal = sumMoney(input.items.map(i => i.lineTotal ?? multiplyMoney(i.unitCost, i.orderedQty)));
    await db.withTransactionAsync(async () => {
      await db.runAsync(
        `UPDATE purchase_orders
         SET vendor_id = ?, expected_date = ?, due_date = ?, supplier_invoice_no = ?, notes = ?,
             subtotal = ?, discount_amount = ?, tax_rate = ?, tax_amount = ?, shipping_cost = ?, total_amount = ?,
             currency = ?, updated_at = ?
         WHERE id = ? AND status = 'draft'`,
        [
          input.vendorId ?? null,
          input.expectedDate ?? null,
          input.dueDate ?? null,
          input.supplierInvoiceNo ?? null,
          input.notes ?? null,
          roundMoney(input.subtotal ?? fallbackTotal),
          roundMoney(input.discountAmount ?? 0),
          input.taxRate ?? null,
          roundMoney(input.taxAmount ?? 0),
          roundMoney(input.shippingCost ?? 0),
          roundMoney(input.totalAmount ?? fallbackTotal),
          input.currency ?? null,
          now,
          id,
        ]
      );
      await db.runAsync('DELETE FROM purchase_order_items WHERE purchase_order_id = ?', [id]);
      await this.insertPOItems(id, input.items);
    });
  }

  async findAllPOs(status?: POStatus): Promise<PurchaseOrderRow[]> {
    if (status) {
      return db.getAllAsync<PurchaseOrderRow>('SELECT * FROM purchase_orders WHERE status = ? ORDER BY created_at DESC', [status]);
    }
    return db.getAllAsync<PurchaseOrderRow>('SELECT * FROM purchase_orders ORDER BY created_at DESC');
  }

  async findPOsByVendor(vendorId: string): Promise<PurchaseOrderRow[]> {
    return db.getAllAsync<PurchaseOrderRow>('SELECT * FROM purchase_orders WHERE vendor_id = ? ORDER BY created_at DESC', [vendorId]);
  }

  async findPOsInRange(fromMs?: number, toMs?: number, status?: POStatus): Promise<PurchaseOrderRow[]> {
    const clauses: string[] = [];
    const params: Array<string | number> = [];
    if (fromMs !== undefined) {
      clauses.push('created_at >= ?');
      params.push(fromMs);
    }
    if (toMs !== undefined) {
      clauses.push('created_at <= ?');
      params.push(toMs);
    }
    if (status) {
      clauses.push('status = ?');
      params.push(status);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    return db.getAllAsync<PurchaseOrderRow>(`SELECT * FROM purchase_orders ${where} ORDER BY created_at DESC`, params);
  }

  async findPOById(id: string): Promise<PurchaseOrderRow | null> {
    return db.getFirstAsync<PurchaseOrderRow>('SELECT * FROM purchase_orders WHERE id = ?', [id]);
  }

  async findPOItems(purchaseOrderId: string): Promise<PurchaseOrderItemRow[]> {
    return db.getAllAsync<PurchaseOrderItemRow>('SELECT * FROM purchase_order_items WHERE purchase_order_id = ?', [purchaseOrderId]);
  }

  async findPOItemsByOrderIds(poIds: ReadonlyArray<string>): Promise<PurchaseOrderItemRow[]> {
    if (poIds.length === 0) return [];
    const placeholders = poIds.map(() => '?').join(',');
    return db.getAllAsync<PurchaseOrderItemRow>(`SELECT * FROM purchase_order_items WHERE purchase_order_id IN (${placeholders})`, [
      ...poIds,
    ]);
  }

  async updatePOStatus(id: string, status: POStatus, orderedAt?: number, receivedAt?: number): Promise<void> {
    const now = Date.now();
    const fields = ['status = ?', 'updated_at = ?'];
    const params: Array<string | number> = [status, now];
    if (orderedAt !== undefined) {
      fields.push('ordered_at = ?');
      params.push(orderedAt);
    }
    if (receivedAt !== undefined) {
      fields.push('received_at = ?');
      params.push(receivedAt);
    }
    params.push(id);
    await db.runAsync(`UPDATE purchase_orders SET ${fields.join(', ')} WHERE id = ?`, params);
  }

  async incrementReceivedQty(itemId: string, qty: number, rejectedQty: number = 0, actualUnitCost?: number): Promise<void> {
    const now = Date.now();
    if (actualUnitCost !== undefined && Number.isFinite(actualUnitCost) && actualUnitCost >= 0) {
      await db.runAsync(
        `UPDATE purchase_order_items
         SET received_qty = received_qty + ?, rejected_qty = rejected_qty + ?, unit_cost = ?, landed_unit_cost = ?
         WHERE id = ?`,
        [qty, rejectedQty, roundMoney(actualUnitCost), roundMoney(actualUnitCost), itemId]
      );
    } else {
      await db.runAsync(`UPDATE purchase_order_items SET received_qty = received_qty + ?, rejected_qty = rejected_qty + ? WHERE id = ?`, [
        qty,
        rejectedQty,
        itemId,
      ]);
    }
    const item = await db.getFirstAsync<{ purchase_order_id: string }>('SELECT purchase_order_id FROM purchase_order_items WHERE id = ?', [
      itemId,
    ]);
    if (item) {
      await db.runAsync('UPDATE purchase_orders SET updated_at = ? WHERE id = ?', [now, item.purchase_order_id]);
    }
  }

  async updatePOPaymentSummary(id: string, paidAmount: number, paymentStatus: PaymentStatus, paymentMethod?: string | null): Promise<void> {
    const now = Date.now();
    if (paymentMethod !== undefined) {
      await db.runAsync('UPDATE purchase_orders SET paid_amount = ?, payment_status = ?, payment_method = ?, updated_at = ? WHERE id = ?', [
        roundMoney(paidAmount),
        paymentStatus,
        paymentMethod,
        now,
        id,
      ]);
    } else {
      await db.runAsync('UPDATE purchase_orders SET paid_amount = ?, payment_status = ?, updated_at = ? WHERE id = ?', [
        roundMoney(paidAmount),
        paymentStatus,
        now,
        id,
      ]);
    }
  }

  // ── Purchase Payments ─────────────────────────────────────────────────

  async recordPayment(input: CreatePurchasePaymentInput): Promise<string> {
    const id = generateUUID();
    const now = Date.now();
    await db.runAsync(
      `INSERT INTO purchase_payments
         (id, purchase_order_id, vendor_id, amount, method, reference, notes, paid_at, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.purchaseOrderId,
        input.vendorId ?? null,
        roundMoney(input.amount),
        input.method,
        input.reference ?? null,
        input.notes ?? null,
        input.paidAt ?? now,
        input.createdBy ?? null,
        now,
      ]
    );
    return id;
  }

  async findPaymentsByPO(purchaseOrderId: string): Promise<PurchasePaymentRow[]> {
    return db.getAllAsync<PurchasePaymentRow>('SELECT * FROM purchase_payments WHERE purchase_order_id = ? ORDER BY paid_at DESC', [
      purchaseOrderId,
    ]);
  }

  // ── Inventory Counts ──────────────────────────────────────────────────

  async createCount(startedBy?: string | null, notes?: string | null): Promise<string> {
    const id = generateUUID();
    const now = Date.now();
    await db.runAsync(
      `INSERT INTO inventory_counts (id, status, started_by, started_at, notes)
       VALUES (?, 'in_progress', ?, ?, ?)`,
      [id, startedBy ?? null, now, notes ?? null]
    );
    return id;
  }

  async findCountById(id: string): Promise<InventoryCountRow | null> {
    return db.getFirstAsync<InventoryCountRow>('SELECT * FROM inventory_counts WHERE id = ?', [id]);
  }

  async findAllCounts(): Promise<InventoryCountRow[]> {
    return db.getAllAsync<InventoryCountRow>('SELECT * FROM inventory_counts ORDER BY started_at DESC');
  }

  async updateCountStatus(id: string, status: CountStatus, completedAt?: number): Promise<void> {
    if (completedAt !== undefined) {
      await db.runAsync('UPDATE inventory_counts SET status = ?, completed_at = ? WHERE id = ?', [status, completedAt, id]);
    } else {
      await db.runAsync('UPDATE inventory_counts SET status = ? WHERE id = ?', [status, id]);
    }
  }

  async addCountItem(
    countId: string,
    productId: string,
    variantId: string | null,
    productName: string,
    sku: string | null,
    expectedQty: number
  ): Promise<string> {
    const id = generateUUID();
    await db.runAsync(
      `INSERT INTO inventory_count_items
         (id, count_id, product_id, variant_id, product_name, sku, expected_qty, counted_qty)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
      [id, countId, productId, variantId, productName, sku, expectedQty]
    );
    return id;
  }

  async findCountItems(countId: string): Promise<InventoryCountItemRow[]> {
    return db.getAllAsync<InventoryCountItemRow>('SELECT * FROM inventory_count_items WHERE count_id = ?', [countId]);
  }

  async updateCountedQty(itemId: string, countedQty: number | null): Promise<void> {
    await db.runAsync('UPDATE inventory_count_items SET counted_qty = ? WHERE id = ?', [countedQty, itemId]);
  }

  // ── Transfer Orders ───────────────────────────────────────────────────

  async createTransferOrder(
    fromLocation: string,
    toLocation: string,
    notes: string | null,
    createdBy: string | null,
    items: Array<{ productId: string; variantId?: string | null; productName: string; transferQty: number }>
  ): Promise<string> {
    const id = generateUUID();
    const now = Date.now();
    await db.runAsync(
      `INSERT INTO transfer_orders (id, from_location, to_location, status, notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, 'draft', ?, ?, ?, ?)`,
      [id, fromLocation.trim(), toLocation.trim(), notes, createdBy, now, now]
    );
    for (const item of items) {
      const itemId = generateUUID();
      await db.runAsync(
        `INSERT INTO transfer_order_items (id, transfer_order_id, product_id, variant_id, product_name, transfer_qty)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [itemId, id, item.productId, item.variantId ?? null, item.productName, item.transferQty]
      );
    }
    return id;
  }

  async findTransferOrderById(id: string): Promise<TransferOrderRow | null> {
    return db.getFirstAsync<TransferOrderRow>('SELECT * FROM transfer_orders WHERE id = ?', [id]);
  }

  async findAllTransferOrders(status?: TransferStatus): Promise<TransferOrderRow[]> {
    if (status) {
      return db.getAllAsync<TransferOrderRow>('SELECT * FROM transfer_orders WHERE status = ? ORDER BY created_at DESC', [status]);
    }
    return db.getAllAsync<TransferOrderRow>('SELECT * FROM transfer_orders ORDER BY created_at DESC');
  }

  async findTransferOrderItems(transferOrderId: string): Promise<TransferOrderItemRow[]> {
    return db.getAllAsync<TransferOrderItemRow>('SELECT * FROM transfer_order_items WHERE transfer_order_id = ?', [transferOrderId]);
  }

  async updateTransferOrderStatus(id: string, status: TransferStatus): Promise<void> {
    const now = Date.now();
    await db.runAsync('UPDATE transfer_orders SET status = ?, updated_at = ? WHERE id = ?', [status, now, id]);
  }

  // ── Product Inventory Config ──────────────────────────────────────────

  /**
   * Fixed PK conflict bug: variant_id is TEXT NOT NULL DEFAULT '' with
   * PRIMARY KEY (product_id, variant_id). Passing NULL or ON CONFLICT
   * COALESCE(...) threw SQLite constraint errors on save.
   */
  async upsertInventoryConfig(
    productId: string,
    variantId: string | null,
    reorderPoint: number,
    reorderQty: number,
    defaultVendorId?: string | null
  ): Promise<void> {
    const now = Date.now();
    const normalizedVariantId = variantId ?? '';
    await db.runAsync(
      `INSERT INTO product_inventory_config
         (product_id, variant_id, reorder_point, reorder_qty, default_vendor_id, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(product_id, variant_id)
       DO UPDATE SET reorder_point = excluded.reorder_point,
                     reorder_qty   = excluded.reorder_qty,
                     default_vendor_id = excluded.default_vendor_id,
                     updated_at    = excluded.updated_at`,
      [productId, normalizedVariantId, reorderPoint, reorderQty, defaultVendorId ?? null, now]
    );
  }

  async findInventoryConfig(productId: string, variantId?: string | null): Promise<ProductInventoryConfigRow | null> {
    return db.getFirstAsync<ProductInventoryConfigRow>('SELECT * FROM product_inventory_config WHERE product_id = ? AND variant_id = ?', [
      productId,
      variantId ?? '',
    ]);
  }

  async findAllInventoryConfigs(): Promise<ProductInventoryConfigRow[]> {
    return db.getAllAsync<ProductInventoryConfigRow>('SELECT * FROM product_inventory_config');
  }

  // ── Vendor Returns ────────────────────────────────────────────────────

  async createVendorReturn(
    purchaseOrderId: string,
    vendorId: string,
    notes: string | null,
    createdBy: string | null,
    items: Array<{
      productId: string;
      variantId?: string | null;
      productName: string;
      returnQty: number;
      unitCost?: number;
      lineCredit?: number;
      reason?: string | null;
    }>,
    debitNoteNumber?: string | null
  ): Promise<string> {
    const id = generateUUID();
    const now = Date.now();
    const noteNo = debitNoteNumber ?? (await this.getNextDebitNoteNumber(new Date(now).getFullYear()));
    const totalCredit = sumMoney(items.map(i => i.lineCredit ?? multiplyMoney(i.unitCost ?? 0, i.returnQty)));
    await db.runAsync(
      `INSERT INTO vendor_returns
         (id, purchase_order_id, vendor_id, debit_note_number, status, total_credit, credit_status, notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'pending', ?, 'pending', ?, ?, ?, ?)`,
      [id, purchaseOrderId, vendorId, noteNo, totalCredit, notes, createdBy, now, now]
    );
    for (const item of items) {
      const itemId = generateUUID();
      const unitCost = roundMoney(item.unitCost ?? 0);
      const lineCredit = roundMoney(item.lineCredit ?? multiplyMoney(unitCost, item.returnQty));
      await db.runAsync(
        `INSERT INTO vendor_return_items
           (id, vendor_return_id, product_id, variant_id, product_name, return_qty, unit_cost, line_credit, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [itemId, id, item.productId, item.variantId ?? null, item.productName, item.returnQty, unitCost, lineCredit, item.reason ?? null]
      );
    }
    return id;
  }

  async findVendorReturnById(id: string): Promise<VendorReturnRow | null> {
    return db.getFirstAsync<VendorReturnRow>('SELECT * FROM vendor_returns WHERE id = ?', [id]);
  }

  async findAllVendorReturns(status?: VendorReturnStatus): Promise<VendorReturnRow[]> {
    if (status) {
      return db.getAllAsync<VendorReturnRow>('SELECT * FROM vendor_returns WHERE status = ? ORDER BY created_at DESC', [status]);
    }
    return db.getAllAsync<VendorReturnRow>('SELECT * FROM vendor_returns ORDER BY created_at DESC');
  }

  async findVendorReturnsByPO(purchaseOrderId: string): Promise<VendorReturnRow[]> {
    return db.getAllAsync<VendorReturnRow>('SELECT * FROM vendor_returns WHERE purchase_order_id = ? ORDER BY created_at DESC', [
      purchaseOrderId,
    ]);
  }

  async findVendorReturnItems(vendorReturnId: string): Promise<VendorReturnItemRow[]> {
    return db.getAllAsync<VendorReturnItemRow>('SELECT * FROM vendor_return_items WHERE vendor_return_id = ?', [vendorReturnId]);
  }

  async getAlreadyReturnedQtyByPO(purchaseOrderId: string): Promise<Map<string, number>> {
    const rows = await db.getAllAsync<{ product_id: string; variant_id: string | null; total_qty: number }>(
      `SELECT vri.product_id, vri.variant_id, SUM(vri.return_qty) AS total_qty
       FROM vendor_return_items vri
       INNER JOIN vendor_returns vr ON vr.id = vri.vendor_return_id
       WHERE vr.purchase_order_id = ? AND vr.status IN ('pending', 'confirmed')
       GROUP BY vri.product_id, COALESCE(vri.variant_id, '')`,
      [purchaseOrderId]
    );
    const map = new Map<string, number>();
    for (const r of rows) {
      map.set(`${r.product_id}::${r.variant_id ?? ''}`, r.total_qty ?? 0);
    }
    return map;
  }

  async updateVendorReturnStatus(
    id: string,
    status: VendorReturnStatus,
    creditStatus?: VendorCreditStatus,
    confirmedAt?: number
  ): Promise<void> {
    const now = Date.now();
    const fields = ['status = ?', 'updated_at = ?'];
    const params: Array<string | number> = [status, now];
    if (creditStatus !== undefined) {
      fields.push('credit_status = ?');
      params.push(creditStatus);
    }
    if (confirmedAt !== undefined) {
      fields.push('confirmed_at = ?');
      params.push(confirmedAt);
    }
    params.push(id);
    await db.runAsync(`UPDATE vendor_returns SET ${fields.join(', ')} WHERE id = ?`, params);
  }

  // ── Reporting Queries (money via shared/utils/money.ts) ───────────────

  async getPurchaseSummary(from: number, to: number, now: number = Date.now()): Promise<PurchaseSummary> {
    const [pos, returns] = await Promise.all([
      this.findPOsInRange(from, to),
      db.getAllAsync<VendorReturnRow>("SELECT * FROM vendor_returns WHERE created_at >= ? AND created_at <= ? AND status = 'confirmed'", [
        from,
        to,
      ]),
    ]);
    const nonCancelled = pos.filter(p => p.status !== 'cancelled');
    const items = await this.findPOItemsByOrderIds(nonCancelled.map(p => p.id));

    let openPOs = 0;
    let overduePOs = 0;
    let receivedPOs = 0;
    let cancelledPOs = 0;
    let quickPurchaseCount = 0;

    for (const po of pos) {
      if (po.status === 'cancelled') {
        cancelledPOs++;
        continue;
      }
      if (po.order_type === 'quick_purchase') quickPurchaseCount++;
      if (po.status === 'received') receivedPOs++;
      else openPOs++;
      if (isPOOverdue(po, now)) overduePOs++;
    }

    const totalOrderedAmount = sumMoney(nonCancelled.map(p => p.total_amount ?? 0));
    const totalReceivedAmount = sumMoney(items.map(itemReceivedValue));
    const totalPaidAmount = sumMoney(nonCancelled.map(p => p.paid_amount ?? 0));
    const totalOutstandingAP = Math.max(0, subtractMoney(totalOrderedAmount, totalPaidAmount));
    const totalVendorReturnCredit = sumMoney(returns.map(r => r.total_credit ?? 0));

    return {
      totalPOs: pos.length,
      openPOs,
      overduePOs,
      receivedPOs,
      cancelledPOs,
      quickPurchaseCount,
      totalOrderedAmount,
      totalReceivedAmount,
      totalPaidAmount,
      totalOutstandingAP,
      totalVendorReturns: returns.length,
      totalVendorReturnCredit,
    };
  }

  async getSpendByVendor(from: number, to: number): Promise<VendorSpendRow[]> {
    const [pos, vendors, returns] = await Promise.all([
      this.findPOsInRange(from, to),
      this.findAllVendors({ includeInactive: true }),
      db.getAllAsync<VendorReturnRow>("SELECT * FROM vendor_returns WHERE created_at >= ? AND created_at <= ? AND status = 'confirmed'", [
        from,
        to,
      ]),
    ]);
    const vendorNameMap = new Map(vendors.map(v => [v.id, v.name]));
    const activePOs = pos.filter(p => p.status !== 'cancelled');
    const items = await this.findPOItemsByOrderIds(activePOs.map(p => p.id));
    const poVendorMap = new Map(activePOs.map(p => [p.id, p.vendor_id ?? '__none__']));

    const buckets = new Map<
      string,
      { poCount: number; orderedCents: number; receivedCents: number; paidCents: number; returnCreditCents: number }
    >();
    const ensure = (vendorId: string) => {
      let b = buckets.get(vendorId);
      if (!b) {
        b = { poCount: 0, orderedCents: 0, receivedCents: 0, paidCents: 0, returnCreditCents: 0 };
        buckets.set(vendorId, b);
      }
      return b;
    };

    for (const po of activePOs) {
      const key = po.vendor_id ?? '__none__';
      const b = ensure(key);
      b.poCount++;
      b.orderedCents += toCents(po.total_amount ?? 0);
      b.paidCents += toCents(po.paid_amount ?? 0);
    }

    for (const item of items) {
      const key = poVendorMap.get(item.purchase_order_id) ?? '__none__';
      ensure(key).receivedCents += toCents(itemReceivedValue(item));
    }

    for (const vr of returns) {
      ensure(vr.vendor_id).returnCreditCents += toCents(vr.total_credit ?? 0);
    }

    return Array.from(buckets.entries())
      .map(([vendorId, b]) => {
        const totalOrdered = toDollars(b.orderedCents);
        const totalPaid = toDollars(b.paidCents);
        return {
          vendorId: vendorId === '__none__' ? '' : vendorId,
          vendorName: vendorId === '__none__' ? 'No Vendor' : (vendorNameMap.get(vendorId) ?? 'Unknown Vendor'),
          poCount: b.poCount,
          totalOrdered,
          totalReceived: toDollars(b.receivedCents),
          totalPaid,
          outstandingBalance: Math.max(0, toDollars(b.orderedCents - b.paidCents)),
          returnCredit: toDollars(b.returnCreditCents),
        };
      })
      .sort((a, b) => b.totalOrdered - a.totalOrdered);
  }

  async getSpendByProduct(from: number, to: number): Promise<ProductSpendRow[]> {
    const pos = (await this.findPOsInRange(from, to)).filter(p => p.status !== 'cancelled');
    const items = await this.findPOItemsByOrderIds(pos.map(p => p.id));

    const buckets = new Map<
      string,
      {
        productId: string;
        variantId: string | null;
        productName: string;
        sku: string | null;
        orderedQty: number;
        receivedQty: number;
        spendCents: number;
      }
    >();

    for (const item of items) {
      const key = `${item.product_id}::${item.variant_id ?? ''}`;
      let b = buckets.get(key);
      if (!b) {
        b = {
          productId: item.product_id,
          variantId: item.variant_id,
          productName: item.product_name,
          sku: item.sku ?? null,
          orderedQty: 0,
          receivedQty: 0,
          spendCents: 0,
        };
        buckets.set(key, b);
      }
      b.orderedQty += item.ordered_qty;
      b.receivedQty += item.received_qty;
      b.spendCents += toCents(itemEffectiveTotal(item));
    }

    return Array.from(buckets.values())
      .map(b => ({
        productId: b.productId,
        variantId: b.variantId,
        productName: b.productName,
        sku: b.sku,
        orderedQty: b.orderedQty,
        receivedQty: b.receivedQty,
        avgUnitCost: b.orderedQty > 0 ? toDollars(Math.round(b.spendCents / b.orderedQty)) : 0,
        totalSpend: toDollars(b.spendCents),
      }))
      .sort((a, b) => b.totalSpend - a.totalSpend);
  }

  async getOpenAndOverduePOs(now: number = Date.now()): Promise<OpenPORow[]> {
    const [pos, vendors] = await Promise.all([
      db.getAllAsync<PurchaseOrderRow>(
        "SELECT * FROM purchase_orders WHERE status IN ('draft','ordered','partially_received') ORDER BY COALESCE(expected_date, created_at) ASC"
      ),
      this.findAllVendors({ includeInactive: true }),
    ]);
    const vendorNameMap = new Map(vendors.map(v => [v.id, v.name]));
    const items = await this.findPOItemsByOrderIds(pos.map(p => p.id));

    const qtyByPO = new Map<string, { ordered: number; received: number }>();
    for (const item of items) {
      const acc = qtyByPO.get(item.purchase_order_id) ?? { ordered: 0, received: 0 };
      acc.ordered += item.ordered_qty;
      acc.received += item.received_qty;
      qtyByPO.set(item.purchase_order_id, acc);
    }

    return pos.map(po => {
      const qty = qtyByPO.get(po.id) ?? { ordered: 0, received: 0 };
      const totalAmount = po.total_amount ?? 0;
      const paidAmount = po.paid_amount ?? 0;
      return {
        poId: po.id,
        poNumber: formatPODisplayNumber(po),
        vendorId: po.vendor_id,
        vendorName: po.vendor_id ? (vendorNameMap.get(po.vendor_id) ?? 'Unknown Vendor') : 'No Vendor',
        status: po.status,
        expectedDate: po.expected_date,
        dueDate: po.due_date,
        isOverdue: isPOOverdue(po, now),
        totalAmount,
        paidAmount,
        outstandingAmount: Math.max(0, subtractMoney(totalAmount, paidAmount)),
        orderedQtyTotal: qty.ordered,
        receivedQtyTotal: qty.received,
      };
    });
  }

  async getGoodsReceivedVsOrdered(from: number, to: number): Promise<ReceivedVsOrderedRow[]> {
    const [pos, vendors] = await Promise.all([this.findPOsInRange(from, to), this.findAllVendors({ includeInactive: true })]);
    const activePOs = pos.filter(p => p.status !== 'cancelled');
    const vendorNameMap = new Map(vendors.map(v => [v.id, v.name]));
    const items = await this.findPOItemsByOrderIds(activePOs.map(p => p.id));

    const aggByPO = new Map<string, { orderedQty: number; receivedQty: number; orderedCents: number; receivedCents: number }>();
    for (const item of items) {
      const acc = aggByPO.get(item.purchase_order_id) ?? { orderedQty: 0, receivedQty: 0, orderedCents: 0, receivedCents: 0 };
      acc.orderedQty += item.ordered_qty;
      acc.receivedQty += item.received_qty;
      acc.orderedCents += toCents(itemEffectiveTotal(item));
      acc.receivedCents += toCents(itemReceivedValue(item));
      aggByPO.set(item.purchase_order_id, acc);
    }

    return activePOs.map(po => {
      const acc = aggByPO.get(po.id) ?? { orderedQty: 0, receivedQty: 0, orderedCents: 0, receivedCents: 0 };
      const fillRatePct = acc.orderedQty > 0 ? Math.min(100, Math.round((acc.receivedQty / acc.orderedQty) * 1000) / 10) : 0;
      return {
        poId: po.id,
        poNumber: formatPODisplayNumber(po),
        vendorName: po.vendor_id ? (vendorNameMap.get(po.vendor_id) ?? 'Unknown Vendor') : 'No Vendor',
        status: po.status,
        orderedQty: acc.orderedQty,
        receivedQty: acc.receivedQty,
        fillRatePct,
        orderedValue: toDollars(acc.orderedCents),
        receivedValue: toDollars(acc.receivedCents),
      };
    });
  }

  /**
   * Returns a map keyed by `${productId}::${variantId ?? ''}` AND `${productId}`
   * fallback containing the latest positive received landed_unit_cost (or unit_cost)
   * from purchase_order_items, for COGS fallback when variant.costPrice is absent.
   */
  async getLatestUnitCostMap(): Promise<Map<string, number>> {
    const rows = await db.getAllAsync<{
      product_id: string;
      variant_id: string | null;
      landed_unit_cost: number | null;
      unit_cost: number;
    }>(
      `SELECT poi.product_id, poi.variant_id, poi.landed_unit_cost, poi.unit_cost
       FROM purchase_order_items poi
       INNER JOIN purchase_orders po ON po.id = poi.purchase_order_id
       WHERE po.status IN ('partially_received', 'received') AND poi.received_qty > 0
       ORDER BY COALESCE(po.received_at, po.updated_at, po.created_at) DESC`
    );

    const map = new Map<string, number>();
    for (const row of rows) {
      const cost = row.landed_unit_cost && row.landed_unit_cost > 0 ? row.landed_unit_cost : row.unit_cost;
      if (!Number.isFinite(cost) || cost <= 0) continue;
      const variantKey = `${row.product_id}::${row.variant_id ?? ''}`;
      if (!map.has(variantKey)) {
        map.set(variantKey, roundMoney(cost));
      }
      if (!map.has(row.product_id)) {
        map.set(row.product_id, roundMoney(cost));
      }
    }
    return map;
  }
}

export const procurementRepository = new ProcurementRepository();
