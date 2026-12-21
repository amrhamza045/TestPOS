import type { Product } from '../../catalogue/services/product/ProductServiceInterface';
import type { OrderItemRow } from '../../orders-sync/repositories/OrderItemRepository';
import { fromMinorUnits, safePercent, toMinorUnits } from './reportMoney';
import type { NormalizedOrderMetrics } from './salesReportAggregator';
import type { CategoryPerformanceRow, ProductPerformanceRow, ProductsTabReport } from './reportTypes';

interface VariantMeta {
  product: Product;
  sku: string | null;
  category: string;
  stock: number | null;
  costPrice: number | null;
}

const DEFAULT_TOP_LIMIT = 20;
const DEFAULT_SLOW_LIMIT = 20;

function resolveProductCategory(product: Product, categoryNameById: Map<string, string>): string {
  const type = product.productType?.trim();
  if (type) return type;
  if (product.categoryIds?.length) {
    for (const cid of product.categoryIds) {
      const name = categoryNameById.get(cid);
      if (name?.trim()) return name.trim();
    }
  }
  return 'Uncategorized';
}

function buildVariantMetaIndex(
  products: Product[],
  categoryNameById: Map<string, string>
): {
  byVariant: Map<string, VariantMeta>;
  byProduct: Map<string, VariantMeta>;
} {
  const byVariant = new Map<string, VariantMeta>();
  const byProduct = new Map<string, VariantMeta>();

  for (const product of products) {
    const category = resolveProductCategory(product, categoryNameById);
    const totalStock = product.variants.reduce((sum, v) => sum + (Number.isFinite(v.inventoryQuantity) ? v.inventoryQuantity : 0), 0);
    const firstVariant = product.variants[0];
    const firstCost =
      typeof firstVariant?.costPrice === 'number' && Number.isFinite(firstVariant.costPrice) && firstVariant.costPrice > 0
        ? firstVariant.costPrice
        : null;

    byProduct.set(product.id, {
      product,
      sku: firstVariant?.sku?.trim() || null,
      category,
      stock: product.variants.length > 0 ? totalStock : null,
      costPrice: firstCost,
    });

    for (const variant of product.variants) {
      const cost =
        typeof variant.costPrice === 'number' && Number.isFinite(variant.costPrice) && variant.costPrice > 0 ? variant.costPrice : null;
      byVariant.set(`${product.id}::${variant.id}`, {
        product,
        sku: variant.sku?.trim() || null,
        category,
        stock: Number.isFinite(variant.inventoryQuantity) ? variant.inventoryQuantity : null,
        costPrice: cost,
      });
    }
  }

  return { byVariant, byProduct };
}

function lookupUnitCost(
  productId: string,
  variantId: string | null,
  meta: VariantMeta | undefined,
  fallbackUnitCostMap?: Map<string, number>
): number | null {
  if (meta?.costPrice !== null && meta?.costPrice !== undefined && meta.costPrice > 0) {
    return meta.costPrice;
  }
  if (fallbackUnitCostMap) {
    if (variantId) {
      const variantCost = fallbackUnitCostMap.get(`${productId}::${variantId}`);
      if (typeof variantCost === 'number' && variantCost > 0) return variantCost;
    }
    const productCost = fallbackUnitCostMap.get(productId);
    if (typeof productCost === 'number' && productCost > 0) return productCost;
  }
  return null;
}

export interface ProductReportInput {
  metrics: NormalizedOrderMetrics[];
  orderItems: OrderItemRow[];
  products: Product[];
  categoryNameById: Map<string, string>;
  currencyCode: string;
  fallbackUnitCostMap?: Map<string, number>;
  topLimit?: number;
  slowLimit?: number;
  notice?: string;
}

/**
 * Compute top sellers, slow movers, and category breakdown from local
 * paid/synced order items joined with the active catalogue.
 * Never fabricates 100% margins when costPrice is missing.
 */
