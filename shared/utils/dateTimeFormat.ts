import { keyValueRepository } from '../repositories/KeyValueRepository';

export const DATE_FORMAT_STORAGE_KEY = 'app.dateFormat';
export const TIME_FORMAT_STORAGE_KEY = 'app.timeFormat';

export type DateFormatOption = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
export type TimeFormatOption = '12h' | '24h';

export const DATE_FORMAT_OPTIONS: DateFormatOption[] = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'];
export const TIME_FORMAT_OPTIONS: TimeFormatOption[] = ['12h', '24h'];

export interface DateTimePreferences {
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
}

const DEFAULT_PREFERENCES: DateTimePreferences = {
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '12h',
};

let currentPreferences: DateTimePreferences = { ...DEFAULT_PREFERENCES };
const listeners = new Set<(prefs: DateTimePreferences) => void>();

function notifyListeners(): void {
  const snapshot = getDateTimePreferences();
  for (const listener of listeners) {
    listener(snapshot);
  }
}

function toValidDate(value: Date | number | string | null | undefined): Date | null {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isDateFormatOption(value: string | null | undefined): value is DateFormatOption {
  return typeof value === 'string' && DATE_FORMAT_OPTIONS.includes(value as DateFormatOption);
}

export function isTimeFormatOption(value: string | null | undefined): value is TimeFormatOption {
  return typeof value === 'string' && TIME_FORMAT_OPTIONS.includes(value as TimeFormatOption);
}

export function getDateTimePreferences(): DateTimePreferences {
  return { ...currentPreferences };
}

export function subscribeDateTimePreferences(listener: (prefs: DateTimePreferences) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function loadDateTimePreferences(): Promise<DateTimePreferences> {
  const [storedDate, storedTime] = await Promise.all([
    keyValueRepository.getItem(DATE_FORMAT_STORAGE_KEY).catch(() => null),
    keyValueRepository.getItem(TIME_FORMAT_STORAGE_KEY).catch(() => null),
  ]);

  currentPreferences = {
    dateFormat: isDateFormatOption(storedDate) ? storedDate : DEFAULT_PREFERENCES.dateFormat,
    timeFormat: isTimeFormatOption(storedTime) ? storedTime : DEFAULT_PREFERENCES.timeFormat,
  };
  notifyListeners();
  return getDateTimePreferences();
}

export async function setDateFormatPreference(dateFormat: DateFormatOption): Promise<void> {
  currentPreferences = { ...currentPreferences, dateFormat };
  notifyListeners();
  await keyValueRepository.setItem(DATE_FORMAT_STORAGE_KEY, dateFormat).catch(() => undefined);
}

export async function setTimeFormatPreference(timeFormat: TimeFormatOption): Promise<void> {
  currentPreferences = { ...currentPreferences, timeFormat };
  notifyListeners();
  await keyValueRepository.setItem(TIME_FORMAT_STORAGE_KEY, timeFormat).catch(() => undefined);
}

/** Reset in-memory preferences and listeners (used by tests). */
export function resetDateTimePreferencesForTests(): void {
  currentPreferences = { ...DEFAULT_PREFERENCES };
  listeners.clear();
}

export function formatDate(value: Date | number | string | null | undefined, dateFormat?: DateFormatOption): string {
  const date = toValidDate(value);
  if (!date) return '';
  const fmt = dateFormat ?? currentPreferences.dateFormat;
  const day = pad2(date.getDate());
  const month = pad2(date.getMonth() + 1);
  const year = String(date.getFullYear());

  switch (fmt) {
    case 'MM/DD/YYYY':
      return `${month}/${day}/${year}`;
    case 'YYYY-MM-DD':
      return `${year}-${month}-${day}`;
    case 'DD/MM/YYYY':
    default:
      return `${day}/${month}/${year}`;
  }
}

export function formatTime(value: Date | number | string | null | undefined, timeFormat?: TimeFormatOption): string {
  const date = toValidDate(value);
  if (!date) return '';
  const fmt = timeFormat ?? currentPreferences.timeFormat;
  const hours = date.getHours();
  const minutes = pad2(date.getMinutes());

  if (fmt === '24h') {
    return `${pad2(hours)}:${minutes}`;
  }

  const period = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${pad2(hour12)}:${minutes} ${period}`;
}

export function formatDateTime(value: Date | number | string | null | undefined, prefs?: Partial<DateTimePreferences>): string {
  const date = toValidDate(value);
  if (!date) return '';
  return `${formatDate(date, prefs?.dateFormat)} ${formatTime(date, prefs?.timeFormat)}`;
}
