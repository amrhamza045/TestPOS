import { InventoryResult, InventoryUpdate, InventoryUpdateResult } from '../InventoryServiceInterface';
import { PlatformInventoryConfig, PlatformConfigRequirements } from './PlatformInventoryServiceInterface';
import { BaseInventoryService } from './BaseInventoryService';
import { PrestaShopApiClient } from '../../../platform-clients/services/clients/prestashop/PrestaShopApiClient';

interface PrestaShopStockAvailable {
  id: number | string;
  id_product_attribute?: number | string | null;
  reference?: string;
  quantity?: number | string;
}

interface PrestaShopStockResponse {
  stock_availables?: PrestaShopStockAvailable[];
}

/**
 * PrestaShop-specific inventory service implementation.
 */
export class PrestaShopInventoryService extends BaseInventoryService {
  private apiClient = PrestaShopApiClient.getInstance();

  getConfigRequirements(): PlatformConfigRequirements {
    return {
      required: ['storeUrl', 'apiKey'],
      optional: [],
    };
  }

  async initialize(config?: PlatformInventoryConfig): Promise<boolean> {
    if (config) {
      this.config = { ...this.config, ...config };
    }

    try {
      this.config.storeUrl = this.config.storeUrl || process.env.PRESTASHOP_STORE_URL || '';
      this.config.apiKey = this.config.apiKey || process.env.PRESTASHOP_API_KEY || '';

      if (!this.config.storeUrl || !this.config.apiKey) {
        this.logger.warn({ message: 'Missing PrestaShop API configuration' });
        return false;
      }

      if (!this.apiClient.isInitialized()) {
        this.apiClient.configure({
          storeUrl: this.config.storeUrl,
          apiKey: this.config.apiKey,
        });
        await this.apiClient.initialize();
      }
      this.config.storeUrl = this.apiClient.getBaseUrl();

      this.initialized = true;
      return true;
    } catch (error) {
      this.logger.error(
        { message: 'Failed to initialize PrestaShop inventory service' },
        error instanceof Error ? error : new Error(String(error))
      );
      return false;
    }
  }

  async getInventory(productIds: string[]): Promise<InventoryResult> {
    if (!this.isInitialized()) {
      throw new Error('PrestaShop inventory service not initialized');
    }

    const items: InventoryResult['items'] = [];
    let lastError: unknown;
    let succeeded = 0;

    for (const productId of productIds) {
      try {
        const data = await this.apiClient.get<PrestaShopStockResponse>(
          `stock_availables?output_format=JSON&filter[id_product]=${productId}&display=full`
        );
        succeeded++;
        const stockItems = data.stock_availables || [];

        for (const stockItem of stockItems) {
          const attrId = stockItem.id_product_attribute;
          const hasVariant = attrId !== undefined && attrId !== null && String(attrId) !== '0' && String(attrId) !== '';
          items.push({
            productId,
            variantId: hasVariant ? String(attrId) : undefined,
            sku: stockItem.reference,
            quantity: parseInt(String(stockItem.quantity ?? '0'), 10),
          });
        }

        if (stockItems.length === 0) {
          items.push({ productId, quantity: 0 });
        }
      } catch (error) {
        lastError = error;
        this.logger.error(
          { message: `Error fetching inventory for product ${productId}:` },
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
      throw new Error('PrestaShop inventory service not initialized');
    }

    const result: InventoryUpdateResult = {
      successful: 0,
      failed: 0,
      errors: [],
    };

    for (const update of updates) {
      try {
        const searchData = await this.apiClient.get<PrestaShopStockResponse>(
          `stock_availables?output_format=JSON&filter[id_product]=${update.productId}&display=full`
        );
        const stockItems = searchData.stock_availables || [];
        const hasDistinctVariant = Boolean(update.variantId && update.variantId !== update.productId);

        // id_product_attribute === 0 represents the base product (no variant).
        const stockItem =
          stockItems.find(s =>
            hasDistinctVariant
              ? String(s.id_product_attribute) === update.variantId
              : s.id_product_attribute === 0 || s.id_product_attribute === '0' || s.id_product_attribute === null
          ) || stockItems[0];

        if (!stockItem) {
          throw new Error('Stock record not found');
        }

        let newQuantity = Math.max(0, update.quantity);
        if (update.adjustment === true) {
          newQuantity = Math.max(0, parseInt(String(stockItem.quantity ?? '0'), 10) + update.quantity);
        }

        await this.apiClient.put(`stock_availables/${stockItem.id}?output_format=JSON`, {
          stock_available: {
            id: stockItem.id,
            id_product: update.productId,
            id_product_attribute: hasDistinctVariant ? update.variantId : 0,
            quantity: newQuantity,
          },
        });
        result.successful++;
      } catch (error) {
        result.failed++;
        result.errors.push({
          productId: update.productId,
          variantId: update.variantId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return result;
  }
}
