/**
 * RET-01 / RET-02 regression tests.
 *
 * RET-01: the exchange order must be built from the exchange session's
 * selected items — never from the live sale basket.
 * RET-02: confirmation requires 'exchange:process' permission (or a verified
 * approver), and settlement is recorded as explicit tender lines — including
 * the consumed return credit — that must cover the new order total.
 */
jest.mock('../../../../shared/services/logger/LoggerFactory', () => ({
  LoggerFactory: {
    getInstance: () => ({
      createLogger: () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
    }),
  },
}));

jest.mock('../../../../shared/services/audit/AuditLogService', () => ({
  auditLogService: { log: jest.fn().mockResolvedValue(undefined) },
}));

const mockReturnDelete = jest.fn();
const mockLinkToExchange = jest.fn();
jest.mock('../../repositories/ReturnRepository', () => ({
  getReturnRepository: () => ({ delete: mockReturnDelete, linkToExchange: mockLinkToExchange }),
}));

const mockOrderDelete = jest.fn();
const mockOrderFindById = jest.fn().mockResolvedValue({ id: 'orig-order', platform: 'offline' });
jest.mock('../../../orders-sync/repositories/OrderRepository', () => ({
  getOrderRepository: () => ({ delete: mockOrderDelete, findById: mockOrderFindById }),
}));

const mockUpdateInventory = jest.fn().mockResolvedValue({ successful: 1, failed: 0, errors: [] });
jest.mock('../../../inventory/services/InventoryServiceFactory', () => ({
  InventoryServiceFactory: {
    getInstance: () => ({
      getService: () => ({ updateInventory: mockUpdateInventory }),
    }),
  },
}));

jest.mock('../../../multi-register/services/InstoreApiConfig', () => ({
  instoreApiConfig: { isClient: false },
}));

jest.mock('../../../authentication/services/permissions/PermissionService', () => ({
  permissionService: { can: jest.fn() },
}));

let mockUuidCounter = 0;
jest.mock('../../../../shared/utils/uuid', () => ({
  generateUUID: () => `uuid-${++mockUuidCounter}`,
}));

import { ExchangeService, ExchangeSession } from './ExchangeService';
import { ReturnService } from '../refunds/RefundService';
import { CheckoutServiceInterface } from '../../../checkout/services/CheckoutServiceInterface';
import { permissionService } from '../../../authentication/services/permissions/PermissionService';
import type { PaymentLine } from '../../../orders-sync/services/order/order';
import type { LocalOrder } from '../../../orders-sync/services/order/order';

const mockCan = permissionService.can as jest.Mock;

function makeReturnService(): jest.Mocked<Pick<ReturnService, 'processReturn' | 'processRefund'>> {
  return {
    processReturn: jest.fn().mockResolvedValue({ success: true, returnIds: ['ret-1'], totalRefund: 10 }),
    processRefund: jest.fn().mockResolvedValue({ success: true, refundId: 'ref-cash-1', amount: 0, timestamp: new Date() }),
  };
}

function makeCheckout(
  orderTotal = 10
): jest.Mocked<Pick<CheckoutServiceInterface, 'createOrderFromItems' | 'startCheckout' | 'completePayment'>> {
  return {
    createOrderFromItems: jest.fn().mockResolvedValue({ id: 'new-order-1', total: orderTotal } as LocalOrder),
    startCheckout: jest.fn(),
    completePayment: jest.fn().mockResolvedValue({ success: true, orderId: 'new-order-1' }),
  };
}

function makeSession(overrides: Partial<ExchangeSession> = {}): ExchangeSession {
  return {
    id: 'ex-1',
    originalOrderId: 'orig-order',
    returnItems: [
      { orderItemId: 'oi-1', productId: 'p-old', productName: 'Old Item', quantity: 1, price: 10, refundAmount: 10, restock: true },
    ],
    returnCredit: 10,
    newItems: [{ id: 'line-new', productId: 'p-new', name: 'New Item', price: 10, quantity: 1 }],
    newItemsTotal: 10,
    netDue: 0,
    payments: [],
    remainingDue: 0,
    ...overrides,
  };
}

function getService(returnService: ReturnService, checkout: CheckoutServiceInterface): ExchangeService {
  (ExchangeService as unknown as { instance?: ExchangeService }).instance = undefined;
  return ExchangeService.getInstance(returnService, checkout);
}

