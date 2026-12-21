/**
 * ProcurementScreen (Purchases & Suppliers Hub)
 *
 * Displays live KPI badges (open POs, overdue POs, outstanding AP, pending
 * vendor returns), quick actions (New PO / Quick Stock-In), and navigation
 * cards for all purchasing & replenishment workflows.
 */

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, RefreshControl } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { useResponsive } from '../../../shared/hooks/useResponsive';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { formatMoney } from '../../../shared/utils/money';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { procurementService } from '../services/ProcurementService';
import { Button } from '../../../shared/components/Button';
import type { MoreStackScreenProps } from '../../../app/navigation/types';

type Nav = MoreStackScreenProps<'Procurement'>['navigation'];

interface HubCard {
  labelKey: string;
  descKey: string;
  icon: React.ComponentProps<typeof MaterialIcons>['name'];
  route: 'Vendors' | 'PurchaseOrders' | 'InventoryCount' | 'TransferOrders' | 'VendorReturns';
  tone: 'primary' | 'info' | 'warning' | 'success' | 'error';
  badge?: number;
}

interface HubStats {
  openPOs: number;
  overduePOs: number;
  outstandingAP: number;
  pendingReturns: number;
}

const EMPTY_STATS: HubStats = { openPOs: 0, overduePOs: 0, outstandingAP: 0, pendingReturns: 0 };

const ProcurementScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const { t } = useTranslate();
  const { isTabletOrDesktop } = useResponsive();
  const currency = useCurrency();

  const [stats, setStats] = useState<HubStats>(EMPTY_STATS);
  const [refreshing, setRefreshing] = useState(false);

  const loadStats = useCallback(async () => {
    try {
      const [openPOs, pendingReturns] = await Promise.all([
        procurementService.getOpenAndOverduePOs(),
        procurementService.findAllVendorReturns('pending'),
      ]);
      const summary = await procurementService.getPurchaseSummary(0, Date.now() + 86_400_000);
      setStats({
        openPOs: openPOs.length,
        overduePOs: openPOs.filter(p => p.isOverdue).length,
        outstandingAP: summary.totalOutstandingAP,
        pendingReturns: pendingReturns.length,
      });
    } catch {
      // Hub stays usable even if stats query fails in degraded state.
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useFocusEffect(
    useCallback(() => {
      loadStats();
    }, [loadStats])
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadStats();
    setRefreshing(false);
  };

  const toneColor = (tone: HubCard['tone']) => {
    switch (tone) {
      case 'info':
        return colors.info;
      case 'warning':
        return colors.warning;
      case 'success':
        return colors.success;
      case 'error':
        return colors.error;
      case 'primary':
      default:
        return colors.primary;
    }
  };

  const cards: HubCard[] = [
    {
      labelKey: 'purchases.hub.ordersTitle',
      descKey: 'purchases.hub.ordersDesc',
      icon: 'receipt-long',
      route: 'PurchaseOrders',
      tone: 'primary',
      badge: stats.openPOs > 0 ? stats.openPOs : undefined,
    },
    {
      labelKey: 'purchases.hub.vendorsTitle',
      descKey: 'purchases.hub.vendorsDesc',
      icon: 'business',
      route: 'Vendors',
      tone: 'info',
    },
    {
      labelKey: 'purchases.hub.returnsTitle',
      descKey: 'purchases.hub.returnsDesc',
      icon: 'assignment-return',
      route: 'VendorReturns',
      tone: 'error',
      badge: stats.pendingReturns > 0 ? stats.pendingReturns : undefined,
    },
    {
      labelKey: 'purchases.hub.countTitle',
      descKey: 'purchases.hub.countDesc',
      icon: 'fact-check',
      route: 'InventoryCount',
      tone: 'warning',
    },
    {
      labelKey: 'purchases.hub.transfersTitle',
      descKey: 'purchases.hub.transfersDesc',
      icon: 'swap-horiz',
      route: 'TransferOrders',
      tone: 'success',
    },
  ];

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.background },
        content: { padding: spacing.md, paddingBottom: spacing.xl, maxWidth: 1024, width: '100%', alignSelf: 'center' },
        title: {
          fontSize: typography.fontSize.xxl,
          fontWeight: '700',
          color: colors.textPrimary,
          marginBottom: spacing.xs,
        },
        subtitle: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginBottom: spacing.md },
        quickActions: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
        quickBtn: { flex: 1 },
        kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg },
        kpiCard: {
          flex: 1,
          minWidth: isTabletOrDesktop ? 180 : 140,
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.md,
          borderWidth: 1,
          borderColor: colors.border,
        },
        kpiLabel: { fontSize: typography.fontSize.xs, color: colors.textSecondary },
        kpiValue: {
          fontSize: typography.fontSize.xl,
          fontWeight: '700',
          color: colors.textPrimary,
          marginTop: spacing.xs / 2,
        },
        cardGrid: { flexDirection: isTabletOrDesktop ? 'row' : 'column', flexWrap: 'wrap', gap: spacing.sm },
        card: {
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderRadius: borderRadius.lg,
          padding: spacing.md,
          minWidth: isTabletOrDesktop ? 300 : undefined,
          flexGrow: isTabletOrDesktop ? 1 : 0,
          ...elevation.low,
        },
        iconBox: {
          width: 48,
          height: 48,
          borderRadius: borderRadius.md,
          justifyContent: 'center',
          alignItems: 'center',
          marginRight: spacing.md,
          borderWidth: 1,
        },
        cardText: { flex: 1 },
        cardLabel: { fontSize: typography.fontSize.md, fontWeight: '600', color: colors.textPrimary },
        cardDesc: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginTop: spacing.xs / 2 },
        badge: {
          minWidth: 24,
          height: 24,
          borderRadius: borderRadius.round,
          backgroundColor: colors.primary,
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: spacing.xs,
          marginRight: spacing.xs,
        },
        badgeText: { fontSize: typography.fontSize.xs, fontWeight: '700', color: colors.textOnPrimary },
      }),
    [colors, isTabletOrDesktop]
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
    >
      <Text style={styles.title}>{t('purchases.hub.title')}</Text>
      <Text style={styles.subtitle}>{t('purchases.hub.subtitle')}</Text>

      <View style={styles.quickActions}>
        <Button
          title={t('purchases.hub.newPO')}
          variant="primary"
          onPress={() => navigation.navigate('PurchaseOrders', { mode: 'create' })}
          style={styles.quickBtn}
        />
        <Button
          title={t('purchases.hub.quickStockIn')}
          variant="outline"
          onPress={() => navigation.navigate('PurchaseOrders', { mode: 'quick_purchase' })}
          style={styles.quickBtn}
        />
      </View>

      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>{t('purchases.hub.kpiOpenPOs')}</Text>
          <Text style={styles.kpiValue}>{stats.openPOs}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>{t('purchases.hub.kpiOverdue')}</Text>
          <Text style={[styles.kpiValue, stats.overduePOs > 0 && { color: colors.error }]}>{stats.overduePOs}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>{t('purchases.hub.kpiOutstandingAP')}</Text>
          <Text style={[styles.kpiValue, stats.outstandingAP > 0 && { color: colors.warning }]}>
            {formatMoney(stats.outstandingAP, currency.code)}
          </Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>{t('purchases.hub.kpiPendingReturns')}</Text>
          <Text style={styles.kpiValue}>{stats.pendingReturns}</Text>
        </View>
      </View>

      <View style={styles.cardGrid}>
        {cards.map(card => {
          const c = toneColor(card.tone);
          return (
            <TouchableOpacity
              key={card.route}
              style={styles.card}
              onPress={() => navigation.navigate(card.route)}
              accessibilityRole="button"
              accessibilityLabel={t(card.labelKey)}
            >
              <View style={[styles.iconBox, { borderColor: c, backgroundColor: colors.background }]}>
                <MaterialIcons name={card.icon} size={24} color={c} />
              </View>
              <View style={styles.cardText}>
                <Text style={styles.cardLabel}>{t(card.labelKey)}</Text>
                <Text style={styles.cardDesc}>{t(card.descKey)}</Text>
              </View>
              {card.badge !== undefined && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{card.badge}</Text>
                </View>
              )}
              <MaterialIcons name="chevron-right" size={22} color={colors.textSecondary} />
            </TouchableOpacity>
          );
        })}
      </View>
    </ScrollView>
  );
};

export default ProcurementScreen;
