/**
 * Receipt content rules shared by every printer, the on-screen receipt and the receipt designer preview.
 * Pure functions: they read a ReceiptConfig and receipt data and return what to show or print.
 * Printers keep their own ESC/POS or driver output; they call these helpers for content.
 */
import type { ReceiptConfig, ReceiptLanguage } from '../services/printer/ReceiptConfigService';
import type { ReceiptData, ReceiptItem } from '../services/printer/PrinterTypes';
import { receiptLayout } from './receiptLayout';
import { DEFAULT_RECEIPT_SECTIONS, DEFAULT_RECEIPT_TEXT } from './receiptDefaults';
import { receiptDiscountDetails, receiptDiscountLines, type ReceiptPricingItem } from '../../pricing/domain/receiptPricing';
import { receiptOptionSummary, type ReceiptDetailSource } from '../../apparel/domain/receiptLines';
import i18n from '../../../shared/locales/i18n';
import enCommon from '../../../shared/locales/en/common.json';
import arCommon from '../../../shared/locales/ar/common.json';

export type ReceiptPrintLabels = Record<string, string>;

/** Apparel and loyalty blocks that come from the database, not from the sale itself. */
export type ReceiptExtras = Pick<ReceiptData, 'salesperson' | 'layaway' | 'alterations' | 'loyalty'>;

/**
 * Fills in any missing section or text fields, so older or partial configs still render.
 * Every function below reads the config through this.
 */
export function withReceiptDefaults(config: ReceiptConfig): ReceiptConfig {
  return {
    ...config,
    language: config.language ?? 'en',
    sections: { ...DEFAULT_RECEIPT_SECTIONS, ...config.sections },
    text: {
      en: { ...DEFAULT_RECEIPT_TEXT.en, ...config.text?.en },
      ar: { ...DEFAULT_RECEIPT_TEXT.ar, ...config.text?.ar },
    },
  };
}

/** Template labels for the receipt, in the language the owner selected. */
export function receiptLabels(language: ReceiptLanguage): ReceiptPrintLabels {
  const source = language === 'ar' ? arCommon : enCommon;
  return source.receiptPrint as ReceiptPrintLabels;
}

/**
 * Whether the barcode prints. Both the printer option and the barcode section must allow it.
 * Only an explicit OFF turns the printer option off; a missing option keeps the previous default (on).
 */
export function receiptBarcodeEnabled(config: ReceiptConfig): boolean {
  const full = withReceiptDefaults(config);
  return full.options.printBarcode !== false && full.sections.barcode;
}

/** Footer lines in the selected language, empty lines removed. */
export function receiptFooterLines(config: ReceiptConfig): string[] {
  const full = withReceiptDefaults(config);
  const text = full.text[full.language];
  return [text.footerLine1, text.footerLine2, text.footerLine3].map(line => line.trim()).filter(line => line.length > 0);
}

/** Return policy sentence with the store's return window filled in. Null when the section is off. */
export function receiptPolicyLine(config: ReceiptConfig, returnDays: number): string | null {
  const full = withReceiptDefaults(config);
  if (!full.sections.returnPolicy) return null;
  const template = full.text[full.language].returnPolicy.trim();
  if (!template) return null;
  return template.split('{{days}}').join(String(returnDays));
}

/**
 * Was-price and discount lines for one item, worded in the receipt language
 * (not the app's current UI language).
 */
export function receiptItemExtras(
  item: ReceiptPricingItem,
  currencySymbol: string,
  language: ReceiptLanguage
): Pick<ReceiptItem, 'wasLine' | 'discountLines'> {
  const translate = i18n.getFixedT(language);
  const translateLoose = translate as unknown as (key: string, options?: Record<string, string>) => string;
  const t = (key: string, options?: Record<string, string>) => String(translateLoose(key, options));
  const details = receiptDiscountDetails(item);
  const lines = receiptDiscountLines(item, currencySymbol, t);
  const wasIndex = details.findIndex(detail => detail.kind === 'was');
  return {
    wasLine: wasIndex >= 0 ? lines[wasIndex] : undefined,
    discountLines: lines.filter((_, index) => index !== wasIndex),
  };
}

/** Every per-item field a receipt needs for one order line (size/colour, SKU, was-price, discounts). */
export function receiptPrintItemFields(
  item: ReceiptPricingItem & ReceiptDetailSource,
  currencySymbol: string,
  language: ReceiptLanguage
): Pick<ReceiptItem, 'optionSummary' | 'sku' | 'wasLine' | 'discountLines'> {
  return {
    optionSummary: receiptOptionSummary(item) ?? undefined,
    sku: item.sku ?? undefined,
    ...receiptItemExtras(item, currencySymbol, language),
  };
}

