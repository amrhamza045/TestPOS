import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { lightColors, spacing, borderRadius } from '../../../shared/utils/theme';
import { Button } from '../../../shared/components/Button';
import { useTranslate } from '../../../shared/hooks/useTranslate';

interface PolicyOverridePanelProps {
  /** Human-readable reason per blocked line, already translated */
  blockedLabels: string[];
  busy?: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

/**
 * Shown when the return policy blocks a line. A manager approves the override and gives a reason;
 * the service re-checks both, so this panel is only the entry point.
 */
export const PolicyOverridePanel: React.FC<PolicyOverridePanelProps> = ({ blockedLabels, busy, onConfirm, onCancel }) => {
  const { t } = useTranslate();
  const [reason, setReason] = useState('');
  return (
    <View style={styles.panel} accessibilityRole="alert">
      <Text style={styles.title}>{t('returns.policy.overrideTitle')}</Text>
      {blockedLabels.map(label => (
        <Text key={label} style={styles.line}>
          • {label}
        </Text>
      ))}
      <Text style={styles.label}>{t('returns.policy.overrideReason')}</Text>
      <TextInput
        style={styles.input}
        value={reason}
        onChangeText={setReason}
        placeholder={t('returns.policy.overrideReasonPlaceholder')}
        accessibilityLabel={t('returns.policy.overrideReason')}
      />
      <View style={styles.actions}>
        <Button title={t('returns.policy.overrideCancel')} variant="secondary" onPress={onCancel} disabled={busy} />
        <Button
          title={t('returns.policy.overrideConfirm')}
          variant="primary"
          onPress={() => onConfirm(reason.trim())}
          disabled={busy || reason.trim().length === 0}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    margin: spacing.md,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightColors.warning,
    backgroundColor: lightColors.surface,
  },
  title: { fontSize: 15, fontWeight: '700', color: lightColors.textPrimary, marginBottom: spacing.xs },
  line: { fontSize: 13, color: lightColors.textPrimary },
  label: { fontSize: 12, color: lightColors.textSecondary, marginTop: spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: lightColors.divider,
    borderRadius: borderRadius.sm,
    padding: spacing.sm,
    color: lightColors.textPrimary,
    marginTop: spacing.xs,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
});
