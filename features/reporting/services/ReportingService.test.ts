/**
 * ReportingService — unit tests
 *
 * Tests sales aggregations, linked-exchange vs store-credit revenue, refunds,
 * multi-domain tab orchestration, client-mode delegation, and CSV export.
 */

jest.mock('../../../shared/services/logger/LoggerFactory', () => ({
  LoggerFactory: {
    getInstance: jest.fn(() => ({
      createLogger: jest.fn(() => ({
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
      })),
    })),
  },
}));

jest.mock('../../../shared/utils/db', () => ({}));
jest.mock('../../multi-register/services/InstoreApiConfig', () => ({
  instoreApiConfig: { isClient: false },
}));
jest.mock('../../platform-clients/services/clients/instoreapi/InstoreApiClient', () => ({
  instoreApiClient: { getSalesReport: jest.fn(), getOrdersCsv: jest.fn() },
}));
jest.mock('../../orders-sync/repositories/OrderRepository', () => {
  const repo = { findByDateRange: jest.fn(), findById: jest.fn() };
  return { orderRepository: repo, getOrderRepository: () => repo };
});
jest.mock('../../orders-sync/repositories/OrderItemRepository', () => {
  const repo = { findByOrderIds: jest.fn().mockResolvedValue([]) };
  return { orderItemRepository: repo, getOrderItemRepository: () => repo };
});
jest.mock('../../returns/repositories/ReturnRepository', () => {
  const repo = { findByDateRange: jest.fn().mockResolvedValue([]) };
  return { returnRepository: repo, getReturnRepository: () => repo };
});
jest.mock('../../catalogue/repositories/CategoryRepository', () => ({
  CategoryRepository: jest.fn().mockImplementation(() => ({
    findAll: jest.fn().mockResolvedValue([]),
  })),
}));
jest.mock('../../catalogue/services/product/ProductServiceFactory', () => ({
  ProductServiceFactory: {
    getInstance: jest.fn(() => ({
      getService: jest.fn(() => ({
        getProducts: jest.fn().mockResolvedValue({ products: [] }),
      })),
    })),
  },
}));
jest.mock('../../fiscal/repositories/FiscalRecordRepository', () => ({
  fiscalRecordRepository: { findZReportsByDateRange: jest.fn().mockResolvedValue([]) },
}));
jest.mock('../../hardware/services/printer/DailyReportService', () => ({
  dailyReportService: { getShiftHistory: jest.fn().mockResolvedValue([]) },
}));
jest.mock('../../inventory/services/InventoryReportingService', () => ({
  inventoryReportingService: {
    getStockValuation: jest.fn().mockResolvedValue({
      totalSkus: 1,
      totalUnits: 10,
      totalRetailValue: 200,
      totalCostValue: 100,
      missingCostCount: 0,
      costCoveragePct: 100,
      byCategory: [],
      items: [],
    }),
    getLowAndOutOfStock: jest.fn().mockResolvedValue({ lowStock: [], outOfStock: [], reorderAlerts: [] }),
    getStockMovements: jest.fn().mockResolvedValue({ movements: [], totalCount: 0, summaryByReason: {} }),
  },
}));
jest.mock('../../procurement/services/ProcurementService', () => ({
  procurementService: {
    getUnitCostMap: jest.fn().mockResolvedValue(new Map()),
    getPurchaseSummary: jest.fn().mockResolvedValue({
      totalPOs: 2,
      openPOs: 1,
      overduePOs: 0,
      receivedPOs: 1,
      cancelledPOs: 0,
      quickPurchaseCount: 0,
      totalOrderedAmount: 500,
      totalReceivedAmount: 250,
      totalPaidAmount: 250,
      totalOutstandingAP: 250,
      totalVendorReturns: 0,
      totalVendorReturnCredit: 0,
    }),
    getSpendByVendor: jest.fn().mockResolvedValue([]),
    getTopPurchasedItems: jest.fn().mockResolvedValue([]),
    getOpenAndOverduePOs: jest.fn().mockResolvedValue([]),
    getGoodsReceivedVsOrdered: jest.fn().mockResolvedValue([]),
    findAllPOs: jest.fn().mockResolvedValue([]),
  },
}));

import { ReportingService } from './ReportingService';
import { orderRepository } from '../../orders-sync/repositories/OrderRepository';
import { returnRepository } from '../../returns/repositories/ReturnRepository';
import { instoreApiConfig } from '../../multi-register/services/InstoreApiConfig';
import { instoreApiClient } from '../../platform-clients/services/clients/instoreapi/InstoreApiClient';

