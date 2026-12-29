import type { CustomPaymentMethod } from './customPaymentMethods';

/** Current stored version of the payment methods config. */
export const PAYMENT_METHODS_SCHEMA_VERSION = 1;

export interface PaymentMethodsConfig {
  schemaVersion: number;
  methods: CustomPaymentMethod[];
}

/**
 * Upgrades a saved payment methods config to the current version.
 * - Missing or unreadable data becomes an empty v1 config.
 * - v0 (no version field, bare array) is wrapped into v1.
 * Entries missing required fields are dropped rather than guessed.
 */
export function migratePaymentMethodsConfig(raw: unknown): PaymentMethodsConfig {
  const list = Array.isArray(raw) ? raw : (raw as Partial<PaymentMethodsConfig> | null)?.methods;
  const methods = Array.isArray(list) ? list.filter(isValidStoredMethod) : [];
  return { schemaVersion: PAYMENT_METHODS_SCHEMA_VERSION, methods };
}

function isValidStoredMethod(m: unknown): m is CustomPaymentMethod {
  if (!m || typeof m !== 'object') return false;
  const x = m as Record<string, unknown>;
  return (
    typeof x.id === 'string' &&
    typeof x.nameEn === 'string' &&
    typeof x.nameAr === 'string' &&
    typeof x.requiresReference === 'boolean' &&
    typeof x.requiresPhoto === 'boolean' &&
    typeof x.enabled === 'boolean' &&
    typeof x.showAtCheckout === 'boolean'
  );
}
