import { LoggerFactory } from '../../../shared/services/logger/LoggerFactory';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { CategoryRepository } from '../../catalogue/repositories/CategoryRepository';
import { ProductServiceFactory } from '../../catalogue/services/product/ProductServiceFactory';
import type { Product } from '../../catalogue/services/product/ProductServiceInterface';
import { fiscalRecordRepository } from '../../fiscal/repositories/FiscalRecordRepository';
import { dailyReportService, type ShiftData } from '../../hardware/services/printer/DailyReportService';
import { instoreApiConfig } from '../../multi-register/services/InstoreApiConfig';
import { getOrderItemRepository, type OrderItemRow } from '../../orders-sync/repositories/OrderItemRepository';
import { getOrderRepository, type OrderRow } from '../../orders-sync/repositories/OrderRepository';
import { instoreApiClient } from '../../platform-clients/services/clients/instoreapi/InstoreApiClient';
import { getReturnRepository, type ReturnRow } from '../../returns/repositories/ReturnRepository';
import { fetchUnitCostFallbackMap, loadInventoryReportData, loadPurchasingReportData } from './inventoryPurchaseReportService';
import { buildFinanceOpsReport } from './operationsReportService';
import { buildProductsReport } from './productReportService';
import {
  buildFinanceOpsTabCsv,
  buildInventoryTabCsv,
  buildOrdersCsv,
  buildProductsTabCsv,
  buildPurchasingTabCsv,
  buildSalesTabCsv,
} from './reportCsvExporter';
import { getPreviousPeriodRange, isSingleDayRange } from './reportDateRanges';
import type {
  CashierPerformance,
  FilterOption,
  FinanceOpsTabReport,
  InventoryTabReport,
  PaymentBreakdown,
  ProductsTabReport,
  PurchasingTabReport,
  RegisterPerformance,
  ReportFilters,
  ReportTabId,
  SalesByPeriod,
  SalesReport,
  SalesSummary,
  SalesTabReport,
} from './reportTypes';
import {
  buildExchangeOrderIdSet,
  computeByCashier,
  computeByDay,
  computeByHour,
  computeByRegister,
  computeExtendedSalesSummary,
  computePaymentBreakdown,
  computeSalesSummary,
  computeSummaryDeltas,
  normalizeOrders,
} from './salesReportAggregator';

export type { CashierPerformance, PaymentBreakdown, RegisterPerformance, SalesByPeriod, SalesReport, SalesSummary } from './reportTypes';

const categoryRepository = new CategoryRepository();

/**
 * ReportingService — read-only analytics orchestrator over local repositories
 * (orders, order_items, returns, catalogue, inventory, procurement, shifts,
 * fiscal Z-reports). Client registers delegate store-wide sales analytics and
 * CSV export to the Store API where supported.
 */
export class ReportingService {
  private static instance: ReportingService;
  private logger = LoggerFactory.getInstance().createLogger('ReportingService');

  private constructor() {}

  static getInstance(): ReportingService {
    if (!ReportingService.instance) {
      ReportingService.instance = new ReportingService();
    }
    return ReportingService.instance;
  }

  private async fetchOrders(from: number, to: number, cashierId?: string): Promise<OrderRow[]> {
    return getOrderRepository().findByDateRange(from, to, cashierId);
  }