interface PartialOrderRow {
  id: string;
  status: string;
  subtotal: number;
  tax: number;
  total: number;
  discount_amount: number | null;
  discount_code?: string | null;
  payment_method: string | null;
  payments_json?: string | null;
  cashier_id: string | null;
  cashier_name: string | null;
  register_id?: string | null;
  created_at: number;
  sync_status: string;
}

function makeRow(overrides: Partial<PartialOrderRow> = {}): PartialOrderRow {
  return {
    id: `order-${Math.random().toString(36).slice(2)}`,
    status: 'paid',
    subtotal: 10,
    tax: 0.8,
    total: 10.8,
    discount_amount: null,
    discount_code: null,
    payment_method: 'cash',
    cashier_id: 'c1',
    cashier_name: 'Alice',
    register_id: 'pos-1',
    created_at: Date.now(),
    sync_status: 'synced',
    ...overrides,
  };
}

function getService(): ReportingService {
  return ReportingService.getInstance();
}

describe('ReportingService.getSalesSummary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (returnRepository.findByDateRange as jest.Mock).mockResolvedValue([]);
  });

  it('returns zeros for an empty order list', async () => {
    (orderRepository.findByDateRange as jest.Mock).mockResolvedValue([]);
    const summary = await getService().getSalesSummary(0, Date.now());
    expect(summary.totalOrders).toBe(0);
    expect(summary.totalSales).toBe(0);
    expect(summary.averageOrderValue).toBe(0);
  });

  it('counts only paid and synced orders', async () => {
    (orderRepository.findByDateRange as jest.Mock).mockResolvedValue([
      makeRow({ status: 'paid' }),
      makeRow({ status: 'synced' }),
      makeRow({ status: 'pending' }),
      makeRow({ status: 'failed' }),
    ]);
    const summary = await getService().getSalesSummary(0, Date.now());
    expect(summary.totalOrders).toBe(2);
  });

  it('sums totalSales, totalTax, totalDiscount, netSales, and averageOrderValue correctly', async () => {
    (orderRepository.findByDateRange as jest.Mock).mockResolvedValue([
      makeRow({ total: 20, tax: 1.6, discount_amount: 2 }),
      makeRow({ total: 10, tax: 0.8, discount_amount: 1 }),
    ]);
    const summary = await getService().getSalesSummary(0, Date.now());
    expect(summary.totalSales).toBeCloseTo(30, 2);
    expect(summary.totalTax).toBeCloseTo(2.4, 2);
    expect(summary.totalDiscount).toBeCloseTo(3, 2);
    expect(summary.netSales).toBeCloseTo(27.6, 2);
    expect(summary.averageOrderValue).toBeCloseTo(15, 2);
  });
});

describe('ReportingService.getSalesByHour', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (returnRepository.findByDateRange as jest.Mock).mockResolvedValue([]);
  });

  it('returns 24 buckets labelled HH:00 and places paid orders in the correct hour', async () => {
    const at14h = new Date();
    at14h.setHours(14, 0, 0, 0);
    (orderRepository.findByDateRange as jest.Mock).mockResolvedValue([
      makeRow({ created_at: at14h.getTime(), total: 25 }),
      makeRow({ created_at: at14h.getTime(), total: 15 }),
      makeRow({ created_at: at14h.getTime(), status: 'pending', total: 99 }),
    ]);

    const result = await getService().getSalesByHour(0, Date.now());
    expect(result).toHaveLength(24);
    expect(result[0].label).toBe('00:00');
    expect(result[23].label).toBe('23:00');
    expect(result[14]).toEqual({ label: '14:00', orderCount: 2, totalSales: 40 });
  });
});

describe('ReportingService.getSalesByDay', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (returnRepository.findByDateRange as jest.Mock).mockResolvedValue([]);
  });

  it('returns one entry per distinct day sorted ascending', async () => {
    const day1 = new Date('2024-01-01T10:00:00Z').getTime();
    const day2 = new Date('2024-01-02T10:00:00Z').getTime();
    const day3 = new Date('2024-01-03T10:00:00Z').getTime();
    (orderRepository.findByDateRange as jest.Mock).mockResolvedValue([
      makeRow({ created_at: day3 }),
      makeRow({ created_at: day1 }),
      makeRow({ created_at: day2 }),
    ]);

    const result = await getService().getSalesByDay(0, Date.now());
    expect(result.map(r => r.label)).toEqual(['2024-01-01', '2024-01-02', '2024-01-03']);
  });
});

