import { reportMethodLabel } from '../services/salesReportAggregator';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { useDateTimeFormat } from '../../../shared/hooks/useDateTimeFormat';
import { formatMoney } from '../../../shared/utils/money';
import { spacing } from '../../../shared/utils/theme';
import type {
  CashierPerformance,
  DiscountCodeBreakdownRow,
  FinanceOpsTabReport,
  PaymentBreakdown,
  ShiftSummaryRow,
  TaxRateBreakdownRow,
  ZReportSummaryRow,
} from '../services/reportTypes';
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

interface FinanceOpsReportTabProps {
  report: FinanceOpsTabReport;
  currencyCode: string;
}

export const FinanceOpsReportTab: React.FC<FinanceOpsReportTabProps> = ({ report, currencyCode }) => {
  const { t } = useTranslate();
  const { formatDate } = useDateTimeFormat();
  const kpiColumns = useReportKpiColumns();
  const fmt = (value: number) => formatMoney(value, currencyCode);

  if (!report.available) {
    return (
      <ReportEmptyState
        icon="account-balance-wallet"
        title={t('reporting.unavailable.title')}
        message={report.unavailableReason || t('reporting.unavailable.finance')}
      />
    );
  }

  const { profit, returnsAndExchanges: re, discounts, shifts } = report;

  const paymentColumns: TableColumn<PaymentBreakdown>[] = [
    {
      key: 'method',
      label: t('reporting.table.method'),
      flex: 1.4,
      minWidth: 110,
      render: r => reportMethodLabel(r.method),
      sortValue: r => r.method,
    },
    {
      key: 'count',
      label: t('reporting.table.count'),
      align: 'right',
      minWidth: 64,
      render: r => String(r.count),
      sortValue: r => r.count,
    },
    { key: 'gross', label: t('reporting.table.gross'), align: 'right', minWidth: 88, render: r => fmt(r.total), sortValue: r => r.total },
    {
      key: 'refunded',
      label: t('reporting.table.refunded'),
      align: 'right',
      minWidth: 88,
      render: r => fmt(r.refundedTotal ?? 0),
      sortValue: r => r.refundedTotal ?? 0,
    },
    {
      key: 'net',
      label: t('reporting.table.net'),
      align: 'right',
      minWidth: 88,
      render: r => fmt(r.netTotal ?? r.total),
      sortValue: r => r.netTotal ?? r.total,
    },
    {
      key: 'share',
      label: t('reporting.table.share'),
      align: 'right',
      minWidth: 64,
      render: r => `${r.percentage}%`,
      sortValue: r => r.percentage,
    },
  ];

  const taxColumns: TableColumn<TaxRateBreakdownRow>[] = [
    { key: 'rate', label: t('reporting.table.taxRate'), flex: 1.2, minWidth: 100, render: r => r.label, sortValue: r => r.taxRate },
    {
      key: 'items',
      label: t('reporting.table.units'),
      align: 'right',
      minWidth: 64,
      render: r => String(r.itemCount),
      sortValue: r => r.itemCount,
    },
    {
      key: 'taxable',
      label: t('reporting.table.taxableSales'),
      align: 'right',
      minWidth: 96,
      render: r => fmt(r.taxableSales),
      sortValue: r => r.taxableSales,
    },
    {
      key: 'tax',
      label: t('reporting.table.taxCollected'),
      align: 'right',
      minWidth: 96,
      render: r => fmt(r.taxCollected),
      sortValue: r => r.taxCollected,
    },
  ];

  const cashierColumns: TableColumn<CashierPerformance>[] = [
    {
      key: 'name',
      label: t('reporting.table.cashier'),
      flex: 1.5,
      minWidth: 120,
      render: r => r.cashierName,
      sortValue: r => r.cashierName,
    },
    {
      key: 'orders',
      label: t('reporting.table.orders'),
      align: 'right',
      minWidth: 64,
      render: r => String(r.orderCount),
      sortValue: r => r.orderCount,
    },
    {
      key: 'sales',
      label: t('reporting.table.sales'),
      align: 'right',
      minWidth: 88,
      render: r => fmt(r.totalSales),
      sortValue: r => r.totalSales,
    },
    {
      key: 'discounts',
      label: t('reporting.table.discounts'),
      align: 'right',
      minWidth: 80,
      render: r => fmt(r.discountTotal ?? 0),
      sortValue: r => r.discountTotal ?? 0,
    },
    {
      key: 'refunds',
      label: t('reporting.table.refunded'),
      align: 'right',
      minWidth: 80,
      render: r => fmt(r.refundTotal ?? 0),
      sortValue: r => r.refundTotal ?? 0,
    },
    {
      key: 'aov',
      label: t('reporting.table.aov'),
      align: 'right',
      minWidth: 80,
      render: r => fmt(r.averageOrderValue),
      sortValue: r => r.averageOrderValue,
    },
  ];

  const discountColumns: TableColumn<DiscountCodeBreakdownRow>[] = [
    { key: 'code', label: t('reporting.table.code'), flex: 1.5, minWidth: 110, render: r => r.code, sortValue: r => r.code },
    {
      key: 'orders',
      label: t('reporting.table.orders'),
      align: 'right',
      minWidth: 64,
      render: r => String(r.orderCount),
      sortValue: r => r.orderCount,
    },
    {
      key: 'discount',
      label: t('reporting.table.discounts'),
      align: 'right',
      minWidth: 88,
      render: r => fmt(r.discountTotal),
      sortValue: r => r.discountTotal,
    },
    {
      key: 'share',
      label: t('reporting.table.share'),
      align: 'right',
      minWidth: 64,
      render: r => `${r.sharePct}%`,
      sortValue: r => r.sharePct,
    },
  ];

  const shiftColumns: TableColumn<ShiftSummaryRow>[] = [
    {
      key: 'start',
      label: t('reporting.table.date'),
      minWidth: 100,
      render: r => formatDate(r.startTime),
      sortValue: r => r.startTime,
    },
    {
      key: 'cashier',
      label: t('reporting.table.cashier'),
      flex: 1.3,
      minWidth: 100,
      render: r => r.cashierName,
      sortValue: r => r.cashierName,
    },
    {
      key: 'open',
      label: t('reporting.table.openingCash'),
      align: 'right',
      minWidth: 84,
      render: r => fmt(r.openingCash),
      sortValue: r => r.openingCash,
    },
    {
      key: 'close',
      label: t('reporting.table.closingCash'),
      align: 'right',
      minWidth: 84,
      render: r => (r.closingCash !== null ? fmt(r.closingCash) : '—'),
      sortValue: r => r.closingCash ?? -1,
    },
    {
      key: 'var',
      label: t('reporting.table.variance'),
      align: 'right',
      minWidth: 84,
      render: r => (r.variance !== null ? fmt(r.variance) : '—'),
      sortValue: r => r.variance ?? 0,
    },
    { key: 'status', label: t('reporting.table.status'), minWidth: 72, render: r => r.status, sortValue: r => r.status },
  ];

  const zColumns: TableColumn<ZReportSummaryRow>[] = [
    { key: 'number', label: t('reporting.table.zNumber'), minWidth: 110, render: r => r.number, sortValue: r => r.number },
    {
      key: 'date',
      label: t('reporting.table.date'),
      minWidth: 100,
      render: r => formatDate(r.createdAt),
      sortValue: r => r.createdAt,
    },
    {
      key: 'orders',
      label: t('reporting.table.orders'),
      align: 'right',
      minWidth: 64,
      render: r => (r.orderCount !== null ? String(r.orderCount) : '—'),
      sortValue: r => r.orderCount ?? -1,
    },
    {
      key: 'gross',
      label: t('reporting.table.gross'),
      align: 'right',
      minWidth: 88,
      render: r => (r.grossTotal !== null ? fmt(r.grossTotal) : '—'),
      sortValue: r => r.grossTotal ?? -1,
    },
  ];

  return (
    <View style={styles.container}>
      {report.notice ? <ReportNoticeBanner message={report.notice} tone="info" /> : null}
      {!profit.isComplete && profit.totalUnits > 0 && (
        <ReportNoticeBanner
          tone="warning"
          message={t('reporting.finance.partialCostNotice', {
            withCost: profit.unitsWithCost,
            total: profit.totalUnits,
            pct: profit.costCoveragePct,
          })}
        />
      )}
      {report.estimatedTaxOrderCount > 0 && (
        <ReportNoticeBanner tone="warning" message={t('reporting.finance.estimatedTaxNotice', { count: report.estimatedTaxOrderCount })} />
      )}

      {/* Profit & Margin / COGS */}
      <ReportKpiGrid>
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.finance.revenueExTax')}
          value={fmt(profit.netRevenueExTax)}
          tone="primary"
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.finance.cogs')}
          value={profit.unitsWithCost > 0 ? fmt(profit.cogs) : '—'}
          subtitle={`${profit.costCoveragePct}%`}
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.finance.grossProfit')}
          value={profit.unitsWithCost > 0 ? fmt(profit.grossProfit) : '—'}
          tone={profit.unitsWithCost > 0 ? (profit.grossProfit >= 0 ? 'success' : 'error') : 'default'}
        />
        <ReportKpiCard
          columns={kpiColumns}
          label={t('reporting.finance.grossMargin')}
          value={profit.grossMarginPct !== null ? `${profit.grossMarginPct}%` : '—'}
          subtitle={profit.costSourceNote !== 'none' ? profit.costSourceNote : undefined}
        />
      </ReportKpiGrid>

      {/* Payments & Tax */}
      <ReportCard>
        <ReportSectionHeader icon="payments" title={t('reporting.finance.paymentsTitle')} />
        <ReportDataTable
          columns={paymentColumns}
          rows={report.paymentBreakdown}
          getRowKey={r => r.method}
          emptyLabel={t('reporting.empty.payments')}
          defaultSortKey="gross"
        />
      </ReportCard>

      <ReportCard>
        <ReportSectionHeader
          icon="receipt-long"
          title={t('reporting.finance.taxTitle')}
          subtitle={`${t('reporting.kpi.tax')}: ${fmt(report.totalTaxCollected)}`}
        />
        <ReportDataTable
          columns={taxColumns}
          rows={report.taxBreakdown}
          getRowKey={r => String(r.taxRate)}
          emptyLabel={t('reporting.empty.tax')}
          defaultSortKey="tax"
        />
      </ReportCard>

      {/* Staff / Cashier Performance */}
      <ReportCard>
        <ReportSectionHeader icon="groups" title={t('reporting.finance.cashiersTitle')} />
        <ReportDataTable
          columns={cashierColumns}
          rows={report.cashierPerformance}
          getRowKey={r => r.cashierId}
          emptyLabel={t('reporting.empty.cashiers')}
          defaultSortKey="sales"
        />
      </ReportCard>

      {/* Returns, Exchanges & Discounts */}
      <ReportCard>
        <ReportSectionHeader
          icon="assignment-return"
          title={t('reporting.finance.returnsTitle')}
          subtitle={`${t('reporting.finance.exchangeSummary', {
            count: re.exchangeCount,
            replacement: fmt(re.exchangeReplacementValue),
            net: fmt(re.exchangeNetTopUp),
          })}`}
        />
        <HorizontalBarChart
          items={re.reasons.map(r => ({
            id: r.reason,
            label: r.reason,
            value: r.amount,
            displayValue: fmt(r.amount),
            subtitle: `${r.count} • ${r.quantity} ${t('reporting.labels.unitsShort')}`,
            tone: 'error',
          }))}
          emptyLabel={t('reporting.empty.returns')}
        />
      </ReportCard>

      <ReportCard>
        <ReportSectionHeader
          icon="local-offer"
          title={t('reporting.finance.discountsTitle')}
          subtitle={`${discounts.discountedOrderCount} ${t('reporting.labels.ordersShort')} • ${discounts.effectiveDiscountPct}%`}
        />
        <ReportDataTable
          columns={discountColumns}
          rows={discounts.byCode}
          getRowKey={r => r.code}
          emptyLabel={t('reporting.empty.discounts')}
          defaultSortKey="discount"
        />
      </ReportCard>

      {/* Shifts & Cash Drawer + Z-Reports */}
      <ReportCard>
        <ReportSectionHeader icon="point-of-sale" title={t('reporting.finance.shiftsTitle')} />
        {!shifts.shiftsAvailable ? (
          <ReportNoticeBanner tone="info" message={t('reporting.unavailable.shifts')} />
        ) : (
          <ReportDataTable
            columns={shiftColumns}
            rows={shifts.shifts}
            getRowKey={r => r.id}
            emptyLabel={t('reporting.empty.shifts')}
            defaultSortKey="start"
          />
        )}
      </ReportCard>

      {shifts.zReportsAvailable && shifts.zReports.length > 0 && (
        <ReportCard>
          <ReportSectionHeader icon="verified" title={t('reporting.finance.zReportsTitle')} />
          <ReportDataTable
            columns={zColumns}
            rows={shifts.zReports}
            getRowKey={r => r.id}
            emptyLabel={t('reporting.empty.shifts')}
            defaultSortKey="date"
          />
        </ReportCard>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
});
