import React from 'react';
import { ReceiptDesignerSection } from './ReceiptDesignerSection';
import { renderUi, fireEvent, waitFor, cleanup, act, type UiTree } from '../../../tests/testUtils';
import { DEFAULT_RECEIPT_SECTIONS, DEFAULT_RECEIPT_TEXT, type ReceiptConfig } from '../../hardware/services/printer/ReceiptConfigService';

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({ t: (key: string) => key }),
}));

jest.mock('../../../shared/locales/i18n', () => ({
  __esModule: true,
  default: { getFixedT: () => (key: string) => key },
}));

jest.mock('../../platform-clients/services/config/POSConfigService', () => ({
  posConfig: { values: { returnWindowDays: 14, currencySymbol: '$' } },
}));

const config = (overrides: Partial<ReceiptConfig> = {}): ReceiptConfig =>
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

const byId = (tree: UiTree, id: string) => {
  const match = tree.root.findAll(node => node.props.testID === id)[0];
  if (!match) throw new Error(`No node with testID ${id}`);
  return match;
};

const handlers = () => ({
  onSectionChange: jest.fn().mockResolvedValue(undefined),
  onLanguageChange: jest.fn().mockResolvedValue(undefined),
  onSaveText: jest.fn().mockResolvedValue(undefined),
});

describe('ReceiptDesignerSection', () => {
  afterEach(() => {
    cleanup();
  });

  it('turns a section off when its toggle is pressed while on', async () => {
    const h = handlers();
    const tree = await renderUi(<ReceiptDesignerSection config={config()} {...h} />);
    await act(async () => {
      fireEvent.press(byId(tree, 'section-sku'));
    });
    await waitFor(() => expect(h.onSectionChange).toHaveBeenCalledWith({ sku: false }));
  });

  it('turns a section on when its toggle is pressed while off', async () => {
    const h = handlers();
    const tree = await renderUi(
      <ReceiptDesignerSection config={config({ sections: { ...DEFAULT_RECEIPT_SECTIONS, loyalty: false } })} {...h} />
    );
    await act(async () => {
      fireEvent.press(byId(tree, 'section-loyalty'));
    });
    await waitFor(() => expect(h.onSectionChange).toHaveBeenCalledWith({ loyalty: true }));
  });

  it('switches the print language', async () => {
    const h = handlers();
    const tree = await renderUi(<ReceiptDesignerSection config={config()} {...h} />);
    await act(async () => {
      fireEvent.press(byId(tree, 'print-language-ar'));
    });
    await waitFor(() => expect(h.onLanguageChange).toHaveBeenCalledWith('ar'));
  });

  it('saves edited footer text for the language being edited', async () => {
    const h = handlers();
    const tree = await renderUi(<ReceiptDesignerSection config={config()} {...h} />);
    await act(async () => {
      fireEvent.changeText(byId(tree, 'text-footerLine2'), 'See you soon');
    });
    await act(async () => {
      fireEvent.press(byId(tree, 'save-receipt-text'));
    });
    await waitFor(() => expect(h.onSaveText).toHaveBeenCalledWith('en', expect.objectContaining({ footerLine2: 'See you soon' })));
  });

  it('keeps typed text when a section toggle changes the config', async () => {
    const h = handlers();
    const base = config();
    const tree = await renderUi(<ReceiptDesignerSection config={base} {...h} />);
    await act(async () => {
      fireEvent.changeText(byId(tree, 'text-giftNote'), 'Typed note');
    });
    await act(async () => {
      tree.rerender(<ReceiptDesignerSection config={{ ...base, sections: { ...base.sections, sku: false } }} {...h} />);
    });
    expect(byId(tree, 'text-giftNote').props.value).toBe('Typed note');
  });

  it('renders the live preview with the sample receipt', async () => {
    const h = handlers();
    const tree = await renderUi(<ReceiptDesignerSection config={config()} {...h} />);
    expect(byId(tree, 'receipt-preview')).toBeTruthy();
    expect(byId(tree, 'receipt-preview-barcode')).toBeTruthy();
  });

  it('hides the preview barcode when the printer barcode option is off', async () => {
    const h = handlers();
    const tree = await renderUi(
      <ReceiptDesignerSection config={config({ options: { ...config().options, printBarcode: false } })} {...h} />
    );
    expect(tree.root.findAll(node => node.props.testID === 'receipt-preview-barcode')).toHaveLength(0);
  });
});
