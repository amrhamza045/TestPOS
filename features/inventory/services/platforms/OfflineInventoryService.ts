import { InventoryServiceInterface, InventoryResult, InventoryUpdate, InventoryUpdateResult } from '../InventoryServiceInterface';
import { LoggerFactory } from '../../../../shared/services/logger/LoggerFactory';
import { withKeyedLock } from '../../../../shared/utils/keyedLock';
import { productVariantRepository, ProductVariantRow } from '../../../catalogue/repositories/ProductVariantRepository';
import { keyValueRepository } from '../../../../shared/repositories/KeyValueRepository';
import { stockMovementRepository, StockMovementReason } from '../StockMovementRepository';
import { syncEventBus } from '../../../multi-register/services/sync/SyncEventBus';

type StockItem = InventoryResult['items'][number];

/**
 * C1 contract: reasons that describe a one-shot business event with exactly
 * one line per product+variant. For these, `updateInventory` enforces
 * line-level idempotency when a reference is present, so retrying the same
 * event never moves stock twice. Other reasons (e.g. `purchase_receive`,
 * whose PO reference is legitimately reused across partial receipts) are
 * deliberately not gated — they would need a unique per-event id first.
 */
const IDEMPOTENT_REASONS = new Set<StockMovementReason>(['sale', 'return', 'damage', 'exchange']);

/**
 * Offline inventory service for local-first POS operation.
 *
 * Single source of truth (v19): stock lives only in `product_variants.inventory_quantity`.
 * There is no separate ledger and no copy in the catalogue blob. Every change is
 * written to the SQLite `stock_movements` audit table.
 *
 * A stock line is a variant. A product-level update (no variantId) applies to the
 * product's first variant, which is how single-variant (simple) products are stored.
 */
export class OfflineInventoryService implements InventoryServiceInterface {
  private initialized: boolean = false;
  private logger = LoggerFactory.getInstance().createLogger('OfflineInventoryService');

