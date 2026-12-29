import React, { useEffect } from 'react';
import { View, Text, Modal, Pressable, ScrollView } from 'react-native';
import { formatMoney } from '../../../shared/utils/money';
import { interactionStyle } from '../../../shared/utils/theme';
import { Button } from '../../../shared/components/Button';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import type { PaymentMode } from '../../payments/hooks/usePayment';
import { PaymentProvider } from '../../payments/services/PaymentServiceFactory';
import { CheckoutModalHeader } from './CheckoutModalHeader';
import { checkoutModalStyles as styles } from './checkoutModalStyles';
import type { PaymentMethod } from './CheckoutModal';
import type { TenderMethod } from '../../payments/domain/tenders';
import { CustomerInsightsCard } from '../../customers/components/CustomerInsightsCard';
import { CouponField } from './CouponField';
import { customMethodName, type CustomMethodLanguage, type CustomPaymentMethod } from '../../payments/domain/customPaymentMethods';

// ---------------------------------------------------------------------------
// Provider → human-readable label + icon
// ---------------------------------------------------------------------------

const PROVIDER_LABEL: Record<PaymentProvider, string> = {
  [PaymentProvider.STRIPE_NFC]: 'Stripe NFC',
  [PaymentProvider.STRIPE]: 'Stripe Terminal',
  [PaymentProvider.SQUARE]: 'Square',
  [PaymentProvider.ADYEN]: 'Adyen',
  [PaymentProvider.TAP_PAYMENTS]: 'Tap Payments',
  [PaymentProvider.INSTORE_API]: 'Instore PED',
};

const PROVIDER_ICON: Record<PaymentProvider, string> = {
  [PaymentProvider.STRIPE_NFC]: '📲',
  [PaymentProvider.STRIPE]: '💳',
  [PaymentProvider.SQUARE]: '🟦',
  [PaymentProvider.ADYEN]: '💳',
  [PaymentProvider.TAP_PAYMENTS]: '📲',
  [PaymentProvider.INSTORE_API]: '🏪',
};

// ---------------------------------------------------------------------------
// Build the available payment method list for the current context
// ---------------------------------------------------------------------------

interface MethodEntry {
  id: PaymentMethod;
  label: string;
  icon: string;
  description: string;
}

/**
 * The methods offered at the first checkout screen. Cash and the card terminal are
 * each shown only when the store has that tender switched on.
 */
function buildMethodList(
  paymentMode: PaymentMode,
  activeProvider: PaymentProvider | undefined,
  terminalConnected: boolean,
  enabled: readonly TenderMethod[],
  t: (key: string, options?: Record<string, unknown>) => string
): MethodEntry[] {
  const methods: MethodEntry[] = [];

  // Cash is available on every device, unless the store has switched it off.
  if (enabled.includes('cash')) {
    methods.push({
      id: 'cash',
      label: t('payment.tenders.cash'),
      icon: '💵',
      description: t('payment.methods.cashDescription'),
    });
  }

  // A card terminal is available whenever a non-cash mode is active:
  // tap-to-pay SDK on mobile, or a store-api PED on any platform.
  if (enabled.includes('card') && paymentMode !== 'cash_only' && activeProvider) {
    const providerLabel = PROVIDER_LABEL[activeProvider] ?? activeProvider;
    const providerIcon = PROVIDER_ICON[activeProvider] ?? '📱';
    const isNfc = activeProvider === PaymentProvider.STRIPE_NFC || activeProvider === PaymentProvider.TAP_PAYMENTS;
    methods.push({
      id: 'terminal',
      label: isNfc
        ? t('payment.methods.tapToPay', { provider: providerLabel })
        : t('payment.methods.cardTerminal', { provider: providerLabel }),
      icon: providerIcon,
      description: terminalConnected
        ? isNfc
          ? t('payment.methods.nfcDescription')
          : t('payment.methods.terminalDescription')
        : t('payment.methods.terminalOffline'),
    });
  }

  return methods;
}

interface MethodSelectStepProps {
  /** Owner-defined methods to show as one-tap buttons (already filtered for checkout). */
  customMethods?: CustomPaymentMethod[];
  /** Pays the balance with this method right away. */
  onSelectCustom?: (method: CustomPaymentMethod) => void;
  visible: boolean;
  orderId: string;
  orderTotal: number;
  orderSubtotal: number;
  orderTax: number;
  itemCount: number;
  selectedMethod: PaymentMethod;
  onSelectMethod: (method: PaymentMethod) => void;
  terminalConnected: boolean;
  paymentMode: PaymentMode;
  activeProvider?: PaymentProvider;
  customerEmail?: string;
  loyaltyPoints: number;
  storeCreditDollars: number;
  error: string | null;
  isProcessing: boolean;
  onConfirm: () => void;
  onSplit: () => void;
  onCancel: () => void;
  /** Coupon entry; omit to hide the field. */
  couponCode?: string;
  onApplyCoupon?: (code: string) => Promise<void>;
  /** Tenders the store has switched on. Defaults to all. */
  enabledTenders?: TenderMethod[];
}

