/**
 * ProcurementService
 *
 * Manages purchase orders, direct quick purchases, receiving (with landed cost
 * & weighted-average cost sync), supplier payments/AP, reorder points, vendor
 * returns (debit notes), transfer orders, and purchase reporting queries.
 * Pushes stock adjustments to the platform via InventoryServiceFactory.
 */

import {
  procurementRepository,
  CreatePOInput,
  UpdateDraftPOInput,
  POItemInput,
  POStatus,
  PurchaseOrderRow,
  PurchaseOrderItemRow,
  PurchasePaymentRow,
  ProductInventoryConfigRow,
  VendorReturnRow,
  VendorReturnItemRow,
  VendorReturnStatus,
  TransferOrderRow,
  TransferOrderItemRow,
  TransferStatus,
  PurchaseSummary,
  VendorSpendRow,
  ProductSpendRow,
  OpenPORow,
  ReceivedVsOrderedRow,
} from '../repositories/ProcurementRepository';
import { InventoryServiceFactory } from '../../inventory/services/InventoryServiceFactory';
import type { InventoryUpdate } from '../../inventory/services/InventoryServiceInterface';
import { auditLogService } from '../../../shared/services/audit/AuditLogService';
import { permissionService } from '../../authentication/services/permissions/PermissionService';
import { notificationService } from '../../../shared/services/notifications/NotificationService';
import { LoggerFactory } from '../../../shared/services/logger/LoggerFactory';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { getPlatformCapabilities } from '../../../shared/utils/platformCapabilities';
import { db } from '../../../shared/utils/db';
import { withKeyedLock } from '../../../shared/utils/keyedLock';
import { addMoney, multiplyMoney, roundMoney, sumMoney } from '../../../shared/utils/money';
import {
  calculatePOTotals,
  derivePaymentStatus,
  exportPurchaseOrderDetailCsvString,
  exportPurchaseOrdersCsvString,
} from '../utils/purchasePricing';
import { applyWeightedAverageCostUpdates } from '../utils/costPriceSync';

/**
 * Extended InventoryUpdate carrying optional movement-ledger metadata agreed
 * with @inventory in Phase 2 (#10/#12). Backwards-compatible with adapters
 * that ignore extra optional fields.
 */
interface MovementAwareInventoryUpdate extends InventoryUpdate {
  reason?:
    | 'sale'
    | 'return'
    | 'exchange'
    | 'purchase_receive'
    | 'vendor_return'
    | 'transfer_in'
    | 'transfer_out'
    | 'stock_count'
    | 'manual_adjustment'
    | 'damage'
    | 'loss'
    | 'opening_stock';
  referenceType?: 'order' | 'return' | 'purchase_order' | 'vendor_return' | 'transfer_order' | 'inventory_count';
  referenceId?: string;
  unitCost?: number;
  notes?: string;
  actorId?: string;
}

export interface ReceiveLineInput {
  itemId: string;
  receiveNow: number;
  rejectedQty?: number;
  actualUnitCost?: number;
}

export interface ReceiveResult {
  success: boolean;
  newStatus: 'partially_received' | 'received';
  platformSyncPending?: boolean;
  error?: string;
}

export interface VendorReturnResult {
  success: boolean;
  platformSyncPending?: boolean;
  error?: string;
}

export interface QuickPurchaseInput extends CreatePOInput {
  platform: ECommercePlatform;
  immediatePayment?: {
    amount: number;
    method: string;
    reference?: string | null;
    notes?: string | null;
  };
}

export interface QuickPurchaseResult {
  success: boolean;
  poId?: string;
  platformSyncPending?: boolean;
  error?: string;
}

export interface VendorReturnSummary {
  count: number;
  confirmedCount: number;
  pendingCount: number;
  totalCredit: number;
}

function validatePOItems(items: ReadonlyArray<POItemInput>): void {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Purchase order must contain at least one line item');
  }
  for (const item of items) {
    if (!item.productId || !item.productName.trim()) {
      throw new Error('Each line item requires a product');
    }
    if (!Number.isFinite(item.orderedQty) || item.orderedQty <= 0) {
      throw new Error(`Invalid quantity for '${item.productName}'`);
    }
    if (!Number.isFinite(item.unitCost) || item.unitCost < 0) {
      throw new Error(`Invalid unit cost for '${item.productName}'`);
    }
  }
}

