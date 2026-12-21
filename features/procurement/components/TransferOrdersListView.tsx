import React, { useMemo } from 'react';
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import type { TransferOrderRow } from '../repositories/ProcurementRepository';

export type TransferStatusFilter = 'all' | 'draft' | 'in_transit' | 'received' | 'cancelled';

interface TransferOrdersListViewProps {
  transfers: TransferOrderRow[];
  statusFilter: TransferStatusFilter;
  isLoading: boolean;
  onStatusFilterChange: (status: TransferStatusFilter) => void;
  onCreate: () => void;
  onSelectTransfer: (transfer: TransferOrderRow) => void;
}

export const TransferOrdersListView: React.FC<TransferOrdersListViewProps> = ({
  transfers,
  statusFilter,
  isLoading,
  onStatusFilterChange,
  onCreate,
  onSelectTransfer,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();

  const statusColor = (status: TransferOrderRow['status']) =>
    status === 'received'
      ? colors.success
      : status === 'cancelled'
        ? colors.error
        : status === 'in_transit'
          ? colors.info
          : colors.textSecondary;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.background },
        header: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        title: { fontSize: typography.fontSize.xl, fontWeight: '700', color: colors.textPrimary },
        createButton: {
          width: 40,
          height: 40,
          borderRadius: borderRadius.round,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        },
        filterRow: {
          flexGrow: 0,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        filterChip: {
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
          borderRadius: borderRadius.round,
          backgroundColor: colors.inputBackground,
          marginRight: spacing.xs,
        },
        filterChipActive: { backgroundColor: colors.primary },
        filterChipText: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
        filterChipTextActive: { color: colors.textOnPrimary, fontWeight: '600' },
        loader: { marginTop: spacing.xl },
        emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
        emptyText: { fontSize: typography.fontSize.md, color: colors.textSecondary, marginTop: spacing.md },
        listContent: { padding: spacing.md, paddingBottom: spacing.xl },
        card: {
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.md,
          marginBottom: spacing.sm,
          ...elevation.low,
        },
        cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
        cardTitle: { fontSize: typography.fontSize.md, fontWeight: '600', color: colors.textPrimary, flex: 1 },
        statusBadge: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2, borderRadius: borderRadius.sm, borderWidth: 1 },
        statusText: { fontSize: typography.fontSize.xs, fontWeight: '600' },
        cardNotes: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginBottom: spacing.xs },
        cardDate: { fontSize: typography.fontSize.xs, color: colors.textHint },
      }),
    [colors]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('purchases.transfers.title')}</Text>
        <TouchableOpacity
          onPress={onCreate}
          style={styles.createButton}
          accessibilityRole="button"
          accessibilityLabel={t('purchases.transfers.newTitle')}
        >
          <MaterialIcons name="add" size={24} color={colors.textOnPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
        {(['all', 'draft', 'in_transit', 'received', 'cancelled'] as TransferStatusFilter[]).map(status => (
          <TouchableOpacity
            key={status}
            style={[styles.filterChip, statusFilter === status && styles.filterChipActive]}
            onPress={() => onStatusFilterChange(status)}
            accessibilityRole="button"
          >
            <Text style={[styles.filterChipText, statusFilter === status && styles.filterChipTextActive]}>
              {status === 'all' ? t('purchases.common.all') : t(`purchases.transfers.status.${status}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : transfers.length === 0 ? (
        <View style={styles.emptyState}>
          <MaterialIcons name="swap-horiz" size={56} color={colors.textHint} />
          <Text style={styles.emptyText}>{t('purchases.transfers.empty')}</Text>
        </View>
      ) : (
        <FlatList
          data={transfers}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const c = statusColor(item.status);
            return (
              <TouchableOpacity style={styles.card} onPress={() => onSelectTransfer(item)} accessibilityRole="button">
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>
                    {item.from_location} → {item.to_location}
                  </Text>
                  <View style={[styles.statusBadge, { borderColor: c }]}>
                    <Text style={[styles.statusText, { color: c }]}>{t(`purchases.transfers.status.${item.status}`)}</Text>
                  </View>
                </View>
                {item.notes ? <Text style={styles.cardNotes}>{item.notes}</Text> : null}
                <Text style={styles.cardDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
};
