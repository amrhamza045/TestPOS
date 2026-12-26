import type { OrderRow } from '../../orders-sync/repositories/OrderRepository';
import type { ReturnRow } from '../../returns/repositories/ReturnRepository';
import {
  buildExchangeOrderIdSet,
  computeByCashier,
  computeByDay,
  computeExtendedSalesSummary,
  computePaymentBreakdown,
  computeSalesSummary,
  normalizeOrders,
} from './salesReportAggregator';

jest.mock('../../../shared/services/logger/LoggerFactory', () => ({
  LoggerFactory: {
    getInstance: jest.fn(() => ({
      createLogger: jest.fn(() => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() })),
    })),
  },
}));

function makeOrder(overrides: Partial<OrderRow> = {}): OrderRow {
  return {
    id: `ord-${Math.random().toString(36).slice(2)}`,
    platform_order_id: null,
    platform: 'offline',
    subtotal: 100,
    tax: 10,
    total: 110,
    discount_amount: 0,
    discount_code: null,
    customer_email: null,
    customer_name: null,
    note: null,
    sale_mode: null,
    payment_method: 'cash',
    payment_transaction_id: null,
    cashier_id: 'c1',
    cashier_name: 'Alice',
    status: 'paid',
    sync_status: 'synced',
    sync_error: null,
    register_id: 'pos-1',
    created_at: new Date(2026, 11, 21, 10, 0, 0).getTime(),
    updated_at: new Date(2026, 11, 21, 10, 0, 0).getTime(),
    paid_at: new Date(2026, 11, 21, 10, 0, 0).getTime(),
    synced_at: null,
    payments_json: null,
    ...overrides,
  };
}

function makeReturn(overrides: Partial<ReturnRow> = {}): ReturnRow {
  return {
    id: `ret-${Math.random().toString(36).slice(2)}`,
    order_id: 'orig-1',
    order_item_id: null,
    product_id: 'p1',
    variant_id: null,
    product_name: 'Shirt',
    quantity: 1,
    refund_amount: 20,
    reason: 'Wrong size',
    restock: 1,
    status: 'completed',
    processed_by: 'c1',
    processed_at: new Date(2026, 11, 21, 12, 0, 0).getTime(),
    created_at: new Date(2026, 11, 21, 12, 0, 0).getTime(),
    updated_at: new Date(2026, 11, 21, 12, 0, 0).getTime(),
    exchange_order_id: null,
    ...overrides,
  };
}

