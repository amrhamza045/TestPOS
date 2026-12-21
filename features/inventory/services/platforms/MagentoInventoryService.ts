import { InventoryResult, InventoryUpdate, InventoryUpdateResult } from '../InventoryServiceInterface';
import { PlatformInventoryConfig, PlatformConfigRequirements } from './PlatformInventoryServiceInterface';
import { BaseInventoryService } from './BaseInventoryService';
import { MagentoApiClient } from '../../../platform-clients/services/clients/magento/MagentoApiClient';

interface MagentoProductResponse {
  sku?: string;
}

interface MagentoStockItemResponse {
  qty?: number;
}

interface MagentoSourceItem {
  source_code?: string;
  quantity?: number;
}

interface MagentoSourceItemsResponse {
  items?: MagentoSourceItem[];
}

/**
 * Magento-specific inventory service implementation.
 * Supports Magento 2.x REST API with MSI (Multi-Source Inventory) support.
 */
export class MagentoInventoryService extends BaseInventoryService {
  private apiClient = MagentoApiClient.getInstance();

  getConfigRequirements(): PlatformConfigRequirements {
    return {
      required: ['storeUrl'],
      optional: ['username', 'password', 'accessToken', 'apiVersion', 'sourceCode'],
    };
  }

  async initialize(config?: PlatformInventoryConfig): Promise<boolean> {
    if (config) {
      this.config = { ...this.config, ...config };
    }

    try {
      this.config.storeUrl = this.config.storeUrl || process.env.MAGENTO_STORE_URL || '';
      this.config.username = this.config.username || process.env.MAGENTO_USERNAME || '';
      this.config.password = this.config.password || process.env.MAGENTO_PASSWORD || '';
      this.config.accessToken = this.config.accessToken || process.env.MAGENTO_ACCESS_TOKEN || '';
      this.config.apiVersion = this.config.apiVersion || process.env.MAGENTO_API_VERSION || '';
      this.config.sourceCode = this.config.sourceCode || process.env.MAGENTO_SOURCE_CODE || 'default';

      if (!this.config.storeUrl) {
        this.logger.warn({ message: 'Missing Magento store URL configuration' });
        return false;
      }

      if (!this.apiClient.isInitialized()) {
        this.apiClient.configure({
          storeUrl: this.config.storeUrl,
          accessToken: this.config.accessToken,
          apiVersion: this.config.apiVersion,
        });
        await this.apiClient.initialize();
      }
      this.config.storeUrl = this.apiClient.getBaseUrl();

      try {
        await this.apiClient.get('stockItems', { 'searchCriteria[pageSize]': '1' });
        this.initialized = true;
        return true;
      } catch (error) {
        this.logger.error({ message: 'Error connecting to Magento API' }, error instanceof Error ? error : new Error(String(error)));
        return false;
      }
    } catch (error) {
      this.logger.error(
        { message: 'Failed to initialize Magento inventory service' },
        error instanceof Error ? error : new Error(String(error))
      );
      return false;
    }
  }

  async getInventory(productIds: string[]): Promise<InventoryResult> {
    if (!this.isInitialized()) {
      throw new Error('Magento inventory service not initialized');
    }

    const items: InventoryResult['items'] = [];
    let lastError: unknown;
    let succeeded = 0;

    for (const productId of productIds) {
      try {
        const product = await this.apiClient.get<MagentoProductResponse>(`products/${productId}`);
        const sku = product.sku;
        if (!sku) {
          throw new Error(`Product ${productId} has no SKU`);
        }

        try {
          const stockItem = await this.apiClient.get<MagentoStockItemResponse>(`stockItems/${encodeURIComponent(sku)}`);
          items.push({ productId, sku, quantity: stockItem.qty ?? 0 });
        } catch {
          const sourceData = await this.apiClient.get<MagentoSourceItemsResponse>(
            `inventory/source-items?searchCriteria[filter_groups][0][filters][0][field]=sku&searchCriteria[filter_groups][0][filters][0][value]=${encodeURIComponent(sku)}`
          );
          const sourceItem = sourceData.items?.find(item => item.source_code === this.config.sourceCode) || sourceData.items?.[0];
          if (sourceItem) {
            items.push({ productId, sku, quantity: sourceItem.quantity ?? 0 });
          }
        }
        succeeded++;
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
      throw new Error('Magento inventory service not initialized');
    }

    const result: InventoryUpdateResult = {
      successful: 0,
      failed: 0,
      errors: [],
    };

    for (const update of updates) {
      try {
        const sku = update.sku || (update.variantId && update.variantId !== update.productId ? update.variantId : update.productId);

        if (!sku) {
          result.failed++;
          result.errors.push({
            productId: update.productId,
            variantId: update.variantId,
            error: 'SKU is required for Magento inventory updates',
          });
          continue;
        }

        const newQuantity =
          update.adjustment === true ? Math.max(0, (await this.getCurrentQuantity(sku)) + update.quantity) : Math.max(0, update.quantity);

        try {
          await this.apiClient.put(`products/${encodeURIComponent(sku)}/stockItems/1`, {
            stockItem: { qty: newQuantity, is_in_stock: newQuantity > 0 },
          });
          result.successful++;
        } catch {
          const msiUpdated = await this.updateMsiInventory(sku, newQuantity);
          if (msiUpdated) {
            result.successful++;
          } else {
            result.failed++;
            result.errors.push({
              productId: update.productId,
              variantId: update.variantId,
              error: 'Failed to update inventory',
            });
          }
        }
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

  private async updateMsiInventory(sku: string, quantity: number): Promise<boolean> {
    try {
      const sourceCode = this.config.sourceCode || 'default';
      await this.apiClient.post('inventory/source-items', {
        sourceItems: [{ sku, source_code: sourceCode, quantity, status: quantity > 0 ? 1 : 0 }],
      });
      return true;
    } catch (error) {
      this.logger.error({ message: 'Error updating MSI inventory:' }, error instanceof Error ? error : new Error(String(error)));
      return false;
    }
  }

  private async getCurrentQuantity(sku: string): Promise<number> {
    const data = await this.apiClient.get<MagentoStockItemResponse>(`stockItems/${encodeURIComponent(sku)}`);
    if (data.qty === undefined || data.qty === null) {
      throw new Error(`Could not resolve current Magento quantity for SKU ${sku}`);
    }
    return data.qty;
  }
}
