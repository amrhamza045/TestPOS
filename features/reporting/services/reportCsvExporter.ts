import { Platform, Share } from 'react-native';
import { toCsv } from '../../../shared/utils/csv';
import { formatCsvMoney } from './reportMoney';
import type { OrderRow } from '../../orders-sync/repositories/OrderRepository';
import type { FinanceOpsTabReport, InventoryTabReport, ProductsTabReport, PurchasingTabReport, SalesTabReport } from './reportTypes';

export interface CsvDeliveryResult {
  delivered: boolean;
  cancelled?: boolean;
  method: 'download' | 'share';
}

interface WebAnchorElement {
  href: string;
  download: string;
  style: { display: string };
  click: () => void;
}

interface WebDocumentLike {
  createElement: (tag: string) => WebAnchorElement;
  body: {
    appendChild: (node: WebAnchorElement) => void;
    removeChild: (node: WebAnchorElement) => void;
  };
}

interface WebUrlLike {
  createObjectURL: (blob: Blob) => string;
  revokeObjectURL: (url: string) => void;
}

/**
 * Deliver a CSV string on both Web/Electron (Blob download with UTF-8 BOM)
 * and native iOS/Android (OS share sheet). Distinguishes user cancel from error.
 */
export async function deliverCsv(filename: string, csv: string, title?: string): Promise<CsvDeliveryResult> {
  if (Platform.OS === 'web') {
    const doc = (globalThis as { document?: WebDocumentLike }).document;
    const urlApi = (globalThis as { URL?: WebUrlLike }).URL;
    if (doc && urlApi && typeof Blob !== 'undefined') {
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
      const objectUrl = urlApi.createObjectURL(blob);
      const link = doc.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      link.style.display = 'none';
      doc.body.appendChild(link);
      try {
        link.click();
      } finally {
        doc.body.removeChild(link);
        urlApi.revokeObjectURL(objectUrl);
      }
      return { delivered: true, method: 'download' };
    }
  }

  const response = await Share.share({ message: csv, title: title ?? filename });
  if (response?.action === Share.dismissedAction) {
    return { delivered: false, cancelled: true, method: 'share' };
  }
  return { delivered: true, method: 'share' };
}

export function buildOrdersCsv(orders: OrderRow[], currencyCode: string = 'GBP'): string {
  const header = [
    'Order ID',
    'Date',
    'Status',
    'Currency',
    'Subtotal',
    'Tax',
    'Discount',
    'Discount Code',
    'Total',
    'Payment Method',
    'Cashier',
    'Sync Status',
    'Register ID',
  ];
  const rows = orders.map(o => [
    o.id,
    new Date(o.created_at).toISOString(),
    o.status,
    currencyCode,
    formatCsvMoney(o.subtotal, currencyCode),
    formatCsvMoney(o.tax, currencyCode),
    formatCsvMoney(o.discount_amount || 0, currencyCode),
    o.discount_code || '',
    formatCsvMoney(o.total, currencyCode),
    o.payment_method || '',
    o.cashier_name || '',
    o.sync_status,
    o.register_id || '',
  ]);
  return toCsv(header, rows);
}

export function buildSalesTabCsv(report: SalesTabReport, currencyCode: string = 'GBP'): string {
  const header = ['Section', 'Label', 'Orders', 'Amount', 'Secondary', 'Currency'];
  const s = report.summary;
  const rows: unknown[][] = [
    ['Summary', 'Gross Sales', s.totalOrders, formatCsvMoney(s.grossSales, currencyCode), '', currencyCode],
    ['Summary', 'Total Sales (Net of Exchange Credit)', s.totalOrders, formatCsvMoney(s.totalSales, currencyCode), '', currencyCode],
    ['Summary', 'Tax Collected', s.totalOrders, formatCsvMoney(s.totalTax, currencyCode), '', currencyCode],
    ['Summary', 'Discounts', s.totalOrders, formatCsvMoney(s.totalDiscount, currencyCode), '', currencyCode],
    ['Summary', 'Net Sales (Ex-Tax)', s.totalOrders, formatCsvMoney(s.netSales, currencyCode), '', currencyCode],
    ['Summary', 'Refunds', s.refundCount, formatCsvMoney(s.totalRefunds, currencyCode), '', currencyCode],
    ['Summary', 'Net Revenue After Refunds', s.totalOrders, formatCsvMoney(s.netRevenueAfterRefunds, currencyCode), '', currencyCode],
    [
      'Summary',
      'Average Order Value',
      s.totalOrders,
      formatCsvMoney(s.averageOrderValue, currencyCode),
      `Items: ${s.itemsSold}`,
      currencyCode,
    ],
    ['Summary', 'Store Credit Sales', '', formatCsvMoney(s.storeCreditSales, currencyCode), '', currencyCode],
    [
      'Summary',
      'Exchange Orders',
      s.exchangeOrderCount,
      formatCsvMoney(s.exchangeTopUpTotal, currencyCode),
      `Credit Applied: ${formatCsvMoney(s.exchangeCreditApplied, currencyCode)}`,
      currencyCode,
    ],
  ];

  const trend = report.isSingleDay ? report.salesByHour : report.salesByDay;
  for (const bucket of trend) {
    rows.push(['Trend', bucket.label, bucket.orderCount, formatCsvMoney(bucket.totalSales, currencyCode), '', currencyCode]);
  }
  for (const p of report.paymentBreakdown) {
    rows.push(['Payment', p.method, p.count, formatCsvMoney(p.total, currencyCode), `${p.percentage}%`, currencyCode]);
  }
  for (const c of report.cashierPerformance) {
    rows.push([
      'Cashier',
      c.cashierName,
      c.orderCount,
      formatCsvMoney(c.totalSales, currencyCode),
      `AOV: ${formatCsvMoney(c.averageOrderValue, currencyCode)}`,
      currencyCode,
    ]);
  }
  for (const r of report.salesByRegister) {
    rows.push(['Register', r.registerId, r.orderCount, formatCsvMoney(r.totalSales, currencyCode), '', currencyCode]);
  }
  return toCsv(header, rows);
}

