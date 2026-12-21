import { InventoryResult, InventoryUpdate, InventoryUpdateResult } from '../InventoryServiceInterface';
import { PlatformConfigRequirements } from './PlatformInventoryServiceInterface';
import { BaseInventoryService } from './BaseInventoryService';
import { ShopifyApiClient } from '../../../platform-clients/services/clients/shopify/ShopifyApiClient';

interface ShopifyVariantResponse {
  id: number | string;
  inventory_quantity?: number;
  inventory_item_id?: number | string;
  sku?: string;
  updated_at?: string;
}

interface ShopifyLocationResponse {
  id: number | string;
  active?: boolean;
}

/**
 * Shopify-specific inventory service implementation.
 */
export class ShopifyInventoryService extends BaseInventoryService {
  private apiClient = ShopifyApiClient.getInstance();

  getConfigRequirements(): PlatformConfigRequirements {
    return {
      required: ['storeUrl', 'accessToken'],
      optional: ['apiVersion'],
    };
  }

  async getInventory(productIds: string[]): Promise<InventoryResult> {
    if (!this.isInitialized()) {
      throw new Error('Shopify inventory service not initialized');
    }

    const items: InventoryResult['items'] = [];
    let lastError: unknown;
    let succeeded = 0;

    for (const productId of productIds) {
      try {
        const data = await this.apiClient.get<{ variants?: ShopifyVariantResponse[] }>(`products/${productId}/variants.json`);
        succeeded++;

        if (Array.isArray(data.variants)) {
          for (const variant of data.variants) {
            items.push({
              productId,
              variantId: variant.id.toString(),
              quantity: variant.inventory_quantity ?? 0,
              sku: variant.sku,
              updatedAt: variant.updated_at ? new Date(variant.updated_at) : undefined,
            });
          }
        }
      } catch (error) {
        lastError = error;
        this.logger.error(
          { message: `Error fetching Shopify inventory for product ${productId}` },
          error instanceof Error ? error : new Error(String(error))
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
      throw new Error('Shopify inventory service not initialized');
    }

    const result: InventoryUpdateResult = {
      successful: 0,
      failed: 0,
      errors: [],
    };

    const locationId = await this.getFirstLocationId();

    for (const update of updates) {
      try {
        if (!update.variantId) {
          result.failed++;
          result.errors.push({
            productId: update.productId,
            error: 'Variant ID is required for Shopify inventory updates',
          });
          continue;
        }

        const inventoryItemId = await this.getInventoryItemId(update.variantId);
        if (!inventoryItemId) {
          result.failed++;
          result.errors.push({
            productId: update.productId,
            variantId: update.variantId,
            error: 'Could not find inventory item ID for variant',
          });
          continue;
        }

        if (!locationId) {
          result.failed++;
          result.errors.push({
            productId: update.productId,
            variantId: update.variantId,
            error: 'Could not find location ID for inventory adjustment',
          });
          continue;
        }

        if (update.adjustment) {
          await this.apiClient.post('inventory_levels/adjust.json', {
            inventory_item_id: inventoryItemId,
            location_id: locationId,
            available_adjustment: update.quantity,
          });
        } else {
          await this.apiClient.post('inventory_levels/set.json', {
            inventory_item_id: inventoryItemId,
            location_id: locationId,
            available: update.quantity,
          });
        }
        result.successful++;
      } catch (error) {
        this.logger.error(
          { message: `Error updating Shopify inventory for product ${update.productId}` },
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

  private async getInventoryItemId(variantId: string): Promise<string | null> {
    try {
      const data = await this.apiClient.get<{ variant?: ShopifyVariantResponse }>(`variants/${variantId}.json`);
      return data.variant?.inventory_item_id?.toString() ?? null;
    } catch (error) {
      this.logger.error(
        { message: `Error getting inventory item ID for variant ${variantId}` },
        error instanceof Error ? error : new Error(String(error))
      );
      return null;
    }
  }

  private async getFirstLocationId(): Promise<string | null> {
    try {
      const data = await this.apiClient.get<{ locations?: ShopifyLocationResponse[] }>('locations.json');
      const location = data.locations?.find(loc => loc.active);
      return location?.id?.toString() ?? null;
    } catch (error) {
      this.logger.error({ message: 'Error getting location ID' }, error instanceof Error ? error : new Error(String(error)));
      return null;
    }
  }
}
