/**
 * Gift card counter: sell a card into the current sale, or check a card's balance.
 * Selling only adds a basket line. The card is created when the sale is paid.
 */
import React, { useState } from 'react';
import { View, Text, Modal, Pressable, TextInput, StyleSheet } from 'react-native';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { formatMoney } from '../../../shared/utils/money';
import { lightColors, spacing, borderRadius, typography } from '../../../shared/utils/theme';
import { giftCardService } from '../services/GiftCardService';
import { normalizeGiftCardCode, parseGiftCardAmount } from '../domain/tenders';
import { giftCardErrorKey } from '../../checkout/domain/tenderLine';

type Mode = 'sell' | 'balance';

interface GiftCardModalProps {
  visible: boolean;
  initialMode?: Mode;
  onClose: () => void;
  /** Adds a gift card sale line to the basket. */
  onSell: (amount: number) => Promise<void>;
}

export const GiftCardModal: React.FC<GiftCardModalProps> = ({ visible, initialMode = 'sell', onClose, onSell }) => {
  const { t } = useTranslate();
  const currency = useCurrency();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [amountText, setAmountText] = useState('');
  const [codeText, setCodeText] = useState('');
  const [balance, setBalance] = useState<number | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setAmountText('');
    setCodeText('');
    setBalance(null);
    setNotFound(false);
    setError(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSell = async () => {
    const amount = parseGiftCardAmount(amountText);
    if (amount === null) {
      setError(t('payment.giftCard.errors.invalidAmount'));
      return;
    }
    setBusy(true);
    try {
      await onSell(amount);
      handleClose();
    } catch (err) {
      setError(t(giftCardErrorKey((err as { code?: string }).code)));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckBalance = async () => {
    const code = normalizeGiftCardCode(codeText);
    if (!code) {
      setError(t('payment.giftCard.errors.codeRequired'));
      return;
    }
    setBusy(true);
    setError(null);
    setNotFound(false);
    try {
      const cents = await giftCardService.balanceCents(code);
      if (cents === null) {
        setBalance(null);
        setNotFound(true);
      } else {
        setBalance(cents / 100);
      }
    } catch (err) {
      setError(t(giftCardErrorKey((err as { code?: string }).code)));
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    reset();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title}>{t('payment.giftCard.title')}</Text>

          <View style={styles.tabs}>
            {(['sell', 'balance'] as Mode[]).map(m => (
              <Pressable
                key={m}
                onPress={() => switchMode(m)}
                style={[styles.tab, mode === m && styles.tabActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === m }}
              >
                <Text style={[styles.tabText, mode === m && styles.tabTextActive]}>
                  {m === 'sell' ? t('payment.giftCard.sell') : t('payment.giftCard.checkBalance')}
                </Text>
              </Pressable>
            ))}
          </View>

          {mode === 'sell' ? (
            <>
              <Text style={styles.label}>{t('payment.giftCard.amount', { currency: currency.code })}</Text>
              <TextInput
                style={styles.input}
                value={amountText}
                onChangeText={setAmountText}
                placeholder="0.00"
                placeholderTextColor={lightColors.textHint}
                keyboardType="decimal-pad"
                accessibilityLabel={t('payment.giftCard.amount', { currency: currency.code })}
              />
              <Text style={styles.hint}>{t('payment.giftCard.sellHint')}</Text>
            </>
          ) : (
            <>
              <Text style={styles.label}>{t('payment.giftCard.code')}</Text>
              <TextInput
                style={styles.input}
                value={codeText}
                onChangeText={setCodeText}
                placeholder="XXXX-XXXX-XXXX-XXXX"
                placeholderTextColor={lightColors.textHint}
                autoCapitalize="characters"
                autoCorrect={false}
                accessibilityLabel={t('payment.giftCard.code')}
              />
              {balance !== null && (
                <Text style={styles.result}>{t('payment.giftCard.balance', { amount: formatMoney(balance, currency.code) })}</Text>
              )}
              {notFound && <Text style={styles.error}>{t('payment.giftCard.errors.notFound')}</Text>}
            </>
          )}

          {error && <Text style={styles.error}>{error}</Text>}

          <View style={styles.actions}>
            <Pressable onPress={handleClose} style={styles.secondary} accessibilityRole="button" disabled={busy}>
              <Text style={styles.secondaryText}>{t('common.cancel')}</Text>
            </Pressable>
            <Pressable
              onPress={mode === 'sell' ? handleSell : handleCheckBalance}
              style={[styles.primary, busy && styles.disabled]}
              accessibilityRole="button"
              disabled={busy}
            >
              <Text style={styles.primaryText}>{mode === 'sell' ? t('payment.giftCard.addToSale') : t('payment.giftCard.check')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: spacing.lg },
  card: { backgroundColor: lightColors.surface, borderRadius: borderRadius.lg, padding: spacing.lg, gap: spacing.sm },
  title: { fontSize: typography.fontSize.xl, fontWeight: '700', color: lightColors.textPrimary },
  tabs: { flexDirection: 'row', gap: spacing.sm },
  tab: {
    flex: 1,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightColors.border,
    alignItems: 'center',
  },
  tabActive: { borderColor: lightColors.primary, backgroundColor: lightColors.primary + '15' },
  tabText: { color: lightColors.textSecondary, fontWeight: '600' },
  tabTextActive: { color: lightColors.primary },
  label: { color: lightColors.textSecondary, fontSize: 13 },
  input: {
    borderWidth: 1,
    borderColor: lightColors.border,
    borderRadius: borderRadius.md,
    padding: spacing.sm,
    fontSize: 16,
    color: lightColors.textPrimary,
  },
  hint: { color: lightColors.textSecondary, fontSize: 12 },
  result: { color: lightColors.success, fontWeight: '700', fontSize: 16 },
  error: { color: lightColors.error, fontSize: 13 },
  actions: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end', marginTop: spacing.sm },
  secondary: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  secondaryText: { color: lightColors.textSecondary, fontWeight: '600' },
  primary: {
    backgroundColor: lightColors.primary,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.md,
  },
  primaryText: { color: '#fff', fontWeight: '700' },
  disabled: { opacity: 0.5 },
});
