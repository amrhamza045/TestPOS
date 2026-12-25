import { parseSaleQuery } from './saleQuery';

describe('parseSaleQuery', () => {
  it('reads a full receipt code as a receipt barcode', () => {
    expect(parseSaleQuery('  8f3a1c2e-9d4b-4e5f-a6b7-c8d9e0f1a2b3 ')).toEqual({
      kind: 'receipt',
      code: '8f3a1c2e-9d4b-4e5f-a6b7-c8d9e0f1a2b3',
    });
  });

  it('does not take a long run of digits (a phone number) for a receipt code', () => {
    expect(parseSaleQuery('01001234567')).toEqual({ kind: 'phone', digits: '01001234567' });
  });

  it('reads the eight-character number printed on a receipt as an order number, in upper case', () => {
    expect(parseSaleQuery('a1b2c3d4')).toEqual({ kind: 'order_number', number: 'A1B2C3D4' });
    expect(parseSaleQuery('A1B2')).toEqual({ kind: 'order_number', number: 'A1B2' });
  });

  it('reads a phone number with spaces and dashes by its digits', () => {
    expect(parseSaleQuery('+20 100-123 4567')).toEqual({ kind: 'phone', digits: '201001234567' });
  });

  it('reads a valid calendar date and rejects impossible ones', () => {
    expect(parseSaleQuery('2026-12-24')).toEqual({ kind: 'date', day: '2026-12-24' });
    expect(parseSaleQuery('25-12-2026')).toEqual({ kind: 'date', day: '2026-12-25' });
    expect(parseSaleQuery('25/12/2026')).toEqual({ kind: 'date', day: '2026-12-25' });
    expect(parseSaleQuery('2026/12/24')).toEqual({ kind: 'date', day: '2026-12-24' });
    expect(parseSaleQuery('2026-02-30')).toEqual({ kind: 'invalid' });
    expect(parseSaleQuery('31-02-2026')).toEqual({ kind: 'invalid' });
  });

  it('rejects empty input and text that is neither a code, number, phone nor date', () => {
    expect(parseSaleQuery('   ')).toEqual({ kind: 'invalid' });
    expect(parseSaleQuery('hello world!')).toEqual({ kind: 'invalid' });
  });

  it('does not mistake a short digit string for a phone number', () => {
    expect(parseSaleQuery('12345')).toEqual({ kind: 'order_number', number: '12345' });
  });
});