/**
 * The detail lines printed under one item, after the section toggles.
 * Price-based lines (was-price, discounts) are dropped when prices are hidden (gift receipts).
 */
export function receiptItemDetailLines(item: ReceiptItem, rawConfig: ReceiptConfig, showPrices: boolean): string[] {
  const config = withReceiptDefaults(rawConfig);
  const sections = config.sections;
  const labels = receiptLabels(config.language);
  return [
    ...(item.details ?? []),
    ...(sections.sizeColour && item.optionSummary ? [item.optionSummary] : []),
    ...(sections.sku && item.sku ? [`${labels.sku}: ${item.sku}`] : []),
    ...(showPrices && sections.originalPrice && item.wasLine ? [item.wasLine] : []),
    ...(showPrices && sections.discounts ? (item.discountLines ?? []) : []),
  ];
}

/** Drops the apparel and loyalty blocks whose section is off. */
export function filterReceiptExtras(extras: ReceiptExtras, rawConfig: ReceiptConfig): ReceiptExtras {
  const sections = withReceiptDefaults(rawConfig).sections;
  return {
    salesperson: sections.salesperson ? extras.salesperson : undefined,
    layaway: sections.layaway ? extras.layaway : undefined,
    alterations: sections.alterations ? extras.alterations : undefined,
    loyalty: sections.loyalty ? extras.loyalty : undefined,
  };
}

/**
 * Applies the section toggles to the receipt data. Gift receipts never carry prices,
 * so price-based detail lines are dropped for them too.
 */
export function applyReceiptSections(input: ReceiptData, rawConfig: ReceiptConfig): ReceiptData {
  const config = withReceiptDefaults(rawConfig);
  const showPrices = receiptLayout(input).showItemPrices;
  const items: ReceiptItem[] = input.items.map(item => ({
    ...item,
    details: receiptItemDetailLines(item, config, showPrices),
  }));
  const extras = filterReceiptExtras(input, config);
  return {
    ...input,
    items,
    customerName: config.sections.customer ? input.customerName : undefined,
    ...extras,
  };
}

/** Money formatting used by the extra lines. */
function money(amount: number, symbol: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toFixed(2)}`;
}

/** Salesperson, layaway, alteration and loyalty lines printed after the customer line. */
export function receiptExtraLines(extras: ReceiptExtras, language: ReceiptLanguage, currencySymbol: string): string[] {
  const labels = receiptLabels(language);
  const lines: string[] = [];

  if (extras.salesperson) {
    lines.push(`${labels.salesperson}: ${extras.salesperson}`);
  }

  if (extras.layaway) {
    const { total, paid, balance, dueDate } = extras.layaway;
    lines.push(`${labels.layaway}`);
    lines.push(`  ${labels.layawayTotal}: ${money(total, currencySymbol)}`);
    lines.push(`  ${labels.layawayPaid}: ${money(paid, currencySymbol)}`);
    lines.push(`  ${labels.layawayBalance}: ${money(balance, currencySymbol)}`);
    if (dueDate) lines.push(`  ${labels.layawayDue}: ${dueDate}`);
  }

  for (const alteration of extras.alterations ?? []) {
    lines.push(`${labels.alterations}: ${alteration.itemName}${alteration.note ? ` - ${alteration.note}` : ''}`);
    if (alteration.fee !== undefined) lines.push(`  ${labels.alterationFee}: ${money(alteration.fee, currencySymbol)}`);
    if (alteration.dueDate) lines.push(`  ${labels.alterationDue}: ${alteration.dueDate}`);
  }

  if (extras.loyalty) {
    if (extras.loyalty.earned !== undefined) lines.push(`${labels.loyaltyEarned}: ${extras.loyalty.earned}`);
    if (extras.loyalty.balance !== undefined) lines.push(`${labels.loyaltyBalance}: ${extras.loyalty.balance}`);
  }

  return lines;
}

/** Return policy and gift note lines, for a gift receipt or a normal one. */
export function receiptClosingLinesFor(gift: boolean, rawConfig: ReceiptConfig, returnDays: number): string[] {
  const config = withReceiptDefaults(rawConfig);
  const lines: string[] = [];
  const policy = receiptPolicyLine(config, returnDays);
  if (policy) lines.push(policy);
  if (gift && config.sections.returnPolicy) {
    const note = config.text[config.language].giftNote.trim();
    if (note) lines.push(note);
  }
  return lines;
}

/** Return policy and gift note, printed before the footer. */
export function receiptClosingLines(data: ReceiptData, config: ReceiptConfig, returnDays: number): string[] {
  return receiptClosingLinesFor(receiptLayout(data).title === 'gift', config, returnDays);
}
