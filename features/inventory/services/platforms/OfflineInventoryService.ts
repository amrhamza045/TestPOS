import { InventoryServiceInterface, InventoryResult, InventoryUpdate, InventoryUpdateResult } from '../InventoryServiceInterface';
import { LoggerFactory } from '../../../../shared/services/logger/LoggerFactory';
import { keyValueRepository } from '../../../../shared/repositories/KeyValueRepository';
import { withKeyedLock } from '../../../../shared/utils/keyedLock';
import { ECommercePlatform } from '../../../../shared/utils/platforms';
import { ProductServiceFactory } from '../../../catalogue/services/product/ProductServiceFactory';
import type { Product } from '../../../catalogue/services/product/ProductServiceInterface';
import { instoreApiConfig } from '../../../multi-register/services/InstoreApiConfig';
import { stockMovementRepository } from '../StockMovementRepository';

const INVENTORY_STORAGE_KEY = 'offline_local_inventory';
const KEY_SEPARATOR = '::';

interface InventoryEntry {
  quantity: number;
  sku?: string;
  updatedAt: Date;
}

interface OfflineCatalogueAdapter {
  getProductById: (productId: string) => Promise<Product | null>;
  updateProduct: (productId: string, productData: Partial<Product>) => Promise<Product>;
}

const getOfflineCatalogueAdapter = (): OfflineCatalogueAdapter | null => {
  if (instoreApiConfig.isClient) return null;
  const service = ProductServiceFactory.getInstance().getService(ECommercePlatform.OFFLINE);
  if (
    service &&
    typeof (service as Partial<OfflineCatalogueAdapter>).getProductById === 'function' &&
    typeof (service as Partial<OfflineCatalogueAdapter>).updateProduct === 'function'
  ) {
    return service as unknown as OfflineCatalogueAdapter;
  }
  return null;
};

/**
 * Composite storage identity (INV-01): variants of the same product are
 * distinct stock lines — `productId::variantId`. Product-level entries keep
 * the plain `productId` key so legacy rows stay readable as product totals.
 */
const inventoryKey = (productId: string, variantId?: string): string =>
  variantId ? `${productId}${KEY_SEPARATOR}${variantId}` : productId;

const parseInventoryKey = (key: string): { productId: string; variantId?: string } => {
  const sep = key.indexOf(KEY_SEPARATOR);
  return sep === -1 ? { productId: key } : { productId: key.slice(0, sep), variantId: key.slice(sep + KEY_SEPARATOR.length) };
};

/**
 * Offline inventory service for local-first POS operation.
 * Persists stock lines in KV (`offline_local_inventory`), keeps offline
 * catalogue variant stock in sync without wiping unseeded items, and logs
 * every change to the SQLite `stock_movements` audit table.
 */
export class OfflineInventoryService implements InventoryServiceInterface {
  private initialized: boolean = false;
  private inventory: Map<string, InventoryEntry> = new Map();
  private logger = LoggerFactory.getInstance().createLogger('OfflineInventoryService');

