import { swapLineVariant, SwapTarget } from '../../apparel/domain/lineSwap';
import { BasketServiceInterface } from './BasketServiceInterface';
import { Basket, BasketItem } from './basket';
import { BasketRepository, BasketRow } from '../repositories/BasketRepository';
import { LoggerInterface } from '../../../shared/services/logger/LoggerInterface';
import { sumMoney, toCents, toDollars } from '../../../shared/utils/money';
import { generateUUID } from '../../../shared/utils/uuid';
import { localCustomerService } from '../../customers/services/customer/LocalCustomerService';
import { isPhoneCustomerKey } from '../../customers/domain/purchaseInsights';
import { DiscountServiceFactory } from '../../discounts/services/DiscountServiceFactory';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { withKeyedLock } from '../../../shared/utils/keyedLock';
import {
  CartDiscount,
  DiscountApprovalRequiredError,
  ManualDiscount,
  LinePricing,
  PricingLine,
  PricingResult,
  needsManagerApproval,
  priceBasket,
  validateManualDiscount,
} from '../../pricing/domain/pricing';
import { promotionService } from '../../pricing/services/PromotionService';
import type { PromotionServiceInterface } from '../../pricing/services/PromotionServiceInterface';
import { permissionService } from '../../authentication/services/permissions/PermissionService';
import { auditLogService } from '../../../shared/services/audit/AuditLogService';
import type { LinePricingSnapshot } from './basket';

/** Collaborators that tests (and later modules) can replace. */
export interface BasketServiceDeps {
  promotions?: PromotionServiceInterface;
  /** Checks that a user holds a permission (used for manager approval of discounts). */
  canApprove?: (userId: string, action: string) => Promise<boolean>;
}

/**
 * Basket service — cart CRUD only.
 * Checkout, payment and sync live in their own services.
 */
export class BasketService implements BasketServiceInterface {
  private currentBasketId: string | null = null;

  constructor(
    private basketRepo: BasketRepository,
    private logger: LoggerInterface,
    private deps: BasketServiceDeps = {}
  ) {}

  async initialize(): Promise<void> {
    await this.getOrCreateBasket();
  }

  // ── Public API ──────────────────────────────────────────────────────

  async getBasket(): Promise<Basket> {
    return this.getOrCreateBasket();
  }