describe('salesReportAggregator', () => {
  it('keeps legitimate non-exchange store_credit sales while offsetting linked exchange legs and prorating tax', () => {
    const orders: OrderRow[] = [
      makeOrder({
        id: 'sale-store-credit',
        total: 55,
        tax: 5,
        subtotal: 50,
        payment_method: 'store_credit',
        payments_json: JSON.stringify([{ method: 'store_credit', amount: 55 }]),
      }),
      makeOrder({
        id: 'exch-even',
        total: 89,
        tax: 8.9,
        subtotal: 80.1,
        payment_method: 'store_credit',
        payments_json: JSON.stringify([{ method: 'store_credit', amount: 89 }]),
      }),
      makeOrder({
        id: 'exch-topup',
        total: 100,
        tax: 10,
        subtotal: 90,
        discount_amount: 10,
        payment_method: 'cash',
        payments_json: JSON.stringify([
          { method: 'cash', amount: 20 },
          { method: 'store_credit', amount: 80 },
        ]),
      }),
    ];

    const returns: ReturnRow[] = [
      makeReturn({ id: 'r1', exchange_order_id: 'exch-even', refund_amount: 89 }),
      makeReturn({ id: 'r2', exchange_order_id: 'exch-topup', refund_amount: 80 }),
    ];

    const metrics = normalizeOrders(orders, buildExchangeOrderIdSet(returns), 'GBP');
    const summary = computeSalesSummary(metrics, 'GBP');

    // Legitimate store_credit (55) + exchange top-up (20) = 75; even exchange excluded.
    expect(summary.totalSales).toBe(75);
    expect(summary.totalOrders).toBe(2);
    // Prorated tax: 5 (legit) + 0 (even) + 2 (20% of 10) = 7
    expect(summary.totalTax).toBe(7);
    expect(summary.netSales).toBe(68);
    expect(summary.totalDiscount).toBe(2);

    const ext = computeExtendedSalesSummary(metrics, returns, [], 'GBP');
    expect(ext.storeCreditSales).toBe(55);
    expect(ext.exchangeOrderCount).toBe(2);
    expect(ext.exchangeCreditApplied).toBe(169);
    expect(ext.exchangeTopUpTotal).toBe(20);
    expect(ext.totalRefunds).toBe(0);

    const payments = computePaymentBreakdown(metrics, returns, 'GBP');
    expect(payments.find(p => p.method === 'store_credit')).toMatchObject({ total: 55, isStoreCredit: true });
    expect(payments.find(p => p.method === 'cash')).toMatchObject({ total: 20, isStoreCredit: false });
  });

  it('reports net revenue 100 and cash net 100 for an even exchange (sale 100 cash, swap 100)', () => {
    const orders: OrderRow[] = [
      makeOrder({
        id: 'orig-100',
        total: 100,
        tax: 0,
        subtotal: 100,
        payment_method: 'cash',
        payments_json: JSON.stringify([{ method: 'cash', amount: 100 }]),
      }),
      makeOrder({
        id: 'exch-100',
        total: 100,
        tax: 0,
        subtotal: 100,
        payment_method: 'store_credit',
        payments_json: JSON.stringify([{ method: 'store_credit', amount: 100 }]),
      }),
    ];
    const returns: ReturnRow[] = [
      makeReturn({
        id: 'ret-exch-100',
        order_id: 'orig-100',
        refund_amount: 100,
        exchange_order_id: 'exch-100',
        processed_by: 'c1',
      }),
    ];

    const metrics = normalizeOrders(orders, buildExchangeOrderIdSet(returns), 'EGP');
    const ext = computeExtendedSalesSummary(metrics, returns, [], 'EGP');
    expect(ext.totalSales).toBe(100);
    expect(ext.totalRefunds).toBe(0);
    expect(ext.refundCount).toBe(0);
    expect(ext.netRevenueAfterRefunds).toBe(100);
    expect(ext.exchangeOrderCount).toBe(1);
    expect(ext.exchangeCreditApplied).toBe(100);

    const payments = computePaymentBreakdown(metrics, returns, 'EGP');
    expect(payments.find(p => p.method === 'cash')).toMatchObject({
      total: 100,
      refundedTotal: 0,
      netTotal: 100,
    });

    const cashiers = computeByCashier(metrics, returns, 'EGP');
    expect(cashiers[0]).toMatchObject({
      orderCount: 1,
      totalSales: 100,
      refundCount: 0,
      refundTotal: 0,
      netAfterRefunds: 100,
    });
  });

  it('reports net revenue 60 and cash net 60 for a cheaper exchange (sale 100 cash, swap 60)', () => {
    const orders: OrderRow[] = [
      makeOrder({
        id: 'orig-100',
        total: 100,
        tax: 0,
        subtotal: 100,
        payment_method: 'cash',
        payments_json: JSON.stringify([{ method: 'cash', amount: 100 }]),
      }),
      makeOrder({
        id: 'exch-60',
        total: 60,
        tax: 0,
        subtotal: 60,
        payment_method: 'store_credit',
        payments_json: JSON.stringify([{ method: 'store_credit', amount: 60 }]),
      }),
    ];
    const returns: ReturnRow[] = [
      makeReturn({
        id: 'ret-exch-60',
        order_id: 'orig-100',
        refund_amount: 100,
        exchange_order_id: 'exch-60',
        processed_by: 'c1',
      }),
    ];

    const metrics = normalizeOrders(orders, buildExchangeOrderIdSet(returns), 'EGP');
    const ext = computeExtendedSalesSummary(metrics, returns, [], 'EGP');
    expect(ext.totalSales).toBe(100);
    expect(ext.totalRefunds).toBe(40);
    expect(ext.netRevenueAfterRefunds).toBe(60);
    expect(ext.exchangeOrderCount).toBe(1);
    expect(ext.exchangeCreditApplied).toBe(60);

    const payments = computePaymentBreakdown(metrics, returns, 'EGP');
    expect(payments.find(p => p.method === 'cash')).toMatchObject({
      total: 100,
      refundedTotal: 40,
      netTotal: 60,
    });

    const cashiers = computeByCashier(metrics, returns, 'EGP');
    expect(cashiers[0]).toMatchObject({
      orderCount: 1,
      totalSales: 100,
      refundTotal: 40,
      netAfterRefunds: 60,
    });
  });

  it('deducts cheaper exchange cash refund from cash even when original sale was paid by card (card 100, cash -40)', () => {
    const orders: OrderRow[] = [
      makeOrder({
        id: 'orig-card-100',
        total: 100,
        tax: 0,
        subtotal: 100,
        payment_method: 'card',
        payments_json: JSON.stringify([{ method: 'card', amount: 100 }]),
      }),
      makeOrder({
        id: 'exch-60',
        total: 60,
        tax: 0,
        subtotal: 60,
        payment_method: 'store_credit',
        payments_json: JSON.stringify([{ method: 'store_credit', amount: 60, transactionId: 'orig-card-100' }]),
      }),
    ];
    const returns: ReturnRow[] = [
      makeReturn({
        id: 'ret-card-exch-60',
        order_id: 'orig-card-100',
        refund_amount: 100,
        exchange_order_id: 'exch-60',
        processed_by: 'c1',
      }),
    ];

    const metrics = normalizeOrders(orders, buildExchangeOrderIdSet(returns), 'EGP');
    const payments = computePaymentBreakdown(metrics, returns, 'EGP');
    expect(payments.find(p => p.method === 'card')).toMatchObject({
      method: 'card',
      total: 100,
      refundedTotal: 0,
      netTotal: 100,
    });
    expect(payments.find(p => p.method === 'cash')).toMatchObject({
      method: 'cash',
      total: 0,
      refundedTotal: 40,
      netTotal: -40,
    });
  });

  it('deducts refund of an exchange-received item from the original payment method on the same day', () => {
    const orders: OrderRow[] = [
      makeOrder({
        id: 'orig-100',
        total: 100,
        tax: 0,
        subtotal: 100,
        payment_method: 'cash',
        payments_json: JSON.stringify([{ method: 'cash', amount: 100 }]),
      }),
      makeOrder({
        id: 'exch-100',
        total: 100,
        tax: 0,
        subtotal: 100,
        payment_method: 'store_credit',
        payments_json: JSON.stringify([{ method: 'store_credit', amount: 100, transactionId: 'orig-100' }]),
      }),
    ];
    const returns: ReturnRow[] = [
      makeReturn({
        id: 'ret-exch',
        order_id: 'orig-100',
        refund_amount: 100,
        exchange_order_id: 'exch-100',
      }),
      makeReturn({
        id: 'ret-refund-exch',
        order_id: 'exch-100',
        refund_amount: 100,
        exchange_order_id: null,
      }),
    ];

    const metrics = normalizeOrders(orders, buildExchangeOrderIdSet(returns), 'EGP');
    const payments = computePaymentBreakdown(metrics, returns, 'EGP');
    expect(payments.find(p => p.method === 'cash')).toMatchObject({
      total: 100,
      refundedTotal: 100,
      netTotal: 0,
    });
    expect(payments.find(p => p.method === 'store_credit')).toBeUndefined();
  });

  it('upgrades cashier name from Unknown when later row has name and includes refunds', () => {
    const metrics = normalizeOrders(
      [
        makeOrder({ id: 'o1', cashier_id: 'c1', cashier_name: null, total: 50, tax: 0 }),
        makeOrder({ id: 'o2', cashier_id: 'c1', cashier_name: 'Alice', total: 30, tax: 0, discount_amount: 5 }),
      ],
      new Set(),
      'GBP'
    );
    const cashiers = computeByCashier(metrics, [makeReturn({ processed_by: 'c1', refund_amount: 10, status: 'completed' })], 'GBP');
    expect(cashiers).toHaveLength(1);
    expect(cashiers[0]).toMatchObject({
      cashierId: 'c1',
      cashierName: 'Alice',
      orderCount: 2,
      totalSales: 80,
      discountTotal: 5,
      refundCount: 1,
      refundTotal: 10,
      netAfterRefunds: 70,
    });
  });

  it('fills zero-sale days when range is provided to computeByDay', () => {
    const from = new Date(2026, 11, 19).getTime();
    const to = new Date(2026, 11, 22).getTime();
    const metrics = normalizeOrders([makeOrder({ created_at: new Date(2026, 11, 21, 9).getTime(), total: 25 })], new Set(), 'GBP');
    const days = computeByDay(metrics, 'GBP', { from, to });
    expect(days).toEqual([
      { label: '2026-12-19', orderCount: 0, totalSales: 0 },
      { label: '2026-12-20', orderCount: 0, totalSales: 0 },
      { label: '2026-12-21', orderCount: 1, totalSales: 25 },
    ]);
  });
});
