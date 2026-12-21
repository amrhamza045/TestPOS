import {
  allocateLandedUnitCosts,
  calculateLineTotals,
  calculatePOTotals,
  computePOProgressPct,
  computeWeightedAverageCost,
  derivePaymentStatus,
  exportPurchaseOrderDetailCsvString,
  exportPurchaseOrdersCsvString,
  formatPODisplayNumber,
  isPOOverdue,
  isPaymentOverdue,
} from './purchasePricing';
import type { PurchaseOrderItemRow, PurchaseOrderRow } from '../repositories/ProcurementRepository';

describe('purchasePricing', () => {
  it('computes line totals with discount and tax using integer cents', () => {
    const res = calculateLineTotals({ orderedQty: 3, unitCost: 10.1, discountAmount: 0.3, taxRate: 0.2 });
    expect(res.grossAmount).toBe(30.3);
    expect(res.discountAmount).toBe(0.3);
    expect(res.netBeforeTax).toBe(30);
    expect(res.taxAmount).toBe(6);
    expect(res.lineTotal).toBe(36);
  });

  it('caps line discount at gross amount and rejects negative qty/cost', () => {
    const res = calculateLineTotals({ orderedQty: 2, unitCost: 5, discountAmount: 99 });
    expect(res.discountAmount).toBe(10);
    expect(res.netBeforeTax).toBe(0);
    expect(res.lineTotal).toBe(0);

    const neg = calculateLineTotals({ orderedQty: -4, unitCost: -10 });
    expect(neg.lineTotal).toBe(0);
  });

  it('allocates shipping minus order discount pro-rata across lines with exact rounding remainder', () => {
    const landed = allocateLandedUnitCosts(
      [
        { orderedQty: 10, unitCost: 10 },
        { orderedQty: 10, unitCost: 30 },
      ],
      40, // -$40 order discount
      80 // +$80 shipping → net +$40 spread 1:3 (+$10 / +$30)
    );
    expect(landed).toEqual([11, 33]);
  });

  it('calculates PO header totals including order discount, tax rate, and shipping', () => {
    const res = calculatePOTotals({
      items: [
        { orderedQty: 5, unitCost: 20 }, // 100
        { orderedQty: 2, unitCost: 25 }, // 50
      ],
      orderDiscountAmount: 10, // discounted subtotal = 140
      orderTaxRate: 0.1, // tax = 14
      shippingCost: 6, // total = 160
    });
    expect(res.subtotal).toBe(150);
    expect(res.discountAmount).toBe(10);
    expect(res.taxAmount).toBe(14);
    expect(res.shippingCost).toBe(6);
    expect(res.totalAmount).toBe(160);
  });

  it('computes moving weighted average cost and never clobbers positive cost with 0', () => {
    expect(computeWeightedAverageCost(10, 5, 10, 7)).toBe(6);
    expect(computeWeightedAverageCost(0, null, 10, 8.5)).toBe(8.5);
    expect(computeWeightedAverageCost(-2, 4, 5, 9)).toBe(9);
    // Unpriced stock-in keeps existing positive cost intact
    expect(computeWeightedAverageCost(10, 6.25, 5, 0)).toBe(6.25);
    expect(computeWeightedAverageCost(10, null, 5, 0)).toBeNull();
  });

  it('derives payment status and overdue flags accurately', () => {
    expect(derivePaymentStatus(100, 0)).toBe('unpaid');
    expect(derivePaymentStatus(100, 40)).toBe('partial');
    expect(derivePaymentStatus(100, 100)).toBe('paid');
    expect(derivePaymentStatus(100, 120)).toBe('paid');

    const now = 1_700_000_000_000;
    expect(isPOOverdue({ status: 'ordered', expected_date: now - 1000, due_date: null }, now)).toBe(true);
    expect(isPOOverdue({ status: 'received', expected_date: now - 1000, due_date: null }, now)).toBe(false);
    expect(isPOOverdue({ status: 'cancelled', expected_date: now - 1000, due_date: null }, now)).toBe(false);
    expect(isPaymentOverdue({ status: 'received', payment_status: 'partial', due_date: now - 1000 }, now)).toBe(true);
    expect(isPaymentOverdue({ status: 'received', payment_status: 'paid', due_date: now - 1000 }, now)).toBe(false);
  });

  it('formats PO display numbers, progress %, and escapes CSV formula triggers', () => {
    expect(formatPODisplayNumber({ id: 'abc-12345678', po_number: 'PO-2026-0007' })).toBe('PO-2026-0007');
    expect(formatPODisplayNumber({ id: 'abc-12345678', po_number: null })).toBe('PO-12345678');
    expect(
      computePOProgressPct([
        { ordered_qty: 10, received_qty: 5 },
        { ordered_qty: 10, received_qty: 10 },
      ])
    ).toBe(75);

    const po: PurchaseOrderRow = {
      id: 'po-1',
      po_number: 'PO-2026-0001',
      order_type: 'po',
      vendor_id: 'v1',
      status: 'received',
      expected_date: null,
      notes: null,
      ordered_at: null,
      received_at: null,
      created_by: 'u1',
      subtotal: 20,
      discount_amount: 0,
      tax_rate: null,
      tax_amount: 0,
      shipping_cost: 0,
      total_amount: 20,
      currency: 'GBP',
      payment_status: 'unpaid',
      paid_amount: 0,
      payment_method: null,
      due_date: null,
      supplier_invoice_no: '=SUM(A1:A2)',
      created_at: 1_700_000_000_000,
      updated_at: 1_700_000_000_000,
    };
    const listCsv = exportPurchaseOrdersCsvString([po], new Map([['v1', '+Acme']]), 2);
    expect(listCsv).toContain("'+Acme");
    expect(listCsv).toContain("'=SUM(A1:A2)");

    const item: PurchaseOrderItemRow = {
      id: 'i1',
      purchase_order_id: 'po-1',
      product_id: 'p1',
      variant_id: 'var1',
      product_name: '=HACK',
      sku: 'SKU-1',
      option_summary: 'M / Black',
      ordered_qty: 2,
      received_qty: 2,
      rejected_qty: 0,
      unit_cost: 10,
      discount_amount: 0,
      tax_rate: null,
      landed_unit_cost: 10,
      line_total: 20,
    };
    const detailCsv = exportPurchaseOrderDetailCsvString(po, [item], '+Acme', 2);
    expect(detailCsv).toContain("'=HACK");
  });
});
