/**
 * Supplier detail view showing contact metadata, AP summary KPIs, and PO history.
 */

import React, { useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { formatMoney } from '../../../shared/utils/money';
import { Button } from '../../../shared/components/Button';
import type { PurchaseOrderRow } from '../repositories/ProcurementRepository';
import type { VendorWithStats } from '../services/VendorService';
import { formatPODisplayNumber } from '../utils/purchasePricing';

interface VendorDetailViewProps {
  vendor: VendorWithStats;
  orders: ReadonlyArray<PurchaseOrderRow>;
  currencyCode: string;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onNewPO: () => void;
}

export const VendorDetailView: React.FC<VendorDetailViewProps> = ({ vendor, orders, currencyCode, onBack, onEdit, onDelete, onNewPO }) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const effectiveCurrency = vendor.currency || currencyCode;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.background },
        header: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        headerTitle: {
          flex: 1,
          fontSize: typography.fontSize.lg,
          fontWeight: '700',
          color: colors.textPrimary,
        },
        scroll: { padding: spacing.md, paddingBottom: spacing.xl },
        card: {
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.md,
          marginBottom: spacing.md,
          ...elevation.low,
        },
        kpiGrid: {
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: spacing.sm,
          marginBottom: spacing.md,
        },
        kpi: {
          flex: 1,
          minWidth: 140,
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          borderWidth: 1,
          borderColor: colors.border,
        },
        kpiLabel: { fontSize: typography.fontSize.xs, color: colors.textSecondary },
        kpiValue: {
          fontSize: typography.fontSize.md,
          fontWeight: '700',
          color: colors.textPrimary,
          marginTop: spacing.xs / 2,
        },
        infoRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.xs },
        infoLabel: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
        infoValue: { fontSize: typography.fontSize.sm, color: colors.textPrimary, fontWeight: '500' },
        sectionTitle: {
          fontSize: typography.fontSize.md,
          fontWeight: '700',
          color: colors.textPrimary,
          marginBottom: spacing.sm,
        },
        poRow: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderRadius: borderRadius.sm,
          padding: spacing.sm,
          marginBottom: spacing.xs,
          borderWidth: 1,
          borderColor: colors.border,
        },
        poTitle: { fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textPrimary },
        poMeta: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginTop: spacing.xs / 2 },
        poTotal: { fontSize: typography.fontSize.sm, fontWeight: '700', color: colors.textPrimary },
        emptyText: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
        actions: {
          flexDirection: 'row',
          gap: spacing.sm,
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        },
        btn: { flex: 1 },
      }),
    [colors]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel={t('purchases.common.back')}>
          <MaterialIcons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {vendor.name}
        </Text>
        <TouchableOpacity onPress={onEdit} accessibilityRole="button" accessibilityLabel={t('purchases.common.edit')}>
          <MaterialIcons name="edit" size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.kpiGrid}>
          <View style={styles.kpi}>
            <Text style={styles.kpiLabel}>{t('purchases.vendors.totalOrdered')}</Text>
            <Text style={styles.kpiValue}>{formatMoney(vendor.stats.totalOrdered, effectiveCurrency)}</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={styles.kpiLabel}>{t('purchases.vendors.outstandingAP')}</Text>
            <Text style={[styles.kpiValue, vendor.stats.outstandingAP > 0 && { color: colors.warning }]}>
              {formatMoney(vendor.stats.outstandingAP, effectiveCurrency)}
            </Text>
          </View>
          <View style={styles.kpi}>
            <Text style={styles.kpiLabel}>{t('purchases.vendors.openPOs')}</Text>
            <Text style={styles.kpiValue}>{vendor.stats.openPOCount}</Text>
          </View>
          <View style={styles.kpi}>
            <Text style={styles.kpiLabel}>{t('purchases.vendors.returnCredit')}</Text>
            <Text style={styles.kpiValue}>{formatMoney(vendor.stats.returnCredit, effectiveCurrency)}</Text>
          </View>
        </View>

        <View style={styles.card}>
          {vendor.contact_name ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>{t('purchases.vendors.contactLabel')}</Text>
              <Text style={styles.infoValue}>{vendor.contact_name}</Text>
            </View>
          ) : null}
          {vendor.email ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>{t('purchases.vendors.emailLabel')}</Text>
              <Text style={styles.infoValue}>{vendor.email}</Text>
            </View>
          ) : null}
          {vendor.phone ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>{t('purchases.vendors.phoneLabel')}</Text>
              <Text style={styles.infoValue}>{vendor.phone}</Text>
            </View>
          ) : null}
          {vendor.payment_terms ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>{t('purchases.vendors.paymentTermsLabel')}</Text>
              <Text style={styles.infoValue}>{vendor.payment_terms}</Text>
            </View>
          ) : null}
          {vendor.tax_id ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>{t('purchases.vendors.taxIdLabel')}</Text>
              <Text style={styles.infoValue}>{vendor.tax_id}</Text>
            </View>
          ) : null}
          {vendor.address ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>{t('purchases.vendors.addressLabel')}</Text>
              <Text style={styles.infoValue}>{vendor.address}</Text>
            </View>
          ) : null}
          {vendor.notes ? (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>{t('purchases.common.notes')}</Text>
              <Text style={styles.infoValue}>{vendor.notes}</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.sectionTitle}>{t('purchases.vendors.orderHistory')}</Text>
        {orders.length === 0 ? (
          <Text style={styles.emptyText}>{t('purchases.orders.empty')}</Text>
        ) : (
          orders.map(po => (
            <View key={po.id} style={styles.poRow}>
              <View>
                <Text style={styles.poTitle}>{formatPODisplayNumber(po)}</Text>
                <Text style={styles.poMeta}>
                  {t(`purchases.status.${po.status}`)} · {new Date(po.created_at).toLocaleDateString()}
                </Text>
              </View>
              <Text style={styles.poTotal}>{formatMoney(po.total_amount ?? 0, po.currency || effectiveCurrency)}</Text>
            </View>
          ))
        )}
      </ScrollView>

      <View style={styles.actions}>
        <Button title={t('purchases.common.delete')} variant="outline" onPress={onDelete} style={styles.btn} />
        <Button title={t('purchases.vendors.createPO')} variant="primary" onPress={onNewPO} style={styles.btn} />
      </View>
    </View>
  );
};
