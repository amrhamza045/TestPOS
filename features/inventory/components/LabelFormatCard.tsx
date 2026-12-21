import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { spacing, borderRadius, typography } from '../../../shared/utils/theme';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { Card } from '../../../shared/components/Card';
import { LabelFormat } from '../services/BarcodeLabelService';

const FORMAT_OPTIONS: Array<{ key: 'includeName' | 'includeSku' | 'includePrice'; labelKey: string }> = [
  { key: 'includeName', labelKey: 'inventory.labels.includeName' },
  { key: 'includeSku', labelKey: 'inventory.labels.includeSku' },
  { key: 'includePrice', labelKey: 'inventory.labels.includePrice' },
];

interface LabelFormatCardProps {
  format: LabelFormat;
  onFormatChange: (updater: (prev: LabelFormat) => LabelFormat) => void;
}

/** Label format card — font size plus include name/SKU/price toggles. */
export const LabelFormatCard: React.FC<LabelFormatCardProps> = ({ format, onFormatChange }) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <Card style={styles.formatCard}>
      <Text style={styles.formatTitle}>{t('inventory.labels.formatTitle')}</Text>
      <View style={styles.formatOptions}>
        <View style={styles.formatRow}>
          <Text style={styles.formatLabel}>{t('inventory.labels.fontSizeLabel')}</Text>
          <View style={styles.fontSizeButtons}>
            {(['small', 'medium', 'large'] as const).map(size => (
              <TouchableOpacity
                key={size}
                style={[styles.fontSizeButton, format.fontSize === size && styles.fontSizeButtonActive]}
                onPress={() => onFormatChange(prev => ({ ...prev, fontSize: size }))}
                accessibilityRole="button"
              >
                <Text style={[styles.fontSizeButtonText, format.fontSize === size && styles.fontSizeButtonTextActive]}>
                  {t(`inventory.labels.fontSizes.${size}`)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        <View style={styles.formatCheckboxes}>
          {FORMAT_OPTIONS.map(option => (
            <TouchableOpacity
              key={option.key}
              style={styles.formatCheckbox}
              onPress={() => onFormatChange(prev => ({ ...prev, [option.key]: !prev[option.key] }))}
              accessibilityRole="checkbox"
            >
              <MaterialIcons name={format[option.key] ? 'check-box' : 'check-box-outline-blank'} size={20} color={colors.primary} />
              <Text style={styles.formatCheckboxText}>{t(option.labelKey)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </Card>
  );
};

const createStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    formatCard: {
      margin: spacing.md,
      marginTop: 0,
    },
    formatTitle: {
      fontSize: typography.fontSize.md,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: spacing.md,
    },
    formatOptions: {
      gap: spacing.md,
    },
    formatRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    formatLabel: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
    },
    fontSizeButtons: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    fontSizeButton: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: borderRadius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.inputBackground,
    },
    fontSizeButtonActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primary,
    },
    fontSizeButtonText: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
    },
    fontSizeButtonTextActive: {
      color: colors.textOnPrimary,
      fontWeight: '600',
    },
    formatCheckboxes: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.md,
    },
    formatCheckbox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    formatCheckboxText: {
      fontSize: typography.fontSize.sm,
      color: colors.textPrimary,
    },
  });
