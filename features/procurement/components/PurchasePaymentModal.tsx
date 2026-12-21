/**
 * Modal for recording partial or full supplier payments against a purchase order.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { formatMoney, roundMoney } from '../../../shared/utils/money';
import { Button } from '../../../shared/components/Button';

export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'check', 'other'] as const;
export type PurchasePaymentMethod = (typeof PAYMENT_METHODS)[number];

interface PurchasePaymentModalProps {
  visible: boolean;
  poDisplayNumber: string;
  outstandingAmount: number;
  currencyCode: string;
  isSaving: boolean;
  onSubmit: (payload: { amount: number; method: string; reference: string | null; notes: string | null }) => void;
  onClose: () => void;
}

export const PurchasePaymentModal: React.FC<PurchasePaymentModalProps> = ({
  visible,
  poDisplayNumber,
  outstandingAmount,
  currencyCode,
  isSaving,
  onSubmit,
  onClose,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PurchasePaymentMethod>('cash');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setAmount(outstandingAmount > 0 ? String(roundMoney(outstandingAmount)) : '');
    setMethod('cash');
    setReference('');
    setNotes('');
    setValidationError(null);
  }, [visible, outstandingAmount]);

  const handleConfirm = () => {
    const parsed = parseFloat(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setValidationError(t('purchases.payment.invalidAmount'));
      return;
    }
    setValidationError(null);
    onSubmit({
      amount: roundMoney(parsed),
      method,
      reference: reference.trim() || null,
      notes: notes.trim() || null,
    });
  };

  const styles = useMemo(
    () =>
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
          maxHeight: '85%',
          backgroundColor: colors.surface,
          borderRadius: borderRadius.lg,
          overflow: 'hidden',
          ...elevation.high,
        },
        header: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: spacing.md,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        title: {
          fontSize: typography.fontSize.lg,
          fontWeight: '700',
          color: colors.textPrimary,
        },
        body: {
          padding: spacing.md,
        },
        balanceBox: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: colors.background,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          marginBottom: spacing.md,
        },
        balanceLabel: {
          fontSize: typography.fontSize.sm,
          color: colors.textSecondary,
        },
        balanceValue: {
          fontSize: typography.fontSize.md,
          fontWeight: '700',
          color: colors.textPrimary,
        },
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
          backgroundColor: colors.inputBackground,
          marginBottom: spacing.md,
        },
        methodRow: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.xs,
          marginBottom: spacing.md,
        },
        chip: {
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
          borderRadius: borderRadius.round,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.background,
        },
        chipActive: {
          backgroundColor: colors.primary,
          borderColor: colors.primary,
        },
        chipText: {
          fontSize: typography.fontSize.sm,
          color: colors.textSecondary,
        },
        chipTextActive: {
          color: colors.textOnPrimary,
          fontWeight: '600',
        },
        errorText: {
          fontSize: typography.fontSize.sm,
          color: colors.error,
          marginBottom: spacing.sm,
        },
        footer: {
          flexDirection: 'row',
          gap: spacing.sm,
          padding: spacing.md,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        },
        btn: {
          flex: 1,
        },
      }),
    [colors]
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('purchases.payment.title', { poNumber: poDisplayNumber })}</Text>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={t('purchases.common.close')}>
              <MaterialIcons name="close" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.body}>
            <View style={styles.balanceBox}>
              <Text style={styles.balanceLabel}>{t('purchases.payment.outstanding')}</Text>
              <Text style={styles.balanceValue}>{formatMoney(outstandingAmount, currencyCode)}</Text>
            </View>

            <Text style={styles.label}>{t('purchases.payment.amountLabel')}</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={colors.textHint}
            />

            <Text style={styles.label}>{t('purchases.payment.methodLabel')}</Text>
            <View style={styles.methodRow}>
              {PAYMENT_METHODS.map(m => {
                const active = m === method;
                return (
                  <TouchableOpacity
                    key={m}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setMethod(m)}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{t(`purchases.payment.methods.${m}`)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.label}>{t('purchases.payment.referenceLabel')}</Text>
            <TextInput
              style={styles.input}
              value={reference}
              onChangeText={setReference}
              placeholder={t('purchases.payment.referencePlaceholder')}
              placeholderTextColor={colors.textHint}
            />

            <Text style={styles.label}>{t('purchases.common.notes')}</Text>
            <TextInput
              style={styles.input}
              value={notes}
              onChangeText={setNotes}
              placeholder={t('purchases.common.notesPlaceholder')}
              placeholderTextColor={colors.textHint}
              multiline
            />

            {validationError ? <Text style={styles.errorText}>{validationError}</Text> : null}
          </ScrollView>
          <View style={styles.footer}>
            <Button title={t('purchases.common.cancel')} variant="outline" onPress={onClose} style={styles.btn} disabled={isSaving} />
            <Button
              title={isSaving ? t('purchases.common.saving') : t('purchases.payment.recordAction')}
              variant="primary"
              onPress={handleConfirm}
              loading={isSaving}
              disabled={isSaving}
              style={styles.btn}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};
