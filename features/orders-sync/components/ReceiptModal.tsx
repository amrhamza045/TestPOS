import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Pressable, Modal, ScrollView, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { lightColors, spacing, typography, borderRadius } from '../../../shared/utils/theme';
import { LocalOrder } from '../../basket/services/BasketServiceInterface';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import ReceiptTemplate from './ReceiptTemplate';
import { useTranslate } from '../../../shared/hooks/useTranslate';

interface ReceiptModalProps {
  visible: boolean;
  order: LocalOrder | null;
  /** gift = print without prices (gift receipt) */
  onPrint: (gift: boolean) => void;
  onClose: () => void;
}

const ReceiptModal: React.FC<ReceiptModalProps> = ({ visible, order, onPrint, onClose }) => {
  const [giftReceipt, setGiftReceipt] = useState(false);
  const { t } = useTranslate();
  const currency = useCurrency();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('receipt.close')} />
        <View style={styles.modalContent}>
          <Text style={styles.modalTitle}>{t('receipt.title')}</Text>

          <TouchableOpacity
            onPress={() => setGiftReceipt(g => !g)}
            style={{
              alignSelf: 'center',
              paddingHorizontal: 12,
              paddingVertical: 4,
              borderRadius: 12,
              backgroundColor: giftReceipt ? lightColors.primary : lightColors.divider,
              marginBottom: 6,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '600', color: giftReceipt ? lightColors.surface : lightColors.textPrimary }}>
              {giftReceipt ? t('receipt.gift.on') : t('receipt.gift.off')}
            </Text>
          </TouchableOpacity>

          <ScrollView style={styles.receiptScroll} showsVerticalScrollIndicator={false}>
            {order && <ReceiptTemplate order={order} currencySymbol={currency.symbol} hidePrices={giftReceipt} />}
          </ScrollView>

          <View style={styles.modalButtons}>
            <TouchableOpacity style={styles.modalCancelButton} onPress={onClose}>
              <Text style={styles.modalCancelText}>{t('receipt.close')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.printButton} onPress={() => onPrint(giftReceipt)}>
              <MaterialIcons name="print" size={18} color={lightColors.surface} />
              <Text style={styles.printText}>{t('receipt.print')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: lightColors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  modalContent: {
    backgroundColor: lightColors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    width: '90%',
    maxWidth: 450,
    maxHeight: '85%',
  },
  modalTitle: {
    fontSize: typography.fontSize.lg,
    fontWeight: '700',
    color: lightColors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  receiptScroll: {
    maxHeight: 400,
    marginVertical: spacing.sm,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  modalCancelButton: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: lightColors.divider,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: lightColors.textPrimary,
  },
  printButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: lightColors.success,
  },
  printText: {
    marginLeft: spacing.xs,
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: lightColors.surface,
  },
});

export default ReceiptModal;
