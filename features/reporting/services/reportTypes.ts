export type ReportTabId = 'sales' | 'products' | 'inventory' | 'purchasing' | 'finance';

export type DateRangePreset = 'today' | 'yesterday' | '7d' | '30d' | 'thisMonth' | 'lastMonth' | 'custom';

export interface ReportDateRange {
  from: number;
  to: number;
  preset: DateRangePreset;
  startDate?: string;
  endDate?: string;
}

export interface ReportFilters {
  cashierId?: string;
  registerId?: string;
  comparePrevious?: boolean;
  currencyCode?: string;
  platform?: string;
}

export interface SalesSummary {
  totalOrders: number;
  totalSales: number;
  totalTax: number;
  totalDiscount: number;
  netSales: number;
  averageOrderValue: number;
}

export interface ExtendedSalesSummary extends SalesSummary {
  grossSales: number;
  totalRefunds: number;
  refundCount: number;
  netRevenueAfterRefunds: number;
  itemsSold: number;
  exchangeOrderCount: number;
  exchangeCreditApplied: number;
  exchangeTopUpTotal: number;
  storeCreditSales: number;
}

export interface SummaryDeltas {
  totalSalesPct: number | null;
  netSalesPct: number | null;
  totalOrdersPct: number | null;
  averageOrderValuePct: number | null;
  totalTaxPct: number | null;
  totalDiscountPct: number | null;
  totalRefundsPct: number | null;
  itemsSoldPct: number | null;
}

export interface SalesByPeriod {
  label: string;
  orderCount: number;
  totalSales: number;
}

export interface CashierPerformance {
  cashierId: string;
  cashierName: string;
  orderCount: number;
  totalSales: number;
  averageOrderValue: number;
  refundCount?: number;
  refundTotal?: number;
  discountTotal?: number;
  netAfterRefunds?: number;
}

export interface PaymentBreakdown {
  method: string;
  count: number;
  total: number;
  percentage: number;
  refundedTotal?: number;
  netTotal?: number;
  isStoreCredit?: boolean;
}

export interface RegisterPerformance {
  registerId: string;
  orderCount: number;
  totalSales: number;
}

/** Legacy full sales report shape (kept compatible with Store API + existing callers). */
export interface SalesReport {
  summary: SalesSummary;
  salesByHour: SalesByPeriod[];
  salesByDay: SalesByPeriod[];
  cashierPerformance: CashierPerformance[];
  paymentBreakdown: PaymentBreakdown[];
  salesByRegister: RegisterPerformance[];
}

export interface FilterOption {
  id: string;
  label: string;
}

export interface SalesTabReport {
  summary: ExtendedSalesSummary;
  previousSummary: ExtendedSalesSummary | null;
  deltas: SummaryDeltas | null;
  salesByHour: SalesByPeriod[];
  salesByDay: SalesByPeriod[];
  paymentBreakdown: PaymentBreakdown[];
  cashierPerformance: CashierPerformance[];
  salesByRegister: RegisterPerformance[];
  filterOptions: {
    cashiers: FilterOption[];
    registers: FilterOption[];
  };
  sourceMode: 'local' | 'server';
  isSingleDay: boolean;
  notice?: string;
}

export interface ProductPerformanceRow {
  productId: string;
  variantId: string | null;
  name: string;
  sku: string | null;
  category: string;
  unitsSold: number;
  orderCount: number;
  revenue: number;
  revenueSharePct: number;
  currentStock: number | null;
  unitCost: number | null;
  cogs: number | null;
  grossProfit: number | null;
  marginPct: number | null;
}

export interface CategoryPerformanceRow {
  category: string;
  unitsSold: number;
  revenue: number;
  sharePct: number;
  productCount: number;
  cogs: number | null;
  grossProfit: number | null;
  marginPct: number | null;
}

export interface ProductsTabReport {
  available: boolean;
  unavailableReason?: string;
  totalUnitsSold: number;
  totalProductRevenue: number;
  uniqueProductsSold: number;
  costCoveragePct: number;
  topSellers: ProductPerformanceRow[];
  slowMovers: ProductPerformanceRow[];
  categoryBreakdown: CategoryPerformanceRow[];
  notice?: string;
}

export interface InventoryAlertRow {
  productId: string;
  variantId?: string;
  name: string;
  sku?: string;
  category?: string;
  quantity: number;
  reorderPoint?: number;
  retailPrice: number;
  costPrice?: number;
  retailValue: number;
  costValue?: number;
  status: 'in_stock' | 'low_stock' | 'out_of_stock';
}

export interface InventoryCategoryValueRow {
  category: string;
  units: number;
  retailValue: number;
  costValue: number;
}

export interface StockMovementSummaryRow {
  reason: string;
  count: number;
  inUnits: number;
  outUnits: number;
  netDelta: number;
}

export interface StockMovementEntry {
  id: string;
  productId: string;
  variantId?: string;
  sku?: string | null;
  delta: number;
  quantityBefore: number;
  quantityAfter: number;
  reason: string;
  referenceType?: string | null;
  referenceId?: string | null;
  unitCostCents?: number | null;
  notes?: string | null;
  actorId?: string | null;
  createdAt: number;
}

