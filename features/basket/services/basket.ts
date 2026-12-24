/**
 * Represents an item in the basket.
 *
 * Every basket line points to the platform's actual sellable unit and stores
 * an immutable snapshot of what was sold at add-to-cart time. This snapshot
 * is persisted to order_items so receipts and refunds are always accurate
 * even if the platform catalog changes later.
 *
 * Sellable unit by platform:
 *   Shopify       → ProductVariant (variantId)
 *   WooCommerce   → variation for variable products; plain product for simple
 *   Magento       → concrete simple SKU selected through configurable options
 *   BigCommerce   → variant (variantId maps to SKU + inventory)
 *   Sylius        → productVariantCode (stored in variantId)
 *   Wix           → variant (variantId)
 *   PrestaShop    → combination (variantId = combination id)
 *   Offline       → local product id
 */
import type { CartDiscount, ManualDiscount } from '../../pricing/domain/pricing';

export interface BasketItem {
  id: string;
  productId: string;
  /** Platform sellable unit id (variant, combination, simple SKU, etc.) */
  variantId?: string;
  sku?: string;
  name: string;
  /** Human-readable option summary, e.g. "Size: M / Color: Red" */
  optionSummary?: string;
  price: number;
  quantity: number;
  image?: string;
  isEcommerceProduct?: boolean;
  /** Original platform product/parent id (for ecommerce products) */
  originalId?: string;
  /** Platform-specific tax class or code (online platforms) */
  taxCode?: string;
  /** Tax profile id for offline/local tax calculation */
  taxProfileId?: string;
  /** Tax rate snapshot at add-to-cart time (0–1, e.g. 0.2 for 20%) */
  taxRate?: number;
  /** Whether the item is taxable */
  taxable?: boolean;
  /** Inventory policy: 'deny' blocks oversell, 'continue' allows it */
  inventoryPolicy?: 'deny' | 'continue';
  /** Catalog version or syncedAt timestamp — used to detect stale snapshots */
  catalogVersion?: string;
  /** Per-line salesperson; overrides the sale-level one when set. */
  salespersonId?: string;
  salespersonName?: string;
  properties?: Record<string, string>;
  /** Attributes promotions match on */
  brand?: string;
  category?: string;
  season?: string;
  /** Manual discount on this line (reason required; manager approval above the limit). */
  lineDiscount?: ManualDiscount;
  /** Derived by the pricing engine on every basket change. Amounts in major units. */
  pricing?: LinePricingSnapshot;
}

export interface LinePricingSnapshot {
  /** Automatic promotions that took money off this line. */
  promotions: { promotionId: string; name: string; amount: number }[];
  promotionAmount: number;
  lineDiscountAmount: number;
  cartDiscountAmount: number;
  /** Amount this line is charged for, before tax. */
  net: number;
  tax: number;
}

/**
 * Represents the current basket state
 */
export interface Basket {
  id: string;
  items: BasketItem[];
  subtotal: number;
  tax: number;
  total: number;
  /** Total of cart-level discounts (coupon, redemption or manual) — major units. */
  discountAmount?: number;
  discountCode?: string;
  /** The cart-level discount definition the engine re-applies on every change. */
  cartDiscount?: CartDiscount;
  /** Sum of line discounts and promotions — major units. */
  lineDiscountTotal?: number;
  promotionDiscountTotal?: number;
  customerId?: string;
  customerEmail?: string;
  customerName?: string;
  note?: string;
  registerId?: string;
  /** Fulfilment mode for this sale ('counter' | 'pickup' | 'delivery' | …) — spec 6.36 */
  saleMode?: string;
  createdAt: Date;
  updatedAt: Date;
}
