/**
 * Layaways: reserve the current basket against a deposit, take balance
 * payments, complete into a sale once paid in full, or cancel (refund due).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Modal, View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { lightColors, spacing, typography, borderRadius } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { translateServiceError } from '../services/serviceErrorMessages';
import { layawayService, LayawayService, Layaway } from '../services/LayawayService';
import { salespersonService } from '../services/SalespersonService';
import type { BasketItem as StateBasketItem } from '../../basket/contexts/BasketStateProvider';
import type { LayawayDepositPayment } from '../domain/layawayReceipt';

type Service = Pick<LayawayService, 'create' | 'listOpen' | 'addPayment' | 'complete' | 'cancel'>;

export interface LayawayModalProps {
  visible: boolean;
  onClose: () => void;
  basketItems: StateBasketItem[];
  onClearBasket: () => Promise<void>;
  service?: Service;
  settle?: (layaway: Layaway) => Promise<string>;
  /** Called after a deposit is recorded, so the caller can print the deposit receipt */
  onDepositPaid?: (payment: LayawayDepositPayment) => void;
}

const DEFAULT_METHOD = 'cash';

export const LayawayModal: React.FC<LayawayModalProps> = ({
  visible,
  onClose,
  basketItems,
  onClearBasket,
  service = layawayService,
  settle,
  onDepositPaid,
}) => {
  const { t } = useTranslate();
  const [open, setOpen] = useState<Layaway[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deposit, setDeposit] = useState('');
  const [dueDays, setDueDays] = useState('');
  const [payment, setPayment] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setOpen(await service.listOpen());
  }, [service]);

  useEffect(() => {
    if (visible) void reload();
  }, [visible, reload]);

  const fail = (key: string, err?: unknown) =>
    setMessage(`${t(key)}${translateServiceError(err, t) ? ` ${translateServiceError(err, t)}` : ''}`);
  const selected = open.find(l => l.id === selectedId) ?? null;

  const create = async () => {
    try {
      const days = dueDays.trim() ? Number(dueDays) : undefined;
      if (days !== undefined && (!Number.isFinite(days) || days <= 0)) return fail('apparel.layaway.errors.dueDays');
      const layaway = await service.create({
        items: basketItems,
        deposit: Number(deposit),
        depositMethod: DEFAULT_METHOD,
        dueDate: days ? new Date(Date.now() + days * 86400000) : undefined,
        salespersonId: (await salespersonService.getActiveForSale())?.id,
      });
      await onClearBasket();
      setDeposit('');
      setDueDays('');
      setSelectedId(layaway.id);
      setMessage(null);
      await reload();
    } catch (err) {
      fail('apparel.layaway.errors.create', err);
    }
  };

  const takePayment = async () => {
    if (!selected) return;
    try {
      const updated = await service.addPayment(selected.id, Number(payment), DEFAULT_METHOD);
      if (updated && onDepositPaid) {
        onDepositPaid({
          layawayId: updated.id,
          amount: Number(payment),
          method: DEFAULT_METHOD,
          total: updated.total,
          paid: updated.amountPaid,
          balance: updated.balanceDue,
          dueDate: updated.dueDate,
          customerName: updated.customerName,
        });
      }
      setPayment('');
      setMessage(null);
      await reload();
    } catch (err) {
      fail('apparel.layaway.errors.payment', err);
    }
  };

  const complete = async () => {
    if (!selected || !settle) return;
    try {
      await service.complete(selected.id, settle);
      setSelectedId(null);
      setMessage(null);
      await reload();
    } catch (err) {
      fail('apparel.layaway.errors.complete', err);
    }
  };

  const cancel = async () => {
    if (!selected) return;
    try {
      const { refundDue } = await service.cancel(selected.id);
      setSelectedId(null);
      setMessage(t('apparel.layaway.refundDue', { amount: refundDue.toFixed(2) }));
      await reload();
    } catch (err) {
      fail('apparel.layaway.errors.cancel', err);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('apparel.layaway.title')}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('apparel.layaway.close')}>
              <Text style={styles.link}>{t('apparel.layaway.close')}</Text>
            </Pressable>
          </View>

          <Text style={styles.section}>{t('apparel.layaway.newTitle')}</Text>
          <TextInput
            value={deposit}
            onChangeText={setDeposit}
            keyboardType="decimal-pad"
            placeholder={t('apparel.layaway.depositPlaceholder')}
            placeholderTextColor={lightColors.textHint}
            style={styles.input}
            accessibilityLabel={t('apparel.layaway.depositLabel')}
          />
          <TextInput
            value={dueDays}
            onChangeText={setDueDays}
            keyboardType="number-pad"
            placeholder={t('apparel.layaway.dueDaysPlaceholder')}
            placeholderTextColor={lightColors.textHint}
            style={styles.input}
            accessibilityLabel={t('apparel.layaway.dueDaysLabel')}
          />
          <Pressable onPress={create} accessibilityRole="button" style={styles.primaryButton}>
            <Text style={styles.primaryText}>{t('apparel.layaway.create')}</Text>
          </Pressable>

          {message ? <Text style={styles.message}>{message}</Text> : null}

          <ScrollView style={styles.list}>
            {open.length === 0 ? <Text style={styles.empty}>{t('apparel.layaway.empty')}</Text> : null}
            {open.map(layaway => (
              <Pressable
                key={layaway.id}
                onPress={() => setSelectedId(layaway.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: layaway.id === selectedId }}
                style={[styles.row, layaway.id === selectedId && styles.rowSelected]}
              >
                <Text style={styles.rowTitle}>{layaway.items.map(i => i.name).join(', ')}</Text>
                <Text style={styles.rowMeta}>
                  {t('apparel.layaway.balance', { paid: layaway.amountPaid.toFixed(2), balance: layaway.balanceDue.toFixed(2) })}
                </Text>
                {layaway.dueDate ? (
                  <Text style={[styles.rowMeta, layaway.dueDate.getTime() < Date.now() && styles.overdue]}>
                    {t('apparel.layaway.due', { date: layaway.dueDate.toLocaleDateString() })}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </ScrollView>

          {selected ? (
            <View style={styles.actions}>
              <TextInput
                value={payment}
                onChangeText={setPayment}
                keyboardType="decimal-pad"
                placeholder={t('apparel.layaway.paymentPlaceholder')}
                placeholderTextColor={lightColors.textHint}
                style={[styles.input, { flex: 1 }]}
                accessibilityLabel={t('apparel.layaway.paymentLabel')}
              />
              <Pressable onPress={takePayment} accessibilityRole="button" style={styles.smallButton}>
                <Text style={styles.link}>{t('apparel.layaway.pay')}</Text>
              </Pressable>
              {selected.balanceDue === 0 && settle ? (
                <Pressable onPress={complete} accessibilityRole="button" style={styles.smallButton}>
                  <Text style={styles.link}>{t('apparel.layaway.complete')}</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={cancel} accessibilityRole="button" style={styles.smallButton}>
                <Text style={styles.link}>{t('apparel.layaway.cancel')}</Text>
              </Pressable>
            </View>
          ) : null}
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
  section: { fontSize: typography.fontSize.sm, fontWeight: '600', color: lightColors.textPrimary },
  input: {
    borderWidth: 1,
    borderColor: lightColors.border,
    borderRadius: borderRadius.sm,
    padding: spacing.sm,
    color: lightColors.textPrimary,
  },
  primaryButton: { backgroundColor: lightColors.primary, borderRadius: borderRadius.sm, padding: spacing.sm, alignItems: 'center' },
  primaryText: { color: lightColors.textOnPrimary, fontWeight: '600' },
  smallButton: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  link: { color: lightColors.primary, fontWeight: '600' },
  message: { color: lightColors.error, fontSize: typography.fontSize.sm },
  list: { maxHeight: 220 },
  empty: { color: lightColors.textSecondary },
  row: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: lightColors.border,
  },
  rowSelected: { borderColor: lightColors.primary, borderWidth: 2 },
  rowTitle: { color: lightColors.textPrimary, fontWeight: '600' },
  rowMeta: { color: lightColors.textSecondary, fontSize: typography.fontSize.xs },
  overdue: { color: lightColors.error },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
});