describe('ReportingService.getCashierPerformance & getPaymentBreakdown', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (returnRepository.findByDateRange as jest.Mock).mockResolvedValue([]);
  });

  it('groups cashiers sorted desc and uses unknown fallback', async () => {
    (orderRepository.findByDateRange as jest.Mock).mockResolvedValue([
      makeRow({ cashier_id: 'c1', cashier_name: 'Alice', total: 5 }),
      makeRow({ cashier_id: 'c2', cashier_name: 'Bob', total: 50 }),
      makeRow({ cashier_id: null, cashier_name: null, total: 10 }),
    ]);
    const result = await getService().getCashierPerformance(0, Date.now());
    expect(result[0].cashierId).toBe('c2');
    expect(result.find(r => r.cashierId === 'unknown')?.cashierName).toBe('Unknown');
  });

  it('groups payments with percentages and split-tender lines', async () => {
    (orderRepository.findByDateRange as jest.Mock).mockResolvedValue([
      makeRow({ payment_method: 'cash', total: 75 }),
      makeRow({
        payment_method: 'card',
        total: 25,
        payments_json: JSON.stringify([
          { method: 'card', amount: 15 },
          { method: 'cash', amount: 10 },
        ]),
      }),
    ]);
    const result = await getService().getPaymentBreakdown(0, Date.now());
    expect(result[0]).toMatchObject({ method: 'cash', total: 85, percentage: 85 });
    expect(result[1]).toMatchObject({ method: 'card', total: 15, percentage: 15 });
  });
});

describe('ReportingService exchange net revenue via returns.exchange_order_id', () => {
  beforeEach(() => jest.clearAllMocks());

  it('excludes linked exchange store_credit legs while keeping legitimate store_credit sales', async () => {
    (orderRepository.findByDateRange as jest.Mock).mockResolvedValue([
      makeRow({ id: 'sale-1', total: 89, tax: 0, payment_method: 'cash' }),
      makeRow({
        id: 'sale-credit',
        total: 40,
        tax: 0,
        payment_method: 'store_credit',
        payments_json: JSON.stringify([{ method: 'store_credit', amount: 40 }]),
      }),
      makeRow({
        id: 'exch-even',
        total: 89,
        tax: 0,
        payment_method: 'store_credit',
        payments_json: JSON.stringify([{ method: 'store_credit', amount: 89 }]),
      }),
      makeRow({
        id: 'exch-topup',
        total: 109,
        tax: 0,
        payment_method: 'cash',
        payments_json: JSON.stringify([
          { method: 'cash', amount: 20 },
          { method: 'store_credit', amount: 89 },
        ]),
      }),
    ]);
    (returnRepository.findByDateRange as jest.Mock).mockResolvedValue([
      { id: 'r1', order_id: 'sale-1', status: 'completed', refund_amount: 89, quantity: 1, restock: 1, exchange_order_id: 'exch-even' },
      { id: 'r2', order_id: 'sale-1', status: 'completed', refund_amount: 89, quantity: 1, restock: 1, exchange_order_id: 'exch-topup' },
    ]);

    const report = await getService().getFullReport(1000, 2000);
    // 89 (cash) + 40 (legit store_credit) + 20 (exchange top-up) = 149; even exchange excluded.
    expect(report.summary.totalSales).toBe(149);
    expect(report.summary.totalOrders).toBe(3);
    expect(report.paymentBreakdown.find(p => p.method === 'cash')?.total).toBe(109);
    expect(report.paymentBreakdown.find(p => p.method === 'store_credit')?.total).toBe(40);
  });

  it('includes refund of an earlier day sale in that day payment-method totals without counting it as today sale', async () => {
    (orderRepository.findByDateRange as jest.Mock).mockResolvedValue([
      makeRow({ id: 'today-sale', total: 100, tax: 0, payment_method: 'cash' }),
    ]);
    (orderRepository.findById as jest.Mock).mockImplementation(async (id: string) =>
      id === 'yesterday-sale' ? makeRow({ id: 'yesterday-sale', total: 60, tax: 0, payment_method: 'cash', created_at: 100 }) : null
    );
    (returnRepository.findByDateRange as jest.Mock).mockResolvedValue([
      {
        id: 'ret-cross-day',
        order_id: 'yesterday-sale',
        status: 'completed',
        refund_amount: 60,
        quantity: 1,
        restock: 1,
        exchange_order_id: null,
      },
    ]);

    const breakdown = await getService().getPaymentBreakdown(1000, 2000, 'EGP');
    const cash = breakdown.find(p => p.method === 'cash');
    expect(cash).toMatchObject({
      method: 'cash',
      total: 100,
      refundedTotal: 60,
      netTotal: 40,
    });
  });

  it('deducts a later-day refund of an exchange-received item from the original cash payment method, not store_credit', async () => {
    (orderRepository.findByDateRange as jest.Mock).mockResolvedValue([]);
    (orderRepository.findById as jest.Mock).mockImplementation(async (id: string) => {
      if (id === 'exch-100') {
        return makeRow({
          id: 'exch-100',
          total: 100,
          tax: 0,
          payment_method: 'store_credit',
          payments_json: JSON.stringify([{ method: 'store_credit', amount: 100, transactionId: 'orig-100' }]),
          created_at: 100,
        });
      }
      if (id === 'orig-100') {
        return makeRow({
          id: 'orig-100',
          total: 100,
          tax: 0,
          payment_method: 'cash',
          payments_json: JSON.stringify([{ method: 'cash', amount: 100 }]),
          created_at: 50,
        });
      }
      return null;
    });
    (returnRepository.findByDateRange as jest.Mock).mockResolvedValue([
      {
        id: 'ret-refund-later',
        order_id: 'exch-100',
        status: 'completed',
        refund_amount: 100,
        quantity: 1,
        restock: 1,
        exchange_order_id: null,
      },
    ]);

    const breakdown = await getService().getPaymentBreakdown(1000, 2000, 'EGP');
    expect(breakdown.find(p => p.method === 'cash')).toMatchObject({
      method: 'cash',
      total: 0,
      refundedTotal: 100,
      netTotal: -100,
    });
    expect(breakdown.find(p => p.method === 'store_credit')).toBeUndefined();
  });
});

