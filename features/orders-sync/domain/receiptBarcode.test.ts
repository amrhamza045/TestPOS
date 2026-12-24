import { isPrintableBarcodeText, receiptBarcodeCommand } from './receiptBarcode';

describe('receiptBarcodeCommand', () => {
  it('builds GS k Code 128 with the payload in code set B', () => {
    const bytes = receiptBarcodeCommand('AB12');
    // GS k 73 <len> '{' 'B' 'A' 'B' '1' '2'
    expect(Array.from(bytes)).toEqual([0x1d, 0x6b, 73, 6, 0x7b, 0x42, 0x41, 0x42, 0x31, 0x32]);
  });

  it('carries a full order id unchanged', () => {
    const id = '8f3a1c2e-9d4b-4e5f-a6b7-c8d9e0f1a2b3';
    const bytes = receiptBarcodeCommand(id);
    expect(bytes[3]).toBe(id.length + 2);
    expect(String.fromCharCode(...Array.from(bytes.slice(4)))).toBe('{B' + id);
  });

  it('refuses text that cannot be encoded in code set B', () => {
    expect(isPrintableBarcodeText('ok-123')).toBe(true);
    expect(isPrintableBarcodeText('bad\nline')).toBe(false);
    expect(isPrintableBarcodeText('é')).toBe(false);
    expect(() => receiptBarcodeCommand('bad\nline')).toThrow();
    expect(() => receiptBarcodeCommand('x'.repeat(254))).toThrow();
  });
});
