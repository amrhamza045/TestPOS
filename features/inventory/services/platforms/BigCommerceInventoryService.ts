import { InventoryResult, InventoryUpdate, InventoryUpdateResult } from '../InventoryServiceInterface';
import { PlatformConfigRequirements } from './PlatformInventoryServiceInterface';
import { BaseInventoryService } from './BaseInventoryService';
import { BigCommerceApiClient } from '../../../platform-clients/services/clients/bigcommerce/BigCommerceApiClient';

interface BigCommerceVariantInventory {
  id: number | string;
  inventory_level?: number;
  sku?: string;
  date_modified?: string;
}

interface BigCommerceProductInventory {
  id: number | string;
  inventory_level?: number;
  sku?: string;
  date_modified?: string;
  variants?: BigCommerceVariantInventory[];
}

interface BigCommerceProductInventoryResponse {
  data?: BigCommerceProductInventory;
}

/**
 * BigCommerce-specific inventory service implementation.
 */
export class BigCommerceInventoryService extends BaseInventoryService {
  private apiClient = BigCommerceApiClient.getInstance();

  getConfigRequirements(): PlatformConfigRequirements {
    return {
      required: ['storeHash', 'accessToken', 'clientId'],
      optional: [],
    };
  }

  async getInventory(productIds: string[]): Promise<InventoryResult> {
    if (!this.isInitialized()) {
      throw new Error('BigCommerce inventory service not initialized');
    }

    const items: InventoryResult['items'] = [];
    let lastError: unknown;
    let succeeded = 0;

    for (const productId of productIds) {
      try {
        const data = await this.apiClient.get<BigCommerceProductInventoryResponse>(`catalog/products/${productId}?include=variants`);
        succeeded++;
        const product = data.data;
        if (!product) continue;

        if (!product.variants || product.variants.length === 0) {
          items.push({
            productId: product.id.toString(),
            quantity: product.inventory_level ?? 0,
            sku: product.sku,
            updatedAt: product.date_modified ? new Date(product.date_modified) : undefined,
          });
        } else {
          for (const variant of product.variants) {
            items.push({
              productId: product.id.toString(),
              variantId: variant.id.toString(),
              quantity: variant.inventory_level ?? 0,
              sku: variant.sku,
              updatedAt:
                variant.date_modified || product.date_modified ? new Date(variant.date_modified || product.date_modified!) : undefined,
            });
          }
        }
      } catch (err) {
        lastError = err;
        this.logger.error(
          { message: `Failed to fetch BigCommerce product ${productId}` },
          err instanceof Error ? err : new Error(String(err))
        );
      }
    }

    if (productIds.length > 0 && succeeded === 0 && lastError) {
      throw lastError instanceof Error ? lastError : new Error(String(lastError));
    }

    return { items };
  }

  async updateInventory(updates: InventoryUpdate[]): Promise<InventoryUpdateResult> {
    if (!this.isInitialized()) {
      throw new Error('BigCommerce inventory service not initialized');
    }

    const result: InventoryUpdateResult = {
      successful: 0,
      failed: 0,
      errors: [],
    };

    for (const update of updates) {
      try {
        let newInventory = Math.max(0, update.quantity);

        if (update.adjustment) {
          const inventory = await this.getInventory([update.productId]);
          const item = inventory.items.find(
            i => i.productId === update.productId && (update.variantId ? i.variantId === update.variantId : !i.variantId)
          );
          if (!item) {
            throw new Error(`Could not resolve current stock for product ${update.productId}`);
          }
          newInventory = Math.max(0, item.quantity + update.quantity);
        }

        if (update.variantId) {
          await this.apiClient.put(`catalog/products/${update.productId}/variants/${update.variantId}`, { inventory_level: newInventory });
        } else {
          await this.apiClient.put(`catalog/products/${update.productId}`, {
            inventory_level: newInventory,
            inventory_tracking: 'product',
          });
        }
        result.successful++;
      } catch (error) {
        this.logger.error(
          { message: `Error updating BigCommerce inventory for product ${update.productId}` },
          error instanceof Error ? error : new Error(String(error))
        );
        result.failed++;
        result.errors.push({
          productId: update.productId,
          variantId: update.variantId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return result;
  }
}
