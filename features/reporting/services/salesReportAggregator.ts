import { LoggerFactory } from '../../../shared/services/logger/LoggerFactory';
import { COUNTED_RETURN_STATUSES } from '../../returns/services/refunds/returnValidation';
import type { OrderItemRow } from '../../orders-sync/repositories/OrderItemRepository';
import type { OrderRow } from '../../orders-sync/repositories/OrderRepository';
import type { ReturnRow } from '../../returns/repositories/ReturnRepository';
import { localDayKey, listDaysInRange } from './reportDateRanges';
import { divideMinorUnits, fromMinorUnits, percentDelta, safePercent, toMinorUnits } from './reportMoney';
import type {
  CashierPerformance,
  ExtendedSalesSummary,
  PaymentBreakdown,
  RegisterPerformance,
  SalesByPeriod,
  SalesSummary,
  SummaryDeltas,
} from './reportTypes';

const logger = LoggerFactory.getInstance().createLogger('salesReportAggregator');

export interface PaymentLine {
  method?: string;
  amount?: number;
  transactionId?: string;
  /** Set on lines paid with an owner-defined method. */
  customMethodName?: string;
}

/** Report key for an owner-defined method. The name keeps its case. */
export function customReportMethod(name: string): string {
  return `custom:${name.trim()}`;
}

/** Text shown for a report method key. */
export function reportMethodLabel(method: string): string {
  return method.startsWith('custom:') ? method.slice('custom:'.length) : method.replace(/_/g, ' ');
}

export interface NormalizedOrderMetrics {
  order: OrderRow;
  isExchangeOrder: boolean;
  totalMinor: number;
  storeCreditMinor: number;
  netCollectedMinor: number;
  proratedTaxMinor: number;
  proratedDiscountMinor: number;
  paymentLines: Array<{ method: string; minor: number; transactionId?: string }>;
  countsAsOrder: boolean;
}

export function isReportableOrder(order: OrderRow): boolean {
  return order.status === 'paid' || order.status === 'synced';
}

export function normalizePaymentMethod(method: string | null | undefined): string {
  const cleaned = (method ?? '').trim().toLowerCase();
  return cleaned || 'unknown';
}

export function parsePaymentLines(order: OrderRow): PaymentLine[] {
  if (!order.payments_json) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(order.payments_json);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(
      (line): line is PaymentLine => typeof line === 'object' && line !== null && typeof (line as PaymentLine).amount === 'number'
    );
  } catch (error) {
    logger.warn('Failed to parse payments_json for report', { orderId: order.id, error });
    return [];
  }
}

/** Collect order IDs that are linked as replacement orders in returns.exchange_order_id. */
export function buildExchangeOrderIdSet(returns: ReturnRow[]): Set<string> {
  const ids = new Set<string>();
  for (const row of returns) {
    if (row.exchange_order_id) {
      ids.add(row.exchange_order_id);
    }
  }
  return ids;
}

/**
 * Filter returns to statuses that represent real refunds/reservations.
 * Excludes rejected returns.
 */
export function filterCountedReturns(returns: ReturnRow[]): ReturnRow[] {
  return returns.filter(row => COUNTED_RETURN_STATUSES.has(row.status));
}

/**
 * Filter returns to actual monetary refunds (excludes rejected returns and
 * exchange return legs linked to a replacement order via exchange_order_id).
 */
export function filterRefundReturns(returns: ReturnRow[]): ReturnRow[] {
  return filterCountedReturns(returns).filter(row => !row.exchange_order_id);
}

export interface ExchangeCashRefundEntry {
  exchangeOrderId: string;
  originalOrderId: string;
  processedBy: string | null;
  refundMinor: number;
}

/**
 * For cheaper exchanges (return credit > replacement order credit applied),
 * compute the cash difference refunded back to the customer.
 * Even exchanges (100 -> 100) and upgrades (100 -> 120) yield 0.
 */
