import React, { useState } from 'react';
import { View, Text, Modal, Pressable, ScrollView, TextInput } from 'react-native';
import { formatMoney, sumMoney, subtractMoney } from '../../../shared/utils/money';
import { lightColors, interactionStyle } from '../../../shared/utils/theme';
import { Button } from '../../../shared/components/Button';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import type { PaymentLine as OrderPaymentLine } from '../../orders-sync/services/order/order';
import type { PaymentMode } from '../../payments/hooks/usePayment';
import type { TenderMethod } from '../../payments/domain/tenders';
import { normalizeGiftCardCode } from '../../payments/domain/tenders';
import { CheckoutModalHeader } from './CheckoutModalHeader';
import { checkoutModalStyles as styles } from './checkoutModalStyles';
import type { PaymentMethod } from './CheckoutModal';
import type { TenderLineInput } from '../domain/tenderLine';
import {
  customMethodName,
  referenceError,
  photoError,
  type CustomMethodLanguage,
  type CustomPaymentMethod,
} from '../../payments/domain/customPaymentMethods';
import { TransferProofCapture } from '../../payments/components/TransferProofCapture';

/** Button id used by the split-tender picker for each tender. */
const TENDER_BUTTON: Record<TenderMethod, PaymentMethod> = {
  cash: 'cash',
  card: 'terminal',
  store_credit: 'store_credit',
  loyalty: 'loyalty',
  gift_card: 'gift_card',
};

/** Translation key for a payment line's method. */
const lineMethodKey = (m: PaymentMethod | 'card_terminal' | 'gift_card'): string => {
  switch (m) {
    case 'cash':
      return 'payment.tenders.cash';
    case 'card':
    case 'terminal':
    case 'card_terminal':
      return 'payment.tenders.card';
    case 'store_credit':
      return 'payment.tenders.store_credit';
    case 'loyalty':
      return 'payment.tenders.loyalty';
    case 'gift_card':
      return 'payment.tenders.gift_card';
    default:
      return 'payment.tenders.card';
  }
};

interface SplitTenderStepProps {
  visible: boolean;
  orderTotal: number;
  paymentLines: OrderPaymentLine[];
  splitAmountStr: string;
  onSplitAmountChange: (value: string) => void;
  splitMethod: PaymentMethod;
  onSplitMethodChange: (method: PaymentMethod) => void;
  paymentMode: PaymentMode;
  /** Tenders the store has switched on. */
  enabledTenders?: TenderMethod[];
  /** Owner-defined methods the store shows at checkout (already filtered). */
  customMethods?: CustomPaymentMethod[];
  /** A saved method picked on the first checkout screen, selected as soon as this step opens. */
  initialCustomId?: string | null;
  customerEmail?: string;
  loyaltyPoints: number;
  storeCreditDollars: number;
  error: string | null;
  isProcessing: boolean;
  onAddPaymentLine?: (line: TenderLineInput) => void;
  onRemovePaymentLine?: (lineId: string) => void;
  onCompleteSplit?: () => void;
  onBack: () => void;
  onCancel: () => void;
}

