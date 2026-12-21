import { InventoryResult, InventoryUpdate, InventoryUpdateResult, InventoryServiceInterface } from '../InventoryServiceInterface';
import { PlatformInventoryServiceInterface } from './PlatformInventoryServiceInterface';
import { LoggerFactory } from '../../../../shared/services/logger/LoggerFactory';

/**
 * Composite service that aggregates multiple platform-specific inventory services
 * Allows querying inventory across multiple e-commerce platforms
 */
export class CompositeInventoryService implements InventoryServiceInterface {
  private initialized = false;
  private services: PlatformInventoryServiceInterface[] = [];
  private logger = LoggerFactory.getInstance().createLogger('CompositeInventoryService');

  /**
   * Create a new composite inventory service
   * @param services Array of platform-specific inventory services to include
   */
  constructor(services: PlatformInventoryServiceInterface[]) {
    this.services = services;
  }

  private async ensureInitialized(): Promise<void> {
    if (this.initialized) return;

    if (this.services.length === 0) {
      throw new Error('CompositeInventoryService has no platform services');
    }

    this.initialized = true;
  }

  /**
   * Check if at least one service is initialized
   */
  public isInitialized(): boolean {
    return this.services.some(service => service.isInitialized());
  }

  /**
   * Get inventory levels across all platforms
   */
  public async getInventory(productIds: string[]): Promise<InventoryResult> {
    await this.ensureInitialized();

    const results: InventoryResult[] = [];

    for (const service of this.services) {
      if (!service.isInitialized()) {
        continue;
      }

      try {
        const result = await service.getInventory(productIds);
        if (result) {
          results.push(result);
        }
      } catch (error) {
        this.logger.error(
          { message: 'Error getting inventory from platform service:' },
          error instanceof Error ? error : new Error(String(error))
        );
      }
    }

    const combinedItems = results.flatMap(result => result.items || []);
    return { items: combinedItems };
  }

  /**
   * Update inventory levels across all platforms
   */
  public async updateInventory(updates: InventoryUpdate[]): Promise<InventoryUpdateResult> {
    await this.ensureInitialized();

    const results: InventoryUpdateResult[] = [];
    let failed = 0;
    const errors: InventoryUpdateResult['errors'] = [];

    for (const service of this.services) {
      if (!service.isInitialized()) {
        continue;
      }

      try {
        const result = await service.updateInventory(updates);
        if (result) {
          results.push(result);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(
          { message: 'Error updating inventory in platform service:' },
          error instanceof Error ? error : new Error(message)
        );
        failed += updates.length;
        for (const update of updates) {
          errors.push({
            productId: update.productId,
            variantId: update.variantId,
            error: message,
          });
        }
      }
    }

    return {
      successful: results.reduce((sum, result) => sum + result.successful, 0),
      failed: failed + results.reduce((sum, result) => sum + result.failed, 0),
      errors: [...errors, ...results.flatMap(result => result.errors || [])],
    };
  }
}
