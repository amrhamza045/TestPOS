import React from 'react';
import { renderUi, getAllText } from '../../../tests/testUtils';
import ReceiptTemplate from './ReceiptTemplate';
import { DEFAULT_RECEIPT_SECTIONS, DEFAULT_RECEIPT_TEXT, type ReceiptConfig } from '../../hardware/services/printer/ReceiptConfigService';
import type { LocalOrder } from '../../basket/services/BasketServiceInterface';

jest.mock('../../../shared/hooks/useTranslate', () => ({ useTranslate: () => ({ t: (key: string) => key }) }));
jest.mock('../../../shared/locales/i18n', () => ({
  __esModule: true,
  default: { getFixedT: () => (key: string) => key },
}));

const config = (overrides: Partial<ReceiptConfig> = {}): ReceiptConfig =>
  ({
    schemaVersion: 2,
    language: 'en',
    sections: { ...DEFAULT_RECEIPT_SECTIONS },
    text: { en: { ...DEFAULT_RECEIPT_TEXT.en }, ar: { ...DEFAULT_RECEIPT_TEXT.ar } },
    header: {
      businessName: 'Acme Apparel',
      addressLine1: '',
      addressLine2: '',
      phone: '',
      email: '',
      website: '',
      taxId: '',
      logoEnabled: false,
    },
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

const order = {
  id: 'order-abcdef12',
  createdAt: new Date(2026, 11, 24),
  subtotal: 45,
  tax: 0,
  total: 45,
  paymentMethod: 'card',
  customerName: 'Dana Customer',
  salespersonName: 'Sara',
  items: [{ name: 'Linen Shirt', quantity: 1, price: 45, sku: 'LS-M-BLU', properties: { size: 'M', color: 'Blue' } }],
} as unknown as LocalOrder;

describe('ReceiptTemplate on-screen receipt', () => {
  it('shows the customer, salesperson, SKU and the configured footer by default', async () => {
    const tree = await renderUi(<ReceiptTemplate order={order} config={config()} />);
    const text = getAllText(tree);
    expect(text).toContain('Dana Customer');
    expect(text).toContain('Sara');
    expect(text).toContain('SKU: LS-M-BLU');
    expect(text).toContain(DEFAULT_RECEIPT_TEXT.en.footerLine1);
    expect(text).toContain('Acme Apparel');
  });

  it('hides the customer and salesperson when those sections are off', async () => {
    const tree = await renderUi(
      <ReceiptTemplate order={order} config={config({ sections: { ...DEFAULT_RECEIPT_SECTIONS, customer: false, salesperson: false } })} />
    );
    const text = getAllText(tree);
    expect(text).not.toContain('Dana Customer');
    expect(text).not.toContain('Sara');
  });

  it('hides the SKU line when the SKU section is off but keeps size and colour', async () => {
    const tree = await renderUi(
      <ReceiptTemplate order={order} config={config({ sections: { ...DEFAULT_RECEIPT_SECTIONS, sku: false } })} />
    );
    const text = getAllText(tree);
    expect(text).not.toContain('SKU: LS-M-BLU');
    expect(text).toContain('Size: M / Color: Blue');
  });

  it('shows the return policy with the return window filled in', async () => {
    const tree = await renderUi(<ReceiptTemplate order={order} config={config()} returnWindowDays={21} />);
    expect(getAllText(tree)).toContain('Returns within 21 days with this receipt. Final sale items cannot be returned.');
  });

  it('gift receipts show the gift note and no prices', async () => {
    const tree = await renderUi(<ReceiptTemplate order={order} config={config()} hidePrices />);
    const text = getAllText(tree);
    expect(text).toContain(DEFAULT_RECEIPT_TEXT.en.giftNote);
    expect(text).not.toContain('TOTAL');
  });
});