export function computeExchangeCashRefunds(
  metrics: NormalizedOrderMetrics[],
  returns: ReturnRow[],
  currencyCode: string = 'GBP'
): ExchangeCashRefundEntry[] {
  const orderById = new Map<string, NormalizedOrderMetrics>();
  for (const m of metrics) {
    orderById.set(m.order.id, m);
  }

  const byExchange = new Map<string, { originalOrderId: string; processedBy: string | null; returnedMinor: number }>();
  for (const ret of filterCountedReturns(returns)) {
    if (!ret.exchange_order_id) continue;
    const existing = byExchange.get(ret.exchange_order_id);
    const minor = toMinorUnits(ret.refund_amount, currencyCode);
    if (existing) {
      existing.returnedMinor += minor;
    } else {
      byExchange.set(ret.exchange_order_id, {
        originalOrderId: ret.order_id,
        processedBy: ret.processed_by,
        returnedMinor: minor,
      });
    }
  }

  const result: ExchangeCashRefundEntry[] = [];
  for (const [exchangeOrderId, info] of byExchange.entries()) {
    const exchOrder = orderById.get(exchangeOrderId);
    if (!exchOrder) continue;
    const consumedMinor = Math.min(exchOrder.totalMinor, exchOrder.storeCreditMinor);
    const excessMinor = Math.max(0, info.returnedMinor - consumedMinor);
    if (excessMinor > 0) {
      result.push({
        exchangeOrderId,
        originalOrderId: info.originalOrderId,
        processedBy: info.processedBy,
        refundMinor: excessMinor,
      });
    }
  }
  return result;
}

/**
 * Normalize one paid/synced order into exact minor-unit metrics.
 *
 * CRITICAL: Only orders actually referenced by `returns.exchange_order_id`
 * subtract their `store_credit` leg as an exchange replacement offset!
 * Legitimate sales paid with CRM/loyalty/refund store credit remain full
 * sales and appear separately in `storeCreditSales` + `paymentBreakdown`.
 */
export function normalizeOrder(order: OrderRow, exchangeOrderIds: Set<string>, currencyCode: string = 'GBP'): NormalizedOrderMetrics {
  const totalMinor = toMinorUnits(order.total, currencyCode);
  const taxMinor = toMinorUnits(order.tax, currencyCode);
  const discountMinor = toMinorUnits(order.discount_amount || 0, currencyCode);
  const isExchangeOrder = exchangeOrderIds.has(order.id);

  const rawLines = parsePaymentLines(order);
  const paymentLines: Array<{ method: string; minor: number; transactionId?: string }> =
    rawLines.length > 0
      ? rawLines.map(l => ({
          method: l.customMethodName?.trim() ? customReportMethod(l.customMethodName) : normalizePaymentMethod(l.method),
          minor: toMinorUnits(l.amount ?? 0, currencyCode),
          transactionId: l.transactionId,
        }))
      : [{ method: normalizePaymentMethod(order.payment_method), minor: totalMinor }];

  const storeCreditMinor = paymentLines.filter(l => l.method === 'store_credit' && l.minor > 0).reduce((sum, l) => sum + l.minor, 0);

  // Only exchange replacement legs offset revenue; ordinary store-credit sales count in full.
  const netCollectedMinor = isExchangeOrder ? Math.max(0, totalMinor - storeCreditMinor) : totalMinor;

  // Prorate tax and discount on exchange top-ups so netSales = totalSales - tax never goes negative.
  const ratio = isExchangeOrder && totalMinor > 0 ? netCollectedMinor / totalMinor : isExchangeOrder ? 0 : 1;
  const proratedTaxMinor = isExchangeOrder ? Math.round(taxMinor * ratio) : taxMinor;
  const proratedDiscountMinor = isExchangeOrder ? Math.round(discountMinor * ratio) : discountMinor;

  const countsAsOrder = isExchangeOrder ? netCollectedMinor > 0 : true;

  return {
    order,
    isExchangeOrder,
    totalMinor,
    storeCreditMinor,
    netCollectedMinor,
    proratedTaxMinor,
    proratedDiscountMinor,
    paymentLines,
    countsAsOrder,
  };
}

export function normalizeOrders(orders: OrderRow[], exchangeOrderIds: Set<string>, currencyCode: string = 'GBP'): NormalizedOrderMetrics[] {
  return orders.filter(isReportableOrder).map(order => normalizeOrder(order, exchangeOrderIds, currencyCode));
}

export function computeSalesSummary(metrics: NormalizedOrderMetrics[], currencyCode: string = 'GBP'): SalesSummary {
  let totalOrders = 0;
  let totalSalesMinor = 0;
  let totalTaxMinor = 0;
  let totalDiscountMinor = 0;

  for (const m of metrics) {
    if (m.countsAsOrder) totalOrders++;
    totalSalesMinor += m.netCollectedMinor;
    totalTaxMinor += m.proratedTaxMinor;
    totalDiscountMinor += m.proratedDiscountMinor;
  }

  const totalSales = fromMinorUnits(totalSalesMinor, currencyCode);
  const totalTax = fromMinorUnits(totalTaxMinor, currencyCode);
  const totalDiscount = fromMinorUnits(totalDiscountMinor, currencyCode);
  const netSales = fromMinorUnits(totalSalesMinor - totalTaxMinor, currencyCode);
  const averageOrderValue = divideMinorUnits(totalSalesMinor, totalOrders, currencyCode);

  return {
    totalOrders,
    totalSales,
    totalTax,
    totalDiscount,
    netSales,
    averageOrderValue,
  };
}

