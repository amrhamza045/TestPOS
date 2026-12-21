/**
 * Pure monetary & costing helpers for the Purchases module.
 * All arithmetic routes through shared/utils/money.ts (integer cents, ADR-006).
 */

import {
  addMoney,
  calculateTax,
  multiplyMoney,
  roundMoney,
  subtractMoney,
  sumMoney,
  toCents,
  toDollars,
} from '../../../shared/utils/money';
import { toCsv } from '../../../shared/utils/csv';
import type { PaymentStatus, POStatus, PurchaseOrderItemRow, PurchaseOrderRow } from '../repositories/ProcurementRepository';

export interface POLinePricingInput {
  orderedQty: number;
  unitCost: number;
  discountAmount?: number;
  taxRate?: number | null;
}

export interface POLinePricingResult {
  grossAmount: number;
  discountAmount: number;
  netBeforeTax: number;
  taxAmount: number;
  lineTotal: number;
}

export interface POHeaderPricingInput {
  items: POLinePricingInput[];
  orderDiscountAmount?: number;
  orderTaxRate?: number | null;
  shippingCost?: number;
}

export interface POHeaderPricingResult {
  lines: POLinePricingResult[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  shippingCost: number;
  totalAmount: number;
  landedUnitCosts: number[];
}

export function calculateLineTotals(line: POLinePricingInput): POLinePricingResult {
  const qty = Math.max(0, Number.isFinite(line.orderedQty) ? Math.floor(line.orderedQty) : 0);
  const unitCost = Math.max(0, Number.isFinite(line.unitCost) ? line.unitCost : 0);
  const grossAmount = multiplyMoney(unitCost, qty);
  const rawDiscount = Math.max(0, Number.isFinite(line.discountAmount ?? 0) ? (line.discountAmount ?? 0) : 0);
  const discountAmount = Math.min(grossAmount, roundMoney(rawDiscount));
  const netBeforeTax = subtractMoney(grossAmount, discountAmount);
  const taxRate = line.taxRate && Number.isFinite(line.taxRate) && line.taxRate > 0 ? line.taxRate : 0;
  const taxAmount = taxRate > 0 ? calculateTax(netBeforeTax, taxRate) : 0;
  const lineTotal = addMoney(netBeforeTax, taxAmount);
  return { grossAmount, discountAmount, netBeforeTax, taxAmount, lineTotal };
}

/**
 * Allocate order-level shipping minus order-level discount pro-rata across lines
 * by net line value (or evenly by quantity when all unit costs are 0), returning
 * the landed unit cost per line in dollars (cents-rounded, never negative).
 */
export function allocateLandedUnitCosts(items: POLinePricingInput[], orderDiscountAmount: number = 0, shippingCost: number = 0): number[] {
  if (items.length === 0) return [];
  const lineNetCents = items.map(line => toCents(calculateLineTotals(line).netBeforeTax));
  const lineQtys = items.map(line => Math.max(0, Number.isFinite(line.orderedQty) ? Math.floor(line.orderedQty) : 0));
  const totalNetCents = lineNetCents.reduce((sum, c) => sum + c, 0);
  const totalQty = lineQtys.reduce((sum, q) => sum + q, 0);

  const netAdjustmentCents = toCents(Math.max(0, shippingCost)) - Math.min(totalNetCents, toCents(Math.max(0, orderDiscountAmount)));

  let remainingAdjustment = netAdjustmentCents;
  const lastEligibleIdx = items.reduce((last, _item, idx) => {
    const weight = totalNetCents > 0 ? lineNetCents[idx] : lineQtys[idx];
    return weight > 0 ? idx : last;
  }, -1);

  return items.map((line, idx) => {
    const qty = lineQtys[idx];
    if (qty <= 0) return 0;

    let allocatedAdjCents = 0;
    const weight = totalNetCents > 0 ? lineNetCents[idx] : qty;
    const totalWeight = totalNetCents > 0 ? totalNetCents : totalQty;

    if (totalWeight > 0 && weight > 0) {
      if (idx === lastEligibleIdx) {
        allocatedAdjCents = remainingAdjustment;
      } else {
        allocatedAdjCents = Math.round((netAdjustmentCents * weight) / totalWeight);
        remainingAdjustment -= allocatedAdjCents;
      }
    }

    const landedLineCents = Math.max(0, lineNetCents[idx] + allocatedAdjCents);
    return toDollars(Math.round(landedLineCents / qty));
  });
}

export function calculatePOTotals(input: POHeaderPricingInput): POHeaderPricingResult {
  const lines = input.items.map(calculateLineTotals);
  const subtotal = sumMoney(lines.map(l => l.netBeforeTax));
  const lineTaxSum = sumMoney(lines.map(l => l.taxAmount));
  const rawOrderDiscount = Math.max(0, Number.isFinite(input.orderDiscountAmount ?? 0) ? (input.orderDiscountAmount ?? 0) : 0);
  const discountAmount = Math.min(subtotal, roundMoney(rawOrderDiscount));
  const discountedSubtotal = subtractMoney(subtotal, discountAmount);

  let taxAmount = lineTaxSum;
  if (input.orderTaxRate && Number.isFinite(input.orderTaxRate) && input.orderTaxRate > 0) {
    taxAmount = addMoney(taxAmount, calculateTax(discountedSubtotal, input.orderTaxRate));
  }

  const shippingCost = Math.max(0, roundMoney(Number.isFinite(input.shippingCost ?? 0) ? (input.shippingCost ?? 0) : 0));
  const totalAmount = addMoney(addMoney(discountedSubtotal, taxAmount), shippingCost);
  const landedUnitCosts = allocateLandedUnitCosts(input.items, discountAmount, shippingCost);

  return {
    lines,
    subtotal,
    discountAmount,
    taxAmount,
    shippingCost,
    totalAmount,
    landedUnitCosts,
  };
}

/**
 * Moving Weighted Average Cost (WAC) in integer cents.
 * Never overwrites an existing positive cost with 0 on unpriced stock-ins.
 */
export function computeWeightedAverageCost(
  currentQty: number,
  currentCost: number | null | undefined,
  receivedQty: number,
  landedUnitCost: number
): number | null {
  const hasExistingPositive = typeof currentCost === 'number' && Number.isFinite(currentCost) && currentCost > 0;
  const incomingValid = Number.isFinite(landedUnitCost) && landedUnitCost > 0;

  if (!incomingValid) {
    return hasExistingPositive ? roundMoney(currentCost) : null;
  }
  if (!Number.isFinite(receivedQty) || receivedQty <= 0) {
    return hasExistingPositive ? roundMoney(currentCost) : roundMoney(landedUnitCost);
  }
  if (!hasExistingPositive || currentQty <= 0) {
    return roundMoney(landedUnitCost);
  }

  const oldValueCents = Math.round(currentQty) * toCents(currentCost);
  const newValueCents = Math.round(receivedQty) * toCents(landedUnitCost);
  const totalQty = Math.round(currentQty) + Math.round(receivedQty);
  return toDollars(Math.round((oldValueCents + newValueCents) / totalQty));
}

export function derivePaymentStatus(totalAmount: number, paidAmount: number): PaymentStatus {
  const totalCents = toCents(Math.max(0, totalAmount));
  const paidCents = toCents(Math.max(0, paidAmount));
  if (paidCents <= 0) return 'unpaid';
  if (totalCents > 0 && paidCents >= totalCents) return 'paid';
  if (totalCents === 0 && paidCents > 0) return 'paid';
  return 'partial';
}

export function isPOOverdue(po: Pick<PurchaseOrderRow, 'status' | 'expected_date' | 'due_date'>, now: number = Date.now()): boolean {
  if (po.status === 'cancelled') return false;
  if (po.status === 'ordered' || po.status === 'partially_received') {
    if (po.expected_date !== null && po.expected_date < now) return true;
  }
  return false;
}

export function isPaymentOverdue(po: Pick<PurchaseOrderRow, 'status' | 'payment_status' | 'due_date'>, now: number = Date.now()): boolean {
  if (po.status === 'cancelled' || po.payment_status === 'paid') return false;
  return po.due_date !== null && po.due_date < now;
}

export function formatPODisplayNumber(po: Pick<PurchaseOrderRow, 'id' | 'po_number'>): string {
  return po.po_number && po.po_number.trim().length > 0 ? po.po_number : `PO-${po.id.slice(-8).toUpperCase()}`;
}

export function formatPONumberSequence(year: number, seq: number): string {
  return `PO-${year}-${String(seq).padStart(4, '0')}`;
}

export function formatDebitNoteSequence(year: number, seq: number): string {
  return `DN-${year}-${String(seq).padStart(4, '0')}`;
}

export function computePOProgressPct(items: ReadonlyArray<Pick<PurchaseOrderItemRow, 'ordered_qty' | 'received_qty'>>): number {
  const ordered = items.reduce((s, i) => s + Math.max(0, i.ordered_qty), 0);
  if (ordered <= 0) return 0;
  const received = items.reduce((s, i) => s + Math.max(0, i.received_qty), 0);
  return Math.min(100, Math.round((received / ordered) * 1000) / 10);
}

export function exportPurchaseOrdersCsvString(
  pos: ReadonlyArray<PurchaseOrderRow>,
  vendorNameById: ReadonlyMap<string, string>,
  decimals: number = 2
): string {
  const header = [
    'PO Number',
    'Type',
    'Status',
    'Vendor',
    'Supplier Invoice',
    'Expected Date',
    'Due Date',
    'Currency',
    'Subtotal',
    'Discount',
    'Tax',
    'Shipping',
    'Total',
    'Paid',
    'Outstanding',
    'Payment Status',
    'Created At',
  ];
  const fmt = (n: number) => roundMoney(n).toFixed(decimals);
  const dateStr = (ms: number | null) => (ms ? new Date(ms).toISOString().slice(0, 10) : '');

  const rows = pos.map(po => {
    const outstanding = Math.max(0, subtractMoney(po.total_amount ?? 0, po.paid_amount ?? 0));
    return [
      formatPODisplayNumber(po),
      po.order_type ?? 'po',
      po.status,
      po.vendor_id ? (vendorNameById.get(po.vendor_id) ?? '') : '',
      po.supplier_invoice_no ?? '',
      dateStr(po.expected_date),
      dateStr(po.due_date),
      po.currency ?? '',
      fmt(po.subtotal ?? 0),
      fmt(po.discount_amount ?? 0),
      fmt(po.tax_amount ?? 0),
      fmt(po.shipping_cost ?? 0),
      fmt(po.total_amount ?? 0),
      fmt(po.paid_amount ?? 0),
      fmt(outstanding),
      po.payment_status ?? 'unpaid',
      new Date(po.created_at).toISOString(),
    ];
  });

  return toCsv(header, rows);
}

export function exportPurchaseOrderDetailCsvString(
  po: PurchaseOrderRow,
  items: ReadonlyArray<PurchaseOrderItemRow>,
  vendorName: string,
  decimals: number = 2
): string {
  const header = [
    'PO Number',
    'Vendor',
    'Status',
    'Product',
    'Variant',
    'SKU',
    'Ordered Qty',
    'Received Qty',
    'Rejected Qty',
    'Unit Cost',
    'Discount',
    'Tax Rate',
    'Landed Unit Cost',
    'Line Total',
  ];
  const fmt = (n: number) => roundMoney(n).toFixed(decimals);
  const poNum = formatPODisplayNumber(po);
  const rows = items.map(item => [
    poNum,
    vendorName,
    po.status,
    item.product_name,
    item.option_summary ?? '',
    item.sku ?? '',
    item.ordered_qty,
    item.received_qty,
    item.rejected_qty ?? 0,
    fmt(item.unit_cost),
    fmt(item.discount_amount ?? 0),
    item.tax_rate !== null ? item.tax_rate : '',
    item.landed_unit_cost !== null ? fmt(item.landed_unit_cost) : '',
    fmt(item.line_total ?? multiplyMoney(item.unit_cost, item.ordered_qty)),
  ]);
  return toCsv(header, rows);
}

export const PO_STATUS_ORDER: ReadonlyArray<POStatus> = ['draft', 'ordered', 'partially_received', 'received', 'cancelled'];