export function buildProductsTabCsv(report: ProductsTabReport, currencyCode: string = 'GBP'): string {
  const header = [
    'Section',
    'Product / Category',
    'SKU',
    'Category',
    'Units Sold',
    'Orders',
    'Revenue',
    'Share %',
    'Stock',
    'COGS',
    'Gross Profit',
    'Margin %',
    'Currency',
  ];
  const rows: unknown[][] = [];
  for (const item of report.topSellers) {
    rows.push([
      'Top Seller',
      item.name,
      item.sku || '',
      item.category,
      item.unitsSold,
      item.orderCount,
      formatCsvMoney(item.revenue, currencyCode),
      item.revenueSharePct,
      item.currentStock ?? '',
      item.cogs !== null ? formatCsvMoney(item.cogs, currencyCode) : '',
      item.grossProfit !== null ? formatCsvMoney(item.grossProfit, currencyCode) : '',
      item.marginPct ?? '',
      currencyCode,
    ]);
  }
  for (const item of report.slowMovers) {
    rows.push([
      'Slow Mover',
      item.name,
      item.sku || '',
      item.category,
      item.unitsSold,
      item.orderCount,
      formatCsvMoney(item.revenue, currencyCode),
      item.revenueSharePct,
      item.currentStock ?? '',
      item.cogs !== null ? formatCsvMoney(item.cogs, currencyCode) : '',
      item.grossProfit !== null ? formatCsvMoney(item.grossProfit, currencyCode) : '',
      item.marginPct ?? '',
      currencyCode,
    ]);
  }
  for (const cat of report.categoryBreakdown) {
    rows.push([
      'Category',
      cat.category,
      '',
      cat.category,
      cat.unitsSold,
      cat.productCount,
      formatCsvMoney(cat.revenue, currencyCode),
      cat.sharePct,
      '',
      cat.cogs !== null ? formatCsvMoney(cat.cogs, currencyCode) : '',
      cat.grossProfit !== null ? formatCsvMoney(cat.grossProfit, currencyCode) : '',
      cat.marginPct ?? '',
      currencyCode,
    ]);
  }
  return toCsv(header, rows);
}

export function buildInventoryTabCsv(report: InventoryTabReport, currencyCode: string = 'GBP'): string {
  const header = ['Section', 'Item / Category', 'SKU', 'Status', 'Quantity', 'Reorder Point', 'Retail Value', 'Cost Value', 'Currency'];
  const rows: unknown[][] = [
    [
      'Summary',
      'Inventory Valuation',
      '',
      `Missing Cost: ${report.missingCostCount}`,
      report.totalUnits,
      report.reorderAlertCount,
      formatCsvMoney(report.totalRetailValue, currencyCode),
      formatCsvMoney(report.totalCostValue, currencyCode),
      currencyCode,
    ],
  ];
  for (const cat of report.byCategory) {
    rows.push([
      'Category',
      cat.category,
      '',
      '',
      cat.units,
      '',
      formatCsvMoney(cat.retailValue, currencyCode),
      formatCsvMoney(cat.costValue, currencyCode),
      currencyCode,
    ]);
  }
  for (const item of [...report.outOfStockItems, ...report.lowStockItems]) {
    rows.push([
      'Alert',
      item.name,
      item.sku || '',
      item.status,
      item.quantity,
      item.reorderPoint ?? '',
      formatCsvMoney(item.retailValue, currencyCode),
      item.costValue !== undefined ? formatCsvMoney(item.costValue, currencyCode) : '',
      currencyCode,
    ]);
  }
  for (const m of report.recentMovements) {
    rows.push([
      'Movement',
      `${m.productId}${m.variantId ? `::${m.variantId}` : ''}`,
      m.sku || '',
      m.reason,
      m.delta,
      m.quantityAfter,
      '',
      '',
      currencyCode,
    ]);
  }
  return toCsv(header, rows);
}