  private async fetchReturnsSafe(from: number, to: number): Promise<ReturnRow[]> {
    try {
      return await getReturnRepository().findByDateRange(from, to);
    } catch (error) {
      this.logger.warn('Failed to load returns for report', {
        error: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  }

  private async fetchOrderItemsSafe(orderIds: string[]): Promise<OrderItemRow[]> {
    if (orderIds.length === 0) return [];
    try {
      return await getOrderItemRepository().findByOrderIds(orderIds);
    } catch (error) {
      this.logger.warn('Failed to load order items for report', {
        error: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  }

  private async fetchCatalogueSafe(platform: ECommercePlatform): Promise<{ products: Product[]; categoryNameById: Map<string, string> }> {
    let products: Product[] = [];
    const categoryNameById = new Map<string, string>();
    try {
      const result = await ProductServiceFactory.getInstance().getService(platform).getProducts({
        page: 1,
        limit: 1000,
        includeOutOfStock: true,
      });
      products = result.products;
    } catch (error) {
      this.logger.warn('Failed to load products for report', {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    if (!instoreApiConfig.isClient) {
      try {
        const categories = await categoryRepository.findAll();
        for (const cat of categories) {
          categoryNameById.set(cat.id, cat.name);
        }
      } catch (error) {
        this.logger.warn('Failed to load categories for report', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return { products, categoryNameById };
  }

  private async fetchShiftsSafe(): Promise<{ shifts: ShiftData[]; available: boolean }> {
    try {
      const shifts = await dailyReportService.getShiftHistory(100);
      return { shifts, available: true };
    } catch (error) {
      this.logger.warn('Failed to load shift history for report', {
        error: error instanceof Error ? error.message : String(error),
      });
      return { shifts: [], available: false };
    }
  }

  private async fetchZReportsSafe(from: number, to: number) {
    if (instoreApiConfig.isClient) {
      return { records: [], available: false };
    }
    try {
      const records = await fiscalRecordRepository.findZReportsByDateRange(from, to);
      return { records, available: true };
    } catch (error) {
      this.logger.warn('Failed to load fiscal z-reports for report', {
        error: error instanceof Error ? error.message : String(error),
      });
      return { records: [], available: false };
    }
  }

  private filterOrdersByRegister(orders: OrderRow[], registerId?: string): OrderRow[] {
    if (!registerId) return orders;
    return orders.filter(o => (o.register_id?.trim() || 'unknown') === registerId);
  }

  private extractFilterOptions(orders: OrderRow[]): { cashiers: FilterOption[]; registers: FilterOption[] } {
    const cashierMap = new Map<string, string>();
    const registerSet = new Set<string>();

    for (const o of orders) {
      if (o.status !== 'paid' && o.status !== 'synced') continue;
      const cid = o.cashier_id?.trim() || 'unknown';
      const cname = o.cashier_name?.trim() || 'Unknown';
      const existing = cashierMap.get(cid);
      if (!existing || (existing === 'Unknown' && cname !== 'Unknown')) {
        cashierMap.set(cid, cname);
      }
      if (o.register_id?.trim()) {
        registerSet.add(o.register_id.trim());
      }
    }

    return {
      cashiers: Array.from(cashierMap.entries())
        .map(([id, label]) => ({ id, label }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      registers: Array.from(registerSet)
        .sort()
        .map(id => ({ id, label: id })),
    };
  }

  private async fetchNormalizedLocal(
    from: number,
    to: number,
    filters: ReportFilters = {}
  ): Promise<{
    orders: OrderRow[];
    metrics: ReturnType<typeof normalizeOrders>;
    refundReferenceMetrics: ReturnType<typeof normalizeOrders>;
    returns: ReturnRow[];
    orderItems: OrderItemRow[];
    filterOptions: { cashiers: FilterOption[]; registers: FilterOption[] };
  }> {
    const currencyCode = filters.currencyCode ?? 'GBP';
    const [rawOrders, returns] = await Promise.all([this.fetchOrders(from, to), this.fetchReturnsSafe(from, to)]);
    const filterOptions = this.extractFilterOptions(rawOrders);

    let scopedOrders = rawOrders;
    if (filters.cashierId) {
      scopedOrders = scopedOrders.filter(o => (o.cashier_id?.trim() || 'unknown') === filters.cashierId);
    }
    scopedOrders = this.filterOrdersByRegister(scopedOrders, filters.registerId);

    const exchangeOrderIds = buildExchangeOrderIdSet(returns);
    const metrics = normalizeOrders(scopedOrders, exchangeOrderIds, currencyCode);
    const scopedOrderIds = new Set(metrics.map(m => m.order.id));
    const scopedReturns =
      filters.cashierId || filters.registerId
        ? returns.filter(r => scopedOrderIds.has(r.order_id) || (filters.cashierId && r.processed_by === filters.cashierId))
        : returns;

    // Load original orders for refunds whose sale occurred outside [from, to],
    // and follow store_credit.transactionId chains (for refunded exchange items)
    // so they are attributed to the original payment method(s) on the refund day.
    const knownOrderIds = new Set(metrics.map(m => m.order.id));
    const queue = Array.from(
      new Set(scopedReturns.filter(r => !r.exchange_order_id && !knownOrderIds.has(r.order_id)).map(r => r.order_id))
    );
    const fetchedIds = new Set(knownOrderIds);
    const missingOrders: OrderRow[] = [];
    if (queue.length > 0) {
      const orderRepo = getOrderRepository();
      while (queue.length > 0) {
        const orderId = queue.shift()!;
        if (fetchedIds.has(orderId)) continue;
        fetchedIds.add(orderId);
        try {
          const found = await orderRepo.findById(orderId);
          if (!found) continue;
          missingOrders.push(found);
          if (found.payments_json) {
            try {
              const parsed: unknown = JSON.parse(found.payments_json);
              if (Array.isArray(parsed)) {
                for (const line of parsed) {
                  if (
                    typeof line === 'object' &&
                    line !== null &&
                    (line as { method?: unknown }).method === 'store_credit' &&
                    typeof (line as { transactionId?: unknown }).transactionId === 'string'
                  ) {
                    const originId = (line as { transactionId: string }).transactionId;
                    if (!fetchedIds.has(originId)) {
                      queue.push(originId);
                    }
                  }
                }
              }
            } catch {
              // ignore malformed payments_json
            }
          }
        } catch (error) {
          this.logger.warn('Failed to load original order for cross-day refund', {
            orderId,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }
    const refundReferenceMetrics = normalizeOrders(missingOrders, exchangeOrderIds, currencyCode);

    const orderItems = await this.fetchOrderItemsSafe(metrics.map(m => m.order.id));

    return { orders: scopedOrders, metrics, refundReferenceMetrics, returns: scopedReturns, orderItems, filterOptions };
  }

  // ── Legacy-compatible public API ────────────────────────────────────────

  async getFullReport(from: number, to: number, currencyCode: string = 'GBP'): Promise<SalesReport> {
    if (instoreApiConfig.isClient) {
      return instoreApiClient.getSalesReport(from, to);
    }
    const { metrics, refundReferenceMetrics, returns } = await this.fetchNormalizedLocal(from, to, { currencyCode });
    return {
      summary: computeSalesSummary(metrics, currencyCode),
      salesByHour: computeByHour(metrics, currencyCode),
      salesByDay: computeByDay(metrics, currencyCode),
      cashierPerformance: computeByCashier(metrics, returns, currencyCode),
      paymentBreakdown: computePaymentBreakdown(metrics, returns, currencyCode, refundReferenceMetrics),
      salesByRegister: computeByRegister(metrics, currencyCode),
    };
  }

  async getSalesSummary(from: number, to: number, currencyCode: string = 'GBP'): Promise<SalesSummary> {
    if (instoreApiConfig.isClient) {
      return (await instoreApiClient.getSalesReport(from, to)).summary;
    }
    const { metrics } = await this.fetchNormalizedLocal(from, to, { currencyCode });
    return computeSalesSummary(metrics, currencyCode);
  }

  async getSalesByHour(dayStart: number, dayEnd: number, currencyCode: string = 'GBP'): Promise<SalesByPeriod[]> {
    if (instoreApiConfig.isClient) {
      return (await instoreApiClient.getSalesReport(dayStart, dayEnd)).salesByHour;
    }
    const { metrics } = await this.fetchNormalizedLocal(dayStart, dayEnd, { currencyCode });
    return computeByHour(metrics, currencyCode);
  }

  async getSalesByDay(from: number, to: number, currencyCode: string = 'GBP'): Promise<SalesByPeriod[]> {
    if (instoreApiConfig.isClient) {
      return (await instoreApiClient.getSalesReport(from, to)).salesByDay;
    }
    const { metrics } = await this.fetchNormalizedLocal(from, to, { currencyCode });
    return computeByDay(metrics, currencyCode);
  }

  async getCashierPerformance(from: number, to: number, currencyCode: string = 'GBP'): Promise<CashierPerformance[]> {
    if (instoreApiConfig.isClient) {
      return (await instoreApiClient.getSalesReport(from, to)).cashierPerformance;
    }
    const { metrics, returns } = await this.fetchNormalizedLocal(from, to, { currencyCode });
    return computeByCashier(metrics, returns, currencyCode);
  }

  async getPaymentBreakdown(from: number, to: number, currencyCode: string = 'GBP'): Promise<PaymentBreakdown[]> {
    if (instoreApiConfig.isClient) {
      return (await instoreApiClient.getSalesReport(from, to)).paymentBreakdown;
    }
    const { metrics, refundReferenceMetrics, returns } = await this.fetchNormalizedLocal(from, to, { currencyCode });
    return computePaymentBreakdown(metrics, returns, currencyCode, refundReferenceMetrics);
  }

  async getSalesByRegister(from: number, to: number, currencyCode: string = 'GBP'): Promise<RegisterPerformance[]> {
    if (instoreApiConfig.isClient) {
      return (await instoreApiClient.getSalesReport(from, to)).salesByRegister;
    }
    const { metrics } = await this.fetchNormalizedLocal(from, to, { currencyCode });
    return computeByRegister(metrics, currencyCode);
  }

  async exportOrdersCsv(from: number, to: number, currencyCode: string = 'GBP'): Promise<string> {
    if (instoreApiConfig.isClient) {
      return instoreApiClient.getOrdersCsv(from, to);
    }
    const orders = await this.fetchOrders(from, to);
    return buildOrdersCsv(orders, currencyCode);
  }

  // ── Phase 2 multi-domain tab API ────────────────────────────────────────

  async getSalesTabReport(from: number, to: number, filters: ReportFilters = {}): Promise<SalesTabReport> {
    const currencyCode = filters.currencyCode ?? 'GBP';
    const singleDay = isSingleDayRange(from, to);

    if (instoreApiConfig.isClient) {
      const serverReport = await instoreApiClient.getSalesReport(from, to, filters.registerId);
      const summary = {
        ...serverReport.summary,
        grossSales: serverReport.summary.totalSales,
        totalRefunds: 0,
        refundCount: 0,
        netRevenueAfterRefunds: serverReport.summary.netSales,
        itemsSold: 0,
        exchangeOrderCount: 0,
        exchangeCreditApplied: 0,
        exchangeTopUpTotal: 0,
        storeCreditSales: 0,
      };
      return {
        summary,
        previousSummary: null,
        deltas: null,
        salesByHour: serverReport.salesByHour,
        salesByDay: serverReport.salesByDay,
        paymentBreakdown: serverReport.paymentBreakdown,
        cashierPerformance: serverReport.cashierPerformance,
        salesByRegister: serverReport.salesByRegister,
        filterOptions: {
          cashiers: serverReport.cashierPerformance.map(c => ({ id: c.cashierId, label: c.cashierName })),
          registers: serverReport.salesByRegister.map(r => ({ id: r.registerId, label: r.registerId })),
        },
        sourceMode: 'server',
        isSingleDay: singleDay,
        notice: 'Store-wide summary from primary register; refunds and item counts require local SQLite access.',
      };
    }

    const current = await this.fetchNormalizedLocal(from, to, filters);
    const summary = computeExtendedSalesSummary(current.metrics, current.returns, current.orderItems, currencyCode);

    let previousSummary = null;
    let deltas = null;
    if (filters.comparePrevious) {
      const prevRange = getPreviousPeriodRange(from, to);
      const prev = await this.fetchNormalizedLocal(prevRange.from, prevRange.to, filters);
      previousSummary = computeExtendedSalesSummary(prev.metrics, prev.returns, prev.orderItems, currencyCode);
      deltas = computeSummaryDeltas(summary, previousSummary);
    }

    return {
      summary,
      previousSummary,
      deltas,
      salesByHour: computeByHour(current.metrics, currencyCode),
      salesByDay: computeByDay(current.metrics, currencyCode, { from, to }),
      paymentBreakdown: computePaymentBreakdown(current.metrics, current.returns, currencyCode, current.refundReferenceMetrics),
      cashierPerformance: computeByCashier(current.metrics, current.returns, currencyCode),
      salesByRegister: computeByRegister(current.metrics, currencyCode),
      filterOptions: current.filterOptions,
      sourceMode: 'local',
      isSingleDay: singleDay,
    };
  }

  async getProductsTabReport(from: number, to: number, filters: ReportFilters = {}): Promise<ProductsTabReport> {
    if (instoreApiConfig.isClient) {
      return {
        available: false,
        unavailableReason: 'Product and category breakdowns are computed on the primary register.',
        totalUnitsSold: 0,
        totalProductRevenue: 0,
        uniqueProductsSold: 0,
        costCoveragePct: 0,
        topSellers: [],
        slowMovers: [],
        categoryBreakdown: [],
      };
    }
    const currencyCode = filters.currencyCode ?? 'GBP';
    const platform = (filters.platform as ECommercePlatform | undefined) ?? ECommercePlatform.OFFLINE;
    const [{ metrics, orderItems }, { products, categoryNameById }, fallbackUnitCostMap] = await Promise.all([
      this.fetchNormalizedLocal(from, to, filters),
      this.fetchCatalogueSafe(platform),
      fetchUnitCostFallbackMap(),
    ]);

    return buildProductsReport({
      metrics,
      orderItems,
      products,
      categoryNameById,
      currencyCode,
      fallbackUnitCostMap,
    });
  }

  async getInventoryTabReport(from?: number, to?: number, filters: ReportFilters = {}): Promise<InventoryTabReport> {
    const platform = (filters.platform as ECommercePlatform | undefined) ?? ECommercePlatform.OFFLINE;
    return loadInventoryReportData(platform, from, to);
  }

  async getPurchasingTabReport(from: number, to: number, filters: ReportFilters = {}): Promise<PurchasingTabReport> {
    const currencyCode = filters.currencyCode ?? 'GBP';
    return loadPurchasingReportData(from, to, currencyCode);
  }

  async getFinanceOpsTabReport(from: number, to: number, filters: ReportFilters = {}): Promise<FinanceOpsTabReport> {
    if (instoreApiConfig.isClient) {
      const serverReport = await instoreApiClient.getSalesReport(from, to, filters.registerId);
      const { shifts, available: shiftsAvailable } = await this.fetchShiftsSafe();
      return {
        available: true,
        paymentBreakdown: serverReport.paymentBreakdown,
        taxBreakdown: [],
        totalTaxCollected: serverReport.summary.totalTax,
        estimatedTaxOrderCount: 0,
        profit: {
          available: false,
          unavailableReason: 'COGS and margin analysis run on the primary register.',
          revenueExTax: serverReport.summary.netSales,
          refundsExTax: 0,
          netRevenueExTax: serverReport.summary.netSales,
          cogs: 0,
          grossProfit: 0,
          grossMarginPct: null,
          unitsWithCost: 0,
          totalUnits: 0,
          costCoveragePct: 0,
          isComplete: false,
          costSourceNote: 'none',
        },
        cashierPerformance: serverReport.cashierPerformance,
        returnsAndExchanges: {
          totalReturns: 0,
          completedCount: 0,
          pendingCount: 0,
          rejectedCount: 0,
          refundedAmount: 0,
          restockedUnits: 0,
          reasons: [],
          exchangeCount: 0,
          exchangeReplacementValue: 0,
          exchangeCreditApplied: 0,
          exchangeNetTopUp: 0,
        },
        discounts: {
          discountedOrderCount: 0,
          totalDiscountAmount: serverReport.summary.totalDiscount,
          effectiveDiscountPct: 0,
          byCode: [],
        },
        shifts: {
          shiftsAvailable,
          zReportsAvailable: false,
          shifts: shifts.map(s => ({
            id: s.id,
            cashierName: s.cashierName,
            registerId: s.registerId,
            startTime: s.startTime.getTime(),
            endTime: s.endTime ? s.endTime.getTime() : null,
            openingCash: s.openingCash,
            closingCash: s.closingCash,
            variance: null,
            status: s.status,
          })),
          zReports: [],
        },
        notice: 'Showing store-wide sales totals from primary register. Tax lines, returns, and COGS require local SQLite access.',
      };
    }

    const currencyCode = filters.currencyCode ?? 'GBP';
    const platform = (filters.platform as ECommercePlatform | undefined) ?? ECommercePlatform.OFFLINE;
    const [{ metrics, refundReferenceMetrics, returns, orderItems }, { products }, fallbackUnitCostMap, shiftsData, zData] =
      await Promise.all([
        this.fetchNormalizedLocal(from, to, filters),
        this.fetchCatalogueSafe(platform),
        fetchUnitCostFallbackMap(),
        this.fetchShiftsSafe(),
        this.fetchZReportsSafe(from, to),
      ]);

    return buildFinanceOpsReport({
      metrics,
      orderItems,
      returns,
      products,
      shifts: shiftsData.shifts,
      zRecords: zData.records,
      rangeFrom: from,
      rangeTo: to,
      currencyCode,
      shiftsAvailable: shiftsData.available,
      zReportsAvailable: zData.available,
      fallbackUnitCostMap,
      refundReferenceMetrics,
    });
  }

  async exportReportTabCsv(tab: ReportTabId, from: number, to: number, filters: ReportFilters = {}): Promise<string> {
    const currencyCode = filters.currencyCode ?? 'GBP';
    switch (tab) {
      case 'sales': {
        const report = await this.getSalesTabReport(from, to, filters);
        return buildSalesTabCsv(report, currencyCode);
      }
      case 'products': {
        const report = await this.getProductsTabReport(from, to, filters);
        return buildProductsTabCsv(report, currencyCode);
      }
      case 'inventory': {
        const report = await this.getInventoryTabReport(from, to, filters);
        return buildInventoryTabCsv(report, currencyCode);
      }
      case 'purchasing': {
        const report = await this.getPurchasingTabReport(from, to, filters);
        return buildPurchasingTabCsv(report, currencyCode);
      }
      case 'finance': {
        const report = await this.getFinanceOpsTabReport(from, to, filters);
        return buildFinanceOpsTabCsv(report, currencyCode);
      }
    }
  }
}

export const reportingService = ReportingService.getInstance();
