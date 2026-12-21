/**
 * InventoryReportingService
 *
 * Read-only inventory analytics service consumed by features/reporting/.
 * Computes stock valuation (retail & cost, using shared/utils/money.ts),
 * low/out-of-stock alerts honoring product_inventory_config.reorder_point,
 * and stock movement summaries from the SQLite stock_movements ledger.
 */

import { ECommercePlatform } from '../../../shared/utils/platforms';
import { multiplyMoney, roundMoney, sumMoney } from '../../../shared/utils/money';
import { LoggerFactory } from '../../../shared/services/logger/LoggerFactory';
import { ProductServiceFactory } from '../../catalogue/services/product/ProductServiceFactory';
import { productVariantRepository } from '../../catalogue/repositories/ProductVariantRepository';
import { procurementService } from '../../procurement/services/ProcurementService';
import { InventoryServiceFactory } from './InventoryServiceFactory';
import { stockMovementRepository, StockMovementFilter, StockMovementQueryResult } from './StockMovementRepository';
import { DEFAULT_LOW_STOCK_THRESHOLD, needsReorder, resolveStockStatus, StockStatus } from '../utils/stockStatus';

/** Structural variant input accepted from UnifiedProduct, DisplayProduct, or Product. */
export interface InventoryReportVariantInput {
  id: string;
  title?: string;
  sku?: string;
  barcode?: string;
  price?: number;
  costPrice?: number;
  inventoryQuantity?: number;
  trackInventory?: boolean;
}

/** Structural product input accepted from UnifiedProduct, DisplayProduct, or Product. */
export interface InventoryReportProductInput {
  id: string;
  name?: string;
  title?: string;
  sku?: string;
  barcode?: string;
  price?: number;
  stock?: number;
  categoryName?: string;
  productType?: string;
  variants?: InventoryReportVariantInput[];
}

export interface InventoryValuationItem {
  productId: string;
  variantId?: string;
  name: string;
  sku?: string;
  barcode?: string;
  category: string;
  quantity: number;
  retailPrice: number;
  costPrice?: number;
  retailValue: number;
  costValue?: number;
  trackInventory: boolean;
  reorderPoint?: number;
  reorderQty?: number;
  defaultVendorId?: string;
  status: StockStatus;
}

export interface CategoryValuationRow {
  category: string;
  skuCount: number;
  units: number;
  retailValue: number;
  costValue: number;
  missingCostCount: number;
}

export interface StockValuationReport {
  totalSkus: number;
  totalUnits: number;
  totalRetailValue: number;
  totalCostValue: number;
  missingCostCount: number;
  /** Percentage (0–100) of SKUs with a known costPrice. */
  costCoveragePct: number;
  byCategory: CategoryValuationRow[];
  items: InventoryValuationItem[];
}

export interface LowAndOutOfStockReport {
  lowStock: InventoryValuationItem[];
  outOfStock: InventoryValuationItem[];
  reorderAlerts: InventoryValuationItem[];
}

export interface SnapshotOptions {
  /** Optional fallback map of unit costs (`productId::variantId` or `productId` -> cost), e.g. from purchasing. */
  unitCostFallbackMap?: Map<string, number>;
  /** Default low-stock threshold when no reorder point is configured. */
  defaultThreshold?: number;
}

export class InventoryReportingService {
  private logger = LoggerFactory.getInstance().createLogger('InventoryReportingService');

