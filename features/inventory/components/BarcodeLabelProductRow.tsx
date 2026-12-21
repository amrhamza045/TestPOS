import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { formatMoney } from '../../../shared/utils/money';

export interface ProductSelection {
  productId: string;
  variantId?: string;
  name: string;
  sku?: string;
  barcode?: string;
  price?: number;
  selected: boolean;
  quantity: number;
  quantityInput?: string;
}

interface BarcodeLabelProductRowProps {
  item: ProductSelection;
  currencyCode: string;
  onToggle: (productId: string) => void;
  onQuantityChange: (productId: string, quantity: string) => void;
}

/** Selectable product row for barcode label printing — checkbox + qty input when selected. */
export const BarcodeLabelProductRow: React.FC<BarcodeLabelProductRowProps> = ({ item, currencyCode, onToggle, onQuantityChange }) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <TouchableOpacity style={[styles.productCard, item.selected && styles.productCardSelected]} onPress={() => onToggle(item.productId)}>
      <View style={styles.productHeader}>
        <View style={styles.checkbox}>
          <MaterialIcons
            name={item.selected ? 'check-box' : 'check-box-outline-blank'}
            size={24}
            color={item.selected ? colors.primary : colors.textSecondary}
          />
        </View>
        <View style={styles.productInfo}>
          <Text style={styles.productName}>{item.name}</Text>
          {item.sku ? (
            <Text style={styles.productSku}>
              {t('inventory.skuLabel')}: {item.sku}
            </Text>
          ) : null}
          {item.barcode && item.barcode !== item.sku ? (
            <Text style={styles.productSku}>
              {t('inventory.barcodeLabel')}: {item.barcode}
            </Text>
          ) : null}
          {item.price !== undefined ? <Text style={styles.productPrice}>{formatMoney(item.price, currencyCode)}</Text> : null}
        </View>
        {item.selected ? (
          <View style={styles.quantityContainer}>
            <Text style={styles.quantityLabel}>{t('inventory.labels.qtyLabel')}</Text>
            <TextInput
              style={styles.quantityInput}
              value={item.quantityInput !== undefined ? item.quantityInput : item.quantity.toString()}
              onChangeText={val => onQuantityChange(item.productId, val)}
              keyboardType="number-pad"
              selectTextOnFocus
              accessibilityLabel={t('inventory.labels.qtyAccessibility', { name: item.name })}
            />
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
};

const createStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    productCard: {
      backgroundColor: colors.surface,
      borderRadius: borderRadius.lg,
      padding: spacing.md,
      marginBottom: spacing.sm,
      borderWidth: 2,
      borderColor: colors.background,
      ...elevation.low,
    },
    productCardSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.hover,
    },
    productHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    checkbox: {
      width: 24,
      height: 24,
    },
    productInfo: {
      flex: 1,
    },
    productName: {
      fontSize: typography.fontSize.md,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: spacing.xs,
    },
    productSku: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
      marginBottom: spacing.xs,
    },
    productPrice: {
      fontSize: typography.fontSize.sm,
      color: colors.success,
      fontWeight: '600',
    },
    quantityContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    quantityLabel: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
    },
    quantityInput: {
      width: 56,
      height: 36,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.sm,
      textAlign: 'center',
      fontSize: typography.fontSize.sm,
      color: colors.textPrimary,
      backgroundColor: colors.inputBackground,
    },
  });
