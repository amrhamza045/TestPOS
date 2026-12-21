import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { formatMoney } from '../../../shared/utils/money';
import { Button } from '../../../shared/components/Button';
import type { VendorReturnRow, VendorReturnItemRow } from '../repositories/ProcurementRepository';

interface VendorReturnDetailViewProps {
  vendorReturn: VendorReturnRow;
  items: VendorReturnItemRow[];
  vendorName: string;
  currencyCode: string;
  isProcessing: boolean;
  onBack: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export const VendorReturnDetailView: React.FC<VendorReturnDetailViewProps> = ({
  vendorReturn,
  items,
  vendorName,
  currencyCode,
  isProcessing,
  onBack,
  onConfirm,
  onCancel,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const statusColor =
    vendorReturn.status === 'confirmed' ? colors.success : vendorReturn.status === 'cancelled' ? colors.error : colors.warning;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.background },
        header: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        title: {
          fontSize: typography.fontSize.lg,
          fontWeight: '700',
          color: colors.textPrimary,
          flex: 1,
          textAlign: 'center',
        },
        spacer: { width: 24 },
        content: { flex: 1, padding: spacing.md },
        detailCard: {
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.md,
          marginBottom: spacing.md,
          ...elevation.low,
        },
        detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
        detailLabel: { fontSize: typography.fontSize.sm, color: colors.textSecondary, fontWeight: '600' },
        detailValue: { fontSize: typography.fontSize.sm, color: colors.textPrimary, flex: 1, textAlign: 'right' },
        statusBadge: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2, borderRadius: borderRadius.sm, borderWidth: 1 },
        statusText: { fontSize: typography.fontSize.xs, fontWeight: '600' },
        sectionTitle: {
          fontSize: typography.fontSize.md,
          fontWeight: '700',
          color: colors.textPrimary,
          marginBottom: spacing.sm,
        },
        itemCard: {
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          marginBottom: spacing.xs,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: colors.border,
        },
        itemInfo: { flex: 1, paddingRight: spacing.sm },
        itemName: { fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textPrimary },
        itemReason: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginTop: spacing.xs / 2 },
        itemRight: { alignItems: 'flex-end' },
        itemQty: { fontSize: typography.fontSize.sm, color: colors.textSecondary, fontWeight: '600' },
        itemCredit: { fontSize: typography.fontSize.sm, color: colors.textPrimary, fontWeight: '700' },
        actions: {
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          gap: spacing.sm,
        },
      }),
    [colors]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel={t('purchases.common.back')}>
          <MaterialIcons name="arrow-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>{vendorReturn.debit_note_number || t('purchases.returns.detailTitle')}</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.detailCard}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{t('purchases.vendors.label')}</Text>
            <Text style={styles.detailValue}>{vendorName}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{t('purchases.common.status')}</Text>
            <View style={[styles.statusBadge, { borderColor: statusColor }]}>
              <Text style={[styles.statusText, { color: statusColor }]}>{t(`purchases.returns.status.${vendorReturn.status}`)}</Text>
            </View>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{t('purchases.returns.totalCredit')}</Text>
            <Text style={styles.detailValue}>{formatMoney(vendorReturn.total_credit ?? 0, currencyCode)}</Text>
          </View>
          {vendorReturn.notes ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{t('purchases.common.notes')}</Text>
              <Text style={styles.detailValue}>{vendorReturn.notes}</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.sectionTitle}>{t('purchases.detail.lineItemsTitle')}</Text>
        {items.map(item => (
          <View key={item.id} style={styles.itemCard}>
            <View style={styles.itemInfo}>
              <Text style={styles.itemName}>{item.product_name}</Text>
              {item.reason ? <Text style={styles.itemReason}>{item.reason}</Text> : null}
            </View>
            <View style={styles.itemRight}>
              <Text style={styles.itemQty}>{t('purchases.returns.qtyValue', { qty: item.return_qty })}</Text>
              <Text style={styles.itemCredit}>{formatMoney(item.line_credit ?? 0, currencyCode)}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      {vendorReturn.status === 'pending' && (
        <View style={styles.actions}>
          <Button
            title={t('purchases.returns.confirmAction')}
            variant="success"
            onPress={onConfirm}
            loading={isProcessing}
            disabled={isProcessing}
          />
          <Button title={t('purchases.common.cancel')} variant="outline" onPress={onCancel} disabled={isProcessing} />
        </View>
      )}
    </View>
  );
};
