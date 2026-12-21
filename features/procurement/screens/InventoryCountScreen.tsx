/**
 * InventoryCountScreen
 *
 * Start a stock-take (snapshots live catalogue & inventory), enter counted
 * quantities with debounced SQLite saves, finalise or discard, and inspect
 * completed count variance summaries.
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, ActivityIndicator } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { MoreStackParamList } from '../../../app/navigation/types';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { Button } from '../../../shared/components/Button';
import { inventoryCountService, CountItemInput } from '../services/InventoryCountService';
import type { InventoryCountRow, InventoryCountItemRow } from '../repositories/ProcurementRepository';
import { useAuthContext } from '../../authentication/contexts/AuthProvider';
import { useEcommerceSettings } from '../../platform-clients/hooks/useEcommerceSettings';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { ProductServiceFactory } from '../../catalogue/services/product/ProductServiceFactory';
import { InventoryServiceFactory } from '../../inventory/services/InventoryServiceFactory';

type ViewMode = 'list' | 'active';

const InventoryCountScreen: React.FC = () => {
  const route = useRoute<RouteProp<MoreStackParamList, 'InventoryCount'>>();
  const { user } = useAuthContext();
  const { colors } = useTheme();
  const { t } = useTranslate();
  const { ecommerceSettings } = useEcommerceSettings();
  const platform = (ecommerceSettings?.platform ?? ECommercePlatform.OFFLINE) as ECommercePlatform;

  const [counts, setCounts] = useState<InventoryCountRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [view, setView] = useState<ViewMode>('list');
  const [activeCount, setActiveCount] = useState<InventoryCountRow | null>(null);
  const [countItems, setCountItems] = useState<InventoryCountItemRow[]>([]);
  const [countedQtys, setCountedQtys] = useState<Record<string, string>>({});
  const [starting, setStarting] = useState(false);
  const [finalising, setFinalising] = useState(false);
  const saveTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const startParamHandled = useRef(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      setCounts(await inventoryCountService.findAllCounts());
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timers = saveTimers.current;
    return () => {
      timers.forEach(timer => clearTimeout(timer));
      timers.clear();
    };
  }, [load]);

  const openCount = useCallback(async (count: InventoryCountRow) => {
    const items = await inventoryCountService.findCountItems(count.id);
    const qtys: Record<string, string> = {};
    for (const i of items) {
      qtys[i.id] = i.counted_qty !== null ? String(i.counted_qty) : '';
    }
    setActiveCount(count);
    setCountItems(items);
    setCountedQtys(qtys);
    setView('active');
  }, []);

  const handleStartCount = useCallback(async () => {
    setStarting(true);
    try {
      const productService = ProductServiceFactory.getInstance().getService(platform);
      const inventoryService = InventoryServiceFactory.getInstance().getService(platform);
      const res = await productService.getProducts({ page: 1, limit: 500, includeOutOfStock: true });
      const productIds = res.products.map(p => p.id);
      const invResult =
        productIds.length > 0 ? await inventoryService.getInventory(productIds).catch(() => ({ items: [] })) : { items: [] };
      const invMap = new Map(invResult.items.map(item => [`${item.productId}::${item.variantId ?? ''}`, item.quantity]));

      const snapshot: CountItemInput[] = [];
      for (const product of res.products) {
        if (!product.variants || product.variants.length === 0) {
          snapshot.push({
            productId: product.id,
            variantId: null,
            productName: product.title,
            sku: null,
            expectedQty: invMap.get(`${product.id}::`) ?? 0,
          });
          continue;
        }
        for (const variant of product.variants) {
          const title = variant.title && variant.title !== 'Default' ? `${product.title} · ${variant.title}` : product.title;
          const expectedQty = invMap.get(`${product.id}::${variant.id}`) ?? variant.inventoryQuantity ?? 0;
          snapshot.push({
            productId: product.id,
            variantId: variant.id,
            productName: title,
            sku: variant.sku ?? null,
            expectedQty,
          });
        }
      }

      if (snapshot.length === 0) {
        Alert.alert(t('purchases.common.error'), t('purchases.count.noProducts'));
        return;
      }

      const countId = await inventoryCountService.startCount(snapshot, user?.id);
      await load();
      const created = await inventoryCountService.findCountById(countId);
      if (created) await openCount(created);
    } catch (err) {
      Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.count.startFailed'));
    } finally {
      setStarting(false);
    }
  }, [platform, user?.id, load, openCount, t]);

  useEffect(() => {
    if (startParamHandled.current) return;
    if (route.params?.startNew) {
      startParamHandled.current = true;
      handleStartCount();
    }
  }, [route.params, handleStartCount]);

  const handleUpdateQty = (itemId: string, value: string) => {
    setCountedQtys(prev => ({ ...prev, [itemId]: value }));
    const existing = saveTimers.current.get(itemId);
    if (existing) clearTimeout(existing);

    const timer = setTimeout(() => {
      saveTimers.current.delete(itemId);
      const trimmed = value.trim();
      if (trimmed === '') {
        inventoryCountService.updateCountedQty(itemId, null).catch(() => {});
        return;
      }
      const qty = parseInt(trimmed, 10);
      if (!Number.isNaN(qty) && qty >= 0) {
        inventoryCountService.updateCountedQty(itemId, qty).catch(() => {});
      }
    }, 300);
    saveTimers.current.set(itemId, timer);
  };

  const handleFinalise = async () => {
    if (!activeCount) return;
    Alert.alert(t('purchases.count.finalise'), t('purchases.count.finaliseConfirm'), [
      { text: t('purchases.common.cancel'), style: 'cancel' },
      {
        text: t('purchases.count.finalise'),
        onPress: async () => {
          setFinalising(true);
          try {
            // Flush pending debounced writes before finalising.
            saveTimers.current.forEach(timer => clearTimeout(timer));
            saveTimers.current.clear();
            for (const item of countItems) {
              const raw = countedQtys[item.id]?.trim() ?? '';
              if (raw !== '') {
                const qty = parseInt(raw, 10);
                if (!Number.isNaN(qty) && qty >= 0) {
                  await inventoryCountService.updateCountedQty(item.id, qty);
                }
              }
            }

            const result = await inventoryCountService.finaliseCount(activeCount.id, platform, user?.id);
            if (result.success) {
              const msg = result.platformSyncPending
                ? t('purchases.receive.syncPendingWarning')
                : t('purchases.count.completeMessage', { lines: result.adjustedLines, variance: result.totalVariance });
              Alert.alert(t('purchases.count.completeTitle'), msg);
              await load();
              setView('list');
            } else {
              Alert.alert(t('purchases.common.error'), result.error ?? t('purchases.count.finaliseFailed'));
            }
          } finally {
            setFinalising(false);
          }
        },
      },
    ]);
  };

  const handleDiscard = async () => {
    if (!activeCount) return;
    Alert.alert(t('purchases.count.discard'), t('purchases.count.discardConfirm'), [
      { text: t('purchases.common.cancel'), style: 'cancel' },
      {
        text: t('purchases.count.discard'),
        style: 'destructive',
        onPress: async () => {
          try {
            await inventoryCountService.discardCount(activeCount.id, user?.id);
            await load();
            setView('list');
          } catch (err) {
            Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.count.discardFailed'));
          }
        },
      },
    ]);
  };

  const statusColor = (status: InventoryCountRow['status']) =>
    status === 'completed' ? colors.success : status === 'in_progress' ? colors.warning : colors.error;

  const varianceSummary = useMemo(() => {
    let counted = 0;
    let variance = 0;
    for (const item of countItems) {
      const raw = countedQtys[item.id]?.trim() ?? '';
      if (raw === '') continue;
      const qty = parseInt(raw, 10);
      if (Number.isNaN(qty)) continue;
      counted++;
      variance += qty - item.expected_qty;
    }
    return { counted, total: countItems.length, variance };
  }, [countItems, countedQtys]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.background },
        header: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          gap: spacing.sm,
        },
        title: { fontSize: typography.fontSize.lg, fontWeight: '700', color: colors.textPrimary, flex: 1 },
        summaryBar: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        summaryText: { fontSize: typography.fontSize.xs, color: colors.textSecondary, fontWeight: '600' },
        list: { padding: spacing.md, paddingBottom: spacing.xl },
        card: {
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.md,
          marginBottom: spacing.sm,
          ...elevation.low,
        },
        cardInfo: { flex: 1 },
        cardName: { fontSize: typography.fontSize.md, fontWeight: '600', color: colors.textPrimary },
        cardMeta: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginTop: spacing.xs / 2 },
        statusBadge: {
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs / 2,
          borderRadius: borderRadius.sm,
          borderWidth: 1,
          marginRight: spacing.xs,
        },
        statusText: { fontSize: typography.fontSize.xs, fontWeight: '600' },
        countRow: {
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderRadius: borderRadius.sm,
          padding: spacing.sm,
          marginBottom: spacing.xs,
          borderWidth: 1,
          borderColor: colors.border,
        },
        countInfo: { flex: 1 },
        itemName: { fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textPrimary },
        itemMeta: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginTop: spacing.xs / 2 },
        qtyInput: {
          width: 72,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.sm,
          padding: spacing.sm,
          textAlign: 'center',
          fontSize: typography.fontSize.md,
          color: colors.textPrimary,
          backgroundColor: colors.inputBackground,
        },
        qtyVariance: { borderColor: colors.warning, backgroundColor: colors.surface },
        varianceReadOnly: {
          fontSize: typography.fontSize.sm,
          fontWeight: '700',
          color: colors.textPrimary,
          minWidth: 64,
          textAlign: 'right',
        },
        footer: {
          flexDirection: 'row',
          gap: spacing.sm,
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        },
        actionBtn: { flex: 1 },
        loader: { marginTop: spacing.xl },
        empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl, gap: spacing.md },
        emptyText: { fontSize: typography.fontSize.sm, color: colors.textSecondary, textAlign: 'center' },
      }),
    [colors]
  );

  if (view === 'active' && activeCount) {
    const readOnly = activeCount.status !== 'in_progress';
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setView('list')} accessibilityRole="button" accessibilityLabel={t('purchases.common.back')}>
            <MaterialIcons name="arrow-back" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.title}>{t('purchases.count.sessionTitle', { id: activeCount.id.slice(-8).toUpperCase() })}</Text>
        </View>
        <View style={styles.summaryBar}>
          <Text style={styles.summaryText}>
            {t('purchases.count.progress', { counted: varianceSummary.counted, total: varianceSummary.total })}
          </Text>
          <Text style={[styles.summaryText, varianceSummary.variance !== 0 && { color: colors.warning }]}>
            {t('purchases.count.varianceLabel', { variance: varianceSummary.variance })}
          </Text>
        </View>

        <FlatList
          data={countItems}
          keyExtractor={i => i.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const raw = countedQtys[item.id] ?? '';
            const hasVal = raw.trim() !== '';
            const parsed = hasVal ? parseInt(raw, 10) : NaN;
            const variance = !Number.isNaN(parsed) ? parsed - item.expected_qty : null;
            return (
              <View style={styles.countRow}>
                <View style={styles.countInfo}>
                  <Text style={styles.itemName}>{item.product_name}</Text>
                  {item.sku ? <Text style={styles.itemMeta}>{t('purchases.common.skuValue', { sku: item.sku })}</Text> : null}
                  <Text style={styles.itemMeta}>{t('purchases.count.expected', { qty: item.expected_qty })}</Text>
                </View>
                {readOnly ? (
                  <Text style={[styles.varianceReadOnly, variance !== null && variance !== 0 && { color: colors.warning }]}>
                    {hasVal ? `${raw} (${variance !== null && variance > 0 ? `+${variance}` : variance})` : '—'}
                  </Text>
                ) : (
                  <TextInput
                    style={[styles.qtyInput, variance !== null && variance !== 0 && styles.qtyVariance]}
                    value={raw}
                    onChangeText={v => handleUpdateQty(item.id, v)}
                    keyboardType="number-pad"
                    placeholder="—"
                    placeholderTextColor={colors.textHint}
                    selectTextOnFocus
                  />
                )}
              </View>
            );
          }}
        />

        {!readOnly && (
          <View style={styles.footer}>
            <Button title={t('purchases.count.discard')} variant="outline" onPress={handleDiscard} style={styles.actionBtn} />
            <Button
              title={finalising ? t('purchases.common.saving') : t('purchases.count.finalise')}
              variant="primary"
              onPress={handleFinalise}
              loading={finalising}
              disabled={finalising}
              style={styles.actionBtn}
            />
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('purchases.count.title')}</Text>
        <Button
          title={starting ? t('purchases.common.loading') : t('purchases.count.startBtn')}
          variant="primary"
          size="sm"
          loading={starting}
          disabled={starting}
          onPress={handleStartCount}
        />
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      ) : counts.length === 0 ? (
        <View style={styles.empty}>
          <MaterialIcons name="fact-check" size={56} color={colors.textHint} />
          <Text style={styles.emptyText}>{t('purchases.count.empty')}</Text>
          <Button title={t('purchases.count.startBtn')} variant="primary" size="sm" onPress={handleStartCount} loading={starting} />
        </View>
      ) : (
        <FlatList
          data={counts}
          keyExtractor={c => c.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const c = statusColor(item.status);
            return (
              <TouchableOpacity style={styles.card} onPress={() => openCount(item)} accessibilityRole="button">
                <View style={styles.cardInfo}>
                  <Text style={styles.cardName}>{t('purchases.count.sessionTitle', { id: item.id.slice(-8).toUpperCase() })}</Text>
                  <Text style={styles.cardMeta}>{new Date(item.started_at).toLocaleDateString()}</Text>
                  {item.completed_at ? (
                    <Text style={styles.cardMeta}>
                      {t('purchases.count.completedOn', { date: new Date(item.completed_at).toLocaleDateString() })}
                    </Text>
                  ) : null}
                </View>
                <View style={[styles.statusBadge, { borderColor: c }]}>
                  <Text style={[styles.statusText, { color: c }]}>{t(`purchases.count.status.${item.status}`)}</Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
};

export default InventoryCountScreen;
