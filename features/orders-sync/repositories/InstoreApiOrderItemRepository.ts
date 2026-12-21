import { OrderItemRepository, OrderItemRow, CreateOrderItemInput, orderItemRepository } from './OrderItemRepository';
import { instoreApiClient } from '../../platform-clients/services/clients/instoreapi/InstoreApiClient';
import { pendingOrderStore } from '../../multi-register/services/offline/PendingOrderStore';
import { isStoreApiUnavailable } from '../../multi-register/services/offline/isStoreApiUnavailable';

/**
 * Order-items source for client registers — items live on the Store API
 * server; a client's local order_items table only holds line items for
 * orders queued during a LAN outage.
 */
export class InstoreApiOrderItemRepository implements OrderItemRepository {
  async createMany(items: CreateOrderItemInput[]): Promise<void> {
    // Items are created server-side inside the createOrder payload — nothing
    // to persist locally in client mode.
    void items;
  }

  async findByOrderId(orderId: string): Promise<OrderItemRow[]> {
    // Locally-queued orders aren't on the server — serve their items from
    // local SQLite even when the LAN is up.
    if (await pendingOrderStore.isPending(orderId)) {
      return orderItemRepository.findByOrderId(orderId);
    }
    try {
      return await instoreApiClient.getOrderItems([orderId]);
    } catch (error) {
      if (!isStoreApiUnavailable(error)) throw error;
      return orderItemRepository.findByOrderId(orderId);
    }
  }

  async findByOrderIds(orderIds: string[]): Promise<OrderItemRow[]> {
    const uniqueIds = Array.from(new Set(orderIds.filter(Boolean)));
    if (uniqueIds.length === 0) return [];

    const pendingIds: string[] = [];
    const remoteIds: string[] = [];
    for (const orderId of uniqueIds) {
      if (await pendingOrderStore.isPending(orderId)) {
        pendingIds.push(orderId);
      } else {
        remoteIds.push(orderId);
      }
    }

    const results: OrderItemRow[] = [];
    if (pendingIds.length > 0) {
      results.push(...(await orderItemRepository.findByOrderIds(pendingIds)));
    }
    if (remoteIds.length > 0) {
      try {
        results.push(...(await instoreApiClient.getOrderItems(remoteIds)));
      } catch (error) {
        if (!isStoreApiUnavailable(error)) throw error;
        results.push(...(await orderItemRepository.findByOrderIds(remoteIds)));
      }
    }
    return results;
  }

  async deleteByOrderId(orderId: string): Promise<void> {
    // The server owns order/item lifecycle — a cancelled order drops its items.
    void orderId;
  }
}
