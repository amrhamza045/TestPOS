import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useResponsive } from '../../../shared/hooks/useResponsive';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing } from '../../../shared/utils/theme';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { useEcommerceSettings } from '../../platform-clients/hooks/useEcommerceSettings';
import { FinanceOpsReportTab } from '../components/FinanceOpsReportTab';
import { InventoryReportTab } from '../components/InventoryReportTab';
import { ProductsReportTab } from '../components/ProductsReportTab';
import { PurchasingReportTab } from '../components/PurchasingReportTab';
import { ReportControls } from '../components/ReportControls';
import { ReportLoadingBar, ReportNoticeBanner } from '../components/ReportPrimitives';
import { SalesReportTab } from '../components/SalesReportTab';
import { useReporting } from '../hooks/useReporting';
import { buildReportFilename, getPresetDateRange } from '../services/reportDateRanges';
import { deliverCsv } from '../services/reportCsvExporter';
import { deliverPdfReport } from '../services/reportPdfExporter';
import type { DateRangePreset, ReportDateRange, ReportFilters, ReportTabId } from '../services/reportTypes';

const ReportingScreen: React.FC = () => {
  const { colors } = useTheme();
  const { t, getCurrentLanguage, isRTL } = useTranslate();
  const { isDesktop, isWide } = useResponsive();
  const currency = useCurrency();
  const { currentPlatform } = useEcommerceSettings();

  const {
    salesTabReport,
    productsTabReport,
    inventoryTabReport,
    purchasingTabReport,
    financeOpsTabReport,
    isLoading,
    error,
    loadTabReport,
    exportTabCsv,
  } = useReporting();

  const [activeTab, setActiveTab] = useState<ReportTabId>('sales');
  const [dateRange, setDateRange] = useState<ReportDateRange>(() => getPresetDateRange('today'));
  const [comparePrevious, setComparePrevious] = useState(true);
  const [selectedCashierId, setSelectedCashierId] = useState<string | undefined>(undefined);
  const [selectedRegisterId, setSelectedRegisterId] = useState<string | undefined>(undefined);
  const [isExporting, setIsExporting] = useState(false);

  const filters = useMemo<ReportFilters>(
    () => ({
      cashierId: selectedCashierId,
      registerId: selectedRegisterId,
      comparePrevious,
      currencyCode: currency.code,
      platform: currentPlatform ?? undefined,
    }),
    [comparePrevious, currency.code, currentPlatform, selectedCashierId, selectedRegisterId]
  );

  const reloadCurrentTab = useCallback(() => {
    void loadTabReport(activeTab, dateRange.from, dateRange.to, filters);
  }, [activeTab, dateRange.from, dateRange.to, filters, loadTabReport]);

  useEffect(() => {
    reloadCurrentTab();
  }, [reloadCurrentTab]);

  const handleSelectPreset = useCallback((preset: Exclude<DateRangePreset, 'custom'>) => {
    setDateRange(getPresetDateRange(preset));
  }, []);

  const handleApplyCustomRange = useCallback((range: ReportDateRange) => {
    setDateRange(range);
  }, []);

  const handleExportCsv = useCallback(async () => {
    setIsExporting(true);
    try {
      const csv = await exportTabCsv(activeTab, dateRange.from, dateRange.to, filters);
      const filename = buildReportFilename(activeTab, dateRange.from, dateRange.to);
      const result = await deliverCsv(filename, csv, `${t(`reporting.tabs.${activeTab}`)} - ${filename}`);
      if (result.cancelled) return;
      if (result.method === 'download') {
        Alert.alert(t('reporting.export.successTitle'), t('reporting.export.downloaded', { filename }));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('Permission denied')) {
        Alert.alert(t('reporting.export.deniedTitle'), t('reporting.export.deniedMessage'));
      } else {
        Alert.alert(t('reporting.export.failedTitle'), t('reporting.export.failedMessage'));
      }
    } finally {
      setIsExporting(false);
    }
  }, [activeTab, dateRange.from, dateRange.to, exportTabCsv, filters, t]);

  const handleExportPdf = useCallback(async () => {
    setIsExporting(true);
    try {
      const csv = await exportTabCsv(activeTab, dateRange.from, dateRange.to, filters);
      const filename = buildReportFilename(activeTab, dateRange.from, dateRange.to);
      const title = t(`reporting.tabs.${activeTab}`);
      const subtitle = `${dateRange.startDate ?? ''} - ${dateRange.endDate ?? ''}`.replace(/^\s*-\s*|\s*-\s*$/g, '');
      const result = await deliverPdfReport({
        title,
        subtitle: subtitle || undefined,
        csv,
        filename,
        language: getCurrentLanguage?.() ?? 'en',
        isRtl: isRTL?.() ?? false,
        generatedLabel: t('reporting.export.generatedAt'),
      });
      if (result.cancelled) return;
      if (result.method === 'download') {
        Alert.alert(
          t('reporting.export.successTitle'),
          t('reporting.export.downloaded', { filename: filename.replace(/\.csv$/i, '.html') })
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('Permission denied')) {
        Alert.alert(t('reporting.export.deniedTitle'), t('reporting.export.deniedMessage'));
      } else {
        Alert.alert(t('reporting.export.failedTitle'), t('reporting.export.failedMessage'));
      }
    } finally {
      setIsExporting(false);
    }
  }, [
    activeTab,
    dateRange.endDate,
    dateRange.from,
    dateRange.startDate,
    dateRange.to,
    exportTabCsv,
    filters,
    getCurrentLanguage,
    isRTL,
    t,
  ]);

  const currentTabLoaded =
    (activeTab === 'sales' && salesTabReport !== null) ||
    (activeTab === 'products' && productsTabReport !== null) ||
    (activeTab === 'inventory' && inventoryTabReport !== null) ||
    (activeTab === 'purchasing' && purchasingTabReport !== null) ||
    (activeTab === 'finance' && financeOpsTabReport !== null);

  const errorMessage = error ? (error.startsWith('reporting.') ? t(error) : error) : null;
  const maxWidth = isWide ? 1400 : isDesktop ? 1200 : undefined;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[styles.content, maxWidth ? { maxWidth, width: '100%', alignSelf: 'center' } : undefined]}
      refreshControl={<RefreshControl refreshing={isLoading && currentTabLoaded} onRefresh={reloadCurrentTab} tintColor={colors.primary} />}
    >
      <ReportControls
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        dateRange={dateRange}
        onSelectPreset={handleSelectPreset}
        onApplyCustomRange={handleApplyCustomRange}
        comparePrevious={comparePrevious}
        onToggleCompare={() => setComparePrevious(prev => !prev)}
        cashierOptions={salesTabReport?.filterOptions.cashiers ?? []}
        selectedCashierId={selectedCashierId}
        onSelectCashier={setSelectedCashierId}
        registerOptions={salesTabReport?.filterOptions.registers ?? []}
        selectedRegisterId={selectedRegisterId}
        onSelectRegister={setSelectedRegisterId}
        onExportCsv={handleExportCsv}
        onExportPdf={handleExportPdf}
        isExporting={isExporting}
      />

      {errorMessage ? <ReportNoticeBanner tone="error" message={errorMessage} /> : null}

      {isLoading && currentTabLoaded ? <ReportLoadingBar label={t('reporting.loading')} /> : null}

      {isLoading && !currentTabLoaded ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <View style={styles.tabBody}>
          {activeTab === 'sales' && salesTabReport && <SalesReportTab report={salesTabReport} currencyCode={currency.code} />}
          {activeTab === 'products' && productsTabReport && <ProductsReportTab report={productsTabReport} currencyCode={currency.code} />}
          {activeTab === 'inventory' && inventoryTabReport && (
            <InventoryReportTab report={inventoryTabReport} currencyCode={currency.code} />
          )}
          {activeTab === 'purchasing' && purchasingTabReport && (
            <PurchasingReportTab report={purchasingTabReport} currencyCode={currency.code} />
          )}
          {activeTab === 'finance' && financeOpsTabReport && (
            <FinanceOpsReportTab report={financeOpsTabReport} currencyCode={currency.code} />
          )}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xxl,
  },
  centered: {
    paddingVertical: spacing.xxl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabBody: {
    marginTop: spacing.xs,
  },
});

export default ReportingScreen;
