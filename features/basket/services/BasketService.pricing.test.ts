/**
 * Line and cart discounts on real SQLite: the cashier limit, the manager
 * approval path, and a sale discount replacing a coupon.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

jest.mock('expo-sqlite', () => {
  const { openDb } = require('../../../tests/helpers/nodeSqliteAdapter');
  const real = openDb();
  return {
    openDatabaseAsync: jest.fn(async () => real),
    openDatabaseSync: jest.fn(() => real),
  };
});

let uuidCounter = 0;
jest.mock('../../../shared/utils/uuid', () => ({
  generateUUID: () => `mock-uuid-${++uuidCounter}`,
}));

jest.mock('../../customers/services/customer/LocalCustomerService', () => ({
  localCustomerService: { upsert: jest.fn().mockResolvedValue('mock-id') },
}));

jest.mock('../../discounts/services/DiscountServiceFactory', () => ({
  DiscountServiceFactory: { getInstance: jest.fn() },
}));

import { db } from '../../../shared/utils/db';
import { initializeSchema } from '../../../shared/utils/dbSchema';
import { auditLogService } from '../../../shared/services/audit/AuditLogService';
import { BasketService } from './BasketService';
import { BasketRepository } from '../repositories/BasketRepository';
import { LocalDiscountService } from '../../discounts/services/LocalDiscountService';
import { DiscountServiceFactory } from '../../discounts/services/DiscountServiceFactory';
import { DiscountApprovalRequiredError } from '../../pricing/domain/pricing';
import type { LoggerInterface } from '../../../shared/services/logger/LoggerInterface';

const realDb = db as unknown as SQLiteDatabase;

const logger = {
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  setLevel: jest.fn(),
  getLevel: jest.fn(),
  createChild: jest.fn(),
} as unknown as LoggerInterface;

describe('BasketService line and cart discounts', () => {
  let service: BasketService;
  let canApprove: jest.Mock;

  beforeEach(async () => {
    await initializeSchema(realDb);
    await realDb.runAsync('DELETE FROM baskets');
    const discountService = new LocalDiscountService();
    await discountService.initialize();
    (DiscountServiceFactory.getInstance as jest.Mock).mockReturnValue({ getService: () => discountService });

    canApprove = jest.fn(async (userId: string) => userId === 'mgr-1');
    service = new BasketService(new BasketRepository(), logger, { canApprove });
    await service.initialize();
    jest.spyOn(auditLogService, 'log').mockResolvedValue(undefined as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const addTee = async () => {
    const basket = await service.addItem({ productId: 'tee', name: 'Linen tee', price: 25, quantity: 2 });
    return basket.items[0].id;
  };

  it('applies a line discount within the cashier limit without a manager', async () => {
    const lineId = await addTee();

    const basket = await service.applyLineDiscount(lineId, { kind: 'percent', value: 10, reason: 'Damaged packaging' });

    const line = basket.items.find(i => i.id === lineId)!;
    expect(line.pricing?.lineDiscountAmount).toBe(5);
    expect(line.pricing?.net).toBe(45);
    expect(line.lineDiscount).toMatchObject({ kind: 'percent', value: 10, reason: 'Damaged packaging' });
    expect(canApprove).not.toHaveBeenCalled();
    expect(auditLogService.log).not.toHaveBeenCalled();
  });

  it('refuses a line discount above the cashier limit when no manager is given, and changes nothing', async () => {
    const lineId = await addTee();

    await expect(service.applyLineDiscount(lineId, { kind: 'percent', value: 25, reason: 'Sale' })).rejects.toThrow(
      DiscountApprovalRequiredError
    );

    const basket = await service.getBasket();
    expect(basket.items.find(i => i.id === lineId)?.lineDiscount).toBeUndefined();
    expect(basket.total).toBe(50);
  });

  it('applies an above-limit discount approved by a manager, records who approved it, and audits it', async () => {
    const lineId = await addTee();

    const basket = await service.applyLineDiscount(lineId, { kind: 'percent', value: 25, reason: 'Loyal customer' }, 'mgr-1');

    expect(basket.items.find(i => i.id === lineId)?.lineDiscount?.approvedBy).toBe('mgr-1');
    expect(auditLogService.log).toHaveBeenCalledWith('discount:approved', expect.objectContaining({ userId: 'mgr-1' }));
  });

  it('refuses an approver who does not hold discount:manual', async () => {
    const lineId = await addTee();

    await expect(service.applyLineDiscount(lineId, { kind: 'percent', value: 25, reason: 'Sale' }, 'cashier-2')).rejects.toThrow(
      'That user cannot approve discounts'
    );
    expect(auditLogService.log).not.toHaveBeenCalled();
  });

  it('removes a line discount on clear', async () => {
    const lineId = await addTee();
    await service.applyLineDiscount(lineId, { kind: 'amount', value: 500, reason: 'Price match' });

    const basket = await service.clearLineDiscount(lineId);

    expect(basket.items.find(i => i.id === lineId)?.lineDiscount).toBeUndefined();
    expect(basket.total).toBe(50);
  });

  it('a sale discount replaces the coupon that was applied before it', async () => {
    await realDb.runAsync(
      `INSERT INTO discounts (code, type, value, description, minimum_purchase, maximum_discount,
         starts_at, expires_at, usage_limit, usage_count, active, created_at, updated_at)
       VALUES ('SAVE5', 'fixed', 500, NULL, NULL, NULL, NULL, NULL, NULL, 0, 1, 1, 1)`
    );
    await addTee();
    await service.applyDiscount('SAVE5');

    const basket = await service.applyCartDiscount({ kind: 'percent', value: 5, reason: 'Staff' });

    expect(basket.discountCode).toBeUndefined();
    expect(basket.cartDiscount).toMatchObject({ source: 'manual', kind: 'percent', value: 5 });
    expect(basket.discountAmount).toBe(2.5);
  });

  it('refuses a sale discount on an empty basket', async () => {
    await expect(service.applyCartDiscount({ kind: 'percent', value: 5, reason: 'Staff' })).rejects.toThrow('Nothing to discount');
  });
});
