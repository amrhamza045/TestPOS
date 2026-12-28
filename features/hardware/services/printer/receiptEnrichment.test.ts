import { enrichReceiptData } from './receiptEnrichment';
import type { ReceiptData } from './PrinterTypes';

const mockDbGet = jest.fn();
jest.mock('../../../../shared/utils/db', () => ({
  db: { getFirstAsync: (...args: unknown[]) => mockDbGet(...args) },
}));

const mockFindOrder = jest.fn();
jest.mock('../../../orders-sync/repositories/OrderRepository', () => ({
  getOrderRepository: () => ({ findById: (...args: unknown[]) => mockFindOrder(...args) }),
}));

const mockLayawayByOrder = jest.fn();
const mockLayawayPayments = jest.fn();
jest.mock('../../../apparel/repositories/LayawayRepository', () => ({
  layawayRepository: {
    findByCompletedOrderId: (...args: unknown[]) => mockLayawayByOrder(...args),
    findPayments: (...args: unknown[]) => mockLayawayPayments(...args),
  },
}));

const mockListForOrder = jest.fn();
jest.mock('../../../apparel/services/AlterationService', () => ({
  AlterationService: jest.fn().mockImplementation(() => ({ listForOrder: (...args: unknown[]) => mockListForOrder(...args) })),
}));

const base = (overrides: Partial<ReceiptData> = {}): ReceiptData => ({
  orderId: 'ord-1',
  items: [],
  subtotal: 0,
  tax: 0,
  total: 0,
  paymentMethod: 'cash',
  date: new Date(),
  cashierName: 'Sam',
  ...overrides,
});

describe('enrichReceiptData', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDbGet.mockResolvedValue({ points: 0 });
    mockFindOrder.mockResolvedValue(null);
    mockLayawayByOrder.mockResolvedValue(null);
    mockLayawayPayments.mockResolvedValue([]);
    mockListForOrder.mockResolvedValue([]);
  });

  it('returns the data unchanged when there is no order id', async () => {
    const data = base({ orderId: '' });
    expect(await enrichReceiptData(data)).toBe(data);
    expect(mockFindOrder).not.toHaveBeenCalled();
  });

  it('takes the salesperson from the order when the caller did not give one', async () => {
    mockFindOrder.mockResolvedValue({ salesperson_name: 'Sara', customer_email: null });
    const result = await enrichReceiptData(base());
    expect(result.salesperson).toBe('Sara');
  });

  it('keeps a salesperson the caller already provided', async () => {
    mockFindOrder.mockResolvedValue({ salesperson_name: 'Sara', customer_email: null });
    const result = await enrichReceiptData(base({ salesperson: 'Mona' }));
    expect(result.salesperson).toBe('Mona');
  });

  it('adds loyalty points earned on this sale and the current balance', async () => {
    mockFindOrder.mockResolvedValue({ salesperson_name: null, customer_email: 'Dana@Example.com' });
    mockDbGet.mockResolvedValueOnce({ points: 45 }).mockResolvedValueOnce({ points: 320 });
    const result = await enrichReceiptData(base());
    expect(result.loyalty).toEqual({ earned: 45, balance: 320 });
    expect(mockDbGet.mock.calls[0][1]).toEqual(['ord-1', 'dana@example.com']);
  });

  it('adds no loyalty block when the sale earned no points', async () => {
    mockFindOrder.mockResolvedValue({ salesperson_name: null, customer_email: 'dana@example.com' });
    mockDbGet.mockResolvedValue({ points: 0 });
    const result = await enrichReceiptData(base());
    expect(result.loyalty).toBeUndefined();
  });

  it('shows the layaway total, paid so far and balance when the sale completed a layaway', async () => {
    mockLayawayByOrder.mockResolvedValue({ id: 'lay-1', total: 300, due_date: null });
    mockLayawayPayments.mockResolvedValue([
      { amount: 100, method: 'cash' },
      { amount: 50, method: 'card' },
    ]);
    const result = await enrichReceiptData(base());
    expect(result.layaway).toEqual({ total: 300, paid: 150, balance: 150, dueDate: undefined });
  });

  it('maps open alterations for the order', async () => {
    mockListForOrder.mockResolvedValue([{ productName: 'Trousers', note: 'Hem', fee: 8, dueDate: new Date(2027, 0, 10) }]);
    const result = await enrichReceiptData(base());
    expect(result.alterations).toEqual([
      { itemName: 'Trousers', note: 'Hem', fee: 8, dueDate: new Date(2027, 0, 10).toLocaleDateString() },
    ]);
  });
});
