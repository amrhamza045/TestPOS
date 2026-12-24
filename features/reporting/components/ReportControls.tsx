import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { TextStyle } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { borderRadius, spacing, typography } from '../../../shared/utils/theme';
import { buildCustomDateRange, localDayKey } from '../services/reportDateRanges';
import type { DateRangePreset, FilterOption, ReportDateRange, ReportTabId } from '../services/reportTypes';

interface ReportControlsProps {
  activeTab: ReportTabId;
  onSelectTab: (tab: ReportTabId) => void;
  dateRange: ReportDateRange;
  onSelectPreset: (preset: Exclude<DateRangePreset, 'custom'>) => void;
  onApplyCustomRange: (range: ReportDateRange) => void;
  comparePrevious: boolean;
  onToggleCompare: () => void;
  cashierOptions: FilterOption[];
  selectedCashierId?: string;
  onSelectCashier: (cashierId?: string) => void;
  registerOptions: FilterOption[];
  selectedRegisterId?: string;
  onSelectRegister: (registerId?: string) => void;
  onExportCsv: () => void;
  onExportPdf?: () => void;
  isExporting: boolean;
}

const TABS: Array<{ id: ReportTabId; icon: React.ComponentProps<typeof MaterialIcons>['name']; labelKey: string }> = [
  { id: 'sales', icon: 'trending-up', labelKey: 'reporting.tabs.sales' },
  { id: 'products', icon: 'shopping-bag', labelKey: 'reporting.tabs.products' },
  { id: 'inventory', icon: 'inventory-2', labelKey: 'reporting.tabs.inventory' },
  { id: 'purchasing', icon: 'local-shipping', labelKey: 'reporting.tabs.purchasing' },
  { id: 'finance', icon: 'account-balance-wallet', labelKey: 'reporting.tabs.finance' },
];

const PRESETS: Array<{ id: Exclude<DateRangePreset, 'custom'>; labelKey: string }> = [
  { id: 'today', labelKey: 'reporting.ranges.today' },
  { id: 'yesterday', labelKey: 'reporting.ranges.yesterday' },
  { id: '7d', labelKey: 'reporting.ranges.last7Days' },
  { id: '30d', labelKey: 'reporting.ranges.last30Days' },
  { id: 'thisMonth', labelKey: 'reporting.ranges.thisMonth' },
  { id: 'lastMonth', labelKey: 'reporting.ranges.lastMonth' },
];

