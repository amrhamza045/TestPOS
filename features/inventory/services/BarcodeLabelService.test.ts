const mockPrintRaw = jest.fn().mockResolvedValue(true);
const mockIsConnected = jest.fn().mockReturnValue(true);

jest.mock('../../hardware/services/printer/PrinterServiceFactory', () => ({
  PrinterServiceFactory: {
    getInstance: () => ({
      isConnectedToPrinter: mockIsConnected,
      printRaw: mockPrintRaw,
    }),
  },
}));

jest.mock('../../../shared/services/audit/AuditLogService', () => ({
  auditLogService: {
    log: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../../shared/services/logger/LoggerFactory', () => ({
  LoggerFactory: {
    getInstance: () => ({
      createLogger: () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() }),
    }),
  },
}));

import { BarcodeLabelService } from './BarcodeLabelService';

describe('BarcodeLabelService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('encodes Code 128B with {B subset prefix and formats price with currency', async () => {
    const service = BarcodeLabelService.getInstance();
    const res = await service.printLabels(
      [{ productId: 'p1', name: 'Denim Jacket', sku: 'DJ-M', barcode: '123456789012', price: 49.5, quantity: 1 }],
      service.getDefaultFormat(),
      'u1',
      'GBP'
    );

    expect(res).toEqual({ success: true, printed: 1, failed: 0 });
    const raw = mockPrintRaw.mock.calls[0][0] as string;
    expect(raw).toContain('\x1Dk\x49' + String.fromCharCode(14) + '{B123456789012');
    expect(raw).toContain('£49.50');
  });

  it('exports CSV with currency formatting including zero prices', async () => {
    const service = BarcodeLabelService.getInstance();
    const csv = await service.exportToCsv([{ productId: 'p1', name: 'Sample', sku: 'S-1', barcode: '999', price: 0, quantity: 2 }], 'GBP');
    expect(csv).toContain('£0.00');
    expect(csv).toContain('999');
  });
});
