/**
 * Change the size or colour of a basket line. Shows the product's size×colour
 * grid with the line's current variant selected; choosing another cell swaps
 * the line (quantity kept, or merged into an existing line for that variant).
 */
import React, { useEffect, useState } from 'react';
import { Modal, View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { lightColors, spacing, typography, borderRadius } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { translateServiceError } from '../../apparel/services/serviceErrorMessages';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { ProductServiceFactory } from '../../catalogue/services/product/ProductServiceFactory';
import type { Product, ProductVariant } from '../../catalogue/services/product/ProductServiceInterface';
import { SizeColorGrid } from '../../apparel/components/SizeColorGrid';
import { SwapTarget } from '../../apparel/domain/lineSwap';
import { lineForVariant } from '../../apparel/domain/variantMatrix';
import type { BasketItem } from '../services/basket';

export interface LineSwapModalProps {
  visible: boolean;
  onClose: () => void;
  item: Pick<BasketItem, 'id' | 'productId' | 'variantId' | 'properties'> | null;
  onSwap: (itemId: string, target: SwapTarget) => Promise<void>;
  loadProduct?: (productId: string) => Promise<Product | null>;
}

const defaultLoad = async (productId: string): Promise<Product | null> => {
  const service = ProductServiceFactory.getInstance().getService(ECommercePlatform.OFFLINE);
  return service.getProductById ? service.getProductById(productId) : null;
};

export const LineSwapModal: React.FC<LineSwapModalProps> = ({ visible, onClose, item, onSwap, loadProduct = defaultLoad }) => {
  const { t } = useTranslate();
  const [product, setProduct] = useState<Product | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !item) return;
    let cancelled = false;
    setLoaded(false);
    setMessage(null);
    loadProduct(item.productId)
      .then(p => {
        if (!cancelled) setProduct(p);
      })
      .catch(() => {
        if (!cancelled) setProduct(null);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, item, loadProduct]);

  const choose = async (variant: ProductVariant) => {
    if (!item || !product) return;
    if (variant.id === item.variantId) return onClose();
    const line = lineForVariant(product, variant, item.properties ?? {});
    try {
      await onSwap(item.id, {
        variantId: line.variantId,
        sku: line.sku,
        price: line.price,
        optionSummary: line.optionSummary,
        properties: line.properties,
      });
      onClose();
    } catch (err) {
      setMessage(`${t('apparel.swap.errors.failed')}${translateServiceError(err, t) ? ` ${translateServiceError(err, t)}` : ''}`);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('apparel.swap.title')}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('apparel.swap.close')}>
              <Text style={styles.link}>{t('apparel.swap.close')}</Text>
            </Pressable>
          </View>
          <ScrollView>
            {!loaded ? <Text style={styles.empty}>{t('apparel.swap.loading')}</Text> : null}
            {loaded && !product ? <Text style={styles.empty}>{t('apparel.swap.unavailable')}</Text> : null}
            {product ? <SizeColorGrid product={product} selectedVariantId={item?.variantId} onSelect={choose} /> : null}
            {message ? <Text style={styles.message}>{message}</Text> : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: spacing.md },
  container: {
    backgroundColor: lightColors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    gap: spacing.sm,
    maxHeight: '90%',
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: typography.fontSize.lg, fontWeight: '600', color: lightColors.textPrimary },
  link: { color: lightColors.primary, fontWeight: '600' },
  empty: { color: lightColors.textSecondary },
  message: { color: lightColors.error, fontSize: typography.fontSize.sm },
});