export function buildPurchasingTabCsv(report: PurchasingTabReport, currencyCode: string = 'GBP'): string {
  const header = [
    'Section',
    'Name / PO',
    'Status',
    'Ordered Qty',
    'Received Qty',
    'Fill Rate %',
    'Amount',
    'Paid',
    'Outstanding',
    'Currency',
  ];
  const s = report.summary;
  const rows: unknown[][] = [
    [
      'Summary',
      `POs: ${s.totalPOs} (Open: ${s.openPOs}, Overdue: ${s.overduePOs})`,
      '',
      '',
      '',
      '',
      formatCsvMoney(s.totalOrderedAmount, currencyCode),
      formatCsvMoney(s.totalPaidAmount, currencyCode),
      formatCsvMoney(s.totalOutstandingAP, currencyCode),
      currencyCode,
    ],
  ];
  for (const v of report.spendByVendor) {
    rows.push([
      'Vendor',
      v.vendorName,
      `POs: ${v.poCount}`,
      '',
      '',
      '',
      formatCsvMoney(v.totalOrdered, currencyCode),
      formatCsvMoney(v.totalPaid, currencyCode),
      formatCsvMoney(v.outstandingBalance, currencyCode),
      currencyCode,
    ]);
  }
  for (const po of report.receivedVsOrdered) {
    rows.push([
      'PO Fulfillment',
      `${po.poNumber} - ${po.vendorName}`,
      po.status,
      po.orderedQty,
      po.receivedQty,
      po.fillRatePct,
      formatCsvMoney(po.orderedValue, currencyCode),
      '',
      '',
      currencyCode,
    ]);
  }
  for (const item of report.topPurchasedItems) {
    rows.push([
      'Purchased Item',
      item.productName,
      item.sku || '',
      item.orderedQty,
      item.receivedQty,
      '',
      formatCsvMoney(item.totalSpend, currencyCode),
      '',
      '',
      currencyCode,
    ]);
  }
  return toCsv(header, rows);
}

export function buildFinanceOpsTabCsv(report: FinanceOpsTabReport, currencyCode: string = 'GBP'): string {
  const header = ['Section', 'Label', 'Count', 'Primary Amount', 'Secondary Amount', 'Rate / %', 'Currency'];
  const rows: unknown[][] = [
    [
      'Profit',
      'Revenue Ex-Tax',
      report.profit.totalUnits,
      formatCsvMoney(report.profit.revenueExTax, currencyCode),
      formatCsvMoney(report.profit.cogs, currencyCode),
      report.profit.grossMarginPct ?? '',
      currencyCode,
    ],
    [
      'Profit',
      'Gross Profit',
      report.profit.unitsWithCost,
      formatCsvMoney(report.profit.grossProfit, currencyCode),
      report.profit.costSourceNote,
      report.profit.costCoveragePct,
      currencyCode,
    ],
  ];
  for (const p of report.paymentBreakdown) {
    rows.push([
      'Payment',
      p.method,
      p.count,
      formatCsvMoney(p.total, currencyCode),
      formatCsvMoney(p.refundedTotal ?? 0, currencyCode),
      p.percentage,
      currencyCode,
    ]);
  }
  for (const t of report.taxBreakdown) {
    rows.push([
      'Tax',
      t.label,
      t.itemCount,
      formatCsvMoney(t.taxableSales, currencyCode),
      formatCsvMoney(t.taxCollected, currencyCode),
      t.taxRate * 100,
      currencyCode,
    ]);
  }
  for (const c of report.cashierPerformance) {
    rows.push([
      'Cashier',
      c.cashierName,
      c.orderCount,
      formatCsvMoney(c.totalSales, currencyCode),
      formatCsvMoney(c.refundTotal ?? 0, currencyCode),
      '',
      currencyCode,
    ]);
  }
  for (const r of report.returnsAndExchanges.reasons) {
    rows.push(['Refund Reason', r.reason, r.count, formatCsvMoney(r.amount, currencyCode), r.quantity, '', currencyCode]);
  }
  for (const d of report.discounts.byCode) {
    rows.push([
      'Discount Code',
      d.code,
      d.orderCount,
      formatCsvMoney(d.discountTotal, currencyCode),
      formatCsvMoney(d.grossSales, currencyCode),
      d.sharePct,
      currencyCode,
    ]);
  }
  for (const sh of report.shifts.shifts) {
    rows.push([
      'Shift',
      `${sh.cashierName} (${new Date(sh.startTime).toISOString()})`,
      sh.status,
      formatCsvMoney(sh.openingCash, currencyCode),
      sh.closingCash !== null ? formatCsvMoney(sh.closingCash, currencyCode) : '',
      sh.variance !== null ? formatCsvMoney(sh.variance, currencyCode) : '',
      currencyCode,
    ]);
  }
  return toCsv(header, rows);
}