function buildPricedPOInput(input: CreatePOInput | UpdateDraftPOInput) {
  const pricing = calculatePOTotals({
    items: input.items.map(i => ({
      orderedQty: i.orderedQty,
      unitCost: i.unitCost,
      discountAmount: i.discountAmount,
      taxRate: i.taxRate,
    })),
    orderDiscountAmount: input.discountAmount,
    orderTaxRate: input.taxRate,
    shippingCost: input.shippingCost,
  });

  const pricedItems: POItemInput[] = input.items.map((item, idx) => ({
    ...item,
    orderedQty: Math.floor(item.orderedQty),
    unitCost: roundMoney(item.unitCost),
    discountAmount: pricing.lines[idx].discountAmount,
    lineTotal: pricing.lines[idx].lineTotal,
    landedUnitCost: pricing.landedUnitCosts[idx],
  }));

  return {
    items: pricedItems,
    subtotal: pricing.subtotal,
    discountAmount: pricing.discountAmount,
    taxAmount: pricing.taxAmount,
    shippingCost: pricing.shippingCost,
    totalAmount: pricing.totalAmount,
  };
}

export class ProcurementService {
  private static instance: ProcurementService;
  private logger = LoggerFactory.getInstance().createLogger('ProcurementService');

  private constructor() {}

  static getInstance(): ProcurementService {
    if (!ProcurementService.instance) {
      ProcurementService.instance = new ProcurementService();
    }
    return ProcurementService.instance;
  }

  // ── Purchase Orders ───────────────────────────────────────────────────

  async createPO(input: CreatePOInput): Promise<string> {
    if (!input.createdBy || !(await permissionService.can(input.createdBy, 'purchase_order:create'))) {
      throw new Error('Permission denied: purchase_order:create');
    }
    validatePOItems(input.items);
    const priced = buildPricedPOInput(input);
    const paidAmount = roundMoney(Math.max(0, input.paidAmount ?? 0));
    const paymentStatus = derivePaymentStatus(priced.totalAmount, paidAmount);

    const id = await procurementRepository.createPO({
      ...input,
      ...priced,
      paidAmount,
      paymentStatus,
    });
    await auditLogService.log('purchase_order:created', {
      userId: input.createdBy,
      details: `Purchase order ${id} created (${priced.items.length} line(s), total ${priced.totalAmount})`,
      metadata: { poId: id, vendorId: input.vendorId, itemCount: priced.items.length, totalAmount: priced.totalAmount },
    });
    return id;
  }

  async updateDraftPO(poId: string, input: UpdateDraftPOInput, updatedBy?: string): Promise<void> {
    if (!updatedBy || !(await permissionService.can(updatedBy, 'purchase_order:create'))) {
      throw new Error('Permission denied: purchase_order:create');
    }
    validatePOItems(input.items);
    await withKeyedLock(`po:${poId}`, async () => {
      const existing = await procurementRepository.findPOById(poId);
      if (!existing) {
        throw new Error(`Purchase order ${poId} not found`);
      }
      if (existing.status !== 'draft') {
        throw new Error(`Only draft purchase orders can be edited (current status: ${existing.status})`);
      }
      const priced = buildPricedPOInput(input);
      await procurementRepository.updateDraftPO(poId, { ...input, ...priced });
      await auditLogService.log('purchase_order:updated', {
        userId: updatedBy,
        details: `Purchase order ${poId} updated (${priced.items.length} line(s), total ${priced.totalAmount})`,
        metadata: { poId, itemCount: priced.items.length, totalAmount: priced.totalAmount },
      });
    });
  }

  async submitPO(poId: string, submittedBy?: string): Promise<void> {
    if (!submittedBy || !(await permissionService.can(submittedBy, 'purchase_order:create'))) {
      throw new Error('Permission denied: purchase_order:create');
    }
    await withKeyedLock(`po:${poId}`, async () => {
      const po = await procurementRepository.findPOById(poId);
      if (!po) {
        throw new Error(`Purchase order ${poId} not found`);
      }
      if (po.status !== 'draft') {
        throw new Error(`Only draft purchase orders can be submitted (current status: ${po.status})`);
      }
      const items = await procurementRepository.findPOItems(poId);
      if (items.length === 0) {
        throw new Error('Cannot submit a purchase order with no line items');
      }
      await procurementRepository.updatePOStatus(poId, 'ordered', Date.now());
      await auditLogService.log('purchase_order:submitted', {
        userId: submittedBy,
        details: `Purchase order ${poId} submitted`,
        metadata: { poId },
      });
    });
  }

  async cancelPO(poId: string, cancelledBy?: string): Promise<void> {
    if (!cancelledBy || !(await permissionService.can(cancelledBy, 'purchase_order:create'))) {
      throw new Error('Permission denied: purchase_order:create');
    }
    await withKeyedLock(`po:${poId}`, async () => {
      const po = await procurementRepository.findPOById(poId);
      if (!po || (po.status !== 'draft' && po.status !== 'ordered')) {
        throw new Error('Only draft or ordered purchase orders can be cancelled');
      }
      await procurementRepository.updatePOStatus(poId, 'cancelled');
      await auditLogService.log('purchase_order:cancelled', {
        userId: cancelledBy,
        details: `Purchase order ${poId} cancelled`,
        metadata: { poId },
      });
    });
  }

