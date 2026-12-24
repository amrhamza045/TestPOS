import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { localCustomerService } from '../services/customer/LocalCustomerService';
import type { PurchaseInsights } from '../domain/purchaseInsights';
import { isPhoneCustomerKey } from '../domain/purchaseInsights';
import { formatMoney } from '../../../shared/utils/money';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { lightColors, spacing, borderRadius } from '../../../shared/utils/theme';

interface RecentOrder {
  createdAt: number;
  total: number;
  itemCount: number;
}

/**
 * Shown at checkout for a known customer: visits, spend, usual size and the last few
 * purchases. Read-only; it never changes the sale.
 */
export const CustomerInsightsCard: React.FC<{ email: string }> = ({ email }) => {
  const currency = useCurrency();
  const { t } = useTranslate();
  const [insights, setInsights] = useState<PurchaseInsights | null>(null);
  const [recent, setRecent] = useState<RecentOrder[]>([]);

  useEffect(() => {
    let cancelled = false;
    setInsights(null);
    localCustomerService
      .getPurchaseInsights(email)
      .then(result => {
        if (cancelled) return;
        setInsights(result.insights);
        setRecent(
          result.recent.map(o => ({
            createdAt: o.createdAt,
            total: o.total,
            itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
          }))
        );
      })
      .catch(() => {
        if (!cancelled) setInsights(null);
      });
    return () => {
      cancelled = true;
    };
  }, [email]);

  if (!insights) return null;

  const name = isPhoneCustomerKey(email) ? t('checkout.customer.phoneCustomer') : email;

  return (
    <View style={styles.card} accessibilityLabel={t('checkout.customer.title')}>
      <Text style={styles.title}>{t('checkout.customer.title')}</Text>
      <Text style={styles.name} numberOfLines={1}>
        {name}
      </Text>

      {insights.orderCount === 0 ? (
        <Text style={styles.muted}>{t('checkout.customer.firstVisit')}</Text>
      ) : (
        <>
          <View style={styles.row}>
            <Stat label={t('checkout.customer.visits')} value={String(insights.orderCount)} />
            <Stat label={t('checkout.customer.totalSpend')} value={formatMoney(insights.totalSpend, currency.code)} />
            {insights.preferredSize && <Stat label={t('checkout.customer.usualSize')} value={insights.preferredSize} />}
          </View>
          {recent.length > 0 && (
            <View style={styles.recent}>
              <Text style={styles.recentTitle}>{t('checkout.customer.recent')}</Text>
              {recent.map((o, idx) => (
                <Text key={`${o.createdAt}-${idx}`} style={styles.muted}>
                  {new Date(o.createdAt).toLocaleDateString()} · {t('checkout.customer.itemCount', { count: o.itemCount })} ·{' '}
                  {formatMoney(o.total, currency.code)}
                </Text>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
};

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={styles.stat}>
    <Text style={styles.statValue}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: lightColors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightColors.border,
    padding: spacing.md,
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  title: { fontSize: 12, color: lightColors.textSecondary, textTransform: 'uppercase', fontWeight: '600' },
  name: { fontSize: 15, fontWeight: '700', color: lightColors.textPrimary },
  row: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
  stat: { minWidth: 80 },
  statValue: { fontSize: 15, fontWeight: '700', color: lightColors.textPrimary },
  statLabel: { fontSize: 11, color: lightColors.textSecondary },
  recent: { gap: 2, marginTop: spacing.xs },
  recentTitle: { fontSize: 12, fontWeight: '600', color: lightColors.textSecondary },
  muted: { fontSize: 12, color: lightColors.textSecondary },
});
