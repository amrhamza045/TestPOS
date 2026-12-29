/**
 * Owner-defined payment methods (for example InstaPay or Vodafone Cash).
 * Pure: no storage, no UI.
 */

export type CustomMethodLanguage = 'en' | 'ar';

export interface CustomPaymentMethod {
  id: string;
  nameEn: string;
  nameAr: string;
  /** Cashier must type a transfer / transaction reference before the line is added. */
  requiresReference: boolean;
  /** Cashier must attach a photo of the transfer confirmation before the line is added. */
  requiresPhoto: boolean;
  /** Off methods are hidden everywhere. */
  enabled: boolean;
  /** Shown in the checkout split-payment step. */
  showAtCheckout: boolean;
}

export type CustomMethodInput = Omit<CustomPaymentMethod, 'id'>;

export const CUSTOM_METHOD_NAME_MAX = 40;
export const CUSTOM_METHOD_REFERENCE_MAX = 64;

export type CustomMethodError = 'nameEnRequired' | 'nameArRequired' | 'nameTooLong' | 'duplicateName';

/** Returns the first validation problem, or null when the method can be saved. */
export function validateCustomMethod(
  input: CustomMethodInput,
  existing: CustomPaymentMethod[] = [],
  ownId?: string
): CustomMethodError | null {
  const en = input.nameEn.trim();
  const ar = input.nameAr.trim();
  if (!en) return 'nameEnRequired';
  if (!ar) return 'nameArRequired';
  if (en.length > CUSTOM_METHOD_NAME_MAX || ar.length > CUSTOM_METHOD_NAME_MAX) return 'nameTooLong';
  const clash = existing.some(m => m.id !== ownId && (m.nameEn.trim().toLowerCase() === en.toLowerCase() || m.nameAr.trim() === ar));
  return clash ? 'duplicateName' : null;
}

/** Name in the language the receipt or checkout is using. */
export function customMethodName(method: Pick<CustomPaymentMethod, 'nameEn' | 'nameAr'>, language: CustomMethodLanguage): string {
  return language === 'ar' ? method.nameAr : method.nameEn;
}

/** Methods the checkout should offer, in the order the owner saved them. */
export function methodsForCheckout(methods: CustomPaymentMethod[]): CustomPaymentMethod[] {
  return methods.filter(m => m.enabled && m.showAtCheckout);
}

/** Null when the reference is acceptable for this method. */
export function referenceError(method: Pick<CustomPaymentMethod, 'requiresReference'>, reference: string): 'required' | 'tooLong' | null {
  const trimmed = reference.trim();
  if (method.requiresReference && !trimmed) return 'required';
  if (trimmed.length > CUSTOM_METHOD_REFERENCE_MAX) return 'tooLong';
  return null;
}

/** Null when the photo requirement is met. */
export function photoError(method: Pick<CustomPaymentMethod, 'requiresPhoto'>, photoUri: string | null): 'required' | null {
  return method.requiresPhoto && !photoUri ? 'required' : null;
}

/** Stable id for a new method. Uses the caller's random source so tests can control it. */
export function newCustomMethodId(randomHex: string): string {
  return `pm_${randomHex.slice(0, 12)}`;
}
