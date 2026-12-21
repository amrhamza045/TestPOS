/**
 * StockMovementHistoryScreen
 *
 * Displays the SQLite stock_movements audit log, optionally scoped to a single
 * product/variant passed through navigation params (`StockMovements`).
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, RefreshControl, ScrollView } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRoute, RouteProp } from '@react-navigation/native';
import { spacing, typography, borderRadius, elevation } from '../../../shared/utils/theme';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { formatMoney, toDollars } from '../../../shared/utils/money';
import { inventoryReportingService } from '../services/InventoryReportingService';
import type { StockMovementReason, StockMovementRow, StockMovementReasonSummary } from '../services/StockMovementRepository';
import type { MoreStackParamList } from '../../../app/navigation/types';

const REASON_FILTERS: Array<StockMovementReason | 'all'> = [
  'all',
  'manual_adjustment',
  'purchase_receive',
  'vendor_return',
  'stock_count',
  'sale',
  'return',
  'transfer_in',
  'transfer_out',
  'damage',
  'loss',
  'opening_stock',
];

const StockMovementHistoryScreen: React.FC = () => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const currency = useCurrency();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const route = useRoute<RouteProp<MoreStackParamList, 'StockMovements'>>();
  const productId = route.params?.productId;
  const variantId = route.params?.variantId;
  const itemName = route.params?.itemName;

  const [movements, setMovements] = useState<StockMovementRow[]>([]);
  const [summaryByReason, setSummaryByReason] = useState<Record<string, StockMovementReasonSummary>>({});
  const [totalCount, setTotalCount] = useState(0);
  const [selectedReason, setSelectedReason] = useState<StockMovementReason | 'all'>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadMovements = useCallback(async () => {
    try {
      const result = await inventoryReportingService.getStockMovements({
        productId,
        variantId: productId !== undefined ? (variantId ?? '') : undefined,
        reason: selectedReason === 'all' ? undefined : selectedReason,
        limit: 200,
      });
      setMovements(result.movements);
      setTotalCount(result.totalCount);
      setSummaryByReason(result.summaryByReason);
    } finally {
      setIsLoading(false);
    }
  }, [productId, variantId, selectedReason]);

  useEffect(() => {
    setIsLoading(true);
    loadMovements();
  }, [loadMovements]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadMovements();
    setRefreshing(false);
  };

  const totals = useMemo(() => {
    let inUnits = 0;
    let outUnits = 0;
    for (const agg of Object.values(summaryByReason)) {
      inUnits += agg.inUnits;
      outUnits += agg.outUnits;
    }
    return { inUnits, outUnits, net: inUnits - outUnits };
  }, [summaryByReason]);

  const renderMovement = ({ item }: { item: StockMovementRow }) => {
    const isPositive = item.delta > 0;
    const deltaColor = item.delta === 0 ? colors.textSecondary : isPositive ? colors.success : colors.error;
    const deltaPrefix = isPositive ? '+' : '';
    const dateLabel = new Date(item.created_at).toLocaleString();

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.reasonBadge}>
            <Text style={styles.reasonBadgeText}>{t(`inventory.reasons.${item.reason}`)}</Text>
          </View>
          <Text style={[styles.deltaText, { color: deltaColor }]}>
            {deltaPrefix}
            {item.delta}
          </Text>
        </View>

        <View style={styles.metaRow}>
          <Text style={styles.qtyTransition}>
            {item.quantity_before} → {item.quantity_after}
          </Text>
          {item.sku ? (
            <Text style={styles.metaText}>
              {t('inventory.skuLabel')}: {item.sku}
            </Text>
          ) : null}
          {!productId ? <Text style={styles.metaText}>{item.product_id}</Text> : null}
        </View>

        <View style={styles.metaRow}>
          <Text style={styles.metaText}>{dateLabel}</Text>
          {item.reference_type && item.reference_id ? (
            <Text style={styles.metaText}>
              {item.reference_type}: {item.reference_id.slice(-8)}
            </Text>
          ) : null}
          {item.unit_cost_cents !== null ? (
            <Text style={styles.metaText}>
              {t('inventory.costLabel')}: {formatMoney(toDollars(item.unit_cost_cents), currency.code)}
            </Text>
          ) : null}
        </View>

        {item.notes ? <Text style={styles.notes}>{item.notes}</Text> : null}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('inventory.history.title')}</Text>
        <Text style={styles.subtitle}>{itemName || t('inventory.history.allItemsSubtitle')}</Text>
      </View>

      {/* Summary Bar */}
      <View style={styles.summaryRow}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>{t('inventory.history.entries')}</Text>
          <Text style={styles.summaryValue}>{totalCount}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>{t('inventory.history.inUnits')}</Text>
          <Text style={[styles.summaryValue, { color: colors.success }]}>+{totals.inUnits}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>{t('inventory.history.outUnits')}</Text>
          <Text style={[styles.summaryValue, { color: colors.error }]}>-{totals.outUnits}</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>{t('inventory.history.netUnits')}</Text>
          <Text style={styles.summaryValue}>
            {totals.net > 0 ? '+' : ''}
            {totals.net}
          </Text>
        </View>
      </View>

      {/* Reason Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterBar}
        contentContainerStyle={styles.filterBarContent}
      >
        {REASON_FILTERS.map(reason => {
          const active = selectedReason === reason;
          return (
            <TouchableOpacity
              key={reason}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => setSelectedReason(reason)}
              accessibilityRole="button"
            >
              <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                {reason === 'all' ? t('inventory.history.allReasons') : t(`inventory.reasons.${reason}`)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={movements}
          keyExtractor={item => item.id}
          renderItem={renderMovement}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <MaterialIcons name="history" size={56} color={colors.textHint} />
              <Text style={styles.emptyText}>{t('inventory.history.empty')}</Text>
            </View>
          }
        />
      )}
    </View>
  );
};

const createStyles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      padding: spacing.md,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    title: {
      fontSize: typography.fontSize.xl,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    subtitle: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
      marginTop: spacing.xs,
    },
    summaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      paddingVertical: spacing.sm,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    summaryItem: {
      alignItems: 'center',
    },
    summaryLabel: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
    },
    summaryValue: {
      fontSize: typography.fontSize.md,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    filterBar: {
      maxHeight: 52,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    filterBarContent: {
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      gap: spacing.xs,
    },
    filterChip: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: borderRadius.round,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    filterChipActive: {
      borderColor: colors.primary,
      backgroundColor: colors.primary,
    },
    filterChipText: {
      fontSize: typography.fontSize.xs,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    filterChipTextActive: {
      color: colors.textOnPrimary,
    },
    listContent: {
      padding: spacing.md,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: borderRadius.md,
      padding: spacing.md,
      marginBottom: spacing.sm,
      gap: spacing.xs,
      ...elevation.low,
    },
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    reasonBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs / 2,
      borderRadius: borderRadius.round,
      backgroundColor: colors.hover,
    },
    reasonBadgeText: {
      fontSize: typography.fontSize.xs,
      fontWeight: '600',
      color: colors.primary,
    },
    deltaText: {
      fontSize: typography.fontSize.lg,
      fontWeight: '700',
    },
    qtyTransition: {
      fontSize: typography.fontSize.sm,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    metaText: {
      fontSize: typography.fontSize.xs,
      color: colors.textSecondary,
    },
    notes: {
      fontSize: typography.fontSize.sm,
      color: colors.textPrimary,
      fontStyle: 'italic',
      marginTop: spacing.xs,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    emptyState: {
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
    },
    emptyText: {
      marginTop: spacing.sm,
      fontSize: typography.fontSize.md,
      color: colors.textSecondary,
      textAlign: 'center',
    },
  });

export default StockMovementHistoryScreen;