describe('ExchangeService.confirm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // cash-1 lacks exchange:process; mgr-1 holds it
    mockCan.mockImplementation(async (userId: string) => userId === 'mgr-1');
  });

  it('builds the new order from the exchange session items, not the live basket (RET-01)', async () => {
    const returnSvc = makeReturnService();
    const checkout = makeCheckout(10);
    const svc = getService(returnSvc as unknown as ReturnService, checkout as unknown as CheckoutServiceInterface);
    const session = makeSession();

    const result = await svc.confirm(session, 'mgr-1', 'Manager');

    expect(result.success).toBe(true);
    expect(checkout.createOrderFromItems).toHaveBeenCalledWith(session.newItems, 'mgr-1', 'Manager');
    expect(checkout.startCheckout).not.toHaveBeenCalled();
    // The exchange order must not touch the live basket when completing
    expect(checkout.completePayment).toHaveBeenCalledWith('new-order-1', expect.any(String), expect.anything(), expect.any(Array), {
      preserveBasket: true,
    });
  });

  it('settles an equal-value exchange with an explicit return-credit tender line (RET-02)', async () => {
    const returnSvc = makeReturnService();
    const checkout = makeCheckout(10);
    const svc = getService(returnSvc as unknown as ReturnService, checkout as unknown as CheckoutServiceInterface);

    const result = await svc.confirm(makeSession(), 'mgr-1', 'Manager');

    expect(result.success).toBe(true);
    const tenderLines = (checkout.completePayment as jest.Mock).mock.calls[0][3] as PaymentLine[];
    expect(tenderLines).toHaveLength(1);
    expect(tenderLines[0]).toMatchObject({ method: 'store_credit', amount: 10, transactionId: 'orig-order' });
    // Tender lines cover the order total exactly — no zero-tender 'other' payment
    expect(tenderLines.every(l => l.method !== 'other')).toBe(true);
  });

  it('rejects confirmation when neither cashier nor approver holds exchange:process (RET-02)', async () => {
    const returnSvc = makeReturnService();
    const checkout = makeCheckout(10);
    const svc = getService(returnSvc as unknown as ReturnService, checkout as unknown as CheckoutServiceInterface);

    const result = await svc.confirm(makeSession(), 'cash-1', 'Cashier');

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/exchange permission|manager approval/);
    expect(returnSvc.processReturn).not.toHaveBeenCalled();
    expect(checkout.createOrderFromItems).not.toHaveBeenCalled();
  });

  it('accepts confirmation when the approver id holds exchange:process', async () => {
    const returnSvc = makeReturnService();
    const checkout = makeCheckout(10);
    const svc = getService(returnSvc as unknown as ReturnService, checkout as unknown as CheckoutServiceInterface);

    const result = await svc.confirm(makeSession(), 'cash-1', 'Cashier', { approvedByUserId: 'mgr-1' });

    expect(result.success).toBe(true);
    expect(mockCan).toHaveBeenCalledWith('mgr-1', 'exchange:process');
  });

  it('rejects a forged approver id that does not hold the permission', async () => {
    const returnSvc = makeReturnService();
    const checkout = makeCheckout(10);
    const svc = getService(returnSvc as unknown as ReturnService, checkout as unknown as CheckoutServiceInterface);

    const result = await svc.confirm(makeSession(), 'cash-1', 'Cashier', { approvedByUserId: 'cash-2' });

    expect(result.success).toBe(false);
    expect(returnSvc.processReturn).not.toHaveBeenCalled();
  });

  it('settles a top-up payment plus the remaining credit as tender lines', async () => {
    const returnSvc = makeReturnService();
    const checkout = makeCheckout(30);
    const svc = getService(returnSvc as unknown as ReturnService, checkout as unknown as CheckoutServiceInterface);
    const session = makeSession({
      newItems: [{ id: 'line-new', productId: 'p-new', name: 'New Item', price: 30, quantity: 1 }],
      newItemsTotal: 30,
      netDue: 20,
      remainingDue: 0,
      payments: [{ id: 'pay-1', method: 'cash', amount: 20, processedAt: Date.now() }],
    });

    const result = await svc.confirm(session, 'mgr-1', 'Manager');

    expect(result.success).toBe(true);
    const tenderLines = (checkout.completePayment as jest.Mock).mock.calls[0][3] as PaymentLine[];
    expect(tenderLines).toHaveLength(2);
    expect(tenderLines[0]).toMatchObject({ method: 'cash', amount: 20 });
    expect(tenderLines[1]).toMatchObject({ method: 'store_credit', amount: 10, transactionId: 'orig-order' });
    expect(tenderLines.reduce((s, p) => s + p.amount, 0)).toBe(30);
  });

  it('records a cash refund when the return exceeds the new order (cheaper exchange)', async () => {
    const returnSvc = makeReturnService();
    const checkout = makeCheckout(60);
    const svc = getService(returnSvc as unknown as ReturnService, checkout as unknown as CheckoutServiceInterface);
    const session = makeSession({
      returnItems: [
        { orderItemId: 'oi-1', productId: 'p-old', productName: 'Old Item', quantity: 1, price: 100, refundAmount: 100, restock: true },
      ],
      returnCredit: 100,
      newItems: [{ id: 'line-new', productId: 'p-new', name: 'Cheaper Item', price: 60, quantity: 1 }],
      newItemsTotal: 60,
      netDue: -40,
      remainingDue: -40,
    });

    const result = await svc.confirm(session, 'mgr-1', 'Manager');

    expect(result.success).toBe(true);
    expect(result.creditOwed).toBe(40);
    expect(returnSvc.processRefund).toHaveBeenCalledWith('orig-order', expect.objectContaining({ amount: 40 }), undefined, {
      forReturn: true,
    });
    // Only the consumed credit ($60) is tendered on the replacement order
    const tenderLines = (checkout.completePayment as jest.Mock).mock.calls[0][3] as PaymentLine[];
    expect(tenderLines[0]).toMatchObject({ method: 'store_credit', amount: 60 });
  });

  it('refuses to confirm while any returned line has no saleable/damaged choice (no default)', async () => {
    const returnSvc = makeReturnService();
    const checkout = makeCheckout(10);
    const svc = getService(returnSvc as unknown as ReturnService, checkout as unknown as CheckoutServiceInterface);
    const session = makeSession({
      returnItems: [{ orderItemId: 'oi-1', productId: 'p-old', productName: 'Old Item', quantity: 1, price: 10, refundAmount: 10 }],
    });

    const result = await svc.confirm(session, 'mgr-1', 'Manager');

    expect(result.success).toBe(false);
    expect(result.errorCode).toBe('restock_required');
    expect(checkout.createOrderFromItems).not.toHaveBeenCalled();
  });

  it('records the saleable or damaged choice for one returned line', () => {
    const svc = getService(makeReturnService() as unknown as ReturnService, makeCheckout(10) as unknown as CheckoutServiceInterface);
    const session = makeSession({
      returnItems: [{ orderItemId: 'oi-1', productId: 'p-old', productName: 'Old Item', quantity: 1, price: 10, refundAmount: 10 }],
    });

    const updated = svc.setReturnRestock(session, 0, false);

    expect(updated.returnItems[0].restock).toBe(false);
    expect(session.returnItems[0].restock).toBeUndefined();
  });

  it('reverses restocked return stock and deletes unpaid replacement order when payment fails', async () => {
    const returnSvc = makeReturnService();
    const checkout = makeCheckout(10);
    checkout.completePayment.mockResolvedValue({ success: false, orderId: 'new-order-1', error: 'Card declined' });
    const svc = getService(returnSvc as unknown as ReturnService, checkout as unknown as CheckoutServiceInterface);
    const session = makeSession({
      returnItems: [
        {
          orderItemId: 'oi-1',
          productId: 'p-old',
          variantId: 'v-old',
          productName: 'Old Item',
          quantity: 2,
          price: 10,
          refundAmount: 20,
          restock: true,
        },
        {
          orderItemId: 'oi-2',
          productId: 'p-dmg',
          variantId: 'v-dmg',
          productName: 'Damaged Item',
          quantity: 1,
          price: 5,
          refundAmount: 5,
          restock: false,
        },
      ],
      returnCredit: 25,
    });
    returnSvc.processReturn.mockResolvedValue({ success: true, returnIds: ['ret-1', 'ret-2'], totalRefund: 25 });

    const result = await svc.confirm(session, 'mgr-1', 'Manager');

    expect(result.success).toBe(false);
    expect(result.error).toContain('Card declined');
    expect(mockReturnDelete).toHaveBeenCalledWith('ret-1');
    expect(mockReturnDelete).toHaveBeenCalledWith('ret-2');
    expect(mockOrderDelete).toHaveBeenCalledWith('new-order-1');
    expect(mockUpdateInventory).toHaveBeenCalledTimes(1);
    expect(mockUpdateInventory).toHaveBeenCalledWith([
      expect.objectContaining({
        productId: 'p-old',
        variantId: 'v-old',
        quantity: -2,
        adjustment: true,
        referenceType: 'return',
        referenceId: 'ret-1',
      }),
    ]);
  });

  it('never deletes a replacement order whose payment was already recorded when aborting', async () => {
    const returnSvc = makeReturnService();
    const checkout = makeCheckout(10);
    checkout.completePayment.mockResolvedValue({ success: false, orderId: 'new-order-1', error: 'Post-payment error' });
    mockOrderFindById.mockImplementation(async (id: string) =>
      id === 'new-order-1'
        ? { id: 'new-order-1', platform: 'offline', status: 'paid', paid_at: Date.now(), payment_transaction_id: 'tx-1' }
        : { id: 'orig-order', platform: 'offline' }
    );
    const svc = getService(returnSvc as unknown as ReturnService, checkout as unknown as CheckoutServiceInterface);

    const result = await svc.confirm(makeSession(), 'mgr-1', 'Manager');

    expect(result.success).toBe(false);
    expect(mockOrderDelete).not.toHaveBeenCalled();
  });
});
