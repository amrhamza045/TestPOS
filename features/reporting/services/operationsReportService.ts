import type { Product } from '../../catalogue/services/product/ProductServiceInterface';
import type { FiscalRecordRow } from '../../fiscal/repositories/FiscalRecordRepository';
import type { ShiftData } from '../../hardware/services/printer/DailyReportService';
import type { OrderItemRow } from '../../orders-sync/repositories/OrderItemRepository';
import type { ReturnRow } from '../../returns/repositories/ReturnRepository';
import { fromMinorUnits, safePercent, toMinorUnits } from './reportMoney';
import {
  computeByCashier,
  computeExchangeCashRefunds,
  computePaymentBreakdown,
  filterRefundReturns,
  type NormalizedOrderMetrics,
} from './salesReportAggregator';
import type {
  DiscountCodeBreakdownRow,
  DiscountsReport,
  FinanceOpsTabReport,
  ProfitMarginReport,
  RefundReasonRow,
  ReturnsExchangesReport,
  ShiftSummaryRow,
  ShiftsReport,
  TaxRateBreakdownRow,
  ZReportSummaryRow,
} from './reportTypes';

function buildCostLookup(
  products: Product[],
  fallbackUnitCostMap?: Map<string, number>
): (productId: string, variantId: string | null) => number | null {
  const variantCosts = new Map<string, number>();
  const productCosts = new Map<string, number>();

  for (const product of products) {
    const first = product.variants[0];
    if (typeof first?.costPrice === 'number' && first.costPrice > 0) {
      productCosts.set(product.id, first.costPrice);
    }
    for (const v of product.variants) {
      if (typeof v.costPrice === 'number' && v.costPrice > 0) {
        variantCosts.set(`${product.id}::${v.id}`, v.costPrice);
      }
    }
  }

  return (productId: string, variantId: string | null): number | null => {
    if (variantId) {
      const vc = variantCosts.get(`${productId}::${variantId}`);
      if (vc !== undefined) return vc;
    }
    const pc = productCosts.get(productId);
    if (pc !== undefined) return pc;
    if (fallbackUnitCostMap) {
      if (variantId) {
        const fvc = fallbackUnitCostMap.get(`${productId}::${variantId}`);
        if (typeof fvc === 'number' && fvc > 0) return fvc;
      }
      const fpc = fallbackUnitCostMap.get(productId);
      if (typeof fpc === 'number' && fpc > 0) return fpc;
    }
    return null;
  };
}

export function computeTaxBreakdown(
  metrics: NormalizedOrderMetrics[],
  orderItems: OrderItemRow[],
  currencyCode: string
): { rows: TaxRateBreakdownRow[]; totalTaxCollected: number; estimatedTaxOrderCount: number } {
  const countedOrderIds = new Set(metrics.filter(m => m.countsAsOrder).map(m => m.order.id));
  const rateMap = new Map<number, { taxableMinor: number; taxMinor: number; itemCount: number }>();

  let totalTaxCollectedMinor = 0;
  let estimatedTaxOrderCount = 0;
  for (const m of metrics) {
    totalTaxCollectedMinor += m.proratedTaxMinor;
    if (m.countsAsOrder && m.order.tax_estimated === 1) {
      estimatedTaxOrderCount++;
    }
  }

  for (const item of orderItems) {
    if (!countedOrderIds.has(item.order_id)) continue;
    const isTaxable = item.taxable === 1 && typeof item.tax_rate === 'number' && item.tax_rate > 0;
    const rate = isTaxable ? item.tax_rate! : 0;
    const lineMinor = toMinorUnits(item.price, currencyCode) * item.quantity;
    const lineTaxMinor = isTaxable ? Math.round(lineMinor * rate) : 0;

    const bucket = rateMap.get(rate) ?? { taxableMinor: 0, taxMinor: 0, itemCount: 0 };
    bucket.taxableMinor += lineMinor;
    bucket.taxMinor += lineTaxMinor;
    bucket.itemCount += item.quantity;
    rateMap.set(rate, bucket);
  }

  const rows: TaxRateBreakdownRow[] = Array.from(rateMap.entries())
    .sort(([a], [b]) => b - a)
    .map(([taxRate, data]) => ({
      taxRate,
      label: taxRate > 0 ? `${Math.round(taxRate * 1000) / 10}%` : 'Exempt / 0%',
      taxableSales: fromMinorUnits(data.taxableMinor, currencyCode),
      taxCollected: fromMinorUnits(data.taxMinor, currencyCode),
      itemCount: data.itemCount,
    }));

  return {
    rows,
    totalTaxCollected: fromMinorUnits(totalTaxCollectedMinor, currencyCode),
    estimatedTaxOrderCount,
  };
}