  async initialize(): Promise<boolean> {
    try {
      const storedInventory = await keyValueRepository.getItem(INVENTORY_STORAGE_KEY);
      if (storedInventory) {
        const parsed = JSON.parse(storedInventory) as Record<string, { quantity?: number; sku?: string; updatedAt?: string }>;
        this.inventory = new Map(
          Object.entries(parsed).map(([key, value]) => [
            key,
            {
              quantity: typeof value?.quantity === 'number' && Number.isFinite(value.quantity) ? value.quantity : 0,
              sku: value?.sku,
              updatedAt: value?.updatedAt ? new Date(value.updatedAt) : new Date(),
            },
          ])
        );
        this.logger.info(`Loaded ${this.inventory.size} inventory items from local storage`);
      } else {
        this.inventory = new Map();
      }

      this.initialized = true;
      this.logger.info('Offline inventory service initialized (local-only mode)');
      return true;
    } catch (error) {
      this.logger.error(
        { message: 'Error initializing offline inventory service' },
        error instanceof Error ? error : new Error(String(error))
      );
      this.initialized = false;
      return false;
    }
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Get inventory levels for products (from local storage, seeded with catalogue variants if absent).
   */
  async getInventory(productIds: string[]): Promise<InventoryResult> {
    if (!this.initialized) {
      await this.initialize();
    }

    const catalogue = getOfflineCatalogueAdapter();
    const items: InventoryResult['items'] = [];

    for (const productId of productIds) {
      // Emit every stored stock line for the product — product-level entry and each
      // variant entry — so distinct variants never collapse into one row.
      const entries = Array.from(this.inventory.entries()).filter(([key]) => parseInventoryKey(key).productId === productId);
      const seenVariantIds = new Set<string>();

      for (const [key, item] of entries) {
        const { variantId } = parseInventoryKey(key);
        if (variantId) seenVariantIds.add(variantId);
        items.push({
          productId,
          variantId,
          quantity: item.quantity,
          sku: item.sku || undefined,
          updatedAt: item.updatedAt,
        });
      }

      if (catalogue) {
        const product = await catalogue.getProductById(productId).catch(() => null);
        if (product && product.variants.length > 0) {
          for (const variant of product.variants) {
            if (seenVariantIds.has(variant.id)) continue;
            // If only a legacy product-level entry exists for a single-variant product, do not duplicate it.
            if (product.variants.length === 1 && entries.length > 0) continue;
            items.push({
              productId,
              variantId: variant.id,
              quantity: variant.inventoryQuantity ?? 0,
              sku: variant.sku || undefined,
            });
          }
          if (entries.length > 0 || product.variants.length > 0) {
            continue;
          }
        }
      }

      if (entries.length === 0) {
        items.push({ productId, quantity: 0 });
      }
    }

    return { items };
  }

  /**
   * Update inventory levels atomically under a lock, seeding unseeded items
   * from catalogue stock before applying relative deltas, and recording each
   * change in `stock_movements`.
   */
  async updateInventory(updates: InventoryUpdate[]): Promise<InventoryUpdateResult> {
    if (!this.initialized) {
      await this.initialize();
    }

    return withKeyedLock('offline-inventory', async () => {
      const result: InventoryUpdateResult = {
        successful: 0,
        failed: 0,
        errors: [],
      };

      const catalogue = getOfflineCatalogueAdapter();
      const now = new Date();
      const pendingMovements: Array<{
        update: InventoryUpdate;
        quantityBefore: number;
        quantityAfter: number;
        sku?: string;
      }> = [];
      const catalogueUpdates = new Map<string, Product>();

      for (const update of updates) {
        try {
          if (!Number.isFinite(update.quantity)) {
            throw new Error(`Invalid inventory quantity: ${String(update.quantity)}`);
          }

          const key = inventoryKey(update.productId, update.variantId);
          let currentItem = this.inventory.get(key);

          // Load catalogue product once per productId when available so we can
          // seed unseeded entries (preventing 0 + delta stock wipe) and sync back.
          let product: Product | null = catalogueUpdates.get(update.productId) ?? null;
          if (!product && catalogue) {
            product = await catalogue.getProductById(update.productId).catch(() => null);
          }

          const matchedVariant = product?.variants.find((v, idx) => (update.variantId ? v.id === update.variantId : idx === 0));

          if (!currentItem) {
            currentItem = {
              quantity: matchedVariant?.inventoryQuantity ?? 0,
              sku: update.sku ?? matchedVariant?.sku,
              updatedAt: now,
            };
          }

          const quantityBefore = currentItem.quantity;
          const rawNext = update.adjustment ? quantityBefore + Math.trunc(update.quantity) : Math.trunc(update.quantity);
          const newQuantity = Math.max(0, rawNext);
          const resolvedSku = update.sku ?? currentItem.sku ?? matchedVariant?.sku;

          this.inventory.set(key, {
            quantity: newQuantity,
            sku: resolvedSku,
            updatedAt: now,
          });

          pendingMovements.push({
            update,
            quantityBefore,
            quantityAfter: newQuantity,
            sku: resolvedSku,
          });

          if (product && matchedVariant) {
            const variants = product.variants.map((v, idx) =>
              (update.variantId ? v.id === update.variantId : idx === 0) ? { ...v, inventoryQuantity: newQuantity } : v
            );
            catalogueUpdates.set(product.id, { ...product, variants });
          }

          result.successful++;
          this.logger.info(`Updated inventory for ${key}: ${quantityBefore} -> ${newQuantity}`);
        } catch (error) {
          result.failed++;
          result.errors.push({
            productId: update.productId,
            variantId: update.variantId,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      }

      await this.saveInventoryToStorage();

      // Keep local product catalogue stock in sync with applied updates
      if (catalogue) {
        for (const [productId, updatedProduct] of catalogueUpdates.entries()) {
          await catalogue.updateProduct(productId, { variants: updatedProduct.variants }).catch(err => {
            this.logger.warn(
              { message: `Failed to sync catalogue stock for product ${productId}` },
              err instanceof Error ? err : new Error(String(err))
            );
          });
        }
      }

      // Best-effort audit ledger write — never abort committed stock updates
      // if the database is unmigrated or unavailable in isolated unit tests.
      for (const movement of pendingMovements) {
        const delta = movement.quantityAfter - movement.quantityBefore;
        if (delta === 0 && !movement.update.reason) continue;
        try {
          await stockMovementRepository.recordMovement({
            productId: movement.update.productId,
            variantId: movement.update.variantId ?? '',
            sku: movement.sku ?? null,
            delta,
            quantityBefore: movement.quantityBefore,
            quantityAfter: movement.quantityAfter,
            reason: movement.update.reason ?? 'manual_adjustment',
            referenceType: movement.update.referenceType ?? null,
            referenceId: movement.update.referenceId ?? null,
            unitCost: movement.update.unitCost ?? null,
            notes: movement.update.notes ?? null,
            actorId: movement.update.actorId ?? null,
            createdAt: now.getTime(),
          });
        } catch (err) {
          this.logger.warn(
            { message: `Failed to record stock movement for ${movement.update.productId}` },
            err instanceof Error ? err : new Error(String(err))
          );
        }
      }

      return result;
    });
  }

  /**
   * Get all stored inventory items
   */
  async getAllInventory(): Promise<InventoryResult> {
    if (!this.initialized) {
      await this.initialize();
    }

    const items = Array.from(this.inventory.entries()).map(([key, data]) => ({
      ...parseInventoryKey(key),
      quantity: data.quantity,
      sku: data.sku,
      updatedAt: data.updatedAt,
    }));

    return { items };
  }

  /**
   * Get low stock items (0 < quantity <= threshold)
   */
  async getLowStockItems(threshold: number = 5): Promise<InventoryResult> {
    if (!this.initialized) {
      await this.initialize();
    }

    const items = Array.from(this.inventory.entries())
      .filter(([, data]) => data.quantity > 0 && data.quantity <= threshold)
      .map(([key, data]) => ({
        ...parseInventoryKey(key),
        quantity: data.quantity,
        sku: data.sku,
        updatedAt: data.updatedAt,
      }));

    return { items };
  }

  /**
   * Get out of stock items (quantity <= 0)
   */
  async getOutOfStockItems(): Promise<InventoryResult> {
    if (!this.initialized) {
      await this.initialize();
    }

    const items = Array.from(this.inventory.entries())
      .filter(([, data]) => data.quantity <= 0)
      .map(([key, data]) => ({
        ...parseInventoryKey(key),
        quantity: data.quantity,
        sku: data.sku,
        updatedAt: data.updatedAt,
      }));

    return { items };
  }

  /**
   * Clear all local inventory
   */
  async clearLocalInventory(): Promise<void> {
    await withKeyedLock('offline-inventory', async () => {
      this.inventory.clear();
      await keyValueRepository.removeItem(INVENTORY_STORAGE_KEY);
      this.logger.info('Cleared all local inventory');
    });
  }

  /**
   * Get inventory statistics
   */
  async getInventoryStats(): Promise<{
    totalItems: number;
    totalQuantity: number;
    lowStockItems: number;
    outOfStockItems: number;
  }> {
    if (!this.initialized) {
      await this.initialize();
    }

    const items = Array.from(this.inventory.values());
    const totalItems = items.length;
    const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
    const lowStockItems = items.filter(item => item.quantity <= 5 && item.quantity > 0).length;
    const outOfStockItems = items.filter(item => item.quantity === 0).length;

    return {
      totalItems,
      totalQuantity,
      lowStockItems,
      outOfStockItems,
    };
  }

  private async saveInventoryToStorage(): Promise<void> {
    const obj = Object.fromEntries(this.inventory);
    await keyValueRepository.setItem(INVENTORY_STORAGE_KEY, JSON.stringify(obj));
  }
}

export const offlineInventoryService = new OfflineInventoryService();