  /**
   * Build a flattened per-variant inventory snapshot combining catalogue data,
   * live inventory levels, reorder point configs, and variant cost prices.
   */
  async getInventorySnapshot(
    products?: InventoryReportProductInput[],
    platform: ECommercePlatform = ECommercePlatform.OFFLINE,
    options: SnapshotOptions = {}
  ): Promise<InventoryValuationItem[]> {
    const resolvedProducts = products ?? (await this.loadProducts(platform));
    if (resolvedProducts.length === 0) return [];

    const defaultThreshold = options.defaultThreshold ?? DEFAULT_LOW_STOCK_THRESHOLD;
    const productIds = resolvedProducts.map(p => p.id);

    const inventoryMap = new Map<string, number>();
    try {
      const invService = InventoryServiceFactory.getInstance().getService(platform);
      const invResult = await invService.getInventory(productIds);
      for (const item of invResult.items) {
        inventoryMap.set(`${item.productId}::${item.variantId ?? ''}`, item.quantity);
      }
    } catch (err) {
      this.logger.warn(
        { message: 'Failed to read inventory levels for snapshot; falling back to catalogue stock' },
        err instanceof Error ? err : new Error(String(err))
      );
    }

    const reorderMap = new Map<string, { reorderPoint: number; reorderQty: number; defaultVendorId?: string }>();
    try {
      const configs = await procurementService.getAllReorderConfigs();
      for (const cfg of configs) {
        reorderMap.set(`${cfg.product_id}::${cfg.variant_id ?? ''}`, {
          reorderPoint: cfg.reorder_point,
          reorderQty: cfg.reorder_qty,
          defaultVendorId: cfg.default_vendor_id ?? undefined,
        });
      }
    } catch (err) {
      this.logger.warn(
        { message: 'Failed to load reorder configs for inventory snapshot' },
        err instanceof Error ? err : new Error(String(err))
      );
    }

    const items: InventoryValuationItem[] = [];

    for (const product of resolvedProducts) {
      const productName = product.name ?? product.title ?? product.id;
      const category = product.categoryName || product.productType || 'Uncategorized';
      const variants = product.variants && product.variants.length > 0 ? product.variants : null;

      if (variants) {
        for (const variant of variants) {
          const compositeKey = `${product.id}::${variant.id}`;
          const qty =
            inventoryMap.get(compositeKey) ??
            (variants.length === 1 ? inventoryMap.get(`${product.id}::`) : undefined) ??
            variant.inventoryQuantity ??
            0;
          const retailPrice = roundMoney(variant.price ?? product.price ?? 0);
          const costPrice = await this.resolveCostPrice(product.id, variant.id, variant.costPrice, options.unitCostFallbackMap);
          const reorder = reorderMap.get(compositeKey) ?? reorderMap.get(`${product.id}::`);
          const name = variants.length > 1 && variant.title ? `${productName} — ${variant.title}` : productName;

          items.push({
            productId: product.id,
            variantId: variant.id,
            name,
            sku: variant.sku ?? product.sku,
            barcode: variant.barcode ?? product.barcode,
            category,
            quantity: qty,
            retailPrice,
            costPrice,
            retailValue: multiplyMoney(retailPrice, qty),
            costValue: costPrice !== undefined ? multiplyMoney(costPrice, qty) : undefined,
            trackInventory: variant.trackInventory !== false,
            reorderPoint: reorder?.reorderPoint,
            reorderQty: reorder?.reorderQty,
            defaultVendorId: reorder?.defaultVendorId,
            status: resolveStockStatus(qty, reorder?.reorderPoint, defaultThreshold),
          });
        }
      } else {
        const key = `${product.id}::`;
        const qty = inventoryMap.get(key) ?? product.stock ?? 0;
        const retailPrice = roundMoney(product.price ?? 0);
        const costPrice = await this.resolveCostPrice(product.id, undefined, undefined, options.unitCostFallbackMap);
        const reorder = reorderMap.get(key);

        items.push({
          productId: product.id,
          variantId: undefined,
          name: productName,
          sku: product.sku,
          barcode: product.barcode,
          category,
          quantity: qty,
          retailPrice,
          costPrice,
          retailValue: multiplyMoney(retailPrice, qty),
          costValue: costPrice !== undefined ? multiplyMoney(costPrice, qty) : undefined,
          trackInventory: true,
          reorderPoint: reorder?.reorderPoint,
          reorderQty: reorder?.reorderQty,
          defaultVendorId: reorder?.defaultVendorId,
          status: resolveStockStatus(qty, reorder?.reorderPoint, defaultThreshold),
        });
      }
    }

    return items;
  }

