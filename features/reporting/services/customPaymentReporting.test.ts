import type { OrderRow } from '../../orders-sync/repositories/OrderRepository';
import { computePaymentBreakdown, customReportMethod, normalizeOrders, reportMethodLabel } from './salesReportAggregator';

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

describe('owner-defined payment methods in reports', () => {
  it('builds a report key that keeps the name', () => {
    expect(customReportMethod('  InstaPay ')).toBe('custom:InstaPay');
  });

  it('shows the saved name, and the usual label for built-in methods', () => {
    expect(reportMethodLabel('custom:Vodafone Cash')).toBe('Vodafone Cash');
    expect(reportMethodLabel('store_credit')).toBe('store credit');
  });

  it('breaks a split sale out by custom method name, separate from other', () => {
    const orders: OrderRow[] = [
      makeOrder({
        id: 'a',
        total: 100,
        payments_json: JSON.stringify([
          { method: 'other', amount: 60, customMethodName: 'InstaPay', reference: 'R1' },
          { method: 'cash', amount: 40 },
        ]),
      }),
      makeOrder({
        id: 'b',
        total: 30,
        payments_json: JSON.stringify([{ method: 'other', amount: 30, customMethodName: 'Vodafone Cash' }]),
      }),
    ];
    const payments = computePaymentBreakdown(normalizeOrders(orders, new Set()), [], 'EGP');
    expect(payments.find(p => p.method === 'custom:InstaPay')).toMatchObject({ total: 60, count: 1 });
    expect(payments.find(p => p.method === 'custom:Vodafone Cash')).toMatchObject({ total: 30, count: 1 });
    expect(payments.find(p => p.method === 'other')).toBeUndefined();
  });
});
