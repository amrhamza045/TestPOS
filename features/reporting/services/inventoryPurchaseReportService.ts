import { LoggerFactory } from '../../../shared/services/logger/LoggerFactory';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { inventoryReportingService } from '../../inventory/services/InventoryReportingService';
import { instoreApiConfig } from '../../multi-register/services/InstoreApiConfig';
import { procurementService } from '../../procurement/services/ProcurementService';
import { roundCurrencyMoney, safePercent } from './reportMoney';
import type {
  InventoryAlertRow,
  InventoryTabReport,
  PoStatusCount,
  PurchasingTabReport,
  StockMovementEntry,
  StockMovementSummaryRow,
} from './reportTypes';

const logger = LoggerFactory.getInstance().createLogger('inventoryPurchaseReportService');

function mapValuationItem(item: {
  productId: string;
  variantId?: string;
  name: string;
  sku?: string;
  category: string;
  quantity: number;
  retailPrice: number;
  costPrice?: number;
  retailValue: number;
  costValue?: number;
  reorderPoint?: number;
  status: 'in_stock' | 'low_stock' | 'out_of_stock';
}): InventoryAlertRow {
  return {
    productId: item.productId,
    variantId: item.variantId,
    name: item.name,
    sku: item.sku,
    category: item.category,
    quantity: item.quantity,
    reorderPoint: item.reorderPoint,
    retailPrice: item.retailPrice,
    costPrice: item.costPrice,
    retailValue: item.retailValue,
    costValue: item.costValue,
    status: item.status,
  };
}

export async function fetchUnitCostFallbackMap(): Promise<Map<string, number>> {
  if (instoreApiConfig.isClient) {
    return new Map<string, number>();
  }
  try {
    return await procurementService.getUnitCostMap();
  } catch (err) {
    logger.warn('Failed to load unit cost fallback map from procurement', {
      error: err instanceof Error ? err.message : String(err),
    });
    return new Map<string, number>();
  }
}

export async function loadInventoryReportData(
  platform: ECommercePlatform = ECommercePlatform.OFFLINE,
  fromMs?: number,
  toMs?: number
): Promise<InventoryTabReport> {
  try {
    const unitCostFallbackMap = await fetchUnitCostFallbackMap();
    const [valuation, alerts, movementsResult] = await Promise.all([
      inventoryReportingService.getStockValuation(undefined, platform, { unitCostFallbackMap }),
      inventoryReportingService.getLowAndOutOfStock(undefined, platform),
      instoreApiConfig.isClient
        ? Promise.resolve(null)
        : inventoryReportingService.getStockMovements({
            startMs: fromMs,
            endMs: toMs,
            limit: 50,
            offset: 0,
          }),
    ]);

    const movementSummary: StockMovementSummaryRow[] = movementsResult
      ? Object.entries(movementsResult.summaryByReason)
          .map(([reason, data]) => ({
            reason,
            count: data.count,
            inUnits: data.inUnits,
            outUnits: data.outUnits,
            netDelta: data.netDelta,
          }))
          .sort((a, b) => Math.abs(b.netDelta) - Math.abs(a.netDelta))
      : [];

    const recentMovements: StockMovementEntry[] = movementsResult
      ? movementsResult.movements.map(m => ({
          id: m.id,
          productId: m.product_id,
          variantId: m.variant_id || undefined,
          sku: m.sku,
          delta: m.delta,
          quantityBefore: m.quantity_before,
          quantityAfter: m.quantity_after,
          reason: m.reason,
          referenceType: m.reference_type,
          referenceId: m.reference_id,
          unitCostCents: m.unit_cost_cents,
          notes: m.notes,
          actorId: m.actor_id,
          createdAt: m.created_at,
        }))
      : [];

    return {
      available: true,
      totalSkus: valuation.totalSkus,
      totalUnits: valuation.totalUnits,
      totalRetailValue: valuation.totalRetailValue,
      totalCostValue: valuation.totalCostValue,
      missingCostCount: valuation.missingCostCount,
      costCoveragePct: valuation.costCoveragePct,
      lowStockCount: alerts.lowStock.length,
      outOfStockCount: alerts.outOfStock.length,
      reorderAlertCount: alerts.reorderAlerts.length,
      byCategory: valuation.byCategory.map(c => ({
        category: c.category,
        units: c.units,
        retailValue: c.retailValue,
        costValue: c.costValue,
      })),
      lowStockItems: alerts.lowStock.map(mapValuationItem),
      outOfStockItems: alerts.outOfStock.map(mapValuationItem),
      reorderAlerts: alerts.reorderAlerts.map(mapValuationItem),
      movementsAvailable: !instoreApiConfig.isClient,
      movementSummary,
      recentMovements,
      movementTotalCount: movementsResult?.totalCount ?? 0,
    };
  } catch (err) {
    logger.warn('Inventory report unavailable', {
      error: err instanceof Error ? err.message : String(err),
    });
    return {
      available: false,
      unavailableReason: err instanceof Error ? err.message : 'Inventory data is unavailable.',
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
    };
  }
}

