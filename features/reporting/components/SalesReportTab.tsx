import { reportMethodLabel } from '../services/salesReportAggregator';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useResponsive } from '../../../shared/hooks/useResponsive';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { formatMoney } from '../../../shared/utils/money';
import { spacing } from '../../../shared/utils/theme';
import type { SalesTabReport } from '../services/reportTypes';
import { HorizontalBarChart, StackedShareBar, VerticalTrendChart } from './ReportCharts';
import {
  ReportCard,
  ReportEmptyState,
  ReportKpiCard,
  ReportKpiGrid,
  ReportNoticeBanner,
  ReportSectionHeader,
  useReportKpiColumns,
} from './ReportPrimitives';

interface SalesReportTabProps {
  report: SalesTabReport;
  currencyCode: string;
}

export const SalesReportTab: React.FC<SalesReportTabProps> = ({ report, currencyCode }) => {
  const { t } = useTranslate();
  const { isDesktop } = useResponsive();
  const kpiColumns = useReportKpiColumns();
  const { summary, deltas } = report;

  const fmt = (value: number) => formatMoney(value, currencyCode);
  const trendData = report.isSingleDay ? report.salesByHour : report.salesByDay;
  const hasAnySales = summary.totalOrders > 0 || summary.totalSales > 0 || summary.refundCount > 0 || summary.exchangeOrderCount > 0;

  return (
    <View style={styles.container}>
      {report.notice ? <ReportNoticeBanner message={report.notice} tone="info" /> : null}

      <ReportKpiGrid>
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.kpi.totalSales')}
          value={fmt(summary.totalSales)}
          deltaPct={deltas?.totalSalesPct}
          tone="primary"
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.kpi.netSales')}
          value={fmt(summary.netSales)}
          deltaPct={deltas?.netSalesPct}
          subtitle={t('reporting.kpi.exTax')}
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.kpi.orders')}
          value={String(summary.totalOrders)}
          deltaPct={deltas?.totalOrdersPct}
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.kpi.avgOrder')}
          value={fmt(summary.averageOrderValue)}
          deltaPct={deltas?.averageOrderValuePct}
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.kpi.itemsSold')}
          value={String(summary.itemsSold)}
          deltaPct={deltas?.itemsSoldPct}
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.kpi.refunds')}
          value={fmt(summary.totalRefunds)}
          subtitle={String(summary.refundCount)}
          deltaPct={deltas?.totalRefundsPct}
          inverseDelta
          tone={summary.totalRefunds > 0 ? 'error' : 'default'}
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.kpi.discounts')}
          value={fmt(summary.totalDiscount)}
          deltaPct={deltas?.totalDiscountPct}
          inverseDelta
        />
        <ReportKpiCard columns={kpiColumns} label={t('reporting.kpi.tax')} value={fmt(summary.totalTax)} deltaPct={deltas?.totalTaxPct} />
      </ReportKpiGrid>

      {!hasAnySales ? (
        <ReportEmptyState icon="point-of-sale" title={t('reporting.empty.salesTitle')} message={t('reporting.empty.salesMessage')} />
      ) : (
        <>
          <ReportCard>
            <ReportSectionHeader
              icon="bar-chart"
              title={report.isSingleDay ? t('reporting.sales.trendHourly') : t('reporting.sales.trendDaily')}
              subtitle={`${t('reporting.kpi.netAfterRefunds')}: ${fmt(summary.netRevenueAfterRefunds)}`}
            />
            <VerticalTrendChart
              items={trendData.map(d => ({ label: d.label, value: d.totalSales, count: d.orderCount }))}
              formatValue={fmt}
              emptyLabel={t('reporting.empty.chart')}
              peakLabel={t('reporting.sales.peak')}
            />
          </ReportCard>

          {(summary.exchangeOrderCount > 0 || summary.storeCreditSales > 0) && (
            <ReportNoticeBanner
              tone="info"
              message={`${t('reporting.sales.exchangeNotice', {
                count: summary.exchangeOrderCount,
                credit: fmt(summary.exchangeCreditApplied),
                topUp: fmt(summary.exchangeTopUpTotal),
                storeCredit: fmt(summary.storeCreditSales),
              })}`}
            />
          )}

          <View style={isDesktop ? styles.twoColRow : styles.stackCol}>
            <ReportCard style={isDesktop ? styles.halfCard : undefined}>
              <ReportSectionHeader icon="payments" title={t('reporting.sales.payments')} />
              <StackedShareBar
                segments={report.paymentBreakdown.map(p => ({
                  id: p.method,
                  label: reportMethodLabel(p.method),
                  value: p.total,
                  displayValue: fmt(p.total),
                  percent: p.percentage,
                }))}
                emptyLabel={t('reporting.empty.payments')}
              />
            </ReportCard>

            <ReportCard style={isDesktop ? styles.halfCard : undefined}>
              <ReportSectionHeader icon="badge" title={t('reporting.sales.cashiers')} />
              <HorizontalBarChart
                items={report.cashierPerformance.map(c => ({
                  id: c.cashierId,
                  label: c.cashierName,
                  value: c.totalSales,
                  displayValue: fmt(c.totalSales),
                  subtitle: `${c.orderCount} ${t('reporting.labels.ordersShort')} • ${t('reporting.labels.avg')} ${fmt(c.averageOrderValue)}`,
                }))}
                emptyLabel={t('reporting.empty.cashiers')}
              />
            </ReportCard>
          </View>

          {report.salesByRegister.length > 0 && (
            <ReportCard>
              <ReportSectionHeader icon="point-of-sale" title={t('reporting.sales.registers')} />
              <HorizontalBarChart
                items={report.salesByRegister.map(r => ({
                  id: r.registerId,
                  label: r.registerId,
                  value: r.totalSales,
                  displayValue: fmt(r.totalSales),
                  subtitle: `${r.orderCount} ${t('reporting.labels.ordersShort')}`,
                  tone: 'secondary',
                }))}
                emptyLabel={t('reporting.empty.registers')}
              />
            </ReportCard>
          )}
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  stackCol: {
    gap: spacing.md,
  },
  halfCard: {
    flex: 1,
  },
});
