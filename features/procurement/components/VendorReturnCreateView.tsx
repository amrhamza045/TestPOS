import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, ScrollView, Modal, FlatList, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { formatMoney, multiplyMoney, sumMoney } from '../../../shared/utils/money';
import { Button } from '../../../shared/components/Button';
import type { PurchaseOrderRow, PurchaseOrderItemRow, VendorRow } from '../repositories/ProcurementRepository';
import { formatPODisplayNumber } from '../utils/purchasePricing';

export type ReturnQtyEntry = Record<string, { qty: string; reason: string }>;

interface VendorReturnCreateViewProps {
  purchaseOrders: PurchaseOrderRow[];
  vendors: VendorRow[];
  selectedPOId: string;
  selectedVendorId: string;
  notes: string;
  poItems: PurchaseOrderItemRow[];
  alreadyReturnedByKey: ReadonlyMap<string, number>;
  returnQtys: ReturnQtyEntry;
  currencyCode: string;
  isProcessing: boolean;
  onBack: () => void;
  onSelectPO: (poId: string) => void;
  onNotesChange: (notes: string) => void;
  onReturnQtyChange: (itemId: string, field: 'qty' | 'reason', value: string) => void;
  onCreate: () => void;
}

export const VendorReturnCreateView: React.FC<VendorReturnCreateViewProps> = ({
  purchaseOrders,
  vendors,
  selectedPOId,
  selectedVendorId,
  notes,
  poItems,
  alreadyReturnedByKey,
  returnQtys,
  currencyCode,
  isProcessing,
  onBack,
  onSelectPO,
  onNotesChange,
  onReturnQtyChange,
  onCreate,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const [poModalOpen, setPoModalOpen] = useState(false);

  const selectedPO = purchaseOrders.find(p => p.id === selectedPOId);
  const vendorName = (vendorId: string | null) =>
    vendorId ? (vendors.find(v => v.id === vendorId)?.name ?? t('purchases.vendors.unknown')) : t('purchases.vendors.noVendor');

  const estimatedCredit = useMemo(
    () =>
      sumMoney(
        poItems.map(item => {
          const qty = parseInt(returnQtys[item.id]?.qty ?? '0', 10) || 0;
          const unitCost = item.landed_unit_cost && item.landed_unit_cost > 0 ? item.landed_unit_cost : item.unit_cost;
          return qty > 0 ? multiplyMoney(unitCost, qty) : 0;
        })
      ),
    [poItems, returnQtys]
  );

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
        label: {
          fontSize: typography.fontSize.sm,
          fontWeight: '600',
          color: colors.textPrimary,
          marginBottom: spacing.xs,
        },
        picker: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          backgroundColor: colors.surface,
          marginBottom: spacing.md,
        },
        pickerText: { fontSize: typography.fontSize.md, color: colors.textPrimary, flex: 1 },
        pickerPlaceholder: { fontSize: typography.fontSize.md, color: colors.textHint, flex: 1 },
        input: {
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          fontSize: typography.fontSize.md,
          color: colors.textPrimary,
          backgroundColor: colors.surface,
          marginBottom: spacing.md,
        },
        textArea: { minHeight: 72, textAlignVertical: 'top' },
        sectionTitle: {
          fontSize: typography.fontSize.md,
          fontWeight: '700',
          color: colors.textPrimary,
          marginBottom: spacing.sm,
        },
        returnItemCard: {
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          marginBottom: spacing.sm,
          borderWidth: 1,
          borderColor: colors.border,
        },
        returnItemName: { fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textPrimary },
        returnItemMeta: {
          fontSize: typography.fontSize.xs,
          color: colors.textSecondary,
          marginTop: spacing.xs / 2,
          marginBottom: spacing.xs,
        },
        returnItemInputs: { flexDirection: 'row', gap: spacing.sm },
        qtyInput: {
          width: 84,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.sm,
          padding: spacing.xs,
          fontSize: typography.fontSize.sm,
          color: colors.textPrimary,
          textAlign: 'center',
          backgroundColor: colors.inputBackground,
        },
        reasonInput: {
          flex: 1,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.sm,
          padding: spacing.xs,
          fontSize: typography.fontSize.sm,
          color: colors.textPrimary,
          backgroundColor: colors.inputBackground,
        },
        summaryRow: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.md,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        },
        summaryLabel: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
        summaryValue: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.primary },
        actions: { padding: spacing.md, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
        modalBackdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', alignItems: 'center', padding: spacing.md },
        modalSheet: {
          width: '100%',
          maxWidth: 480,
          maxHeight: '75%',
          backgroundColor: colors.surface,
          borderRadius: borderRadius.lg,
          overflow: 'hidden',
          ...elevation.high,
        },
        modalHeader: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: spacing.md,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        modalTitle: { fontSize: typography.fontSize.lg, fontWeight: '700', color: colors.textPrimary },
        modalRow: { padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
        modalRowTitle: { fontSize: typography.fontSize.md, fontWeight: '600', color: colors.textPrimary },
        modalRowMeta: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginTop: spacing.xs / 2 },
        emptyModal: { padding: spacing.xl, alignItems: 'center' },
      }),
    [colors]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel={t('purchases.common.back')}>
          <MaterialIcons name="arrow-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>{t('purchases.returns.newTitle')}</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>{t('purchases.returns.selectPO')}</Text>
        <TouchableOpacity
          style={styles.picker}
          onPress={() => setPoModalOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('purchases.returns.selectPO')}
        >
          <Text style={selectedPO ? styles.pickerText : styles.pickerPlaceholder}>
            {selectedPO
              ? `${formatPODisplayNumber(selectedPO)} · ${vendorName(selectedVendorId || selectedPO.vendor_id)}`
              : t('purchases.returns.selectPOPlaceholder')}
          </Text>
          <MaterialIcons name="arrow-drop-down" size={24} color={colors.textSecondary} />
        </TouchableOpacity>

        <Text style={styles.label}>{t('purchases.common.notes')}</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={notes}
          onChangeText={onNotesChange}
          placeholder={t('purchases.common.notesPlaceholder')}
          placeholderTextColor={colors.textHint}
          multiline
        />

        {poItems.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>{t('purchases.returns.itemsToReturn')}</Text>
            {poItems.map(item => {
              const prevReturned = alreadyReturnedByKey.get(`${item.product_id}::${item.variant_id ?? ''}`) ?? 0;
              const returnable = Math.max(0, item.received_qty - prevReturned);
              const unitCost = item.landed_unit_cost && item.landed_unit_cost > 0 ? item.landed_unit_cost : item.unit_cost;
              return (
                <View key={item.id} style={styles.returnItemCard}>
                  <Text style={styles.returnItemName}>{item.product_name}</Text>
                  <Text style={styles.returnItemMeta}>
                    {t('purchases.returns.lineReturnable', {
                      received: item.received_qty,
                      returnable,
                      cost: formatMoney(unitCost, currencyCode),
                    })}
                  </Text>
                  <View style={styles.returnItemInputs}>
                    <TextInput
                      style={styles.qtyInput}
                      value={returnQtys[item.id]?.qty ?? ''}
                      onChangeText={val => onReturnQtyChange(item.id, 'qty', val)}
                      placeholder={t('purchases.form.qtyLabel')}
                      keyboardType="number-pad"
                      placeholderTextColor={colors.textHint}
                    />
                    <TextInput
                      style={styles.reasonInput}
                      value={returnQtys[item.id]?.reason ?? ''}
                      onChangeText={val => onReturnQtyChange(item.id, 'reason', val)}
                      placeholder={t('purchases.returns.reasonPlaceholder')}
                      placeholderTextColor={colors.textHint}
                    />
                  </View>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>

      <View style={styles.summaryRow}>
        <Text style={styles.summaryLabel}>{t('purchases.returns.totalCredit')}</Text>
        <Text style={styles.summaryValue}>{formatMoney(estimatedCredit, currencyCode)}</Text>
      </View>

      <View style={styles.actions}>
        <Button
          title={t('purchases.returns.createAction')}
          variant="primary"
          onPress={onCreate}
          loading={isProcessing}
          disabled={isProcessing || !selectedPOId}
          fullWidth
        />
      </View>

      <Modal visible={poModalOpen} transparent animationType="fade" onRequestClose={() => setPoModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('purchases.returns.selectPO')}</Text>
              <TouchableOpacity onPress={() => setPoModalOpen(false)} accessibilityRole="button">
                <MaterialIcons name="close" size={22} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={purchaseOrders}
              keyExtractor={p => p.id}
              ListEmptyComponent={
                <View style={styles.emptyModal}>
                  <Text style={styles.modalRowMeta}>{t('purchases.returns.noEligiblePOs')}</Text>
                </View>
              }
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.modalRow}
                  onPress={() => {
                    onSelectPO(item.id);
                    setPoModalOpen(false);
                  }}
                  accessibilityRole="button"
                >
                  <Text style={styles.modalRowTitle}>
                    {formatPODisplayNumber(item)} · {vendorName(item.vendor_id)}
                  </Text>
                  <Text style={styles.modalRowMeta}>
                    {t(`purchases.status.${item.status}`)} · {new Date(item.created_at).toLocaleDateString()}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
};
