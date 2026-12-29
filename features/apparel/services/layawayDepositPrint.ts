/**
 * Prints the receipt for a layaway deposit, honouring the same printer rules as a sale receipt:
 * nothing prints when the printer is off or disconnected, or when printing receipts is switched off.
 */
import { keyValueRepository } from '../../../shared/repositories/KeyValueRepository';
import { LoggerFactory } from '../../../shared/services/logger/LoggerFactory';
import { PrinterServiceFactory } from '../../hardware/services/printer/PrinterServiceFactory';
import { receiptConfigService } from '../../hardware/services/printer/ReceiptConfigService';
import { posConfig } from '../../platform-clients/services/config/POSConfigService';
import { resolveReturnWindowDays } from '../../returns/domain/returnPolicy';
import { buildLayawayDepositReceipt, type LayawayDepositPayment } from '../domain/layawayReceipt';

const logger = LoggerFactory.getInstance().createLogger('layawayDepositPrint');

export async function printLayawayDepositReceipt(payment: LayawayDepositPayment, cashierName: string): Promise<boolean> {
  try {
    const printerSettings = await keyValueRepository.getObject<{ printReceipts?: boolean }>('printerSettings');
    const printerFactory = PrinterServiceFactory.getInstance();
    if (printerSettings?.printReceipts === false || !printerFactory.isConnectedToPrinter()) return false;

    const receipt = buildLayawayDepositReceipt(payment, {
      cashierName,
      currencySymbol: posConfig.values.currencySymbol,
      language: receiptConfigService.getConfig().language,
      date: new Date(),
      returnWindowDays: resolveReturnWindowDays(posConfig.values.returnWindowDays),
    });
    return await printerFactory.printReceipt(receipt);
  } catch (err) {
    logger.error({ message: 'Failed to print layaway deposit receipt' }, err instanceof Error ? err : new Error(String(err)));
    return false;
  }
}
