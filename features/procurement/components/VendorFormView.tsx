/**
 * Scrollable, validated create/edit supplier form (theme-aware + i18n).
 */

import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography } from '../../../shared/utils/theme';
import { Button } from '../../../shared/components/Button';

export const PAYMENT_TERMS_OPTIONS = ['COD', 'NET15', 'NET30', 'NET60'] as const;

export interface VendorFormState {
  name: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  taxId: string;
  paymentTerms: string;
  currency: string;
  notes: string;
  isActive: boolean;
}

interface VendorFormViewProps {
  isEditing: boolean;
  form: VendorFormState;
  isSaving: boolean;
  onChange: (patch: Partial<VendorFormState>) => void;
  onSave: () => void;
  onCancel: () => void;
}

export const VendorFormView: React.FC<VendorFormViewProps> = ({ isEditing, form, isSaving, onChange, onSave, onCancel }) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    if (!form.name.trim()) {
      setError(t('purchases.vendors.nameRequired'));
      return;
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError(t('purchases.vendors.invalidEmail'));
      return;
    }
    setError(null);
    onSave();
  };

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
        title: {
          fontSize: typography.fontSize.lg,
          fontWeight: '700',
          color: colors.textPrimary,
        },
        scroll: { padding: spacing.md, paddingBottom: spacing.xl },
        fieldGroup: { marginBottom: spacing.md },
        label: {
          fontSize: typography.fontSize.sm,
          fontWeight: '600',
          color: colors.textSecondary,
          marginBottom: spacing.xs,
        },
        input: {
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          fontSize: typography.fontSize.md,
          color: colors.textPrimary,
        },
        textArea: {
          minHeight: 72,
          textAlignVertical: 'top',
        },
        chipRow: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.xs,
        },
        chip: {
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
          borderRadius: borderRadius.round,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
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
          color: colors.error,
          fontSize: typography.fontSize.sm,
          marginBottom: spacing.sm,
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
        <TouchableOpacity onPress={onCancel} accessibilityRole="button" accessibilityLabel={t('purchases.common.back')}>
          <MaterialIcons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>{isEditing ? t('purchases.vendors.editTitle') : t('purchases.vendors.newTitle')}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{t('purchases.vendors.nameLabel')}</Text>
          <TextInput
            style={styles.input}
            value={form.name}
            onChangeText={v => onChange({ name: v })}
            placeholder={t('purchases.vendors.namePlaceholder')}
            placeholderTextColor={colors.textHint}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{t('purchases.vendors.contactLabel')}</Text>
          <TextInput
            style={styles.input}
            value={form.contactName}
            onChangeText={v => onChange({ contactName: v })}
            placeholder={t('purchases.vendors.contactPlaceholder')}
            placeholderTextColor={colors.textHint}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{t('purchases.vendors.emailLabel')}</Text>
          <TextInput
            style={styles.input}
            value={form.email}
            onChangeText={v => onChange({ email: v })}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="supplier@example.com"
            placeholderTextColor={colors.textHint}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{t('purchases.vendors.phoneLabel')}</Text>
          <TextInput
            style={styles.input}
            value={form.phone}
            onChangeText={v => onChange({ phone: v })}
            keyboardType="phone-pad"
            placeholderTextColor={colors.textHint}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{t('purchases.vendors.addressLabel')}</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={form.address}
            onChangeText={v => onChange({ address: v })}
            multiline
            placeholderTextColor={colors.textHint}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{t('purchases.vendors.taxIdLabel')}</Text>
          <TextInput
            style={styles.input}
            value={form.taxId}
            onChangeText={v => onChange({ taxId: v })}
            placeholderTextColor={colors.textHint}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{t('purchases.vendors.paymentTermsLabel')}</Text>
          <View style={styles.chipRow}>
            {PAYMENT_TERMS_OPTIONS.map(term => {
              const active = form.paymentTerms === term;
              return (
                <TouchableOpacity
                  key={term}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => onChange({ paymentTerms: active ? '' : term })}
                  accessibilityRole="button"
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{term}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{t('purchases.vendors.currencyLabel')}</Text>
          <TextInput
            style={styles.input}
            value={form.currency}
            onChangeText={v => onChange({ currency: v.toUpperCase() })}
            autoCapitalize="characters"
            placeholder="GBP / USD / EUR"
            placeholderTextColor={colors.textHint}
          />
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{t('purchases.vendors.statusLabel')}</Text>
          <View style={styles.chipRow}>
            <TouchableOpacity
              style={[styles.chip, form.isActive && styles.chipActive]}
              onPress={() => onChange({ isActive: true })}
              accessibilityRole="button"
            >
              <Text style={[styles.chipText, form.isActive && styles.chipTextActive]}>{t('purchases.vendors.active')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.chip, !form.isActive && styles.chipActive]}
              onPress={() => onChange({ isActive: false })}
              accessibilityRole="button"
            >
              <Text style={[styles.chipText, !form.isActive && styles.chipTextActive]}>{t('purchases.vendors.inactive')}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{t('purchases.common.notes')}</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={form.notes}
            onChangeText={v => onChange({ notes: v })}
            multiline
            placeholder={t('purchases.common.notesPlaceholder')}
            placeholderTextColor={colors.textHint}
          />
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button title={t('purchases.common.cancel')} variant="outline" onPress={onCancel} style={styles.btn} disabled={isSaving} />
        <Button
          title={isSaving ? t('purchases.common.saving') : t('purchases.common.save')}
          variant="primary"
          onPress={handleSave}
          loading={isSaving}
          disabled={isSaving}
          style={styles.btn}
        />
      </View>
    </View>
  );
};
