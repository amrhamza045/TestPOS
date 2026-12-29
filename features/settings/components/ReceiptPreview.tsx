import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import type { ReceiptConfig } from '../../hardware/services/printer/ReceiptConfigService';
import type { ReceiptData } from '../../hardware/services/printer/PrinterTypes';
import {
  withReceiptDefaults,
  applyReceiptSections,
  receiptBarcodeEnabled,
  receiptClosingLines,
  receiptExtraLines,
  receiptFooterLines,
  receiptItemExtras,
  receiptLabels,
} from '../../hardware/domain/receiptDocument';
import { resolveReturnWindowDays } from '../../returns/domain/returnPolicy';
import { receiptOrderNumber } from '../../orders-sync/domain/receiptBarcode';
import { lightColors, spacing, borderRadius } from '../../../shared/utils/theme';

/** Sample receipt used by the designer. It has every apparel and loyalty field, so each toggle shows its effect. */
export function buildReceiptPreviewSample(language: ReceiptConfig['language'], currencySymbol: string): ReceiptData {
  const discountPricing = {
    price: 45,
    quantity: 1,
    pricing: { promotions: [{ name: 'Summer sale', amount: 15 }], promotionAmount: 15, lineDiscountAmount: 0 },
    lineDiscount: null,
  };
  return {
    orderId: 'PREVIEW00000ORDER',
    items: [
      {
        name: 'Linen Shirt',
        quantity: 1,
        price: 45,
        optionSummary: 'Size: M / Color: Blue',
        sku: 'LS-M-BLU',
        ...receiptItemExtras(discountPricing, currencySymbol, language),
      },
      { name: 'Silk Scarf', quantity: 1, price: 30, optionSummary: 'Color: Red', sku: 'SC-RED' },
    ],
    subtotal: 75,
    tax: 0,
    total: 75,
    paymentMethod: 'card',
    date: new Date(2026, 11, 24, 14, 30),
    cashierName: 'Cashier',
    customerName: 'Sample Customer',
    salesperson: 'Sara',
    layaway: { total: 300, paid: 100, balance: 200, dueDate: '01/31/2027' },
    alterations: [{ itemName: 'Trousers', note: 'Hem 2 cm', fee: 8, dueDate: '01/10/2027' }],
    loyalty: { earned: 45, balance: 320 },
    currencySymbol,
  };
}

interface ReceiptPreviewProps {
  config: ReceiptConfig;
  /** Store return window shown in the policy sentence */
  returnWindowDays?: number;
  /** Store currency symbol for the sample amounts */
  currencySymbol?: string;
}

/** Live preview of the receipt using the same content rules as the printers. */
export const ReceiptPreview: React.FC<ReceiptPreviewProps> = ({ config: rawConfig, returnWindowDays: configuredDays, currencySymbol }) => {
  const { t } = useTranslate();
  const config = withReceiptDefaults(rawConfig);
  const labels = receiptLabels(config.language);
  const rtl = config.language === 'ar';
  const currency = currencySymbol || '$';
  const data = applyReceiptSections(buildReceiptPreviewSample(config.language, currency), config);
  const returnDays = resolveReturnWindowDays(configuredDays);
  const direction = { writingDirection: rtl ? 'rtl' : 'ltr' } as const;
  const align = { textAlign: rtl ? 'right' : 'left' } as const;
  const businessName = config.header.businessName || 'RetailPOS';

  return (
    <View testID="receipt-preview" style={styles.wrapper}>
      <Text style={[styles.title, direction]}>{t('settings.receipt.designer.previewTitle')}</Text>
      <Text style={[styles.description, direction]}>{t('settings.receipt.designer.previewDescription')}</Text>

      <View style={styles.paper}>
        <Text style={[styles.center, styles.bold, direction]}>{businessName}</Text>

        <View style={styles.divider} />
        <Text
          style={[styles.line, direction, align]}
        >{`${labels.orderNumber}: ${data.fiscalNumber ?? receiptOrderNumber(data.orderId)}`}</Text>
        <Text style={[styles.line, direction, align]}>{`${labels.date}: ${data.date.toLocaleDateString()}`}</Text>
        <Text style={[styles.line, direction, align]}>{`${labels.cashier}: ${data.cashierName}`}</Text>
        {data.customerName && <Text style={[styles.line, direction, align]}>{`${labels.customer}: ${data.customerName}`}</Text>}
        {receiptExtraLines(data, config.language, currency).map((line, i) => (
          <Text key={`extra-${i}`} style={[styles.line, direction, align]}>
            {line}
          </Text>
        ))}

        {receiptBarcodeEnabled(config) && (
          <View style={styles.barcode} testID="receipt-preview-barcode">
            <Text style={[styles.center, direction]}>{labels.barcode}</Text>
          </View>
        )}

        <View style={styles.divider} />
        {data.items.map((item, itemIndex) => (
          <View key={`item-${itemIndex}`} style={styles.item}>
            <Text
              style={[styles.line, styles.bold, direction, align]}
            >{`${item.name}  ${currency}${(item.price * item.quantity).toFixed(2)}`}</Text>
            {(item.details ?? []).map((detail, detailIndex) => (
              <Text key={`detail-${detailIndex}`} style={[styles.detail, direction, align]}>
                {detail}
              </Text>
            ))}
          </View>
        ))}

        <View style={styles.divider} />
        <Text style={[styles.line, direction, align]}>{`${labels.total}: ${currency}${data.total.toFixed(2)}`}</Text>

        <View style={styles.divider} />
        {receiptClosingLines(data, config, returnDays).map((line, i) => (
          <Text key={`close-${i}`} style={[styles.center, direction]}>
            {line}
          </Text>
        ))}
        {receiptFooterLines(config).map((line, i) => (
          <Text key={`footer-${i}`} style={[styles.center, direction]}>
            {line}
          </Text>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { marginTop: spacing.md },
  title: { fontSize: 16, fontWeight: '600', color: lightColors.textPrimary },
  description: { fontSize: 13, color: lightColors.textSecondary, marginBottom: spacing.sm },
  paper: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: lightColors.border,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    maxWidth: 320,
    alignSelf: 'center',
    width: '100%',
  },
  center: { textAlign: 'center', fontSize: 12, color: '#111111', marginVertical: 1 },
  line: { fontSize: 12, color: '#111111', marginVertical: 1 },
  detail: { fontSize: 11, color: '#444444', marginLeft: 8 },
  bold: { fontWeight: '700' },
  item: { marginBottom: 4 },
  divider: { borderBottomWidth: 1, borderStyle: 'dashed', borderColor: '#999999', marginVertical: 6 },
  barcode: {
    borderWidth: 1,
    borderColor: '#999999',
    borderStyle: 'dashed',
    paddingVertical: 10,
    marginVertical: 6,
  },
});
