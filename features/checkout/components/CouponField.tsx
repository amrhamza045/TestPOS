/**
 * Coupon entry on the checkout summary. Applying a coupon refreshes the
 * totals; a refusal is shown in the cashier's language, whatever the service said.
 */
import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { lightColors, spacing, borderRadius } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';

export interface CouponFieldProps {
  /** The coupon currently applied to the sale, if any. */
  appliedCode?: string;
  disabled?: boolean;
  /** Applies the coupon. Throws when it is refused. */
  onApply: (code: string) => Promise<void>;
}

/** Turns a thrown refusal into a translation key. Unknown errors become "invalid". */
function refusalKey(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (message.startsWith('pricing.coupon.errors.')) return message;
  if (message.startsWith('Permission denied')) return 'pricing.coupon.errors.permission';
  return 'pricing.coupon.errors.invalid';
}

export const CouponField: React.FC<CouponFieldProps> = ({ appliedCode, disabled = false, onApply }) => {
  const { t } = useTranslate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const trimmed = code.trim();
    if (!trimmed) {
      setError(t('pricing.coupon.errors.empty'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onApply(trimmed);
      setCode('');
    } catch (err) {
      setError(t(refusalKey(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{t('pricing.coupon.label')}</Text>
      {appliedCode ? (
        <Text style={styles.applied} accessibilityRole="text">
          {t('pricing.coupon.applied', { code: appliedCode })}
        </Text>
      ) : null}
      <View style={styles.row}>
        <TextInput
          style={styles.input}
          value={code}
          onChangeText={setCode}
          placeholder={t('pricing.coupon.placeholder')}
          autoCapitalize="characters"
          autoCorrect={false}
          editable={!disabled && !busy}
          accessibilityLabel={t('pricing.coupon.label')}
          onSubmitEditing={() => void submit()}
          returnKeyType="done"
        />
        <Pressable
          onPress={() => void submit()}
          disabled={disabled || busy}
          style={[styles.button, (disabled || busy) && styles.buttonDisabled]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{t('pricing.coupon.apply')}</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { marginVertical: spacing.sm, gap: spacing.xs },
  label: { color: lightColors.textSecondary, fontSize: 13 },
  applied: { color: lightColors.primary, fontWeight: '600' },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: lightColors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    color: lightColors.textPrimary,
  },
  button: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: lightColors.primary,
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: lightColors.textOnPrimary, fontWeight: '600' },
  error: { color: lightColors.error },
});