export function computeProfitReport(
  metrics: NormalizedOrderMetrics[],
  orderItems: OrderItemRow[],
  returns: ReturnRow[],
  products: Product[],
  currencyCode: string,
  fallbackUnitCostMap?: Map<string, number>
): ProfitMarginReport {
  const resolveCost = buildCostLookup(products, fallbackUnitCostMap);
  const countedOrderIds = new Set(metrics.filter(m => m.countsAsOrder).map(m => m.order.id));
  const countedReturns = filterRefundReturns(returns);

  let revenueExTaxMinor = 0;
  for (const m of metrics) {
    revenueExTaxMinor += m.netCollectedMinor - m.proratedTaxMinor;
  }
  const refundsMinor =
    countedReturns.reduce((sum, r) => sum + toMinorUnits(r.refund_amount, currencyCode), 0) +
    computeExchangeCashRefunds(metrics, returns, currencyCode).reduce((sum, e) => sum + e.refundMinor, 0);
  const netRevenueExTaxMinor = revenueExTaxMinor - refundsMinor;

  let cogsMinor = 0;
  let totalUnits = 0;
  let unitsWithCost = 0;
  let usedCatalogueCost = false;
  let usedPurchaseCost = false;

  for (const item of orderItems) {
    if (!countedOrderIds.has(item.order_id)) continue;
    totalUnits += item.quantity;
    const cost = resolveCost(item.product_id, item.variant_id);
    if (cost !== null) {
      cogsMinor += toMinorUnits(cost, currencyCode) * item.quantity;
      unitsWithCost += item.quantity;
      const hasVariantCost = products.some(
        p =>
          p.id === item.product_id &&
          (item.variant_id
            ? p.variants.some(v => v.id === item.variant_id && typeof v.costPrice === 'number' && v.costPrice > 0)
            : typeof p.variants[0]?.costPrice === 'number' && p.variants[0].costPrice > 0)
      );
      if (hasVariantCost) usedCatalogueCost = true;
      else usedPurchaseCost = true;
    }
  }

  const costCoveragePct = safePercent(unitsWithCost, totalUnits);
  const isComplete = totalUnits > 0 && unitsWithCost === totalUnits;
  const grossProfitMinor = netRevenueExTaxMinor - cogsMinor;
  const grossMarginPct = unitsWithCost > 0 && netRevenueExTaxMinor > 0 ? safePercent(grossProfitMinor, netRevenueExTaxMinor) : null;

  let costSourceNote = 'none';
  if (usedCatalogueCost && usedPurchaseCost) costSourceNote = 'mixed';
  else if (usedCatalogueCost) costSourceNote = 'catalogue';
  else if (usedPurchaseCost) costSourceNote = 'purchases';

  return {
    available: true,
    revenueExTax: fromMinorUnits(revenueExTaxMinor, currencyCode),
    refundsExTax: fromMinorUnits(refundsMinor, currencyCode),
    netRevenueExTax: fromMinorUnits(netRevenueExTaxMinor, currencyCode),
    cogs: fromMinorUnits(cogsMinor, currencyCode),
    grossProfit: fromMinorUnits(grossProfitMinor, currencyCode),
    grossMarginPct,
    unitsWithCost,
    totalUnits,
    costCoveragePct,
    isComplete,
    costSourceNote,
  };
}

