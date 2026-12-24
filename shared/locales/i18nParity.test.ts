import enCommon from './en/common.json';
import arCommon from './ar/common.json';

type JsonRecord = Record<string, unknown>;

function flattenKeys(obj: JsonRecord, prefix = ''): Map<string, string> {
  const result = new Map<string, string>();
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [nestedKey, nestedVal] of flattenKeys(value as JsonRecord, fullKey)) {
        result.set(nestedKey, nestedVal);
      }
    } else {
      result.set(fullKey, typeof value === 'string' ? value : String(value ?? ''));
    }
  }
  return result;
}

describe('i18n EN <-> AR parity', () => {
  const enMap = flattenKeys(enCommon as JsonRecord);
  const arMap = flattenKeys(arCommon as JsonRecord);

  it('has every English key translated and non-empty in Arabic', () => {
    const missingOrEmpty: string[] = [];
    for (const [key] of enMap) {
      const arValue = arMap.get(key);
      if (arValue === undefined || arValue.trim().length === 0) {
        missingOrEmpty.push(key);
      }
    }
    expect(missingOrEmpty).toEqual([]);
  });

  it('has no orphaned Arabic keys missing from English', () => {
    const extraInAr: string[] = [];
    for (const [key] of arMap) {
      if (!enMap.has(key)) {
        extraInAr.push(key);
      }
    }
    expect(extraInAr).toEqual([]);
  });
});
