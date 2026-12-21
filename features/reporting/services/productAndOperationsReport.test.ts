import { Product } from '../../catalogue/services/product/ProductServiceInterface';
import type { OrderItemRow } from '../../orders-sync/repositories/OrderItemRepository';
import type { OrderRow } from '../../orders-sync/repositories/OrderRepository';
import type { ReturnRow } from '../../returns/repositories/ReturnRepository';
import { buildProductsReport } from './productReportService';
import {
  buildShiftsReport,
  computeDiscountsReport,
  computeProfitReport,
  computeReturnsAndExchangesReport,
  computeTaxBreakdown,
} from './operationsReportService';
import { buildExchangeOrderIdSet, normalizeOrders } from './salesReportAggregator';

jest.mock('../../../shared/services/logger/LoggerFactory', () => ({
  LoggerFactory: {
    getInstance: jest.fn(() => ({
      createLogger: jest.fn(() => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() })),
    })),
  },
}));

const sampleOrder: OrderRow = {
  id: 'o1',
  platform_order_id: null,
  platform: 'offline',
  subtotal: 100,
  tax: 20,
  total: 120,
  discount_amount: 10,
  discount_code: 'WINTER10',
  customer_email: null,
  customer_name: null,
  note: null,
  sale_mode: null,
  payment_method: 'cash',
  payment_transaction_id: null,
  cashier_id: 'u1',
  cashier_name: 'Alice',
  status: 'paid',
  sync_status: 'synced',
  sync_error: null,
  register_id: 'pos-1',
  created_at: new Date(2026, 11, 21, 10, 0).getTime(),
  updated_at: new Date(2026, 11, 21, 10, 0).getTime(),
  paid_at: new Date(2026, 11, 21, 10, 0).getTime(),
  synced_at: null,
  payments_json: null,
  tax_estimated: 1,
};

const sampleItems: OrderItemRow[] = [
  {
    id: 'i1',
    order_id: 'o1',
    product_id: 'p1',
    variant_id: 'v1',
    sku: 'TEE-BLK-M',
    name: 'Classic Tee',
    price: 50,
    quantity: 2,
    image: null,
    taxable: 1,
    tax_rate: 0.2,
    is_ecommerce_product: 0,
    original_id: null,
    properties: null,
    option_summary: 'M / Black',
    tax_code: null,
    tax_profile_id: null,
    inventory_policy: null,
    catalog_version: null,
  },
  {
    id: 'i2',
    order_id: 'o1',
    product_id: 'p2',
    variant_id: 'v2',
    sku: 'CAP-NVY',
    name: 'Cap',
    price: 20,
    quantity: 1,
    image: null,
    taxable: 0,
    tax_rate: 0,
    is_ecommerce_product: 0,
    original_id: null,
    properties: null,
    option_summary: null,
    tax_code: null,
    tax_profile_id: null,
    inventory_policy: null,
    catalog_version: null,
  },
];

const sampleProducts: Product[] = [
  {
    id: 'p1',
    title: 'Classic Tee',
    productType: 'Tops',
    variants: [{ id: 'v1', sku: 'TEE-BLK-M', price: 50, costPrice: 20, inventoryQuantity: 8 }],
  },
  {
    id: 'p2',
    title: 'Cap',
    productType: 'Accessories',
    variants: [{ id: 'v2', sku: 'CAP-NVY', price: 20, inventoryQuantity: 5 }],
  },
  {
    id: 'p3',
    title: 'Unsold Scarf',
    categoryIds: ['cat-acc'],
    variants: [{ id: 'v3', sku: 'SCF-RED', price: 30, inventoryQuantity: 12 }],
  },
];

describe('productReportService and operationsReportService', () => {
  it('computes top sellers, slow movers, categories, and honest cost coverage without fabricating 100% margin', () => {
    const metrics = normalizeOrders([sampleOrder], new Set(), 'GBP');
    const report = buildProductsReport({
      metrics,
      orderItems: sampleItems,
      products: sampleProducts,
      categoryNameById: new Map([['cat-acc', 'Accessories']]),
      currencyCode: 'GBP',
    });

    expect(report.totalUnitsSold).toBe(3);
    expect(report.totalProductRevenue).toBe(120);
    // Only 2 of 3 units (Tee) have costPrice; Cap has none -> 66.7%
    expect(report.costCoveragePct).toBe(66.7);
    expect(report.topSellers[0]).toMatchObject({ name: 'Classic Tee', revenue: 100, cogs: 40, grossProfit: 60, marginPct: 60 });
    expect(report.topSellers[1]).toMatchObject({ name: 'Cap', revenue: 20, cogs: null, grossProfit: null, marginPct: null });
    expect(report.slowMovers[0]).toMatchObject({ name: 'Unsold Scarf', category: 'Accessories', unitsSold: 0, currentStock: 12 });
  });

  it('uses fallback purchase unitCostMap when variant costPrice is missing', () => {
    const metrics = normalizeOrders([sampleOrder], new Set(), 'GBP');
    const fallback = new Map([['p2::v2', 8]]);
    const profit = computeProfitReport(metrics, sampleItems, [], sampleProducts, 'GBP', fallback);

    expect(profit.isComplete).toBe(true);
    expect(profit.cogs).toBe(48); // 2*20 + 1*8
    expect(profit.grossProfit).toBe(52); // 100 ex-tax - 48
    expect(profit.costSourceNote).toBe('mixed');
  });

  it('computes tax rates, discounts, returns/exchanges, and shift variance honestly', () => {
    const returns: ReturnRow[] = [
      {
        id: 'r1',
        order_id: 'o1',
        order_item_id: 'i1',
        product_id: 'p1',
        variant_id: 'v1',
        product_name: 'Classic Tee',
        quantity: 1,
        refund_amount: 10,
        reason: 'Damaged',
        restock: 0,
        status: 'completed',
        processed_by: 'u1',
        processed_at: sampleOrder.created_at,
        created_at: sampleOrder.created_at,
        updated_at: sampleOrder.created_at,
      },
    ];
    const metrics = normalizeOrders([sampleOrder], buildExchangeOrderIdSet(returns), 'GBP');

    const tax = computeTaxBreakdown(metrics, sampleItems, 'GBP');
    expect(tax.estimatedTaxOrderCount).toBe(1);
    expect(tax.totalTaxCollected).toBe(20);
    expect(tax.rows.find(r => r.taxRate === 0.2)?.taxCollected).toBe(20);

    const discounts = computeDiscountsReport(metrics, 'GBP');
    expect(discounts.byCode[0]).toMatchObject({ code: 'WINTER10', orderCount: 1, discountTotal: 10 });

    const re = computeReturnsAndExchangesReport(metrics, returns, 'GBP');
    expect(re.refundedAmount).toBe(10);
    expect(re.reasons[0]).toMatchObject({ reason: 'Damaged', count: 1, quantity: 1 });

    const shifts = buildShiftsReport(
      [
        {
          id: 'sh-1',
          startTime: new Date(2026, 11, 21, 9, 0),
          endTime: new Date(2026, 11, 21, 17, 0),
          cashierId: 'u1',
          cashierName: 'Alice',
          openingCash: 100,
          closingCash: 215, // expected 100 + 120 cash = 220 -> variance -5
          status: 'closed',
          registerId: 'pos-1',
        },
      ],
      [],
      metrics,
      new Date(2026, 11, 21, 0, 0).getTime(),
      new Date(2026, 11, 22, 0, 0).getTime(),
      'GBP',
      true,
      true
    );
    expect(shifts.shifts[0].variance).toBe(-5);
  });
});