  /**
   * Compute retail & cost stock valuation with honest missing-cost coverage.
   */
  async getStockValuation(
    products?: InventoryReportProductInput[],
    platform: ECommercePlatform = ECommercePlatform.OFFLINE,
    options: SnapshotOptions = {}
  ): Promise<StockValuationReport> {
    const items = await this.getInventorySnapshot(products, platform, options);
    const trackedItems = items.filter(i => i.trackInventory);

    let totalUnits = 0;
    let missingCostCount = 0;
    const retailValues: number[] = [];
    const costValues: number[] = [];
    const categoryBuckets = new Map<
      string,
      { skuCount: number; units: number; retailValues: number[]; costValues: number[]; missingCostCount: number }
    >();

    for (const item of trackedItems) {
      totalUnits += item.quantity;
      retailValues.push(item.retailValue);

      if (item.costValue !== undefined) {
        costValues.push(item.costValue);
      } else {
        missingCostCount++;
      }

      const bucket = categoryBuckets.get(item.category) ?? {
        skuCount: 0,
        units: 0,
        retailValues: [],
        costValues: [],
        missingCostCount: 0,
      };
      bucket.skuCount += 1;
      bucket.units += item.quantity;
      bucket.retailValues.push(item.retailValue);
      if (item.costValue !== undefined) {
        bucket.costValues.push(item.costValue);
      } else {
        bucket.missingCostCount += 1;
      }
      categoryBuckets.set(item.category, bucket);
    }

    const totalSkus = trackedItems.length;
    const costCoveragePct = totalSkus === 0 ? 0 : Math.round(((totalSkus - missingCostCount) / totalSkus) * 100);

    const byCategory: CategoryValuationRow[] = Array.from(categoryBuckets.entries())
      .map(([category, bucket]) => ({
        category,
        skuCount: bucket.skuCount,
        units: bucket.units,
        retailValue: sumMoney(bucket.retailValues),
        costValue: sumMoney(bucket.costValues),
        missingCostCount: bucket.missingCostCount,
      }))
      .sort((a, b) => b.retailValue - a.retailValue);

    return {
      totalSkus,
      totalUnits,
      totalRetailValue: sumMoney(retailValues),
      totalCostValue: sumMoney(costValues),
      missingCostCount,
      costCoveragePct,
      byCategory,
      items: trackedItems,
    };
  }

  /**
   * Partition tracked stock into low-stock, out-of-stock, and reorder alerts.
   */
  async getLowAndOutOfStock(
    products?: InventoryReportProductInput[],
    platform: ECommercePlatform = ECommercePlatform.OFFLINE,
    defaultThreshold: number = DEFAULT_LOW_STOCK_THRESHOLD
  ): Promise<LowAndOutOfStockReport> {
    const items = await this.getInventorySnapshot(products, platform, { defaultThreshold });
    const tracked = items.filter(i => i.trackInventory);

    return {
      lowStock: tracked.filter(i => i.status === 'low_stock'),
      outOfStock: tracked.filter(i => i.status === 'out_of_stock'),
      reorderAlerts: tracked.filter(i => needsReorder(i.quantity, i.reorderPoint)),
    };
  }

  /**
   * Query the stock_movements ledger with optional date range, item, and reason filters.
   * Returns an empty summary gracefully if the table is not available yet.
   */
  async getStockMovements(filter: StockMovementFilter = {}): Promise<StockMovementQueryResult> {
    try {
      return await stockMovementRepository.queryMovements(filter);
    } catch (err) {
      this.logger.warn({ message: 'Failed to query stock movements ledger' }, err instanceof Error ? err : new Error(String(err)));
      return { movements: [], totalCount: 0, summaryByReason: {} };
    }
  }

  private async loadProducts(platform: ECommercePlatform): Promise<InventoryReportProductInput[]> {
    try {
      const productService = ProductServiceFactory.getInstance().getService(platform);
      const result = await productService.getProducts({ page: 1, limit: 1000, includeOutOfStock: true });
      return result.products;
    } catch (err) {
      this.logger.warn({ message: 'Failed to load products for inventory report' }, err instanceof Error ? err : new Error(String(err)));
      return [];
    }
  }

  private async resolveCostPrice(
    productId: string,
    variantId: string | undefined,
    catalogueCost: number | undefined,
    fallbackMap?: Map<string, number>
  ): Promise<number | undefined> {
    if (catalogueCost !== undefined && Number.isFinite(catalogueCost)) {
      return roundMoney(catalogueCost);
    }

    if (variantId) {
      try {
        const row = await productVariantRepository.findById(variantId);
        if (row?.cost_price !== null && row?.cost_price !== undefined && Number.isFinite(row.cost_price)) {
          return roundMoney(row.cost_price);
        }
      } catch {
        // SQLite variant row may not exist in offline KV-only mode
      }
    }

    if (fallbackMap) {
      const fromFallback = (variantId ? fallbackMap.get(`${productId}::${variantId}`) : undefined) ?? fallbackMap.get(productId);
      if (fromFallback !== undefined && Number.isFinite(fromFallback)) {
        return roundMoney(fromFallback);
      }
    }

    return undefined;
  }
}

export const inventoryReportingService = new InventoryReportingService();