export function computeExtendedSalesSummary(
  metrics: NormalizedOrderMetrics[],
  returns: ReturnRow[],
  orderItems: OrderItemRow[],
  currencyCode: string = 'GBP'
): ExtendedSalesSummary {
  const base = computeSalesSummary(metrics, currencyCode);
  const countedReturns = filterRefundReturns(returns);
  const countedOrderIds = new Set(metrics.filter(m => m.countsAsOrder).map(m => m.order.id));

  let grossSalesMinor = 0;
  let exchangeOrderCount = 0;
  let exchangeCreditMinor = 0;
  let exchangeTopUpMinor = 0;
  let storeCreditSalesMinor = 0;

  for (const m of metrics) {
    grossSalesMinor += m.totalMinor;
    if (m.isExchangeOrder) {
      exchangeOrderCount++;
      exchangeCreditMinor += Math.min(m.totalMinor, m.storeCreditMinor);
      exchangeTopUpMinor += m.netCollectedMinor;
    } else if (m.storeCreditMinor > 0) {
      storeCreditSalesMinor += Math.min(m.totalMinor, m.storeCreditMinor);
    }
  }

  const exchangeCashRefunds = computeExchangeCashRefunds(metrics, returns, currencyCode);
  const totalRefundsMinor =
    countedReturns.reduce((sum, r) => sum + toMinorUnits(r.refund_amount, currencyCode), 0) +
    exchangeCashRefunds.reduce((sum, e) => sum + e.refundMinor, 0);
  const totalSalesMinor = toMinorUnits(base.totalSales, currencyCode);
  const totalTaxMinor = toMinorUnits(base.totalTax, currencyCode);
  const itemsSold = orderItems.filter(item => countedOrderIds.has(item.order_id)).reduce((sum, item) => sum + item.quantity, 0);

  return {
    ...base,
    grossSales: fromMinorUnits(grossSalesMinor, currencyCode),
    totalRefunds: fromMinorUnits(totalRefundsMinor, currencyCode),
    refundCount: countedReturns.length + exchangeCashRefunds.length,
    netRevenueAfterRefunds: fromMinorUnits(totalSalesMinor - totalTaxMinor - totalRefundsMinor, currencyCode),
    itemsSold,
    exchangeOrderCount,
    exchangeCreditApplied: fromMinorUnits(exchangeCreditMinor, currencyCode),
    exchangeTopUpTotal: fromMinorUnits(exchangeTopUpMinor, currencyCode),
    storeCreditSales: fromMinorUnits(storeCreditSalesMinor, currencyCode),
  };
}

export function computeSummaryDeltas(current: ExtendedSalesSummary, previous: ExtendedSalesSummary): SummaryDeltas {
  return {
    totalSalesPct: percentDelta(current.totalSales, previous.totalSales),
    netSalesPct: percentDelta(current.netSales, previous.netSales),
    totalOrdersPct: percentDelta(current.totalOrders, previous.totalOrders),
    averageOrderValuePct: percentDelta(current.averageOrderValue, previous.averageOrderValue),
    totalTaxPct: percentDelta(current.totalTax, previous.totalTax),
    totalDiscountPct: percentDelta(current.totalDiscount, previous.totalDiscount),
    totalRefundsPct: percentDelta(current.totalRefunds, previous.totalRefunds),
    itemsSoldPct: percentDelta(current.itemsSold, previous.itemsSold),
  };
}

export function computeByHour(metrics: NormalizedOrderMetrics[], currencyCode: string = 'GBP'): SalesByPeriod[] {
  const hourBuckets = Array.from({ length: 24 }, () => ({ count: 0, minor: 0 }));

  for (const m of metrics) {
    if (!m.countsAsOrder) continue;
    const hour = new Date(m.order.created_at).getHours();
    hourBuckets[hour].count++;
    hourBuckets[hour].minor += m.netCollectedMinor;
  }

  return hourBuckets.map((data, hour) => ({
    label: `${hour.toString().padStart(2, '0')}:00`,
    orderCount: data.count,
    totalSales: fromMinorUnits(data.minor, currencyCode),
  }));
}

