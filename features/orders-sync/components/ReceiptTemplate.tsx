import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LocalOrder } from '../../basket/services/BasketServiceInterface';
import { lightColors, spacing, typography, borderRadius } from '../../../shared/utils/theme';
import { receiptLineAmounts } from '../../pricing/domain/receiptPricing';
import { useDateTimeFormat } from '../../../shared/hooks/useDateTimeFormat';
import type { ReceiptConfig } from '../../hardware/services/printer/ReceiptConfigService';
import {
  filterReceiptExtras,
  receiptClosingLinesFor,
  receiptExtraLines,
  receiptFooterLines,
  receiptItemDetailLines,
  receiptLabels,
  receiptPrintItemFields,
  withReceiptDefaults,
  type ReceiptExtras,
} from '../../hardware/domain/receiptDocument';
import { resolveReturnWindowDays } from '../../returns/domain/returnPolicy';

interface ReceiptTemplateProps {
  order: LocalOrder;
  currencySymbol?: string;
  businessName?: string;
  businessAddress?: string;
  businessPhone?: string;
  hidePrices?: boolean;
  /** Receipt settings (sections, language, text). Defaults apply when omitted. */
  config?: ReceiptConfig;
  /** Apparel and loyalty blocks loaded for this order */
  extras?: ReceiptExtras;
  /** Store return window in days, for the policy line */
  returnWindowDays?: number;
}

const NO_CONFIG = {} as ReceiptConfig;

