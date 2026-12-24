/**
 * ThemeProvider
 *
 * Provides the active theme colors and customization metrics to the entire
 * component tree. Components call `useTheme().colors` instead of importing
 * `lightColors` directly so the whole UI re-renders when the user switches
 * themes or tweaks customizations.
 *
 * The selected theme id is persisted under `'app.theme'` and optional
 * customization overrides under `'app.theme.custom'`.
 */

import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, ReactNode } from 'react';
import { keyValueRepository } from '../repositories/KeyValueRepository';
import { LoggerFactory } from '../services/logger/LoggerFactory';
import {
  ThemeId,
  ThemeColors,
  ThemePreset,
  ThemeCustomizations,
  ThemeMetrics,
  DEFAULT_THEME_ID,
  DEFAULT_THEME_CUSTOMIZATIONS,
  getThemePreset,
  resolveThemeColors,
  resolveThemeMetrics,
  THEME_PRESETS,
} from '../utils/themes';

const THEME_STORAGE_KEY = 'app.theme';
export const THEME_CUSTOM_STORAGE_KEY = 'app.theme.custom';
const logger = LoggerFactory.getInstance().createLogger('ThemeProvider');

export interface ThemeContextValue {
  /** Active color palette — use this everywhere instead of `lightColors` */
  colors: ThemeColors;
  /** Full preset including name, description, swatch */
  preset: ThemePreset;
  /** Active theme id */
  themeId: ThemeId;
  /** Active customization overrides (accent color, font scale, density, corners) */
  customizations: ThemeCustomizations;
  /** Resolved numeric multipliers for font size, spacing density, and card radius */
  metrics: ThemeMetrics;
  /** Switch to a different theme and persist the choice */
  setTheme: (id: ThemeId) => Promise<void>;
  /** Update one or more customization overrides and persist them */
  updateCustomizations: (patch: Partial<ThemeCustomizations>) => Promise<void>;
  /** Reset all customization overrides back to the active preset defaults */
  resetCustomizations: () => Promise<void>;
  /** True while the persisted theme is being loaded on first mount */
  isLoading: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const parseStoredCustomizations = (raw: string | null): ThemeCustomizations => {
  if (!raw) return DEFAULT_THEME_CUSTOMIZATIONS;
  try {
    const parsed = JSON.parse(raw) as Partial<ThemeCustomizations>;
    return {
      accentColor: typeof parsed.accentColor === 'string' || parsed.accentColor === null ? parsed.accentColor : null,
      fontScale:
        parsed.fontScale === 'small' || parsed.fontScale === 'medium' || parsed.fontScale === 'large' ? parsed.fontScale : 'medium',
      density:
        parsed.density === 'compact' || parsed.density === 'comfortable' || parsed.density === 'spacious' ? parsed.density : 'comfortable',
      cornerStyle:
        parsed.cornerStyle === 'sharp' || parsed.cornerStyle === 'rounded' || parsed.cornerStyle === 'pill'
          ? parsed.cornerStyle
          : 'rounded',
    };
  } catch {
    return DEFAULT_THEME_CUSTOMIZATIONS;
  }
};

export const ThemeProvider = ({ children }: Readonly<{ children: ReactNode }>) => {
  const [themeId, setThemeId] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [customizations, setCustomizations] = useState<ThemeCustomizations>(DEFAULT_THEME_CUSTOMIZATIONS);
  const [isLoading, setIsLoading] = useState(true);

  // Load persisted theme + customizations on mount
  useEffect(() => {
    Promise.all([keyValueRepository.getItem(THEME_STORAGE_KEY), keyValueRepository.getItem(THEME_CUSTOM_STORAGE_KEY).catch(() => null)])
      .then(([storedTheme, storedCustom]) => {
        if (storedTheme && storedTheme in THEME_PRESETS) {
          setThemeId(storedTheme as ThemeId);
        }
        if (storedCustom) {
          setCustomizations(parseStoredCustomizations(storedCustom));
        }
      })
      .catch(err => {
        logger.warn({ message: 'Failed to load persisted theme, using default', ...err });
      })
      .finally(() => setIsLoading(false));
  }, []);

  const setTheme = useCallback(async (id: ThemeId) => {
    try {
      setThemeId(id);
      await keyValueRepository.setItem(THEME_STORAGE_KEY, id);
      logger.info({ message: `Theme changed to: ${id}` });
    } catch (err) {
      logger.error({ message: 'Failed to persist theme selection' }, err instanceof Error ? err : new Error(String(err)));
    }
  }, []);

  const updateCustomizations = useCallback(async (patch: Partial<ThemeCustomizations>) => {
    setCustomizations(prev => {
      const next: ThemeCustomizations = { ...prev, ...patch };
      keyValueRepository.setItem(THEME_CUSTOM_STORAGE_KEY, JSON.stringify(next)).catch(err => {
        logger.error({ message: 'Failed to persist theme customizations' }, err instanceof Error ? err : new Error(String(err)));
      });
      return next;
    });
  }, []);

  const resetCustomizations = useCallback(async () => {
    setCustomizations(DEFAULT_THEME_CUSTOMIZATIONS);
    try {
      await keyValueRepository.setItem(THEME_CUSTOM_STORAGE_KEY, JSON.stringify(DEFAULT_THEME_CUSTOMIZATIONS));
    } catch (err) {
      logger.error({ message: 'Failed to reset theme customizations' }, err instanceof Error ? err : new Error(String(err)));
    }
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const preset = getThemePreset(themeId);
    return {
      colors: resolveThemeColors(preset, customizations),
      preset,
      themeId,
      customizations,
      metrics: resolveThemeMetrics(customizations),
      setTheme,
      updateCustomizations,
      resetCustomizations,
      isLoading,
    };
  }, [themeId, customizations, setTheme, updateCustomizations, resetCustomizations, isLoading]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
};
