import {
  applyReceiptSections,
  filterReceiptExtras,
  receiptBarcodeEnabled,
  receiptClosingLines,
  receiptClosingLinesFor,
  receiptExtraLines,
  receiptFooterLines,
  receiptItemDetailLines,
  receiptPolicyLine,
} from './receiptDocument';
import { receiptLayout } from './receiptLayout';
import { DEFAULT_RECEIPT_SECTIONS, DEFAULT_RECEIPT_TEXT, type ReceiptConfig } from '../services/printer/ReceiptConfigService';
import type { ReceiptData } from '../services/printer/PrinterTypes';

jest.mock('../../../shared/locales/i18n', () => ({
  __esModule: true,
  default: {
    getFixedT:
      (language: string) =>
      (key: string, options: Record<string, string> = {}) =>
        `${language}:${key}${options.amount ? ` ${options.amount}` : ''}${options.name ? ` ${options.name}` : ''}`,
  },
}));

const baseConfig = (overrides: Partial<ReceiptConfig> = {}): ReceiptConfig =>
  ({
    schemaVersion: 2,
    language: 'en',
    sections: { ...DEFAULT_RECEIPT_SECTIONS },
    text: { en: { ...DEFAULT_RECEIPT_TEXT.en }, ar: { ...DEFAULT_RECEIPT_TEXT.ar } },
    header: { businessName: 'Acme', addressLine1: '', addressLine2: '', phone: '', email: '', website: '', taxId: '', logoEnabled: false },
    footer: { line1: '', line2: '', line3: '', showSocialMedia: false, facebook: '', instagram: '', twitter: '' },
    options: {
      paperWidth: 80,
      fontSize: 'normal',
      printLogo: false,
      printBarcode: true,
      printQRCode: false,
      cutPaper: true,
      openCashDrawer: false,
      copies: 1,
    },
    printerModel: {
      type: 'generic',
      characterWidth: 48,
      supportsCut: true,
      supportsQR: false,
      supportsBarcode: true,
      supportsImage: false,
    },
    ...overrides,
  }) as unknown as ReceiptConfig;

const sale = (overrides: Partial<ReceiptData> = {}): ReceiptData => ({
  orderId: 'ORDER-ABCDEFGH',
  items: [
    {
      name: 'Linen Shirt',
      quantity: 1,
      price: 45,
      optionSummary: 'Size: M / Color: Blue',
      sku: 'LS-M-BLU',
      wasLine: 'was 60',
      discountLines: ['promo Summer'],
      details: [],
    },
  ],
  subtotal: 45,
  tax: 0,
  total: 45,
  paymentMethod: 'card',
  date: new Date(2026, 11, 24),
  cashierName: 'Sam',
  customerName: 'Dana',
  salesperson: 'Sara',
  layaway: { total: 300, paid: 100, balance: 200, dueDate: '01/31/2027' },
  alterations: [{ itemName: 'Trousers', note: 'Hem', fee: 8, dueDate: '01/10/2027' }],
  loyalty: { earned: 45, balance: 320 },
  ...overrides,
});

describe('receiptBarcodeEnabled', () => {
  it('is off when the printer barcode option is off, even if the section is on', () => {
    const config = baseConfig({ options: { ...baseConfig().options, printBarcode: false } });
    expect(receiptBarcodeEnabled(config)).toBe(false);
  });

  it('is off when the barcode section is off, even if the printer option is on', () => {
    const config = baseConfig({ sections: { ...DEFAULT_RECEIPT_SECTIONS, barcode: false } });
    expect(receiptBarcodeEnabled(config)).toBe(false);
  });

  it('is on only when both are on', () => {
    expect(receiptBarcodeEnabled(baseConfig())).toBe(true);
  });
});

describe('applyReceiptSections', () => {
  it('keeps everything when all sections are on', () => {
    const data = applyReceiptSections(sale(), baseConfig());
    expect(data.customerName).toBe('Dana');
    expect(data.salesperson).toBe('Sara');
    expect(data.layaway).toBeDefined();
    expect(data.alterations).toHaveLength(1);
    expect(data.loyalty).toBeDefined();
    expect(data.items[0].details).toEqual(['Size: M / Color: Blue', 'SKU: LS-M-BLU', 'was 60', 'promo Summer']);
  });

  it('drops the blocks whose sections are off', () => {
    const config = baseConfig({
      sections: {
        ...DEFAULT_RECEIPT_SECTIONS,
        customer: false,
        salesperson: false,
        layaway: false,
        alterations: false,
        loyalty: false,
        sizeColour: false,
        sku: false,
        discounts: false,
        originalPrice: false,
      },
    });
    const data = applyReceiptSections(sale(), config);
    expect(data.customerName).toBeUndefined();
    expect(data.salesperson).toBeUndefined();
    expect(data.layaway).toBeUndefined();
    expect(data.alterations).toBeUndefined();
    expect(data.loyalty).toBeUndefined();
    expect(data.items[0].details).toEqual([]);
  });

  it('keeps size/colour and SKU separate: turning off SKU keeps size/colour', () => {
    const config = baseConfig({ sections: { ...DEFAULT_RECEIPT_SECTIONS, sku: false } });
    expect(applyReceiptSections(sale(), config).items[0].details).toEqual(['Size: M / Color: Blue', 'was 60', 'promo Summer']);
  });

  it('hides price-based detail lines on gift receipts', () => {
    const data = applyReceiptSections(sale({ gift: true }), baseConfig());
    expect(data.items[0].details).toEqual(['Size: M / Color: Blue', 'SKU: LS-M-BLU']);
  });
});

