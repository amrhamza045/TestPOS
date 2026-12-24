import React from 'react';
import { renderUi, hasText, pressByText } from '../../../tests/testUtils';
import ThemeSettingsTab from './ThemeSettingsTab';

const mockSetTheme = jest.fn();
const mockUpdateCustomizations = jest.fn();
const mockResetCustomizations = jest.fn();

jest.mock('../../../shared/contexts/ThemeProvider', () => ({
  useTheme: () => ({
    colors: {
      background: '#fff',
      surface: '#fff',
      textPrimary: '#000',
      textSecondary: '#666',
      textOnPrimary: '#fff',
      border: '#ccc',
      primary: '#2196F3',
    },
    themeId: 'default',
    customizations: {
      accentColor: null,
      fontScale: 'medium',
      density: 'comfortable',
      cornerStyle: 'rounded',
    },
    metrics: {
      fontScale: 1,
      densityScale: 1,
      cardRadius: 10,
    },
    setTheme: mockSetTheme,
    updateCustomizations: mockUpdateCustomizations,
    resetCustomizations: mockResetCustomizations,
  }),
}));

jest.mock('../../../shared/hooks/useTranslate', () => ({
  useTranslate: () => ({
    t: (key: string) => key,
  }),
}));

describe('ThemeSettingsTab', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders all theme presets and calls setTheme when a preset is tapped', async () => {
    const tree = await renderUi(<ThemeSettingsTab />);
    expect(hasText(tree, 'settings.theme.title')).toBe(true);
    expect(hasText(tree, 'Ocean')).toBe(true);

    await pressByText(tree, 'Ocean');
    expect(mockSetTheme).toHaveBeenCalledWith('ocean');
  });

  it('updates customizations and resets to defaults', async () => {
    const tree = await renderUi(<ThemeSettingsTab />);
    await pressByText(tree, 'settings.theme.fontScale.large');
    expect(mockUpdateCustomizations).toHaveBeenCalledWith({ fontScale: 'large' });

    await pressByText(tree, 'settings.theme.density.compact');
    expect(mockUpdateCustomizations).toHaveBeenCalledWith({ density: 'compact' });

    await pressByText(tree, 'settings.theme.cornerStyle.pill');
    expect(mockUpdateCustomizations).toHaveBeenCalledWith({ cornerStyle: 'pill' });

    await pressByText(tree, 'settings.theme.resetDefaults');
    expect(mockResetCustomizations).toHaveBeenCalled();
  });
});
