import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, TextInput, ScrollView, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography } from '../../../shared/utils/theme';
import { Button } from '../../../shared/components/Button';

export interface TransferProductSelection {
  productId: string;
  variantId?: string | null;
  productName: string;
  optionSummary?: string | null;
  quantity: string;
}

interface TransferOrderCreateViewProps {
  selectedProducts: TransferProductSelection[];
  fromLocation: string;
  toLocation: string;
  notes: string;
  isProcessing: boolean;
  onBack: () => void;
  onFromLocationChange: (value: string) => void;
  onToLocationChange: (value: string) => void;
  onNotesChange: (value: string) => void;
  onOpenProductPicker: () => void;
  onRemoveProduct: (index: number) => void;
  onQuantityChange: (index: number, quantity: string) => void;
  onCreate: () => void;
}

export const TransferOrderCreateView: React.FC<TransferOrderCreateViewProps> = ({
  selectedProducts,
  fromLocation,
  toLocation,
  notes,
  isProcessing,
  onBack,
  onFromLocationChange,
  onToLocationChange,
  onNotesChange,
  onOpenProductPicker,
  onRemoveProduct,
  onQuantityChange,
  onCreate,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();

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
        productsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
        sectionTitle: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary },
        addProductButton: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
        addProductText: { fontSize: typography.fontSize.sm, color: colors.primary, fontWeight: '600' },
        productRow: {
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          marginBottom: spacing.xs,
          borderWidth: 1,
          borderColor: colors.border,
          gap: spacing.sm,
        },
        productName: { flex: 1, fontSize: typography.fontSize.sm, color: colors.textPrimary },
        qtyInput: {
          width: 68,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.sm,
          padding: spacing.xs,
          fontSize: typography.fontSize.sm,
          color: colors.textPrimary,
          backgroundColor: colors.inputBackground,
          textAlign: 'center',
        },
        actions: { padding: spacing.md, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
      }),
    [colors]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel={t('purchases.common.back')}>
          <MaterialIcons name="arrow-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>{t('purchases.transfers.newTitle')}</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>{t('purchases.transfers.fromLabel')}</Text>
        <TextInput
          style={styles.input}
          value={fromLocation}
          onChangeText={onFromLocationChange}
          placeholder={t('purchases.transfers.fromPlaceholder')}
          placeholderTextColor={colors.textHint}
        />

        <Text style={styles.label}>{t('purchases.transfers.toLabel')}</Text>
        <TextInput
          style={styles.input}
          value={toLocation}
          onChangeText={onToLocationChange}
          placeholder={t('purchases.transfers.toPlaceholder')}
          placeholderTextColor={colors.textHint}
        />

        <Text style={styles.label}>{t('purchases.common.notes')}</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={notes}
          onChangeText={onNotesChange}
          placeholder={t('purchases.common.notesPlaceholder')}
          placeholderTextColor={colors.textHint}
          multiline
        />

        <View style={styles.productsHeader}>
          <Text style={styles.sectionTitle}>{t('purchases.transfers.productsLabel')}</Text>
          <TouchableOpacity onPress={onOpenProductPicker} style={styles.addProductButton} accessibilityRole="button">
            <MaterialIcons name="add" size={20} color={colors.primary} />
            <Text style={styles.addProductText}>{t('purchases.form.addItem')}</Text>
          </TouchableOpacity>
        </View>

        {selectedProducts.map((sp, index) => (
          <View key={`${sp.productId}::${sp.variantId ?? 'base'}::${index}`} style={styles.productRow}>
            <Text style={styles.productName}>
              {sp.productName}
              {sp.optionSummary ? ` · ${sp.optionSummary}` : ''}
            </Text>
            <TextInput
              style={styles.qtyInput}
              value={sp.quantity}
              onChangeText={val => onQuantityChange(index, val)}
              keyboardType="number-pad"
              placeholder={t('purchases.form.qtyLabel')}
              placeholderTextColor={colors.textHint}
            />
            <TouchableOpacity
              onPress={() => onRemoveProduct(index)}
              accessibilityRole="button"
              accessibilityLabel={t('purchases.common.remove')}
            >
              <MaterialIcons name="close" size={20} color={colors.error} />
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>

      <View style={styles.actions}>
        <Button
          title={t('purchases.transfers.createAction')}
          variant="primary"
          onPress={onCreate}
          loading={isProcessing}
          disabled={isProcessing}
          fullWidth
        />
      </View>
    </View>
  );
};
