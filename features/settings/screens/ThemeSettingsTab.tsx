/**
 * ThemeSettingsTab
 *
 * Lets the user pick a color theme preset and customize accent color, font
 * scale, UI density, and corner radius. All changes apply immediately and
 * persist across restarts.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import {
  ACCENT_COLOR_OPTIONS,
  THEME_ORDER,
  THEME_PRESETS,
  ThemeCornerStyle,
  ThemeDensity,
  ThemeFontScale,
  ThemeId,
} from '../../../shared/utils/themes';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';

const FONT_SCALE_OPTIONS: ThemeFontScale[] = ['small', 'medium', 'large'];
const DENSITY_OPTIONS: ThemeDensity[] = ['compact', 'comfortable', 'spacious'];
const CORNER_OPTIONS: ThemeCornerStyle[] = ['sharp', 'rounded', 'pill'];

const ThemeSettingsTab: React.FC = () => {
  const { colors, themeId, customizations, metrics, setTheme, updateCustomizations, resetCustomizations } = useTheme();
  const { t } = useTranslate();

  const scaledPadding = Math.round(spacing.md * metrics.densityScale);
  const scaledTitleSize = Math.round(typography.fontSize.md * metrics.fontScale);
  const scaledBodySize = Math.round(typography.fontSize.sm * metrics.fontScale);

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>{t('settings.theme.title')}</Text>
      <Text style={[styles.sectionDescription, { color: colors.textSecondary }]}>{t('settings.theme.description')}</Text>

      {/* Preset selector */}
      {THEME_ORDER.map(id => {
        const preset = THEME_PRESETS[id];
        const isActive = themeId === id;
        const [swatchA, swatchB, swatchBg] = preset.swatch;

        return (
          <TouchableOpacity
            key={id}
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: isActive ? colors.primary : colors.border,
                borderRadius: metrics.cardRadius,
                padding: scaledPadding,
              },
              isActive && styles.cardActive,
            ]}
            onPress={() => void setTheme(id as ThemeId)}
            accessibilityRole="radio"
            accessibilityState={{ checked: isActive }}
            accessibilityLabel={`${preset.name} — ${preset.description}`}
          >
            <View style={[styles.swatchRow, { backgroundColor: swatchBg, borderColor: colors.border }]}>
              <View style={[styles.swatch, { backgroundColor: swatchA }]} />
              <View style={[styles.swatch, { backgroundColor: swatchB }]} />
              <View style={[styles.swatchBg, { backgroundColor: swatchBg, borderColor: colors.border }]} />
            </View>

            <View style={styles.labelBlock}>
              <Text style={[styles.themeName, { color: colors.textPrimary, fontSize: scaledTitleSize }]}>
                {preset.name}
                {preset.isDark && (
                  <Text style={[styles.darkBadge, { color: colors.textSecondary }]}> · {t('settings.theme.darkBadge')}</Text>
                )}
              </Text>
              <Text style={[styles.themeDescription, { color: colors.textSecondary }]} numberOfLines={2}>
                {preset.description}
              </Text>
            </View>

            {isActive && <MaterialIcons name="check-circle" size={22} color={colors.primary} style={styles.checkIcon} />}
          </TouchableOpacity>
        );
      })}

      {/* Expanded Customizations */}
      <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: metrics.cardRadius }]}>
        <Text style={[styles.panelTitle, { color: colors.textPrimary }]}>{t('settings.theme.customizeTitle')}</Text>

        {/* Accent Color */}
        <Text style={[styles.subLabel, { color: colors.textSecondary }]}>{t('settings.theme.accentColorLabel')}</Text>
        <View style={styles.accentRow}>
          <TouchableOpacity
            style={[
              styles.accentChip,
              {
                borderColor: customizations.accentColor === null ? colors.primary : colors.border,
                backgroundColor: colors.background,
              },
            ]}
            onPress={() => void updateCustomizations({ accentColor: null })}
            accessibilityRole="radio"
            accessibilityState={{ checked: customizations.accentColor === null }}
          >
            <Text style={[styles.optionText, { color: colors.textPrimary }]}>{t('settings.theme.presetDefault')}</Text>
          </TouchableOpacity>
          {ACCENT_COLOR_OPTIONS.map(option => {
            const isSelected = customizations.accentColor === option.hex;
            return (
              <TouchableOpacity
                key={option.id}
                style={[
                  styles.colorDot,
                  {
                    backgroundColor: option.hex,
                    borderColor: isSelected ? colors.textPrimary : 'transparent',
                  },
                ]}
                onPress={() => void updateCustomizations({ accentColor: option.hex })}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={t(option.labelKey)}
              >
                {isSelected && <MaterialIcons name="check" size={16} color="#FFFFFF" />}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Font Scale */}
        <Text style={[styles.subLabel, { color: colors.textSecondary }]}>{t('settings.theme.fontScaleLabel')}</Text>
        <View style={styles.optionRow}>
          {FONT_SCALE_OPTIONS.map(option => {
            const isSelected = customizations.fontScale === option;
            return (
              <TouchableOpacity
                key={option}
                style={[
                  styles.optionChip,
                  {
                    borderColor: isSelected ? colors.primary : colors.border,
                    backgroundColor: isSelected ? `${colors.primary}15` : colors.background,
                    borderRadius: metrics.cardRadius,
                  },
                ]}
                onPress={() => void updateCustomizations({ fontScale: option })}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
              >
                <Text
                  style={[
                    styles.optionText,
                    { color: isSelected ? colors.primary : colors.textPrimary },
                    isSelected && styles.optionTextActive,
                  ]}
                >
                  {t(`settings.theme.fontScale.${option}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* UI Density */}
        <Text style={[styles.subLabel, { color: colors.textSecondary }]}>{t('settings.theme.densityLabel')}</Text>
        <View style={styles.optionRow}>
          {DENSITY_OPTIONS.map(option => {
            const isSelected = customizations.density === option;
            return (
              <TouchableOpacity
                key={option}
                style={[
                  styles.optionChip,
                  {
                    borderColor: isSelected ? colors.primary : colors.border,
                    backgroundColor: isSelected ? `${colors.primary}15` : colors.background,
                    borderRadius: metrics.cardRadius,
                  },
                ]}
                onPress={() => void updateCustomizations({ density: option })}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
              >
                <Text
                  style={[
                    styles.optionText,
                    { color: isSelected ? colors.primary : colors.textPrimary },
                    isSelected && styles.optionTextActive,
                  ]}
                >
                  {t(`settings.theme.density.${option}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Corner Radius */}
        <Text style={[styles.subLabel, { color: colors.textSecondary }]}>{t('settings.theme.cornerStyleLabel')}</Text>
        <View style={styles.optionRow}>
          {CORNER_OPTIONS.map(option => {
            const isSelected = customizations.cornerStyle === option;
            return (
              <TouchableOpacity
                key={option}
                style={[
                  styles.optionChip,
                  {
                    borderColor: isSelected ? colors.primary : colors.border,
                    backgroundColor: isSelected ? `${colors.primary}15` : colors.background,
                    borderRadius: metrics.cardRadius,
                  },
                ]}
                onPress={() => void updateCustomizations({ cornerStyle: option })}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
              >
                <Text
                  style={[
                    styles.optionText,
                    { color: isSelected ? colors.primary : colors.textPrimary },
                    isSelected && styles.optionTextActive,
                  ]}
                >
                  {t(`settings.theme.cornerStyle.${option}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Live Preview */}
        <View
          style={[
            styles.previewCard,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderRadius: metrics.cardRadius,
              padding: scaledPadding,
            },
          ]}
        >
          <Text style={[styles.previewTitle, { color: colors.textPrimary, fontSize: scaledTitleSize }]}>
            {t('settings.theme.previewTitle')}
          </Text>
          <Text style={[styles.previewBody, { color: colors.textSecondary, fontSize: scaledBodySize }]}>
            {t('settings.theme.previewBody')}
          </Text>
          <View style={[styles.previewBadge, { backgroundColor: colors.primary, borderRadius: metrics.cardRadius }]}>
            <Text style={[styles.previewBadgeText, { color: colors.textOnPrimary }]}>{t('settings.theme.previewButton')}</Text>
          </View>
        </View>

        {/* Reset */}
        <TouchableOpacity
          style={[styles.resetButton, { borderColor: colors.border, borderRadius: metrics.cardRadius }]}
          onPress={() => void resetCustomizations()}
          accessibilityRole="button"
        >
          <MaterialIcons name="refresh" size={16} color={colors.textSecondary} />
          <Text style={[styles.resetText, { color: colors.textSecondary }]}>{t('settings.theme.resetDefaults')}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  sectionTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold as '700',
    marginBottom: spacing.xs,
  },
  sectionDescription: {
    fontSize: typography.fontSize.sm,
    marginBottom: spacing.lg,
    lineHeight: 20,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    marginBottom: spacing.sm,
    ...elevation.low,
  },
  cardActive: {
    ...elevation.medium,
  },
  swatchRow: {
    flexDirection: 'row',
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    borderWidth: 1,
    marginRight: spacing.md,
    width: 64,
    height: 44,
  },
  swatch: {
    flex: 1,
  },
  swatchBg: {
    flex: 1,
    borderLeftWidth: 1,
  },
  labelBlock: {
    flex: 1,
  },
  themeName: {
    fontWeight: typography.fontWeight.semiBold as '600',
    marginBottom: 2,
  },
  darkBadge: {
    fontWeight: typography.fontWeight.regular as '400',
    fontSize: typography.fontSize.sm,
  },
  themeDescription: {
    fontSize: typography.fontSize.xs,
    lineHeight: 16,
  },
  checkIcon: {
    marginLeft: spacing.sm,
  },
  panel: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    ...elevation.low,
  },
  panelTitle: {
    fontSize: typography.fontSize.md,
    fontWeight: typography.fontWeight.bold as '700',
    marginBottom: spacing.sm,
  },
  subLabel: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium as '500',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  accentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  accentChip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderRadius: borderRadius.md,
  },
  colorDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  optionChip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
  },
  optionText: {
    fontSize: typography.fontSize.sm,
  },
  optionTextActive: {
    fontWeight: typography.fontWeight.bold as '700',
  },
  previewCard: {
    marginTop: spacing.md,
    borderWidth: 1,
  },
  previewTitle: {
    fontWeight: typography.fontWeight.bold as '700',
    marginBottom: spacing.xs,
  },
  previewBody: {
    marginBottom: spacing.sm,
  },
  previewBadge: {
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  previewBadgeText: {
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semiBold as '600',
  },
  resetButton: {
    marginTop: spacing.md,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  resetText: {
    fontSize: typography.fontSize.sm,
  },
});

export default ThemeSettingsTab;