export interface InventoryTabReport {
  available: boolean;
  unavailableReason?: string;
  totalSkus: number;
  totalUnits: number;
  totalRetailValue: number;
  totalCostValue: number;
  missingCostCount: number;
  costCoveragePct: number;
  lowStockCount: number;
  outOfStockCount: number;
  reorderAlertCount: number;
  byCategory: InventoryCategoryValueRow[];
  lowStockItems: InventoryAlertRow[];
  outOfStockItems: InventoryAlertRow[];
  reorderAlerts: InventoryAlertRow[];
  movementsAvailable: boolean;
  movementSummary: StockMovementSummaryRow[];
  recentMovements: StockMovementEntry[];
  movementTotalCount: number;
}

export interface PurchaseSummaryData {
  totalPOs: number;
  openPOs: number;
  overduePOs: number;
  receivedPOs: number;
  cancelledPOs: number;
  totalOrderedAmount: number;
  totalReceivedAmount: number;
  totalPaidAmount: number;
  totalOutstandingAP: number;
  totalVendorReturns: number;
  quickPurchaseCount: number;
}

export interface VendorSpendRow {
  vendorId: string;
  vendorName: string;
  poCount: number;
  totalOrdered: number;
  totalReceived: number;
  totalPaid: number;
  outstandingBalance: number;
  returnCredit: number;
}

export interface PurchasedItemRow {
  productId: string;
  variantId: string | null;
  productName: string;
  sku: string | null;
  orderedQty: number;
  receivedQty: number;
  avgUnitCost: number;
  totalSpend: number;
}

export interface OpenPoRow {
  poId: string;
  poNumber: string;
  vendorId: string | null;
  vendorName: string;
  status: string;
  expectedDate: number | null;
  dueDate: number | null;
  isOverdue: boolean;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  orderedQtyTotal: number;
  receivedQtyTotal: number;
}

export interface ReceivedVsOrderedRow {
  poId: string;
  poNumber: string;
  vendorName: string;
  status: string;
  orderedQty: number;
  receivedQty: number;
  fillRatePct: number;
  orderedValue: number;
  receivedValue: number;
}

export interface PoStatusCount {
  status: string;
  count: number;
}

export interface PurchasingTabReport {
  available: boolean;
  unavailableReason?: string;
  summary: PurchaseSummaryData;
  statusCounts: PoStatusCount[];
  spendByVendor: VendorSpendRow[];
  topPurchasedItems: PurchasedItemRow[];
  openAndOverduePOs: OpenPoRow[];
  receivedVsOrdered: ReceivedVsOrderedRow[];
}

export interface TaxRateBreakdownRow {
  taxRate: number;
  label: string;
  taxableSales: number;
  taxCollected: number;
  itemCount: number;
}

export interface ProfitMarginReport {
  available: boolean;
  unavailableReason?: string;
  revenueExTax: number;
  refundsExTax: number;
  netRevenueExTax: number;
  cogs: number;
  grossProfit: number;
  grossMarginPct: number | null;
  unitsWithCost: number;
  totalUnits: number;
  costCoveragePct: number;
  isComplete: boolean;
  costSourceNote: string;
}

export interface RefundReasonRow {
  reason: string;
  count: number;
  quantity: number;
  amount: number;
}

export interface ReturnsExchangesReport {
  totalReturns: number;
  completedCount: number;
  pendingCount: number;
  rejectedCount: number;
  refundedAmount: number;
  restockedUnits: number;
  reasons: RefundReasonRow[];
  exchangeCount: number;
  exchangeReplacementValue: number;
  exchangeCreditApplied: number;
  exchangeNetTopUp: number;
}

export interface DiscountCodeBreakdownRow {
  code: string;
  orderCount: number;
  discountTotal: number;
  grossSales: number;
  sharePct: number;
}

export interface DiscountsReport {
  discountedOrderCount: number;
  totalDiscountAmount: number;
  effectiveDiscountPct: number;
  byCode: DiscountCodeBreakdownRow[];
}

export interface ShiftSummaryRow {
  id: string;
  cashierName: string;
  registerId?: string;
  startTime: number;
  endTime: number | null;
  openingCash: number;
  closingCash: number | null;
  variance: number | null;
  status: 'open' | 'closed';
}

export interface ZReportSummaryRow {
  id: string;
  number: string;
  shiftId: string | null;
  registerId: string | null;
  createdAt: number;
  orderCount: number | null;
  grossTotal: number | null;
}

export interface ShiftsReport {
  shiftsAvailable: boolean;
  zReportsAvailable: boolean;
  shifts: ShiftSummaryRow[];
  zReports: ZReportSummaryRow[];
  unavailableReason?: string;
}

export interface FinanceOpsTabReport {
  available: boolean;
  unavailableReason?: string;
  paymentBreakdown: PaymentBreakdown[];
  taxBreakdown: TaxRateBreakdownRow[];
  totalTaxCollected: number;
  estimatedTaxOrderCount: number;
  profit: ProfitMarginReport;
  cashierPerformance: CashierPerformance[];
  returnsAndExchanges: ReturnsExchangesReport;
  discounts: DiscountsReport;
  shifts: ShiftsReport;
  notice?: string;
}
