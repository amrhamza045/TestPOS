import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, RefreshControl, Alert } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useNavigation } from '@react-navigation/native';
import { spacing, typography, borderRadius } from '../../../shared/utils/theme';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { Input } from '../../../shared/components/Input';
import { useInventory } from '../hooks/useInventory';
import { useInventoryScanner } from '../hooks/useInventoryScanner';
import { useProductsForDisplay } from '../../catalogue/hooks/useProducts';
import { useActivePlatform } from '../../platform-clients/hooks/useActivePlatform';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { useAuthContext } from '../../authentication/contexts/AuthProvider';
import { permissionService } from '../../authentication/services/permissions/PermissionService';
import { procurementService } from '../../procurement/services/ProcurementService';
import { useLogger } from '../../../shared/hooks/useLogger';
import { buildInventoryItemKey } from '../utils/inventoryScanner.utils';
import { DEFAULT_LOW_STOCK_THRESHOLD, resolveStockStatus } from '../utils/stockStatus';
import InventoryItemCard, { InventoryItem } from '../components/InventoryItemCard';
import InventoryFilterTabs from '../components/InventoryFilterTabs';
import InventorySummaryFooter from '../components/InventorySummaryFooter';
import { QuickStockAdjustmentModal, QuickAdjustmentSubmission } from '../components/QuickStockAdjustmentModal';
import type { MainTabScreenProps } from '../../../app/navigation/types';

interface InventoryScreenProps {
  onGoBack?: () => void;
}

