/**
 * Hold, name, and resume sales. Holding saves the current basket under a name
 * and clears it. Resuming puts a held basket back into an empty sale.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Modal, View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { lightColors, spacing, typography, borderRadius } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { translateServiceError } from '../services/serviceErrorMessages';
import { heldSaleService, HeldSaleService, HeldSale } from '../services/HeldSaleService';
import type { BasketItem as StateBasketItem } from '../../basket/contexts/BasketStateProvider';
import type { BasketItem as ServiceBasketItem } from '../../basket/services/basket';

export interface HeldSalesModalProps {
  visible: boolean;
  onClose: () => void;
  /** The sale in progress; held as one named snapshot. */
  basketItems: StateBasketItem[];
  /** Empties the current basket after a hold. */
  onClearBasket: () => Promise<void>;
  /** Puts held lines into an empty basket. Rejects if the basket is not empty. */
  onResume: (lines: Omit<ServiceBasketItem, 'id'>[]) => Promise<void>;
  service?: Pick<HeldSaleService, 'hold' | 'list' | 'resume' | 'cancel'>;
}

export const HeldSalesModal: React.FC<HeldSalesModalProps> = ({
  visible,
  onClose,
  basketItems,
  onClearBasket,
  onResume,
  service = heldSaleService,
}) => {
  const { t } = useTranslate();
  const [name, setName] = useState('');
  const [held, setHeld] = useState<HeldSale[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setHeld(await service.list());
  }, [service]);

  useEffect(() => {
    if (visible) void reload();
  }, [visible, reload]);

  const holdCurrent = async () => {
    if (!name.trim()) return setMessage(t('apparel.hold.needName'));
    if (basketItems.length === 0) return setMessage(t('apparel.hold.needItems'));
    await service.hold({ name, items: basketItems });
    await onClearBasket();
    setName('');
    setMessage(null);
    await reload();
  };

  const resume = async (sale: HeldSale) => {
    try {
      // Restore first: if the basket refuses, the held sale stays held.
      await onResume(sale.items);
      await service.resume(sale.id);
      setMessage(null);
      onClose();
    } catch (err) {
      setMessage(translateServiceError(err, t) ?? t('apparel.hold.basketNotEmpty'));
    }
  };

  const cancel = async (sale: HeldSale) => {
    await service.cancel(sale.id);
    await reload();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('apparel.hold.title')}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('apparel.hold.close')}>
              <Text style={styles.link}>{t('apparel.hold.close')}</Text>
            </Pressable>
          </View>

          <Text style={styles.label}>{t('apparel.hold.nameLabel')}</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={t('apparel.hold.namePlaceholder')}
            placeholderTextColor={lightColors.textHint}
            style={styles.input}
            accessibilityLabel={t('apparel.hold.nameLabel')}
          />
          <Pressable onPress={holdCurrent} accessibilityRole="button" style={styles.primaryButton}>
            <Text style={styles.primaryText}>{t('apparel.hold.holdAction')}</Text>
          </Pressable>

          {message ? <Text style={styles.message}>{message}</Text> : null}

          <ScrollView style={styles.list}>
            {held.length === 0 ? <Text style={styles.empty}>{t('apparel.hold.empty')}</Text> : null}
            {held.map(sale => (
              <View key={sale.id} style={styles.row}>
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{sale.name}</Text>
                  <Text style={styles.rowMeta}>{t('apparel.hold.held', { time: sale.createdAt.toLocaleTimeString() })}</Text>
                </View>
                <Pressable onPress={() => resume(sale)} accessibilityRole="button" style={styles.smallButton}>
                  <Text style={styles.primaryText}>{t('apparel.hold.resume')}</Text>
                </Pressable>
                <Pressable onPress={() => cancel(sale)} accessibilityRole="button" style={styles.smallButton}>
                  <Text style={styles.link}>{t('apparel.hold.cancel')}</Text>
                </Pressable>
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
    maxHeight: '85%',
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: typography.fontSize.lg, fontWeight: '600', color: lightColors.textPrimary },
  label: { fontSize: typography.fontSize.sm, color: lightColors.textSecondary },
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
  list: { marginTop: spacing.xs },
  empty: { color: lightColors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.xs, gap: spacing.xs },
  rowText: { flex: 1 },
  rowTitle: { color: lightColors.textPrimary, fontWeight: '600' },
  rowMeta: { color: lightColors.textSecondary, fontSize: typography.fontSize.xs },
});
