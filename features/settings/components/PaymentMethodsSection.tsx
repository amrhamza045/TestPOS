import React, { useState } from 'react';
import { View, Text, TextInput, Switch, Pressable, StyleSheet, Alert } from 'react-native';
import { lightColors, spacing, borderRadius, typography, interactionStyle } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { usePaymentMethods } from '../../payments/hooks/usePaymentMethods';
import { paymentMethodsConfigService, PaymentMethodsError } from '../../payments/services/PaymentMethodsConfigService';
import { CUSTOM_METHOD_NAME_MAX, type CustomMethodInput, type CustomPaymentMethod } from '../../payments/domain/customPaymentMethods';

const EMPTY_FORM: CustomMethodInput = {
  nameEn: '',
  nameAr: '',
  requiresReference: true,
  requiresPhoto: false,
  enabled: true,
  showAtCheckout: true,
};

/** Settings section where the owner adds, edits and removes payment methods such as InstaPay or Vodafone Cash. */
export function PaymentMethodsSection() {
  const { t } = useTranslate();
  const { methods, status, reload } = usePaymentMethods();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CustomMethodInput>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  const setField = <K extends keyof CustomMethodInput>(key: K, value: CustomMethodInput[K]) => setForm(prev => ({ ...prev, [key]: value }));

  const startEdit = (method: CustomPaymentMethod) => {
    setEditingId(method.id);
    setError(null);
    const { id: _id, ...rest } = method;
    setForm(rest);
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
  };

  const save = async () => {
    setError(null);
    try {
      if (editingId) {
        await paymentMethodsConfigService.update(editingId, form);
      } else {
        await paymentMethodsConfigService.add(form);
      }
      resetForm();
      await reload();
    } catch (err) {
      const code = err instanceof PaymentMethodsError ? err.code : 'generic';
      setError(t(`paymentMethods.errors.${code}`));
    }
  };

  const toggle = async (method: CustomPaymentMethod, changes: Partial<CustomMethodInput>) => {
    try {
      await paymentMethodsConfigService.update(method.id, changes);
      await reload();
    } catch {
      setError(t('paymentMethods.errors.generic'));
    }
  };

  const remove = (method: CustomPaymentMethod) => {
    Alert.alert(t('paymentMethods.delete.confirmTitle'), t('paymentMethods.delete.confirmBody', { name: method.nameEn }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('paymentMethods.delete.action'),
        style: 'destructive',
        onPress: async () => {
          await paymentMethodsConfigService.remove(method.id);
          if (editingId === method.id) resetForm();
          await reload();
        },
      },
    ]);
  };

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{t('paymentMethods.title')}</Text>
      <Text style={styles.hint}>{t('paymentMethods.hint')}</Text>

      {status === 'error' && <Text style={styles.error}>{t('paymentMethods.errors.load')}</Text>}

      {methods.length === 0 && status === 'ready' && <Text style={styles.hint}>{t('paymentMethods.empty')}</Text>}

      {methods.map(method => (
        <View key={method.id} style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardName}>
              {method.nameEn} · {method.nameAr}
            </Text>
            <Pressable
              onPress={() => startEdit(method)}
              style={state => [styles.linkButton, interactionStyle(state)]}
              accessibilityRole="button"
            >
              <Text style={styles.linkText}>{t('paymentMethods.edit')}</Text>
            </Pressable>
          </View>
          <Text style={styles.hint}>
            {[
              method.requiresReference ? t('paymentMethods.flags.reference') : null,
              method.requiresPhoto ? t('paymentMethods.flags.photo') : null,
            ]
              .filter(Boolean)
              .join(' · ') || t('paymentMethods.flags.none')}
          </Text>
          <SwitchRow
            label={t('paymentMethods.fields.enabled')}
            value={method.enabled}
            onValueChange={v => toggle(method, { enabled: v })}
          />
          <SwitchRow
            label={t('paymentMethods.fields.showAtCheckout')}
            value={method.showAtCheckout}
            onValueChange={v => toggle(method, { showAtCheckout: v })}
            disabled={!method.enabled}
          />
          <Pressable
            onPress={() => remove(method)}
            style={state => [styles.linkButton, interactionStyle(state)]}
            accessibilityRole="button"
          >
            <Text style={styles.dangerText}>{t('paymentMethods.delete.action')}</Text>
          </Pressable>
        </View>
      ))}

      <View style={styles.card}>
        <Text style={styles.cardName}>{editingId ? t('paymentMethods.form.editTitle') : t('paymentMethods.form.addTitle')}</Text>
        <Text style={styles.label}>{t('paymentMethods.fields.nameEn')}</Text>
        <TextInput
          style={styles.input}
          value={form.nameEn}
          onChangeText={v => setField('nameEn', v)}
          maxLength={CUSTOM_METHOD_NAME_MAX}
          placeholder="InstaPay"
          accessibilityLabel={t('paymentMethods.fields.nameEn')}
        />
        <Text style={styles.label}>{t('paymentMethods.fields.nameAr')}</Text>
        <TextInput
          style={[styles.input, styles.rtl]}
          value={form.nameAr}
          onChangeText={v => setField('nameAr', v)}
          maxLength={CUSTOM_METHOD_NAME_MAX}
          placeholder="انستاباي"
          accessibilityLabel={t('paymentMethods.fields.nameAr')}
        />
        <SwitchRow
          label={t('paymentMethods.fields.requiresReference')}
          value={form.requiresReference}
          onValueChange={v => setField('requiresReference', v)}
        />
        <SwitchRow
          label={t('paymentMethods.fields.requiresPhoto')}
          value={form.requiresPhoto}
          onValueChange={v => setField('requiresPhoto', v)}
        />
        <SwitchRow label={t('paymentMethods.fields.enabled')} value={form.enabled} onValueChange={v => setField('enabled', v)} />
        <SwitchRow
          label={t('paymentMethods.fields.showAtCheckout')}
          value={form.showAtCheckout}
          onValueChange={v => setField('showAtCheckout', v)}
        />
        {error && <Text style={styles.error}>{error}</Text>}
        <View style={styles.row}>
          {editingId && (
            <Pressable onPress={resetForm} style={state => [styles.ghost, interactionStyle(state)]} accessibilityRole="button">
              <Text style={styles.ghostText}>{t('common.cancel')}</Text>
            </Pressable>
          )}
          <Pressable onPress={save} style={state => [styles.primary, interactionStyle(state)]} accessibilityRole="button">
            <Text style={styles.primaryText}>{editingId ? t('common.save') : t('paymentMethods.form.add')}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function SwitchRow({
  label,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.switchRow}>
      <Text style={styles.label}>{label}</Text>
      <Switch value={value} onValueChange={onValueChange} disabled={disabled} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md, marginTop: spacing.lg },
  sectionTitle: { fontSize: typography.fontSize.lg, fontWeight: '700', color: lightColors.textPrimary },
  hint: { fontSize: typography.fontSize.sm, color: lightColors.textSecondary },
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: borderRadius.md, borderWidth: 1, borderColor: lightColors.divider },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardName: { fontSize: typography.fontSize.md, fontWeight: '600', color: lightColors.textPrimary },
  label: { fontSize: typography.fontSize.sm, color: lightColors.textPrimary },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderColor: lightColors.divider,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    color: lightColors.textPrimary,
  },
  rtl: { textAlign: 'right' },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
  primary: {
    backgroundColor: lightColors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
  },
  primaryText: { color: lightColors.surface, fontWeight: '600' },
  ghost: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightColors.divider,
  },
  ghostText: { color: lightColors.textPrimary, fontWeight: '600' },
  linkButton: { paddingVertical: spacing.xs },
  linkText: { color: lightColors.primary, fontWeight: '600' },
  dangerText: { color: lightColors.error, fontWeight: '600' },
  error: { color: lightColors.error, fontSize: typography.fontSize.sm },
});
