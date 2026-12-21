/**
 * Create / Edit Draft PO and Direct Quick Purchase (Stock-In) form.
 * Uses VendorPickerModal, ProductVariantPickerModal, and live money.ts totals.
 */

import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { formatMoney } from '../../../shared/utils/money';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { Button } from '../../../shared/components/Button';
import type { VendorRow } from '../repositories/ProcurementRepository';
import { calculatePOTotals } from '../utils/purchasePricing';
import { ProductVariantPickerModal, PickedProductVariant } from './ProductVariantPickerModal';
import { VendorPickerModal } from './VendorPickerModal';
import { PAYMENT_METHODS, PurchasePaymentMethod } from './PurchasePaymentModal';

export interface POFormLine {
  key: string;
  productId: string;
  variantId: string | null;
  productName: string;
  sku: string | null;
  optionSummary: string | null;
  orderedQty: string;
  unitCost: string;
  discountAmount: string;
}

export interface POFormState {
  vendorId: string | null;
  expectedDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  supplierInvoiceNo: string;
  notes: string;
  discountAmount: string;
  taxRatePct: string; // e.g. "20" for 20%
  shippingCost: string;
  lines: POFormLine[];
  markPaidNow: boolean;
  immediatePaymentMethod: PurchasePaymentMethod;
}

interface PurchaseOrderFormViewProps {
  mode: 'create' | 'edit' | 'quick_purchase';
  form: POFormState;
  vendors: ReadonlyArray<VendorRow>;
  platform: ECommercePlatform;
  currencyCode: string;
  isSaving: boolean;
  onChange: (patch: Partial<POFormState>) => void;
  onSave: () => void;
  onCancel: () => void;
}