export async function loadPurchasingReportData(from: number, to: number, currencyCode: string = 'GBP'): Promise<PurchasingTabReport> {
  if (instoreApiConfig.isClient) {
    return {
      available: false,
      unavailableReason: 'Purchasing data is stored locally on the primary register.',
      summary: {
        totalPOs: 0,
        openPOs: 0,
        overduePOs: 0,
        receivedPOs: 0,
        cancelledPOs: 0,
        totalOrderedAmount: 0,
        totalReceivedAmount: 0,
        totalPaidAmount: 0,
        totalOutstandingAP: 0,
        totalVendorReturns: 0,
        quickPurchaseCount: 0,
      },
      statusCounts: [],
      spendByVendor: [],
      topPurchasedItems: [],
      openAndOverduePOs: [],
      receivedVsOrdered: [],
    };
  }

  try {
    const [summary, spendByVendor, topPurchasedItems, openAndOverduePOs, receivedVsOrdered, allPOs] = await Promise.all([
      procurementService.getPurchaseSummary(from, to),
      procurementService.getSpendByVendor(from, to),
      procurementService.getTopPurchasedItems(from, to, 20),
      procurementService.getOpenAndOverduePOs(),
      procurementService.getGoodsReceivedVsOrdered(from, to),
      procurementService.findAllPOs(),
    ]);

    const statusMap = new Map<string, number>();
    for (const po of allPOs) {
      if (po.created_at < from || po.created_at >= to) continue;
      statusMap.set(po.status, (statusMap.get(po.status) ?? 0) + 1);
    }
    const statusOrder = ['draft', 'ordered', 'partially_received', 'received', 'cancelled'];
    const statusCounts: PoStatusCount[] = statusOrder
      .map(status => ({ status, count: statusMap.get(status) ?? 0 }))
      .filter(s => s.count > 0);

    return {
      available: true,
      summary: {
        totalPOs: summary.totalPOs,
        openPOs: summary.openPOs,
        overduePOs: summary.overduePOs,
        receivedPOs: summary.receivedPOs,
        cancelledPOs: summary.cancelledPOs,
        totalOrderedAmount: roundCurrencyMoney(summary.totalOrderedAmount, currencyCode),
        totalReceivedAmount: roundCurrencyMoney(summary.totalReceivedAmount, currencyCode),
        totalPaidAmount: roundCurrencyMoney(summary.totalPaidAmount, currencyCode),
        totalOutstandingAP: roundCurrencyMoney(summary.totalOutstandingAP, currencyCode),
        totalVendorReturns: summary.totalVendorReturns,
        quickPurchaseCount: summary.quickPurchaseCount,
      },
      statusCounts,
      spendByVendor: spendByVendor.map(v => ({
        vendorId: v.vendorId,
        vendorName: v.vendorName,
        poCount: v.poCount,
        totalOrdered: roundCurrencyMoney(v.totalOrdered, currencyCode),
        totalReceived: roundCurrencyMoney(v.totalReceived, currencyCode),
        totalPaid: roundCurrencyMoney(v.totalPaid, currencyCode),
        outstandingBalance: roundCurrencyMoney(v.outstandingBalance, currencyCode),
        returnCredit: roundCurrencyMoney(v.returnCredit, currencyCode),
      })),
      topPurchasedItems: topPurchasedItems.map(item => ({
        productId: item.productId,
        variantId: item.variantId,
        productName: item.productName,
        sku: item.sku,
        orderedQty: item.orderedQty,
        receivedQty: item.receivedQty,
        avgUnitCost: roundCurrencyMoney(item.avgUnitCost, currencyCode),
        totalSpend: roundCurrencyMoney(item.totalSpend, currencyCode),
      })),
      openAndOverduePOs: openAndOverduePOs.map(po => ({
        poId: po.poId,
        poNumber: po.poNumber,
        vendorId: po.vendorId,
        vendorName: po.vendorName,
        status: po.status,
        expectedDate: po.expectedDate,
        dueDate: po.dueDate,
        isOverdue: po.isOverdue,
        totalAmount: roundCurrencyMoney(po.totalAmount, currencyCode),
        paidAmount: roundCurrencyMoney(po.paidAmount, currencyCode),
        outstandingAmount: roundCurrencyMoney(po.outstandingAmount, currencyCode),
        orderedQtyTotal: po.orderedQtyTotal,
        receivedQtyTotal: po.receivedQtyTotal,
      })),
      receivedVsOrdered: receivedVsOrdered.map(po => ({
        poId: po.poId,
        poNumber: po.poNumber,
        vendorName: po.vendorName,
        status: po.status,
        orderedQty: po.orderedQty,
        receivedQty: po.receivedQty,
        fillRatePct: Number.isFinite(po.fillRatePct) ? po.fillRatePct : safePercent(po.receivedQty, po.orderedQty),
        orderedValue: roundCurrencyMoney(po.orderedValue, currencyCode),
        receivedValue: roundCurrencyMoney(po.receivedValue, currencyCode),
      })),
    };
  } catch (err) {
    logger.warn('Purchasing report unavailable', {
      error: err instanceof Error ? err.message : String(err),
    });
    return {
      available: false,
      unavailableReason: err instanceof Error ? err.message : 'Purchasing data is unavailable.',
      summary: {
        totalPOs: 0,
        openPOs: 0,
        overduePOs: 0,
        receivedPOs: 0,
        cancelledPOs: 0,
        totalOrderedAmount: 0,
        totalReceivedAmount: 0,
        totalPaidAmount: 0,
        totalOutstandingAP: 0,
        totalVendorReturns: 0,
        quickPurchaseCount: 0,
      },
      statusCounts: [],
      spendByVendor: [],
      topPurchasedItems: [],
      openAndOverduePOs: [],
      receivedVsOrdered: [],
    };
  }
}
