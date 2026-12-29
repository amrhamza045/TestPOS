/**
 * Receipt modes on the shared ESC/POS buffer: a gift receipt shows no prices, an exchange receipt
 * is titled, and every receipt carries a Code 128 barcode (fiscal receipts encode the fiscal number).
 */
jest.mock('./ReceiptConfigService', () => ({
  receiptConfigService: {
    getConfig: jest.fn(() => ({
      header: { businessName: 'Test Store', addressLine1: '', addressLine2: '', phone: '', taxId: '' },
      footer: { line1: 'Thank you!', line2: '', line3: '' },
      options: { cutPaper: false },
      printerModel: { type: 'epson', characterWidth: 48, supportsCut: true },
    })),
    getDividerLine: jest.fn(() => '--------------------------------'),
    getDoubleDividerLine: jest.fn(() => '================================'),
    formatLine: jest.fn((label: string, value: string) => `${label} ${value}`),
  },
}));

import { AbstractPrinterService } from './BasePrinterService';
import { ReceiptData, PrinterStatus } from './PrinterTypes';

class TestPrinter extends AbstractPrinterService {
  async connect(): Promise<boolean> {
    return true;
  }
  async printReceipt(): Promise<boolean> {
    return true;
  }
  async getStatus(): Promise<PrinterStatus> {
    return { isOnline: true, hasPaper: true };
  }
}

const text = (buf: Uint8Array): string => new TextDecoder().decode(buf);
const GS_K_CODE128 = [0x1d, 0x6b, 73];

const receipt = (overrides: Partial<ReceiptData> = {}): ReceiptData => ({
  orderId: '3f9c2a7e-0000-4000-8000-0123456789ab',
  date: new Date('2026-01-15T12:00:00Z'),
  cashierName: 'Alice',
  items: [{ name: 'Linen shirt', quantity: 2, price: 20 }],
  subtotal: 40,
  tax: 4,
  total: 44,
  paymentMethod: 'card',
  currencySymbol: '€',
  ...overrides,
});

const hasSequence = (buf: Uint8Array, seq: number[]): boolean => buf.some((_, i) => seq.every((b, j) => buf[i + j] === b));

describe('receipt modes', () => {
  const printer = new TestPrinter();

  it('a gift receipt shows the item but no prices, totals or payment', () => {
    const out = text(printer.formatReceiptBuffer(receipt({ gift: true })));
    expect(out).toContain('GIFT RECEIPT');
    expect(out).toContain('2 x Linen shirt');
    expect(out).not.toContain('€');
    expect(out).not.toContain('Total:');
    expect(out).not.toContain('Payment Method');
  });

  it('an exchange receipt is titled and keeps its prices and totals', () => {
    const out = text(printer.formatReceiptBuffer(receipt({ exchange: true })));
    expect(out).toContain('EXCHANGE RECEIPT');
    expect(out).toContain('Total: €44.00');
  });

  it('a normal receipt has no title and keeps its prices', () => {
    const out = text(printer.formatReceiptBuffer(receipt()));
    expect(out).not.toContain('RECEIPT');
    expect(out).toContain('Total: €44.00');
  });

  it('every receipt carries a Code 128 barcode of the order id', () => {
    const buf = printer.formatReceiptBuffer(receipt());
    expect(hasSequence(buf, GS_K_CODE128)).toBe(true);
    expect(text(buf)).toContain('3f9c2a7e-0000-4000-8000-0123456789ab');
  });

  it('a fiscal receipt barcode carries the fiscal number and never the internal order id', () => {
    const buf = printer.formatReceiptBuffer(receipt({ fiscalNumber: 'A-2026-000042' }));
    expect(hasSequence(buf, GS_K_CODE128)).toBe(true);
    expect(text(buf)).toContain('A-2026-000042');
    expect(text(buf)).not.toContain('3f9c2a7e-0000-4000-8000-0123456789ab');
  });
});

describe('layaway deposit receipts', () => {
  it('prints a layaway title and a layaway number, and never a sale barcode', () => {
    const printer = new TestPrinter();
    const buf = printer.formatReceiptBuffer(receipt({ layawayDeposit: true, orderId: 'lay-deposit-1' }));
    expect(text(buf)).toContain('LAYAWAY RECEIPT');
    expect(text(buf)).toContain('Layaway #');
    expect(hasSequence(buf, GS_K_CODE128)).toBe(false);
  });
});