export function computeReturnsAndExchangesReport(
  metrics: NormalizedOrderMetrics[],
  returns: ReturnRow[],
  currencyCode: string
): ReturnsExchangesReport {
  let completedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;
  let refundedMinor = 0;
  let restockedUnits = 0;

  const reasonMap = new Map<string, { count: number; quantity: number; minor: number }>();

  for (const ret of returns) {
    if (ret.status === 'completed' || ret.status === 'approved') completedCount++;
    else if (ret.status === 'pending') pendingCount++;
    else if (ret.status === 'rejected') rejectedCount++;

    if (ret.status === 'rejected') continue;
    const minor = toMinorUnits(ret.refund_amount, currencyCode);
    refundedMinor += minor;
    if (ret.restock === 1) restockedUnits += ret.quantity;

    const reasonKey = ret.reason?.trim() || 'Unspecified';
    const entry = reasonMap.get(reasonKey) ?? { count: 0, quantity: 0, minor: 0 };
    entry.count++;
    entry.quantity += ret.quantity;
    entry.minor += minor;
    reasonMap.set(reasonKey, entry);
  }

  let exchangeCount = 0;
  let exchangeReplacementMinor = 0;
  let exchangeCreditMinor = 0;
  let exchangeNetTopUpMinor = 0;

  for (const m of metrics) {
    if (!m.isExchangeOrder) continue;
    exchangeCount++;
    exchangeReplacementMinor += m.totalMinor;
    exchangeCreditMinor += Math.min(m.totalMinor, m.storeCreditMinor);
    exchangeNetTopUpMinor += m.netCollectedMinor;
  }

  const reasons: RefundReasonRow[] = Array.from(reasonMap.entries())
    .map(([reason, data]) => ({
      reason,
      count: data.count,
      quantity: data.quantity,
      amount: fromMinorUnits(data.minor, currencyCode),
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    totalReturns: returns.length,
    completedCount,
    pendingCount,
    rejectedCount,
    refundedAmount: fromMinorUnits(refundedMinor, currencyCode),
    restockedUnits,
    reasons,
    exchangeCount,
    exchangeReplacementValue: fromMinorUnits(exchangeReplacementMinor, currencyCode),
    exchangeCreditApplied: fromMinorUnits(exchangeCreditMinor, currencyCode),
    exchangeNetTopUp: fromMinorUnits(exchangeNetTopUpMinor, currencyCode),
  };
}

export function computeDiscountsReport(metrics: NormalizedOrderMetrics[], currencyCode: string): DiscountsReport {
  let discountedOrderCount = 0;
  let totalDiscountMinor = 0;
  let totalGrossMinor = 0;
  const codeMap = new Map<string, { orderCount: number; discountMinor: number; grossMinor: number }>();

  for (const m of metrics) {
    if (!m.countsAsOrder) continue;
    totalGrossMinor += m.netCollectedMinor;
    if (m.proratedDiscountMinor <= 0) continue;

    discountedOrderCount++;
    totalDiscountMinor += m.proratedDiscountMinor;
    const code = m.order.discount_code?.trim().toUpperCase() || 'MANUAL';
    const entry = codeMap.get(code) ?? { orderCount: 0, discountMinor: 0, grossMinor: 0 };
    entry.orderCount++;
    entry.discountMinor += m.proratedDiscountMinor;
    entry.grossMinor += m.netCollectedMinor;
    codeMap.set(code, entry);
  }

  const byCode: DiscountCodeBreakdownRow[] = Array.from(codeMap.entries())
    .map(([code, data]) => ({
      code,
      orderCount: data.orderCount,
      discountTotal: fromMinorUnits(data.discountMinor, currencyCode),
      grossSales: fromMinorUnits(data.grossMinor, currencyCode),
      sharePct: safePercent(data.discountMinor, totalDiscountMinor),
    }))
    .sort((a, b) => b.discountTotal - a.discountTotal);

  return {
    discountedOrderCount,
    totalDiscountAmount: fromMinorUnits(totalDiscountMinor, currencyCode),
    effectiveDiscountPct: safePercent(totalDiscountMinor, totalGrossMinor + totalDiscountMinor),
    byCode,
  };
}

function parseZReportPayload(payloadJson: string): { orderCount: number | null; grossTotal: number | null } {
  try {
    const parsed: unknown = JSON.parse(payloadJson);
    if (typeof parsed !== 'object' || parsed === null) {
      return { orderCount: null, grossTotal: null };
    }
    const obj = parsed as { orderCount?: unknown; grossTotal?: unknown };
    return {
      orderCount: typeof obj.orderCount === 'number' ? obj.orderCount : null,
      grossTotal: typeof obj.grossTotal === 'number' ? obj.grossTotal : null,
    };
  } catch {
    return { orderCount: null, grossTotal: null };
  }
}

export function buildShiftsReport(
  shifts: ShiftData[],
  zRecords: FiscalRecordRow[],
  metrics: NormalizedOrderMetrics[],
  rangeFrom: number,
  rangeTo: number,
  currencyCode: string,
  shiftsAvailable: boolean,
  zReportsAvailable: boolean
): ShiftsReport {
  const shiftRows: ShiftSummaryRow[] = shifts
    .filter(s => {
      const startMs = s.startTime instanceof Date ? s.startTime.getTime() : new Date(s.startTime).getTime();
      return startMs >= rangeFrom && startMs < rangeTo;
    })
    .map(s => {
      const startMs = s.startTime instanceof Date ? s.startTime.getTime() : new Date(s.startTime).getTime();
      const endMs = s.endTime ? (s.endTime instanceof Date ? s.endTime.getTime() : new Date(s.endTime).getTime()) : null;
      const effectiveEnd = endMs ?? rangeTo;
      let variance: number | null = null;

      if (s.closingCash !== null && endMs !== null) {
        let cashSalesMinor = 0;
        for (const m of metrics) {
          if (m.order.created_at < startMs || m.order.created_at > effectiveEnd) continue;
          if (s.registerId && m.order.register_id && m.order.register_id !== s.registerId) continue;
          if (!s.registerId && s.cashierId && m.order.cashier_id && m.order.cashier_id !== s.cashierId) continue;
          for (const line of m.paymentLines) {
            if (line.method === 'cash' && line.minor > 0) {
              cashSalesMinor += line.minor;
            }
          }
        }
        const expectedMinor = toMinorUnits(s.openingCash, currencyCode) + cashSalesMinor;
        variance = fromMinorUnits(toMinorUnits(s.closingCash, currencyCode) - expectedMinor, currencyCode);
      }

      return {
        id: s.id,
        cashierName: s.cashierName,
        registerId: s.registerId,
        startTime: startMs,
        endTime: endMs,
        openingCash: s.openingCash,
        closingCash: s.closingCash,
        variance,
        status: s.status,
      };
    })
    .sort((a, b) => b.startTime - a.startTime);

  const zReports: ZReportSummaryRow[] = zRecords.map(r => {
    const payload = parseZReportPayload(r.payload_json);
    return {
      id: r.id,
      number: r.number,
      shiftId: r.shift_id,
      registerId: r.register_id,
      createdAt: r.created_at,
      orderCount: payload.orderCount,
      grossTotal: payload.grossTotal,
    };
  });

  return {
    shiftsAvailable,
    zReportsAvailable,
    shifts: shiftRows,
    zReports,
  };
}

export function buildFinanceOpsReport(params: {
  metrics: NormalizedOrderMetrics[];
  orderItems: OrderItemRow[];
  returns: ReturnRow[];
  products: Product[];
  shifts: ShiftData[];
  zRecords: FiscalRecordRow[];
  rangeFrom: number;
  rangeTo: number;
  currencyCode: string;
  shiftsAvailable: boolean;
  zReportsAvailable: boolean;
  fallbackUnitCostMap?: Map<string, number>;
  notice?: string;
  refundReferenceMetrics?: NormalizedOrderMetrics[];
}): FinanceOpsTabReport {
  const {
    metrics,
    orderItems,
    returns,
    products,
    shifts,
    zRecords,
    rangeFrom,
    rangeTo,
    currencyCode,
    shiftsAvailable,
    zReportsAvailable,
    fallbackUnitCostMap,
    notice,
    refundReferenceMetrics,
  } = params;

  const tax = computeTaxBreakdown(metrics, orderItems, currencyCode);

  return {
    available: true,
    paymentBreakdown: computePaymentBreakdown(metrics, returns, currencyCode, refundReferenceMetrics),
    taxBreakdown: tax.rows,
    totalTaxCollected: tax.totalTaxCollected,
    estimatedTaxOrderCount: tax.estimatedTaxOrderCount,
    profit: computeProfitReport(metrics, orderItems, returns, products, currencyCode, fallbackUnitCostMap),
    cashierPerformance: computeByCashier(metrics, returns, currencyCode),
    returnsAndExchanges: computeReturnsAndExchangesReport(metrics, returns, currencyCode),
    discounts: computeDiscountsReport(metrics, currencyCode),
    shifts: buildShiftsReport(shifts, zRecords, metrics, rangeFrom, rangeTo, currencyCode, shiftsAvailable, zReportsAvailable),
    notice,
  };
}
