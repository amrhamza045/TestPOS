/**
 * InventoryCountService
 *
 * Manages stock-take sessions: start, count items, finalise, discard.
 * On finalise, pushes absolute quantity corrections with movement metadata.
 */

import { procurementRepository, InventoryCountRow, InventoryCountItemRow } from '../repositories/ProcurementRepository';
import { InventoryServiceFactory } from '../../inventory/services/InventoryServiceFactory';
import type { InventoryUpdate } from '../../inventory/services/InventoryServiceInterface';
import { auditLogService } from '../../../shared/services/audit/AuditLogService';
import { LoggerFactory } from '../../../shared/services/logger/LoggerFactory';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { getPlatformCapabilities } from '../../../shared/utils/platformCapabilities';
import { permissionService } from '../../authentication/services/permissions/PermissionService';
import { withKeyedLock } from '../../../shared/utils/keyedLock';

interface CountMovementUpdate extends InventoryUpdate {
  reason?: 'stock_count';
  referenceType?: 'inventory_count';
  referenceId?: string;
  actorId?: string;
}

export interface CountItemInput {
  productId: string;
  variantId?: string | null;
  productName: string;
  sku?: string | null;
  expectedQty: number;
}

export interface FinaliseResult {
  success: boolean;
  adjustedLines: number;
  totalVariance: number;
  platformSyncPending?: boolean;
  error?: string;
}

export interface CountVarianceSummary {
  totalLines: number;
  countedLines: number;
  adjustedLines: number;
  totalVariance: number;
}

export class InventoryCountService {
  private static instance: InventoryCountService;
  private logger = LoggerFactory.getInstance().createLogger('InventoryCountService');

  private constructor() {}

  static getInstance(): InventoryCountService {
    if (!InventoryCountService.instance) {
      InventoryCountService.instance = new InventoryCountService();
    }
    return InventoryCountService.instance;
  }

  async startCount(items: CountItemInput[], startedBy?: string, notes?: string): Promise<string> {
    if (!startedBy || !(await permissionService.can(startedBy, 'inventory:count'))) {
      throw new Error('Permission denied: inventory:count');
    }
    const countId = await procurementRepository.createCount(startedBy ?? null, notes ?? null);

    for (const item of items) {
      await procurementRepository.addCountItem(
        countId,
        item.productId,
        item.variantId ?? null,
        item.productName,
        item.sku ?? null,
        item.expectedQty
      );
    }

    this.logger.info(`Inventory count ${countId} started with ${items.length} items`);
    return countId;
  }

  async updateCountedQty(itemId: string, countedQty: number | null): Promise<void> {
    if (countedQty !== null && (!Number.isFinite(countedQty) || countedQty < 0)) {
      throw new Error('Counted quantity must be zero or greater');
    }
    await procurementRepository.updateCountedQty(itemId, countedQty);
  }

  async findCountById(id: string): Promise<InventoryCountRow | null> {
    return procurementRepository.findCountById(id);
  }

  async findAllCounts(): Promise<InventoryCountRow[]> {
    return procurementRepository.findAllCounts();
  }

  async findCountItems(countId: string): Promise<InventoryCountItemRow[]> {
    return procurementRepository.findCountItems(countId);
  }

  computeVarianceSummary(items: ReadonlyArray<InventoryCountItemRow>): CountVarianceSummary {
    let countedLines = 0;
    let adjustedLines = 0;
    let totalVariance = 0;
    for (const item of items) {
      if (item.counted_qty === null) continue;
      countedLines++;
      const variance = item.counted_qty - item.expected_qty;
      if (variance !== 0) adjustedLines++;
      totalVariance += variance;
    }
    return {
      totalLines: items.length,
      countedLines,
      adjustedLines,
      totalVariance,
    };
  }

  async finaliseCount(countId: string, platform: ECommercePlatform, finalisedBy?: string): Promise<FinaliseResult> {
    try {
      if (!finalisedBy || !(await permissionService.can(finalisedBy, 'inventory:count'))) {
        return { success: false, adjustedLines: 0, totalVariance: 0, error: 'Permission denied: inventory:count' };
      }
      return await withKeyedLock(`count:${countId}`, async () => {
        const count = await procurementRepository.findCountById(countId);
        if (!count) {
          return { success: false, adjustedLines: 0, totalVariance: 0, error: `Inventory count ${countId} not found` };
        }
        if (count.status !== 'in_progress') {
          return { success: false, adjustedLines: 0, totalVariance: 0, error: `Inventory count ${countId} is '${count.status}'` };
        }

        const items = await procurementRepository.findCountItems(countId);
        const variantLines = items.filter(i => i.counted_qty !== null);

        let totalVariance = 0;
        const adjustments: CountMovementUpdate[] = [];
        for (const item of variantLines) {
          const variance = (item.counted_qty ?? 0) - item.expected_qty;
          totalVariance += variance;
          if (variance !== 0) {
            adjustments.push({
              productId: item.product_id,
              variantId: item.variant_id ?? undefined,
              quantity: item.counted_qty!,
              adjustment: false,
              reason: 'stock_count',
              referenceType: 'inventory_count',
              referenceId: countId,
              actorId: finalisedBy,
            });
          }
        }

        let platformSyncPending = false;
        const capabilities = getPlatformCapabilities(platform);
        if (adjustments.length > 0 && capabilities.inventory !== 'not_recommended') {
          const inventoryService = InventoryServiceFactory.getInstance().getService(platform);
          try {
            const result = await inventoryService.updateInventory(adjustments);
            platformSyncPending = result.failed > 0;
          } catch (err) {
            platformSyncPending = true;
            this.logger.warn({
              message: `Inventory correction push failed for count ${countId}: ${err instanceof Error ? err.message : String(err)}`,
            });
          }
        }

        await procurementRepository.updateCountStatus(countId, 'completed', Date.now());

        await auditLogService.log('inventory_count:completed', {
          userId: finalisedBy,
          details: `Inventory count ${countId} completed — ${adjustments.length} adjustment(s), total variance ${totalVariance}`,
          metadata: { countId, adjustedLines: adjustments.length, totalVariance, platformSyncPending },
        });

        return { success: true, adjustedLines: adjustments.length, totalVariance, platformSyncPending };
      });
    } catch (err) {
      this.logger.error({ message: `Failed to finalise count ${countId}` }, err instanceof Error ? err : new Error(String(err)));
      return { success: false, adjustedLines: 0, totalVariance: 0, error: err instanceof Error ? err.message : 'Finalise failed' };
    }
  }

  async discardCount(countId: string, discardedBy?: string): Promise<void> {
    if (!discardedBy || !(await permissionService.can(discardedBy, 'inventory:count'))) {
      throw new Error('Permission denied: inventory:count');
    }
    await withKeyedLock(`count:${countId}`, async () => {
      const count = await procurementRepository.findCountById(countId);
      if (!count) throw new Error(`Inventory count ${countId} not found`);
      if (count.status !== 'in_progress') {
        throw new Error(`Inventory count ${countId} is '${count.status}' and cannot be discarded`);
      }
      await procurementRepository.updateCountStatus(countId, 'discarded');
      this.logger.info(`Inventory count ${countId} discarded`);
    });
  }
}

export const inventoryCountService = InventoryCountService.getInstance();
