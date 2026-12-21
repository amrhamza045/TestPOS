import { InventoryResult, InventoryUpdate, InventoryUpdateResult } from '../InventoryServiceInterface';
import { PlatformConfigRequirements } from './PlatformInventoryServiceInterface';
import { BaseInventoryService } from './BaseInventoryService';
import { WooCommerceApiClient } from '../../../platform-clients/services/clients/woocommerce/WooCommerceApiClient';

interface WooCommerceInventoryProduct {
  id: number | string;
  type?: string;
  stock_quantity?: number;
  sku?: string;
  date_modified?: string;
  variations?: Array<number | string>;
}

interface WooCommerceInventoryVariation {
  id: number | string;
  stock_quantity?: number;
  sku?: string;
  date_modified?: string;
}

/**
 * WooCommerce-specific inventory service implementation.
 */
export class WooCommerceInventoryService extends BaseInventoryService {
  private apiClient = WooCommerceApiClient.getInstance();

  getConfigRequirements(): PlatformConfigRequirements {
    return {
      required: ['storeUrl', 'apiKey', 'apiSecret'],
      optional: [],
    };
  }

  async getInventory(productIds: string[]): Promise<InventoryResult> {
    if (!this.isInitialized()) {
      throw new Error('WooCommerce inventory service not initialized');
    }

    if (productIds.length === 0) {
      return { items: [] };
    }

    const items: InventoryResult['items'] = [];
    const idsParam = productIds.join(',');
    const products = await this.apiClient.get<WooCommerceInventoryProduct[]>(`products?include=${idsParam}`);

    for (const product of products) {
      if (product.type === 'simple') {
        items.push({
          productId: product.id.toString(),
          quantity: product.stock_quantity ?? 0,
          sku: product.sku,
          updatedAt: product.date_modified ? new Date(product.date_modified) : undefined,
        });
      } else if (product.type === 'variable' && product.variations && product.variations.length > 0) {
        try {
          const variations = await this.apiClient.get<WooCommerceInventoryVariation[]>(`products/${product.id}/variations`);
          for (const variant of variations) {
            items.push({
              productId: product.id.toString(),
              variantId: variant.id.toString(),
              quantity: variant.stock_quantity ?? 0,
              sku: variant.sku,
              updatedAt: variant.date_modified ? new Date(variant.date_modified) : undefined,
            });
          }
        } catch (error) {
          this.logger.error(
            { message: `Error fetching WooCommerce variations for product ${product.id}` },
            error instanceof Error ? error : new Error(String(error))
          );
        }
      }
    }

    return { items };
  }

  async updateInventory(updates: InventoryUpdate[]): Promise<InventoryUpdateResult> {
    if (!this.isInitialized()) {
      throw new Error('WooCommerce inventory service not initialized');
    }

    const result: InventoryUpdateResult = {
      successful: 0,
      failed: 0,
      errors: [],
    };

    for (const update of updates) {
      try {
        let newQuantity = Math.max(0, update.quantity);

        if (update.adjustment) {
          const currentInventory = await this.getInventory([update.productId]);
          const item = currentInventory.items.find(
            i => i.productId === update.productId && (update.variantId ? i.variantId === update.variantId : !i.variantId)
          );
          if (!item) {
            throw new Error(`Could not resolve current stock for product ${update.productId}`);
          }
          newQuantity = Math.max(0, item.quantity + update.quantity);
        }

        const endpoint = update.variantId ? `products/${update.productId}/variations/${update.variantId}` : `products/${update.productId}`;
        await this.apiClient.put(endpoint, { stock_quantity: newQuantity, manage_stock: true });
        result.successful++;
      } catch (error) {
        this.logger.error(
          { message: `Error updating WooCommerce inventory for product ${update.productId}` },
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
