import { migrateReceiptConfig, RECEIPT_SCHEMA_VERSION_V2 } from './receiptConfigMigration';

describe('migrateReceiptConfig', () => {
  it('moves the v1 English footer into the v2 English text', () => {
    const migrated = migrateReceiptConfig({
      header: { businessName: 'Acme' },
      footer: { line1: 'Thanks!', line2: 'Come back', line3: 'Open 9-5' },
    } as never);
    expect(migrated.schemaVersion).toBe(RECEIPT_SCHEMA_VERSION_V2);
    expect(migrated.language).toBe('en');
    expect(migrated.text?.en).toMatchObject({ footerLine1: 'Thanks!', footerLine2: 'Come back', footerLine3: 'Open 9-5' });
  });

  it('keeps a v2 config untouched', () => {
    const v2 = { schemaVersion: 2, language: 'ar', text: { en: { footerLine1: 'x' } } } as never;
    expect(migrateReceiptConfig(v2)).toBe(v2);
  });

  it('a v1 config with no footer still gets a v2 shape', () => {
    const migrated = migrateReceiptConfig({} as never);
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.language).toBe('en');
  });
});
