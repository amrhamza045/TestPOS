const mockRunAsync = jest.fn().mockResolvedValue(undefined);
jest.mock('../../../shared/utils/db', () => ({
  db: {
    runAsync: (...args: unknown[]) => mockRunAsync(...args),
  },
}));

jest.mock('../../../shared/utils/uuid', () => ({
  generateUUID: () => 'ret-test-1',
}));

import { OfflineReturnRepository } from './OfflineReturnRepository';

describe('OfflineReturnRepository.create', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('stores restock = 0 when restock is omitted (never defaults to restocking)', async () => {
    const repo = new OfflineReturnRepository();
    await repo.create({
      orderId: 'ord-1',
      orderItemId: 'oi-1',
      productId: 'p-1',
      variantId: 'v-1',
      productName: 'Shirt',
      quantity: 1,
      refundAmount: 100,
      reason: 'Unspecified',
    });

    const params = mockRunAsync.mock.calls[0][1] as unknown[];
    // param index 9 is restock
    expect(params[9]).toBe(0);
  });

  it('stores restock = 1 only when restock is explicitly true, and 0 when false', async () => {
    const repo = new OfflineReturnRepository();
    await repo.create({
      orderId: 'ord-1',
      productId: 'p-1',
      productName: 'Shirt',
      quantity: 1,
      refundAmount: 100,
      restock: true,
    });
    expect((mockRunAsync.mock.calls[0][1] as unknown[])[9]).toBe(1);

    await repo.create({
      orderId: 'ord-1',
      productId: 'p-1',
      productName: 'Shirt',
      quantity: 1,
      refundAmount: 100,
      restock: false,
    });
    expect((mockRunAsync.mock.calls[1][1] as unknown[])[9]).toBe(0);
  });
});
