/**
 * Alteration requests against a sold line (e.g. hemming): pick the order and
 * line, add the note, fee and due date, then move the request through its
 * status flow until it is collected.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Modal, View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { lightColors, spacing, typography, borderRadius } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { translateServiceError } from '../services/serviceErrorMessages';
import { alterationService, AlterationService, Alteration, AlterationStatus } from '../services/AlterationService';
import type { LocalOrder } from '../../orders-sync/services/order/order';

type Service = Pick<AlterationService, 'create' | 'listOpen' | 'updateStatus'>;

/** Next status moves offered for each status (mirrors the service rules). */
const NEXT: Record<AlterationStatus, AlterationStatus[]> = {
  requested: ['in_progress', 'cancelled'],
  in_progress: ['ready', 'cancelled'],
  ready: ['collected', 'cancelled'],
  collected: [],
  cancelled: [],
};

export interface AlterationModalProps {
  visible: boolean;
  onClose: () => void;
  /** Orders the cashier can raise an alteration against. */
  orders: LocalOrder[];
  service?: Service;
}

export const AlterationModal: React.FC<AlterationModalProps> = ({ visible, onClose, orders, service = alterationService }) => {
  const { t } = useTranslate();
  const [open, setOpen] = useState<Alteration[]>([]);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [itemIndex, setItemIndex] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [fee, setFee] = useState('');
  const [dueDays, setDueDays] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const reload = useCallback(async () => setOpen(await service.listOpen()), [service]);

  useEffect(() => {
    if (visible) void reload();
  }, [visible, reload]);

  const order = orders.find(o => o.id === orderId) ?? null;

  const create = async () => {
    if (!order || itemIndex === null) return setMessage(t('apparel.alteration.errors.pickItem'));
    const item = order.items[itemIndex];
    try {
      const days = dueDays.trim() ? Number(dueDays) : undefined;
      if (days !== undefined && (!Number.isFinite(days) || days <= 0)) return setMessage(t('apparel.alteration.errors.dueDays'));
      await service.create({
        orderId: order.id,
        orderItemId: item.id,
        productName: item.name,
        note,
        fee: fee.trim() ? Number(fee) : 0,
        dueDate: days ? new Date(Date.now() + days * 86400000) : undefined,
      });
      setNote('');
      setFee('');
      setDueDays('');
      setItemIndex(null);
      setMessage(null);
      await reload();
    } catch (err) {
      setMessage(`${t('apparel.alteration.errors.create')}${translateServiceError(err, t) ? ` ${translateServiceError(err, t)}` : ''}`);
    }
  };

  const move = async (alteration: Alteration, next: AlterationStatus) => {
    try {
      await service.updateStatus(alteration.id, next);
      setMessage(null);
      await reload();
    } catch (err) {
      setMessage(`${t('apparel.alteration.errors.status')}${translateServiceError(err, t) ? ` ${translateServiceError(err, t)}` : ''}`);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('apparel.alteration.title')}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('apparel.alteration.close')}>
              <Text style={styles.link}>{t('apparel.alteration.close')}</Text>
            </Pressable>
          </View>

          <ScrollView>
            <Text style={styles.section}>{t('apparel.alteration.newTitle')}</Text>
            <View style={styles.chips}>
              {orders.slice(0, 20).map(o => (
                <Pressable
                  key={o.id}
                  onPress={() => {
                    setOrderId(o.id);
                    setItemIndex(null);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: o.id === orderId }}
                  style={[styles.chip, o.id === orderId && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, o.id === orderId && styles.chipTextSelected]}>#{o.id.slice(-8)}</Text>
                </Pressable>
              ))}
            </View>

            {order ? (
              <View style={styles.chips}>
                {order.items.map((item, index) => (
                  <Pressable
                    key={`${item.id ?? index}`}
                    onPress={() => setItemIndex(index)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: itemIndex === index }}
                    style={[styles.chip, itemIndex === index && styles.chipSelected]}
                  >
                    <Text style={[styles.chipText, itemIndex === index && styles.chipTextSelected]}>{item.name}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={t('apparel.alteration.notePlaceholder')}
              placeholderTextColor={lightColors.textHint}
              style={styles.input}
              accessibilityLabel={t('apparel.alteration.noteLabel')}
            />
            <View style={styles.row}>
              <TextInput
                value={fee}
                onChangeText={setFee}
                keyboardType="decimal-pad"
                placeholder={t('apparel.alteration.feePlaceholder')}
                placeholderTextColor={lightColors.textHint}
                style={[styles.input, { flex: 1 }]}
                accessibilityLabel={t('apparel.alteration.feeLabel')}
              />
              <TextInput
                value={dueDays}
                onChangeText={setDueDays}
                keyboardType="number-pad"
                placeholder={t('apparel.alteration.dueDaysPlaceholder')}
                placeholderTextColor={lightColors.textHint}
                style={[styles.input, { flex: 1 }]}
                accessibilityLabel={t('apparel.alteration.dueDaysLabel')}
              />
            </View>
            <Pressable onPress={create} accessibilityRole="button" style={styles.primaryButton}>
              <Text style={styles.primaryText}>{t('apparel.alteration.create')}</Text>
            </Pressable>

            {message ? <Text style={styles.message}>{message}</Text> : null}

            <Text style={styles.section}>{t('apparel.alteration.openTitle')}</Text>
            {open.length === 0 ? <Text style={styles.empty}>{t('apparel.alteration.empty')}</Text> : null}
            {open.map(alteration => (
              <View key={alteration.id} style={styles.card}>
                <Text style={styles.rowTitle}>{alteration.productName}</Text>
                <Text style={styles.rowMeta}>{alteration.note}</Text>
                <Text style={styles.rowMeta}>
                  {t('apparel.alteration.statusLine', {
                    status: t(`apparel.alteration.status.${alteration.status}`),
                    fee: alteration.fee.toFixed(2),
                  })}
                </Text>
                <View style={styles.row}>
                  {NEXT[alteration.status].map(next => (
                    <Pressable key={next} onPress={() => move(alteration, next)} accessibilityRole="button" style={styles.smallButton}>
                      <Text style={styles.link}>{t(`apparel.alteration.move.${next}`)}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: spacing.md },
  container: {
    backgroundColor: lightColors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    gap: spacing.sm,
    maxHeight: '90%',
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: typography.fontSize.lg, fontWeight: '600', color: lightColors.textPrimary },
  section: { fontSize: typography.fontSize.sm, fontWeight: '600', color: lightColors.textPrimary, marginTop: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.round,
    borderWidth: 1,
    borderColor: lightColors.border,
  },
  chipSelected: { backgroundColor: lightColors.primary, borderColor: lightColors.primary },
  chipText: { color: lightColors.textPrimary, fontSize: typography.fontSize.sm },
  chipTextSelected: { color: lightColors.textOnPrimary },
  input: {
    borderWidth: 1,
    borderColor: lightColors.border,
    borderRadius: borderRadius.sm,
    padding: spacing.sm,
    color: lightColors.textPrimary,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  primaryButton: { backgroundColor: lightColors.primary, borderRadius: borderRadius.sm, padding: spacing.sm, alignItems: 'center' },
  primaryText: { color: lightColors.textOnPrimary, fontWeight: '600' },
  smallButton: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  link: { color: lightColors.primary, fontWeight: '600' },
  message: { color: lightColors.error, fontSize: typography.fontSize.sm },
  empty: { color: lightColors.textSecondary },
  card: { borderWidth: 1, borderColor: lightColors.border, borderRadius: borderRadius.sm, padding: spacing.sm, gap: 2 },
  rowTitle: { color: lightColors.textPrimary, fontWeight: '600' },
  rowMeta: { color: lightColors.textSecondary, fontSize: typography.fontSize.xs },
});
