/**
 * processReturn enforces the return policy: final-sale lines and the return window, with a
 * manager override that is verified (permission + reason) and audited.
 */
jest.mock('../../../../shared/services/logger/LoggerFactory', () => ({
  LoggerFactory: {
    getInstance: jest.fn(() => ({
      createLogger: jest.fn(() => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() })),
    })),
  },
}));

jest.mock('../../repositories/ReturnRepository', () => {
  const repo = {
    create: jest.fn(async () => 'ret-1'),
    updateStatus: jest.fn(async () => undefined),
    findByOrderId: jest.fn(async () => []),
    findById: jest.fn(),
    updateRefundStatus: jest.fn(),
    findUnrefunded: jest.fn(async () => []),
  };
  return { returnRepository: repo, getReturnRepository: () => repo };
});

jest.mock('../../../orders-sync/repositories/OrderRepository', () => {
  const repo = { findById: jest.fn() };
  return { orderRepository: repo, getOrderRepository: () => repo };
});

jest.mock('../../../orders-sync/repositories/OrderItemRepository', () => {
  const repo = { findByOrderId: jest.fn() };
  return {
    OrderItemRepository: jest.fn().mockImplementation(() => repo),
    orderItemRepository: repo,
    getOrderItemRepository: () => repo,
  };
});

jest.mock('../../repositories/ReturnPolicyRepository', () => ({
  returnPolicyRepository: { nonReturnableProductIds: jest.fn(), setNonReturnable: jest.fn() },
}));

jest.mock('../../../authentication/services/permissions/PermissionService', () => ({
  permissionService: { can: jest.fn() },
}));

jest.mock('../../../inventory/services/InventoryServiceFactory', () => ({
  InventoryServiceFactory: {
    getInstance: () => ({ getService: () => ({ updateInventory: jest.fn(async () => ({ failed: 0 })) }) }),
  },
}));

jest.mock('../../../../shared/services/audit/AuditLogService', () => ({
  auditLogService: { log: jest.fn(async () => undefined) },
}));

jest.mock('../../../../shared/services/notifications/NotificationService', () => ({
  notificationService: { notify: jest.fn() },
}));

jest.mock('../../../platform-clients/services/config/POSConfigService', () => ({
  posConfig: { values: { returnWindowDays: 30, fiscalEnabled: false } },
}));

jest.mock('../../../fiscal/services/FiscalServiceFactory', () => ({
  getFiscalService: jest.fn(),
}));

import { returnService } from './RefundService';
import { returnRepository } from '../../repositories/ReturnRepository';
import { getOrderRepository } from '../../../orders-sync/repositories/OrderRepository';
import { getOrderItemRepository } from '../../../orders-sync/repositories/OrderItemRepository';
import { returnPolicyRepository } from '../../repositories/ReturnPolicyRepository';
import { permissionService } from '../../../authentication/services/permissions/PermissionService';
import { auditLogService } from '../../../../shared/services/audit/AuditLogService';
import { posConfig } from '../../../platform-clients/services/config/POSConfigService';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();

const orderRepo = getOrderRepository() as unknown as { findById: jest.Mock };
const itemRepo = getOrderItemRepository() as unknown as { findByOrderId: jest.Mock };
const policyRepo = returnPolicyRepository as unknown as { nonReturnableProductIds: jest.Mock };
const can = permissionService.can as unknown as jest.Mock;
const createReturn = returnRepository.create as unknown as jest.Mock;
const audit = auditLogService.log as unknown as jest.Mock;

function seed(paidDaysAgo: number) {
  orderRepo.findById.mockResolvedValue({
    id: 'order-1',
    status: 'paid',
    total: 20,
    subtotal: 20,
    discount_amount: 0,
    platform: null,
    paid_at: NOW - paidDaysAgo * DAY,
  });
  itemRepo.findByOrderId.mockResolvedValue([
    {
      id: 'line-normal',
      order_id: 'order-1',
      product_id: 'p-normal',
      variant_id: null,
      name: 'Tee',
      price: 10,
      quantity: 1,
      tax_rate: 0,
      line_discount: null,
      promotion_discount: null,
    },
    {
      id: 'line-final',
      order_id: 'order-1',
      product_id: 'p-final',
      variant_id: null,
      name: 'Sale coat',
      price: 10,
      quantity: 1,
      tax_rate: 0,
      line_discount: null,
      promotion_discount: null,
    },
  ]);
  policyRepo.nonReturnableProductIds.mockResolvedValue(new Set(['p-final']));
}

const item = (orderItemId: string, productId: string) => ({
  orderItemId,
  productId,
  productName: productId,
  quantity: 1,
  refundAmount: 10,
  restock: true,
});

describe('processReturn return policy', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (posConfig.values as { returnWindowDays?: number }).returnWindowDays = 30;
    can.mockResolvedValue(true);
  });

  it('refuses a final-sale line without writing anything', async () => {
    seed(3);
    const result = await returnService.processReturn({ orderId: 'order-1', items: [item('line-final', 'p-final')] });

    expect(result.success).toBe(false);
    expect(result.errorCode).toBe('policy_blocked');
    expect(result.blockedOrderItemIds).toEqual(['line-final']);
    expect(createReturn).not.toHaveBeenCalled();
  });

  it('refuses any line once the return window has passed', async () => {
    seed(45);
    const result = await returnService.processReturn({ orderId: 'order-1', items: [item('line-normal', 'p-normal')] });

    expect(result.errorCode).toBe('policy_blocked');
    expect(result.error).toContain('window_expired');
    expect(createReturn).not.toHaveBeenCalled();
  });

  it('returns a normal line inside the window', async () => {
    seed(3);
    const result = await returnService.processReturn({ orderId: 'order-1', items: [item('line-normal', 'p-normal')] });

    expect(result.success).toBe(true);
    expect(createReturn).toHaveBeenCalledTimes(1);
  });

  it('accepts a manager override with the permission and a reason, and audits it', async () => {
    seed(3);
    const result = await returnService.processReturn({
      orderId: 'order-1',
      items: [item('line-final', 'p-final')],
      processedBy: 'cashier-1',
      policyOverride: { approvedByUserId: 'manager-1', reason: 'Faulty on arrival' },
    });

    expect(result.success).toBe(true);
    expect(can).toHaveBeenCalledWith('manager-1', 'return:override');
    expect(audit).toHaveBeenCalledWith(
      'return:policy_override',
      expect.objectContaining({ userId: 'manager-1', metadata: expect.objectContaining({ reason: 'Faulty on arrival' }) })
    );
  });

  it('refuses an override from someone without the return override permission', async () => {
    seed(3);
    can.mockResolvedValue(false);
    const result = await returnService.processReturn({
      orderId: 'order-1',
      items: [item('line-final', 'p-final')],
      policyOverride: { approvedByUserId: 'cashier-2', reason: 'Please' },
    });

    expect(result.errorCode).toBe('override_denied');
    expect(createReturn).not.toHaveBeenCalled();
  });

  it('refuses an override with no reason', async () => {
    seed(3);
    const result = await returnService.processReturn({
      orderId: 'order-1',
      items: [item('line-final', 'p-final')],
      policyOverride: { approvedByUserId: 'manager-1', reason: '   ' },
    });

    expect(result.errorCode).toBe('override_denied');
    expect(createReturn).not.toHaveBeenCalled();
  });
});
