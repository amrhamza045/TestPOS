import {
  customMethodName,
  methodsForCheckout,
  newCustomMethodId,
  photoError,
  referenceError,
  validateCustomMethod,
  type CustomMethodInput,
  type CustomPaymentMethod,
} from './customPaymentMethods';

const base: CustomMethodInput = {
  nameEn: 'InstaPay',
  nameAr: 'انستاباي',
  requiresReference: true,
  requiresPhoto: true,
  enabled: true,
  showAtCheckout: true,
};

const saved = (overrides: Partial<CustomPaymentMethod> = {}): CustomPaymentMethod => ({ ...base, id: 'pm_1', ...overrides });

describe('validateCustomMethod', () => {
  it('accepts a method with both names', () => {
    expect(validateCustomMethod(base)).toBeNull();
  });

  it('requires the English name', () => {
    expect(validateCustomMethod({ ...base, nameEn: '   ' })).toBe('nameEnRequired');
  });

  it('requires the Arabic name', () => {
    expect(validateCustomMethod({ ...base, nameAr: '' })).toBe('nameArRequired');
  });

  it('rejects names longer than 40 characters', () => {
    expect(validateCustomMethod({ ...base, nameEn: 'x'.repeat(41) })).toBe('nameTooLong');
  });

  it('rejects a name that already exists, ignoring case in English', () => {
    expect(validateCustomMethod({ ...base, nameEn: 'instapay' }, [saved()])).toBe('duplicateName');
  });

  it('allows saving the same method again when editing it', () => {
    expect(validateCustomMethod(base, [saved()], 'pm_1')).toBeNull();
  });
});

describe('customMethodName', () => {
  it('returns the name for the active language', () => {
    expect(customMethodName(saved(), 'en')).toBe('InstaPay');
    expect(customMethodName(saved(), 'ar')).toBe('انستاباي');
  });
});

describe('methodsForCheckout', () => {
  it('keeps only enabled methods that are set to show at checkout, in saved order', () => {
    const list = [saved({ id: 'a' }), saved({ id: 'b', enabled: false }), saved({ id: 'c', showAtCheckout: false }), saved({ id: 'd' })];
    expect(methodsForCheckout(list).map(m => m.id)).toEqual(['a', 'd']);
  });
});

describe('referenceError and photoError', () => {
  it('requires a reference only when the method says so', () => {
    expect(referenceError({ requiresReference: true }, '  ')).toBe('required');
    expect(referenceError({ requiresReference: false }, '')).toBeNull();
  });

  it('caps the reference length', () => {
    expect(referenceError({ requiresReference: false }, 'x'.repeat(65))).toBe('tooLong');
  });

  it('requires a photo only when the method says so', () => {
    expect(photoError({ requiresPhoto: true }, null)).toBe('required');
    expect(photoError({ requiresPhoto: true }, 'file:///p.jpg')).toBeNull();
    expect(photoError({ requiresPhoto: false }, null)).toBeNull();
  });
});

describe('newCustomMethodId', () => {
  it('builds an id from the random hex it is given', () => {
    expect(newCustomMethodId('abcdef123456')).toBe('pm_abcdef123456');
  });
});
