import { buildExchangeReceipt } from './exchangeReceipt';

const date = new Date('2026-12-24T10:00:00Z');

describe('buildExchangeReceipt', () => {
  it('shows returned units as negative credits and new items at gross', () => {
    const receipt = buildExchangeReceipt(
      {
        originalOrderId: 'order-1',
        returnItems: [{ orderItemId: 'l1', productId: 'p1', productName: 'Tee', quantity: 1, price: 20, refundAmount: 20 }],
        newItems: [{ id: 'n1', productId: 'p2', name: 'Tee M', sku: 'TEE-M', price: 25, quantity: 1, taxable: true, taxRate: 0.1 }],
        netDue: 7.5,
        payments: [{ method: 'card', amount: 7.5 }],
      },
      { cashierName: 'Sam', date }
    );

    expect(receipt.exchange).toBe(true);
    expect(receipt.orderId).toBe('order-1');
    expect(receipt.items[0]).toEqual({ name: 'Returned: Tee', quantity: 1, price: -20 });
    expect(receipt.items[1]).toMatchObject({ name: 'Tee M', price: 27.5, details: ['SKU: TEE-M'] });
    expect(receipt.total).toBe(7.5);
    expect(receipt.paymentMethod).toBe('card');
  });

  it('a negative net due is printed as a store credit owed', () => {
    const receipt = buildExchangeReceipt(
      { originalOrderId: 'o', returnItems: [], newItems: [], netDue: -12, payments: [] },
      { cashierName: 'Sam', date }
    );
    expect(receipt.total).toBe(-12);
    expect(receipt.paymentMethod).toBe('exchange');
  });
});
