import { customerErrorTranslationKey, localizeCustomerError } from './customerErrors';
import { customerSegmentLabel } from './segments';

describe('customer localization helpers', () => {
  const t = (key: string) => `<${key}>`;

  it('localizes agreed segment labels but preserves custom Other text', () => {
    expect(customerSegmentLabel(t, 'VIP')).toBe('<customers.segments.vip>');
    expect(customerSegmentLabel(t, 'Regular')).toBe('<customers.segments.regular>');
    expect(customerSegmentLabel(t, 'Staff')).toBe('Staff');
  });

  it('maps known service validation messages to translation keys', () => {
    expect(customerErrorTranslationKey(new Error('Enter a valid phone number'), 'fallback')).toBe('customers.validation.validPhone');
    expect(customerErrorTranslationKey(new Error('A customer with this phone number already exists'), 'fallback')).toBe(
      'customers.validation.duplicatePhone'
    );
    expect(localizeCustomerError(t, new Error('Something else broke'), 'customers.profile.saveFailed')).toBe(
      '<customers.profile.saveFailed>'
    );
  });
});