/** Method-selection step — order summary card plus payment method radio list. */
export const MethodSelectStep: React.FC<MethodSelectStepProps> = ({
  visible,
  orderId,
  orderTotal,
  orderSubtotal,
  orderTax,
  itemCount,
  selectedMethod,
  onSelectMethod,
  terminalConnected,
  paymentMode,
  activeProvider,
  customerEmail,
  loyaltyPoints,
  storeCreditDollars,
  error,
  isProcessing,
  onConfirm,
  onSplit,
  onCancel,
  couponCode,
  onApplyCoupon,
  enabledTenders = ['cash', 'card', 'store_credit', 'loyalty', 'gift_card'],
  customMethods = [],
  onSelectCustom,
}) => {
  const currency = useCurrency();
  const { t, i18n } = useTranslate();
  const methodLang: CustomMethodLanguage = i18n?.language === 'ar' ? 'ar' : 'en';
  const availableMethods = buildMethodList(paymentMode, activeProvider, terminalConnected, enabledTenders, t);

  // If the selected method is switched off or no longer offered, move to the first one that is.
  useEffect(() => {
    if (availableMethods.length > 0 && !availableMethods.some(m => m.id === selectedMethod)) {
      onSelectMethod(availableMethods[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableMethods.map(m => m.id).join(','), selectedMethod]);

  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent>
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <CheckoutModalHeader title={t('checkout.completeOrder')} onClose={onCancel} disabled={isProcessing} />

          <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
            {/* Order Summary */}
            <View style={styles.summaryCard}>
              <Text style={styles.orderRef}>{t('checkout.orderRef', { ref: orderId.slice(-8) })}</Text>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>{t('checkout.items')}</Text>
                <Text style={styles.summaryValue}>{itemCount}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>{t('checkout.subtotal')}</Text>
                <Text style={styles.summaryValue}>{formatMoney(orderSubtotal, currency.code)}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>{t('checkout.tax')}</Text>
                <Text style={styles.summaryValue}>{formatMoney(orderTax, currency.code)}</Text>
              </View>
              <View style={[styles.summaryRow, styles.totalRow]}>
                <Text style={styles.totalLabel}>{t('checkout.total')}</Text>
                <Text style={styles.totalValue}>{formatMoney(orderTotal, currency.code)}</Text>
              </View>

              {onApplyCoupon && <CouponField appliedCode={couponCode} disabled={isProcessing} onApply={onApplyCoupon} />}

              {/* Loyalty & Store Credit Info */}
              {customerEmail && (loyaltyPoints > 0 || storeCreditDollars > 0) && (
                <View style={styles.loyaltyInfo}>
                  {loyaltyPoints > 0 && (
                    <View style={styles.loyaltyRow}>
                      <Text style={styles.loyaltyIcon}>⭐</Text>
                      <Text style={styles.loyaltyText}>{t('checkout.loyaltyPointsAvailable', { points: loyaltyPoints })}</Text>
                    </View>
                  )}
                  {storeCreditDollars > 0 && (
                    <View style={styles.loyaltyRow}>
                      <Text style={styles.loyaltyIcon}>💳</Text>
                      <Text style={styles.loyaltyText}>
                        {t('checkout.storeCreditAvailable', { amount: formatMoney(storeCreditDollars, currency.code) })}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            {/* Who is buying: visits, spend, usual size, recent purchases */}
            {customerEmail && <CustomerInsightsCard email={customerEmail} />}

            {/* Payment Method Selection */}
            <Text style={styles.sectionTitle}>{t('checkout.paymentMethod')}</Text>
            <View style={styles.paymentMethods}>
              {availableMethods.map(method => {
                const isSelected = selectedMethod === method.id;
                const isDisabled = method.id === 'terminal' && !terminalConnected;

                return (
                  <Pressable
                    key={method.id}
                    style={state => [
                      [styles.paymentOption, isSelected && styles.paymentOptionSelected, isDisabled && styles.paymentOptionDisabled],
                      interactionStyle(state),
                    ]}
                    onPress={() => !isDisabled && onSelectMethod(method.id)}
                    disabled={isDisabled}
                    accessibilityLabel={t('payment.methods.payWith', { method: method.label })}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected, disabled: isDisabled }}
                    accessibilityHint={method.description}
                  >
                    <Text style={styles.paymentIcon}>{method.icon}</Text>
                    <View style={styles.paymentInfo}>
                      <Text style={[styles.paymentLabel, isSelected && styles.paymentLabelSelected]}>{method.label}</Text>
                      <Text style={styles.paymentDescription}>{method.description}</Text>
                    </View>
                    {isSelected && <Text style={styles.checkIcon}>✓</Text>}
                  </Pressable>
                );
              })}
              {onSelectCustom &&
                customMethods.map(method => (
                  <Pressable
                    key={method.id}
                    style={state => [styles.paymentOption, interactionStyle(state)]}
                    onPress={() => onSelectCustom(method)}
                    accessibilityLabel={t('payment.methods.payWith', { method: customMethodName(method, methodLang) })}
                    accessibilityRole="button"
                  >
                    <Text style={styles.paymentIcon}>🧾</Text>
                    <View style={styles.paymentInfo}>
                      <Text style={styles.paymentLabel}>{customMethodName(method, methodLang)}</Text>
                      <Text style={styles.paymentDescription}>{t('paymentMethods.quickPayDescription')}</Text>
                    </View>
                  </Pressable>
                ))}
            </View>
          </ScrollView>

          {/* Actions */}
          <View style={styles.actions}>
            {error && (
              <Text style={styles.errorBanner} accessibilityRole="alert">
                {error}
              </Text>
            )}
            <Button
              title={
                isProcessing
                  ? t('common.processing')
                  : selectedMethod === 'cash'
                    ? t('checkout.enterCashAmount')
                    : t('checkout.pay', { amount: formatMoney(orderTotal, currency.code) })
              }
              variant="success"
              size="lg"
              fullWidth
              onPress={onConfirm}
              loading={isProcessing}
              disabled={isProcessing}
            />
            <Button title={t('payment.split.title')} variant="outline" size="lg" fullWidth onPress={onSplit} disabled={isProcessing} />
          </View>
        </View>
      </View>
    </Modal>
  );
};
