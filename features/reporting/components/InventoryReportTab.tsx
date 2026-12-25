import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { useDateTimeFormat } from '../../../shared/hooks/useDateTimeFormat';
import { formatMoney } from '../../../shared/utils/money';
import { spacing } from '../../../shared/utils/theme';
import type { InventoryAlertRow, InventoryTabReport, StockMovementEntry } from '../services/reportTypes';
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

interface InventoryReportTabProps {
  report: InventoryTabReport;
  currencyCode: string;
}

export const InventoryReportTab: React.FC<InventoryReportTabProps> = ({ report, currencyCode }) => {
  const { t } = useTranslate();
  const { formatDate } = useDateTimeFormat();
  const kpiColumns = useReportKpiColumns();
  const fmt = (value: number) => formatMoney(value, currencyCode);

  if (!report.available) {
    return (
      <ReportEmptyState
        icon="inventory-2"
        title={t('reporting.unavailable.title')}
        message={report.unavailableReason || t('reporting.unavailable.inventory')}
      />
    );
  }

  const alertRows = [...report.outOfStockItems, ...report.lowStockItems];
  const alertColumns: TableColumn<InventoryAlertRow>[] = [
    { key: 'name', label: t('reporting.table.product'), flex: 2, minWidth: 140, render: r => r.name, sortValue: r => r.name },
    { key: 'sku', label: t('reporting.table.sku'), minWidth: 88, render: r => r.sku || '—', sortValue: r => r.sku || '' },
    {
      key: 'qty',
      label: t('reporting.table.stock'),
      align: 'right',
      minWidth: 64,
      render: r => String(r.quantity),
      sortValue: r => r.quantity,
    },
    {
      key: 'reorder',
      label: t('reporting.table.reorderPoint'),
      align: 'right',
      minWidth: 72,
      render: r => (r.reorderPoint !== undefined ? String(r.reorderPoint) : '—'),
      sortValue: r => r.reorderPoint ?? -1,
    },
    { key: 'status', label: t('reporting.table.status'), minWidth: 96, render: r => r.status.replace(/_/g, ' '), sortValue: r => r.status },
    {
      key: 'retail',
      label: t('reporting.table.retailValue'),
      align: 'right',
      minWidth: 88,
      render: r => fmt(r.retailValue),
      sortValue: r => r.retailValue,
    },
  ];

  const movementColumns: TableColumn<StockMovementEntry>[] = [
    {
      key: 'date',
      label: t('reporting.table.date'),
      minWidth: 96,
      render: r => formatDate(r.createdAt),
      sortValue: r => r.createdAt,
    },
    {
      key: 'reason',
      label: t('reporting.table.reason'),
      flex: 1.2,
      minWidth: 110,
      render: r => r.reason.replace(/_/g, ' '),
      sortValue: r => r.reason,
    },
    {
      key: 'sku',
      label: t('reporting.table.sku'),
      minWidth: 88,
      render: r => r.sku || r.productId.slice(0, 8),
      sortValue: r => r.sku || '',
    },
    {
      key: 'delta',
      label: t('reporting.table.delta'),
      align: 'right',
      minWidth: 64,
      render: r => (r.delta > 0 ? `+${r.delta}` : String(r.delta)),
      sortValue: r => r.delta,
    },
    {
      key: 'after',
      label: t('reporting.table.after'),
      align: 'right',
      minWidth: 64,
      render: r => String(r.quantityAfter),
      sortValue: r => r.quantityAfter,
    },
  ];

  return (
    <View style={styles.container}>
      {report.missingCostCount > 0 && (
        <ReportNoticeBanner
          tone="warning"
          message={t('reporting.inventory.missingCostNotice', { count: report.missingCostCount, pct: report.costCoveragePct })}
        />
      )}

      <ReportKpiGrid>
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.inventory.retailValue')}
          value={fmt(report.totalRetailValue)}
          tone="primary"
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.inventory.costValue')}
          value={report.costCoveragePct > 0 ? fmt(report.totalCostValue) : '—'}
          subtitle={`${report.costCoveragePct}%`}
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.inventory.totalUnits')}
          value={String(report.totalUnits)}
          subtitle={`${report.totalSkus} ${t('reporting.labels.skus')}`}
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.inventory.alerts')}
          value={String(report.outOfStockCount + report.lowStockCount)}
          subtitle={`${report.outOfStockCount} ${t('reporting.labels.oos')} • ${report.lowStockCount} ${t('reporting.labels.low')}`}
          tone={report.outOfStockCount > 0 ? 'error' : report.lowStockCount > 0 ? 'warning' : 'success'}
        />
      </ReportKpiGrid>

      <ReportCard>
        <ReportSectionHeader icon="category" title={t('reporting.inventory.valueByCategory')} />
        <HorizontalBarChart
          items={report.byCategory.map(c => ({
            id: c.category,
            label: c.category,
            value: c.retailValue,
            displayValue: fmt(c.retailValue),
            subtitle: `${c.units} ${t('reporting.labels.unitsShort')} • ${t('reporting.inventory.costValue')}: ${fmt(c.costValue)}`,
          }))}
          emptyLabel={t('reporting.empty.inventory')}
        />
      </ReportCard>

      <ReportCard>
        <ReportSectionHeader
          icon="warning-amber"
          title={t('reporting.inventory.lowAndOos')}
          subtitle={`${t('reporting.inventory.reorderAlerts')}: ${report.reorderAlertCount}`}
        />
        <ReportDataTable
          columns={alertColumns}
          rows={alertRows}
          getRowKey={r => `${r.productId}::${r.variantId ?? 'base'}`}
          emptyLabel={t('reporting.empty.noStockAlerts')}
          defaultSortKey="qty"
          defaultSortDesc={false}
        />
      </ReportCard>

      <ReportCard>
        <ReportSectionHeader icon="swap-vert" title={t('reporting.inventory.movements')} />
        {!report.movementsAvailable ? (
          <ReportNoticeBanner tone="info" message={t('reporting.unavailable.movements')} />
        ) : (
          <View style={styles.movementSection}>
            <HorizontalBarChart
              items={report.movementSummary.map(m => ({
                id: m.reason,
                label: m.reason.replace(/_/g, ' '),
                value: Math.abs(m.netDelta) || m.inUnits + m.outUnits,
                displayValue: m.netDelta > 0 ? `+${m.netDelta}` : String(m.netDelta),
                subtitle: `${m.count} • +${m.inUnits} / -${m.outUnits}`,
                tone: m.netDelta >= 0 ? 'success' : 'error',
              }))}
              emptyLabel={t('reporting.empty.movements')}
            />
            <ReportDataTable
              columns={movementColumns}
              rows={report.recentMovements}
              getRowKey={r => r.id}
              emptyLabel={t('reporting.empty.movements')}
              defaultSortKey="date"
            />
          </View>
        )}
      </ReportCard>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  movementSection: {
    gap: spacing.md,
  },
});