/** Split-tender step — collected lines, running totals, add-payment form. */
export const SplitTenderStep: React.FC<SplitTenderStepProps> = ({
  visible,
  orderTotal,
  paymentLines,
  splitAmountStr,
  onSplitAmountChange,
  splitMethod,
  onSplitMethodChange,
  paymentMode,
  enabledTenders = ['cash', 'card', 'store_credit', 'loyalty', 'gift_card'],
  customMethods = [],
  initialCustomId = null,
  customerEmail,
  loyaltyPoints,
  storeCreditDollars,
  error,
  isProcessing,
  onAddPaymentLine,
  onRemovePaymentLine,
  onCompleteSplit,
  onBack,
  onCancel,
}) => {
  const currency = useCurrency();
  const { t, i18n } = useTranslate();
  const [giftCardCode, setGiftCardCode] = useState('');
  const [customId, setCustomId] = useState<string | null>(initialCustomId);
  const [reference, setReference] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const lang: CustomMethodLanguage = i18n?.language === 'ar' ? 'ar' : 'en';
  const customMethod = customMethods.find(m => m.id === customId) ?? null;
  const customBlocked = !!customMethod && (!!referenceError(customMethod, reference) || !!photoError(customMethod, photoUri));

  // Picking a built-in tender clears any custom method selection
  const selectBuiltIn = (m: PaymentMethod) => {
    setCustomId(null);
    onSplitMethodChange(m);
  };
  const collected = sumMoney(paymentLines.filter(p => p.amount > 0).map(p => p.amount));
  const remaining = Math.max(0, subtractMoney(orderTotal, collected));
  const splitAmount = parseFloat(splitAmountStr) || 0;
  const isSplitAmountValid = splitAmount > 0 && splitAmount <= remaining + 0.001;
  const isSettled = remaining <= 0.01;

  // Which tenders this sale can take right now.
  const offered = enabledTenders.filter(tender => {
    if (tender === 'card') return paymentMode !== 'cash_only';
    if (tender === 'store_credit') return !!customerEmail && storeCreditDollars > 0;
    if (tender === 'loyalty') return !!customerEmail && loyaltyPoints > 0;
    return true;
  });

  const isGiftCard = !customMethod && splitMethod === 'gift_card';
  const needsCode = isGiftCard && giftCardCode.trim().length === 0;

  const handleAddCustomLine = () => {
    if (!customMethod || !isSplitAmountValid || !onAddPaymentLine || customBlocked) return;
    onAddPaymentLine({
      method: 'other',
      amount: splitAmount,
      customMethodId: customMethod.id,
      customMethodName: customMethodName(customMethod, lang),
      ...(reference.trim() ? { reference: reference.trim() } : {}),
      ...(photoUri ? { proofPhotoUri: photoUri } : {}),
    });
    onSplitAmountChange('');
    setReference('');
    setPhotoUri(null);
    setCustomId(null);
  };

  const handleAddSplitLine = () => {
    if (customMethod) {
      handleAddCustomLine();
      return;
    }
    if (!isSplitAmountValid || !onAddPaymentLine || needsCode) return;
    const mappedMethod: TenderLineInput['method'] = splitMethod === 'terminal' ? 'card_terminal' : splitMethod;

    // For cash, the hook will trigger cash tendering
    // For card/terminal, the hook will process payment
    // For a gift card, the hook redeems the card using the typed code
    onAddPaymentLine({
      method: mappedMethod,
      amount: splitAmount,
      ...(isGiftCard ? { giftCardCode: normalizeGiftCardCode(giftCardCode) } : {}),
    });
    onSplitAmountChange('');
    if (isGiftCard) setGiftCardCode('');
  };

  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <CheckoutModalHeader title={t('payment.split.title')} onBack={onBack} onClose={onCancel} disabled={isProcessing} />

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {/* Order total */}
            <View style={styles.amountDueRow}>
              <Text style={styles.amountDueLabel}>{t('payment.split.orderTotal')}</Text>
              <Text style={styles.amountDueValue}>{formatMoney(orderTotal, currency.code)}</Text>
            </View>

            {/* Collected lines */}
            {paymentLines.length > 0 && (
              <View style={styles.splitLinesContainer}>
                {paymentLines.map(line => (
                  <View key={line.id} style={styles.splitLine}>
                    <Text style={styles.splitLineMethod}>{line.customMethodName ?? t(lineMethodKey(line.method as PaymentMethod))}</Text>
                    <Text style={styles.splitLineAmount}>{formatMoney(line.amount, currency.code)}</Text>
                    {onRemovePaymentLine && (
                      <Pressable
                        onPress={() => onRemovePaymentLine(line.id)}
                        style={state => [styles.splitLineRemove, interactionStyle(state)]}
                        accessibilityLabel={t('payment.split.removeLine')}
                        accessibilityRole="button"
                      >
                        <Text style={styles.splitLineRemoveText}>✕</Text>
                      </Pressable>
                    )}
                  </View>
                ))}
              </View>
            )}

            {/* Running totals */}
            <View style={styles.splitTotalsRow}>
              <View style={styles.splitTotalItem}>
                <Text style={styles.splitTotalLabel}>{t('payment.split.collected')}</Text>
                <Text style={[styles.splitTotalValue, { color: lightColors.success }]}>{formatMoney(collected, currency.code)}</Text>
              </View>
              <View style={styles.splitTotalItem}>
                <Text style={styles.splitTotalLabel}>{t('payment.split.remaining')}</Text>
                <Text style={[styles.splitTotalValue, { color: remaining > 0.01 ? lightColors.error : lightColors.success }]}>
                  {formatMoney(remaining, currency.code)}
                </Text>
              </View>
            </View>

            {/* Add payment line */}
            {!isSettled && (
              <View style={styles.splitAddSection}>
                <Text style={styles.sectionTitle}>{t('payment.split.addPayment')}</Text>
                <View style={styles.splitMethodRow}>
                  {offered
                    .filter(tender => tender === 'cash' || tender === 'card' || tender === 'gift_card')
                    .map(tender => {
                      const m = TENDER_BUTTON[tender];
                      return (
                        <Pressable
                          key={tender}
                          style={state => [
                            [styles.splitMethodButton, !customMethod && splitMethod === m && styles.splitMethodButtonSelected],
                            interactionStyle(state),
                          ]}
                          onPress={() => selectBuiltIn(m)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: !customMethod && splitMethod === m }}
                        >
                          <Text
                            style={[
                              styles.splitMethodButtonText,
                              !customMethod && splitMethod === m && styles.splitMethodButtonTextSelected,
                            ]}
                          >
                            {t(`payment.tenders.${tender}`)}
                          </Text>
                        </Pressable>
                      );
                    })}
                </View>
                {/* Store Credit / Loyalty buttons (only if customer attached and balance available) */}
                {offered.includes('store_credit') || offered.includes('loyalty') ? (
                  <View style={styles.splitMethodRow}>
                    {offered.includes('store_credit') && (
                      <Pressable
                        style={state => [
                          [styles.splitMethodButton, !customMethod && splitMethod === 'store_credit' && styles.splitMethodButtonSelected],
                          interactionStyle(state),
                        ]}
                        onPress={() => selectBuiltIn('store_credit')}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: !customMethod && splitMethod === 'store_credit' }}
                      >
                        <Text
                          style={[
                            styles.splitMethodButtonText,
                            !customMethod && splitMethod === 'store_credit' && styles.splitMethodButtonTextSelected,
                          ]}
                        >
                          {t('payment.split.credit', { amount: formatMoney(storeCreditDollars, currency.code) })}
                        </Text>
                      </Pressable>
                    )}
                    {offered.includes('loyalty') && (
                      <Pressable
                        style={state => [
                          [styles.splitMethodButton, !customMethod && splitMethod === 'loyalty' && styles.splitMethodButtonSelected],
                          interactionStyle(state),
                        ]}
                        onPress={() => selectBuiltIn('loyalty')}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: !customMethod && splitMethod === 'loyalty' }}
                      >
                        <Text
                          style={[
                            styles.splitMethodButtonText,
                            !customMethod && splitMethod === 'loyalty' && styles.splitMethodButtonTextSelected,
                          ]}
                        >
                          {t('payment.split.points', { points: loyaltyPoints })}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                ) : null}
                {customMethods.length > 0 && (
                  <View style={styles.splitMethodRow}>
                    {customMethods.map(m => {
                      const selected = customMethod?.id === m.id;
                      return (
                        <Pressable
                          key={m.id}
                          style={state => [
                            [styles.splitMethodButton, selected && styles.splitMethodButtonSelected],
                            interactionStyle(state),
                          ]}
                          onPress={() => setCustomId(m.id)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                        >
                          <Text style={[styles.splitMethodButtonText, selected && styles.splitMethodButtonTextSelected]}>
                            {customMethodName(m, lang)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
                {customMethod && (
                  <View style={styles.splitAddSection}>
                    <TextInput
                      style={styles.splitAmountInput}
                      value={reference}
                      onChangeText={setReference}
                      placeholder={t(
                        customMethod.requiresReference
                          ? 'paymentMethods.reference.requiredPlaceholder'
                          : 'paymentMethods.reference.placeholder'
                      )}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      accessibilityLabel={t('paymentMethods.reference.label')}
                    />
                    {customMethod.requiresReference && !reference.trim() && (
                      <Text style={styles.splitLineRemoveText}>{t('paymentMethods.reference.required')}</Text>
                    )}
                    {customMethod.requiresPhoto && (
                      <TransferProofCapture
                        photoUri={photoUri}
                        onCapture={setPhotoUri}
                        onClear={() => setPhotoUri(null)}
                        disabled={isProcessing}
                      />
                    )}
                  </View>
                )}
                {isGiftCard && (
                  <TextInput
                    style={styles.splitAmountInput}
                    value={giftCardCode}
                    onChangeText={setGiftCardCode}
                    placeholder={t('payment.giftCard.codePlaceholder')}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    accessibilityLabel={t('payment.giftCard.code')}
                  />
                )}
                <TextInput
                  style={styles.splitAmountInput}
                  value={splitAmountStr}
                  onChangeText={onSplitAmountChange}
                  placeholder={t('payment.split.amountPlaceholder', { amount: formatMoney(remaining, currency.code) })}
                  keyboardType="decimal-pad"
                  accessibilityLabel={t('payment.split.amountLabel')}
                />
                <Button
                  title={t('payment.split.addPayment')}
                  variant="primary"
                  fullWidth
                  onPress={handleAddSplitLine}
                  disabled={!isSplitAmountValid || isProcessing || needsCode || customBlocked}
                />
              </View>
            )}
          </ScrollView>

          <View style={styles.actions}>
            {error && (
              <Text style={styles.errorBanner} accessibilityRole="alert">
                {error}
              </Text>
            )}
            <Button
              title={isProcessing ? t('common.processing') : t('payment.split.completeSale')}
              variant="success"
              size="lg"
              fullWidth
              onPress={onCompleteSplit}
              loading={isProcessing}
              disabled={isProcessing || !isSettled || !onCompleteSplit}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};
