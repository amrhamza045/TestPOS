/**
 * Salesperson wiring: the active salesperson is stamped on the order, a line
 * can carry its own salesperson, and the cashier is never used as a fallback.
 */
let uuidCounter = 0;
jest.mock('../../../shared/utils/uuid', () => ({
  generateUUID: () => `mock-uuid-${++uuidCounter}`,
}));
jest.mock('../../platform-clients/services/config/POSConfigService', () => ({
  DEFAULT_TAX_RATE: () => 0.08,
  MAX_SYNC_RETRIES: () => 3,
  posConfig: { values: { taxRate: 0.08, maxSyncRetries: 3, drawerOpenOnCash: true }, load: jest.fn() },
}));
jest.mock('../../../shared/services/audit/AuditLogService', () => ({
  auditLogService: { log: jest.fn() },
}));
jest.mock('../../orders-sync/services/order/OrderServiceFactory', () => ({
  OrderServiceFactory: {
    getInstance: jest.fn(() => ({
      getService: jest.fn(() => ({
        createDraftOrder: jest.fn(),
        cancelDraftOrder: jest.fn(),
        completeOrder: jest.fn(),
      })),
    })),
  },
}));
jest.mock('../../customers/services/loyalty/LoyaltyService', () => ({
  loyaltyService: { earnPoints: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('../../customers/services/customer/LocalCustomerService', () => ({
  localCustomerService: { upsert: jest.fn().mockResolvedValue('mock-id'), recordOrder: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('../../apparel/services/SalespersonService', () => ({
  salespersonService: { getActiveForSale: jest.fn() },
}));

import { CheckoutService } from './CheckoutService';
import { BasketServiceInterface } from '../../basket/services/BasketServiceInterface';
import { OrderRepository } from '../../orders-sync/repositories/OrderRepository';
import { OrderItemRepository } from '../../orders-sync/repositories/OrderItemRepository';
import { LoggerInterface } from '../../../shared/services/logger/LoggerInterface';
import { Basket } from '../../basket/services/basket';
import type { BasketItem } from '../../basket/services/basket';
import { salespersonService } from '../../apparel/services/SalespersonService';

const activeSalesperson = salespersonService.getActiveForSale as jest.Mock;

const shirt: BasketItem = {
  id: 'line-1',
  productId: 'shirt',
  variantId: 'shirt-m',
  name: 'Shirt',
  price: 20,
  quantity: 1,
} as BasketItem;

const jacket: BasketItem = {
  id: 'line-2',
  productId: 'jacket',
  variantId: 'jacket-l',
  name: 'Jacket',
  price: 50,
  quantity: 1,
  salespersonId: 'sp-line',
  salespersonName: 'Line Seller',
} as BasketItem;

function basketWith(items: BasketItem[]): Basket {
  return { id: 'basket-1', items, subtotal: 0, tax: 0, total: 0, createdAt: new Date(), updatedAt: new Date() } as Basket;
}

function makeService(items: BasketItem[]) {
  const basketService = {
    getBasket: jest.fn().mockResolvedValue(basketWith(items)),
  } as unknown as BasketServiceInterface;
  const orderRepo = {
    createWithItems: jest.fn().mockResolvedValue(undefined),
    create: jest.fn(),
    findAll: jest.fn().mockResolvedValue([]),
  } as unknown as jest.Mocked<OrderRepository>;
  const orderItemRepo = { createMany: jest.fn() } as unknown as jest.Mocked<OrderItemRepository>;
  const logger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    setLevel: jest.fn(),
    getLevel: jest.fn(),
    createChild: jest.fn(),
  } as unknown as LoggerInterface;
  const service = new CheckoutService(basketService, orderRepo, orderItemRepo, logger);
  return { service, orderRepo };
}

describe('CheckoutService salesperson wiring', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    activeSalesperson.mockResolvedValue(null);
  });

  it('stamps the active salesperson on the order and on lines without their own', async () => {
    activeSalesperson.mockResolvedValue({ id: 'sp-1', name: 'Nadia' });
    const { service, orderRepo } = makeService([shirt]);

    await service.startCheckout();

    const [orderInput, itemInputs] = orderRepo.createWithItems.mock.calls[0] as unknown as [
      { salespersonId: string | null; salespersonName: string | null },
      Array<{ salespersonId: string | null; salespersonName: string | null }>,
    ];
    expect(orderInput).toMatchObject({ salespersonId: 'sp-1', salespersonName: 'Nadia' });
    expect(itemInputs[0]).toMatchObject({ salespersonId: 'sp-1', salespersonName: 'Nadia' });
  });

  it('keeps a line’s own salesperson when the sale has an active one', async () => {
    activeSalesperson.mockResolvedValue({ id: 'sp-1', name: 'Nadia' });
    const { service, orderRepo } = makeService([shirt, jacket]);

    await service.startCheckout();

    const itemInputs = orderRepo.createWithItems.mock.calls[0][1] as unknown as Array<{
      productId: string;
      salespersonId: string | null;
      salespersonName: string | null;
    }>;
    expect(itemInputs.find(i => i.productId === 'jacket')).toMatchObject({ salespersonId: 'sp-line', salespersonName: 'Line Seller' });
    expect(itemInputs.find(i => i.productId === 'shirt')).toMatchObject({ salespersonId: 'sp-1' });
  });

  it('leaves salesperson empty when none is active', async () => {
    const { service, orderRepo } = makeService([shirt]);

    await service.startCheckout();

    const orderInput = orderRepo.createWithItems.mock.calls[0][0] as unknown as {
      salespersonId: string | null;
      salespersonName: string | null;
    };
    expect(orderInput.salespersonId).toBeNull();
    expect(orderInput.salespersonName).toBeNull();
  });

  it('createOrderFromItems stamps the salesperson passed in', async () => {
    const { service, orderRepo } = makeService([]);

    await service.createOrderFromItems([shirt], 'cashier-1', 'Cashier One', { id: 'sp-2', name: 'Omar' });

    const orderInput = orderRepo.createWithItems.mock.calls[0][0] as unknown as { salespersonId: string | null; cashierId: string | null };
    expect(orderInput).toMatchObject({ salespersonId: 'sp-2', cashierId: 'cashier-1' });
  });

  it('createOrderFromItems without a salesperson does not borrow the cashier', async () => {
    const { service, orderRepo } = makeService([]);

    await service.createOrderFromItems([shirt], 'cashier-1', 'Cashier One');

    const orderInput = orderRepo.createWithItems.mock.calls[0][0] as unknown as { salespersonId: string | null; cashierId: string | null };
    expect(orderInput.salespersonId).toBeNull();
    expect(orderInput.cashierId).toBe('cashier-1');
  });
});
