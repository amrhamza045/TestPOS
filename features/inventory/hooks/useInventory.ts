import { useState, useCallback } from 'react';
import { InventoryServiceFactory } from '../services/InventoryServiceFactory';
import { InventoryResult, InventoryUpdate, InventoryUpdateResult } from '../services/InventoryServiceInterface';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { useActivePlatform } from '../../platform-clients/hooks/useActivePlatform';
import { useLogger } from '../../../shared/hooks/useLogger';

export type InventoryAdjustmentMeta = Omit<InventoryUpdate, 'productId' | 'variantId' | 'quantity' | 'adjustment'>;

/**
 * Hook for inventory operations.
 * Defaults to the active configured e-commerce platform (or OFFLINE when unset).
 */
export const useInventory = (platform?: ECommercePlatform | null) => {
  const { platform: activePlatform } = useActivePlatform(platform);
  const resolvedPlatform = activePlatform || ECommercePlatform.OFFLINE;

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [inventory, setInventory] = useState<InventoryResult | null>(null);
  const logger = useLogger('useInventory');

  const getInventory = useCallback(
    async (productIds: string[]): Promise<InventoryResult | null> => {
      try {
        setIsLoading(true);
        setError(null);

        const service = InventoryServiceFactory.getInstance().getService(resolvedPlatform);
        const result = await service.getInventory(productIds);
        setInventory(result);
        return result;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Failed to fetch inventory';
        setError(errorMessage);
        logger.error({ message: 'Error fetching inventory' }, err instanceof Error ? err : new Error(String(err)));
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [resolvedPlatform, logger]
  );

  const updateInventory = useCallback(
    async (updates: InventoryUpdate[]): Promise<InventoryUpdateResult | null> => {
      try {
        setIsLoading(true);
        setError(null);

        const service = InventoryServiceFactory.getInstance().getService(resolvedPlatform);
        const result = await service.updateInventory(updates);

        if (result.failed > 0) {
          const detail = result.errors?.[0]?.error;
          setError(detail ? `${detail}` : `${result.failed} inventory updates failed`);
        }

        return result;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Failed to update inventory';
        setError(errorMessage);
        logger.error({ message: 'Error updating inventory' }, err instanceof Error ? err : new Error(String(err)));
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [resolvedPlatform, logger]
  );

  const adjustInventory = useCallback(
    async (productId: string, adjustment: number, variantId?: string, meta?: InventoryAdjustmentMeta): Promise<boolean> => {
      const update: InventoryUpdate = {
        ...meta,
        productId,
        variantId,
        quantity: adjustment,
        adjustment: true,
      };

      const result = await updateInventory([update]);
      return result !== null && result.successful > 0;
    },
    [updateInventory]
  );

  const setInventoryQuantity = useCallback(
    async (productId: string, quantity: number, variantId?: string, meta?: InventoryAdjustmentMeta): Promise<boolean> => {
      const update: InventoryUpdate = {
        ...meta,
        productId,
        variantId,
        quantity,
        adjustment: false,
      };

      const result = await updateInventory([update]);
      return result !== null && result.successful > 0;
    },
    [updateInventory]
  );

  const getProductInventory = useCallback(
    async (productId: string): Promise<number> => {
      const result = await getInventory([productId]);
      if (result && result.items.length > 0) {
        return result.items.reduce((total, item) => total + item.quantity, 0);
      }
      return 0;
    },
    [getInventory]
  );

  return {
    isLoading,
    error,
    inventory,
    activePlatform: resolvedPlatform,
    getInventory,
    updateInventory,
    adjustInventory,
    setInventoryQuantity,
    getProductInventory,
  };
};
