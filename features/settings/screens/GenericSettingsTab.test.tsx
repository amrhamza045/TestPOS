import React from 'react';
import { lightColors } from '../../../shared/utils/theme';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import GenericSettingsTab, { DATE_FORMAT_STORAGE_KEY, TIME_FORMAT_STORAGE_KEY } from './GenericSettingsTab';

const mockChangeLanguage = jest.fn().mockResolvedValue({ needsRestart: false });
jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({
    t: (k: string) => k,
    getCurrentLanguage: () => 'en',
    changeLanguage: mockChangeLanguage,
  }),
}));

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({ colors: lightColors }),
}));

jest.mock('../../../shared/locales/i18n', () => ({
  availableLanguages: [
    { code: 'en', name: 'English' },
    { code: 'fr', name: 'Français' },
    { code: 'ar', name: 'العربية' },
  ],
}));

const mockGetItem = jest.fn().mockResolvedValue(null);
const mockSetItem = jest.fn().mockResolvedValue(undefined);
jest.mock('../../../shared/repositories/KeyValueRepository', () => ({
  keyValueRepository: {
    getItem: (...args: unknown[]) => mockGetItem(...args),
    setItem: (...args: unknown[]) => mockSetItem(...args),
  },
}));

describe('GenericSettingsTab', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders language options and calls changeLanguage on tap', async () => {
    const tree = await renderUi(<GenericSettingsTab />);
    expect(hasText(tree, 'English')).toBe(true);
    expect(hasText(tree, 'Français')).toBe(true);
    expect(hasText(tree, 'العربية')).toBe(true);

    await pressByText(tree, 'Français');
    expect(mockChangeLanguage).toHaveBeenCalledWith('fr');
  });

  it('persists selected date and time formats', async () => {
    const tree = await renderUi(<GenericSettingsTab />);
    await pressByText(tree, 'YYYY-MM-DD');
    expect(mockSetItem).toHaveBeenCalledWith(DATE_FORMAT_STORAGE_KEY, 'YYYY-MM-DD');

    await pressByText(tree, 'settings.general.timeFormat_24h');
    expect(mockSetItem).toHaveBeenCalledWith(TIME_FORMAT_STORAGE_KEY, '24h');
  });
});
