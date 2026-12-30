import React from 'react';
import { View, Text, Pressable } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { lightColors, interactionStyle } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { basketPanelStyles as styles } from './basketPanelStyles';
import { isPhoneCustomerKey } from '../../customers/domain/purchaseInsights';

interface BasketMetaRowProps {
  customerEmail?: string;
  customerName?: string;
  hasOrderNote: boolean;
  orderNoteVisible: boolean;
  hasDiscount?: boolean;
  discountVisible?: boolean;
  onAddCustomer: () => void;
  onRemoveCustomer: () => void;
  onToggleOrderNote: () => void;
  onToggleDiscount?: () => void;
}

/** Customer badge/add button + order-note + optional discount toggle row. */
export const BasketMetaRow: React.FC<BasketMetaRowProps> = ({
  customerEmail,
  customerName,
  hasOrderNote,
  orderNoteVisible,
  hasDiscount,
  discountVisible,
  onAddCustomer,
  onRemoveCustomer,
  onToggleOrderNote,
  onToggleDiscount,
}) => {
  const { t } = useTranslate();
  // Unnamed phone-only customers have no display name — never show the synthetic key.
  const customerLabel = customerName || (customerEmail && isPhoneCustomerKey(customerEmail) ? 'Phone customer' : customerEmail);
  return (
    <View style={styles.metaRow}>
      {customerEmail ? (
        <View style={styles.customerBadge}>
          <MaterialIcons name="person" size={16} color={lightColors.primary} />
          <Text style={styles.customerBadgeName} numberOfLines={1}>
            {customerLabel}
          </Text>
          <Pressable
            onPress={onRemoveCustomer}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel="Remove customer"
            accessibilityRole="button"
          >
            <MaterialIcons name="close" size={16} color={lightColors.textSecondary} />
          </Pressable>
        </View>
      ) : (
        <Pressable
          style={state => [styles.metaButton, interactionStyle(state)]}
          onPress={onAddCustomer}
          accessibilityLabel="Add customer to order"
          accessibilityRole="button"
        >
          <MaterialIcons name="person-add" size={16} color={lightColors.primary} />
          <Text style={styles.metaButtonText}>{t('basket.customer')}</Text>
        </Pressable>
      )}
      <Pressable
        style={state => [styles.metaButton, (orderNoteVisible || hasOrderNote) && styles.metaButtonActive, interactionStyle(state)]}
        onPress={onToggleOrderNote}
        accessibilityLabel="Order note"
        accessibilityRole="button"
      >
        <MaterialIcons name="sticky-note-2" size={16} color={hasOrderNote ? lightColors.primary : lightColors.textSecondary} />
        <Text style={styles.metaButtonText}>{t('basket.note')}</Text>
      </Pressable>
      {onToggleDiscount && (
        <Pressable
          style={state => [styles.metaButton, (discountVisible || hasDiscount) && styles.metaButtonActive, interactionStyle(state)]}
          onPress={onToggleDiscount}
          accessibilityLabel="Manual discount"
          accessibilityRole="button"
        >
          <MaterialIcons name="local-offer" size={16} color={hasDiscount ? lightColors.primary : lightColors.textSecondary} />
          <Text style={[styles.metaButtonText, hasDiscount && { color: lightColors.primary }]}>{t('basket.discount')}</Text>
        </Pressable>
      )}
    </View>
  );
};
