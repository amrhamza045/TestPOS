import React from 'react';
import { Share } from 'react-native';
import { lightColors } from '../../../shared/utils/theme';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import ReportingScreen from './ReportingScreen';

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: lightColors }),
}));

jest.mock('../../../shared/hooks/useResponsive', () => ({
  useResponsive: () => ({
    width: 1280,
    height: 800,
    isMobile: false,
    isTablet: false,
    isDesktop: true,
    isWide: false,
    isTabletOrDesktop: true,
    deviceSize: 'desktop',
  }),
}));

const LABELS: Record<string, string> = {
  'reporting.tabs.sales': 'Sales',
  'reporting.tabs.products': 'Products',
  'reporting.tabs.inventory': 'Inventory',
  'reporting.tabs.purchasing': 'Purchasing',
  'reporting.tabs.finance': 'Finance & Ops',
  'reporting.ranges.today': 'Today',
  'reporting.ranges.yesterday': 'Yesterday',
  'reporting.ranges.last7Days': '7 Days',
  'reporting.ranges.last30Days': '30 Days',
  'reporting.ranges.thisMonth': 'This Month',
  'reporting.ranges.lastMonth': 'Last Month',
  'reporting.ranges.custom': 'Custom',
  'reporting.filters.compare': 'Compare',
  'reporting.export.csv': 'CSV',
  'reporting.kpi.totalSales': 'Total Sales',
  'reporting.kpi.netSales': 'Net Sales',
  'reporting.kpi.orders': 'Orders',
  'reporting.kpi.avgOrder': 'Avg Order',
  'reporting.kpi.itemsSold': 'Items Sold',
  'reporting.kpi.refunds': 'Refunds',
  'reporting.kpi.discounts': 'Discounts',
  'reporting.kpi.tax': 'Tax',
  'reporting.kpi.exTax': 'Ex-tax',
  'reporting.kpi.netAfterRefunds': 'Net after refunds',
  'reporting.sales.trendHourly': 'Sales by Hour',
  'reporting.sales.payments': 'Payment Methods',
  'reporting.sales.cashiers': 'Cashier Performance',
  'reporting.sales.registers': 'Registers',
  'reporting.labels.ordersShort': 'orders',
  'reporting.labels.avg': 'avg',
  'reporting.unavailable.title': 'Unavailable',
  'reporting.unavailable.inventory': 'Inventory unavailable',
};

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (key: string) => LABELS[key] ?? key }),
}));

jest.mock('../../platform-clients/hooks/useCurrency', () => ({
  useCurrency: () => ({ code: 'GBP', symbol: '£' }),
}));

jest.mock('../../platform-clients/hooks/useEcommerceSettings', () => ({
  useEcommerceSettings: () => ({ currentPlatform: 'offline' }),
}));

const mockLoadTabReport = jest.fn();
const mockExportTabCsv = jest.fn().mockResolvedValue('Section,Label\nSummary,Gross');

jest.mock('../hooks/useReporting', () => ({
  useReporting: () => ({
    summary: null,
    salesByHour: [],
    salesByDay: [],
    cashierPerformance: [],
    paymentBreakdown: [],
    salesByRegister: [],
    salesTabReport: {
      summary: {
        totalSales: 320,
        grossSales: 320,
        totalOrders: 8,
        averageOrderValue: 40,
        totalTax: 53.33,
        totalDiscount: 12,
        netSales: 266.67,
        totalRefunds: 0,
        refundCount: 0,
        netRevenueAfterRefunds: 266.67,
        itemsSold: 14,
        exchangeOrderCount: 0,
        exchangeCreditApplied: 0,
        exchangeTopUpTotal: 0,
        storeCreditSales: 0,
      },
      previousSummary: null,
      deltas: {
        totalSalesPct: 12.5,
        netSalesPct: 10,
        totalOrdersPct: 0,
        averageOrderValuePct: 5,
        totalTaxPct: 10,
        totalDiscountPct: null,
        totalRefundsPct: null,
        itemsSoldPct: 20,
      },
      salesByHour: [{ label: '10:00', totalSales: 120, orderCount: 3 }],
      salesByDay: [],
      cashierPerformance: [{ cashierId: 'u1', cashierName: 'Alice', orderCount: 8, totalSales: 320, averageOrderValue: 40 }],
      paymentBreakdown: [{ method: 'card', count: 8, total: 320, percentage: 100 }],
      salesByRegister: [{ registerId: 'pos-1', orderCount: 8, totalSales: 320 }],
      filterOptions: { cashiers: [], registers: [] },
      sourceMode: 'local',
      isSingleDay: true,
    },
    productsTabReport: null,
    inventoryTabReport: {
      available: false,
      unavailableReason: 'No local inventory cache',
      totalSkus: 0,
      totalUnits: 0,
      totalRetailValue: 0,
      totalCostValue: 0,
      missingCostCount: 0,
      costCoveragePct: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      reorderAlertCount: 0,
      byCategory: [],
      lowStockItems: [],
      outOfStockItems: [],
      reorderAlerts: [],
      movementsAvailable: false,
      movementSummary: [],
      recentMovements: [],
      movementTotalCount: 0,
    },
    purchasingTabReport: null,
    financeOpsTabReport: null,
    isLoading: false,
    error: null,
    loadReport: jest.fn(),
    loadHourlyReport: jest.fn(),
    loadTabReport: mockLoadTabReport,
    exportCsv: jest.fn(),
    exportTabCsv: mockExportTabCsv,
  }),
}));

describe('ReportingScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders Sales KPIs, deltas, cashier performance, registers, and exports CSV via Share', async () => {
    const tree = await renderUi(<ReportingScreen />);
    expect(hasText(tree, '£320.00')).toBe(true);
    expect(hasText(tree, '£266.67')).toBe(true);
    expect(hasText(tree, '+12.5%')).toBe(true);
    expect(hasText(tree, 'Alice')).toBe(true);
    expect(hasText(tree, 'pos-1')).toBe(true);

    await pressByText(tree, 'CSV');
    expect(mockExportTabCsv).toHaveBeenCalled();
    expect(Share.share).toHaveBeenCalledWith(expect.objectContaining({ message: 'Section,Label\nSummary,Gross' }));
  });

  it('switches tabs and shows honest unavailable state when inventory data is unavailable', async () => {
    const tree = await renderUi(<ReportingScreen />);
    await pressByText(tree, 'Inventory');
    expect(mockLoadTabReport).toHaveBeenCalledWith('inventory', expect.any(Number), expect.any(Number), expect.any(Object));
    expect(hasText(tree, 'No local inventory cache')).toBe(true);
  });
});
