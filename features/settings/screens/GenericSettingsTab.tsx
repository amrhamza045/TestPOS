import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { availableLanguages } from '../../../shared/locales/i18n';
import {
  DATE_FORMAT_OPTIONS,
  DATE_FORMAT_STORAGE_KEY,
  TIME_FORMAT_OPTIONS,
  TIME_FORMAT_STORAGE_KEY,
  DateFormatOption,
  TimeFormatOption,
  loadDateTimePreferences,
  setDateFormatPreference,
  setTimeFormatPreference,
} from '../../../shared/utils/dateTimeFormat';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';

export { DATE_FORMAT_STORAGE_KEY, TIME_FORMAT_STORAGE_KEY };
export type { DateFormatOption, TimeFormatOption };

const GenericSettingsTab = () => {
  const { colors } = useTheme();
  const { t, getCurrentLanguage, changeLanguage } = useTranslate();
  const [selectedLanguage, setSelectedLanguage] = useState(getCurrentLanguage());
  const [dateFormat, setDateFormat] = useState<DateFormatOption>('DD/MM/YYYY');
  const [timeFormat, setTimeFormat] = useState<TimeFormatOption>('12h');

  // Update the selected language when the current language changes
  useEffect(() => {
    setSelectedLanguage(getCurrentLanguage());
  }, [getCurrentLanguage]);

  // Load persisted date & time preferences
  useEffect(() => {
    let mounted = true;
    loadDateTimePreferences().then(prefs => {
      if (!mounted) return;
      setDateFormat(prefs.dateFormat);
      setTimeFormat(prefs.timeFormat);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleLanguageChange = useCallback(
    async (langCode: string) => {
      setSelectedLanguage(langCode);
      const result = await changeLanguage(langCode);
      if (result?.needsRestart) {
        Alert.alert(t('settings.general.rtlRestartTitle'), t('settings.general.rtlRestartMessage'));
      }
    },
    [changeLanguage, t]
  );

  const handleDateFormatChange = useCallback(async (format: DateFormatOption) => {
    setDateFormat(format);
    await setDateFormatPreference(format);
  }, []);

  const handleTimeFormatChange = useCallback(async (format: TimeFormatOption) => {
    setTimeFormat(format);
    await setTimeFormatPreference(format);
  }, []);

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>{t('settings.general.languageTitle')}</Text>
        <Text style={[styles.sectionDescription, { color: colors.textSecondary }]}>{t('settings.general.languageDescription')}</Text>

        <View style={styles.languageOptions}>
          {availableLanguages.map(lang => {
            const isSelected = selectedLanguage === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                style={[
                  styles.languageOption,
                  {
                    borderColor: isSelected ? colors.primary : colors.border,
                    backgroundColor: isSelected ? `${colors.primary}15` : colors.background,
                  },
                ]}
                onPress={() => void handleLanguageChange(lang.code)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
              >
                <Text
                  style={[
                    styles.languageName,
                    { color: isSelected ? colors.primary : colors.textPrimary },
                    isSelected && styles.selectedText,
                  ]}
                >
                  {lang.name}
                </Text>
                {isSelected && <Text style={[styles.checkmark, { color: colors.primary }]}>✓</Text>}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={[styles.section, { backgroundColor: colors.surface }]}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>{t('settings.general.dateTimeTitle')}</Text>
        <Text style={[styles.sectionDescription, { color: colors.textSecondary }]}>{t('settings.general.dateTimeDescription')}</Text>

        <Text style={[styles.subLabel, { color: colors.textSecondary }]}>{t('settings.general.dateFormatLabel')}</Text>
        <View style={styles.chipRow}>
          {DATE_FORMAT_OPTIONS.map(option => {
            const isSelected = dateFormat === option;
            return (
              <TouchableOpacity
                key={option}
                style={[
                  styles.chip,
                  {
                    borderColor: isSelected ? colors.primary : colors.border,
                    backgroundColor: isSelected ? `${colors.primary}15` : colors.background,
                  },
                ]}
                onPress={() => void handleDateFormatChange(option)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
              >
                <Text
                  style={[styles.chipText, { color: isSelected ? colors.primary : colors.textPrimary }, isSelected && styles.selectedText]}
                >
                  {option}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.subLabel, { color: colors.textSecondary }]}>{t('settings.general.timeFormatLabel')}</Text>
        <View style={styles.chipRow}>
          {TIME_FORMAT_OPTIONS.map(option => {
            const isSelected = timeFormat === option;
            return (
              <TouchableOpacity
                key={option}
                style={[
                  styles.chip,
                  {
                    borderColor: isSelected ? colors.primary : colors.border,
                    backgroundColor: isSelected ? `${colors.primary}15` : colors.background,
                  },
                ]}
                onPress={() => void handleTimeFormatChange(option)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
              >
                <Text
                  style={[styles.chipText, { color: isSelected ? colors.primary : colors.textPrimary }, isSelected && styles.selectedText]}
                >
                  {t(`settings.general.timeFormat_${option}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  section: {
    borderRadius: borderRadius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    ...elevation.low,
  },
  sectionTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold as 'bold',
    marginBottom: spacing.xs,
  },
  sectionDescription: {
    fontSize: typography.fontSize.sm,
    marginBottom: spacing.md,
  },
  languageOptions: {
    marginTop: spacing.xs,
  },
  languageOption: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    alignItems: 'center' as const,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: borderRadius.md,
    marginBottom: spacing.xs,
  },
  languageName: {
    fontSize: typography.fontSize.md,
  },
  selectedText: {
    fontWeight: typography.fontWeight.bold as 'bold',
  },
  checkmark: {
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.bold as 'bold',
  },
  subLabel: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium as '500',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  chipRow: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  chip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: borderRadius.md,
  },
  chipText: {
    fontSize: typography.fontSize.sm,
  },
});

export default GenericSettingsTab;
