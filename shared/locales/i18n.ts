import { initReactI18next } from 'react-i18next';
import i18n, { InitOptions } from 'i18next';
import { I18nManager, Platform } from 'react-native';
import * as Localization from 'expo-localization';
import { keyValueRepository } from '../repositories/KeyValueRepository';
import { LoggerFactory } from '../services/logger/LoggerFactory';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: {
      translation: typeof import('./en/common.json');
    };
  }
}

// Import translations
import enCommon from './en/common.json';
import esCommon from './es/common.json';
import frCommon from './fr/common.json';
import deCommon from './de/common.json';
import arCommon from './ar/common.json';

// Define supported languages
const LANGUAGES = {
  en: 'English',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  ar: 'العربية',
} as const;

export const LANGUAGE_STORAGE_KEY = 'app.language';

export type LanguageCode = keyof typeof LANGUAGES;

export const logger = LoggerFactory.getInstance().createLogger('i18n');

export const SUPPORTED_LANGUAGE_CODES: LanguageCode[] = Object.keys(LANGUAGES) as LanguageCode[];

/** Returns true when the language code uses right-to-left layout. */
export const isRtlLanguage = (code: string): boolean => {
  return code.startsWith('ar') || code.startsWith('he') || code.startsWith('fa');
};

/**
 * Apply RTL/LTR layout direction on web (immediate) and native (I18nManager).
 * Returns whether a native app reload is needed for layout mirroring to take effect.
 */
export const applyLanguageDirection = (code: string): { needsRestart: boolean } => {
  const rtl = isRtlLanguage(code);

  if (Platform.OS === 'web') {
    const doc = (globalThis as { document?: { documentElement?: { dir: string; lang: string } } }).document;
    if (doc?.documentElement) {
      doc.documentElement.dir = rtl ? 'rtl' : 'ltr';
      doc.documentElement.lang = code;
    }
    return { needsRestart: false };
  }

  try {
    const currentlyRtl = I18nManager.isRTL;
    I18nManager.allowRTL(rtl);
    if (currentlyRtl !== rtl) {
      I18nManager.forceRTL(rtl);
      return { needsRestart: true };
    }
  } catch (err) {
    logger.warn('Failed to update native RTL direction', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
  return { needsRestart: false };
};

// Create i18n instance
const i18nInstance = i18n.createInstance();

const resolveInitialLanguage = async (): Promise<LanguageCode> => {
  try {
    const stored = await keyValueRepository.getItem(LANGUAGE_STORAGE_KEY);
    if (stored && SUPPORTED_LANGUAGE_CODES.includes(stored as LanguageCode)) {
      return stored as LanguageCode;
    }
  } catch (err) {
    logger.warn('Failed to load persisted language, falling back to device locale', {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const locales = Localization.getLocales();
  const deviceLanguage = locales?.[0]?.languageCode || 'en';
  return SUPPORTED_LANGUAGE_CODES.includes(deviceLanguage as LanguageCode) ? (deviceLanguage as LanguageCode) : 'en';
};

export const initI18n = async () => {
  const initialLanguage = await resolveInitialLanguage();
  applyLanguageDirection(initialLanguage);

  const options: InitOptions = {
    resources: {
      en: { translation: enCommon },
      es: { translation: esCommon },
      fr: { translation: frCommon },
      de: { translation: deCommon },
      ar: { translation: arCommon },
    },
    lng: initialLanguage,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false, // React already escapes values
    },
    react: {
      useSuspense: false, // Disable Suspense for React Native
    },
    parseMissingKeyHandler: (key: string) => {
      logger.warn(`Missing translation: ${key}`);
      return key;
    },
  };

  await i18nInstance.use(initReactI18next).init(options);
};

// Initialize i18n
initI18n();

// Helper function to change and persist language + direction
export const changeLanguage = async (language: LanguageCode): Promise<{ needsRestart: boolean }> => {
  await i18nInstance.changeLanguage(language);
  const directionResult = applyLanguageDirection(language);
  try {
    await keyValueRepository.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch (err) {
    logger.warn('Failed to persist language selection', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
  return directionResult;
};

// Helper to get language name
export const getLanguageName = (code: LanguageCode): string => {
  return LANGUAGES[code] || code;
};

export const availableLanguages = Object.entries(LANGUAGES).map(([code, name]) => ({
  code: code as LanguageCode,
  name,
}));

export default i18nInstance;
