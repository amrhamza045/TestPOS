/**
 * LocalCustomerService
 *
 * CRUD for local_customers and purchase history queries.
 * Called by BasketService.setCustomer() to ensure a local profile exists
 * for every customer attached to a basket.
 *
 * See: docs/specs/customer/crm-loyalty.md §2.1, §2.2
 */

import {
  localCustomerRepository,
  LocalCustomer,
  UpsertLocalCustomerInput,
  UpdateLocalCustomerInput,
} from '../../repositories/LocalCustomerRepository';
import { getOrderRepository } from '../../../orders-sync/repositories/OrderRepository';
import { getOrderItemRepository } from '../../../orders-sync/repositories/OrderItemRepository';
import { auditLogService } from '../../../../shared/services/audit/AuditLogService';
import { LoggerFactory } from '../../../../shared/services/logger/LoggerFactory';
import { permissionService } from '../../../authentication/services/permissions/PermissionService';
import { PurchaseInsights, phoneCustomerKey, sizeFromOptionSummary, summarizePurchases } from '../../domain/purchaseInsights';

export interface CustomerOrderSummary {
  orderId: string;
  total: number;
  status: string;
  paymentMethod: string | null;
  createdAt: number;
  items: Array<{ name: string; quantity: number; price: number; optionSummary?: string | null }>;
}

export class LocalCustomerService {
  private static instance: LocalCustomerService;
  private logger = LoggerFactory.getInstance().createLogger('LocalCustomerService');

  private constructor() {}

  static getInstance(): LocalCustomerService {
    if (!LocalCustomerService.instance) {
      LocalCustomerService.instance = new LocalCustomerService();
    }
    return LocalCustomerService.instance;
  }

  /**
   * Upsert a local customer profile by email.
   * Called automatically when a customer is attached to the basket.
   */
  async upsert(input: UpsertLocalCustomerInput): Promise<string> {
    return localCustomerRepository.upsert(input);
  }

  /**
   * Quick add by phone at the till: a profile with no email. The phone number
   * gives it a stable synthetic key, so it can be attached to a sale like any
   * other customer. Returns that key.
   */
  async quickAddByPhone(phone: string, name?: string | null): Promise<string> {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 6) throw new Error('Enter a valid phone number');
    const key = phoneCustomerKey(digits);
    await localCustomerRepository.upsert({ email: key, phone: digits, name: name?.trim() || null });
    return key;
  }

  /** Purchase figures and the usual size for a customer, from their order history. */
  async getPurchaseInsights(email: string, limit = 200): Promise<{ insights: PurchaseInsights; recent: CustomerOrderSummary[] }> {
    const history = await this.getOrderHistory(email, limit);
    const insights = summarizePurchases(
      history.map(o => ({
        createdAt: o.createdAt,
        total: o.total,
        status: o.status,
        items: o.items.map(i => ({
          name: i.name,
          quantity: i.quantity,
          size: sizeFromOptionSummary(i.optionSummary),
        })),
      }))
    );
    return { insights, recent: history.slice(0, 3) };
  }

  async findByEmail(email: string): Promise<LocalCustomer | null> {
    return localCustomerRepository.findByEmail(email);
  }

  async findById(id: string): Promise<LocalCustomer | null> {
    return localCustomerRepository.findById(id);
  }

  async findAll(segment?: string): Promise<LocalCustomer[]> {
    return localCustomerRepository.findAll(segment);
  }

  async update(id: string, input: UpdateLocalCustomerInput, updatedBy?: string): Promise<void> {
    // customer:edit is a registered action key — profile edits must come from
    // an identified, permissioned actor (AUTH-02). Viewing customers is
    // cashier-allowed via customer:view; editing stays manager+.
    if (!updatedBy || !(await permissionService.can(updatedBy, 'customer:edit'))) {
      throw new Error('Permission denied: customer:edit');
    }
    await localCustomerRepository.update(id, input);
    await auditLogService.log('customer:updated', {
      userId: updatedBy,
      details: `Customer ${id} profile updated`,
      metadata: { customerId: id, fields: Object.keys(input) },
    });
  }

  /**
   * Get the last N orders for a customer by email.
   * Joins order_items for line detail.
   */
  async getOrderHistory(email: string, limit = 20): Promise<CustomerOrderSummary[]> {
    try {
      const orders = await getOrderRepository().findAll();
      const customerOrders = orders
        .filter(o => o.customer_email?.toLowerCase() === email.toLowerCase())
        .sort((a, b) => b.created_at - a.created_at)
        .slice(0, limit);

      const summaries: CustomerOrderSummary[] = [];
      for (const order of customerOrders) {
        const itemRows = await getOrderItemRepository().findByOrderId(order.id);
        summaries.push({
          orderId: order.id,
          total: order.total,
          status: order.status,
          paymentMethod: order.payment_method,
          createdAt: order.created_at,
          items: itemRows.map(i => ({ name: i.name, quantity: i.quantity, price: i.price, optionSummary: i.option_summary })),
        });
      }
      return summaries;
    } catch (err) {
      this.logger.error({ message: `Failed to get order history for ${email}` }, err instanceof Error ? err : new Error(String(err)));
      return [];
    }
  }

  /** Called by CheckoutService after a successful payment to update stats */
  async recordOrder(email: string, orderTotal: number): Promise<void> {
    try {
      await localCustomerRepository.recordOrder(email, orderTotal);
    } catch (err) {
      // Non-blocking — stats update failure must not block checkout
      this.logger.warn({ message: `Failed to record order stats for ${email}: ${err instanceof Error ? err.message : String(err)}` });
    }
  }
}

export const localCustomerService = LocalCustomerService.getInstance();
