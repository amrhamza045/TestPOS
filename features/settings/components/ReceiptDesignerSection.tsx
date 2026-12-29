import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import type {
  ReceiptConfig,
  ReceiptLanguage,
  ReceiptLocalizedText,
  ReceiptSections,
} from '../../hardware/services/printer/ReceiptConfigService';
import { withReceiptDefaults } from '../../hardware/domain/receiptDocument';
import { DEFAULT_RECEIPT_TEXT } from '../../hardware/domain/receiptDefaults';
import { receiptSettingsStyles as styles } from './receiptSettingsStyles';
import { ReceiptPreview } from './ReceiptPreview';
import { lightColors, spacing, borderRadius } from '../../../shared/utils/theme';

export const RECEIPT_SECTION_KEYS: (keyof ReceiptSections)[] = [
  'sizeColour',
  'sku',
  'customer',
  'salesperson',
  'barcode',
  'discounts',
  'originalPrice',
  'returnPolicy',
  'layaway',
  'alterations',
  'loyalty',
];

const LANGUAGES: ReceiptLanguage[] = ['en', 'ar'];

interface ReceiptDesignerSectionProps {
  config: ReceiptConfig;
  onSectionChange: (sections: Partial<ReceiptSections>) => Promise<void>;
  onLanguageChange: (language: ReceiptLanguage) => Promise<void>;
  onSaveText: (language: ReceiptLanguage, text: Partial<ReceiptLocalizedText>) => Promise<void>;
  returnWindowDays?: number;
  currencySymbol?: string;
}

