import type { CustomerTranslateFn } from './segments';

/**
 * The local customer service throws stable English validation messages (its
 * contract is covered by service/SQLite tests and used outside these screens).
 * Map the known messages to translation keys at the UI boundary so the list
 * and profile can render them in the app language; anything else falls back
 * to the caller's localized generic message.
 */
const KEY_BY_SERVICE_MESSAGE: Record<string, string> = {
  'Enter the customer name': 'customers.validation.nameRequired',
  'Enter a valid email address': 'customers.validation.validEmail',
  'Enter a valid phone number': 'customers.validation.validPhone',
  'A customer with this phone number already exists': 'customers.validation.duplicatePhone',
  'Could not create customer': 'customers.create.failed',
};

/** Translation key for a known customer-service message (or the fallback key). */
export function customerErrorTranslationKey(err: unknown, fallbackKey: string): string {
  const message = err instanceof Error ? err.message : '';
  return KEY_BY_SERVICE_MESSAGE[message] ?? fallbackKey;
}

export function localizeCustomerError(t: CustomerTranslateFn, err: unknown, fallbackKey: string): string {
  return t(customerErrorTranslationKey(err, fallbackKey));
}
