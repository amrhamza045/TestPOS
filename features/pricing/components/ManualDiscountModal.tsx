/**
 * Manual discount on one line or on the whole sale: percent or amount, with a
 * required reason. Above the cashier limit the service refuses, and the modal
 * asks a manager to approve, then retries with the approver's id.
 */
import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { lightColors, spacing, typography, borderRadius } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { ManualDiscount, DiscountApprovalRequiredError, DiscountValidationError } from '../domain/pricing';

export interface ManualDiscountModalProps {
  visible: boolean;
  title: string;
  currencySymbol: string;
  /** Current manual discount on this target, if any (pre-fills the form). */
  existing?: ManualDiscount;
  onClose: () => void;
  /** Applies the discount. Throws DiscountApprovalRequiredError when a manager must approve. */
  apply: (discount: ManualDiscount, approverId?: string) => Promise<void>;
  /** Asks a manager to approve. Resolves with the approver's id, or null if refused. */
  requestManagerApproval: () => Promise<string | null>;
  onClear?: () => Promise<void>;
}

export const ManualDiscountModal: React.FC<ManualDiscountModalProps> = ({
  visible,
  title,
  currencySymbol,
  existing,
  onClose,
  apply,
  requestManagerApproval,
  onClear,
}) => {
  const { t } = useTranslate();
  const [kind, setKind] = useState<'percent' | 'amount'>('percent');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Re-fill only when the modal opens. `existing` is an object that changes identity on every
  // basket refresh, and depending on it would wipe what the cashier is typing.
  useEffect(() => {
    if (!visible) return;
    setKind(existing?.kind ?? 'percent');
    setValue(existing ? String(existing.kind === 'amount' ? existing.value / 100 : existing.value) : '');
    setReason(existing?.reason ?? '');
    setMessage(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const submit = async () => {
    const parsed = parseFloat(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setMessage(t('pricing.discount.errors.value'));
      return;
    }
    const discount: ManualDiscount = {
      kind,
      value: kind === 'amount' ? Math.round(parsed * 100) : parsed,
      reason: reason.trim(),
    };
    setBusy(true);
    setMessage(null);
    try {
      try {
        await apply(discount);
      } catch (err) {
        if (!(err instanceof DiscountApprovalRequiredError)) throw err;
        const approverId = await requestManagerApproval();
        if (!approverId) {
          setMessage(t('pricing.discount.errors.approvalRefused'));
          return;
        }
        await apply(discount, approverId);
      }
      onClose();
    } catch (err) {
      if (err instanceof DiscountValidationError) {
        setMessage(err.message.includes('reason') ? t('pricing.discount.errors.reason') : t('pricing.discount.errors.value'));
      } else {
        setMessage(t('pricing.discount.errors.generic'));
      }
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    if (!onClear) return;
    setBusy(true);
    try {
      await onClear();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityRole="none">
          <Text style={styles.title}>{title}</Text>

          <View style={styles.row}>
            {(['percent', 'amount'] as const).map(k => (
              <Pressable
                key={k}
                onPress={() => setKind(k)}
                style={[styles.toggle, kind === k && styles.toggleActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: kind === k }}
              >
                <Text style={[styles.toggleText, kind === k && styles.toggleTextActive]}>
                  {k === 'percent' ? t('pricing.discount.percent') : t('pricing.discount.amount', { symbol: currencySymbol })}
                </Text>
              </Pressable>
            ))}
          </View>

          <TextInput
            style={styles.input}
            value={value}
            onChangeText={setValue}
            keyboardType="decimal-pad"
            placeholder={kind === 'percent' ? t('pricing.discount.valuePlaceholderPercent') : t('pricing.discount.valuePlaceholderAmount')}
            accessibilityLabel={t('pricing.discount.valueLabel')}
          />
          <TextInput
            style={styles.input}
            value={reason}
            onChangeText={setReason}
            placeholder={t('pricing.discount.reasonPlaceholder')}
            accessibilityLabel={t('pricing.discount.reasonLabel')}
          />

          {message && <Text style={styles.error}>{message}</Text>}

          <View style={styles.row}>
            {onClear && existing && (
              <Pressable onPress={clear} disabled={busy} style={styles.secondary} accessibilityRole="button">
                <Text style={styles.secondaryText}>{t('pricing.discount.clear')}</Text>
              </Pressable>
            )}
            <Pressable onPress={onClose} style={styles.secondary} accessibilityRole="button">
              <Text style={styles.secondaryText}>{t('common.cancel')}</Text>
            </Pressable>
            <Pressable onPress={submit} disabled={busy} style={styles.primary} accessibilityRole="button">
              <Text style={styles.primaryText}>{t('pricing.discount.apply')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: spacing.lg },
  card: { backgroundColor: lightColors.surface, borderRadius: borderRadius.lg, padding: spacing.lg, gap: spacing.md },
  title: { fontSize: typography.fontSize.lg, fontWeight: '700', color: lightColors.textPrimary },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  toggle: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightColors.border,
  },
  toggleActive: { backgroundColor: lightColors.primary, borderColor: lightColors.primary },
  toggleText: { color: lightColors.textPrimary },
  toggleTextActive: { color: lightColors.textOnPrimary },
  input: {
    borderWidth: 1,
    borderColor: lightColors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    color: lightColors.textPrimary,
  },
  error: { color: lightColors.error },
  secondary: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  secondaryText: { color: lightColors.textSecondary },
  primary: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
    backgroundColor: lightColors.primary,
  },
  primaryText: { color: lightColors.textOnPrimary, fontWeight: '600' },
});
