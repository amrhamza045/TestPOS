import React, { useState, useEffect, useMemo } from 'react';
import { Modal, View, Text, TouchableOpacity, TextInput, StyleSheet, ScrollView } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { spacing, typography, borderRadius, elevation } from '../../../shared/utils/theme';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { Button } from '../../../shared/components/Button';
import type { StockMovementReason } from '../services/StockMovementRepository';
import type { InventoryItem } from './InventoryItemCard';

export type AdjustmentMode = 'delta' | 'set';

const ADJUSTMENT_REASONS: StockMovementReason[] = ['manual_adjustment', 'damage', 'loss', 'stock_count', 'opening_stock'];

export interface QuickAdjustmentSubmission {
  productId: string;
  variantId?: string;
  sku?: string;
  mode: AdjustmentMode;
  value: number;
  reason: StockMovementReason;
  notes?: string;
}

interface QuickStockAdjustmentModalProps {
  visible: boolean;
  item: InventoryItem | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (submission: QuickAdjustmentSubmission) => Promise<void>;
}

/**
 * Modal for applying a reasoned stock adjustment (relative +/- or absolute set)
 * with a live before -> after preview and audit note.
 */
export const QuickStockAdjustmentModal: React.FC<QuickStockAdjustmentModalProps> = ({ visible, item, isSubmitting, onClose, onSubmit }) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [mode, setMode] = useState<AdjustmentMode>('delta');
  const [valueText, setValueText] = useState('');
  const [reason, setReason] = useState<StockMovementReason>('manual_adjustment');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (visible && item) {
      setMode('delta');
      setValueText('');
      setReason('manual_adjustment');
      setNotes('');
      setValidationError(null);
    }
  }, [visible, item]);

  const parsedValue = parseInt(valueText, 10);
  const hasValidNumber = valueText.trim() !== '' && Number.isFinite(parsedValue) && !Number.isNaN(parsedValue);
  const previewQty = item
    ? hasValidNumber
      ? Math.max(0, mode === 'delta' ? item.quantity + parsedValue : parsedValue)
      : item.quantity
    : 0;

  const handleConfirm = async () => {
    if (!item) return;
    if (!hasValidNumber) {
      setValidationError(t('inventory.adjustment.invalidNumber'));
      return;
    }
    if (mode === 'set' && parsedValue < 0) {
      setValidationError(t('inventory.adjustment.negativeNotAllowed'));
      return;
    }
    if (mode === 'delta' && parsedValue === 0) {
      setValidationError(t('inventory.adjustment.nonZeroRequired'));
      return;
    }

    setValidationError(null);
    await onSubmit({
      productId: item.productId,
      variantId: item.variantId,
      sku: item.sku,
      mode,
      value: parsedValue,
      reason,
      notes: notes.trim() || undefined,
    });
  };

  if (!item) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title}>{t('inventory.adjustment.title')}</Text>
              <Text style={styles.subtitle} numberOfLines={2}>
                {item.name}
              </Text>
              {item.sku ? (
                <Text style={styles.sku}>
                  {t('inventory.skuLabel')}: {item.sku}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity
              onPress={onClose}
              accessibilityLabel={t('common.close')}
              accessibilityRole="button"
              style={styles.closeButton}
            >
              <MaterialIcons name="close" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            {/* Mode Toggle */}
            <View style={styles.modeRow}>
              <TouchableOpacity
                style={[styles.modeButton, mode === 'delta' && styles.modeButtonActive]}
                onPress={() => setMode('delta')}
                accessibilityRole="button"
              >
                <Text style={[styles.modeText, mode === 'delta' && styles.modeTextActive]}>{t('inventory.adjustment.modeDelta')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeButton, mode === 'set' && styles.modeButtonActive]}
                onPress={() => setMode('set')}
                accessibilityRole="button"
              >
                <Text style={[styles.modeText, mode === 'set' && styles.modeTextActive]}>{t('inventory.adjustment.modeSet')}</Text>
              </TouchableOpacity>
            </View>

            {/* Value Input */}
            <View style={styles.field}>
              <Text style={styles.label}>
                {mode === 'delta' ? t('inventory.adjustment.deltaLabel') : t('inventory.adjustment.setLabel')}
              </Text>
              <TextInput
                style={styles.input}
                value={valueText}
                onChangeText={text => {
                  setValueText(text);
                  if (validationError) setValidationError(null);
                }}
                keyboardType={mode === 'delta' ? 'numbers-and-punctuation' : 'number-pad'}
                placeholder={mode === 'delta' ? '+5 / -2' : item.quantity.toString()}
                placeholderTextColor={colors.textHint}
                accessibilityLabel={t('inventory.adjustment.valueAccessibility')}
              />
            </View>

            {/* Preview */}
            <View style={styles.previewBox}>
              <Text style={styles.previewLabel}>{t('inventory.adjustment.preview')}</Text>
              <Text style={styles.previewValue}>
                {item.quantity} → {previewQty}
              </Text>
            </View>

            {/* Reason Selector */}
            <View style={styles.field}>
              <Text style={styles.label}>{t('inventory.adjustment.reasonLabel')}</Text>
              <View style={styles.reasonWrap}>
                {ADJUSTMENT_REASONS.map(option => {
                  const selected = reason === option;
                  return (
                    <TouchableOpacity
                      key={option}
                      style={[styles.reasonChip, selected && styles.reasonChipActive]}
                      onPress={() => setReason(option)}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.reasonChipText, selected && styles.reasonChipTextActive]}>
                        {t(`inventory.reasons.${option}`)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Notes */}
            <View style={styles.field}>
              <Text style={styles.label}>{t('inventory.adjustment.notesLabel')}</Text>
              <TextInput
                style={[styles.input, styles.notesInput]}
                value={notes}
                onChangeText={setNotes}
                placeholder={t('inventory.adjustment.notesPlaceholder')}
                placeholderTextColor={colors.textHint}
                multiline
              />
            </View>

            {validationError ? <Text style={styles.errorText}>{validationError}</Text> : null}
          </ScrollView>

          <View style={styles.footer}>
            <Button title={t('common.cancel')} variant="ghost" onPress={onClose} disabled={isSubmitting} style={styles.footerButton} />
            <Button
              title={t('inventory.adjustment.apply')}
              variant="primary"
              onPress={handleConfirm}
              loading={isSubmitting}
              disabled={isSubmitting}
              style={styles.footerButton}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: spacing.md,
    },
    sheet: {
      width: '100%',
      maxWidth: 460,
      maxHeight: '90%',
      backgroundColor: colors.surface,
      borderRadius: borderRadius.lg,
      padding: spacing.md,
      ...elevation.high,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      marginBottom: spacing.md,
      gap: spacing.sm,
    },
    headerText: {
      flex: 1,
    },
    title: {
      fontSize: typography.fontSize.lg,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    subtitle: {
      fontSize: typography.fontSize.md,
      color: colors.textSecondary,
      marginTop: spacing.xs,
    },
    sku: {
      fontSize: typography.fontSize.xs,
      color: colors.textHint,
      marginTop: spacing.xs,
    },
    closeButton: {
      padding: spacing.xs,
    },
    content: {
      gap: spacing.md,
      paddingBottom: spacing.sm,
    },
    modeRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    modeButton: {
      flex: 1,
      paddingVertical: spacing.sm,
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      backgroundColor: colors.background,
    },
    modeButtonActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primary,
    },
    modeText: {
      fontSize: typography.fontSize.sm,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    modeTextActive: {
      color: colors.textOnPrimary,
    },
    field: {
      gap: spacing.xs,
    },
    label: {
      fontSize: typography.fontSize.sm,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.md,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
      fontSize: typography.fontSize.md,
      color: colors.textPrimary,
      backgroundColor: colors.inputBackground,
    },
    notesInput: {
      minHeight: 68,
      textAlignVertical: 'top',
    },
    previewBox: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: spacing.sm,
      borderRadius: borderRadius.md,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    previewLabel: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
    },
    previewValue: {
      fontSize: typography.fontSize.lg,
      fontWeight: '700',
      color: colors.primary,
    },
    reasonWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
    },
    reasonChip: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: borderRadius.round,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    reasonChipActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primary,
    },
    reasonChipText: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
      fontWeight: '600',
    },
    reasonChipTextActive: {
      color: colors.textOnPrimary,
    },
    errorText: {
      fontSize: typography.fontSize.sm,
      color: colors.error,
    },
    footer: {
      flexDirection: 'row',
      gap: spacing.sm,
      paddingTop: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    footerButton: {
      flex: 1,
    },
  });