  async addItem(item: Omit<BasketItem, 'id'>): Promise<Basket> {
    // The basket is persisted as one JSON document — the whole
    // read-modify-write must be serialized or parallel mutations overwrite
    // each other and silently drop items (BAS-01).
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();

      const existingIndex = basket.items.findIndex(i => i.productId === item.productId && i.variantId === item.variantId);

      if (existingIndex !== -1) {
        basket.items[existingIndex].quantity += item.quantity;
      } else {
        basket.items.push({ ...item, id: generateUUID() });
      }

      return this.recalculateAndSave(basket);
    });
  }

  async updateItemQuantity(itemId: string, quantity: number): Promise<Basket> {
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();

      if (quantity <= 0) {
        basket.items = basket.items.filter(i => i.id !== itemId);
      } else {
        const item = basket.items.find(i => i.id === itemId);
        if (item) item.quantity = quantity;
      }

      return this.recalculateAndSave(basket);
    });
  }

  async removeItem(itemId: string): Promise<Basket> {
    return this.updateItemQuantity(itemId, 0);
  }

  /**
   * Put a held sale's lines back into an empty basket (resume). Refuses to
   * merge into a sale that already has items, so nothing is silently lost.
   */
  async restoreItems(lines: Omit<BasketItem, 'id'>[]): Promise<Basket> {
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();
      if (basket.items.length > 0) {
        throw new Error('The current sale has items. Hold or clear it before resuming.');
      }
      if (lines.length === 0) throw new Error('The held sale has no items');
      basket.items = lines.map(line => ({ ...line, id: generateUUID() }));
      return this.recalculateAndSave(basket);
    });
  }

  async clearBasket(): Promise<void> {
    await this.mutateBasket(async () => {
      if (!this.currentBasketId) return;
      await this.basketRepo.clearBasket(this.currentBasketId);
      this.currentBasketId = null;
    });
  }

  async applyDiscount(code: string, platform?: ECommercePlatform): Promise<Basket> {
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();

      try {
        // Get discount service for current platform
        const discountService = DiscountServiceFactory.getInstance().getService(platform);

        // Validate discount code and calculate discount amount.
        // Discount services work in cents end to end; the basket stores
        // major units, so convert at the boundary (DIS-01).
        const validation = await discountService.validateDiscount(code, toCents(basket.subtotal));

        if (!validation.valid) {
          this.logger.warn({ message: `Discount validation failed: ${code}`, error: validation.error });
          throw new Error(validation.error || 'Invalid discount code');
        }

        // Keep the coupon's definition, so a percentage coupon follows the basket as it changes.
        basket.discountCode = code;
        basket.cartDiscount = {
          kind: validation.discountType === 'percentage' ? 'percent' : 'amount',
          value: validation.discountValue,
          reason: `Coupon ${code}`,
          source: 'coupon',
          code,
        };
        basket.updatedAt = new Date();

        await this.recalculateAndSave(basket);

        this.logger.info({
          message: `Discount applied: ${code}`,
          amount: validation.discountAmount,
          type: validation.discountType,
        });

        return basket;
      } catch (error) {
        this.logger.error({ message: `Error applying discount: ${code}` }, error instanceof Error ? error : new Error(String(error)));
        throw error;
      }
    });
  }

  async applyRedemptionDiscount(source: 'loyalty' | 'store_credit', amountDollars: number): Promise<Basket> {
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();
      const requested = toCents(amountDollars);
      const cents = Math.min(requested, toCents(basket.subtotal));
      if (!Number.isFinite(requested) || requested <= 0 || cents <= 0) {
        throw new Error('Nothing to redeem for this basket');
      }
      basket.discountCode = source === 'loyalty' ? 'REDEMPTION_LOYALTY' : 'REDEMPTION_CREDIT';
      basket.cartDiscount = {
        kind: 'amount',
        value: cents,
        reason: source === 'loyalty' ? 'Loyalty points' : 'Store credit',
        source: 'redemption',
      };
      basket.updatedAt = new Date();
      return this.recalculateAndSave(basket);
    });
  }

  async removeDiscount(): Promise<Basket> {
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();
      basket.discountCode = undefined;
      basket.discountAmount = undefined;
      basket.cartDiscount = undefined;
      return this.recalculateAndSave(basket);
    });
  }

  async setCustomer(email?: string, name?: string): Promise<Basket> {
    // Phone-only customers are keyed by a synthetic email; never let that key
    // become the display/stored name (unnamed quick-add passes email as name).
    const displayName = name && email && isPhoneCustomerKey(email) && name.toLowerCase() === email.toLowerCase() ? undefined : name;
    const basket = await this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();
      basket.customerEmail = email;
      basket.customerName = displayName;
      basket.updatedAt = new Date();
      await this.updateBasketInDb(basket);
      return basket;
    });

    // Upsert local customer profile (non-blocking)
    if (email) {
      localCustomerService.upsert({ email, name: displayName }).catch(() => {});
    }

    return basket;
  }

  async setNote(note: string): Promise<Basket> {
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();
      basket.note = note;
      basket.updatedAt = new Date();
      await this.updateBasketInDb(basket);
      return basket;
    });
  }

  async setSaleMode(mode: string | undefined): Promise<Basket> {
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();
      basket.saleMode = mode;
      basket.updatedAt = new Date();
      await this.updateBasketInDb(basket);
      return basket;
    });
  }

  /**
   * Merge key-value properties onto a basket line (e.g. a line note).
   * Persisted inside the items JSON blob.
   */
  async updateItemProperties(itemId: string, properties: Record<string, string>): Promise<Basket> {
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();
      const item = basket.items.find(i => i.id === itemId);
      if (item) {
        item.properties = { ...item.properties, ...properties };
        basket.updatedAt = new Date();
        await this.updateBasketInDb(basket);
      }
      return basket;
    });
  }

  /**
   * Swap the size/colour of an existing line (the line keeps its quantity).
   * Merges into an existing line for the same variant. See features/apparel/domain/lineSwap.
   */
  async swapItemVariant(itemId: string, target: SwapTarget): Promise<Basket> {
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();
      basket.items = swapLineVariant(basket.items, itemId, target);
      basket.updatedAt = new Date();
      await this.updateBasketInDb(basket);
      return basket;
    });
  }

  // ── Discounts and promotions ────────────────────────────────────────

  /**
   * Manual discount on one line. Limit is measured on the line's list value.
   * Above the cashier limit, pass the approving manager's id.
   */
  async applyLineDiscount(itemId: string, discount: ManualDiscount, approverId?: string): Promise<Basket> {
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();
      const item = basket.items.find(i => i.id === itemId);
      if (!item) throw new Error('Cart line not found');
      validateManualDiscount(discount);

      const grossCents = toCents(item.price) * item.quantity;
      item.lineDiscount = await this.approveIfNeeded(discount, grossCents, approverId);

      const result = await this.priceLines(basket, true);
      const line = result.lines.find(l => l.id === itemId);
      if (line && !line.manualDiscountAllowed) {
        throw new Error('This item is on a promotion that does not allow manual discounts');
      }
      this.applyPricing(basket, result);
      await this.updateBasketInDb(basket);
      return basket;
    });
  }

  async clearLineDiscount(itemId: string): Promise<Basket> {
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();
      const item = basket.items.find(i => i.id === itemId);
      if (!item) throw new Error('Cart line not found');
      delete item.lineDiscount;
      this.applyPricing(basket, await this.priceLines(basket, true));
      await this.updateBasketInDb(basket);
      return basket;
    });
  }

  /**
   * Manual discount on the whole sale. It replaces any coupon or redemption, since
   * only one cart-level discount applies at a time. Above the cashier limit, pass
   * the approving manager's id.
   */
  async applyCartDiscount(discount: ManualDiscount, approverId?: string): Promise<Basket> {
    return this.mutateBasket(async () => {
      const basket = await this.getOrCreateBasket();
      if (basket.items.length === 0) throw new Error('Nothing to discount: the basket is empty');
      validateManualDiscount(discount);

      const beforeCart = await this.priceLines(basket, false);
      const baseCents = beforeCart.subtotalCents - beforeCart.promotionCents - beforeCart.lineDiscountCents;
      const approved = await this.approveIfNeeded(discount, baseCents, approverId);

      basket.cartDiscount = { ...approved, source: 'manual' };
      basket.discountCode = undefined;
      this.applyPricing(basket, await this.priceLines(basket, true));
      await this.updateBasketInDb(basket);
      return basket;
    });
  }

  // ── Private helpers ─────────────────────────────────────────────────

  /**
   * Serialize basket mutations — each one reads the whole JSON document,
   * edits it, and writes it back, so they must run one at a time (BAS-01).
   * Not reentrant: private helpers must never re-enter this lock.
   */
  private async mutateBasket<T>(fn: () => Promise<T>): Promise<T> {
    return withKeyedLock('basket:active', fn);
  }

  private async getOrCreateBasket(): Promise<Basket> {
    try {
      const existing = await this.basketRepo.findActiveBasket();

      if (existing) {
        this.currentBasketId = existing.id;
        return this.mapRow(existing);
      }

      const id = generateUUID();
      await this.basketRepo.createBasket({ id, items: '[]', subtotal: 0, tax: 0, total: 0 });
      this.currentBasketId = id;

      const now = Date.now();
      return { id, items: [], subtotal: 0, tax: 0, total: 0, createdAt: new Date(now), updatedAt: new Date(now) };
    } catch (error) {
      this.logger.error({ message: 'Failed to get or create basket' }, error as Error);
      throw error;
    }
  }

  private mapRow(row: BasketRow): Basket {
    const items = JSON.parse(row.items) as BasketItem[];
    return {
      id: row.id,
      items,
      subtotal: row.subtotal,
      tax: row.tax,
      total: row.total,
      discountAmount: row.discount_amount ?? undefined,
      discountCode: row.discount_code ?? undefined,
      cartDiscount: row.cart_discount_json ? (JSON.parse(row.cart_discount_json) as CartDiscount) : undefined,
      lineDiscountTotal: sumMoney(items.map(i => i.pricing?.lineDiscountAmount ?? 0)),
      promotionDiscountTotal: sumMoney(items.map(i => i.pricing?.promotionAmount ?? 0)),
      customerEmail: row.customer_email ?? undefined,
      customerName: row.customer_name ?? undefined,
      note: row.note ?? undefined,
      saleMode: row.sale_mode ?? undefined,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }

  /**
   * The cart-level discount in force. Baskets saved before cart discounts had a
   * definition only have an amount; it is treated as a fixed cart discount.
   */
  private cartFor(basket: Basket): CartDiscount | undefined {
    if (basket.cartDiscount) return basket.cartDiscount;
    if (basket.discountAmount && basket.discountAmount > 0) {
      return {
        kind: 'amount',
        value: toCents(basket.discountAmount),
        reason: basket.discountCode ? `Discount ${basket.discountCode}` : 'Discount',
        source: basket.discountCode?.startsWith('REDEMPTION_') ? 'redemption' : 'coupon',
        code: basket.discountCode,
      };
    }
    return undefined;
  }

  /** Prices the basket with the active promotions. Pure apart from loading promotions. */
  private async priceLines(basket: Basket, includeCart: boolean): Promise<PricingResult> {
    const now = Date.now();
    const promotions = await (this.deps.promotions ?? promotionService).listActive(now);
    return priceBasket(basket.items.map(toPricingLine), {
      promotions,
      cartDiscount: includeCart ? this.cartFor(basket) : undefined,
      now,
    });
  }

  /** Writes the priced figures onto the basket and its lines. Does not save. */
  private applyPricing(basket: Basket, result: PricingResult): void {
    basket.items = basket.items.map((item, i) => ({ ...item, pricing: toPricingSnapshot(result.lines[i]) }));
    basket.subtotal = toDollars(result.subtotalCents);
    basket.tax = toDollars(result.taxCents); // Tax is on the net amount after every discount
    basket.total = toDollars(result.totalCents);
    basket.lineDiscountTotal = toDollars(result.lineDiscountCents);
    basket.promotionDiscountTotal = toDollars(result.promotionCents);
    basket.discountAmount = this.cartFor(basket) ? toDollars(result.cartDiscountCents) : undefined;
    basket.updatedAt = new Date();
  }

  private async recalculateAndSave(basket: Basket): Promise<Basket> {
    this.applyPricing(basket, await this.priceLines(basket, true));
    await this.updateBasketInDb(basket);
    return basket;
  }

  /**
   * Returns the discount with its approver recorded. A discount above the cashier
   * limit needs a manager with discount:manual. The service checks this itself,
   * so a caller cannot skip it.
   */
  private async approveIfNeeded(discount: ManualDiscount, baseCents: number, approverId?: string): Promise<ManualDiscount> {
    if (!needsManagerApproval(discount, baseCents)) {
      return { ...discount, approvedBy: undefined };
    }
    if (!approverId) throw new DiscountApprovalRequiredError();
    const allowed = await this.canApprove(approverId, 'discount:manual');
    if (!allowed) throw new DiscountApprovalRequiredError('That user cannot approve discounts');

    await auditLogService.log('discount:approved', {
      userId: approverId,
      details: `${discount.kind === 'percent' ? `${discount.value}%` : `${discount.value} cents`}: ${discount.reason}`,
    });
    return { ...discount, approvedBy: approverId };
  }

  private canApprove(userId: string, action: string): Promise<boolean> {
    return this.deps.canApprove ? this.deps.canApprove(userId, action) : permissionService.can(userId, action);
  }

  private async updateBasketInDb(basket: Basket): Promise<void> {
    await this.basketRepo.updateBasket(basket.id, {
      items: JSON.stringify(basket.items),
      subtotal: basket.subtotal,
      tax: basket.tax,
      total: basket.total,
      discountAmount: basket.discountAmount ?? null,
      discountCode: basket.discountCode ?? null,
      cartDiscountJson: basket.cartDiscount ? JSON.stringify(basket.cartDiscount) : null,
      customerEmail: basket.customerEmail ?? null,
      customerName: basket.customerName ?? null,
      note: basket.note ?? null,
      saleMode: basket.saleMode ?? null,
    });
  }
}

/** Maps a basket line to the pricing engine's input. */
function toPricingLine(item: BasketItem): PricingLine {
  return {
    id: item.id,
    productId: item.productId,
    category: item.category,
    brand: item.brand,
    season: item.season,
    priceCents: toCents(item.price),
    quantity: item.quantity,
    // Same rule as before: no rate, or marked non-taxable, means no local tax on the line.
    taxable: item.taxable !== false && item.taxRate !== undefined,
    taxRate: item.taxRate ?? 0,
    lineDiscount: item.lineDiscount,
  };
}

function toPricingSnapshot(line: LinePricing): LinePricingSnapshot {
  return {
    promotions: line.promotions.map(p => ({ promotionId: p.promotionId, name: p.name, amount: toDollars(p.cents) })),
    promotionAmount: toDollars(line.promotionCents),
    lineDiscountAmount: toDollars(line.lineDiscountCents),
    cartDiscountAmount: toDollars(line.cartDiscountCents),
    net: toDollars(line.netCents),
    tax: toDollars(line.taxCents),
  };
}
