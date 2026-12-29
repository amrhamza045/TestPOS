import { migratePaymentMethodsConfig, PAYMENT_METHODS_SCHEMA_VERSION } from './paymentMethodsMigration';

const method = {
  id: 'pm_1',
  nameEn: 'Vodafone Cash',
  nameAr: 'فودافون كاش',
  requiresReference: true,
  requiresPhoto: false,
  enabled: true,
  showAtCheckout: true,
};

describe('migratePaymentMethodsConfig', () => {
  it('returns an empty v1 config when nothing is saved', () => {
    expect(migratePaymentMethodsConfig(null)).toEqual({ schemaVersion: PAYMENT_METHODS_SCHEMA_VERSION, methods: [] });
  });

  it('wraps a v0 bare array into the v1 shape', () => {
    const migrated = migratePaymentMethodsConfig([method]);
    expect(migrated.schemaVersion).toBe(1);
    expect(migrated.methods).toEqual([method]);
  });

  it('keeps a current v1 config unchanged', () => {
    expect(migratePaymentMethodsConfig({ schemaVersion: 1, methods: [method] }).methods).toEqual([method]);
  });

  it('drops entries that are missing required fields rather than guessing them', () => {
    const broken = { id: 'pm_2', nameEn: 'Broken' };
    expect(migratePaymentMethodsConfig({ schemaVersion: 1, methods: [method, broken] }).methods).toEqual([method]);
  });
});