export function computeByDay(
  metrics: NormalizedOrderMetrics[],
  currencyCode: string = 'GBP',
  range?: { from: number; to: number }
): SalesByPeriod[] {
  const dayBuckets = new Map<string, { count: number; minor: number }>();

  if (range) {
    for (const day of listDaysInRange(range.from, range.to)) {
      dayBuckets.set(day, { count: 0, minor: 0 });
    }
  }

  for (const m of metrics) {
    if (!m.countsAsOrder) continue;
    const key = localDayKey(m.order.created_at);
    const bucket = dayBuckets.get(key) ?? { count: 0, minor: 0 };
    bucket.count++;
    bucket.minor += m.netCollectedMinor;
    dayBuckets.set(key, bucket);
  }

  return Array.from(dayBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, data]) => ({
      label: day,
      orderCount: data.count,
      totalSales: fromMinorUnits(data.minor, currencyCode),
    }));
}

export function computeByCashier(
  metrics: NormalizedOrderMetrics[],
  returns: ReturnRow[] = [],
  currencyCode: string = 'GBP'
): CashierPerformance[] {
  const cashierMap = new Map<
    string,
    { name: string; count: number; minor: number; discountMinor: number; refundCount: number; refundMinor: number }
  >();

  const ensureEntry = (id: string, name?: string | null) => {
    const existing = cashierMap.get(id);
    if (existing) {
      if ((existing.name === 'Unknown' || !existing.name) && name?.trim()) {
        existing.name = name.trim();
      }
      return existing;
    }
    const created = {
      name: name?.trim() || 'Unknown',
      count: 0,
      minor: 0,
      discountMinor: 0,
      refundCount: 0,
      refundMinor: 0,
    };
    cashierMap.set(id, created);
    return created;
  };

  for (const m of metrics) {
    if (!m.countsAsOrder) continue;
    const id = m.order.cashier_id?.trim() || 'unknown';
    const entry = ensureEntry(id, m.order.cashier_name);
    entry.count++;
    entry.minor += m.netCollectedMinor;
    entry.discountMinor += m.proratedDiscountMinor;
  }

  for (const r of filterRefundReturns(returns)) {
    const id = r.processed_by?.trim() || 'unknown';
    const entry = ensureEntry(id, id === 'unknown' ? 'Unknown' : undefined);
    entry.refundCount++;
    entry.refundMinor += toMinorUnits(r.refund_amount, currencyCode);
  }

  for (const exch of computeExchangeCashRefunds(metrics, returns, currencyCode)) {
    const id = exch.processedBy?.trim() || 'unknown';
    const entry = ensureEntry(id, id === 'unknown' ? 'Unknown' : undefined);
    entry.refundCount++;
    entry.refundMinor += exch.refundMinor;
  }

  return Array.from(cashierMap.entries())
    .map(([cashierId, data]) => ({
      cashierId,
      cashierName: data.name,
      orderCount: data.count,
      totalSales: fromMinorUnits(data.minor, currencyCode),
      averageOrderValue: divideMinorUnits(data.minor, data.count, currencyCode),
      refundCount: data.refundCount,
      refundTotal: fromMinorUnits(data.refundMinor, currencyCode),
      discountTotal: fromMinorUnits(data.discountMinor, currencyCode),
      netAfterRefunds: fromMinorUnits(data.minor - data.refundMinor, currencyCode),
    }))
    .sort((a, b) => b.totalSales - a.totalSales);
}

export function computeByRegister(metrics: NormalizedOrderMetrics[], currencyCode: string = 'GBP'): RegisterPerformance[] {
  const registerMap = new Map<string, { count: number; minor: number }>();

  for (const m of metrics) {
    if (!m.countsAsOrder) continue;
    const id = m.order.register_id?.trim() || 'unknown';
    const entry = registerMap.get(id) ?? { count: 0, minor: 0 };
    entry.count++;
    entry.minor += m.netCollectedMinor;
    registerMap.set(id, entry);
  }

  return Array.from(registerMap.entries())
    .map(([registerId, data]) => ({
      registerId,
      orderCount: data.count,
      totalSales: fromMinorUnits(data.minor, currencyCode),
    }))
    .sort((a, b) => b.totalSales - a.totalSales);
}

