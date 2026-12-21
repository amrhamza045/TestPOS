import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { Button } from '../../../shared/components/Button';
import type { TransferOrderRow, TransferOrderItemRow } from '../repositories/ProcurementRepository';

interface TransferOrderDetailViewProps {
  transfer: TransferOrderRow;
  items: TransferOrderItemRow[];
  isProcessing: boolean;
  onBack: () => void;
  onDispatch: () => void;
  onReceive: () => void;
  onCancel: () => void;
}

export const TransferOrderDetailView: React.FC<TransferOrderDetailViewProps> = ({
  transfer,
  items,
  isProcessing,
  onBack,
  onDispatch,
  onReceive,
  onCancel,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const statusColor =
    transfer.status === 'received'
      ? colors.success
      : transfer.status === 'cancelled'
        ? colors.error
        : transfer.status === 'in_transit'
          ? colors.info
          : colors.textSecondary;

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
        itemName: { fontSize: typography.fontSize.sm, color: colors.textPrimary, flex: 1 },
        itemQty: { fontSize: typography.fontSize.sm, color: colors.textSecondary, fontWeight: '600' },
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
        <Text style={styles.title}>{t('purchases.transfers.detailTitle')}</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.content}>
        <View style={styles.detailCard}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{t('purchases.transfers.fromLabel')}</Text>
            <Text style={styles.detailValue}>{transfer.from_location}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{t('purchases.transfers.toLabel')}</Text>
            <Text style={styles.detailValue}>{transfer.to_location}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{t('purchases.common.status')}</Text>
            <View style={[styles.statusBadge, { borderColor: statusColor }]}>
              <Text style={[styles.statusText, { color: statusColor }]}>{t(`purchases.transfers.status.${transfer.status}`)}</Text>
            </View>
          </View>
          {transfer.notes ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{t('purchases.common.notes')}</Text>
              <Text style={styles.detailValue}>{transfer.notes}</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.sectionTitle}>{t('purchases.detail.lineItemsTitle')}</Text>
        {items.map(item => (
          <View key={item.id} style={styles.itemCard}>
            <Text style={styles.itemName}>{item.product_name}</Text>
            <Text style={styles.itemQty}>{t('purchases.returns.qtyValue', { qty: item.transfer_qty })}</Text>
          </View>
        ))}
      </ScrollView>

      {(transfer.status === 'draft' || transfer.status === 'in_transit') && (
        <View style={styles.actions}>
          {transfer.status === 'draft' && (
            <>
              <Button
                title={t('purchases.transfers.dispatch')}
                variant="primary"
                onPress={onDispatch}
                loading={isProcessing}
                disabled={isProcessing}
              />
              <Button title={t('purchases.common.cancel')} variant="outline" onPress={onCancel} disabled={isProcessing} />
            </>
          )}
          {transfer.status === 'in_transit' && (
            <Button
              title={t('purchases.transfers.receive')}
              variant="success"
              onPress={onReceive}
              loading={isProcessing}
              disabled={isProcessing}
            />
          )}
        </View>
      )}
    </View>
  );
};