function toNumber(raw: string): number {
  const n = parseFloat(raw);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export const PurchaseOrderFormView: React.FC<PurchaseOrderFormViewProps> = ({
  mode,
  form,
  vendors,
  platform,
  currencyCode,
  isSaving,
  onChange,
  onSave,
  onCancel,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const [vendorPickerOpen, setVendorPickerOpen] = useState(false);
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const isQuick = mode === 'quick_purchase';

  const pricing = useMemo(
    () =>
      calculatePOTotals({
        items: form.lines.map(l => ({
          orderedQty: parseInt(l.orderedQty, 10) || 0,
          unitCost: toNumber(l.unitCost),
          discountAmount: toNumber(l.discountAmount),
        })),
        orderDiscountAmount: toNumber(form.discountAmount),
        orderTaxRate: toNumber(form.taxRatePct) / 100,
        shippingCost: toNumber(form.shippingCost),
      }),
    [form.lines, form.discountAmount, form.taxRatePct, form.shippingCost]
  );

  const selectedVendorName = useMemo(() => {
    if (!form.vendorId) return t('purchases.vendors.noVendor');
    return vendors.find(v => v.id === form.vendorId)?.name ?? t('purchases.vendors.unknown');
  }, [form.vendorId, vendors, t]);

  const handlePickProduct = (picked: PickedProductVariant) => {
    const key = `${picked.productId}::${picked.variantId ?? 'base'}`;
    const existingIdx = form.lines.findIndex(l => l.key === key);
    if (existingIdx >= 0) {
      const next = form.lines.map((l, idx) =>
        idx === existingIdx ? { ...l, orderedQty: String((parseInt(l.orderedQty, 10) || 0) + 1) } : l
      );
      onChange({ lines: next });
      return;
    }
    onChange({
      lines: [
        ...form.lines,
        {
          key,
          productId: picked.productId,
          variantId: picked.variantId,
          productName: picked.productName,
          sku: picked.sku,
          optionSummary: picked.optionSummary,
          orderedQty: '1',
          unitCost: picked.unitCost > 0 ? String(picked.unitCost) : '',
          discountAmount: '',
        },
      ],
    });
  };

  const updateLine = (key: string, patch: Partial<POFormLine>) => {
    onChange({ lines: form.lines.map(l => (l.key === key ? { ...l, ...patch } : l)) });
  };

  const removeLine = (key: string) => {
    onChange({ lines: form.lines.filter(l => l.key !== key) });
  };

  const handleSave = () => {
    if (form.lines.length === 0) {
      setValidationError(t('purchases.form.itemsRequired'));
      return;
    }
    const invalidQty = form.lines.find(l => (parseInt(l.orderedQty, 10) || 0) <= 0);
    if (invalidQty) {
      setValidationError(t('purchases.form.invalidQty', { name: invalidQty.productName }));
      return;
    }
    if (form.expectedDate.trim() && Number.isNaN(Date.parse(form.expectedDate.trim()))) {
      setValidationError(t('purchases.form.invalidDate'));
      return;
    }
    if (form.dueDate.trim() && Number.isNaN(Date.parse(form.dueDate.trim()))) {
      setValidationError(t('purchases.form.invalidDate'));
      return;
    }
    setValidationError(null);
    onSave();
  };

  const title =
    mode === 'edit' ? t('purchases.form.editTitle') : isQuick ? t('purchases.form.quickTitle') : t('purchases.form.createTitle');

  const submitLabel = isSaving
    ? t('purchases.common.saving')
    : isQuick
      ? t('purchases.form.quickSubmit')
      : mode === 'edit'
        ? t('purchases.common.save')
        : t('purchases.form.createDraft');

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.background },
        header: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        title: { fontSize: typography.fontSize.lg, fontWeight: '700', color: colors.textPrimary, flex: 1 },
        scroll: { padding: spacing.md, paddingBottom: spacing.xl },
        banner: {
          backgroundColor: colors.primaryLight,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          marginBottom: spacing.md,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs,
        },
        bannerText: { flex: 1, fontSize: typography.fontSize.xs, color: colors.primary },
        sectionTitle: {
          fontSize: typography.fontSize.md,
          fontWeight: '700',
          color: colors.textPrimary,
          marginTop: spacing.sm,
          marginBottom: spacing.xs,
        },
        card: {
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.md,
          marginBottom: spacing.md,
          ...elevation.low,
        },
        label: {
          fontSize: typography.fontSize.sm,
          fontWeight: '600',
          color: colors.textSecondary,
          marginBottom: spacing.xs,
        },
        input: {
          backgroundColor: colors.inputBackground,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          fontSize: typography.fontSize.md,
          color: colors.textPrimary,
          marginBottom: spacing.sm,
        },
        pickerBtn: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.inputBackground,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          marginBottom: spacing.sm,
        },
        pickerText: { fontSize: typography.fontSize.md, color: colors.textPrimary },
        row2: { flexDirection: 'row', gap: spacing.sm },
        col: { flex: 1 },
        linesHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
        lineCard: {
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.sm,
          marginBottom: spacing.xs,
          borderWidth: 1,
          borderColor: colors.border,
        },
        lineTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
        lineName: { flex: 1, fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.textPrimary },
        lineMeta: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginBottom: spacing.xs },
        smallInputLabel: { fontSize: typography.fontSize.xs, color: colors.textSecondary, marginBottom: spacing.xs / 2 },
        smallInput: {
          backgroundColor: colors.inputBackground,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.sm,
          padding: spacing.xs,
          fontSize: typography.fontSize.sm,
          color: colors.textPrimary,
          textAlign: 'center',
        },
        lineTotalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs },
        lineTotalText: { fontSize: typography.fontSize.xs, color: colors.textSecondary },
        lineTotalBold: { fontSize: typography.fontSize.xs, fontWeight: '700', color: colors.textPrimary },
        summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.xs },
        summaryLabel: { fontSize: typography.fontSize.sm, color: colors.textSecondary },
        summaryValue: { fontSize: typography.fontSize.sm, color: colors.textPrimary, fontWeight: '500' },
        grandTotalRow: {
          flexDirection: 'row',
          justifyContent: 'space-between',
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: spacing.sm,
          marginTop: spacing.xs,
        },
        grandTotalLabel: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary },
        grandTotalValue: { fontSize: typography.fontSize.lg, fontWeight: '700', color: colors.primary },
        chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm },
        chip: {
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
          borderRadius: borderRadius.round,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.background,
        },
        chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
        chipText: { fontSize: typography.fontSize.xs, color: colors.textSecondary },
        chipTextActive: { color: colors.textOnPrimary, fontWeight: '600' },
        errorText: { fontSize: typography.fontSize.sm, color: colors.error, marginBottom: spacing.sm },
        emptyLines: {
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          padding: spacing.lg,
          alignItems: 'center',
          marginBottom: spacing.md,
        },
        emptyLinesText: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginBottom: spacing.xs },
        footer: {
          flexDirection: 'row',
          gap: spacing.sm,
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        },
        btn: { flex: 1 },
      }),
    [colors]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onCancel} accessibilityRole="button" accessibilityLabel={t('purchases.common.back')}>
          <MaterialIcons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>{title}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {isQuick && (
          <View style={styles.banner}>
            <MaterialIcons name="bolt" size={18} color={colors.primary} />
            <Text style={styles.bannerText}>{t('purchases.form.quickHint')}</Text>
          </View>
        )}

        {validationError ? <Text style={styles.errorText}>{validationError}</Text> : null}

        <View style={styles.card}>
          <Text style={styles.label}>{t('purchases.vendors.label')}</Text>
          <TouchableOpacity
            style={styles.pickerBtn}
            onPress={() => setVendorPickerOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t('purchases.vendors.selectVendor')}
          >
            <Text style={styles.pickerText}>{selectedVendorName}</Text>
            <MaterialIcons name="arrow-drop-down" size={22} color={colors.textSecondary} />
          </TouchableOpacity>

          <Text style={styles.label}>{t('purchases.form.invoiceNoLabel')}</Text>
          <TextInput
            style={styles.input}
            value={form.supplierInvoiceNo}
            onChangeText={v => onChange({ supplierInvoiceNo: v })}
            placeholder={t('purchases.form.invoiceNoPlaceholder')}
            placeholderTextColor={colors.textHint}
          />

          <View style={styles.row2}>
            {!isQuick && (
              <View style={styles.col}>
                <Text style={styles.label}>{t('purchases.form.expectedDateLabel')}</Text>
                <TextInput
                  style={styles.input}
                  value={form.expectedDate}
                  onChangeText={v => onChange({ expectedDate: v })}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.textHint}
                />
              </View>
            )}
            <View style={styles.col}>
              <Text style={styles.label}>{t('purchases.form.dueDateLabel')}</Text>
              <TextInput
                style={styles.input}
                value={form.dueDate}
                onChangeText={v => onChange({ dueDate: v })}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textHint}
              />
            </View>
          </View>
        </View>

        <View style={styles.linesHeader}>
          <Text style={styles.sectionTitle}>{t('purchases.form.linesTitle', { count: form.lines.length })}</Text>
          <Button title={t('purchases.form.addItem')} variant="outline" size="sm" onPress={() => setProductPickerOpen(true)} />
        </View>

        {form.lines.length === 0 ? (
          <TouchableOpacity style={styles.emptyLines} onPress={() => setProductPickerOpen(true)} accessibilityRole="button">
            <Text style={styles.emptyLinesText}>{t('purchases.form.noItemsYet')}</Text>
            <MaterialIcons name="add-circle-outline" size={24} color={colors.primary} />
          </TouchableOpacity>
        ) : (
          form.lines.map((line, idx) => (
            <View key={line.key} style={styles.lineCard}>
              <View style={styles.lineTop}>
                <Text style={styles.lineName}>
                  {line.productName}
                  {line.optionSummary ? ` · ${line.optionSummary}` : ''}
                </Text>
                <TouchableOpacity
                  onPress={() => removeLine(line.key)}
                  accessibilityRole="button"
                  accessibilityLabel={t('purchases.common.remove')}
                >
                  <MaterialIcons name="close" size={20} color={colors.error} />
                </TouchableOpacity>
              </View>
              {line.sku ? <Text style={styles.lineMeta}>{t('purchases.common.skuValue', { sku: line.sku })}</Text> : null}
              <View style={styles.row2}>
                <View style={styles.col}>
                  <Text style={styles.smallInputLabel}>{t('purchases.form.qtyLabel')}</Text>
                  <TextInput
                    style={styles.smallInput}
                    value={line.orderedQty}
                    onChangeText={v => updateLine(line.key, { orderedQty: v })}
                    keyboardType="number-pad"
                    placeholder="1"
                    placeholderTextColor={colors.textHint}
                  />
                </View>
                <View style={styles.col}>
                  <Text style={styles.smallInputLabel}>{t('purchases.form.unitCostLabel')}</Text>
                  <TextInput
                    style={styles.smallInput}
                    value={line.unitCost}
                    onChangeText={v => updateLine(line.key, { unitCost: v })}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={colors.textHint}
                  />
                </View>
                <View style={styles.col}>
                  <Text style={styles.smallInputLabel}>{t('purchases.form.lineDiscountLabel')}</Text>
                  <TextInput
                    style={styles.smallInput}
                    value={line.discountAmount}
                    onChangeText={v => updateLine(line.key, { discountAmount: v })}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={colors.textHint}
                  />
                </View>
              </View>
              <View style={styles.lineTotalRow}>
                <Text style={styles.lineTotalText}>
                  {t('purchases.form.landedCost', { cost: formatMoney(pricing.landedUnitCosts[idx] ?? 0, currencyCode) })}
                </Text>
                <Text style={styles.lineTotalBold}>{formatMoney(pricing.lines[idx]?.lineTotal ?? 0, currencyCode)}</Text>
              </View>
            </View>
          ))
        )}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t('purchases.form.financialsTitle')}</Text>
          <View style={styles.row2}>
            <View style={styles.col}>
              <Text style={styles.smallInputLabel}>{t('purchases.form.orderDiscountLabel')}</Text>
              <TextInput
                style={styles.input}
                value={form.discountAmount}
                onChangeText={v => onChange({ discountAmount: v })}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={colors.textHint}
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.smallInputLabel}>{t('purchases.form.taxPctLabel')}</Text>
              <TextInput
                style={styles.input}
                value={form.taxRatePct}
                onChangeText={v => onChange({ taxRatePct: v })}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={colors.textHint}
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.smallInputLabel}>{t('purchases.form.shippingLabel')}</Text>
              <TextInput
                style={styles.input}
                value={form.shippingCost}
                onChangeText={v => onChange({ shippingCost: v })}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={colors.textHint}
              />
            </View>
          </View>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t('purchases.financials.subtotal')}</Text>
            <Text style={styles.summaryValue}>{formatMoney(pricing.subtotal, currencyCode)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t('purchases.financials.discount')}</Text>
            <Text style={styles.summaryValue}>-{formatMoney(pricing.discountAmount, currencyCode)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t('purchases.financials.tax')}</Text>
            <Text style={styles.summaryValue}>{formatMoney(pricing.taxAmount, currencyCode)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t('purchases.financials.shipping')}</Text>
            <Text style={styles.summaryValue}>{formatMoney(pricing.shippingCost, currencyCode)}</Text>
          </View>
          <View style={styles.grandTotalRow}>
            <Text style={styles.grandTotalLabel}>{t('purchases.financials.total')}</Text>
            <Text style={styles.grandTotalValue}>{formatMoney(pricing.totalAmount, currencyCode)}</Text>
          </View>
        </View>

        {isQuick && (
          <View style={styles.card}>
            <Text style={styles.label}>{t('purchases.form.paymentStatusQuestion')}</Text>
            <View style={styles.chipRow}>
              <TouchableOpacity
                style={[styles.chip, form.markPaidNow && styles.chipActive]}
                onPress={() => onChange({ markPaidNow: true })}
                accessibilityRole="button"
              >
                <Text style={[styles.chipText, form.markPaidNow && styles.chipTextActive]}>{t('purchases.form.paidNow')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.chip, !form.markPaidNow && styles.chipActive]}
                onPress={() => onChange({ markPaidNow: false })}
                accessibilityRole="button"
              >
                <Text style={[styles.chipText, !form.markPaidNow && styles.chipTextActive]}>{t('purchases.form.payLater')}</Text>
              </TouchableOpacity>
            </View>
            {form.markPaidNow && (
              <View style={styles.chipRow}>
                {PAYMENT_METHODS.map(m => {
                  const active = form.immediatePaymentMethod === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => onChange({ immediatePaymentMethod: m })}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{t(`purchases.payment.methods.${m}`)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.label}>{t('purchases.common.notes')}</Text>
          <TextInput
            style={styles.input}
            value={form.notes}
            onChangeText={v => onChange({ notes: v })}
            placeholder={t('purchases.common.notesPlaceholder')}
            placeholderTextColor={colors.textHint}
            multiline
          />
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button title={t('purchases.common.cancel')} variant="outline" onPress={onCancel} style={styles.btn} disabled={isSaving} />
        <Button title={submitLabel} variant="primary" onPress={handleSave} loading={isSaving} disabled={isSaving} style={styles.btn} />
      </View>

      <VendorPickerModal
        visible={vendorPickerOpen}
        vendors={vendors}
        selectedVendorId={form.vendorId}
        onSelect={vendorId => onChange({ vendorId })}
        onClose={() => setVendorPickerOpen(false)}
      />

      <ProductVariantPickerModal
        visible={productPickerOpen}
        platform={platform}
        currencyCode={currencyCode}
        onSelect={handlePickProduct}
        onClose={() => setProductPickerOpen(false)}
      />
    </View>
  );
};