describe('receiptFooterLines and policy text', () => {
  it('uses the footer text of the selected language', () => {
    expect(receiptFooterLines(baseConfig({ language: 'ar' }))[0]).toBe(DEFAULT_RECEIPT_TEXT.ar.footerLine1);
    expect(receiptFooterLines(baseConfig({ language: 'en' }))[0]).toBe(DEFAULT_RECEIPT_TEXT.en.footerLine1);
  });

  it('drops empty footer lines', () => {
    const config = baseConfig();
    config.text.en = { ...config.text.en, footerLine1: '  ', footerLine2: 'Come again', footerLine3: '' };
    expect(receiptFooterLines(config)).toEqual(['Come again']);
  });

  it('fills the return window into the policy sentence', () => {
    expect(receiptPolicyLine(baseConfig(), 30)).toBe('Returns within 30 days with this receipt. Final sale items cannot be returned.');
  });

  it('returns null when the return policy section is off', () => {
    const config = baseConfig({ sections: { ...DEFAULT_RECEIPT_SECTIONS, returnPolicy: false } });
    expect(receiptPolicyLine(config, 30)).toBeNull();
  });

  it('adds the gift note for gift receipts, in the selected language', () => {
    const lines = receiptClosingLines(sale({ gift: true }), baseConfig({ language: 'ar' }), 14);
    expect(lines).toContain(DEFAULT_RECEIPT_TEXT.ar.giftNote);
    expect(lines[0]).toContain('14');
  });
});

describe('receiptExtraLines', () => {
  it('prints apparel and loyalty lines with English labels', () => {
    const lines = receiptExtraLines(sale(), 'en', '$');
    expect(lines).toContain('Salesperson: Sara');
    expect(lines).toContain('Layaway');
    expect(lines).toContain('  Balance due: $200.00');
    expect(lines).toContain('Points earned: 45');
    expect(lines).toContain('Points balance: 320');
  });

  it('prints the same content with Arabic labels when the receipt language is Arabic', () => {
    const lines = receiptExtraLines(sale(), 'ar', '$');
    expect(lines[0]).toBe('البائع: Sara');
    expect(lines.join('\n')).toContain('المتبقي: $200.00');
  });
});

describe('receipt layout and section helpers', () => {
  it('a layaway deposit receipt is titled and keeps its prices and totals', () => {
    const layout = receiptLayout({ layawayDeposit: true });
    expect(layout).toEqual({ title: 'layaway', showItemPrices: true, showTotals: true, showPayment: true });
  });

  it('gift wins over layaway deposit, so a gift never shows prices', () => {
    expect(receiptLayout({ gift: true, layawayDeposit: true }).showItemPrices).toBe(false);
  });

  it('filterReceiptExtras keeps only the blocks whose section is on', () => {
    const config = baseConfig({ sections: { ...DEFAULT_RECEIPT_SECTIONS, layaway: false } });
    const filtered = filterReceiptExtras(sale(), config);
    expect(filtered.layaway).toBeUndefined();
    expect(filtered.salesperson).toBe('Sara');
  });

  it('receiptItemDetailLines honours SKU and size/colour toggles separately', () => {
    const item = sale().items[0];
    const config = baseConfig({ sections: { ...DEFAULT_RECEIPT_SECTIONS, sizeColour: false, sku: true } });
    expect(receiptItemDetailLines(item, config, true)).toEqual(['SKU: LS-M-BLU', 'was 60', 'promo Summer']);
  });

  it('receiptItemDetailLines drops price lines when prices are hidden', () => {
    const item = sale().items[0];
    expect(receiptItemDetailLines(item, baseConfig(), false)).toEqual(['Size: M / Color: Blue', 'SKU: LS-M-BLU']);
  });

  it('receiptClosingLinesFor adds the gift note only for gift receipts', () => {
    const config = baseConfig();
    expect(receiptClosingLinesFor(false, config, 30)).toHaveLength(1);
    expect(receiptClosingLinesFor(true, config, 30)).toHaveLength(2);
  });
});
