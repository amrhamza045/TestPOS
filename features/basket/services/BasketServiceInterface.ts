import type { SwapTarget } from '../../apparel/domain/lineSwap';
// Re-export shared types so existing consumers don't break
export type { BasketItem, Basket } from './basket';
export type { LocalOrder, LocalOrderStatus, CheckoutResult, SyncResult } from '../../orders-sync/services/order/order';

import type { Basket, BasketItem } from './basket';
import type { ManualDiscount } from '../../pricing/domain/pricing';
import type { ECommercePlatform } from '../../../shared/utils/platforms';

/**
 * Interface for basket service operations (cart CRUD only)
 */
export interface BasketServiceInterface {
  initialize(): Promise<void>;
  getBasket(): Promise<Basket>;
  addItem(item: Omit<BasketItem, 'id'>): Promise<Basket>;
  updateItemQuantity(itemId: string, quantity: number): Promise<Basket>;
  removeItem(itemId: string): Promise<Basket>;
  clearBasket(): Promise<void>;
  applyDiscount(code: string, platform?: ECommercePlatform): Promise<Basket>;
  /**
   * Apply a loyalty-points or store-credit redemption as the basket discount.
   * The amount comes from the redemption itself, never from a discount code,
   * so the discount and the balance debit always match.
   */
  applyRedemptionDiscount(source: 'loyalty' | 'store_credit', amountDollars: number): Promise<Basket>;
  removeDiscount(): Promise<Basket>;
  setCustomer(email?: string, name?: string): Promise<Basket>;
  setNote(note: string): Promise<Basket>;
  setSaleMode(mode: string | undefined): Promise<Basket>;
  /** Replace a line's free-form properties (e.g. a per-line note) */
  updateItemProperties(itemId: string, properties: Record<string, string>): Promise<Basket>;
  /** Swap size/colour on a line; merges into an existing line for the same variant. */
  swapItemVariant(itemId: string, target: SwapTarget): Promise<Basket>;
  /** Resume a held sale: lines go into an empty basket only. */
  restoreItems(lines: Omit<BasketItem, 'id'>[]): Promise<Basket>;
  /** Manual discount on one line. Above the cashier limit, pass the approving manager's id. */
  applyLineDiscount(itemId: string, discount: ManualDiscount, approverId?: string): Promise<Basket>;
  clearLineDiscount(itemId: string): Promise<Basket>;
  /** Manual discount on the whole sale; replaces any coupon or redemption. */
  applyCartDiscount(discount: ManualDiscount, approverId?: string): Promise<Basket>;
}
