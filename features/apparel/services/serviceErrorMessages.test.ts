import { translateServiceError, SERVICE_ERROR_KEYS } from './serviceErrorMessages';

describe('translateServiceError', () => {
  const t = (key: string) => `T(${key})`;

  it('maps a known service message to its i18n key', () => {
    expect(translateServiceError(new Error('Layaway not found'), t)).toBe('T(apparel.errors.layawayNotFound)');
  });

  it('passes an unknown message through unchanged', () => {
    expect(translateServiceError(new Error('Disk on fire'), t)).toBe('Disk on fire');
  });

  it('returns null for something that is not an Error', () => {
    expect(translateServiceError('oops', t)).toBeNull();
  });

  it('every mapped key is a real apparel.errors key (checked against the English locale)', () => {
    const en = require('../../../shared/locales/en/common.json');
    for (const key of Object.values(SERVICE_ERROR_KEYS)) {
      const leaf = key.replace(/^apparel\.errors\./, '');
      expect(en.apparel.errors[leaf]).toEqual(expect.any(String));
    }
  });
});