  /**
   * Direct Quick Purchase / Stock-In: creates a PO marked `quick_purchase`,
   * submits it, receives 100% of all lines, updates WAC cost, pushes inventory,
   * and optionally records an immediate supplier payment.
   */
  async quickPurchase(input: QuickPurchaseInput): Promise<QuickPurchaseResult> {
    if (!input.createdBy || !(await permissionService.can(input.createdBy, 'purchase_order:create'))) {
      return { success: false, error: 'Permission denied: purchase_order:create' };
    }
    if (!(await permissionService.can(input.createdBy, 'purchase_order:receive'))) {
      return { success: false, error: 'Permission denied: purchase_order:receive' };
    }
    if (input.immediatePayment && input.immediatePayment.amount > 0) {
      if (!(await permissionService.can(input.createdBy, 'purchase_payment:record'))) {
        return { success: false, error: 'Permission denied: purchase_payment:record' };
      }
    }

    try {
      const poId = await this.createPO({
        ...input,
        orderType: 'quick_purchase',
        paidAmount: 0,
      });
      await this.submitPO(poId, input.createdBy);
      const items = await procurementRepository.findPOItems(poId);
      const receiveResult = await this.receivePO(
        poId,
        items.map(i => ({ itemId: i.id, receiveNow: i.ordered_qty })),
        input.platform,
        input.createdBy
      );
      if (!receiveResult.success) {
        return { success: false, poId, error: receiveResult.error };
      }

      if (input.immediatePayment && input.immediatePayment.amount > 0) {
        await this.recordPayment({
          purchaseOrderId: poId,
          amount: input.immediatePayment.amount,
          method: input.immediatePayment.method,
          reference: input.immediatePayment.reference,
          notes: input.immediatePayment.notes,
          recordedBy: input.createdBy,
        });
      }

      return { success: true, poId, platformSyncPending: receiveResult.platformSyncPending };
    } catch (err) {
      this.logger.error({ message: 'Quick purchase failed' }, err instanceof Error ? err : new Error(String(err)));
      return { success: false, error: err instanceof Error ? err.message : 'Quick purchase failed' };
    }
  }

  async findAllPOs(status?: POStatus): Promise<PurchaseOrderRow[]> {
    return procurementRepository.findAllPOs(status);
  }

  async findPOsByVendor(vendorId: string): Promise<PurchaseOrderRow[]> {
    return procurementRepository.findPOsByVendor(vendorId);
  }

  async findPOById(id: string): Promise<PurchaseOrderRow | null> {
    return procurementRepository.findPOById(id);
  }

  async findPOItems(poId: string): Promise<PurchaseOrderItemRow[]> {
    return procurementRepository.findPOItems(poId);
  }

  async findPaymentsByPO(poId: string): Promise<PurchasePaymentRow[]> {
    return procurementRepository.findPaymentsByPO(poId);
  }

  async recordPayment(input: {
    purchaseOrderId: string;
    amount: number;
    method: string;
    reference?: string | null;
    notes?: string | null;
    paidAt?: number;
    recordedBy?: string;
  }): Promise<PurchasePaymentRow> {
    if (!input.recordedBy || !(await permissionService.can(input.recordedBy, 'purchase_payment:record'))) {
      throw new Error('Permission denied: purchase_payment:record');
    }
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new Error('Payment amount must be greater than zero');
    }
    if (!input.method.trim()) {
      throw new Error('Payment method is required');
    }

