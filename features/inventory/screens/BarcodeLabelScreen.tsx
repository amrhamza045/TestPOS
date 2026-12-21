/**
 * BarcodeLabelScreen
 *
 * Multi-select products/variants and print barcode labels. Supports label format
 * configuration and CSV export fallback (native Share + Web/Electron Blob download).
 */

import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, Platform } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Paths, File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { spacing, typography } from '../../../shared/utils/theme';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { Button } from '../../../shared/components/Button';
import { Input } from '../../../shared/components/Input';
import { useProductsForDisplay } from '../../catalogue/hooks/useProducts';
import { barcodeLabelService, LabelData, LabelFormat } from '../services/BarcodeLabelService';
import { useAuthContext } from '../../authentication/contexts/AuthProvider';
import { buildInventoryItemKey } from '../utils/inventoryScanner.utils';
import { BarcodeLabelProductRow, ProductSelection } from '../components/BarcodeLabelProductRow';
import { LabelFormatCard } from '../components/LabelFormatCard';

const BarcodeLabelScreen: React.FC = () => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const { products } = useProductsForDisplay();
  const { user } = useAuthContext();
  const currency = useCurrency();

  const [productSelections, setProductSelections] = useState<ProductSelection[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [labelFormat, setLabelFormat] = useState<LabelFormat>(barcodeLabelService.getDefaultFormat());
  const [printing, setPrinting] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Merge product/variant rows while preserving active selections and quantities
  useEffect(() => {
    setProductSelections(prev => {
      const prevByKey = new Map(prev.map(item => [buildInventoryItemKey(item.productId, item.variantId), item]));
      return products.flatMap(product => {
        if (product.variants && product.variants.length > 1) {
          return product.variants.map(v => {
            const existing = prevByKey.get(buildInventoryItemKey(product.id, v.id));
            return {
              productId: product.id,
              variantId: v.id,
              name: `${product.name} — ${v.title}`,
              sku: v.sku || product.sku,
              barcode: v.barcode || product.barcode,
              price: v.price,
              selected: existing?.selected ?? false,
              quantity: existing?.quantity ?? 1,
              quantityInput: existing?.quantityInput,
            };
          });
        }
        const existing = prevByKey.get(buildInventoryItemKey(product.id, product.variantId));
        return [
          {
            productId: product.id,
            variantId: product.variantId,
            name: product.name,
            sku: product.sku,
            barcode: product.barcode,
            price: product.price,
            selected: existing?.selected ?? false,
            quantity: existing?.quantity ?? 1,
            quantityInput: existing?.quantityInput,
          },
        ];
      });
    });
  }, [products]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredProducts = productSelections.filter(
    product =>
      normalizedQuery === '' ||
      product.name.toLowerCase().includes(normalizedQuery) ||
      Boolean(product.sku && product.sku.toLowerCase().includes(normalizedQuery)) ||
      Boolean(product.barcode && product.barcode.toLowerCase().includes(normalizedQuery))
  );

  const selectedProducts = productSelections.filter(p => p.selected);
  const totalLabels = selectedProducts.reduce((sum, p) => sum + p.quantity, 0);
  const filteredKeys = useMemo(
    () => new Set(filteredProducts.map(p => buildInventoryItemKey(p.productId, p.variantId))),
    [filteredProducts]
  );
  const allFilteredSelected = filteredProducts.length > 0 && filteredProducts.every(p => p.selected);

  const isSameSelection = (p: ProductSelection, productId: string, variantId?: string) =>
    p.productId === productId && (p.variantId ?? undefined) === (variantId ?? undefined);

  const toggleProduct = (productId: string, variantId?: string) => {
    setProductSelections(prev => prev.map(p => (isSameSelection(p, productId, variantId) ? { ...p, selected: !p.selected } : p)));
  };

  // Allow empty input while typing, updating numeric quantity once valid
  const updateQuantity = (productId: string, rawQuantity: string, variantId?: string) => {
    const trimmed = rawQuantity.replace(/[^0-9]/g, '');
    const parsed = parseInt(trimmed, 10);
    setProductSelections(prev =>
      prev.map(p => {
        if (!isSameSelection(p, productId, variantId)) return p;
        return {
          ...p,
          quantityInput: trimmed,
          quantity: !isNaN(parsed) && parsed >= 1 ? parsed : p.quantity,
        };
      })
    );
  };

  // Toggle only the currently filtered rows
  const toggleSelectAll = () => {
    const nextSelected = !allFilteredSelected;
    setProductSelections(prev =>
      prev.map(p => (filteredKeys.has(buildInventoryItemKey(p.productId, p.variantId)) ? { ...p, selected: nextSelected } : p))
    );
  };

  const resetSelections = () => {
    setProductSelections(prev => prev.map(p => ({ ...p, selected: false, quantity: 1, quantityInput: undefined })));
  };

  const buildLabelData = (): LabelData[] =>
    selectedProducts.map(product => ({
      productId: product.productId,
      variantId: product.variantId,
      name: product.name,
      sku: product.sku,
      price: product.price,
      barcode: product.barcode || product.sku,
      quantity: product.quantity,
    }));

  const handlePrint = async () => {
    if (selectedProducts.length === 0) {
      Alert.alert(t('inventory.labels.noSelectionTitle'), t('inventory.labels.noSelectionPrint'));
      return;
    }

    const labelData = buildLabelData();
    const validation = barcodeLabelService.validateLabelData(labelData);
    if (!validation.valid) {
      Alert.alert(t('inventory.labels.validationErrorTitle'), validation.errors.join('\n'));
      return;
    }

    setPrinting(true);
    try {
      const result = await barcodeLabelService.printLabels(labelData, labelFormat, user?.id, currency.code);

      if (result.success) {
        if (result.failed > 0) {
          Alert.alert(
            t('inventory.labels.partialSuccessTitle'),
            t('inventory.labels.partialSuccessMessage', { printed: result.printed, failed: result.failed })
          );
        } else {
          Alert.alert(t('common.success'), t('inventory.labels.printSuccess', { printed: result.printed }));
        }
        resetSelections();
      } else {
        Alert.alert(t('inventory.labels.printFailedTitle'), t('inventory.labels.printFailedMessage', { error: result.error || '' }), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('inventory.labels.exportCsv'), onPress: () => handleExportCsv() },
        ]);
      }
    } catch {
      Alert.alert(t('common.error'), t('inventory.labels.printError'));
    } finally {
      setPrinting(false);
    }
  };

  const handleExportCsv = async () => {
    if (selectedProducts.length === 0) {
      Alert.alert(t('inventory.labels.noSelectionTitle'), t('inventory.labels.noSelectionExport'));
      return;
    }

    const labelData = buildLabelData();
    setExporting(true);
    try {
      const csvContent = await barcodeLabelService.exportToCsv(labelData, currency.code);
      const fileName = `barcode_labels_${new Date().toISOString().split('T')[0]}.csv`;

      if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof Blob !== 'undefined') {
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', fileName);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else {
        const file = new File(Paths.document, fileName);
        file.write(csvContent);

        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(file.uri, {
            mimeType: 'text/csv',
            dialogTitle: t('inventory.labels.exportDialogTitle'),
          });
        } else {
          Alert.alert(t('inventory.labels.exportCompleteTitle'), t('inventory.labels.exportCompleteMessage', { fileName }));
        }
      }

      resetSelections();
    } catch {
      Alert.alert(t('common.error'), t('inventory.labels.exportError'));
    } finally {
      setExporting(false);
    }
  };

  const renderProduct = ({ item }: { item: ProductSelection }) => (
    <BarcodeLabelProductRow
      item={item}
      currencyCode={currency.code}
      onToggle={id => toggleProduct(id, item.variantId)}
      onQuantityChange={(id, qty) => updateQuantity(id, qty, item.variantId)}
    />
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>{t('inventory.labels.title')}</Text>
        <Text style={styles.subtitle}>
          {selectedProducts.length > 0
            ? t('inventory.labels.selectedSummary', { products: selectedProducts.length, labels: totalLabels })
            : t('inventory.labels.subtitleEmpty')}
        </Text>
      </View>

      {/* Search and Select All */}
      <View style={styles.controls}>
        <Input
          placeholder={t('inventory.labels.searchPlaceholder')}
          value={searchQuery}
          onChangeText={setSearchQuery}
          showClearButton
          containerStyle={styles.searchInput}
        />
        <TouchableOpacity style={styles.selectAllButton} onPress={toggleSelectAll} accessibilityRole="button">
          <MaterialIcons name={allFilteredSelected ? 'check-box' : 'check-box-outline-blank'} size={20} color={colors.primary} />
          <Text style={styles.selectAllText}>{t('inventory.labels.selectAll')}</Text>
        </TouchableOpacity>
      </View>

      {/* Product List */}
      <FlatList
        data={filteredProducts}
        keyExtractor={item => buildInventoryItemKey(item.productId, item.variantId)}
        renderItem={renderProduct}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <MaterialIcons name="label" size={64} color={colors.textHint} />
            <Text style={styles.emptyText}>{t('inventory.noProductsTitle')}</Text>
          </View>
        }
      />

      {/* Label Format Settings */}
      {selectedProducts.length > 0 ? <LabelFormatCard format={labelFormat} onFormatChange={setLabelFormat} /> : null}

      {/* Action Buttons */}
      {selectedProducts.length > 0 ? (
        <View style={styles.actions}>
          <Button
            title={t('inventory.labels.printButton', { count: totalLabels })}
            variant="primary"
            onPress={handlePrint}
            loading={printing}
            disabled={printing || exporting}
            style={styles.actionButton}
          />
          <Button
            title={t('inventory.labels.exportCsv')}
            variant="outline"
            onPress={handleExportCsv}
            loading={exporting}
            disabled={printing || exporting}
            style={styles.actionButton}
          />
        </View>
      ) : null}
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
    controls: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: spacing.md,
      backgroundColor: colors.surface,
      gap: spacing.md,
    },
    searchInput: {
      flex: 1,
      marginBottom: 0,
    },
    selectAllButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    selectAllText: {
      fontSize: typography.fontSize.sm,
      color: colors.primary,
      fontWeight: '600',
    },
    listContent: {
      padding: spacing.md,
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
    actions: {
      flexDirection: 'row',
      padding: spacing.md,
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      gap: spacing.sm,
    },
    actionButton: {
      flex: 1,
    },
  });

export default BarcodeLabelScreen;
