/**
 * Printer configuration interface
 */
export interface PrinterConfig {
  id?: string; // Unique identifier for the printer
  name?: string; // Display name for the printer
  printerName: string;
  connectionType: 'network' | 'usb' | 'bluetooth';
  type?: 'network' | 'usb' | 'bluetooth'; // Alias for connectionType
  model?: string; // Printer model (epson, star, citizen, generic)
  enabled?: boolean; // Whether the printer is enabled
  // Network specific properties
  host?: string; // Alias for ipAddress
  ipAddress?: string;
  port?: number;
  // USB specific properties
  usbId?: string;
  vendorId?: number;
  productId?: number;
  // Bluetooth specific properties
  macAddress?: string;
  deviceName?: string;
  // Common properties
  paperWidth?: number; // mm
}

/**
 * Receipt item interface
 */
export interface ReceiptItem {
  name: string;
  quantity: number;
  price: number;
  /** Detail lines under the name, e.g. "Size: M / Color: Red", "SKU: …". */
  details?: string[];
  /** Raw option summary (e.g. "M / Red"); printed when the size/colour section is on */
  optionSummary?: string;
  /** Raw SKU; printed when the SKU section is on */
  sku?: string;
  /** Pre-formatted "Was: $X" line; printed when the original price section is on */
  wasLine?: string;
  /** Pre-formatted discount and promotion lines; printed when the discounts section is on */
  discountLines?: string[];
}

/**
 * Payment line for split tender receipts
 */
export interface ReceiptPaymentLine {
  method: string;
  amount: number;
  cardBrand?: string;
  last4?: string;
}

/**
 * Receipt data interface
 */
export interface ReceiptData {
  orderId: string;
  items: ReceiptItem[];
  subtotal: number;
  tax: number;
  total: number;
  paymentMethod: string;
  /** Payment lines for split tender (optional) */
  paymentLines?: ReceiptPaymentLine[];
  date: Date;
  cashierName: string;
  customerName?: string;
  notes?: string;
  /** Fulfilment mode (pickup / delivery / …) — printed when set (spec 6.36) */
  saleMode?: string;
  currencySymbol?: string;
  /** Fiscal invoice number (e.g. N17-A-000123) — printed in place of the raw order id when set. */
  fiscalNumber?: string;
  /** Fiscal QR payload (e.g. ES record-mode ValidarQR URL) — printed as a QR image when set. */
  fiscalQr?: string;
  /** Gift receipt: items without prices, totals or payment. */
  gift?: boolean;
  /** Exchange receipt: titled, with returned units shown as credits. */
  exchange?: boolean;
  /** Salesperson who made the sale */
  salesperson?: string;
  /** Store return window in days, filled by the caller for the policy line. Defaults when absent. */
  returnWindowDays?: number;
  /** Layaway deposit receipt: no sale behind it, so no sale barcode; titled and totalled like a sale */
  layawayDeposit?: boolean;
  /** Layaway position when the sale is part of a layaway */
  layaway?: { total: number; paid: number; balance: number; dueDate?: string };
  /** Open alteration requests for this order */
  alterations?: { itemName: string; note: string; fee?: number; dueDate?: string }[];
  /** Loyalty activity on this sale */
  loyalty?: { earned?: number; balance?: number };
}

/**
 * Printer status interface
 */
export interface PrinterStatus {
  isOnline: boolean;
  hasPaper: boolean;
  paperLow?: boolean;
  paperOut?: boolean;
  offline?: boolean;
  error?: boolean;
  drawerOpen?: boolean;
  errorCode?: number;
  errorMessage?: string;
}

/**
 * Printer error types
 */
export enum PrinterErrorType {
  CONNECTION_ERROR = 'connection_error',
  PRINTER_BUSY = 'printer_busy',
  OUT_OF_PAPER = 'out_of_paper',
  HARDWARE_ERROR = 'hardware_error',
  UNKNOWN_ERROR = 'unknown_error',
}
