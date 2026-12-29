import { printLayawayDepositReceipt } from './layawayDepositPrint';

const mockGetObject = jest.fn();
jest.mock('../../../shared/repositories/KeyValueRepository', () => ({
  keyValueRepository: { getObject: (...args: unknown[]) => mockGetObject(...args) },
}));

const mockIsConnected = jest.fn();
const mockPrintReceipt = jest.fn();
jest.mock('../../hardware/services/printer/PrinterServiceFactory', () => ({
  PrinterServiceFactory: {
    getInstance: () => ({
      isConnectedToPrinter: () => mockIsConnected(),
      printReceipt: (...args: unknown[]) => mockPrintReceipt(...args),
    }),
  },
}));

jest.mock('../../hardware/services/printer/ReceiptConfigService', () => ({
  receiptConfigService: { getConfig: () => ({ language: 'en' }) },
}));

jest.mock('../../platform-clients/services/config/POSConfigService', () => ({
  posConfig: { values: { currencySymbol: '$', returnWindowDays: 30 } },
}));

jest.mock('../../../shared/services/logger/LoggerFactory', () => ({
  LoggerFactory: { getInstance: () => ({ createLogger: () => ({ error: jest.fn(), info: jest.fn(), warn: jest.fn() }) }) },
}));

const payment = { layawayId: 'lay-1', amount: 50, method: 'cash', total: 200, paid: 50, balance: 150 };

describe('printLayawayDepositReceipt', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetObject.mockResolvedValue({ printReceipts: true });
    mockIsConnected.mockReturnValue(true);
    mockPrintReceipt.mockResolvedValue(true);
  });

  it('prints the deposit receipt when a printer is connected', async () => {
    expect(await printLayawayDepositReceipt(payment, 'Sam')).toBe(true);
    const receipt = mockPrintReceipt.mock.calls[0][0];
    expect(receipt.layawayDeposit).toBe(true);
    expect(receipt.returnWindowDays).toBe(30);
  });

  it('prints nothing when no printer is connected', async () => {
    mockIsConnected.mockReturnValue(false);
    expect(await printLayawayDepositReceipt(payment, 'Sam')).toBe(false);
    expect(mockPrintReceipt).not.toHaveBeenCalled();
  });

  it('prints nothing when printing receipts is switched off', async () => {
    mockGetObject.mockResolvedValue({ printReceipts: false });
    expect(await printLayawayDepositReceipt(payment, 'Sam')).toBe(false);
    expect(mockPrintReceipt).not.toHaveBeenCalled();
  });

  it('reports failure instead of throwing when printing fails', async () => {
    mockPrintReceipt.mockRejectedValue(new Error('offline'));
    expect(await printLayawayDepositReceipt(payment, 'Sam')).toBe(false);
  });
});
