/**
 * Goods receiving view supporting partial receipt, damaged/rejected quantities,
 * and optional actual unit cost override (feeds WAC costing).
 */

import React, { useMemo } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography } from '../../../shared/utils/theme';
import { formatMoney } from '../../../shared/utils/money';
import { Button } from '../../../shared/components/Button';
import type { PurchaseOrderItemRow, PurchaseOrderRow } from '../repositories/ProcurementRepository';
import { formatPODisplayNumber } from '../utils/purchasePricing';

export interface ReceiveEntryState {
  receiveNow: string;
  rejectedQty: string;
  actualUnitCost: string;
}

interface PurchaseOrderReceiveViewProps {
  po: PurchaseOrderRow;
  items: ReadonlyArray<PurchaseOrderItemRow>;
  vendorName: string;
  currencyCode: string;
  entries: Record<string, ReceiveEntryState>;
  isSaving: boolean;
  onEntryChange: (itemId: string, patch: Partial<ReceiveEntryState>) => void;
  onBack: () => void;
  onConfirm: () => void;
}

export const PurchaseOrderReceiveView: React.FC<PurchaseOrderReceiveViewProps> = ({
  po,
  items,
  vendorName,
  currencyCode,
  entries,
  isSaving,
  onEntryChange,
  onBack,
  onConfirm,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const effectiveCurrency = po.currency || currencyCode;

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
        row: {
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          marginBottom: spacing.sm,
          borderWidth: 1,
          borderColor: colors.border,
        },
        itemName: { fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textPrimary },
        itemMeta: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginTop: spacing.xs / 2, marginBottom: spacing.sm },
        inputsRow: { flexDirection: 'row', gap: spacing.sm },
        inputCol: { flex: 1 },
        inputLabel: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginBottom: spacing.xs / 2 },
        input: {
          backgroundColor: colors.inputBackground,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.sm,
          padding: spacing.xs,
          textAlign: 'center',
          fontSize: typography.fontSize.md,
          color: colors.textPrimary,
        },
        footer: {
          flexDirection: 'row',
          gap: spacing.sm,
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        },
        btn: { flex: 1 },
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
          <Text style={styles.title}>{t('purchases.receive.title')}</Text>
          <Text style={styles.subtitle}>
            {formatPODisplayNumber(po)} · {vendorName}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {items.map(item => {
          const remaining = Math.max(0, item.ordered_qty - item.received_qty);
          const entry = entries[item.id] ?? { receiveNow: '0', rejectedQty: '0', actualUnitCost: '' };
          return (
            <View key={item.id} style={styles.row}>
              <Text style={styles.itemName}>
                {item.product_name}
                {item.option_summary ? ` · ${item.option_summary}` : ''}
              </Text>
              <Text style={styles.itemMeta}>
                {t('purchases.receive.lineRemaining', {
                  ordered: item.ordered_qty,
                  received: item.received_qty,
                  remaining,
                  cost: formatMoney(item.unit_cost, effectiveCurrency),
                })}
              </Text>
              <View style={styles.inputsRow}>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>{t('purchases.receive.acceptQty')}</Text>
                  <TextInput
                    style={styles.input}
                    value={entry.receiveNow}
                    onChangeText={v => onEntryChange(item.id, { receiveNow: v })}
                    keyboardType="number-pad"
                    selectTextOnFocus
                  />
                </View>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>{t('purchases.receive.rejectedQty')}</Text>
                  <TextInput
                    style={styles.input}
                    value={entry.rejectedQty}
                    onChangeText={v => onEntryChange(item.id, { rejectedQty: v })}
                    keyboardType="number-pad"
                    selectTextOnFocus
                  />
                </View>
                <View style={styles.inputCol}>
                  <Text style={styles.inputLabel}>{t('purchases.receive.actualCost')}</Text>
                  <TextInput
                    style={styles.input}
                    value={entry.actualUnitCost}
                    onChangeText={v => onEntryChange(item.id, { actualUnitCost: v })}
                    keyboardType="decimal-pad"
                    placeholder={String(item.unit_cost)}
                    placeholderTextColor={colors.textHint}
                  />
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <View style={styles.footer}>
        <Button title={t('purchases.common.back')} variant="outline" onPress={onBack} style={styles.btn} disabled={isSaving} />
        <Button
          title={isSaving ? t('purchases.common.saving') : t('purchases.receive.confirm')}
          variant="primary"
          onPress={onConfirm}
          loading={isSaving}
          disabled={isSaving}
          style={styles.btn}
        />
      </View>
    </View>
  );
};
