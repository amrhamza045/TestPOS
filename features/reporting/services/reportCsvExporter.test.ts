import { Platform, Share } from 'react-native';
import type { OrderRow } from '../../orders-sync/repositories/OrderRepository';
import { buildOrdersCsv, deliverCsv } from './reportCsvExporter';

const sampleOrder: OrderRow = {
  id: 'ord-1',
  platform_order_id: null,
  platform: 'offline',
  subtotal: 10,
  tax: 2,
  total: 12,
  discount_amount: 0,
  discount_code: null,
  customer_email: null,
  customer_name: null,
  note: null,
  sale_mode: null,
  payment_method: 'cash',
  payment_transaction_id: null,
  cashier_id: 'u1',
  cashier_name: '=SUM(A1:A2)',
  status: 'paid',
  sync_status: 'synced',
  sync_error: null,
  register_id: 'pos-1',
  created_at: Date.UTC(2026, 11, 21, 10, 0, 0),
  updated_at: Date.UTC(2026, 11, 21, 10, 0, 0),
  paid_at: Date.UTC(2026, 11, 21, 10, 0, 0),
  synced_at: null,
  payments_json: null,
};

describe('reportCsvExporter', () => {
  const originalOs = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true });
    jest.clearAllMocks();
  });

  it('escapes formula injection and respects currency minor units', () => {
    const csv = buildOrdersCsv([sampleOrder], 'KWD');
    expect(csv).toContain("'=SUM(A1:A2)");
    expect(csv).toContain('12.000');
    expect(csv).toContain('KWD');
  });

  it('uses Share.share on native and reports user cancel honestly', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    (Share.share as jest.Mock).mockResolvedValueOnce({ action: Share.dismissedAction });

    const result = await deliverCsv('test.csv', 'a,b\n1,2', 'Test');
    expect(result).toEqual({ delivered: false, cancelled: true, method: 'share' });
  });

  it('triggers Blob download on web/Electron', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    const click = jest.fn();
    const appendChild = jest.fn();
    const removeChild = jest.fn();
    const createObjectURL = jest.fn(() => 'blob:mock');
    const revokeObjectURL = jest.fn();

    const g = globalThis as unknown as {
      document?: unknown;
      URL?: unknown;
    };
    const prevDoc = g.document;
    const prevUrl = g.URL;

    g.document = {
      createElement: () => ({ href: '', download: '', style: { display: '' }, click }),
      body: { appendChild, removeChild },
    };
    g.URL = { createObjectURL, revokeObjectURL };

    try {
      const result = await deliverCsv('sales.csv', 'a,b\n1,2');
      expect(result).toEqual({ delivered: true, method: 'download' });
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(appendChild).toHaveBeenCalledTimes(1);
      expect(click).toHaveBeenCalledTimes(1);
      expect(removeChild).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock');
      expect(Share.share).not.toHaveBeenCalled();
    } finally {
      g.document = prevDoc;
      g.URL = prevUrl;
    }
  });
});
