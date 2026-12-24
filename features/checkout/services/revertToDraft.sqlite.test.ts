/**
 * A declined card on a till order must return the sale to a retryable state.
 * The till's orders table only allows pending/processing/paid/synced/failed/cancelled,
 * so the revert lands on 'pending'. It used to write 'draft', which the table rejects,
 * so the sale stayed stuck in 'processing'.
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
import { LoggerFactory } from '../../../shared/services/logger/LoggerFactory';
import { orderRepository, CreateOrderInput } from '../../orders-sync/repositories/OrderRepository';
import { orderItemRepository } from '../../orders-sync/repositories/OrderItemRepository';
import { CheckoutService } from './CheckoutService';
import type { BasketServiceInterface } from '../../basket/services/BasketServiceInterface';

function makeInput(id: string): CreateOrderInput {
  return {
    id,
    platform: null,
    subtotal: 10,
    tax: 0,
    total: 10,
    discountAmount: null,
    discountCode: null,
    customerEmail: null,
    customerName: null,
    note: null,
    cashierId: null,
    cashierName: null,
  };
}

const service = new CheckoutService(
  {} as unknown as BasketServiceInterface,
  orderRepository,
  orderItemRepository,
  LoggerFactory.getInstance().createLogger('test')
);

describe('revertToDraft on a till order', () => {
  beforeAll(async () => {
    await initializeSchema(db);
  });

  it('returns a processing (declined) sale to pending so it can be retried', async () => {
    await orderRepository.create(makeInput('decline-1'));
    await orderRepository.updateStatus('decline-1', 'processing');

    const order = await service.revertToDraft('decline-1');

    expect(order.status).toBe('pending');
    expect((await orderRepository.findById('decline-1'))?.status).toBe('pending');
  });

  it('never makes a paid sale retryable again', async () => {
    await orderRepository.create(makeInput('decline-paid'));
    await orderRepository.updatePayment('decline-paid', 'cash', null);

    const order = await service.revertToDraft('decline-paid');

    expect(order.status).toBe('paid');
  });

  it('a declined sale can be marked processing again after the revert', async () => {
    await orderRepository.create(makeInput('decline-retry'));
    await orderRepository.updateStatus('decline-retry', 'processing');
    await service.revertToDraft('decline-retry');

    const retried = await service.markPaymentProcessing('decline-retry');

    expect(retried.status).toBe('processing');
  });
});
