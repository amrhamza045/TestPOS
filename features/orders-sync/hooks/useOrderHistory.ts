import { useState, useCallback, useEffect } from 'react';
import { Alert } from 'react-native';
import { LocalOrder } from '../../basket/services/BasketServiceInterface';
import { getOrderRepository } from '../repositories/OrderRepository';
import { useAuthContext } from '../../authentication/contexts/AuthProvider';
import { useLogger } from '../../../shared/hooks/useLogger';
import { getDayStart, getDayEnd, filterAndSortOrders, canNavigateNext, canNavigatePrev } from '../utils/orderHistory.utils';
import { useCheckoutContext } from '../../checkout/contexts/CheckoutProvider';

interface UseOrderHistoryReturn {
  orders: LocalOrder[];
  focusedOrder: LocalOrder | null;
  isLoading: boolean;
  refreshing: boolean;
  dayOffset: number;
  isToday: boolean;
  isCashier: boolean;
  isAdmin: boolean;
  syncingOrderId: string | null;
  loadOrders: () => Promise<void>;
  onRefresh: () => Promise<void>;
  handlePreviousDay: () => void;
  handleNextDay: () => void;
  handleResyncOrder: (orderId: string) => Promise<void>;
  handleDeleteOrder: (orderId: string) => void;
  getDayStart: (offset?: number) => number;
}

export function useOrderHistory(focusedOrderId?: string): UseOrderHistoryReturn {
  const { getLocalOrders, syncOrderToPlatform } = useCheckoutContext();
  const { user } = useAuthContext();
  const logger = useLogger('useOrderHistory');

  const userRole = user?.role || 'cashier';
  const isAdmin = userRole === 'admin';
  const isCashier = userRole === 'cashier';

  const [orders, setOrders] = useState<LocalOrder[]>([]);
  const [focusedOrder, setFocusedOrder] = useState<LocalOrder | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dayOffset, setDayOffset] = useState(0);
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    try {
      setIsLoading(true);
      const fromTs = getDayStart(dayOffset);
      const toTs = getDayEnd(dayOffset);
      const cashierFilter = isCashier ? user?.id : undefined;
      const rows = await getOrderRepository().findByDateRange(fromTs, toTs, cashierFilter);
      const allOrders = await getLocalOrders();
      const rowIds = new Set(rows.map(r => r.id));
      const filtered = filterAndSortOrders(allOrders, rowIds);
      setOrders(filtered);
      const focused = focusedOrderId ? allOrders.find(order => order.id === focusedOrderId) : undefined;
      // A deep-linked order may fall outside the currently selected day. Still
      // respect the cashier restriction to today's own orders in that case.
      setFocusedOrder(focused && (!isCashier || filtered.some(order => order.id === focused.id)) ? focused : null);
    } catch (error) {
      logger.error('Failed to load orders:', error instanceof Error ? error : new Error(String(error)));
      Alert.alert('Error', 'Failed to load orders');
    } finally {
      setIsLoading(false);
    }
  }, [dayOffset, focusedOrderId, isCashier, user?.id, getLocalOrders, logger]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadOrders();
    setRefreshing(false);
  }, [loadOrders]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handlePreviousDay = useCallback(() => {
    if (canNavigatePrev(isCashier)) setDayOffset(prev => prev - 1);
  }, [isCashier]);

  const handleNextDay = useCallback(() => {
    if (canNavigateNext(isCashier, dayOffset)) setDayOffset(prev => prev + 1);
  }, [isCashier, dayOffset]);

  const handleResyncOrder = useCallback(
    async (orderId: string) => {
      try {
        setSyncingOrderId(orderId);
        const result = await syncOrderToPlatform(orderId);
        if (result.success) {
          Alert.alert('Success', 'Order synced successfully!');
          await loadOrders();
        } else {
          Alert.alert('Sync Failed', result.error || 'Unknown error occurred');
        }
      } catch (error) {
        logger.error('Failed to resync order:', error instanceof Error ? error : new Error(String(error)));
        Alert.alert('Error', 'Failed to resync order');
      } finally {
        setSyncingOrderId(null);
      }
    },
    [syncOrderToPlatform, loadOrders, logger]
  );

  const handleDeleteOrder = useCallback(
    (orderId: string) => {
      Alert.alert('Delete Order', 'Are you sure you want to delete this order? This cannot be undone.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await getOrderRepository().delete(orderId);
              await loadOrders();
              Alert.alert('Deleted', 'Order removed successfully');
            } catch (error) {
              logger.error('Failed to delete order:', error instanceof Error ? error : new Error(String(error)));
              Alert.alert('Error', 'Failed to delete order');
            }
          },
        },
      ]);
    },
    [loadOrders, logger]
  );

  return {
    orders,
    focusedOrder,
    isLoading,
    refreshing,
    dayOffset,
    isToday: dayOffset === 0,
    isCashier,
    isAdmin,
    syncingOrderId,
    loadOrders,
    onRefresh,
    handlePreviousDay,
    handleNextDay,
    handleResyncOrder,
    handleDeleteOrder,
    getDayStart,
  };
}
