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
import {
  PurchaseInsights,
  isPhoneCustomerKey,
  phoneCustomerKey,
  phonesMatch,
  sizeFromOptionSummary,
  summarizePurchases,
} from '../../domain/purchaseInsights';
import { normalizeSegment } from '../../domain/segments';

export interface CustomerOrderSummary {
  orderId: string;
  total: number;
  status: string;
  paymentMethod: string | null;
  createdAt: number;
  items: Array<{ name: string; quantity: number; price: number; optionSummary?: string | null }>;
}

export interface CreateCustomerInput {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
}

export interface CreateCustomerResult {
  customer: LocalCustomer;
  /** True when a new record was created; false when an existing one was reused. */
  created: boolean;
  /** True when the supplied phone already belongs to a different customer. */
  duplicatePhone?: boolean;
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
   *
   * C3 find-or-create: an exact synthetic-key match wins first; otherwise an
   * existing customer whose stored phone matches by the last-9-digits rule
   * (`+20 100…` vs `0100…`) is reused and its existing key returned — no
   * duplicate record, no legacy migration. A non-empty name updates the
   * stored name (latest wins); omitting it leaves the name unchanged.
   */
  async quickAddByPhone(phone: string, name?: string | null): Promise<string> {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 6) throw new Error('Enter a valid phone number');

    const key = phoneCustomerKey(digits);
    const existing = (await localCustomerRepository.findByEmail(key)) ?? (await localCustomerRepository.findByPhoneDigits(digits));
    if (existing) {
      const trimmedName = name?.trim();
      if (trimmedName) {
        await localCustomerRepository.upsert({ email: existing.email, name: trimmedName });
      }
      return existing.email;
    }

