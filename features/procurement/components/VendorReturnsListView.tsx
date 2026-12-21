import React, { useMemo } from 'react';
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { formatMoney } from '../../../shared/utils/money';
import type { VendorReturnRow, VendorRow } from '../repositories/ProcurementRepository';

export type VendorReturnStatusFilter = 'all' | 'pending' | 'confirmed' | 'cancelled';

interface VendorReturnsListViewProps {
  returns: VendorReturnRow[];
  vendors: VendorRow[];
  currencyCode: string;
  statusFilter: VendorReturnStatusFilter;
  isLoading: boolean;
  onStatusFilterChange: (status: VendorReturnStatusFilter) => void;
  onCreate: () => void;
  onSelectReturn: (vendorReturn: VendorReturnRow) => void;
}

export const VendorReturnsListView: React.FC<VendorReturnsListViewProps> = ({
  returns,
  vendors,
  currencyCode,
  statusFilter,
  isLoading,
  onStatusFilterChange,
  onCreate,
  onSelectReturn,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();

  const statusColor = (status: VendorReturnRow['status']) =>
    status === 'confirmed' ? colors.success : status === 'cancelled' ? colors.error : colors.warning;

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
        cardMeta: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginBottom: spacing.xs / 2 },
        cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.xs },
        cardDate: { fontSize: typography.fontSize.xs, color: colors.textHint },
        creditText: { fontSize: typography.fontSize.sm, fontWeight: '700', color: colors.textPrimary },
      }),
    [colors]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('purchases.returns.title')}</Text>
        <TouchableOpacity
          onPress={onCreate}
          style={styles.createButton}
          accessibilityRole="button"
          accessibilityLabel={t('purchases.returns.newTitle')}
        >
          <MaterialIcons name="add" size={24} color={colors.textOnPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
        {(['all', 'pending', 'confirmed', 'cancelled'] as VendorReturnStatusFilter[]).map(status => (
          <TouchableOpacity
            key={status}
            style={[styles.filterChip, statusFilter === status && styles.filterChipActive]}
            onPress={() => onStatusFilterChange(status)}
            accessibilityRole="button"
          >
            <Text style={[styles.filterChipText, statusFilter === status && styles.filterChipTextActive]}>
              {status === 'all' ? t('purchases.common.all') : t(`purchases.returns.status.${status}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {isLoading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : returns.length === 0 ? (
        <View style={styles.emptyState}>
          <MaterialIcons name="assignment-return" size={56} color={colors.textHint} />
          <Text style={styles.emptyText}>{t('purchases.returns.empty')}</Text>
        </View>
      ) : (
        <FlatList
          data={returns}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const vendor = vendors.find(v => v.id === item.vendor_id);
            const c = statusColor(item.status);
            return (
              <TouchableOpacity style={styles.card} onPress={() => onSelectReturn(item)} accessibilityRole="button">
                <View style={styles.cardHeader}>
                  <Text style={styles.cardTitle}>
                    {item.debit_note_number || `DN-${item.id.slice(-8).toUpperCase()}`} · {vendor?.name ?? t('purchases.vendors.unknown')}
                  </Text>
                  <View style={[styles.statusBadge, { borderColor: c }]}>
                    <Text style={[styles.statusText, { color: c }]}>{t(`purchases.returns.status.${item.status}`)}</Text>
                  </View>
                </View>
                {item.notes ? <Text style={styles.cardMeta}>{item.notes}</Text> : null}
                <View style={styles.cardFooter}>
                  <Text style={styles.cardDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
                  <Text style={styles.creditText}>{formatMoney(item.total_credit ?? 0, currencyCode)}</Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
};