/**
 * Split-tender aware payment breakdown.
 * Exchange replacement `store_credit` offsets are excluded from payment totals,
 * while ordinary store-credit sales remain included and flagged with `isStoreCredit`.
 */
export function computePaymentBreakdown(
  metrics: NormalizedOrderMetrics[],
  returns: ReturnRow[] = [],
  currencyCode: string = 'GBP',
  referenceMetrics: NormalizedOrderMetrics[] = []
): PaymentBreakdown[] {
  const methodMap = new Map<string, { count: number; minor: number; refundedMinor: number }>();
  const orderTenderById = new Map<string, NormalizedOrderMetrics>();
  let grandMinor = 0;

  // Populate lookup with earlier-day orders referenced by today's refunds
  // without counting those orders as sales in the current period.
  for (const ref of referenceMetrics) {
    orderTenderById.set(ref.order.id, ref);
  }

  const credit = (method: string, minor: number) => {
    const entry = methodMap.get(method) ?? { count: 0, minor: 0, refundedMinor: 0 };
    entry.count++;
    entry.minor += minor;
    methodMap.set(method, entry);
    grandMinor += minor;
  };

  for (const m of metrics) {
    orderTenderById.set(m.order.id, m);
    for (const line of m.paymentLines) {
      if (m.isExchangeOrder && line.method === 'store_credit') continue;
      if (m.isExchangeOrder && line.minor === 0) continue;
      credit(line.method, line.minor);
    }
  }

  // Map exchange_order_id -> original order_id from return rows so refunded
  // exchange items can trace back to the original payment method.
  const exchangeOriginByOrderId = new Map<string, string>();
  for (const ret of returns) {
    if (ret.exchange_order_id && ret.order_id) {
      exchangeOriginByOrderId.set(ret.exchange_order_id, ret.order_id);
    }
  }

  // Allocate a refund back to the original payment method(s) pro-rata.
  // For an exchange order, its store_credit leg traces back to the original
  // order via line.transactionId or returns.exchange_order_id (cycle-safe).
  const allocateRefund = (orderId: string, refundMinor: number, visited: Set<string>): void => {
    if (refundMinor <= 0 || visited.has(orderId)) return;
    visited.add(orderId);

    const original = orderTenderById.get(orderId);
    if (!original || original.totalMinor <= 0) {
      return;
    }

    const lines = original.paymentLines.filter(l => l.minor > 0);
    const totalLineMinor = lines.reduce((sum, l) => sum + l.minor, 0);
    if (totalLineMinor <= 0) return;

    let allocated = 0;
    lines.forEach((line, idx) => {
      const share = idx === lines.length - 1 ? refundMinor - allocated : Math.round((refundMinor * line.minor) / totalLineMinor);
      allocated += share;

      if (line.method === 'store_credit') {
        const originOrderId =
          (line.transactionId && orderTenderById.has(line.transactionId) ? line.transactionId : undefined) ??
          exchangeOriginByOrderId.get(orderId);
        if (originOrderId && !visited.has(originOrderId)) {
          allocateRefund(originOrderId, share, visited);
          return;
        }
        // If this is an exchange order whose original order isn't available, don't misattribute to store_credit.
        if (original.isExchangeOrder) {
          return;
        }
      }

      const entry = methodMap.get(line.method) ?? { count: 0, minor: 0, refundedMinor: 0 };
      entry.refundedMinor += share;
      methodMap.set(line.method, entry);
    });
  };

  for (const ret of filterRefundReturns(returns)) {
    allocateRefund(ret.order_id, toMinorUnits(ret.refund_amount, currencyCode), new Set());
  }

  // Cheaper-exchange price difference is always paid back in cash (Option A),
  // regardless of the original sale's payment method.
  for (const exch of computeExchangeCashRefunds(metrics, returns, currencyCode)) {
    const entry = methodMap.get('cash') ?? { count: 0, minor: 0, refundedMinor: 0 };
    entry.refundedMinor += exch.refundMinor;
    methodMap.set('cash', entry);
  }

  return Array.from(methodMap.entries())
    .map(([method, data]) => ({
      method,
      count: data.count,
      total: fromMinorUnits(data.minor, currencyCode),
      percentage: safePercent(data.minor, grandMinor),
      refundedTotal: fromMinorUnits(data.refundedMinor, currencyCode),
      netTotal: fromMinorUnits(data.minor - data.refundedMinor, currencyCode),
      isStoreCredit: method === 'store_credit',
    }))
    .sort((a, b) => b.total - a.total);
}
