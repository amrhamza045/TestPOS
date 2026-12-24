import { phonesMatch } from './phoneMatch';

describe('phonesMatch', () => {
  it('matches the same number written with and without a country code', () => {
    expect(phonesMatch('+20 100 123 4567', '0100 123 4567')).toBe(true);
  });

  it('does not match different numbers', () => {
    expect(phonesMatch('0100 123 4567', '0100 123 4568')).toBe(false);
  });

  it('never matches a number too short to identify someone', () => {
    expect(phonesMatch('123', '123')).toBe(false);
  });
});
