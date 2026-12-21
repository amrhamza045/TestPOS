import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { spacing, typography, borderRadius, elevation } from '../../../shared/utils/theme';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { formatMoney } from '../../../shared/utils/money';
import { Button } from '../../../shared/components/Button';
import { Input } from '../../../shared/components/Input';
import { buildInventoryItemKey } from '../utils/inventoryScanner.utils';
import { needsReorder, resolveStockStatus } from '../utils/stockStatus';

export interface InventoryItem {
  productId: string;
  variantId?: string;
  name: string;
  sku?: string;
  barcode?: string;
  quantity: number;
  price?: number;
  costPrice?: number;
  trackInventory?: boolean;
  lowStockThreshold?: number;
  reorderPoint?: number;
  reorderQty?: number;
  defaultVendorId?: string;
}

interface InventoryItemCardProps {
  item: InventoryItem;
  currencyCode?: string;
  canAdjust?: boolean;
  isEditing: boolean;
  editQuantity: string;
  inventoryLoading: boolean;
  onEditQuantityChange: (value: string) => void;
  onStartEdit: (itemKey: string, currentQuantity: number) => void;
  onCancelEdit: () => void;
  onSaveQuantity: (productId: string, variantId?: string) => void;
  onAdjustQuantity: (productId: string, adjustment: number, variantId?: string) => void;
  onOpenQuickAdjust?: (item: InventoryItem) => void;
  onViewHistory?: (item: InventoryItem) => void;
  onCreatePO?: (item: InventoryItem) => void;
}

