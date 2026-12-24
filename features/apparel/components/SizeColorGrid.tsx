/**
 * Size × colour grid for apparel. Rows are colours (with the colour's image),
 * columns are sizes. Each cell shows its own stock; cells with no variant or no
 * stock are disabled. Pure presentation: the caller decides what selecting does.
 */
import React, { useMemo } from 'react';
import { View, Text, Pressable, Image, StyleSheet } from 'react-native';
import { lightColors, spacing, typography, borderRadius } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import type { ProductVariant } from '../../catalogue/services/product/ProductServiceInterface';
import { buildVariantMatrix, cellKey, MatrixCell, MatrixSource } from '../domain/variantMatrix';

export interface SizeColorGridProps {
  product: MatrixSource;
  selectedVariantId?: string;
  onSelect: (variant: ProductVariant) => void;
}

export const SizeColorGrid: React.FC<SizeColorGridProps> = ({ product, selectedVariantId, onSelect }) => {
  const { t } = useTranslate();
  const matrix = useMemo(() => buildVariantMatrix(product), [product]);

  if (matrix.sizes.length === 0 && matrix.colors.length === 0) {
    return <Text style={styles.empty}>{t('apparel.grid.noVariants')}</Text>;
  }

  const sizes = matrix.sizes.length > 0 ? matrix.sizes : [''];
  const colors = matrix.colors.length > 0 ? matrix.colors : [''];
  const selected = Object.values(matrix.cells).find(c => c.variant.id === selectedVariantId);

  const statusOf = (cell: MatrixCell | undefined): string => {
    if (!cell) return t('apparel.grid.notStocked');
    return cell.available && cell.stock > 0 ? t('apparel.grid.stock', { count: cell.stock }) : t('apparel.grid.noStock');
  };

  return (
    <View accessibilityLabel={t('apparel.grid.title')} style={styles.container}>
      <Text style={styles.title}>{t('apparel.grid.title')}</Text>

      {colors.map(color => {
        const imageUrl = matrix.colorImages[color];
        return (
          <View key={color || 'no-colour'} style={styles.row}>
            <View style={styles.colorHeader}>
              {imageUrl ? (
                <Image
                  source={{ uri: imageUrl }}
                  style={{ width: 32, height: 32, borderRadius: borderRadius.sm }}
                  accessibilityIgnoresInvertColors
                />
              ) : null}
              <Text style={styles.colorName} numberOfLines={2}>
                {color || t('apparel.grid.colour')}
              </Text>
            </View>

            <View style={styles.cells}>
              {sizes.map(size => {
                const cell = matrix.cells[cellKey(size, color)];
                const enabled = !!cell && cell.available && cell.stock > 0;
                const isSelected = !!cell && cell.variant.id === selectedVariantId;
                return (
                  <Pressable
                    key={size || 'no-size'}
                    disabled={!enabled}
                    onPress={() => cell && onSelect(cell.variant)}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: !enabled, selected: isSelected }}
                    accessibilityLabel={t('apparel.grid.cellLabel', { color: color || '-', size: size || '-', status: statusOf(cell) })}
                    style={[styles.cell, isSelected && styles.cellSelected, !enabled && styles.cellDisabled]}
                  >
                    <Text style={[styles.sizeText, isSelected && styles.textSelected, !enabled && styles.textDisabled]}>
                      {size || color}
                    </Text>
                    <Text style={[styles.stockText, isSelected && styles.textSelected, !enabled && styles.textDisabled]}>
                      {cell && cell.stock > 0 && cell.available ? cell.stock : '–'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}

      {selected ? (
        <Text style={styles.selectedText}>{t('apparel.grid.selected', { size: selected.size || '-', color: selected.color || '-' })}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  title: { fontSize: typography.fontSize.md, fontWeight: '600', color: lightColors.textPrimary },
  empty: { color: lightColors.textSecondary, fontSize: typography.fontSize.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  colorHeader: { width: 96, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  colorName: { flexShrink: 1, color: lightColors.textPrimary, fontSize: typography.fontSize.xs },
  cells: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, flex: 1 },
  cell: {
    minWidth: 52,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: lightColors.border,
    alignItems: 'center',
  },
  cellSelected: { backgroundColor: lightColors.primary, borderColor: lightColors.primary },
  cellDisabled: { opacity: 0.4 },
  sizeText: { color: lightColors.textPrimary, fontSize: typography.fontSize.sm, fontWeight: '600' },
  stockText: { color: lightColors.textSecondary, fontSize: typography.fontSize.xs },
  textSelected: { color: lightColors.textOnPrimary },
  textDisabled: { color: lightColors.textDisabled },
  selectedText: { color: lightColors.textSecondary, fontSize: typography.fontSize.xs },
});
