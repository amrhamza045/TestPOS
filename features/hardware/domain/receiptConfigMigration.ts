/**
 * Versioned migration of the stored receipt settings.
 *   v1 (no schemaVersion): header/footer/options only; footer text was English-only.
 *   v2: adds language, section toggles and per-language text. The v1 footer becomes the English text.
 */
import type { ReceiptConfig } from '../services/printer/ReceiptConfigService';

export const RECEIPT_SCHEMA_VERSION_V2 = 2;

export function migrateReceiptConfig(saved: Partial<ReceiptConfig>): Partial<ReceiptConfig> {
  const version = saved.schemaVersion ?? 1;
  if (version >= RECEIPT_SCHEMA_VERSION_V2) return saved;

  const footer = saved.footer;
  return {
    ...saved,
    schemaVersion: RECEIPT_SCHEMA_VERSION_V2,
    language: saved.language ?? 'en',
    text: {
      en: {
        ...(footer ? { footerLine1: footer.line1 ?? '', footerLine2: footer.line2 ?? '', footerLine3: footer.line3 ?? '' } : {}),
        ...saved.text?.en,
      } as ReceiptConfig['text']['en'],
      ar: { ...saved.text?.ar } as ReceiptConfig['text']['ar'],
    },
  };
}
