import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { formatMoney } from '../../../shared/utils/money';
import { spacing } from '../../../shared/utils/theme';
import type { OpenPoRow, PurchasedItemRow, PurchasingTabReport, ReceivedVsOrderedRow } from '../services/reportTypes';
import { HorizontalBarChart, StackedShareBar } from './ReportCharts';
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

interface PurchasingReportTabProps {
  report: PurchasingTabReport;
  currencyCode: string;
}

export const PurchasingReportTab: React.FC<PurchasingReportTabProps> = ({ report, currencyCode }) => {
  const { t } = useTranslate();
  const kpiColumns = useReportKpiColumns();
  const fmt = (value: number) => formatMoney(value, currencyCode);

  if (!report.available) {
    return (
      <ReportEmptyState
        icon="local-shipping"
        title={t('reporting.unavailable.title')}
        message={report.unavailableReason || t('reporting.unavailable.purchasing')}
      />
    );
  }

  const { summary } = report;
  const totalStatusCount = report.statusCounts.reduce((sum, s) => sum + s.count, 0);

  const openPoColumns: TableColumn<OpenPoRow>[] = [
    { key: 'po', label: t('reporting.table.po'), minWidth: 96, render: r => r.poNumber, sortValue: r => r.poNumber },
    {
      key: 'vendor',
      label: t('reporting.table.vendor'),
      flex: 1.5,
      minWidth: 120,
      render: r => r.vendorName,
      sortValue: r => r.vendorName,
    },
    {
      key: 'status',
      label: t('reporting.table.status'),
      minWidth: 100,
      render: r => (r.isOverdue ? `${r.status} (!)` : r.status.replace(/_/g, ' ')),
      sortValue: r => r.status,
    },
    {
      key: 'qty',
      label: t('reporting.table.receivedOrdered'),
      align: 'right',
      minWidth: 88,
      render: r => `${r.receivedQtyTotal}/${r.orderedQtyTotal}`,
      sortValue: r => r.orderedQtyTotal,
    },
    {
      key: 'outstanding',
      label: t('reporting.table.outstanding'),
      align: 'right',
      minWidth: 88,
      render: r => fmt(r.outstandingAmount),
      sortValue: r => r.outstandingAmount,
    },
  ];

  const fulfillmentColumns: TableColumn<ReceivedVsOrderedRow>[] = [
    { key: 'po', label: t('reporting.table.po'), minWidth: 96, render: r => r.poNumber, sortValue: r => r.poNumber },
    {
      key: 'vendor',
      label: t('reporting.table.vendor'),
      flex: 1.5,
      minWidth: 120,
      render: r => r.vendorName,
      sortValue: r => r.vendorName,
    },
    {
      key: 'ordered',
      label: t('reporting.table.ordered'),
      align: 'right',
      minWidth: 72,
      render: r => String(r.orderedQty),
      sortValue: r => r.orderedQty,
    },
    {
      key: 'received',
      label: t('reporting.table.received'),
      align: 'right',
      minWidth: 72,
      render: r => String(r.receivedQty),
      sortValue: r => r.receivedQty,
    },
    {
      key: 'fill',
      label: t('reporting.table.fillRate'),
      align: 'right',
      minWidth: 72,
      render: r => `${r.fillRatePct}%`,
      sortValue: r => r.fillRatePct,
    },
    {
      key: 'value',
      label: t('reporting.table.amount'),
      align: 'right',
      minWidth: 88,
      render: r => fmt(r.orderedValue),
      sortValue: r => r.orderedValue,
    },
  ];

  const itemColumns: TableColumn<PurchasedItemRow>[] = [
    { key: 'name', label: t('reporting.table.product'), flex: 2, minWidth: 140, render: r => r.productName, sortValue: r => r.productName },
    { key: 'sku', label: t('reporting.table.sku'), minWidth: 88, render: r => r.sku || '—', sortValue: r => r.sku || '' },
    {
      key: 'qty',
      label: t('reporting.table.received'),
      align: 'right',
      minWidth: 72,
      render: r => String(r.receivedQty),
      sortValue: r => r.receivedQty,
    },
    {
      key: 'avg',
      label: t('reporting.table.avgCost'),
      align: 'right',
      minWidth: 80,
      render: r => fmt(r.avgUnitCost),
      sortValue: r => r.avgUnitCost,
    },
    {
      key: 'spend',
      label: t('reporting.table.spend'),
      align: 'right',
      minWidth: 88,
      render: r => fmt(r.totalSpend),
      sortValue: r => r.totalSpend,
    },
  ];

  return (
    <View style={styles.container}>
      {summary.overduePOs > 0 && (
        <ReportNoticeBanner tone="warning" message={t('reporting.purchasing.overdueNotice', { count: summary.overduePOs })} />
      )}

      <ReportKpiGrid>
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.purchasing.totalOrdered')}
          value={fmt(summary.totalOrderedAmount)}
          tone="primary"
        />
        <ReportKpiCard columns={kpiColumns} label={t('reporting.purchasing.totalReceived')} value={fmt(summary.totalReceivedAmount)} />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.purchasing.outstandingAP')}
          value={fmt(summary.totalOutstandingAP)}
          subtitle={`${t('reporting.purchasing.paid')}: ${fmt(summary.totalPaidAmount)}`}
          tone={summary.totalOutstandingAP > 0 ? 'warning' : 'success'}
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.purchasing.openPOs')}
          value={String(summary.openPOs)}
          subtitle={`${summary.overduePOs} ${t('reporting.labels.overdue')} • ${summary.totalPOs} ${t('reporting.labels.total')}`}
          tone={summary.overduePOs > 0 ? 'error' : 'default'}
        />
      </ReportKpiGrid>

      {summary.totalPOs === 0 && report.openAndOverduePOs.length === 0 ? (
        <ReportEmptyState
          icon="local-shipping"
          title={t('reporting.empty.purchasingTitle')}
          message={t('reporting.empty.purchasingMessage')}
        />
      ) : (
        <>
          <ReportCard>
            <ReportSectionHeader icon="timeline" title={t('reporting.purchasing.pipeline')} />
            <StackedShareBar
              segments={report.statusCounts.map(s => ({
                id: s.status,
                label: s.status.replace(/_/g, ' '),
                value: s.count,
                displayValue: String(s.count),
                percent: totalStatusCount > 0 ? Math.round((s.count / totalStatusCount) * 1000) / 10 : 0,
              }))}
              emptyLabel={t('reporting.empty.purchasingMessage')}
            />
          </ReportCard>

          <ReportCard>
            <ReportSectionHeader icon="storefront" title={t('reporting.purchasing.spendByVendor')} />
            <HorizontalBarChart
              items={report.spendByVendor.map(v => ({
                id: v.vendorId,
                label: v.vendorName,
                value: v.totalOrdered,
                displayValue: fmt(v.totalOrdered),
                subtitle: `${v.poCount} PO • ${t('reporting.table.outstanding')}: ${fmt(v.outstandingBalance)}`,
              }))}
              emptyLabel={t('reporting.empty.vendors')}
            />
          </ReportCard>

          <ReportCard>
            <ReportSectionHeader icon="pending-actions" title={t('reporting.purchasing.openAndOverdue')} />
            <ReportDataTable
              columns={openPoColumns}
              rows={report.openAndOverduePOs}
              getRowKey={r => r.poId}
              emptyLabel={t('reporting.empty.noOpenPOs')}
              defaultSortKey="outstanding"
            />
          </ReportCard>

          <ReportCard>
            <ReportSectionHeader icon="fact-check" title={t('reporting.purchasing.receivedVsOrdered')} />
            <ReportDataTable
              columns={fulfillmentColumns}
              rows={report.receivedVsOrdered}
              getRowKey={r => `fill::${r.poId}`}
              emptyLabel={t('reporting.empty.purchasingMessage')}
              defaultSortKey="fill"
              defaultSortDesc={false}
            />
          </ReportCard>

          <ReportCard>
            <ReportSectionHeader icon="inventory" title={t('reporting.purchasing.topItems')} />
            <ReportDataTable
              columns={itemColumns}
              rows={report.topPurchasedItems}
              getRowKey={r => `${r.productId}::${r.variantId ?? 'base'}`}
              emptyLabel={t('reporting.empty.purchasingMessage')}
              defaultSortKey="spend"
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
