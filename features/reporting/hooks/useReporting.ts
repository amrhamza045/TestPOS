import { useCallback, useState } from 'react';
import { useLogger } from '../../../shared/hooks/useLogger';
import { useManagerApproval } from '../../authentication/hooks/useManagerApproval';
import { reportingService } from '../services/ReportingService';
import type {
  CashierPerformance,
  FinanceOpsTabReport,
  InventoryTabReport,
  PaymentBreakdown,
  ProductsTabReport,
  PurchasingTabReport,
  RegisterPerformance,
  ReportFilters,
  ReportTabId,
  SalesByPeriod,
  SalesSummary,
  SalesTabReport,
} from '../services/reportTypes';

interface UseReportingResult {
  // Legacy fields kept for backwards compatibility
  summary: SalesSummary | null;
  salesByHour: SalesByPeriod[];
  salesByDay: SalesByPeriod[];
  cashierPerformance: CashierPerformance[];
  paymentBreakdown: PaymentBreakdown[];
  salesByRegister: RegisterPerformance[];

  // Phase 2 multi-domain tab reports
  salesTabReport: SalesTabReport | null;
  productsTabReport: ProductsTabReport | null;
  inventoryTabReport: InventoryTabReport | null;
  purchasingTabReport: PurchasingTabReport | null;
  financeOpsTabReport: FinanceOpsTabReport | null;

  isLoading: boolean;
  error: string | null;

  loadReport: (from: number, to: number) => Promise<void>;
  loadHourlyReport: (dayStart: number, dayEnd: number) => Promise<void>;
  loadTabReport: (tab: ReportTabId, from: number, to: number, filters?: ReportFilters) => Promise<void>;
  exportCsv: (from: number, to: number, currencyCode?: string) => Promise<string>;
  exportTabCsv: (tab: ReportTabId, from: number, to: number, filters?: ReportFilters) => Promise<string>;
}

export const useReporting = (): UseReportingResult => {
  const logger = useLogger('useReporting');
  const { requestApproval } = useManagerApproval();

  const [summary, setSummary] = useState<SalesSummary | null>(null);
  const [salesByHour, setSalesByHour] = useState<SalesByPeriod[]>([]);
  const [salesByDay, setSalesByDay] = useState<SalesByPeriod[]>([]);
  const [cashierPerformance, setCashierPerformance] = useState<CashierPerformance[]>([]);
  const [paymentBreakdown, setPaymentBreakdown] = useState<PaymentBreakdown[]>([]);
  const [salesByRegister, setSalesByRegister] = useState<RegisterPerformance[]>([]);

  const [salesTabReport, setSalesTabReport] = useState<SalesTabReport | null>(null);
  const [productsTabReport, setProductsTabReport] = useState<ProductsTabReport | null>(null);
  const [inventoryTabReport, setInventoryTabReport] = useState<InventoryTabReport | null>(null);
  const [purchasingTabReport, setPurchasingTabReport] = useState<PurchasingTabReport | null>(null);
  const [financeOpsTabReport, setFinanceOpsTabReport] = useState<FinanceOpsTabReport | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyReport = useCallback(
    async (from: number, to: number) => {
      setIsLoading(true);
      setError(null);
      try {
        const report = await reportingService.getFullReport(from, to);
        setSummary(report.summary);
        setSalesByHour(report.salesByHour);
        setSalesByDay(report.salesByDay);
        setCashierPerformance(report.cashierPerformance);
        setPaymentBreakdown(report.paymentBreakdown);
        setSalesByRegister(report.salesByRegister);
      } catch (err) {
        logger.error({ message: 'Failed to load sales report' }, err instanceof Error ? err : new Error(String(err)));
        setError('Failed to load report data.');
      } finally {
        setIsLoading(false);
      }
    },
    [logger]
  );

  const loadReport = useCallback((from: number, to: number) => applyReport(from, to), [applyReport]);

  const loadHourlyReport = useCallback((dayStart: number, dayEnd: number) => applyReport(dayStart, dayEnd), [applyReport]);

  const loadTabReport = useCallback(
    async (tab: ReportTabId, from: number, to: number, filters: ReportFilters = {}) => {
      setIsLoading(true);
      setError(null);
      try {
        switch (tab) {
          case 'sales': {
            const report = await reportingService.getSalesTabReport(from, to, filters);
            setSalesTabReport(report);
            setSummary(report.summary);
            setSalesByHour(report.salesByHour);
            setSalesByDay(report.salesByDay);
            setCashierPerformance(report.cashierPerformance);
            setPaymentBreakdown(report.paymentBreakdown);
            setSalesByRegister(report.salesByRegister);
            break;
          }
          case 'products': {
            setProductsTabReport(await reportingService.getProductsTabReport(from, to, filters));
            break;
          }
          case 'inventory': {
            setInventoryTabReport(await reportingService.getInventoryTabReport(from, to, filters));
            break;
          }
          case 'purchasing': {
            setPurchasingTabReport(await reportingService.getPurchasingTabReport(from, to, filters));
            break;
          }
          case 'finance': {
            setFinanceOpsTabReport(await reportingService.getFinanceOpsTabReport(from, to, filters));
            break;
          }
        }
      } catch (err) {
        logger.error({ message: `Failed to load ${tab} report` }, err instanceof Error ? err : new Error(String(err)));
        setError('reporting.errors.loadFailed');
      } finally {
        setIsLoading(false);
      }
    },
    [logger]
  );

  const exportCsv = useCallback(
    async (from: number, to: number, currencyCode?: string): Promise<string> => {
      const approved = await requestApproval('report:export');
      if (!approved) {
        throw new Error('Permission denied: report:export');
      }
      return reportingService.exportOrdersCsv(from, to, currencyCode);
    },
    [requestApproval]
  );

  const exportTabCsv = useCallback(
    async (tab: ReportTabId, from: number, to: number, filters: ReportFilters = {}): Promise<string> => {
      const approved = await requestApproval('report:export');
      if (!approved) {
        throw new Error('Permission denied: report:export');
      }
      return reportingService.exportReportTabCsv(tab, from, to, filters);
    },
    [requestApproval]
  );

  return {
    summary,
    salesByHour,
    salesByDay,
    cashierPerformance,
    paymentBreakdown,
    salesByRegister,
    salesTabReport,
    productsTabReport,
    inventoryTabReport,
    purchasingTabReport,
    financeOpsTabReport,
    isLoading,
    error,
    loadReport,
    loadHourlyReport,
    loadTabReport,
    exportCsv,
    exportTabCsv,
  };
};