const InventoryItemCard: React.FC<InventoryItemCardProps> = ({
  item,
  currencyCode = 'GBP',
  canAdjust = true,
  isEditing,
  editQuantity,
  inventoryLoading,
  onEditQuantityChange,
  onStartEdit,
  onCancelEdit,
  onSaveQuantity,
  onAdjustQuantity,
  onOpenQuickAdjust,
  onViewHistory,
  onCreatePO,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const status = resolveStockStatus(item.quantity, item.reorderPoint, item.lowStockThreshold);
  const stockColor = status === 'out_of_stock' ? colors.error : status === 'low_stock' ? colors.warning : colors.success;
  const stockBg =
    status === 'out_of_stock' ? colors.errorBackground : status === 'low_stock' ? colors.warningBackground : colors.successBackground;
  const showReorder = needsReorder(item.quantity, item.reorderPoint);
  const isUntracked = item.trackInventory === false;

  const badgeLabel = isUntracked
    ? t('inventory.untracked')
    : status === 'out_of_stock'
      ? t('inventory.outOfStock')
      : t('inventory.inStockCount', { count: item.quantity });

  return (
    <View style={styles.itemCard}>
      <View style={styles.itemHeader}>
        <View style={styles.itemInfo}>
          <Text style={styles.itemName} numberOfLines={2}>
            {item.name}
          </Text>
          <View style={styles.metaRow}>
            {item.sku ? (
              <Text style={styles.itemMeta}>
                {t('inventory.skuLabel')}: {item.sku}
              </Text>
            ) : null}
            {item.barcode && item.barcode !== item.sku ? (
              <Text style={styles.itemMeta}>
                {t('inventory.barcodeLabel')}: {item.barcode}
              </Text>
            ) : null}
            {item.costPrice !== undefined ? (
              <Text style={styles.itemMeta}>
                {t('inventory.costLabel')}: {formatMoney(item.costPrice, currencyCode)}
              </Text>
            ) : null}
          </View>
          <View style={styles.badgeRow}>
            {showReorder ? (
              <View style={styles.reorderBadge}>
                <MaterialIcons name="warning" size={12} color={colors.warning} />
                <Text style={styles.reorderText}>{t('inventory.reorderNeeded', { point: item.reorderPoint })}</Text>
              </View>
            ) : null}
            {item.reorderPoint !== undefined && item.reorderPoint > 0 && !showReorder ? (
              <Text style={styles.itemMeta}>{t('inventory.reorderAt', { point: item.reorderPoint })}</Text>
            ) : null}
          </View>
        </View>
        <View style={[styles.stockBadge, { backgroundColor: isUntracked ? colors.background : stockBg }]}>
          <Text style={[styles.stockText, { color: isUntracked ? colors.textSecondary : stockColor }]}>{badgeLabel}</Text>
        </View>
      </View>

      {isEditing && canAdjust ? (
        <View style={styles.editContainer}>
          <Input
            value={editQuantity}
            onChangeText={onEditQuantityChange}
            keyboardType="numeric"
            placeholder={t('inventory.enterQuantity')}
            size="sm"
            containerStyle={styles.editInput}
          />
          <Button
            title={t('common.save')}
            size="sm"
            variant="success"
            onPress={() => onSaveQuantity(item.productId, item.variantId)}
            loading={inventoryLoading}
          />
          <Button title={t('common.cancel')} size="sm" variant="ghost" onPress={onCancelEdit} />
        </View>
      ) : (
        <View style={styles.actionContainer}>
          <View style={styles.quickActions}>
            {canAdjust ? (
              <TouchableOpacity
                style={[styles.adjustButton, item.quantity <= 0 && styles.adjustButtonDisabled]}
                onPress={() => onAdjustQuantity(item.productId, -1, item.variantId)}
                disabled={item.quantity <= 0 || inventoryLoading}
                accessibilityLabel={t('inventory.decreaseQuantity')}
                accessibilityRole="button"
              >
                <Text style={styles.adjustButtonText}>−</Text>
              </TouchableOpacity>
            ) : null}
            <Text style={styles.quantityDisplay}>{item.quantity}</Text>
            {canAdjust ? (
              <TouchableOpacity
                style={[styles.adjustButton, inventoryLoading && styles.adjustButtonDisabled]}
                onPress={() => onAdjustQuantity(item.productId, 1, item.variantId)}
                disabled={inventoryLoading}
                accessibilityLabel={t('inventory.increaseQuantity')}
                accessibilityRole="button"
              >
                <Text style={styles.adjustButtonText}>+</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.rightActions}>
            {onViewHistory ? (
              <TouchableOpacity
                style={styles.iconActionButton}
                onPress={() => onViewHistory(item)}
                accessibilityLabel={t('inventory.viewHistory')}
                accessibilityRole="button"
              >
                <MaterialIcons name="history" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            ) : null}
            {canAdjust && onOpenQuickAdjust ? (
              <Button title={t('inventory.adjust')} size="sm" variant="outline" onPress={() => onOpenQuickAdjust(item)} />
            ) : null}
            {showReorder && onCreatePO ? (
              <Button
                title={t('inventory.createPO')}
                size="sm"
                variant="primary"
                onPress={() => onCreatePO(item)}
                style={styles.createPOButton}
              />
            ) : null}
            {canAdjust ? (
              <Button
                title={t('common.edit')}
                size="sm"
                variant="ghost"
                onPress={() => onStartEdit(buildInventoryItemKey(item.productId, item.variantId), item.quantity)}
              />
            ) : null}
          </View>
        </View>
      )}
    </View>
  );
};

const createStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    itemCard: {
      backgroundColor: colors.surface,
      borderRadius: borderRadius.md,
      padding: spacing.md,
      marginBottom: spacing.sm,
      ...elevation.low,
    },
    itemHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: spacing.sm,
      gap: spacing.sm,
    },
    itemInfo: {
      flex: 1,
    },
    itemName: {
      fontSize: typography.fontSize.md,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: spacing.xs,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    itemMeta: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
    },
    badgeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: spacing.xs,
    },
    stockBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: borderRadius.round,
    },
    stockText: {
      fontSize: typography.fontSize.xs,
      fontWeight: '600',
    },
    actionContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: spacing.sm,
    },
    quickActions: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    rightActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.xs,
    },
    adjustButton: {
      width: 36,
      height: 36,
      borderRadius: borderRadius.sm,
      backgroundColor: colors.primary,
      justifyContent: 'center',
      alignItems: 'center',
    },
    adjustButtonDisabled: {
      opacity: 0.4,
    },
    adjustButtonText: {
      fontSize: typography.fontSize.xl,
      color: colors.textOnPrimary,
      fontWeight: '700',
    },
    quantityDisplay: {
      minWidth: 44,
      textAlign: 'center',
      fontSize: typography.fontSize.lg,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    iconActionButton: {
      width: 32,
      height: 32,
      borderRadius: borderRadius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    editContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    editInput: {
      flex: 1,
      marginBottom: 0,
    },
    reorderBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      backgroundColor: colors.warningBackground,
      paddingHorizontal: spacing.xs,
      paddingVertical: spacing.xs / 2,
      borderRadius: borderRadius.sm,
    },
    reorderText: {
      fontSize: typography.fontSize.xs,
      color: colors.warning,
      fontWeight: '600',
    },
    createPOButton: {
      minWidth: 80,
    },
  });

export default InventoryItemCard;
