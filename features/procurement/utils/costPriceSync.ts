/**
 * Updates variant/product costPrice using Moving Weighted Average Cost (WAC)
 * when goods are received. Works for both SQLite product_variants and
 * OfflineProductService KV catalogue. Never throws — cost-sync failure must
 * never roll back a committed physical goods receipt.
 */

import { db } from '../../../shared/utils/db';
import { LoggerFactory } from '../../../shared/services/logger/LoggerFactory';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { ProductServiceFactory } from '../../catalogue/services/product/ProductServiceFactory';
import type { OfflineProductService } from '../../catalogue/services/product/platforms/OfflineProductService';
import { computeWeightedAverageCost } from './purchasePricing';

const logger = LoggerFactory.getInstance().createLogger('costPriceSync');

export interface CostUpdateLine {
  productId: string;
  variantId: string | null;
  receivedQty: number;
  landedUnitCost: number;
  /** True only when the preceding inventory push succeeded locally. */
  stockIncremented?: boolean;
}

export async function applyWeightedAverageCostUpdates(platform: ECommercePlatform, lines: ReadonlyArray<CostUpdateLine>): Promise<void> {
  for (const line of lines) {
    if (line.receivedQty <= 0 || !Number.isFinite(line.landedUnitCost) || line.landedUnitCost <= 0) {
      continue;
    }

    // 1. Update SQLite product_variants row when present.
    try {
      const target = line.variantId
        ? await db.getFirstAsync<{ id: string; cost_price: number | null; inventory_quantity: number }>(
            'SELECT id, cost_price, inventory_quantity FROM product_variants WHERE id = ?',
            [line.variantId]
          )
        : await db.getFirstAsync<{ id: string; cost_price: number | null; inventory_quantity: number }>(
            'SELECT id, cost_price, inventory_quantity FROM product_variants WHERE product_id = ? ORDER BY position ASC LIMIT 1',
            [line.productId]
          );

      if (target) {
        const nextCost = computeWeightedAverageCost(target.inventory_quantity, target.cost_price, line.receivedQty, line.landedUnitCost);
        if (nextCost !== null) {
          await db.runAsync('UPDATE product_variants SET cost_price = ?, updated_at = ? WHERE id = ?', [nextCost, Date.now(), target.id]);
        }
      }
    } catch (err) {
      logger.warn({
        message: `SQLite cost_price update skipped for ${line.productId}/${line.variantId ?? ''}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    }

    // 2. Keep OfflineProductService catalogue costPrice in sync when running offline.
    if (platform === ECommercePlatform.OFFLINE) {
      try {
        const service = ProductServiceFactory.getInstance().getService(ECommercePlatform.OFFLINE) as Partial<OfflineProductService>;
        if (typeof service.getProductById !== 'function' || typeof service.updateProduct !== 'function') {
          continue;
        }
        const product = await service.getProductById(line.productId);
        if (!product || !Array.isArray(product.variants) || product.variants.length === 0) continue;

        const targetIdx = line.variantId ? product.variants.findIndex(v => v.id === line.variantId) : 0;
        if (targetIdx < 0) continue;

        const updatedVariants = product.variants.map((v, idx) => {
          if (idx !== targetIdx) return v;
          // Only back out receivedQty when the preceding inventory push actually incremented stock.
          const preReceiptQty =
            line.stockIncremented === false
              ? Math.max(0, v.inventoryQuantity ?? 0)
              : Math.max(0, (v.inventoryQuantity ?? 0) - line.receivedQty);
          const nextCost = computeWeightedAverageCost(preReceiptQty, v.costPrice ?? null, line.receivedQty, line.landedUnitCost);
          return nextCost !== null ? { ...v, costPrice: nextCost } : v;
        });

        await service.updateProduct(product.id, { variants: updatedVariants });
      } catch (err) {
        logger.warn({
          message: `Offline catalogue costPrice update skipped for ${line.productId}: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }
  }
}