  async initialize(): Promise<boolean> {
    this.initialized = true;
    this.logger.info('Offline inventory service initialized (SQLite variant stock)');
    return true;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Stock levels for products: one row per variant. A product with no variant
   * rows is reported as a single zero line so callers always get an answer.
   */
  async getInventory(productIds: string[]): Promise<InventoryResult> {
    if (!this.initialized) {
      await this.initialize();
    }
    const rawIds = productIds.map(id => (id.startsWith('offline-') ? id.slice('offline-'.length) : id));
    const uniqueLookupIds = Array.from(new Set([...productIds, ...rawIds]));
    const rows = await productVariantRepository.findByProductIds(uniqueLookupIds);
    const items: StockItem[] = rows.map(toStockItem);
    const seen = new Set(rows.map(r => r.product_id));

    for (const productId of productIds) {
      const rawId = productId.startsWith('offline-') ? productId.slice('offline-'.length) : productId;
      if (rawId !== productId) {
        const matchingRows = rows.filter(r => r.product_id === rawId);
        for (const r of matchingRows) {
          items.push({
            productId,
            variantId: `${productId}-${r.id}`,
            quantity: r.inventory_quantity,
            sku: r.sku || undefined,
            updatedAt: new Date(r.updated_at),
          });
        }
        if (matchingRows.length === 0) items.push({ productId, quantity: 0 });
      } else if (!seen.has(productId)) {
        items.push({ productId, quantity: 0 });
      }
    }
    return { items };
  }

  /**
   * Apply stock changes and record each one in `stock_movements`.
   * Absolute values and relative adjustments both clamp at zero.
   */
  async updateInventory(updates: InventoryUpdate[]): Promise<InventoryUpdateResult> {
    if (!this.initialized) {
      await this.initialize();
    }

    return withKeyedLock('offline-inventory', async () => {
      const result: InventoryUpdateResult = { successful: 0, failed: 0, errors: [] };
      // Keys applied by this call. Duplicate lines inside one call are
      // separate order/return lines and must all apply; idempotency is
      // checked against movements recorded by earlier calls only.
      const appliedInCall = new Set<string>();

      for (const update of updates) {
        try {
          if (!Number.isFinite(update.quantity)) {
            throw new Error(`Invalid inventory quantity: ${String(update.quantity)}`);
          }

          const variant = await this.resolveVariant(update.productId, update.variantId);
          if (!variant) {
            throw new Error(`Variant not found for product ${update.productId}${update.variantId ? ` / ${update.variantId}` : ''}`);
          }

          // C1 line-level idempotency: a referenced sale/return/damage/
          // exchange line that was already recorded for this event must not
          // move stock again on retry. It counts as successful + skipped.
          // Key and audit rows use the canonical variant.product_id (not the
          // raw input id): resolveVariant strips an "offline-" prefix, so a
          // retry mixing prefixed/unprefixed ids must still hit the same row.
          const { referenceType, referenceId, reason } = update;
          const idempotencyKey =
            referenceType && referenceId && reason && IDEMPOTENT_REASONS.has(reason)
              ? `${referenceType}|${referenceId}|${reason}|${variant.product_id}|${variant.id}`
              : null;
          if (idempotencyKey && referenceType && referenceId && reason && !appliedInCall.has(idempotencyKey)) {
            const alreadyApplied = await stockMovementRepository.hasLineMovement(
              referenceType,
              referenceId,
              reason,
              variant.product_id,
              variant.id
            );
            if (alreadyApplied) {
              result.skipped = (result.skipped ?? 0) + 1;
              result.successful++;
              this.logger.info(
                `Skipped already-applied ${update.reason} stock movement for ${variant.id} (${update.referenceType}/${update.referenceId})`
              );
              continue;
            }
          }

          const before = variant.inventory_quantity;
          const delta = Math.trunc(update.quantity);
          const after = Math.max(0, update.adjustment ? before + delta : delta);
          await productVariantRepository.updateInventory(variant.id, after);
          if (idempotencyKey) appliedInCall.add(idempotencyKey);

          const movementDelta = after - before;
          if (movementDelta !== 0 || update.reason) {
            try {
              await stockMovementRepository.recordMovement({
                productId: variant.product_id,
                variantId: variant.id,
                sku: update.sku ?? variant.sku ?? null,
                delta: movementDelta,
                quantityBefore: before,
                quantityAfter: after,
                reason: update.reason ?? 'manual_adjustment',
                referenceType: update.referenceType ?? null,
                referenceId: update.referenceId ?? null,
                unitCost: update.unitCost ?? null,
                notes: update.notes ?? null,
                actorId: update.actorId ?? null,
                createdAt: Date.now(),
              });
            } catch (err) {
              // The stock change is already committed. A missing audit row is logged, never rolled back.
              this.logger.warn(
                { message: `Failed to record stock movement for ${update.productId}` },
                err instanceof Error ? err : new Error(String(err))
              );
            }
          }

          result.successful++;
          syncEventBus.emit('inventory:updated', { productId: update.productId, variantId: variant.id, quantity: after });
          this.logger.info(`Updated inventory for ${variant.id}: ${before} -> ${after}`);
        } catch (error) {
          result.failed++;
          result.errors.push({
            productId: update.productId,
            variantId: update.variantId,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      }

      return result;
    });
  }

  async getAllInventory(): Promise<InventoryResult> {
    if (!this.initialized) {
      await this.initialize();
    }
    return { items: (await productVariantRepository.findAll()).map(toStockItem) };
  }

  /** Low stock: 0 < quantity <= threshold, tracked variants only. */
  async getLowStockItems(threshold: number = 5): Promise<InventoryResult> {
    if (!this.initialized) {
      await this.initialize();
    }
    const rows = (await productVariantRepository.findAll()).filter(
      r => r.track_inventory === 1 && r.inventory_quantity > 0 && r.inventory_quantity <= threshold
    );
    return { items: rows.map(toStockItem) };
  }

  /** Out of stock: quantity <= 0, tracked variants only. */
  async getOutOfStockItems(): Promise<InventoryResult> {
    if (!this.initialized) {
      await this.initialize();
    }
    const rows = (await productVariantRepository.findAll()).filter(r => r.track_inventory === 1 && r.inventory_quantity <= 0);
    return { items: rows.map(toStockItem) };
  }

  /** Reset every variant's stock to zero. Catalogue data is kept. */
  async clearLocalInventory(): Promise<void> {
    await withKeyedLock('offline-inventory', async () => {
      for (const row of await productVariantRepository.findAll()) {
        await productVariantRepository.updateInventory(row.id, 0);
      }
      this.logger.info('Cleared all local inventory');
    });
  }

  async getInventoryStats(): Promise<{
    totalItems: number;
    totalQuantity: number;
    lowStockItems: number;
    outOfStockItems: number;
  }> {
    if (!this.initialized) {
      await this.initialize();
    }
    const rows = await productVariantRepository.findAll();
    const tracked = rows.filter(r => r.track_inventory === 1);
    return {
      totalItems: tracked.length,
      totalQuantity: tracked.reduce((sum, r) => sum + r.inventory_quantity, 0),
      lowStockItems: tracked.filter(r => r.inventory_quantity > 0 && r.inventory_quantity <= 5).length,
      outOfStockItems: tracked.filter(r => r.inventory_quantity <= 0).length,
    };
  }

  /**
   * Variant for an update: the named variant, or the product's first variant.
   * Accepts both raw SQLite IDs (`local-...`, `var-...`) and mapper-prefixed
   * IDs (`offline-local-...`, `offline-local-...-var-...`). Also backfills a
   * missing product_variants row from `offline_local_products` when present.
   */
  private async resolveVariant(productId: string, variantId?: string): Promise<ProductVariantRow | null> {
    const rawProductId = productId.startsWith('offline-') ? productId.slice('offline-'.length) : productId;
    const rawVariantId = variantId && variantId.startsWith(`${productId}-`) ? variantId.slice(productId.length + 1) : variantId;

    const candidatePairs: Array<{ pid: string; vid?: string }> = [{ pid: productId, vid: variantId }];
    if (rawProductId !== productId || rawVariantId !== variantId) {
      candidatePairs.push({ pid: rawProductId, vid: rawVariantId });
    }

    for (const pair of candidatePairs) {
      if (pair.vid) {
        const row = await productVariantRepository.findById(pair.vid);
        if (row && row.product_id === pair.pid) return row;
      } else {
        const rows = await productVariantRepository.findByProductIds([pair.pid]);
        if (rows[0]) return rows[0];
      }
    }

    const raw = await keyValueRepository.getItem('offline_local_products');
    if (raw) {
      const products = JSON.parse(raw) as Array<{
        id: string;
        variants?: Array<{ id?: string; title?: string; sku?: string; barcode?: string; price?: number; trackInventory?: boolean }>;
      }>;
      const product = products.find(p => p.id === productId || p.id === rawProductId);
      const match =
        rawVariantId || variantId ? product?.variants?.find(v => v.id === variantId || v.id === rawVariantId) : product?.variants?.[0];
      if (product && match) {
        const idToInsert = match.id || rawVariantId || variantId || `${product.id}-default`;
        await productVariantRepository.upsertMany(
          [
            {
              id: idToInsert,
              productId: product.id,
              title: match.title ?? 'Default',
              sku: match.sku || null,
              barcode: match.barcode || null,
              price: Number(match.price) || 0,
              inventoryQuantity: 0,
              trackInventory: match.trackInventory ?? true,
              taxable: true,
              isAvailable: true,
              position: 0,
            },
          ],
          { preserveStock: true }
        );
        return await productVariantRepository.findById(idToInsert);
      }
    }

    return null;
  }
}

function toStockItem(row: ProductVariantRow): StockItem {
  return {
    productId: row.product_id,
    variantId: row.id,
    quantity: row.inventory_quantity,
    sku: row.sku || undefined,
    updatedAt: new Date(row.updated_at),
  };
}

export const offlineInventoryService = new OfflineInventoryService();
