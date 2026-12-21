/**
 * ReorderPointConfigScreen
 *
 * Configure reorder points per product or variant. Allows setting reorder point,
 * reorder quantity, and default vendor via a cross-platform modal picker.
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, ActivityIndicator, Modal } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { Button } from '../../../shared/components/Button';
import { Input } from '../../../shared/components/Input';
import { procurementService } from '../../procurement/services/ProcurementService';
import { vendorService } from '../../procurement/services/VendorService';
import { useProductsForDisplay } from '../../catalogue/hooks/useProducts';
import { VendorRow } from '../../procurement/repositories/ProcurementRepository';
import { buildInventoryItemKey } from '../utils/inventoryScanner.utils';

interface ProductWithConfig {
  key: string;
  productId: string;
  variantId?: string;
  name: string;
  sku?: string;
  currentStock?: number;
  reorderPoint?: number;
  reorderQty?: number;
  defaultVendorId?: string;
}

const ReorderPointConfigScreen: React.FC = () => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const tRef = React.useRef(t);
  tRef.current = t;
  const styles = useMemo(() => createStyles(colors), [colors]);

  const { products, isLoading: productsLoading } = useProductsForDisplay();
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [productConfigs, setProductConfigs] = useState<ProductWithConfig[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [vendorPickerVisible, setVendorPickerVisible] = useState(false);
  const [editValues, setEditValues] = useState<{
    reorderPoint: string;
    reorderQty: string;
    vendorId: string;
  }>({ reorderPoint: '', reorderQty: '', vendorId: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [allVendors, allConfigs] = await Promise.all([vendorService.findAll(), procurementService.getAllReorderConfigs()]);
      setVendors(allVendors);

      const configMap = new Map(
        allConfigs.map(config => [buildInventoryItemKey(config.product_id, config.variant_id || undefined), config])
      );

      const expanded: ProductWithConfig[] = products.flatMap(product => {
        if (product.variants && product.variants.length > 1) {
          return product.variants.map(variant => {
            const key = buildInventoryItemKey(product.id, variant.id);
            const config = configMap.get(key) ?? configMap.get(buildInventoryItemKey(product.id));
            return {
              key,
              productId: product.id,
              variantId: variant.id,
              name: variant.title ? `${product.name} — ${variant.title}` : product.name,
              sku: variant.sku || product.sku,
              currentStock: variant.inventoryQuantity,
              reorderPoint: config?.reorder_point,
              reorderQty: config?.reorder_qty,
              defaultVendorId: config?.default_vendor_id || undefined,
            };
          });
        }

        const key = buildInventoryItemKey(product.id, product.variantId);
        const config = configMap.get(key) ?? configMap.get(buildInventoryItemKey(product.id));
        return [
          {
            key,
            productId: product.id,
            variantId: product.variantId,
            name: product.name,
            sku: product.sku,
            currentStock: product.stock,
            reorderPoint: config?.reorder_point,
            reorderQty: config?.reorder_qty,
            defaultVendorId: config?.default_vendor_id || undefined,
          },
        ];
      });

      setProductConfigs(expanded);
    } catch {
      Alert.alert(tRef.current('common.error'), tRef.current('inventory.reorder.loadError'));
    } finally {
      setLoading(false);
    }
  }, [products]);

  useEffect(() => {
    if (!productsLoading) {
      loadData();
    }
  }, [productsLoading, loadData]);

  const startEdit = (item: ProductWithConfig) => {
    setEditingKey(item.key);
    setEditValues({
      reorderPoint: item.reorderPoint?.toString() || '',
      reorderQty: item.reorderQty?.toString() || '',
      vendorId: item.defaultVendorId || '',
    });
  };

  const cancelEdit = () => {
    setEditingKey(null);
    setVendorPickerVisible(false);
    setEditValues({ reorderPoint: '', reorderQty: '', vendorId: '' });
  };

  const saveConfig = async (item: ProductWithConfig) => {
    const reorderPoint = parseInt(editValues.reorderPoint, 10);
    const reorderQty = parseInt(editValues.reorderQty, 10);

    if (isNaN(reorderPoint) || reorderPoint < 0) {
      Alert.alert(t('inventory.reorder.validationErrorTitle'), t('inventory.reorder.invalidReorderPoint'));
      return;
    }

    if (isNaN(reorderQty) || reorderQty < 1) {
      Alert.alert(t('inventory.reorder.validationErrorTitle'), t('inventory.reorder.invalidReorderQty'));
      return;
    }

    setSaving(true);
    try {
      await procurementService.setReorderPoint(
        item.productId,
        item.variantId || null,
        reorderPoint,
        reorderQty,
        editValues.vendorId || null
      );

      setProductConfigs(prev =>
        prev.map(p =>
          p.key === item.key
            ? {
                ...p,
                reorderPoint,
                reorderQty,
                defaultVendorId: editValues.vendorId || undefined,
              }
            : p
        )
      );

      setEditingKey(null);
      Alert.alert(t('common.success'), t('inventory.reorder.saved'));
    } catch {
      Alert.alert(t('common.error'), t('inventory.reorder.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredConfigs = productConfigs.filter(
    item =>
      normalizedQuery === '' ||
      item.name.toLowerCase().includes(normalizedQuery) ||
      Boolean(item.sku && item.sku.toLowerCase().includes(normalizedQuery))
  );

  const renderProduct = ({ item }: { item: ProductWithConfig }) => {
    const isEditing = editingKey === item.key;
    const vendor = vendors.find(v => v.id === item.defaultVendorId);

    return (
      <View style={styles.productCard}>
        <View style={styles.productHeader}>
          <View style={styles.productInfo}>
            <Text style={styles.productName}>{item.name}</Text>
            <View style={styles.metaRow}>
              {item.sku ? (
                <Text style={styles.productSku}>
                  {t('inventory.skuLabel')}: {item.sku}
                </Text>
              ) : null}
              {item.currentStock !== undefined ? (
                <Text style={styles.productSku}>{t('inventory.inStockCount', { count: item.currentStock })}</Text>
              ) : null}
            </View>
          </View>
          {!isEditing ? (
            <TouchableOpacity
              onPress={() => startEdit(item)}
              style={styles.editButton}
              accessibilityLabel={t('common.edit')}
              accessibilityRole="button"
            >
              <MaterialIcons name="edit" size={20} color={colors.primary} />
            </TouchableOpacity>
          ) : null}
        </View>

        {isEditing ? (
          <View style={styles.editForm}>
            <View style={styles.formRow}>
              <Text style={styles.label}>{t('inventory.reorder.reorderPointLabel')}</Text>
              <TextInput
                style={styles.input}
                value={editValues.reorderPoint}
                onChangeText={val => setEditValues(prev => ({ ...prev, reorderPoint: val }))}
                keyboardType="number-pad"
                placeholder="10"
                placeholderTextColor={colors.textHint}
              />
            </View>

            <View style={styles.formRow}>
              <Text style={styles.label}>{t('inventory.reorder.reorderQtyLabel')}</Text>
              <TextInput
                style={styles.input}
                value={editValues.reorderQty}
                onChangeText={val => setEditValues(prev => ({ ...prev, reorderQty: val }))}
                keyboardType="number-pad"
                placeholder="50"
                placeholderTextColor={colors.textHint}
              />
            </View>

            <View style={styles.formRow}>
              <Text style={styles.label}>{t('inventory.reorder.defaultVendorLabel')}</Text>
              <TouchableOpacity style={styles.vendorPicker} onPress={() => setVendorPickerVisible(true)} accessibilityRole="button">
                <Text style={editValues.vendorId ? styles.vendorText : styles.vendorPlaceholder}>
                  {editValues.vendorId
                    ? vendors.find(v => v.id === editValues.vendorId)?.name || t('inventory.reorder.unknownVendor')
                    : t('inventory.reorder.selectVendor')}
                </Text>
                <MaterialIcons name="arrow-drop-down" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.formActions}>
              <Button title={t('common.save')} variant="success" onPress={() => saveConfig(item)} loading={saving} disabled={saving} />
              <Button title={t('common.cancel')} variant="ghost" onPress={cancelEdit} disabled={saving} />
            </View>
          </View>
        ) : (
          <View style={styles.configDisplay}>
            {item.reorderPoint !== undefined ? (
              <>
                <Text style={styles.configText}>
                  {t('inventory.reorder.reorderAtPrefix')} <Text style={styles.configValue}>{item.reorderPoint}</Text>
                </Text>
                <Text style={styles.configText}>
                  {t('inventory.reorder.reorderQtyPrefix')} <Text style={styles.configValue}>{item.reorderQty}</Text>
                </Text>
                {vendor ? (
                  <Text style={styles.configText}>
                    {t('inventory.reorder.vendorPrefix')} <Text style={styles.configValue}>{vendor.name}</Text>
                  </Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.noConfigText}>{t('inventory.reorder.notConfigured')}</Text>
            )}
          </View>
        )}
      </View>
    );
  };

  if (loading || productsLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>{t('inventory.reorder.loading')}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('inventory.reorder.title')}</Text>
        <Text style={styles.subtitle}>{t('inventory.reorder.subtitle')}</Text>
      </View>

      <View style={styles.searchContainer}>
        <Input
          placeholder={t('inventory.searchPlaceholder')}
          value={searchQuery}
          onChangeText={setSearchQuery}
          showClearButton
          containerStyle={styles.searchInput}
        />
      </View>

      <FlatList
        data={filteredConfigs}
        keyExtractor={item => item.key}
        renderItem={renderProduct}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <MaterialIcons name="inventory" size={64} color={colors.textHint} />
            <Text style={styles.emptyText}>{t('inventory.noProductsTitle')}</Text>
          </View>
        }
      />

      {/* Cross-platform Vendor Picker Modal */}
      <Modal visible={vendorPickerVisible} transparent animationType="fade" onRequestClose={() => setVendorPickerVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('inventory.reorder.selectVendorTitle')}</Text>
              <TouchableOpacity onPress={() => setVendorPickerVisible(false)} accessibilityLabel={t('common.close')}>
                <MaterialIcons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={[{ id: '', name: t('inventory.reorder.noVendor') }, ...vendors]}
              keyExtractor={v => v.id || '__none__'}
              renderItem={({ item: vendorOption }) => {
                const isSelected = editValues.vendorId === vendorOption.id;
                return (
                  <TouchableOpacity
                    style={[styles.vendorOption, isSelected && styles.vendorOptionSelected]}
                    onPress={() => {
                      setEditValues(prev => ({ ...prev, vendorId: vendorOption.id }));
                      setVendorPickerVisible(false);
                    }}
                  >
                    <Text style={[styles.vendorOptionText, isSelected && styles.vendorOptionTextSelected]}>{vendorOption.name}</Text>
                    {isSelected ? <MaterialIcons name="check" size={18} color={colors.primary} /> : null}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>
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
      marginBottom: spacing.xs,
    },
    subtitle: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
    },
    searchContainer: {
      padding: spacing.md,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    searchInput: {
      marginBottom: 0,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.background,
    },
    loadingText: {
      marginTop: spacing.md,
      color: colors.textSecondary,
    },
    listContent: {
      padding: spacing.md,
    },
    productCard: {
      backgroundColor: colors.surface,
      borderRadius: borderRadius.lg,
      padding: spacing.md,
      marginBottom: spacing.sm,
      ...elevation.low,
    },
    productHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: spacing.sm,
    },
    productInfo: {
      flex: 1,
    },
    productName: {
      fontSize: typography.fontSize.md,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: spacing.xs,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    productSku: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
    },
    editButton: {
      padding: spacing.xs,
    },
    configDisplay: {
      gap: spacing.xs,
    },
    configText: {
      fontSize: typography.fontSize.sm,
      color: colors.textSecondary,
    },
    configValue: {
      fontWeight: '600',
      color: colors.textPrimary,
    },
    noConfigText: {
      fontSize: typography.fontSize.sm,
      color: colors.textHint,
      fontStyle: 'italic',
    },
    editForm: {
      gap: spacing.md,
    },
    formRow: {
      gap: spacing.xs,
    },
    label: {
      fontSize: typography.fontSize.sm,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.md,
      padding: spacing.sm,
      fontSize: typography.fontSize.md,
      color: colors.textPrimary,
      backgroundColor: colors.inputBackground,
    },
    vendorPicker: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: borderRadius.md,
      padding: spacing.sm,
      backgroundColor: colors.inputBackground,
    },
    vendorText: {
      fontSize: typography.fontSize.md,
      color: colors.textPrimary,
    },
    vendorPlaceholder: {
      fontSize: typography.fontSize.md,
      color: colors.textHint,
    },
    formActions: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    emptyState: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
    },
    emptyText: {
      fontSize: typography.fontSize.md,
      color: colors.textSecondary,
      marginTop: spacing.md,
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'center',
      alignItems: 'center',
      padding: spacing.md,
    },
    modalSheet: {
      width: '100%',
      maxWidth: 420,
      maxHeight: '70%',
      backgroundColor: colors.surface,
      borderRadius: borderRadius.lg,
      padding: spacing.md,
      ...elevation.high,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: spacing.sm,
      paddingBottom: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    modalTitle: {
      fontSize: typography.fontSize.lg,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    vendorOption: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.sm,
      borderRadius: borderRadius.md,
    },
    vendorOptionSelected: {
      backgroundColor: colors.hover,
    },
    vendorOptionText: {
      fontSize: typography.fontSize.md,
      color: colors.textPrimary,
    },
    vendorOptionTextSelected: {
      fontWeight: '600',
      color: colors.primary,
    },
  });

export default ReorderPointConfigScreen;
