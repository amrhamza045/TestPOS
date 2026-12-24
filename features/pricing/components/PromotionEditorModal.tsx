/**
 * Manager screen for automatic promotions: list them, switch them on or off,
 * and create or edit one. Opened from the order history header behind a
 * manager approval.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Modal, View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { lightColors, spacing, borderRadius } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { promotionService } from '../services/PromotionService';
import type { PromotionServiceInterface } from '../services/PromotionServiceInterface';
import type { Promotion, PromotionKind } from '../domain/promotions';
import {
  PromotionDraft,
  PromotionDraftError,
  ScopeDraft,
  emptyPromotionDraft,
  promotionToDraft,
  toPromotionInput,
} from '../domain/promotionDraft';

type Service = Pick<PromotionServiceInterface, 'list' | 'save' | 'setActive'>;

const KINDS: PromotionKind[] = ['season_sale', 'second_piece', 'buy_x_get_y', 'bundle'];

export interface PromotionEditorModalProps {
  visible: boolean;
  onClose: () => void;
  service?: Service;
}

export const PromotionEditorModal: React.FC<PromotionEditorModalProps> = ({ visible, onClose, service = promotionService }) => {
  const { t } = useTranslate();
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  /** The form being edited: a new promotion, or an existing one by id. Null = list only. */
  const [draft, setDraft] = useState<PromotionDraft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => setPromotions(await service.list()), [service]);

  useEffect(() => {
    if (visible) {
      setDraft(null);
      setMessage(null);
      void reload();
    }
  }, [visible, reload]);

  const edit = (p: Promotion) => {
    setEditingId(p.id);
    setDraft(promotionToDraft(p));
    setMessage(null);
  };

  const startNew = () => {
    setEditingId(null);
    setDraft(emptyPromotionDraft());
    setMessage(null);
  };

  const toggle = async (p: Promotion) => {
    try {
      await service.setActive(p.id, !p.active);
      await reload();
    } catch {
      setMessage(t('pricing.promotions.errors.generic'));
    }
  };

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    setMessage(null);
    try {
      const input = toPromotionInput(draft);
      await service.save(editingId ? { ...input, id: editingId } : input);
      setDraft(null);
      await reload();
    } catch (err) {
      setMessage(err instanceof PromotionDraftError ? t(err.message) : t('pricing.promotions.errors.generic'));
    } finally {
      setBusy(false);
    }
  };

  const set = <K extends keyof PromotionDraft>(key: K, value: PromotionDraft[K]) => setDraft(d => (d ? { ...d, [key]: value } : d));

  const setScope = (key: keyof ScopeDraft, value: string) => setDraft(d => (d ? { ...d, scope: { ...d.scope, [key]: value } } : d));

  const setSlot = (index: 0 | 1, key: keyof ScopeDraft, value: string) =>
    setDraft(d => {
      if (!d) return d;
      const bundle = [...d.bundle] as [ScopeDraft, ScopeDraft];
      bundle[index] = { ...bundle[index], [key]: value };
      return { ...d, bundle };
    });

  const scopeFields = (value: ScopeDraft, onChange: (key: keyof ScopeDraft, v: string) => void, prefix: string) => (
    <View style={styles.row}>
      {(['category', 'brand', 'season'] as const).map(key => (
        <TextInput
          key={key}
          style={[styles.input, styles.flex]}
          value={value[key]}
          onChangeText={v => onChange(key, v)}
          placeholder={t(`pricing.promotions.scope.${key}`)}
          accessibilityLabel={`${prefix} ${t(`pricing.promotions.scope.${key}`)}`}
          autoCorrect={false}
        />
      ))}
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>{t('pricing.promotions.title')}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" style={styles.secondary}>
              <Text style={styles.secondaryText}>{t('common.close')}</Text>
            </Pressable>
          </View>

          {message && <Text style={styles.error}>{message}</Text>}

          {!draft ? (
            <ScrollView style={styles.body}>
              <Pressable onPress={startNew} accessibilityRole="button" style={styles.primary}>
                <Text style={styles.primaryText}>{t('pricing.promotions.new')}</Text>
              </Pressable>

              {promotions.length === 0 ? (
                <Text style={styles.muted}>{t('pricing.promotions.empty')}</Text>
              ) : (
                promotions.map(p => (
                  <View key={p.id} style={styles.listRow}>
                    <View style={styles.flex}>
                      <Text style={styles.rowTitle}>{p.name}</Text>
                      <Text style={styles.muted}>{t(`pricing.promotions.kind.${p.kind}`)}</Text>
                    </View>
                    <Pressable
                      onPress={() => void toggle(p)}
                      accessibilityRole="switch"
                      accessibilityState={{ checked: p.active }}
                      style={[styles.chip, p.active && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, p.active && styles.chipTextOn]}>
                        {p.active ? t('pricing.promotions.on') : t('pricing.promotions.off')}
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => edit(p)} accessibilityRole="button" style={styles.secondary}>
                      <Text style={styles.secondaryText}>{t('pricing.promotions.edit')}</Text>
                    </Pressable>
                  </View>
                ))
              )}
            </ScrollView>
          ) : (
            <ScrollView style={styles.body}>
              <TextInput
                style={styles.input}
                value={draft.name}
                onChangeText={v => set('name', v)}
                placeholder={t('pricing.promotions.name')}
                accessibilityLabel={t('pricing.promotions.name')}
              />

              <Text style={styles.label}>{t('pricing.promotions.kindLabel')}</Text>
              <View style={styles.row}>
                {KINDS.map(k => (
                  <Pressable
                    key={k}
                    onPress={() => set('kind', k)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: draft.kind === k }}
                    style={[styles.chip, draft.kind === k && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, draft.kind === k && styles.chipTextOn]}>{t(`pricing.promotions.kind.${k}`)}</Text>
                  </Pressable>
                ))}
              </View>

              {draft.kind === 'bundle' ? (
                <>
                  <Text style={styles.label}>{t('pricing.promotions.bundleItem', { n: 1 })}</Text>
                  {scopeFields(draft.bundle[0], (k, v) => setSlot(0, k, v), t('pricing.promotions.bundleItem', { n: 1 }))}
                  <Text style={styles.label}>{t('pricing.promotions.bundleItem', { n: 2 })}</Text>
                  {scopeFields(draft.bundle[1], (k, v) => setSlot(1, k, v), t('pricing.promotions.bundleItem', { n: 2 }))}
                  <TextInput
                    style={styles.input}
                    value={draft.bundlePrice}
                    onChangeText={v => set('bundlePrice', v)}
                    keyboardType="decimal-pad"
                    placeholder={t('pricing.promotions.bundlePrice')}
                    accessibilityLabel={t('pricing.promotions.bundlePrice')}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.label}>{t('pricing.promotions.scopeLabel')}</Text>
                  {scopeFields(draft.scope, setScope, t('pricing.promotions.scopeLabel'))}
                </>
              )}

              {(draft.kind === 'season_sale' || draft.kind === 'second_piece') && (
                <TextInput
                  style={styles.input}
                  value={draft.percentOff}
                  onChangeText={v => set('percentOff', v)}
                  keyboardType="decimal-pad"
                  placeholder={t('pricing.promotions.percentOff')}
                  accessibilityLabel={t('pricing.promotions.percentOff')}
                />
              )}

              {draft.kind === 'buy_x_get_y' && (
                <View style={styles.row}>
                  <TextInput
                    style={[styles.input, styles.flex]}
                    value={draft.buyQty}
                    onChangeText={v => set('buyQty', v)}
                    keyboardType="number-pad"
                    placeholder={t('pricing.promotions.buyQty')}
                    accessibilityLabel={t('pricing.promotions.buyQty')}
                  />
                  <TextInput
                    style={[styles.input, styles.flex]}
                    value={draft.getQty}
                    onChangeText={v => set('getQty', v)}
                    keyboardType="number-pad"
                    placeholder={t('pricing.promotions.getQty')}
                    accessibilityLabel={t('pricing.promotions.getQty')}
                  />
                </View>
              )}

              <View style={styles.row}>
                <TextInput
                  style={[styles.input, styles.flex]}
                  value={draft.startsOn}
                  onChangeText={v => set('startsOn', v)}
                  placeholder={t('pricing.promotions.startsOn')}
                  accessibilityLabel={t('pricing.promotions.startsOn')}
                  autoCorrect={false}
                />
                <TextInput
                  style={[styles.input, styles.flex]}
                  value={draft.endsOn}
                  onChangeText={v => set('endsOn', v)}
                  placeholder={t('pricing.promotions.endsOn')}
                  accessibilityLabel={t('pricing.promotions.endsOn')}
                  autoCorrect={false}
                />
              </View>

              <TextInput
                style={styles.input}
                value={draft.priority}
                onChangeText={v => set('priority', v)}
                keyboardType="number-pad"
                placeholder={t('pricing.promotions.priority')}
                accessibilityLabel={t('pricing.promotions.priority')}
              />

              <View style={styles.row}>
                {(
                  [
                    ['stackable', draft.stackable],
                    ['allowManualDiscount', draft.allowManualDiscount],
                    ['active', draft.active],
                  ] as const
                ).map(([key, on]) => (
                  <Pressable
                    key={key}
                    onPress={() => set(key, !on)}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: on }}
                    style={[styles.chip, on && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>
                      {t(`pricing.promotions.flag.${key}`)}: {on ? t('pricing.promotions.on') : t('pricing.promotions.off')}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.row}>
                <Pressable onPress={() => setDraft(null)} accessibilityRole="button" style={styles.secondary}>
                  <Text style={styles.secondaryText}>{t('common.cancel')}</Text>
                </Pressable>
                <Pressable onPress={() => void save()} disabled={busy} accessibilityRole="button" style={styles.primary}>
                  <Text style={styles.primaryText}>{t('pricing.promotions.save')}</Text>
                </Pressable>
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: spacing.lg },
  card: { backgroundColor: lightColors.surface, borderRadius: borderRadius.lg, padding: spacing.lg, maxHeight: '90%', gap: spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 18, fontWeight: '700', color: lightColors.textPrimary },
  body: { flexGrow: 0 },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center', marginVertical: spacing.xs },
  flex: { flex: 1, minWidth: 120 },
  label: { color: lightColors.textSecondary, marginTop: spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: lightColors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    color: lightColors.textPrimary,
    marginVertical: spacing.xs,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: lightColors.border,
  },
  rowTitle: { color: lightColors.textPrimary, fontWeight: '600' },
  muted: { color: lightColors.textSecondary },
  chip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightColors.border,
  },
  chipOn: { backgroundColor: lightColors.primary, borderColor: lightColors.primary },
  chipText: { color: lightColors.textPrimary },
  chipTextOn: { color: lightColors.textOnPrimary },
  secondary: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  secondaryText: { color: lightColors.textSecondary },
  primary: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.md,
    backgroundColor: lightColors.primary,
    alignSelf: 'flex-start',
  },
  primaryText: { color: lightColors.textOnPrimary, fontWeight: '600' },
  error: { color: lightColors.error },
});