/** Receipt content toggles, print language, owner text per language, and a live preview. */
export const ReceiptDesignerSection: React.FC<ReceiptDesignerSectionProps> = ({
  config: rawConfig,
  onSectionChange,
  onLanguageChange,
  onSaveText,
  returnWindowDays,
  currencySymbol,
}) => {
  const { t } = useTranslate();
  const config = useMemo(() => withReceiptDefaults(rawConfig), [rawConfig]);
  const [editLanguage, setEditLanguage] = useState<ReceiptLanguage>(config.language);
  // Keyed on the stored text object, which keeps its identity when only a section toggle changes,
  // so the draft is reset only when the saved text itself changes.
  const storedText = rawConfig.text?.[editLanguage];
  const savedText = useMemo(() => ({ ...DEFAULT_RECEIPT_TEXT[editLanguage], ...storedText }), [storedText, editLanguage]);
  const [draft, setDraft] = useState<ReceiptLocalizedText>(savedText);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setDraft(savedText);
  }, [savedText]);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSaveText(editLanguage, draft);
    } finally {
      setIsSaving(false);
    }
  };

  const direction = editLanguage === 'ar' ? 'right' : 'left';

  return (
    <>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('settings.receipt.designer.title')}</Text>
        <Text style={styles.optionLabel}>{t('settings.receipt.designer.description')}</Text>

        <Text style={[styles.optionLabel, { marginTop: spacing.md }]}>{t('settings.receipt.designer.printLanguage')}</Text>
        <Text style={styles.optionLabel}>{t('settings.receipt.designer.printLanguageDescription')}</Text>
        <View style={localStyles.segmentRow}>
          {LANGUAGES.map(language => (
            <TouchableOpacity
              key={language}
              testID={`print-language-${language}`}
              style={[localStyles.segment, config.language === language && localStyles.segmentActive]}
              onPress={() => void onLanguageChange(language)}
            >
              <Text style={[localStyles.segmentText, config.language === language && localStyles.segmentTextActive]}>
                {t(language === 'ar' ? 'settings.receipt.designer.languageAr' : 'settings.receipt.designer.languageEn')}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('settings.receipt.designer.sectionsTitle')}</Text>
        <Text style={styles.optionLabel}>{t('settings.receipt.designer.sectionsDescription')}</Text>
        {RECEIPT_SECTION_KEYS.map(key => (
          <View key={key} style={styles.optionRow}>
            <Text style={styles.optionLabel}>{t(`settings.receipt.designer.sections.${key}`)}</Text>
            <TouchableOpacity
              testID={`section-${key}`}
              accessibilityRole="switch"
              accessibilityState={{ checked: config.sections[key] }}
              style={[styles.toggle, config.sections[key] && styles.toggleActive]}
              onPress={() => void onSectionChange({ [key]: !config.sections[key] })}
            >
              <Text style={styles.toggleText}>
                {config.sections[key] ? t('settings.receipt.designer.on') : t('settings.receipt.designer.off')}
              </Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('settings.receipt.designer.textTitle')}</Text>
        <Text style={styles.optionLabel}>{t('settings.receipt.designer.textDescription')}</Text>
        <Text style={[styles.optionLabel, { marginTop: spacing.sm }]}>{t('settings.receipt.designer.editLanguage')}</Text>
        <View style={localStyles.segmentRow}>
          {LANGUAGES.map(language => (
            <TouchableOpacity
              key={language}
              testID={`edit-language-${language}`}
              style={[localStyles.segment, editLanguage === language && localStyles.segmentActive]}
              onPress={() => setEditLanguage(language)}
            >
              <Text style={[localStyles.segmentText, editLanguage === language && localStyles.segmentTextActive]}>
                {t(language === 'ar' ? 'settings.receipt.designer.languageAr' : 'settings.receipt.designer.languageEn')}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {(['footerLine1', 'footerLine2', 'footerLine3'] as const).map(field => (
          <View key={field}>
            <Text style={styles.optionLabel}>{t(`settings.receipt.designer.${field}`)}</Text>
            <TextInput
              testID={`text-${field}`}
              style={[localStyles.input, { textAlign: direction }]}
              value={draft[field]}
              onChangeText={value => setDraft(prev => ({ ...prev, [field]: value }))}
              placeholderTextColor={lightColors.textSecondary}
            />
          </View>
        ))}

        <Text style={styles.optionLabel}>{t('settings.receipt.designer.returnPolicyText')}</Text>
        <Text style={styles.optionLabel}>{t('settings.receipt.designer.returnPolicyHint')}</Text>
        <TextInput
          testID="text-returnPolicy"
          style={[localStyles.input, localStyles.multiline, { textAlign: direction }]}
          multiline
          value={draft.returnPolicy}
          onChangeText={value => setDraft(prev => ({ ...prev, returnPolicy: value }))}
        />

        <Text style={styles.optionLabel}>{t('settings.receipt.designer.giftNote')}</Text>
        <TextInput
          testID="text-giftNote"
          style={[localStyles.input, { textAlign: direction }]}
          value={draft.giftNote}
          onChangeText={value => setDraft(prev => ({ ...prev, giftNote: value }))}
        />

        <TouchableOpacity testID="save-receipt-text" style={localStyles.saveButton} disabled={isSaving} onPress={() => void handleSave()}>
          <Text style={localStyles.saveText}>{t('settings.receipt.designer.saveText')}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <ReceiptPreview config={config} returnWindowDays={returnWindowDays} currencySymbol={currencySymbol} />
      </View>
    </>
  );
};

const localStyles = StyleSheet.create({
  segmentRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs, marginBottom: spacing.sm },
  segment: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightColors.border,
  },
  segmentActive: { backgroundColor: lightColors.primary, borderColor: lightColors.primary },
  segmentText: { color: lightColors.textPrimary, fontSize: 14 },
  segmentTextActive: { color: '#FFFFFF', fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: lightColors.border,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
    color: lightColors.textPrimary,
    fontSize: 14,
  },
  multiline: { minHeight: 70, textAlignVertical: 'top' },
  saveButton: {
    alignSelf: 'flex-start',
    backgroundColor: lightColors.primary,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
    marginTop: spacing.sm,
  },
  saveText: { color: '#FFFFFF', fontWeight: '600' },
});
