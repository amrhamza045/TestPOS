import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { spacing, typography } from '../../../shared/utils/theme';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { resolveStockStatus } from '../utils/stockStatus';
import type { InventoryItem } from './InventoryItemCard';

interface InventorySummaryFooterProps {
  items: InventoryItem[];
}

const InventorySummaryFooter: React.FC<InventorySummaryFooterProps> = ({ items }) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (items.length === 0) return null;

  const lowStockCount = items.filter(i => resolveStockStatus(i.quantity, i.reorderPoint, i.lowStockThreshold) === 'low_stock').length;
  const outOfStockCount = items.filter(i => resolveStockStatus(i.quantity, i.reorderPoint, i.lowStockThreshold) === 'out_of_stock').length;
  const totalUnits = items.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);

  return (
    <View style={styles.footer}>
      <View style={styles.summaryItem}>
        <Text style={styles.summaryLabel}>{t('inventory.summary.totalItems')}</Text>
        <Text style={styles.summaryValue}>{items.length}</Text>
      </View>
      <View style={styles.summaryItem}>
        <Text style={styles.summaryLabel}>{t('inventory.summary.totalUnits')}</Text>
        <Text style={styles.summaryValue}>{totalUnits}</Text>
      </View>
      <View style={styles.summaryItem}>
        <Text style={styles.summaryLabel}>{t('inventory.summary.lowStock')}</Text>
        <Text style={[styles.summaryValue, { color: colors.warning }]}>{lowStockCount}</Text>
      </View>
      <View style={styles.summaryItem}>
        <Text style={styles.summaryLabel}>{t('inventory.summary.outOfStock')}</Text>
        <Text style={[styles.summaryValue, { color: colors.error }]}>{outOfStockCount}</Text>
      </View>
    </View>
  );
};

const createStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    footer: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      padding: spacing.md,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    summaryItem: {
      alignItems: 'center',
    },
    summaryLabel: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
      marginBottom: spacing.xs,
    },
    summaryValue: {
      fontSize: typography.fontSize.lg,
      fontWeight: '700',
      color: colors.textPrimary,
    },
  });

export default InventorySummaryFooter;