const ReceiptTemplate: React.FC<ReceiptTemplateProps> = ({
  order,
  currencySymbol = '$',
  businessName,
  businessAddress,
  businessPhone,
  hidePrices = false,
  config = NO_CONFIG,
  extras = {},
  returnWindowDays,
}) => {
  const { formatDate, formatTime } = useDateTimeFormat();
  const cs = currencySymbol;
  const full = withReceiptDefaults(config);
  const lang = full.language;
  const labels = receiptLabels(lang);
  const rtl = lang === 'ar';
  const dirStyle = { writingDirection: rtl ? 'rtl' : 'ltr' } as const;
  const subtotal = order.subtotal;
  const tax = order.tax || 0;
  const discount = order.discountAmount || 0;

  const headerName = businessName ?? config.header?.businessName ?? 'RetailPOS';
  const headerAddress =
    businessAddress ?? ([config.header?.addressLine1, config.header?.addressLine2].filter(Boolean).join(', ') || undefined);
  const headerPhone = businessPhone ?? (config.header?.phone || undefined);

  const extraLines = receiptExtraLines(filterReceiptExtras(extras, full), lang, cs);
  const closingLines = receiptClosingLinesFor(hidePrices, full, resolveReturnWindowDays(returnWindowDays));
  const footerLines = receiptFooterLines(full);

  // Same detail rules as the printed receipt: size/colour, SKU, was-price and discounts, by section
  const itemDetailLines = (item: LocalOrder['items'][number]) =>
    receiptItemDetailLines(
      { name: item.name, quantity: item.quantity, price: item.price, ...receiptPrintItemFields(item, cs, lang) },
      full,
      !hidePrices
    );

  return (
    <View style={styles.receipt}>
      {/* ===== HEADER ===== */}
      <View style={styles.header}>
        <Text style={styles.businessName}>{headerName}</Text>
        {headerAddress && <Text style={styles.headerDetail}>{headerAddress}</Text>}
        {headerPhone && <Text style={styles.headerDetail}>Tel: {headerPhone}</Text>}
        {hidePrices && <Text style={[styles.headerDetail, { fontWeight: '700', marginTop: 4 }]}>GIFT RECEIPT</Text>}
      </View>

      <View style={styles.divider} />

      {/* ===== ORDER INFO ===== */}
      <View style={styles.orderInfo}>
        <View style={styles.infoRow}>
          <Text style={[styles.infoLabel, dirStyle]}>{labels.orderNumber}</Text>
          <Text style={styles.infoValue}>{order.id.slice(-8)}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={[styles.infoLabel, dirStyle]}>{labels.date}</Text>
          <Text style={styles.infoValue}>{formatDate(order.createdAt)}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={[styles.infoLabel, dirStyle]}>Time</Text>
          <Text style={styles.infoValue}>{formatTime(order.createdAt)}</Text>
        </View>
        {order.cashierName && (
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, dirStyle]}>{labels.cashier}</Text>
            <Text style={styles.infoValue}>{order.cashierName}</Text>
          </View>
        )}
        {full.sections.salesperson && order.salespersonName && (
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, dirStyle]}>{labels.salesperson}</Text>
            <Text style={styles.infoValue}>{order.salespersonName}</Text>
          </View>
        )}
        {full.sections.customer && order.customerName && (
          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, dirStyle]}>{labels.customer}</Text>
            <Text style={styles.infoValue}>{order.customerName}</Text>
          </View>
        )}
        {extraLines.map((line, index) => (
          <Text key={`extra-${index}`} style={styles.headerDetail}>
            {line}
          </Text>
        ))}
      </View>

      <View style={styles.divider} />

      {/* ===== ITEMS ===== */}
      <View style={styles.itemsSection}>
        {order.items.map((item, index) => {
          // What the line costs after its discounts; the list value is shown above it.
          const itemTotal = receiptLineAmounts(item).net;
          return (
            <View key={index} style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>{item.name}</Text>
                {itemDetailLines(item).map((line, lineIndex) => (
                  <Text key={`detail-${lineIndex}`} style={styles.itemQty}>
                    {line}
                  </Text>
                ))}
                {!hidePrices && item.quantity > 1 && (
                  <Text style={styles.itemQty}>
                    {item.quantity} x {cs}
                    {item.price.toFixed(2)}
                  </Text>
                )}
                {hidePrices && item.quantity > 1 && <Text style={styles.itemQty}>Qty: {item.quantity}</Text>}
              </View>
              {!hidePrices && (
                <Text style={styles.itemTotal}>
                  {cs}
                  {itemTotal.toFixed(2)}
                </Text>
              )}
            </View>
          );
        })}
      </View>

      {!hidePrices && (
        <>
          <View style={styles.divider} />

          {/* ===== TOTALS (bold & larger) ===== */}
          <View style={styles.totalsSection}>
            <View style={styles.totalRow}>
              <Text style={[styles.totalLabel, dirStyle]}>{labels.subtotal}</Text>
              <Text style={styles.totalValue}>
                {cs}
                {subtotal.toFixed(2)}
              </Text>
            </View>

            {tax > 0 && (
              <View style={styles.totalRow}>
                <Text style={[styles.totalLabel, dirStyle]}>{labels.tax}</Text>
                <Text style={styles.totalValue}>
                  {cs}
                  {tax.toFixed(2)}
                </Text>
              </View>
            )}

            {discount > 0 && (
              <View style={styles.totalRow}>
                <Text style={[styles.totalLabel, styles.discountText]}>Discount</Text>
                <Text style={[styles.totalValue, styles.discountText]}>
                  -{cs}
                  {discount.toFixed(2)}
                </Text>
              </View>
            )}

            <View style={styles.doubleDivider} />

            <View style={styles.totalRow}>
              <Text style={[styles.grandTotalLabel, dirStyle]}>{labels.total}</Text>
              <Text style={styles.grandTotalValue}>
                {cs}
                {order.total.toFixed(2)}
              </Text>
            </View>

            <View style={styles.doubleDivider} />

            {order.paymentMethod && (
              <View style={[styles.totalRow, { marginTop: spacing.sm }]}>
                <Text style={styles.paymentLabel}>Payment</Text>
                <Text style={styles.paymentValue}>{order.paymentMethod}</Text>
              </View>
            )}
          </View>
        </>
      )}

      {/* ===== FOOTER ===== */}
      <View style={styles.footer}>
        <View style={styles.divider} />
        {closingLines.map((line, index) => (
          <Text key={`close-${index}`} style={styles.footerText}>
            {line}
          </Text>
        ))}
        {footerLines.map((line, index) => (
          <Text key={`footer-${index}`} style={styles.footerText}>
            {line}
          </Text>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  receipt: {
    backgroundColor: lightColors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.md,
  },
  // Header
  header: {
    alignItems: 'center',
    paddingBottom: spacing.sm,
  },
  businessName: {
    fontSize: typography.fontSize.xl,
    fontWeight: '800',
    color: lightColors.textPrimary,
    textAlign: 'center',
  },
  headerDetail: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
    textAlign: 'center',
    marginTop: 2,
  },
  // Dividers
  divider: {
    height: 1,
    backgroundColor: lightColors.border,
    marginVertical: spacing.sm,
  },
  doubleDivider: {
    height: 3,
    backgroundColor: lightColors.textPrimary,
    marginVertical: spacing.xs,
  },
  // Order info
  orderInfo: {
    gap: 4,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  infoLabel: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
  },
  infoValue: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textPrimary,
    fontWeight: '500',
  },
  // Items
  itemsSection: {
    gap: spacing.sm,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  itemInfo: {
    flex: 1,
    marginRight: spacing.sm,
  },
  itemName: {
    fontSize: typography.fontSize.md,
    color: lightColors.textPrimary,
    fontWeight: '500',
  },
  itemQty: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
    marginTop: 2,
  },
  itemTotal: {
    fontSize: typography.fontSize.md,
    color: lightColors.textPrimary,
    fontWeight: '500',
  },
  // Totals - bold & larger
  totalsSection: {
    paddingVertical: spacing.xs,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  totalLabel: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: lightColors.textPrimary,
  },
  totalValue: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: lightColors.textPrimary,
  },
  discountText: {
    color: lightColors.error,
  },
  grandTotalLabel: {
    fontSize: typography.fontSize.xl,
    fontWeight: '800',
    color: lightColors.textPrimary,
  },
  grandTotalValue: {
    fontSize: typography.fontSize.xl,
    fontWeight: '800',
    color: lightColors.textPrimary,
  },
  paymentLabel: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: lightColors.textSecondary,
  },
  paymentValue: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: lightColors.textPrimary,
  },
  // Footer
  footer: {
    alignItems: 'center',
    paddingTop: spacing.xs,
  },
  footerText: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});

export default ReceiptTemplate;