    await localCustomerRepository.upsert({ email: key, phone: digits, name: name?.trim() || null });
    return key;
  }

  /**
   * Manually create a customer from the Customers list.
   *
   * A name is required. The customer is identified by email when one is
   * given, otherwise by phone (same digits-only normalization and >=6-digit
   * validation as quick-add, reusing its find-or-create path so a phone can
   * never create a second record). When the phone already belongs to an
   * existing customer, that record is returned unchanged (notes aside) with
   * `created: false` instead of creating a duplicate — `duplicatePhone` is
   * set when a different email was also supplied. An existing email record
   * is likewise reused rather than duplicated.
   */
  async createCustomer(input: CreateCustomerInput): Promise<CreateCustomerResult> {
    const name = input.name?.trim() || null;
    if (!name) {
      throw new Error('Enter the customer name');
    }
    const email = input.email?.trim().toLowerCase() || null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Enter a valid email address');
    }
    const rawPhone = input.phone?.trim() ? input.phone : null;
    const phoneDigits = rawPhone ? rawPhone.replace(/\D/g, '') : null;
    if (phoneDigits && phoneDigits.length < 6) {
      throw new Error('Enter a valid phone number');
    }
    if (!email && !phoneDigits) {
      throw new Error('Enter a valid phone number');
    }
    const notes = input.notes?.trim() || null;

    const applyNotes = async (customer: LocalCustomer): Promise<LocalCustomer> => {
      if (!notes || notes === customer.notes) return customer;
      await localCustomerRepository.update(customer.id, { notes });
      return (await localCustomerRepository.findById(customer.id)) ?? customer;
    };

    if (phoneDigits) {
      const owner =
        (await localCustomerRepository.findByEmail(phoneCustomerKey(phoneDigits))) ??
        (await localCustomerRepository.findByPhoneDigits(phoneDigits));
      if (owner && (!email || owner.email !== email)) {
        return {
          customer: await applyNotes(owner),
          created: false,
          duplicatePhone: email !== null && owner.email !== email,
        };
      }
    }

    if (email) {
      const existing = await localCustomerRepository.findByEmail(email);
      if (existing) {
        return { customer: await applyNotes(existing), created: false };
      }
      await localCustomerRepository.upsert({ email, name, phone: phoneDigits, notes });
      const customer = await localCustomerRepository.findByEmail(email);
      if (!customer) {
        throw new Error('Could not create customer');
      }
      return { customer, created: true };
    }

    if (!phoneDigits) {
      throw new Error('Enter a valid phone number');
    }
    const key = await this.quickAddByPhone(phoneDigits, name);
    const customer = await localCustomerRepository.findByEmail(key);
    if (!customer) {
      throw new Error('Could not create customer');
    }
    return { customer: await applyNotes(customer), created: true };
  }

  /**
   * Find local customers by name, phone (digits or last-9 match), or a real
   * email address, for checkout in offline mode. Synthetic phone keys are
   * internal plumbing, so they are matched via the phone digits they encode
   * (through the stored `phone` field), never by their key text.
   */
  async searchLocalCustomers(query: string, limit = 10): Promise<LocalCustomer[]> {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const qDigits = q.replace(/\D/g, '');
    // Only treat the query as a phone fragment when it is phone-like (digits
    // and phone punctuation only, at least 3 digits). Otherwise a name query
    // with a stray digit ("ali 2") would match every phone containing "2".
    const isPhoneLikeQuery = qDigits.length >= 3 && q.replace(/[\d\s().+-]/g, '').length === 0;
    const all = await localCustomerRepository.findAll();
    return all
      .filter(c => {
        if ((c.name ?? '').toLowerCase().includes(q)) return true;
        if (!isPhoneCustomerKey(c.email) && c.email.toLowerCase().includes(q)) return true;
        const phoneDigits = (c.phone ?? '').replace(/\D/g, '');
        if (isPhoneLikeQuery && phoneDigits.includes(qDigits)) return true;
        return !!c.phone && phonesMatch(c.phone, q);
      })
      .slice(0, limit);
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

  /**
   * Update a customer profile. Returns the customer's email key after the
   * update (unchanged except when a phone-only customer's number changed).
   *
   * Phone input follows the same rules as quick-add for every customer type:
   * non-digits are stripped (the stored phone is digits-only), at least six
   * digits are required when a number is entered, and a number that already
   * belongs to another customer (exact synthetic key or last-9 match) is
   * rejected. Clearing the phone is allowed for real-email customers, but
   * not for phone-only customers, whose key is derived from the number.
   *
   * Phone-only customers are keyed by a synthetic email derived from their
   * phone number, so changing the number must atomically re-key the customer
   * row plus every linked order/loyalty/store-credit record (see
   * LocalCustomerRepository.rekeyCustomer). A format-only change to the same
   * number (e.g. +20… vs 0100…) does not re-key. Real-email customers keep
   * their email key — their phone is just a (now normalized) field.
   */
  async update(id: string, input: UpdateLocalCustomerInput, updatedBy?: string): Promise<string> {
    const customer = await localCustomerRepository.findById(id);
    let resultingEmail = customer?.email ?? '';
    let phoneRekey: { from: string; to: string } | null = null;
    let normalizedInput = input;

    if (customer && input.segment !== undefined) {
      normalizedInput = { ...normalizedInput, segment: normalizeSegment(input.segment) };
    }

    if (customer && input.phone !== undefined) {
      const rawPhone = input.phone?.trim() ? input.phone : null;
      const phoneOnly = isPhoneCustomerKey(customer.email);

      if (rawPhone === null) {
        if (phoneOnly) {
          throw new Error('Enter a valid phone number');
        }
        normalizedInput = { ...normalizedInput, phone: null };
      } else {
        const newDigits = rawPhone.replace(/\D/g, '');
        const currentDigits = (customer.phone ?? '').replace(/\D/g, '');
        if (newDigits !== currentDigits && newDigits.length < 6) {
          throw new Error('Enter a valid phone number');
        }

        const newEmail = phoneCustomerKey(newDigits);
        const sameNumber = newEmail === customer.email || (!!customer.phone && phonesMatch(customer.phone, newDigits));

        if (!sameNumber) {
          const conflict =
            (await localCustomerRepository.findByEmail(newEmail)) ?? (await localCustomerRepository.findByPhoneDigits(newDigits));
          if (conflict && conflict.id !== customer.id) {
            throw new Error('A customer with this phone number already exists');
          }
        }

        normalizedInput = { ...normalizedInput, phone: newDigits };

        if (phoneOnly && !sameNumber) {
          await localCustomerRepository.rekeyCustomer({
            id: customer.id,
            oldEmail: customer.email,
            newEmail,
            phone: newDigits,
            name: normalizedInput.name,
            notes: normalizedInput.notes,
            segment: normalizedInput.segment,
          });
          phoneRekey = { from: customer.email, to: newEmail };
          resultingEmail = newEmail;
        }
      }
    }

    if (!phoneRekey) {
      await localCustomerRepository.update(id, normalizedInput);
    }

    await auditLogService.log('customer:updated', {
      userId: updatedBy,
      details: `Customer ${id} profile updated`,
      metadata: {
        customerId: id,
        fields: Object.keys(input),
        ...(phoneRekey ? { rekeyedFrom: phoneRekey.from, rekeyedTo: phoneRekey.to, phoneChanged: true } : {}),
      },
    });

    return resultingEmail;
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
