import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { spacing, typography } from '../../../shared/utils/theme';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { resolveStockStatus } from '../utils/stockStatus';
import type { InventoryItem } from './InventoryItemCard';

interface InventoryFilterTabsProps {
  filter: 'all' | 'low' | 'out';
  items: InventoryItem[];
  onFilterChange: (filter: 'all' | 'low' | 'out') => void;
}

const InventoryFilterTabs: React.FC<InventoryFilterTabsProps> = ({ filter, items, onFilterChange }) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const lowStockCount = items.filter(i => resolveStockStatus(i.quantity, i.reorderPoint, i.lowStockThreshold) === 'low_stock').length;
  const outOfStockCount = items.filter(i => resolveStockStatus(i.quantity, i.reorderPoint, i.lowStockThreshold) === 'out_of_stock').length;

  return (
    <View style={styles.filterTabs}>
      <TouchableOpacity
        style={[styles.filterTab, filter === 'all' && styles.activeFilterTab]}
        onPress={() => onFilterChange('all')}
        accessibilityRole="tab"
      >
        <Text style={[styles.filterTabText, filter === 'all' && styles.activeFilterTabText]}>
          {t('inventory.filters.all', { count: items.length })}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.filterTab, filter === 'low' && styles.activeFilterTab]}
        onPress={() => onFilterChange('low')}
        accessibilityRole="tab"
      >
        <Text style={[styles.filterTabText, filter === 'low' && styles.activeFilterTabText]}>
          {t('inventory.filters.low', { count: lowStockCount })}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.filterTab, filter === 'out' && styles.activeFilterTab]}
        onPress={() => onFilterChange('out')}
        accessibilityRole="tab"
      >
        <Text style={[styles.filterTabText, filter === 'out' && styles.activeFilterTabText]}>
          {t('inventory.filters.out', { count: outOfStockCount })}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const createStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    filterTabs: {
      flexDirection: 'row',
      paddingHorizontal: spacing.sm,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    filterTab: {
      flex: 1,
      paddingVertical: spacing.sm,
      alignItems: 'center',
      borderBottomWidth: 2,
      borderBottomColor: colors.transparent,
    },
    activeFilterTab: {
      borderBottomColor: colors.primary,
    },
    filterTabText: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
    },
    activeFilterTabText: {
      color: colors.primary,
      fontWeight: '600',
    },
  });

export default InventoryFilterTabs;