describe('ReportingService tab reports & exportOrdersCsv', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (returnRepository.findByDateRange as jest.Mock).mockResolvedValue([]);
    (orderRepository.findByDateRange as jest.Mock).mockResolvedValue([
      makeRow({ id: 'ord-1', total: 10.5 }),
      makeRow({ id: 'ord-2', total: 20 }),
    ]);
  });

  it('loads inventory and purchasing tab reports from cross-module services', async () => {
    const inv = await getService().getInventoryTabReport(1000, 2000);
    expect(inv.available).toBe(true);
    expect(inv.totalRetailValue).toBe(200);

    const pur = await getService().getPurchasingTabReport(1000, 2000, { currencyCode: 'GBP' });
    expect(pur.available).toBe(true);
    expect(pur.summary.totalOrderedAmount).toBe(500);
  });

  it('exports header + order rows formatted with currency minor units', async () => {
    const csv = await getService().exportOrdersCsv(0, Date.now(), 'GBP');
    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(3);
    expect(csv).toContain('Order ID');
    expect(csv).toContain('10.50');
  });
});

describe('ReportingService in client mode', () => {
  const config = instoreApiConfig as { isClient: boolean };

  beforeEach(() => {
    jest.clearAllMocks();
    config.isClient = true;
  });
  afterEach(() => {
    config.isClient = false;
  });

  it('delegates sales & CSV calls to Store API and marks purchasing unavailable', async () => {
    const serverReport = {
      summary: { totalOrders: 5, totalSales: 99, totalTax: 9, totalDiscount: 0, netSales: 90, averageOrderValue: 19.8 },
      salesByHour: [],
      salesByDay: [{ label: '2026-10-21', orderCount: 5, totalSales: 99 }],
      cashierPerformance: [],
      paymentBreakdown: [],
      salesByRegister: [{ registerId: 'pos-1', orderCount: 5, totalSales: 99 }],
    };
    (instoreApiClient.getSalesReport as jest.Mock).mockResolvedValue(serverReport);
    (instoreApiClient.getOrdersCsv as jest.Mock).mockResolvedValue('Order ID,Total\no1,10.80');

    const report = await getService().getFullReport(1000, 2000);
    expect(instoreApiClient.getSalesReport).toHaveBeenCalledWith(1000, 2000);
    expect(orderRepository.findByDateRange).not.toHaveBeenCalled();
    expect(report.summary.totalOrders).toBe(5);

    const summary = await getService().getSalesSummary(1000, 2000);
    expect(summary.totalSales).toBe(99);

    const csv = await getService().exportOrdersCsv(1000, 2000);
    expect(csv).toContain('o1');

    const pur = await getService().getPurchasingTabReport(1000, 2000);
    expect(pur.available).toBe(false);
  });
});