export function buildProductsReport(input: ProductReportInput): ProductsTabReport {
  const {
    metrics,
    orderItems,
    products,
    categoryNameById,
    currencyCode,
    fallbackUnitCostMap,
    topLimit = DEFAULT_TOP_LIMIT,
    slowLimit = DEFAULT_SLOW_LIMIT,
    notice,
  } = input;

  const { byVariant, byProduct } = buildVariantMetaIndex(products, categoryNameById);
  const countedOrderIds = new Set(metrics.filter(m => m.countsAsOrder).map(m => m.order.id));
  const exchangeFactorByOrder = new Map<string, number>();
  for (const m of metrics) {
    if (!m.isExchangeOrder) {
      exchangeFactorByOrder.set(m.order.id, 1);
    } else if (m.totalMinor > 0 && m.netCollectedMinor > 0) {
      exchangeFactorByOrder.set(m.order.id, m.netCollectedMinor / m.totalMinor);
    }
  }

  interface ProdAcc {
    productId: string;
    variantId: string | null;
    name: string;
    sku: string | null;
    category: string;
    unitsSold: number;
    orderIds: Set<string>;
    revenueMinor: number;
    currentStock: number | null;
    unitCost: number | null;
    cogsMinor: number;
    unitsWithCost: number;
  }

  const productMap = new Map<string, ProdAcc>();
  let totalRevenueMinor = 0;
  let totalUnitsSold = 0;
  let totalUnitsWithCost = 0;

  for (const item of orderItems) {
    if (!countedOrderIds.has(item.order_id)) continue;
    const key = item.variant_id ? `${item.product_id}::${item.variant_id}` : item.product_id;
    const meta = (item.variant_id ? byVariant.get(key) : undefined) ?? byProduct.get(item.product_id);
    const factor = exchangeFactorByOrder.get(item.order_id) ?? 1;
    const lineRevenueMinor = Math.round(toMinorUnits(item.price, currencyCode) * item.quantity * factor);
    const unitCost = lookupUnitCost(item.product_id, item.variant_id, meta, fallbackUnitCostMap);

    const acc = productMap.get(key) ?? {
      productId: item.product_id,
      variantId: item.variant_id,
      name: item.name,
      sku: item.sku?.trim() || meta?.sku || null,
      category: meta?.category || 'Uncategorized',
      unitsSold: 0,
      orderIds: new Set<string>(),
      revenueMinor: 0,
      currentStock: meta?.stock ?? null,
      unitCost,
      cogsMinor: 0,
      unitsWithCost: 0,
    };

    acc.unitsSold += item.quantity;
    acc.orderIds.add(item.order_id);
    acc.revenueMinor += lineRevenueMinor;
    if (unitCost !== null) {
      acc.unitCost = unitCost;
      acc.cogsMinor += toMinorUnits(unitCost, currencyCode) * item.quantity;
      acc.unitsWithCost += item.quantity;
      totalUnitsWithCost += item.quantity;
    }

    productMap.set(key, acc);
    totalRevenueMinor += lineRevenueMinor;
    totalUnitsSold += item.quantity;
  }

  const allRows: ProductPerformanceRow[] = Array.from(productMap.values()).map(acc => {
    const revenue = fromMinorUnits(acc.revenueMinor, currencyCode);
    const hasFullCost = acc.unitsSold > 0 && acc.unitsWithCost === acc.unitsSold;
    const cogs = hasFullCost ? fromMinorUnits(acc.cogsMinor, currencyCode) : null;
    const grossProfit = hasFullCost ? fromMinorUnits(acc.revenueMinor - acc.cogsMinor, currencyCode) : null;
    const marginPct = hasFullCost && acc.revenueMinor > 0 ? safePercent(acc.revenueMinor - acc.cogsMinor, acc.revenueMinor) : null;

    return {
      productId: acc.productId,
      variantId: acc.variantId,
      name: acc.name,
      sku: acc.sku,
      category: acc.category,
      unitsSold: acc.unitsSold,
      orderCount: acc.orderIds.size,
      revenue,
      revenueSharePct: safePercent(acc.revenueMinor, totalRevenueMinor),
      currentStock: acc.currentStock,
      unitCost: acc.unitCost,
      cogs,
      grossProfit,
      marginPct,
    };
  });

  const topSellers = [...allRows].sort((a, b) => b.revenue - a.revenue || b.unitsSold - a.unitsSold).slice(0, topLimit);

  // Slow movers include unsold catalogue items with stock on hand plus lowest-selling active items.
  const soldProductIds = new Set(Array.from(productMap.values()).map(a => a.productId));
  const unsoldRows: ProductPerformanceRow[] = [];
  for (const product of products) {
    if (soldProductIds.has(product.id)) continue;
    const meta = byProduct.get(product.id);
    if (!meta || (meta.stock !== null && meta.stock <= 0)) continue;
    unsoldRows.push({
      productId: product.id,
      variantId: null,
      name: product.title,
      sku: meta.sku,
      category: meta.category,
      unitsSold: 0,
      orderCount: 0,
      revenue: 0,
      revenueSharePct: 0,
      currentStock: meta.stock,
      unitCost: meta.costPrice,
      cogs: null,
      grossProfit: null,
      marginPct: null,
    });
  }

  const slowMovers = [...unsoldRows, ...[...allRows].sort((a, b) => a.unitsSold - b.unitsSold || a.revenue - b.revenue)].slice(
    0,
    slowLimit
  );

  // Category aggregation
  const categoryMap = new Map<
    string,
    { units: number; revenueMinor: number; productIds: Set<string>; cogsMinor: number; unitsWithCost: number }
  >();

  for (const acc of productMap.values()) {
    const entry = categoryMap.get(acc.category) ?? {
      units: 0,
      revenueMinor: 0,
      productIds: new Set<string>(),
      cogsMinor: 0,
      unitsWithCost: 0,
    };
    entry.units += acc.unitsSold;
    entry.revenueMinor += acc.revenueMinor;
    entry.productIds.add(acc.productId);
    entry.cogsMinor += acc.cogsMinor;
    entry.unitsWithCost += acc.unitsWithCost;
    categoryMap.set(acc.category, entry);
  }

  const categoryBreakdown: CategoryPerformanceRow[] = Array.from(categoryMap.entries())
    .map(([category, data]) => {
      const hasFullCost = data.units > 0 && data.unitsWithCost === data.units;
      return {
        category,
        unitsSold: data.units,
        revenue: fromMinorUnits(data.revenueMinor, currencyCode),
        sharePct: safePercent(data.revenueMinor, totalRevenueMinor),
        productCount: data.productIds.size,
        cogs: hasFullCost ? fromMinorUnits(data.cogsMinor, currencyCode) : null,
        grossProfit: hasFullCost ? fromMinorUnits(data.revenueMinor - data.cogsMinor, currencyCode) : null,
        marginPct: hasFullCost && data.revenueMinor > 0 ? safePercent(data.revenueMinor - data.cogsMinor, data.revenueMinor) : null,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  return {
    available: true,
    totalUnitsSold,
    totalProductRevenue: fromMinorUnits(totalRevenueMinor, currencyCode),
    uniqueProductsSold: productMap.size,
    costCoveragePct: safePercent(totalUnitsWithCost, totalUnitsSold),
    topSellers,
    slowMovers,
    categoryBreakdown,
    notice,
  };
}
