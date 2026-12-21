/**
 * Searchable, paginated product & variant picker for purchase orders,
 * quick stock-ins, and transfer orders. Always requests includeOutOfStock: true
 * because restocking targets out-of-stock items first.
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Modal, View, Text, TextInput, FlatList, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { formatMoney } from '../../../shared/utils/money';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { ProductServiceFactory } from '../../catalogue/services/product/ProductServiceFactory';
import type { Product } from '../../catalogue/services/product/ProductServiceInterface';
import { Button } from '../../../shared/components/Button';

export interface PickedProductVariant {
  productId: string;
  variantId: string | null;
  productName: string;
  sku: string | null;
  optionSummary: string | null;
  stockQty: number;
  unitCost: number;
}

interface ProductVariantPickerModalProps {
  visible: boolean;
  platform: ECommercePlatform;
  currencyCode: string;
  onSelect: (picked: PickedProductVariant) => void;
  onClose: () => void;
}

const PAGE_SIZE = 50;

function flattenProducts(products: ReadonlyArray<Product>): PickedProductVariant[] {
  const rows: PickedProductVariant[] = [];
  for (const product of products) {
    const variants = product.variants && product.variants.length > 0 ? product.variants : [];
    if (variants.length === 0) {
      rows.push({
        productId: product.id,
        variantId: null,
        productName: product.title,
        sku: null,
        optionSummary: null,
        stockQty: 0,
        unitCost: 0,
      });
      continue;
    }
    for (const v of variants) {
      const optionSummary = v.title && v.title !== 'Default' ? v.title : v.options && v.options.length > 0 ? v.options.join(' / ') : null;
      rows.push({
        productId: product.id,
        variantId: v.id,
        productName: product.title,
        sku: v.sku ?? null,
        optionSummary,
        stockQty: v.inventoryQuantity ?? 0,
        unitCost: v.costPrice && v.costPrice > 0 ? v.costPrice : 0,
      });
    }
  }
  return rows;
}

export const ProductVariantPickerModal: React.FC<ProductVariantPickerModalProps> = ({
  visible,
  platform,
  currencyCode,
  onSelect,
  onClose,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<PickedProductVariant[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(
    async (targetPage: number, query: string, append: boolean) => {
      setIsLoading(true);
      setError(null);
      try {
        const service = ProductServiceFactory.getInstance().getService(platform);
        const result = await service.getProducts({
          page: targetPage,
          limit: PAGE_SIZE,
          includeOutOfStock: true,
          search: query.trim() || undefined,
        });
        const rows = flattenProducts(result.products);
        setItems(prev => (append ? [...prev, ...rows] : rows));
        setPage(result.pagination.currentPage);
        setTotalPages(Math.max(1, result.pagination.totalPages));
      } catch (err) {
        setError(err instanceof Error ? err.message : t('purchases.picker.loadError'));
      } finally {
        setIsLoading(false);
      }
    },
    [platform, t]
  );

  useEffect(() => {
    if (!visible) return;
    const handle = setTimeout(() => {
      loadPage(1, search, false);
    }, 150);
    return () => clearTimeout(handle);
  }, [visible, search, loadPage]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        backdrop: {
          flex: 1,
          backgroundColor: colors.overlay,
          justifyContent: 'center',
          alignItems: 'center',
          padding: spacing.md,
        },
        sheet: {
          width: '100%',
          maxWidth: 640,
          maxHeight: '85%',
          backgroundColor: colors.surface,
          borderRadius: borderRadius.lg,
          overflow: 'hidden',
          ...elevation.high,
        },
        header: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: spacing.md,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        title: {
          fontSize: typography.fontSize.lg,
          fontWeight: '700',
          color: colors.textPrimary,
        },
        closeBtn: {
          padding: spacing.xs,
        },
        searchWrap: {
          flexDirection: 'row',
          alignItems: 'center',
          margin: spacing.md,
          paddingHorizontal: spacing.sm,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          backgroundColor: colors.inputBackground,
        },
        searchInput: {
          flex: 1,
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.xs,
          fontSize: typography.fontSize.md,
          color: colors.textPrimary,
        },
        row: {
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        rowInfo: {
          flex: 1,
          paddingRight: spacing.sm,
        },
        rowTitle: {
          fontSize: typography.fontSize.md,
          fontWeight: '600',
          color: colors.textPrimary,
        },
        rowMeta: {
          fontSize: typography.fontSize.xs,
          color: colors.textSecondary,
          marginTop: spacing.xs / 2,
        },
        rowRight: {
          alignItems: 'flex-end',
          gap: spacing.xs / 2,
        },
        stockBadge: {
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs / 2,
          borderRadius: borderRadius.sm,
        },
        stockText: {
          fontSize: typography.fontSize.xs,
          fontWeight: '600',
        },
        costText: {
          fontSize: typography.fontSize.xs,
          color: colors.textSecondary,
        },
        centerState: {
          padding: spacing.xl,
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.sm,
        },
        stateText: {
          fontSize: typography.fontSize.sm,
          color: colors.textSecondary,
          textAlign: 'center',
        },
        errorText: {
          fontSize: typography.fontSize.sm,
          color: colors.error,
          textAlign: 'center',
        },
        footer: {
          padding: spacing.md,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        },
      }),
    [colors]
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('purchases.picker.title')}</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel={t('purchases.common.close')}
            >
              <MaterialIcons name="close" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <View style={styles.searchWrap}>
            <MaterialIcons name="search" size={20} color={colors.textSecondary} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder={t('purchases.picker.searchPlaceholder')}
              placeholderTextColor={colors.textHint}
              autoFocus
              accessibilityLabel={t('purchases.picker.searchPlaceholder')}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')} accessibilityRole="button" accessibilityLabel={t('purchases.common.clear')}>
                <MaterialIcons name="clear" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>

          {error ? (
            <View style={styles.centerState}>
              <Text style={styles.errorText}>{error}</Text>
              <Button title={t('purchases.common.retry')} variant="outline" size="sm" onPress={() => loadPage(1, search, false)} />
            </View>
          ) : isLoading && items.length === 0 ? (
            <View style={styles.centerState}>
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.stateText}>{t('purchases.common.loading')}</Text>
            </View>
          ) : items.length === 0 ? (
            <View style={styles.centerState}>
              <MaterialIcons name="inventory-2" size={40} color={colors.textHint} />
              <Text style={styles.stateText}>{t('purchases.picker.empty')}</Text>
            </View>
          ) : (
            <FlatList
              data={items}
              keyExtractor={item => `${item.productId}::${item.variantId ?? 'base'}`}
              renderItem={({ item }) => {
                const isOut = item.stockQty <= 0;
                return (
                  <TouchableOpacity
                    style={styles.row}
                    onPress={() => {
                      onSelect(item);
                      onClose();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.productName}${item.optionSummary ? ` ${item.optionSummary}` : ''}`}
                  >
                    <View style={styles.rowInfo}>
                      <Text style={styles.rowTitle}>
                        {item.productName}
                        {item.optionSummary ? ` · ${item.optionSummary}` : ''}
                      </Text>
                      {item.sku ? <Text style={styles.rowMeta}>{t('purchases.common.skuValue', { sku: item.sku })}</Text> : null}
                    </View>
                    <View style={styles.rowRight}>
                      <View style={[styles.stockBadge, { backgroundColor: isOut ? colors.surface : colors.background }]}>
                        <Text style={[styles.stockText, { color: isOut ? colors.error : colors.textSecondary }]}>
                          {isOut ? t('purchases.picker.outOfStock') : t('purchases.picker.inStock', { qty: item.stockQty })}
                        </Text>
                      </View>
                      {item.unitCost > 0 ? (
                        <Text style={styles.costText}>
                          {t('purchases.picker.costLabel', { cost: formatMoney(item.unitCost, currencyCode) })}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              }}
              ListFooterComponent={
                page < totalPages ? (
                  <View style={styles.footer}>
                    <Button
                      title={isLoading ? t('purchases.common.loading') : t('purchases.picker.loadMore')}
                      variant="outline"
                      size="sm"
                      loading={isLoading}
                      onPress={() => loadPage(page + 1, search, true)}
                      fullWidth
                    />
                  </View>
                ) : undefined
              }
            />
          )}
        </View>
      </View>
    </Modal>
  );
};