const InventoryScreen: React.FC<InventoryScreenProps> = ({ onGoBack }) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const { platform: activePlatform, isResolved: platformResolved } = useActivePlatform();
  const currency = useCurrency();
  const { user } = useAuthContext();
  const { products, isLoading: productsLoading, refresh: fetchProducts } = useProductsForDisplay(activePlatform);
  const { isLoading: inventoryLoading, error, getInventory, adjustInventory, setInventoryQuantity } = useInventory(activePlatform);
  const navigation = useNavigation<MainTabScreenProps<'Inventory'>['navigation']>();

  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'low' | 'out'>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editQuantity, setEditQuantity] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [quickAdjustItem, setQuickAdjustItem] = useState<InventoryItem | null>(null);
  const [canAdjust, setCanAdjust] = useState(false);
  const logger = useLogger('InventoryScreen');

  // Least-privilege action guard for adjust/edit buttons
  useEffect(() => {
    let cancelled = false;
    if (!user?.id) {
      setCanAdjust(false);
      return;
    }
    permissionService
      .can(user.id, 'inventory:adjust')
      .then(allowed => {
        if (!cancelled) setCanAdjust(allowed);
      })
      .catch(() => {
        if (!cancelled) setCanAdjust(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const handleScanMatch = useCallback(
    (itemKey: string, _itemName: string, qty: number) => {
      const matched = inventoryItems.find(item => buildInventoryItemKey(item.productId, item.variantId) === itemKey);
      if (matched) {
        setSearchQuery(matched.barcode || matched.sku || matched.name);
      }
      if (canAdjust) {
        setEditingItem(itemKey);
        setEditQuantity(qty.toString());
      }
    },
    [inventoryItems, canAdjust]
  );

  const { scanModeActive, toggleScanMode } = useInventoryScanner(inventoryItems, handleScanMatch);

  const loadInventory = useCallback(async () => {
    if (!platformResolved) return;
    if (products.length === 0) {
      setInventoryItems([]);
      return;
    }

    try {
      const productIds = products.map(p => p.id);
      const [result, reorderConfigs] = await Promise.all([
        getInventory(productIds),
        procurementService.getAllReorderConfigs().catch(err => {
          logger.warn({ message: 'Failed to load reorder configs' }, err instanceof Error ? err : new Error(String(err)));
          return [];
        }),
      ]);

      const inventoryMap = new Map<string, { quantity: number; sku?: string; hasTimestamp: boolean }>();
      if (result) {
        for (const item of result.items) {
          inventoryMap.set(buildInventoryItemKey(item.productId, item.variantId), {
            quantity: item.quantity,
            sku: item.sku,
            hasTimestamp: Boolean(item.updatedAt),
          });
        }
      }

      const reorderMap = new Map(
        reorderConfigs.map(config => [buildInventoryItemKey(config.product_id, config.variant_id || undefined), config])
      );

      const expandedItems: InventoryItem[] = products.flatMap((product): InventoryItem[] => {
        if (product.variants && product.variants.length > 0) {
          const isMultiVariant = product.variants.length > 1;
          return product.variants.map(variant => {
            const compositeKey = buildInventoryItemKey(product.id, variant.id);
            const stored =
              inventoryMap.get(compositeKey) ?? (!isMultiVariant ? inventoryMap.get(buildInventoryItemKey(product.id)) : undefined);
            const reorderConfig = reorderMap.get(compositeKey) ?? reorderMap.get(buildInventoryItemKey(product.id));
            const quantity = stored?.hasTimestamp ? stored.quantity : (stored?.quantity ?? variant.inventoryQuantity ?? 0);

            return {
              productId: product.id,
              variantId: variant.id,
              name: isMultiVariant && variant.title ? `${product.name} — ${variant.title}` : product.name,
              sku: stored?.sku || variant.sku || product.sku,
              barcode: variant.barcode || product.barcode,
              quantity,
              price: variant.price,
              costPrice: variant.costPrice,
              trackInventory: variant.trackInventory,
              lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
              reorderPoint: reorderConfig?.reorder_point,
              reorderQty: reorderConfig?.reorder_qty,
              defaultVendorId: reorderConfig?.default_vendor_id || undefined,
            };
          });
        }

        const key = buildInventoryItemKey(product.id, product.variantId);
        const stored = inventoryMap.get(key) ?? inventoryMap.get(buildInventoryItemKey(product.id));
        const reorderConfig = reorderMap.get(key) ?? reorderMap.get(buildInventoryItemKey(product.id));
        return [
          {
            productId: product.id,
            variantId: product.variantId,
            name: product.name,
            sku: stored?.sku || product.sku,
            barcode: product.barcode,
            quantity: stored?.hasTimestamp ? stored.quantity : (stored?.quantity ?? product.stock ?? 0),
            price: product.price,
            trackInventory: true,
            lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
            reorderPoint: reorderConfig?.reorder_point,
            reorderQty: reorderConfig?.reorder_qty,
            defaultVendorId: reorderConfig?.default_vendor_id || undefined,
          },
        ];
      });

      setInventoryItems(expandedItems);
    } catch (err) {
      logger.error({ message: 'Error loading inventory' }, err instanceof Error ? err : new Error(String(err)));
    }
  }, [platformResolved, products, getInventory, logger]);

  useEffect(() => {
    if (platformResolved && !productsLoading) {
      loadInventory();
    }
  }, [platformResolved, productsLoading, products, loadInventory]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchProducts();
    await loadInventory();
    setRefreshing(false);
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredItems = inventoryItems.filter(item => {
    const matchesSearch =
      normalizedQuery === '' ||
      item.name.toLowerCase().includes(normalizedQuery) ||
      Boolean(item.sku && item.sku.toLowerCase().includes(normalizedQuery)) ||
      Boolean(item.barcode && item.barcode.toLowerCase().includes(normalizedQuery));

    if (!matchesSearch) return false;

    const status = resolveStockStatus(item.quantity, item.reorderPoint, item.lowStockThreshold);
    if (filter === 'low') return status === 'low_stock';
    if (filter === 'out') return status === 'out_of_stock';
    return true;
  });

  const handleAdjustQuantity = async (productId: string, adjustment: number, variantId?: string) => {
    setInlineError(null);
    const target = inventoryItems.find(i => i.productId === productId && i.variantId === variantId);
    const success = await adjustInventory(productId, adjustment, variantId, {
      sku: target?.sku,
      reason: 'manual_adjustment',
      actorId: user?.id,
    });
    if (success) {
      setInventoryItems(prev =>
        prev.map(item =>
          item.productId === productId && item.variantId === variantId
            ? { ...item, quantity: Math.max(0, item.quantity + adjustment) }
            : item
        )
      );
    } else {
      setInlineError(error || t('inventory.updateFailed'));
    }
  };

  const handleSetQuantity = async (productId: string, variantId?: string) => {
    const quantity = parseInt(editQuantity, 10);
    if (isNaN(quantity) || quantity < 0) {
      setInlineError(t('inventory.invalidQuantity'));
      return;
    }

    const target = inventoryItems.find(i => i.productId === productId && i.variantId === variantId);
    const success = await setInventoryQuantity(productId, quantity, variantId, {
      sku: target?.sku,
      reason: 'manual_adjustment',
      actorId: user?.id,
    });
    if (success) {
      setInventoryItems(prev =>
        prev.map(item => (item.productId === productId && item.variantId === variantId ? { ...item, quantity } : item))
      );
      setEditingItem(null);
      setEditQuantity('');
      setInlineError(null);
    } else {
      setInlineError(error || t('inventory.updateFailed'));
    }
  };

  const handleQuickAdjustSubmit = async (submission: QuickAdjustmentSubmission) => {
    setInlineError(null);
    const meta = {
      sku: submission.sku,
      reason: submission.reason,
      notes: submission.notes,
      actorId: user?.id,
    };

    const success =
      submission.mode === 'delta'
        ? await adjustInventory(submission.productId, submission.value, submission.variantId, meta)
        : await setInventoryQuantity(submission.productId, submission.value, submission.variantId, meta);

    if (success) {
      setInventoryItems(prev =>
        prev.map(item => {
          if (item.productId !== submission.productId || item.variantId !== submission.variantId) return item;
          const nextQty = submission.mode === 'delta' ? item.quantity + submission.value : submission.value;
          return { ...item, quantity: Math.max(0, nextQty) };
        })
      );
      setQuickAdjustItem(null);
    } else {
      setInlineError(error || t('inventory.updateFailed'));
    }
  };

  const handleStartEdit = (itemKey: string, currentQuantity: number) => {
    setEditingItem(itemKey);
    setEditQuantity(currentQuantity.toString());
  };

  const handleCancelEdit = () => {
    setEditingItem(null);
    setEditQuantity('');
  };

  const handleViewHistory = (item: InventoryItem) => {
    navigation.navigate('More', {
      screen: 'StockMovements',
      params: {
        productId: item.productId,
        variantId: item.variantId,
        itemName: item.name,
      },
    });
  };

  const handleCreatePO = (item: InventoryItem) => {
    try {
      navigation.navigate('More', {
        screen: 'PurchaseOrders',
        params: {
          mode: 'create',
          prefillItem: {
            productId: item.productId,
            variantId: item.variantId,
            productName: item.name,
            sku: item.sku,
            suggestedQty: item.reorderQty,
            vendorId: item.defaultVendorId,
            unitCost: item.costPrice,
          },
        },
      });
    } catch (err) {
      Alert.alert(t('common.error'), t('inventory.createPOFailed'));
      logger.error({ message: 'Error navigating to PurchaseOrders' }, err instanceof Error ? err : new Error(String(err)));
    }
  };

  const renderInventoryItem = ({ item }: { item: InventoryItem }) => (
    <InventoryItemCard
      item={item}
      currencyCode={currency.code}
      canAdjust={canAdjust}
      isEditing={editingItem === buildInventoryItemKey(item.productId, item.variantId)}
      editQuantity={editQuantity}
      inventoryLoading={inventoryLoading}
      onEditQuantityChange={setEditQuantity}
      onStartEdit={handleStartEdit}
      onCancelEdit={handleCancelEdit}
      onSaveQuantity={handleSetQuantity}
      onAdjustQuantity={handleAdjustQuantity}
      onOpenQuickAdjust={setQuickAdjustItem}
      onViewHistory={handleViewHistory}
      onCreatePO={handleCreatePO}
    />
  );

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Text style={styles.emptyStateTitle}>{productsLoading ? t('inventory.loadingProducts') : t('inventory.noProductsTitle')}</Text>
      <Text style={styles.emptyStateText}>{t('inventory.noProductsMessage')}</Text>
    </View>
  );

  const isLoading = !platformResolved || productsLoading || inventoryLoading;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        {onGoBack ? (
          <TouchableOpacity
            onPress={onGoBack}
            style={styles.headerIconButton}
            accessibilityLabel={t('common.back')}
            accessibilityRole="button"
          >
            <MaterialIcons name="arrow-back" size={24} color={colors.primary} />
          </TouchableOpacity>
        ) : null}
        <View style={styles.headerTitleGroup}>
          <Text style={styles.title}>{t('inventory.title')}</Text>
          {inventoryItems.length > 0 ? (
            <Text style={styles.headerSubtitle}>{t('inventory.itemCount', { count: inventoryItems.length })}</Text>
          ) : null}
        </View>
        <TouchableOpacity
          onPress={toggleScanMode}
          style={[styles.headerActionButton, scanModeActive && styles.headerActionButtonActive]}
          accessibilityLabel={scanModeActive ? t('inventory.stopScanning') : t('inventory.scanBarcode')}
          accessibilityRole="button"
        >
          <MaterialIcons name="qr-code-scanner" size={22} color={scanModeActive ? colors.textOnPrimary : colors.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => navigation.navigate('More', { screen: 'StockMovements' })}
          style={styles.headerActionButton}
          accessibilityLabel={t('inventory.historyTitle')}
          accessibilityRole="button"
        >
          <MaterialIcons name="history" size={22} color={colors.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => navigation.navigate('More', { screen: 'ReorderPointConfig' })}
          style={styles.headerActionButton}
          accessibilityLabel={t('inventory.reorderPointsTitle')}
          accessibilityRole="button"
        >
          <MaterialIcons name="settings" size={22} color={colors.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => navigation.navigate('More', { screen: 'BarcodeLabelPrint' })}
          style={styles.headerActionButton}
          accessibilityLabel={t('inventory.labels.title')}
          accessibilityRole="button"
        >
          <MaterialIcons name="label" size={22} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <Input
          placeholder={t('inventory.searchPlaceholder')}
          value={searchQuery}
          onChangeText={setSearchQuery}
          showClearButton
          containerStyle={styles.searchInput}
        />
      </View>

      {/* Filter Tabs */}
      <InventoryFilterTabs filter={filter} items={inventoryItems} onFilterChange={setFilter} />

      {/* Error Display */}
      {error || inlineError ? (
        <View style={styles.errorContainer}>
          <MaterialIcons name="error-outline" size={16} color={colors.error} />
          <Text style={styles.errorText}>{error || inlineError}</Text>
          <TouchableOpacity onPress={() => setInlineError(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <MaterialIcons name="close" size={16} color={colors.error} />
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Inventory List */}
      {isLoading && inventoryItems.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>{t('inventory.loading')}</Text>
        </View>
      ) : (
        <FlashList
          data={filteredItems}
          renderItem={renderInventoryItem}
          keyExtractor={item => buildInventoryItemKey(item.productId, item.variantId)}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={renderEmptyState}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
        />
      )}

      {/* Summary Footer */}
      <InventorySummaryFooter items={inventoryItems} />

      {/* Quick Stock Adjustment Modal */}
      <QuickStockAdjustmentModal
        visible={quickAdjustItem !== null}
        item={quickAdjustItem}
        isSubmitting={inventoryLoading}
        onClose={() => setQuickAdjustItem(null)}
        onSubmit={handleQuickAdjustSubmit}
      />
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
      flexDirection: 'row',
      alignItems: 'center',
      padding: spacing.md,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: spacing.xs,
    },
    headerIconButton: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitleGroup: {
      flex: 1,
    },
    title: {
      fontSize: typography.fontSize.xl,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    headerSubtitle: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
    },
    headerActionButton: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: borderRadius.md,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    headerActionButtonActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    searchContainer: {
      padding: spacing.md,
      backgroundColor: colors.surface,
    },
    searchInput: {
      marginBottom: 0,
    },
    errorContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      margin: spacing.md,
      padding: spacing.sm,
      backgroundColor: colors.errorBackground,
      borderRadius: borderRadius.md,
    },
    errorText: {
      flex: 1,
      color: colors.error,
      fontSize: typography.fontSize.sm,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    loadingText: {
      marginTop: spacing.md,
      color: colors.textSecondary,
    },
    listContent: {
      padding: spacing.md,
    },
    emptyState: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: spacing.xl,
    },
    emptyStateTitle: {
      fontSize: typography.fontSize.lg,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: spacing.sm,
      textAlign: 'center',
    },
    emptyStateText: {
      fontSize: typography.fontSize.md,
      color: colors.textSecondary,
      textAlign: 'center',
    },
  });

export default InventoryScreen;