    return withKeyedLock(`po:${input.purchaseOrderId}`, async () => {
      const po = await procurementRepository.findPOById(input.purchaseOrderId);
      if (!po) {
        throw new Error(`Purchase order ${input.purchaseOrderId} not found`);
      }
      if (po.status === 'cancelled') {
        throw new Error('Cannot record payment against a cancelled purchase order');
      }

      const amount = roundMoney(input.amount);
      const nextPaid = addMoney(po.paid_amount ?? 0, amount);
      const nextStatus = derivePaymentStatus(po.total_amount ?? 0, nextPaid);
      let paymentId = '';

      await db.withTransactionAsync(async () => {
        paymentId = await procurementRepository.recordPayment({
          purchaseOrderId: input.purchaseOrderId,
          vendorId: po.vendor_id,
          amount,
          method: input.method.trim(),
          reference: input.reference ?? null,
          notes: input.notes ?? null,
          paidAt: input.paidAt ?? Date.now(),
          createdBy: input.recordedBy,
        });
        await procurementRepository.updatePOPaymentSummary(input.purchaseOrderId, nextPaid, nextStatus, input.method.trim());
      });

      await auditLogService.log('purchase_order:payment_recorded', {
        userId: input.recordedBy,
        details: `Payment of ${amount} recorded on PO ${input.purchaseOrderId} (${nextStatus})`,
        metadata: { poId: input.purchaseOrderId, paymentId, amount, method: input.method, paymentStatus: nextStatus },
      });

      return {
        id: paymentId,
        purchase_order_id: input.purchaseOrderId,
        vendor_id: po.vendor_id,
        amount,
        method: input.method.trim(),
        reference: input.reference ?? null,
        notes: input.notes ?? null,
        paid_at: input.paidAt ?? Date.now(),
        created_by: input.recordedBy ?? null,
        created_at: Date.now(),
      };
    });
  }

  /**
   * Receive goods against a purchase order.
   * Validates PO state, line membership and quantities BEFORE writing, commits
   * atomically (PRO-01), pushes inventory adjustments with movement metadata,
   * and updates weighted-average cost prices.
   */
  async receivePO(poId: string, lines: ReceiveLineInput[], platform: ECommercePlatform, receivedBy?: string): Promise<ReceiveResult> {
    try {
      if (!receivedBy || !(await permissionService.can(receivedBy, 'purchase_order:receive'))) {
        return { success: false, newStatus: 'partially_received', error: 'Permission denied: purchase_order:receive' };
      }
      return await withKeyedLock(`po:${poId}`, async () => {
        const po = await procurementRepository.findPOById(poId);
        if (!po) throw new Error(`Purchase order ${poId} not found`);
        if (po.status !== 'ordered' && po.status !== 'partially_received') {
          throw new Error(`Purchase order ${poId} is '${po.status}' — it cannot receive goods`);
        }

        const items = await procurementRepository.findPOItems(poId);
        const itemsById = new Map(items.map(i => [i.id, i]));

        const validated: { item: PurchaseOrderItemRow; qty: number; rejectedQty: number; actualUnitCost?: number }[] = [];
        for (const line of lines) {
          const rejectedQty = line.rejectedQty ?? 0;
          if (line.receiveNow <= 0 && rejectedQty <= 0) continue;
          if (!Number.isFinite(line.receiveNow) || line.receiveNow < 0) {
            throw new Error(`Invalid receive quantity ${line.receiveNow} for line ${line.itemId}`);
          }
          if (!Number.isFinite(rejectedQty) || rejectedQty < 0) {
            throw new Error(`Invalid rejected quantity ${rejectedQty} for line ${line.itemId}`);
          }
          if (line.actualUnitCost !== undefined && (!Number.isFinite(line.actualUnitCost) || line.actualUnitCost < 0)) {
            throw new Error(`Invalid unit cost ${line.actualUnitCost} for line ${line.itemId}`);
          }
          const item = itemsById.get(line.itemId);
          if (!item) {
            throw new Error(`Line ${line.itemId} does not belong to purchase order ${poId}`);
          }
          const remaining = item.ordered_qty - item.received_qty;
          if (line.receiveNow > remaining) {
            throw new Error(`Receiving ${line.receiveNow} of '${item.product_name}' exceeds the ${remaining} remaining on PO ${poId}`);
          }
          validated.push({ item, qty: line.receiveNow, rejectedQty, actualUnitCost: line.actualUnitCost });
        }
        if (validated.length === 0) {
          throw new Error('Nothing to receive — no valid lines supplied');
        }

        const outcome: { newStatus: 'partially_received' | 'received' } = { newStatus: 'partially_received' };
        await db.withTransactionAsync(async () => {
          for (const { item, qty, rejectedQty, actualUnitCost } of validated) {
            await procurementRepository.incrementReceivedQty(item.id, qty, rejectedQty, actualUnitCost);
          }
          const updatedItems = await procurementRepository.findPOItems(poId);
          outcome.newStatus = updatedItems.every(i => i.received_qty >= i.ordered_qty) ? 'received' : 'partially_received';
          await procurementRepository.updatePOStatus(
            poId,
            outcome.newStatus,
            undefined,
            outcome.newStatus === 'received' ? Date.now() : undefined
          );
        });
        const newStatus = outcome.newStatus;

        const acceptedLines = validated.filter(v => v.qty > 0);
        let platformSyncPending = false;
        const capabilities = getPlatformCapabilities(platform);
        if (acceptedLines.length > 0 && capabilities.inventory !== 'not_recommended') {
          const inventoryService = InventoryServiceFactory.getInstance().getService(platform);
          const updates: MovementAwareInventoryUpdate[] = acceptedLines.map(({ item, qty, actualUnitCost }) => ({
            productId: item.product_id,
            variantId: item.variant_id ?? undefined,
            quantity: qty,
            adjustment: true,
            reason: 'purchase_receive',
            referenceType: 'purchase_order',
            referenceId: poId,
            unitCost: actualUnitCost ?? item.landed_unit_cost ?? item.unit_cost,
            actorId: receivedBy,
          }));

          try {
            const result = await inventoryService.updateInventory(updates);
            platformSyncPending = result.failed > 0;
          } catch (err) {
            platformSyncPending = true;
            this.logger.warn({ message: `Inventory push failed for PO ${poId}: ${err instanceof Error ? err.message : String(err)}` });
          }
        }

        if (acceptedLines.length > 0) {
          const stockIncremented = capabilities.inventory !== 'not_recommended' && !platformSyncPending;
          await applyWeightedAverageCostUpdates(
            platform,
            acceptedLines.map(({ item, qty, actualUnitCost }) => ({
              productId: item.product_id,
              variantId: item.variant_id,
              receivedQty: qty,
              landedUnitCost: actualUnitCost ?? item.landed_unit_cost ?? item.unit_cost,
              stockIncremented,
            }))
          );
        }

        await auditLogService.log('purchase_order:received', {
          userId: receivedBy,
          details: `Purchase order ${poId} receiving: ${validated.length} line(s) — status: ${newStatus}`,
          metadata: { poId, newStatus, lines, platformSyncPending },
        });

        if (newStatus === 'received') {
          notificationService.notify('Purchase Order Received', `PO ${poId.slice(-8)} fully received`, 'info');
        }

        return { success: true, newStatus, platformSyncPending };
      });
    } catch (err) {
      this.logger.error({ message: `Failed to receive PO ${poId}` }, err instanceof Error ? err : new Error(String(err)));
      return { success: false, newStatus: 'partially_received', error: err instanceof Error ? err.message : 'Receiving failed' };
    }
  }

  // ── Reorder Points ────────────────────────────────────────────────────

  async setReorderPoint(
    productId: string,
    variantId: string | null,
    reorderPoint: number,
    reorderQty: number,
    defaultVendorId?: string | null
  ): Promise<void> {
    await procurementRepository.upsertInventoryConfig(productId, variantId, reorderPoint, reorderQty, defaultVendorId);
  }

  async getReorderConfig(productId: string, variantId?: string | null): Promise<ProductInventoryConfigRow | null> {
    return procurementRepository.findInventoryConfig(productId, variantId);
  }

  async getAllReorderConfigs(): Promise<ProductInventoryConfigRow[]> {
    return procurementRepository.findAllInventoryConfigs();
  }

  async checkReorderPoint(productId: string, variantId: string | null, currentQty: number, productName: string): Promise<void> {
    const config = await procurementRepository.findInventoryConfig(productId, variantId);
    if (!config || config.reorder_point <= 0) return;
    if (currentQty <= config.reorder_point) {
      notificationService.notify('Reorder Required', `${productName} is at or below reorder point (${currentQty} remaining)`, 'warning');
    }
  }

  // ── Vendor Returns (Debit Notes) ──────────────────────────────────────

  async createVendorReturn(input: {
    purchaseOrderId: string;
    vendorId: string;
    notes: string | null;
    createdBy: string | null;
    items: Array<{
      productId: string;
      variantId?: string | null;
      productName: string;
      returnQty: number;
      unitCost?: number;
      reason?: string | null;
    }>;
  }): Promise<string> {
    if (!input.createdBy || !(await permissionService.can(input.createdBy, 'vendor_return:manage'))) {
      throw new Error('Permission denied: vendor_return:manage');
    }
    if (!input.items || input.items.length === 0) {
      throw new Error('Vendor return must contain at least one item');
    }

    return withKeyedLock(`po:${input.purchaseOrderId}`, async () => {
      const po = await procurementRepository.findPOById(input.purchaseOrderId);
      if (!po) {
        throw new Error(`Purchase order ${input.purchaseOrderId} not found`);
      }
      if (po.status !== 'partially_received' && po.status !== 'received') {
        throw new Error(`Cannot return items from a '${po.status}' purchase order`);
      }

      const [poItems, alreadyReturned] = await Promise.all([
        procurementRepository.findPOItems(input.purchaseOrderId),
        procurementRepository.getAlreadyReturnedQtyByPO(input.purchaseOrderId),
      ]);
      const poItemMap = new Map(poItems.map(i => [`${i.product_id}::${i.variant_id ?? ''}`, i]));

      const normalizedItems = input.items.map(item => {
        if (!Number.isFinite(item.returnQty) || item.returnQty <= 0) {
          throw new Error(`Invalid return quantity for '${item.productName}'`);
        }
        const key = `${item.productId}::${item.variantId ?? ''}`;
        const poItem = poItemMap.get(key);
        if (!poItem) {
          throw new Error(`Item '${item.productName}' does not belong to PO ${input.purchaseOrderId}`);
        }
        const prevReturned = alreadyReturned.get(key) ?? 0;
        const maxReturnable = Math.max(0, poItem.received_qty - prevReturned);
        if (item.returnQty > maxReturnable) {
          throw new Error(`Returning ${item.returnQty} of '${item.productName}' exceeds returnable quantity (${maxReturnable})`);
        }
        const unitCost = roundMoney(item.unitCost ?? poItem.landed_unit_cost ?? poItem.unit_cost);
        return {
          productId: item.productId,
          variantId: item.variantId ?? null,
          productName: item.productName,
          returnQty: Math.floor(item.returnQty),
          unitCost,
          lineCredit: multiplyMoney(unitCost, Math.floor(item.returnQty)),
          reason: item.reason ?? null,
        };
      });

      const id = await procurementRepository.createVendorReturn(
        input.purchaseOrderId,
        input.vendorId,
        input.notes,
        input.createdBy,
        normalizedItems
      );
      await auditLogService.log('vendor_return:created', {
        userId: input.createdBy ?? undefined,
        details: `Vendor return ${id} created against PO ${input.purchaseOrderId}`,
        metadata: {
          returnId: id,
          purchaseOrderId: input.purchaseOrderId,
          vendorId: input.vendorId,
          totalCredit: sumMoney(normalizedItems.map(i => i.lineCredit)),
        },
      });
      return id;
    });
  }

  async confirmVendorReturn(returnId: string, platform: ECommercePlatform, confirmedBy?: string): Promise<VendorReturnResult> {
    if (!confirmedBy || !(await permissionService.can(confirmedBy, 'vendor_return:manage'))) {
      return { success: false, error: 'Permission denied: vendor_return:manage' };
    }
    try {
      return await withKeyedLock(`vr:${returnId}`, async () => {
        const vr = await procurementRepository.findVendorReturnById(returnId);
        if (!vr) throw new Error(`Vendor return ${returnId} not found`);
        if (vr.status !== 'pending') {
          throw new Error(`Vendor return ${returnId} is '${vr.status}' and cannot be confirmed`);
        }

        const items = await procurementRepository.findVendorReturnItems(returnId);
        await procurementRepository.updateVendorReturnStatus(returnId, 'confirmed', 'credited', Date.now());

        let platformSyncPending = false;
        const capabilities = getPlatformCapabilities(platform);
        if (items.length > 0 && capabilities.inventory !== 'not_recommended') {
          const inventoryService = InventoryServiceFactory.getInstance().getService(platform);
          const updates: MovementAwareInventoryUpdate[] = items.map(item => ({
            productId: item.product_id,
            variantId: item.variant_id ?? undefined,
            quantity: -item.return_qty,
            adjustment: true,
            reason: 'vendor_return',
            referenceType: 'vendor_return',
            referenceId: returnId,
            unitCost: item.unit_cost,
            notes: item.reason ?? undefined,
            actorId: confirmedBy,
          }));
          try {
            const result = await inventoryService.updateInventory(updates);
            platformSyncPending = result.failed > 0;
          } catch (err) {
            platformSyncPending = true;
            this.logger.warn({
              message: `Inventory decrement failed for vendor return ${returnId}: ${err instanceof Error ? err.message : String(err)}`,
            });
          }
        }

        await auditLogService.log('vendor_return:confirmed', {
          userId: confirmedBy,
          details: `Vendor return ${returnId} confirmed — ${items.length} line(s)`,
          metadata: { returnId, platformSyncPending },
        });
        return { success: true, platformSyncPending };
      });
    } catch (err) {
      this.logger.error({ message: `Failed to confirm vendor return ${returnId}` }, err instanceof Error ? err : new Error(String(err)));
      return { success: false, error: err instanceof Error ? err.message : 'Confirm return failed' };
    }
  }

  async findAllVendorReturns(status?: VendorReturnStatus): Promise<VendorReturnRow[]> {
    return procurementRepository.findAllVendorReturns(status);
  }

  async findVendorReturnsByPO(purchaseOrderId: string): Promise<VendorReturnRow[]> {
    return procurementRepository.findVendorReturnsByPO(purchaseOrderId);
  }

  async findVendorReturnItems(returnId: string): Promise<VendorReturnItemRow[]> {
    return procurementRepository.findVendorReturnItems(returnId);
  }

  async getAlreadyReturnedQtyByPO(purchaseOrderId: string): Promise<Map<string, number>> {
    return procurementRepository.getAlreadyReturnedQtyByPO(purchaseOrderId);
  }

  async cancelVendorReturn(returnId: string, cancelledBy?: string): Promise<void> {
    if (!cancelledBy || !(await permissionService.can(cancelledBy, 'vendor_return:manage'))) {
      throw new Error('Permission denied: vendor_return:manage');
    }
    await withKeyedLock(`vr:${returnId}`, async () => {
      const vr = await procurementRepository.findVendorReturnById(returnId);
      if (!vr) throw new Error(`Vendor return ${returnId} not found`);
      if (vr.status !== 'pending') {
        throw new Error(`Only pending vendor returns can be cancelled (current status: ${vr.status})`);
      }
      await procurementRepository.updateVendorReturnStatus(returnId, 'cancelled');
      await auditLogService.log('vendor_return:cancelled', {
        userId: cancelledBy,
        details: `Vendor return ${returnId} cancelled`,
        metadata: { returnId },
      });
    });
  }

  // ── Transfer Orders ───────────────────────────────────────────────────

  async createTransferOrder(input: {
    fromLocation: string;
    toLocation: string;
    notes: string | null;
    createdBy: string | null;
    items: Array<{ productId: string; variantId?: string | null; productName: string; transferQty: number }>;
  }): Promise<string> {
    if (!input.createdBy || !(await permissionService.can(input.createdBy, 'inventory:adjust'))) {
      throw new Error('Permission denied: inventory:adjust');
    }
    if (!input.fromLocation.trim() || !input.toLocation.trim()) {
      throw new Error('From and to locations are required');
    }
    if (input.items.length === 0) {
      throw new Error('Transfer order must include at least one item');
    }
    const id = await procurementRepository.createTransferOrder(
      input.fromLocation,
      input.toLocation,
      input.notes,
      input.createdBy,
      input.items
    );
    await auditLogService.log('transfer_order:created', {
      userId: input.createdBy ?? undefined,
      details: `Transfer order ${id} created`,
      metadata: { transferOrderId: id, fromLocation: input.fromLocation, toLocation: input.toLocation },
    });
    return id;
  }

  async dispatchTransferOrder(transferOrderId: string, platform: ECommercePlatform, dispatchedBy?: string): Promise<VendorReturnResult> {
    if (!dispatchedBy || !(await permissionService.can(dispatchedBy, 'inventory:adjust'))) {
      return { success: false, error: 'Permission denied: inventory:adjust' };
    }
    try {
      return await withKeyedLock(`to:${transferOrderId}`, async () => {
        const transfer = await procurementRepository.findTransferOrderById(transferOrderId);
        if (!transfer) throw new Error(`Transfer order ${transferOrderId} not found`);
        if (transfer.status !== 'draft') {
          throw new Error(`Only draft transfer orders can be dispatched (current status: ${transfer.status})`);
        }
        const items = await procurementRepository.findTransferOrderItems(transferOrderId);
        await procurementRepository.updateTransferOrderStatus(transferOrderId, 'in_transit');

        let platformSyncPending = false;
        const capabilities = getPlatformCapabilities(platform);
        if (items.length > 0 && capabilities.inventory !== 'not_recommended') {
          const inventoryService = InventoryServiceFactory.getInstance().getService(platform);
          const updates: MovementAwareInventoryUpdate[] = items.map(item => ({
            productId: item.product_id,
            variantId: item.variant_id ?? undefined,
            quantity: -item.transfer_qty,
            adjustment: true,
            reason: 'transfer_out',
            referenceType: 'transfer_order',
            referenceId: transferOrderId,
            actorId: dispatchedBy,
          }));
          try {
            const result = await inventoryService.updateInventory(updates);
            platformSyncPending = result.failed > 0;
          } catch (err) {
            platformSyncPending = true;
            this.logger.warn({
              message: `Inventory decrement failed for transfer ${transferOrderId}: ${err instanceof Error ? err.message : String(err)}`,
            });
          }
        }

        await auditLogService.log('transfer_order:dispatched', {
          userId: dispatchedBy,
          details: `Transfer order ${transferOrderId} dispatched`,
          metadata: { transferOrderId, platformSyncPending },
        });
        return { success: true, platformSyncPending };
      });
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Dispatch failed' };
    }
  }

  async receiveTransferOrder(transferOrderId: string, platform: ECommercePlatform, receivedBy?: string): Promise<VendorReturnResult> {
    if (!receivedBy || !(await permissionService.can(receivedBy, 'inventory:adjust'))) {
      return { success: false, error: 'Permission denied: inventory:adjust' };
    }
    try {
      return await withKeyedLock(`to:${transferOrderId}`, async () => {
        const transfer = await procurementRepository.findTransferOrderById(transferOrderId);
        if (!transfer) throw new Error(`Transfer order ${transferOrderId} not found`);
        if (transfer.status !== 'in_transit') {
          throw new Error(`Only in-transit transfer orders can be received (current status: ${transfer.status})`);
        }
        const items = await procurementRepository.findTransferOrderItems(transferOrderId);
        await procurementRepository.updateTransferOrderStatus(transferOrderId, 'received');

        let platformSyncPending = false;
        const capabilities = getPlatformCapabilities(platform);
        if (items.length > 0 && capabilities.inventory !== 'not_recommended') {
          const inventoryService = InventoryServiceFactory.getInstance().getService(platform);
          const updates: MovementAwareInventoryUpdate[] = items.map(item => ({
            productId: item.product_id,
            variantId: item.variant_id ?? undefined,
            quantity: item.transfer_qty,
            adjustment: true,
            reason: 'transfer_in',
            referenceType: 'transfer_order',
            referenceId: transferOrderId,
            actorId: receivedBy,
          }));
          try {
            const result = await inventoryService.updateInventory(updates);
            platformSyncPending = result.failed > 0;
          } catch (err) {
            platformSyncPending = true;
            this.logger.warn({
              message: `Inventory increment failed for transfer ${transferOrderId}: ${err instanceof Error ? err.message : String(err)}`,
            });
          }
        }

        await auditLogService.log('transfer_order:received', {
          userId: receivedBy,
          details: `Transfer order ${transferOrderId} received`,
          metadata: { transferOrderId, platformSyncPending },
        });
        return { success: true, platformSyncPending };
      });
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Receive failed' };
    }
  }

  async findAllTransferOrders(status?: TransferStatus): Promise<TransferOrderRow[]> {
    return procurementRepository.findAllTransferOrders(status);
  }

  async findTransferOrderById(id: string): Promise<TransferOrderRow | null> {
    return procurementRepository.findTransferOrderById(id);
  }

  async findTransferOrderItems(transferOrderId: string): Promise<TransferOrderItemRow[]> {
    return procurementRepository.findTransferOrderItems(transferOrderId);
  }

  async cancelTransferOrder(transferOrderId: string, cancelledBy?: string): Promise<void> {
    if (!cancelledBy || !(await permissionService.can(cancelledBy, 'inventory:adjust'))) {
      throw new Error('Permission denied: inventory:adjust');
    }
    await withKeyedLock(`to:${transferOrderId}`, async () => {
      const transfer = await procurementRepository.findTransferOrderById(transferOrderId);
      if (!transfer) throw new Error(`Transfer order ${transferOrderId} not found`);
      if (transfer.status !== 'draft') {
        throw new Error(`Only draft transfer orders can be cancelled (current status: ${transfer.status})`);
      }
      await procurementRepository.updateTransferOrderStatus(transferOrderId, 'cancelled');
      await auditLogService.log('transfer_order:cancelled', {
        userId: cancelledBy,
        details: `Transfer order ${transferOrderId} cancelled`,
        metadata: { transferOrderId },
      });
    });
  }

  // ── Reporting Queries (consumed by features/reporting/) ───────────────

  async getPurchaseSummary(from: number, to: number, now?: number): Promise<PurchaseSummary> {
    return procurementRepository.getPurchaseSummary(from, to, now);
  }

  async getSpendByVendor(from: number, to: number): Promise<VendorSpendRow[]> {
    return procurementRepository.getSpendByVendor(from, to);
  }

  async getSpendByProduct(from: number, to: number): Promise<ProductSpendRow[]> {
    return procurementRepository.getSpendByProduct(from, to);
  }

  async getTopPurchasedItems(from: number, to: number, limit: number = 20): Promise<ProductSpendRow[]> {
    const all = await procurementRepository.getSpendByProduct(from, to);
    return all.slice(0, Math.max(0, limit));
  }

  async getOpenAndOverduePOs(now?: number): Promise<OpenPORow[]> {
    return procurementRepository.getOpenAndOverduePOs(now);
  }

  async getGoodsReceivedVsOrdered(from: number, to: number): Promise<ReceivedVsOrderedRow[]> {
    return procurementRepository.getGoodsReceivedVsOrdered(from, to);
  }

  async getVendorReturnSummary(from: number, to: number): Promise<VendorReturnSummary> {
    const all = await procurementRepository.findAllVendorReturns();
    const inRange = all.filter(r => r.created_at >= from && r.created_at <= to);
    const confirmed = inRange.filter(r => r.status === 'confirmed');
    const pending = inRange.filter(r => r.status === 'pending');
    return {
      count: inRange.length,
      confirmedCount: confirmed.length,
      pendingCount: pending.length,
      totalCredit: sumMoney(confirmed.map(r => r.total_credit ?? 0)),
    };
  }

  async getUnitCostMap(): Promise<Map<string, number>> {
    return procurementRepository.getLatestUnitCostMap();
  }

  async exportPurchaseOrdersCsv(from?: number, to?: number, status?: POStatus, decimals: number = 2): Promise<string> {
    const [pos, vendors] = await Promise.all([
      procurementRepository.findPOsInRange(from, to, status),
      procurementRepository.findAllVendors({ includeInactive: true }),
    ]);
    const vendorNameById = new Map(vendors.map(v => [v.id, v.name]));
    return exportPurchaseOrdersCsvString(pos, vendorNameById, decimals);
  }

  async exportPurchaseOrderDetailCsv(poId: string, decimals: number = 2): Promise<string> {
    const po = await procurementRepository.findPOById(poId);
    if (!po) throw new Error(`Purchase order ${poId} not found`);
    const [items, vendor] = await Promise.all([
      procurementRepository.findPOItems(poId),
      po.vendor_id ? procurementRepository.findVendorById(po.vendor_id) : Promise.resolve(null),
    ]);
    return exportPurchaseOrderDetailCsvString(po, items, vendor?.name ?? '', decimals);
  }
}

export const procurementService = ProcurementService.getInstance();
