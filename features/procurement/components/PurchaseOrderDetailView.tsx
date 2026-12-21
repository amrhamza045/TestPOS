/**
 * Full PO detail view: metadata, overdue & sync-pending banners, line progress,
 * financials, AP payment ledger, and lifecycle/export actions.
 */

import React, { useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { formatMoney, subtractMoney } from '../../../shared/utils/money';
import { Button } from '../../../shared/components/Button';
import type { PurchaseOrderItemRow, PurchaseOrderRow, PurchasePaymentRow } from '../repositories/ProcurementRepository';
import { computePOProgressPct, formatPODisplayNumber, isPOOverdue } from '../utils/purchasePricing';

interface PurchaseOrderDetailViewProps {
  po: PurchaseOrderRow;
  items: ReadonlyArray<PurchaseOrderItemRow>;
  payments: ReadonlyArray<PurchasePaymentRow>;
  vendorName: string;
  currencyCode: string;
  platformSyncPending?: boolean;
  onBack: () => void;
  onEditDraft: () => void;
  onSubmit: () => void;
  onReceive: () => void;
  onCancelPO: () => void;
  onRecordPayment: () => void;
  onExportCsv: () => void;
}

export const PurchaseOrderDetailView: React.FC<PurchaseOrderDetailViewProps> = ({
  po,
  items,
  payments,
  vendorName,
  currencyCode,
  platformSyncPending = false,
  onBack,
  onEditDraft,
  onSubmit,
  onReceive,
  onCancelPO,
  onRecordPayment,
  onExportCsv,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const effectiveCurrency = po.currency || currencyCode;
  const overdue = isPOOverdue(po);
  const progressPct = computePOProgressPct(items);
  const outstanding = Math.max(0, subtractMoney(po.total_amount ?? 0, po.paid_amount ?? 0));

  const statusColor =
    po.status === 'received'
      ? colors.success
      : po.status === 'cancelled'
        ? colors.error
        : po.status === 'partially_received'
          ? colors.warning
          : po.status === 'ordered'
            ? colors.info
            : colors.textSecondary;

  const paymentColor =
    po.payment_status === 'paid' ? colors.success : po.payment_status === 'partial' ? colors.warning : colors.textSecondary;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.background },
        header: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        headerInfo: { flex: 1 },
        title: { fontSize: typography.fontSize.lg, fontWeight: '700', color: colors.textPrimary },
        subtitle: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
        scroll: { padding: spacing.md, paddingBottom: spacing.xl },
        badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.md },
        badge: {
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs / 2,
          borderRadius: borderRadius.sm,
          borderWidth: 1,
        },
        badgeText: { fontSize: typography.fontSize.xs, fontWeight: '600' },
        warningBanner: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.warning,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          marginBottom: spacing.md,
        },
        warningText: { flex: 1, fontSize: typography.fontSize.xs, color: colors.warning },
        card: {
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.md,
          marginBottom: spacing.md,
          ...elevation.low,
        },
        progressTrack: {
          height: 8,
          borderRadius: borderRadius.round,
          backgroundColor: colors.background,
          overflow: 'hidden',
          marginTop: spacing.xs,
        },
        progressFill: {
          height: '100%',
          backgroundColor: colors.success,
        },
        metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.xs },
        metaLabel: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
        metaValue: { fontSize: typography.fontSize.sm, color: colors.textPrimary, fontWeight: '500' },
        sectionTitle: {
          fontSize: typography.fontSize.md,
          fontWeight: '700',
          color: colors.textPrimary,
          marginBottom: spacing.sm,
        },
        lineRow: {
          backgroundColor: colors.surface,
          borderRadius: borderRadius.sm,
          padding: spacing.sm,
          marginBottom: spacing.xs,
          borderWidth: 1,
          borderColor: colors.border,
        },
        lineTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
        itemName: { flex: 1, fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textPrimary },
        itemTotal: { fontSize: typography.fontSize.sm, fontWeight: '700', color: colors.textPrimary },
        itemMeta: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginTop: spacing.xs / 2 },
        grandTotalRow: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: spacing.sm,
          marginTop: spacing.xs,
        },
        grandTotalLabel: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary },
        grandTotalValue: { fontSize: typography.fontSize.lg, fontWeight: '700', color: colors.primary },
        paymentHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
        paymentRow: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          paddingVertical: spacing.xs,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        emptyText: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
        actionsWrap: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.sm,
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        },
        actionBtn: { flexGrow: 1, minWidth: 120 },
      }),
    [colors]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel={t('purchases.common.back')}>
          <MaterialIcons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={styles.title}>{formatPODisplayNumber(po)}</Text>
          <Text style={styles.subtitle}>{vendorName}</Text>
        </View>
        <TouchableOpacity onPress={onExportCsv} accessibilityRole="button" accessibilityLabel={t('purchases.export.csv')}>
          <MaterialIcons name="download" size={22} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.badgesRow}>
          <View style={[styles.badge, { borderColor: statusColor, backgroundColor: colors.surface }]}>
            <Text style={[styles.badgeText, { color: statusColor }]}>{t(`purchases.status.${po.status}`)}</Text>
          </View>
          <View style={[styles.badge, { borderColor: paymentColor, backgroundColor: colors.surface }]}>
            <Text style={[styles.badgeText, { color: paymentColor }]}>{t(`purchases.payment.status.${po.payment_status}`)}</Text>
          </View>
          {po.order_type === 'quick_purchase' && (
            <View style={[styles.badge, { borderColor: colors.primary, backgroundColor: colors.primaryLight }]}>
              <Text style={[styles.badgeText, { color: colors.primary }]}>{t('purchases.orders.quickBadge')}</Text>
            </View>
          )}
          {overdue && (
            <View style={[styles.badge, { borderColor: colors.error, backgroundColor: colors.surface }]}>
              <Text style={[styles.badgeText, { color: colors.error }]}>{t('purchases.status.overdue')}</Text>
            </View>
          )}
        </View>

        {platformSyncPending && (
          <View style={styles.warningBanner}>
            <MaterialIcons name="sync-problem" size={18} color={colors.warning} />
            <Text style={styles.warningText}>{t('purchases.receive.syncPendingWarning')}</Text>
          </View>
        )}

        <View style={styles.card}>
          {po.supplier_invoice_no ? (
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>{t('purchases.form.invoiceNoLabel')}</Text>
              <Text style={styles.metaValue}>{po.supplier_invoice_no}</Text>
            </View>
          ) : null}
          {po.expected_date ? (
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>{t('purchases.form.expectedDateLabel')}</Text>
              <Text style={styles.metaValue}>{new Date(po.expected_date).toLocaleDateString()}</Text>
            </View>
          ) : null}
          {po.due_date ? (
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>{t('purchases.form.dueDateLabel')}</Text>
              <Text style={styles.metaValue}>{new Date(po.due_date).toLocaleDateString()}</Text>
            </View>
          ) : null}
          {po.notes ? (
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>{t('purchases.common.notes')}</Text>
              <Text style={styles.metaValue}>{po.notes}</Text>
            </View>
          ) : null}
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('purchases.detail.receiveProgress')}</Text>
            <Text style={styles.metaValue}>{progressPct}%</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
          </View>
        </View>

        <Text style={styles.sectionTitle}>{t('purchases.detail.lineItemsTitle')}</Text>
        {items.map(item => (
          <View key={item.id} style={styles.lineRow}>
            <View style={styles.lineTop}>
              <Text style={styles.itemName}>
                {item.product_name}
                {item.option_summary ? ` · ${item.option_summary}` : ''}
              </Text>
              <Text style={styles.itemTotal}>{formatMoney(item.line_total ?? item.unit_cost * item.ordered_qty, effectiveCurrency)}</Text>
            </View>
            <Text style={styles.itemMeta}>
              {t('purchases.detail.lineQtySummary', {
                ordered: item.ordered_qty,
                received: item.received_qty,
                cost: formatMoney(item.unit_cost, effectiveCurrency),
              })}
              {item.rejected_qty > 0 ? ` · ${t('purchases.detail.rejectedCount', { qty: item.rejected_qty })}` : ''}
            </Text>
            {item.landed_unit_cost !== null && item.landed_unit_cost !== item.unit_cost ? (
              <Text style={styles.itemMeta}>
                {t('purchases.form.landedCost', { cost: formatMoney(item.landed_unit_cost, effectiveCurrency) })}
              </Text>
            ) : null}
          </View>
        ))}

        <View style={styles.card}>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('purchases.financials.subtotal')}</Text>
            <Text style={styles.metaValue}>{formatMoney(po.subtotal ?? 0, effectiveCurrency)}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('purchases.financials.discount')}</Text>
            <Text style={styles.metaValue}>-{formatMoney(po.discount_amount ?? 0, effectiveCurrency)}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('purchases.financials.tax')}</Text>
            <Text style={styles.metaValue}>{formatMoney(po.tax_amount ?? 0, effectiveCurrency)}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('purchases.financials.shipping')}</Text>
            <Text style={styles.metaValue}>{formatMoney(po.shipping_cost ?? 0, effectiveCurrency)}</Text>
          </View>
          <View style={styles.grandTotalRow}>
            <Text style={styles.grandTotalLabel}>{t('purchases.financials.total')}</Text>
            <Text style={styles.grandTotalValue}>{formatMoney(po.total_amount ?? 0, effectiveCurrency)}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('purchases.payment.paid')}</Text>
            <Text style={styles.metaValue}>{formatMoney(po.paid_amount ?? 0, effectiveCurrency)}</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>{t('purchases.payment.outstanding')}</Text>
            <Text style={[styles.metaValue, outstanding > 0 && { color: colors.warning }]}>
              {formatMoney(outstanding, effectiveCurrency)}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.paymentHeader}>
            <Text style={styles.sectionTitle}>{t('purchases.payment.historyTitle')}</Text>
            {po.status !== 'cancelled' && outstanding > 0 && (
              <Button title={t('purchases.payment.recordAction')} variant="outline" size="sm" onPress={onRecordPayment} />
            )}
          </View>
          {payments.length === 0 ? (
            <Text style={styles.emptyText}>{t('purchases.payment.noPayments')}</Text>
          ) : (
            payments.map(pmt => (
              <View key={pmt.id} style={styles.paymentRow}>
                <View>
                  <Text style={styles.metaValue}>{t(`purchases.payment.methods.${pmt.method}`)}</Text>
                  <Text style={styles.itemMeta}>
                    {new Date(pmt.paid_at).toLocaleDateString()}
                    {pmt.reference ? ` · ${pmt.reference}` : ''}
                  </Text>
                </View>
                <Text style={styles.itemTotal}>{formatMoney(pmt.amount, effectiveCurrency)}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <View style={styles.actionsWrap}>
        {po.status === 'draft' && (
          <>
            <Button title={t('purchases.common.edit')} variant="outline" onPress={onEditDraft} style={styles.actionBtn} />
            <Button title={t('purchases.detail.submit')} variant="primary" onPress={onSubmit} style={styles.actionBtn} />
            <Button title={t('purchases.detail.cancelPO')} variant="outline" onPress={onCancelPO} style={styles.actionBtn} />
          </>
        )}
        {(po.status === 'ordered' || po.status === 'partially_received') && (
          <>
            <Button title={t('purchases.detail.receiveGoods')} variant="primary" onPress={onReceive} style={styles.actionBtn} />
            {po.status === 'ordered' && (
              <Button title={t('purchases.detail.cancelPO')} variant="outline" onPress={onCancelPO} style={styles.actionBtn} />
            )}
          </>
        )}
      </View>
    </View>
  );
};
