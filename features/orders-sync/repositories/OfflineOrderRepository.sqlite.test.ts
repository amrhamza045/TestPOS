/**
 * Order and order-item persistence on real SQLite: the pricing columns written
 * at checkout come back intact, and a sale that fails part-way leaves nothing behind.
 */
jest.mock('expo-sqlite', () => {
  const { openDb } = require('../../../tests/helpers/nodeSqliteAdapter');
  const real = openDb();
  return {
    openDatabaseAsync: jest.fn(async () => real),
    openDatabaseSync: jest.fn(() => real),
  };
});

import { db } from '../../../shared/utils/db';
import { initializeSchema } from '../../../shared/utils/dbSchema';
import { orderItemRepository } from './OrderItemRepository';
import { OfflineOrderRepository } from './OfflineOrderRepository';
import type { CreateOrderInput } from './OrderRepository';

const order = (id: string, overrides: Partial<CreateOrderInput> = {}): CreateOrderInput => ({
  id,
  platform: null,
  subtotal: 100,
  tax: 10,
  total: 110,
  discountAmount: 15,
  discountCode: null,
  customerEmail: null,
  customerName: null,
  note: null,
  cashierId: 'cashier-1',
  cashierName: 'Sara',
  status: 'paid',
  createdAt: 1000,
  lineDiscountTotal: 5,
  promotionDiscountTotal: 10,
  cartDiscountReason: 'Loyal customer',
  cartDiscountApprovedBy: 'mgr-2',
  ...overrides,
});

const item = (orderId: string, overrides: Record<string, unknown> = {}) => ({
  orderId,
  productId: 'tee',
  name: 'Linen tee',
  price: 25,
  quantity: 2,
  taxable: true,
  taxRate: 0.1,
  lineDiscount: 5,
  lineDiscountReason: 'Damaged packaging',
  lineDiscountApprovedBy: null,
  promotionDiscount: 10,
  promotionLabels: JSON.stringify(['Second piece 50%']),
  ...overrides,
});

describe('OfflineOrderRepository — pricing columns on SQLite', () => {
  const repo = new OfflineOrderRepository();

  beforeAll(async () => {
    await initializeSchema(db);
  });

  it('round-trips the order-level discount and approval fields', async () => {
    await repo.create(order('ord-1'));

    const row = await repo.findById('ord-1');
    expect(row).toMatchObject({
      id: 'ord-1',
      discount_amount: 15,
      line_discount_total: 5,
      promotion_discount_total: 10,
      cart_discount_reason: 'Loyal customer',
      cart_discount_approved_by: 'mgr-2',
    });
  });

  it('stores each line’s discount, reason, approver and promotion labels', async () => {
    await repo.createWithItems(order('ord-2'), [
      item('ord-2'),
      item('ord-2', { productId: 'jeans', name: 'Denim', lineDiscountApprovedBy: 'mgr-9', promotionDiscount: null, promotionLabels: null }),
    ]);

    const items = await orderItemRepository.findByOrderId('ord-2');
    expect(items).toHaveLength(2);
    const tee = items.find(i => i.product_id === 'tee')!;
    expect(tee).toMatchObject({
      line_discount: 5,
      line_discount_reason: 'Damaged packaging',
      promotion_discount: 10,
      promotion_labels: JSON.stringify(['Second piece 50%']),
    });
    const jeans = items.find(i => i.product_id === 'jeans')!;
    expect(jeans).toMatchObject({ line_discount_approved_by: 'mgr-9', promotion_discount: null });
  });

  it('leaves neither the order nor any line behind when a line fails to save', async () => {
    const broken = item('ord-3', { name: null as unknown as string });

    await expect(repo.createWithItems(order('ord-3'), [item('ord-3'), broken])).rejects.toThrow();

    expect(await repo.findById('ord-3')).toBeNull();
    expect(await orderItemRepository.findByOrderId('ord-3')).toHaveLength(0);
  });
});
