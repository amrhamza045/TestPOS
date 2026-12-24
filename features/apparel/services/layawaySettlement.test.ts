import { settleLayawayAsSale } from './layawaySettlement';
import type { Layaway } from './LayawayService';

const mockContainer = {
  checkoutService: {
    createOrderFromItems: jest.fn(async () => ({ id: 'order-7' })),
    completePayment: jest.fn(async () => ({ success: true })),
  },
};
jest.mock('../../basket/services/BasketServiceFactory', () => ({
  getServiceContainer: jest.fn(async () => mockContainer),
}));

const layaway = {
  id: 'lay-1',
  items: [{ productId: 'tee', name: 'Tee', price: 25, quantity: 2, variantId: 'tee-m-red' }],
  total: 50,
  amountPaid: 50,
  balanceDue: 0,
  salespersonId: 'p1',
  status: 'open',
  payments: [
    { id: 'pay-1', amount: 20, method: 'cash', createdAt: new Date('2026-12-01T10:00:00Z') },
    { id: 'pay-2', amount: 30, method: 'card', createdAt: new Date('2026-12-05T10:00:00Z') },
  ],
  createdAt: new Date('2026-12-01T10:00:00Z'),
} as unknown as Layaway;

describe('settleLayawayAsSale', () => {
  beforeEach(() => jest.clearAllMocks());

  it('creates an order from the layaway items with the salesperson, then pays it with the recorded payments', async () => {
    const people = { list: jest.fn(async () => [{ id: 'p1', name: 'Sara', active: true }]) };
    const orderId = await settleLayawayAsSale(layaway, { id: 'u1', name: 'cashier' }, people);

    expect(orderId).toBe('order-7');
    expect(mockContainer.checkoutService.createOrderFromItems).toHaveBeenCalledWith(layaway.items, 'u1', 'cashier', {
      id: 'p1',
      name: 'Sara',
    });
    expect(mockContainer.checkoutService.completePayment).toHaveBeenCalledWith(
      'order-7',
      'cash',
      undefined,
      [
        expect.objectContaining({ id: 'pay-1', method: 'cash', amount: 20 }),
        expect.objectContaining({ id: 'pay-2', method: 'card', amount: 30 }),
      ],
      { preserveBasket: true }
    );
  });

  it('leaves the salesperson empty when none was recorded', async () => {
    await settleLayawayAsSale({ ...layaway, salespersonId: undefined } as Layaway, undefined, { list: async () => [] });
    expect(mockContainer.checkoutService.createOrderFromItems).toHaveBeenCalledWith(layaway.items, undefined, undefined, {
      id: undefined,
      name: undefined,
    });
  });
});
