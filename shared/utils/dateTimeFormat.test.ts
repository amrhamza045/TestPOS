import {
  DATE_FORMAT_STORAGE_KEY,
  TIME_FORMAT_STORAGE_KEY,
  formatDate,
  formatDateTime,
  formatTime,
  getDateTimePreferences,
  loadDateTimePreferences,
  resetDateTimePreferencesForTests,
  setDateFormatPreference,
  setTimeFormatPreference,
  subscribeDateTimePreferences,
} from './dateTimeFormat';

const mockGetItem = jest.fn();
const mockSetItem = jest.fn().mockResolvedValue(undefined);

jest.mock('../repositories/KeyValueRepository', () => ({
  keyValueRepository: {
    getItem: (...args: unknown[]) => mockGetItem(...args),
    setItem: (...args: unknown[]) => mockSetItem(...args),
  },
}));

describe('dateTimeFormat', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetDateTimePreferencesForTests();
  });

  it('formats dates according to DD/MM/YYYY, MM/DD/YYYY, and YYYY-MM-DD', () => {
    const sample = new Date(2026, 11, 5, 14, 7, 0);
    expect(formatDate(sample, 'DD/MM/YYYY')).toBe('05/12/2026');
    expect(formatDate(sample, 'MM/DD/YYYY')).toBe('12/05/2026');
    expect(formatDate(sample, 'YYYY-MM-DD')).toBe('2026-12-05');
  });

  it('formats times in 12h and 24h including midnight and noon', () => {
    expect(formatTime(new Date(2026, 0, 1, 0, 5), '12h')).toBe('12:05 AM');
    expect(formatTime(new Date(2026, 0, 1, 12, 0), '12h')).toBe('12:00 PM');
    expect(formatTime(new Date(2026, 0, 1, 14, 7), '12h')).toBe('02:07 PM');
    expect(formatTime(new Date(2026, 0, 1, 0, 5), '24h')).toBe('00:05');
    expect(formatTime(new Date(2026, 0, 1, 14, 7), '24h')).toBe('14:07');
  });

  it('formats combined date and time and returns empty string for invalid inputs', () => {
    const sample = new Date(2026, 2, 9, 18, 30);
    expect(formatDateTime(sample, { dateFormat: 'YYYY-MM-DD', timeFormat: '24h' })).toBe('2026-03-09 18:30');
    expect(formatDate(null)).toBe('');
    expect(formatTime(undefined)).toBe('');
    expect(formatDateTime('not-a-date')).toBe('');
  });

  it('loads persisted preferences and falls back on invalid values', async () => {
    mockGetItem.mockImplementation((key: string) => {
      if (key === DATE_FORMAT_STORAGE_KEY) return Promise.resolve('MM/DD/YYYY');
      if (key === TIME_FORMAT_STORAGE_KEY) return Promise.resolve('24h');
      return Promise.resolve(null);
    });

    const prefs = await loadDateTimePreferences();
    expect(prefs).toEqual({ dateFormat: 'MM/DD/YYYY', timeFormat: '24h' });
    expect(getDateTimePreferences()).toEqual({ dateFormat: 'MM/DD/YYYY', timeFormat: '24h' });

    mockGetItem.mockResolvedValue('INVALID');
    const fallback = await loadDateTimePreferences();
    expect(fallback).toEqual({ dateFormat: 'DD/MM/YYYY', timeFormat: '12h' });
  });

  it('persists changes and notifies subscribers immediately', async () => {
    const listener = jest.fn();
    const unsubscribe = subscribeDateTimePreferences(listener);

    await setDateFormatPreference('YYYY-MM-DD');
    await setTimeFormatPreference('24h');

    expect(mockSetItem).toHaveBeenCalledWith(DATE_FORMAT_STORAGE_KEY, 'YYYY-MM-DD');
    expect(mockSetItem).toHaveBeenCalledWith(TIME_FORMAT_STORAGE_KEY, '24h');
    expect(listener).toHaveBeenNthCalledWith(1, { dateFormat: 'YYYY-MM-DD', timeFormat: '12h' });
    expect(listener).toHaveBeenNthCalledWith(2, { dateFormat: 'YYYY-MM-DD', timeFormat: '24h' });

    unsubscribe();
    await setDateFormatPreference('DD/MM/YYYY');
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