export const ReportControls: React.FC<ReportControlsProps> = ({
  activeTab,
  onSelectTab,
  dateRange,
  onSelectPreset,
  onApplyCustomRange,
  comparePrevious,
  onToggleCompare,
  cashierOptions,
  selectedCashierId,
  onSelectCashier,
  registerOptions,
  selectedRegisterId,
  onSelectRegister,
  onExportCsv,
  onExportPdf,
  isExporting,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const [showCustom, setShowCustom] = useState(false);
  const [customStart, setCustomStart] = useState(dateRange.startDate ?? localDayKey(dateRange.from));
  const [customEnd, setCustomEnd] = useState(dateRange.endDate ?? localDayKey(Math.max(dateRange.from, dateRange.to - 1)));
  const [customError, setCustomError] = useState<string | null>(null);

  const handleApplyCustom = () => {
    const parsed = buildCustomDateRange(customStart, customEnd);
    if (!parsed) {
      setCustomError(t('reporting.ranges.invalidCustom'));
      return;
    }
    setCustomError(null);
    onApplyCustomRange(parsed);
    setShowCustom(false);
  };

  const showDateAndCompare = activeTab !== 'inventory';
  const showSalesFilters = activeTab === 'sales' || activeTab === 'finance';

  return (
    <View style={styles.wrapper}>
      {/* Domain Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {TABS.map(tab => {
          const active = activeTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[
                styles.tabButton,
                {
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
              onPress={() => onSelectTab(tab.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <MaterialIcons name={tab.icon} size={16} color={active ? colors.textOnPrimary : colors.textSecondary} />
              <Text style={[styles.tabLabel, { color: active ? colors.textOnPrimary : colors.textPrimary }]}>{t(tab.labelKey)}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Period selector + Compare + Export CSV */}
      <View style={styles.controlsBar}>
        {showDateAndCompare && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetRow}>
            {PRESETS.map(preset => {
              const active = dateRange.preset === preset.id;
              return (
                <TouchableOpacity
                  key={preset.id}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primary : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => {
                    setShowCustom(false);
                    setCustomError(null);
                    onSelectPreset(preset.id);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.chipText, { color: active ? colors.textOnPrimary : colors.textSecondary }]}>
                    {t(preset.labelKey)}
                  </Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={[
                styles.chip,
                {
                  backgroundColor: dateRange.preset === 'custom' || showCustom ? colors.primary : colors.surface,
                  borderColor: dateRange.preset === 'custom' || showCustom ? colors.primary : colors.border,
                },
              ]}
              onPress={() => setShowCustom(prev => !prev)}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.chipText,
                  { color: dateRange.preset === 'custom' || showCustom ? colors.textOnPrimary : colors.textSecondary },
                ]}
              >
                {t('reporting.ranges.custom')}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        )}

        <View style={styles.actionRow}>
          {activeTab === 'sales' && (
            <TouchableOpacity
              style={[
                styles.chip,
                {
                  backgroundColor: comparePrevious ? colors.hover : colors.surface,
                  borderColor: comparePrevious ? colors.primary : colors.border,
                },
              ]}
              onPress={onToggleCompare}
              accessibilityRole="switch"
              accessibilityState={{ checked: comparePrevious }}
            >
              <MaterialIcons name="compare-arrows" size={14} color={comparePrevious ? colors.primary : colors.textSecondary} />
              <Text style={[styles.chipText, { color: comparePrevious ? colors.primary : colors.textSecondary }]}>
                {t('reporting.filters.compare')}
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.exportButton, { borderColor: colors.primary, backgroundColor: colors.surface }]}
            onPress={onExportCsv}
            disabled={isExporting}
            accessibilityRole="button"
            accessibilityLabel={t('reporting.export.csv')}
          >
            <MaterialIcons name="file-download" size={16} color={colors.primary} />
            <Text style={[styles.exportText, { color: colors.primary }]}>{t('reporting.export.csv')}</Text>
          </TouchableOpacity>
          {onExportPdf && (
            <TouchableOpacity
              style={[styles.exportButton, { borderColor: colors.primary, backgroundColor: colors.primary }]}
              onPress={onExportPdf}
              disabled={isExporting}
              accessibilityRole="button"
              accessibilityLabel={t('reporting.export.pdf')}
            >
              <MaterialIcons name="picture-as-pdf" size={16} color={colors.textOnPrimary} />
              <Text style={[styles.exportText, { color: colors.textOnPrimary }]}>{t('reporting.export.pdf')}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Custom YYYY-MM-DD Range Editor */}
      {showDateAndCompare && showCustom && (
        <View style={[styles.customPanel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.customInputsRow}>
            <View style={styles.customInputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>{t('reporting.ranges.from')}</Text>
              <TextInput
                style={[
                  styles.dateInput,
                  { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.textPrimary },
                ]}
                value={customStart}
                onChangeText={setCustomStart}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textHint}
                autoCapitalize="none"
              />
            </View>
            <View style={styles.customInputGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>{t('reporting.ranges.to')}</Text>
              <TextInput
                style={[
                  styles.dateInput,
                  { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.textPrimary },
                ]}
                value={customEnd}
                onChangeText={setCustomEnd}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textHint}
                autoCapitalize="none"
              />
            </View>
            <TouchableOpacity style={[styles.applyButton, { backgroundColor: colors.primary }]} onPress={handleApplyCustom}>
              <Text style={[styles.applyButtonText, { color: colors.textOnPrimary }]}>{t('reporting.ranges.apply')}</Text>
            </TouchableOpacity>
          </View>
          {customError ? <Text style={[styles.customErrorText, { color: colors.error }]}>{customError}</Text> : null}
        </View>
      )}

      {/* Optional Cashier & Register Filters */}
      {showSalesFilters && (cashierOptions.length > 1 || registerOptions.length > 1) && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {cashierOptions.length > 1 && (
            <>
              <Text style={[styles.filterHeading, { color: colors.textHint }]}>{t('reporting.filters.cashier')}</Text>
              <TouchableOpacity
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: !selectedCashierId ? colors.hover : colors.surface,
                    borderColor: !selectedCashierId ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => onSelectCashier(undefined)}
              >
                <Text style={[styles.filterChipText, { color: !selectedCashierId ? colors.primary : colors.textSecondary }]}>
                  {t('reporting.filters.all')}
                </Text>
              </TouchableOpacity>
              {cashierOptions.map(opt => {
                const active = selectedCashierId === opt.id;
                return (
                  <TouchableOpacity
                    key={`cashier-${opt.id}`}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? colors.hover : colors.surface,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                    onPress={() => onSelectCashier(active ? undefined : opt.id)}
                  >
                    <Text style={[styles.filterChipText, { color: active ? colors.primary : colors.textSecondary }]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </>
          )}

          {registerOptions.length > 1 && (
            <>
              <Text style={[styles.filterHeading, { color: colors.textHint }]}>{t('reporting.filters.register')}</Text>
              <TouchableOpacity
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: !selectedRegisterId ? colors.hover : colors.surface,
                    borderColor: !selectedRegisterId ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => onSelectRegister(undefined)}
              >
                <Text style={[styles.filterChipText, { color: !selectedRegisterId ? colors.primary : colors.textSecondary }]}>
                  {t('reporting.filters.all')}
                </Text>
              </TouchableOpacity>
              {registerOptions.map(opt => {
                const active = selectedRegisterId === opt.id;
                return (
                  <TouchableOpacity
                    key={`reg-${opt.id}`}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? colors.hover : colors.surface,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                    onPress={() => onSelectRegister(active ? undefined : opt.id)}
                  >
                    <Text style={[styles.filterChipText, { color: active ? colors.primary : colors.textSecondary }]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
};

const weightSemiBold = typography.fontWeight.semiBold as TextStyle['fontWeight'];

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  tabRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingBottom: spacing.xs / 2,
  },
  tabButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.round,
    borderWidth: 1,
  },
  tabLabel: {
    fontSize: typography.fontSize.sm,
    fontWeight: weightSemiBold,
  },
  controlsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginLeft: 'auto',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs / 2,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + spacing.xs / 2,
    borderRadius: borderRadius.md,
    borderWidth: 1,
  },
  chipText: {
    fontSize: typography.fontSize.xs,
    fontWeight: weightSemiBold,
  },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs / 2,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + spacing.xs / 2,
    borderRadius: borderRadius.md,
    borderWidth: 1,
  },
  exportText: {
    fontSize: typography.fontSize.xs,
    fontWeight: weightSemiBold,
  },
  customPanel: {
    borderRadius: borderRadius.md,
    borderWidth: 1,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  customInputsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  customInputGroup: {
    flex: 1,
    minWidth: spacing.xxl * 2 + spacing.lg,
  },
  inputLabel: {
    fontSize: typography.fontSize.xs,
    marginBottom: spacing.xs / 2,
  },
  dateInput: {
    borderWidth: 1,
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    fontSize: typography.fontSize.sm,
  },
  applyButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.sm,
  },
  applyButtonText: {
    fontSize: typography.fontSize.sm,
    fontWeight: weightSemiBold,
  },
  customErrorText: {
    fontSize: typography.fontSize.xs,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  filterHeading: {
    fontSize: typography.fontSize.xs,
    fontWeight: weightSemiBold,
    marginLeft: spacing.xs,
  },
  filterChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.round,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: typography.fontSize.xs,
  },
});
