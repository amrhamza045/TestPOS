import React, { act } from 'react';
import { createRoot } from 'test-renderer';
import { useReporting } from './useReporting';
import { reportingService } from '../services/ReportingService';

jest.mock('../../../shared/hooks/useLogger', () => ({
  useLogger: () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
}));

jest.mock('../services/ReportingService', () => ({
  reportingService: {
    getFullReport: jest.fn(),
    getSalesTabReport: jest.fn(),
    getProductsTabReport: jest.fn(),
    getInventoryTabReport: jest.fn(),
    getPurchasingTabReport: jest.fn(),
    getFinanceOpsTabReport: jest.fn(),
    exportOrdersCsv: jest.fn(),
    exportReportTabCsv: jest.fn(),
  },
}));

const mockRequestApproval = jest.fn(async () => true);
jest.mock('../../authentication/hooks/useManagerApproval', () => ({
  useManagerApproval: () => ({ requestApproval: mockRequestApproval }),
}));

const mockReport = {
  summary: { totalSales: 100, totalOrders: 2, totalTax: 8, totalDiscount: 0, netSales: 92, averageOrderValue: 50 },
  salesByHour: [{ label: '09:00', totalSales: 50, orderCount: 1 }],
  salesByDay: [{ label: '2026-10-17', totalSales: 100, orderCount: 2 }],
  cashierPerformance: [{ cashierId: 'u1', cashierName: 'Alice', orderCount: 2, totalSales: 100, averageOrderValue: 50 }],
  paymentBreakdown: [{ method: 'cash', count: 2, total: 100, percentage: 100 }],
  salesByRegister: [{ registerId: 'pos-1', orderCount: 2, totalSales: 100 }],
};

function mountHook() {
  let latest: ReturnType<typeof useReporting> | null = null;
  function Harness() {
    latest = useReporting();
    return null;
  }
  act(() => {
    createRoot().render(React.createElement(Harness));
  });
  return { get: () => latest! };
}

describe('useReporting', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (reportingService.getFullReport as jest.Mock).mockResolvedValue(mockReport);
  });

  it('loads the full report in a single service call', async () => {
    const { get } = mountHook();
    await act(async () => {
      await get().loadReport(1000, 2000);
    });
    expect(reportingService.getFullReport).toHaveBeenCalledWith(1000, 2000);
    expect(get().summary).toEqual(mockReport.summary);
    expect(get().salesByRegister).toHaveLength(1);
    expect(get().error).toBeNull();
  });

  it('loads tab report and gates tab CSV export on report:export', async () => {
    (reportingService.getSalesTabReport as jest.Mock).mockResolvedValue({
      ...mockReport,
      summary: {
        ...mockReport.summary,
        grossSales: 100,
        totalRefunds: 0,
        refundCount: 0,
        netRevenueAfterRefunds: 92,
        itemsSold: 2,
        exchangeOrderCount: 0,
        exchangeCreditApplied: 0,
        exchangeTopUpTotal: 0,
        storeCreditSales: 0,
      },
      previousSummary: null,
      deltas: null,
      filterOptions: { cashiers: [], registers: [] },
      sourceMode: 'local',
      isSingleDay: true,
    });
    (reportingService.exportReportTabCsv as jest.Mock).mockResolvedValue('Section,Label\nSummary,Gross');

    const { get } = mountHook();
    await act(async () => {
      await get().loadTabReport('sales', 1000, 2000, { currencyCode: 'GBP' });
    });
    expect(get().salesTabReport?.summary.itemsSold).toBe(2);

    const csv = await get().exportTabCsv('sales', 1000, 2000, { currencyCode: 'GBP' });
    expect(csv).toContain('Summary');
    expect(mockRequestApproval).toHaveBeenCalledWith('report:export');
  });

  it('refuses CSV export when report:export approval is denied', async () => {
    mockRequestApproval.mockResolvedValueOnce(false);
    const { get } = mountHook();
    await expect(get().exportCsv(1000, 2000)).rejects.toThrow('Permission denied: report:export');
    expect(reportingService.exportOrdersCsv).not.toHaveBeenCalled();
  });

  it('sets error state when the report fails to load', async () => {
    (reportingService.getFullReport as jest.Mock).mockRejectedValue(new Error('offline'));
    const { get } = mountHook();
    await act(async () => {
      await get().loadReport(1000, 2000);
    });
    expect(get().error).toBe('Failed to load report data.');
    expect(get().isLoading).toBe(false);
  });
});
