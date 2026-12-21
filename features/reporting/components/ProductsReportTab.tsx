import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { formatMoney } from '../../../shared/utils/money';
import { spacing } from '../../../shared/utils/theme';
import type { ProductPerformanceRow, ProductsTabReport } from '../services/reportTypes';
import { HorizontalBarChart } from './ReportCharts';
import { ReportDataTable, type TableColumn } from './ReportDataTable';
import {
  ReportCard,
  ReportEmptyState,
  ReportKpiCard,
  ReportKpiGrid,
  ReportNoticeBanner,
  ReportSectionHeader,
  useReportKpiColumns,
} from './ReportPrimitives';

interface ProductsReportTabProps {
  report: ProductsTabReport;
  currencyCode: string;
}

export const ProductsReportTab: React.FC<ProductsReportTabProps> = ({ report, currencyCode }) => {
  const { t } = useTranslate();
  const kpiColumns = useReportKpiColumns();
  const fmt = (value: number) => formatMoney(value, currencyCode);

  if (!report.available) {
    return (
      <ReportEmptyState
        icon="shopping-bag"
        title={t('reporting.unavailable.title')}
        message={report.unavailableReason || t('reporting.unavailable.products')}
      />
    );
  }

  const columns: TableColumn<ProductPerformanceRow>[] = [
    { key: 'name', label: t('reporting.table.product'), flex: 2, minWidth: 140, render: r => r.name, sortValue: r => r.name },
    {
      key: 'category',
      label: t('reporting.table.category'),
      flex: 1.2,
      minWidth: 100,
      render: r => r.category,
      sortValue: r => r.category,
    },
    {
      key: 'units',
      label: t('reporting.table.units'),
      align: 'right',
      minWidth: 64,
      render: r => String(r.unitsSold),
      sortValue: r => r.unitsSold,
    },
    {
      key: 'revenue',
      label: t('reporting.table.revenue'),
      align: 'right',
      minWidth: 88,
      render: r => fmt(r.revenue),
      sortValue: r => r.revenue,
    },
    {
      key: 'share',
      label: t('reporting.table.share'),
      align: 'right',
      minWidth: 64,
      render: r => `${r.revenueSharePct}%`,
      sortValue: r => r.revenueSharePct,
    },
    {
      key: 'stock',
      label: t('reporting.table.stock'),
      align: 'right',
      minWidth: 64,
      render: r => (r.currentStock !== null ? String(r.currentStock) : '—'),
      sortValue: r => r.currentStock ?? -1,
    },
    {
      key: 'margin',
      label: t('reporting.table.margin'),
      align: 'right',
      minWidth: 72,
      render: r => (r.marginPct !== null ? `${r.marginPct}%` : '—'),
      sortValue: r => r.marginPct ?? -999,
    },
  ];

  return (
    <View style={styles.container}>
      {report.notice ? <ReportNoticeBanner message={report.notice} tone="info" /> : null}
      {report.costCoveragePct < 100 && report.totalUnitsSold > 0 && (
        <ReportNoticeBanner tone="warning" message={t('reporting.products.costCoverageNotice', { pct: report.costCoveragePct })} />
      )}

      <ReportKpiGrid>
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.kpi.productRevenue')}
          value={fmt(report.totalProductRevenue)}
          tone="primary"
        />
        <ReportKpiCard columns={kpiColumns} label={t('reporting.kpi.itemsSold')} value={String(report.totalUnitsSold)} />
        <ReportKpiCard columns={kpiColumns} label={t('reporting.products.uniqueSkus')} value={String(report.uniqueProductsSold)} />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.products.costCoverage')}
          value={`${report.costCoveragePct}%`}
          tone={report.costCoveragePct >= 90 ? 'success' : report.costCoveragePct > 0 ? 'warning' : 'default'}
        />
      </ReportKpiGrid>

      {report.topSellers.length === 0 && report.slowMovers.length === 0 ? (
        <ReportEmptyState icon="shopping-bag" title={t('reporting.empty.productsTitle')} message={t('reporting.empty.productsMessage')} />
      ) : (
        <>
          <ReportCard>
            <ReportSectionHeader icon="category" title={t('reporting.products.categories')} />
            <HorizontalBarChart
              items={report.categoryBreakdown.map(c => ({
                id: c.category,
                label: c.category,
                value: c.revenue,
                displayValue: fmt(c.revenue),
                percent: c.sharePct,
                subtitle: `${c.unitsSold} ${t('reporting.labels.unitsShort')}${c.marginPct !== null ? ` • ${t('reporting.table.margin')} ${c.marginPct}%` : ''}`,
              }))}
              emptyLabel={t('reporting.empty.categories')}
            />
          </ReportCard>

          <ReportCard>
            <ReportSectionHeader icon="star" title={t('reporting.products.topSellers')} />
            <ReportDataTable
              columns={columns}
              rows={report.topSellers}
              getRowKey={r => `${r.productId}::${r.variantId ?? 'base'}`}
              emptyLabel={t('reporting.empty.productsMessage')}
              defaultSortKey="revenue"
            />
          </ReportCard>

          <ReportCard>
            <ReportSectionHeader icon="hourglass-bottom" title={t('reporting.products.slowMovers')} />
            <ReportDataTable
              columns={columns}
              rows={report.slowMovers}
              getRowKey={r => `slow::${r.productId}::${r.variantId ?? 'base'}`}
              emptyLabel={t('reporting.empty.slowMovers')}
              defaultSortKey="units"
              defaultSortDesc={false}
            />
          </ReportCard>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
});
