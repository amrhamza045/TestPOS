/**
 * PurchaseOrdersScreen
 *
 * Complete purchasing workflow: search, status/overdue/vendor filters,
 * Create Draft PO, Edit Draft PO, Direct Quick Purchase (Stock-In),
 * Partial/Full Goods Receiving (with rejected qty & actual cost override),
 * AP Payments ledger, Cancel PO, and cross-platform CSV export.
 * Reads optional `prefillItem` and `mode` from route params via useRoute().
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, ActivityIndicator, ScrollView } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { MoreStackParamList } from '../../../app/navigation/types';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { Button } from '../../../shared/components/Button';
import { formatMoney, subtractMoney } from '../../../shared/utils/money';
import { getCurrencyInfo } from '../../../shared/utils/currency';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { useAuthContext } from '../../authentication/contexts/AuthProvider';
import { useEcommerceSettings } from '../../platform-clients/hooks/useEcommerceSettings';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { procurementService } from '../services/ProcurementService';
import { vendorService } from '../services/VendorService';
import type {
  POStatus,
  PurchaseOrderItemRow,
  PurchaseOrderRow,
  PurchasePaymentRow,
  VendorRow,
} from '../repositories/ProcurementRepository';
import { formatPODisplayNumber, isPOOverdue } from '../utils/purchasePricing';
import { exportCsvFile } from '../utils/exportFile';
import { PurchaseOrderFormView, POFormState } from '../components/PurchaseOrderFormView';
import { PurchaseOrderDetailView } from '../components/PurchaseOrderDetailView';
import { PurchaseOrderReceiveView, ReceiveEntryState } from '../components/PurchaseOrderReceiveView';
import { PurchasePaymentModal } from '../components/PurchasePaymentModal';
import { VendorPickerModal } from '../components/VendorPickerModal';

type ViewMode = 'list' | 'detail' | 'receive' | 'create' | 'edit' | 'quick_purchase';
type StatusFilter = 'all' | 'overdue' | POStatus;

const EMPTY_FORM: POFormState = {
  vendorId: null,
  expectedDate: '',
  dueDate: '',
  supplierInvoiceNo: '',
  notes: '',
  discountAmount: '',
  taxRatePct: '',
  shippingCost: '',
  lines: [],
  markPaidNow: true,
  immediatePaymentMethod: 'cash',
};

function parseIsoDate(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? null : parsed;
}

function toIsoDate(ms: number | null): string {
  return ms ? new Date(ms).toISOString().slice(0, 10) : '';
}

const PurchaseOrdersScreen: React.FC = () => {
  const route = useRoute<RouteProp<MoreStackParamList, 'PurchaseOrders'>>();
  const { user } = useAuthContext();
  const currency = useCurrency();
  const { colors } = useTheme();
  const { t } = useTranslate();
  const { ecommerceSettings } = useEcommerceSettings();
  const platform = (ecommerceSettings?.platform ?? ECommercePlatform.OFFLINE) as ECommercePlatform;
  const decimals = getCurrencyInfo(currency.code)?.decimals ?? 2;

  const [pos, setPos] = useState<PurchaseOrderRow[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [view, setView] = useState<ViewMode>('list');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [vendorFilterId, setVendorFilterId] = useState<string | null>(null);
  const [vendorFilterOpen, setVendorFilterOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedPO, setSelectedPO] = useState<PurchaseOrderRow | null>(null);
  const [poItems, setPoItems] = useState<PurchaseOrderItemRow[]>([]);
  const [poPayments, setPoPayments] = useState<PurchasePaymentRow[]>([]);
  const [lastSyncPending, setLastSyncPending] = useState(false);

  const [form, setForm] = useState<POFormState>(EMPTY_FORM);
  const [receiveEntries, setReceiveEntries] = useState<Record<string, ReceiveEntryState>>({});
  const [saving, setSaving] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const routeInitApplied = useRef(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const [allPos, allVendors] = await Promise.all([procurementService.findAllPOs(), vendorService.findAll({ includeInactive: true })]);
      setPos(allPos);
      setVendors(allVendors);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Honor prefillItem / mode passed from InventoryScreen or ProcurementScreen.
  useEffect(() => {
    if (routeInitApplied.current) return;
    const params = route.params;
    if (!params) return;
    routeInitApplied.current = true;

    if (params.prefillItem) {
      const p = params.prefillItem;
      setForm({
        ...EMPTY_FORM,
        vendorId: p.vendorId ?? null,
        lines: [
          {
            key: `${p.productId}::${p.variantId ?? 'base'}`,
            productId: p.productId,
            variantId: p.variantId ?? null,
            productName: p.productName,
            sku: p.sku ?? null,
            optionSummary: null,
            orderedQty: String(p.suggestedQty && p.suggestedQty > 0 ? p.suggestedQty : 1),
            unitCost: p.unitCost && p.unitCost > 0 ? String(p.unitCost) : '',
            discountAmount: '',
          },
        ],
      });
      setView(params.mode === 'quick_purchase' ? 'quick_purchase' : 'create');
    } else if (params.mode === 'create' || params.mode === 'quick_purchase') {
      setForm(EMPTY_FORM);
      setView(params.mode);
    }
  }, [route.params]);

  const activeVendors = useMemo(() => vendors.filter(v => v.is_active !== 0), [vendors]);
  const vendorName = useCallback(
    (vendorId: string | null) =>
      vendorId ? (vendors.find(v => v.id === vendorId)?.name ?? t('purchases.vendors.unknown')) : t('purchases.vendors.noVendor'),
    [vendors, t]
  );

  const filteredPOs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pos.filter(po => {
      if (vendorFilterId && po.vendor_id !== vendorFilterId) return false;
      if (statusFilter === 'overdue' && !isPOOverdue(po)) return false;
      if (statusFilter !== 'all' && statusFilter !== 'overdue' && po.status !== statusFilter) return false;
      if (!q) return true;
      const num = formatPODisplayNumber(po).toLowerCase();
      const vName = vendorName(po.vendor_id).toLowerCase();
      const inv = (po.supplier_invoice_no ?? '').toLowerCase();
      return num.includes(q) || vName.includes(q) || inv.includes(q);
    });
  }, [pos, statusFilter, vendorFilterId, searchQuery, vendorName]);

  const openDetail = async (po: PurchaseOrderRow, syncPendingFlag = false) => {
    const [items, payments] = await Promise.all([procurementService.findPOItems(po.id), procurementService.findPaymentsByPO(po.id)]);
    setSelectedPO(po);
    setPoItems(items);
    setPoPayments(payments);
    setLastSyncPending(syncPendingFlag);
    setView('detail');
  };

  const openCreate = (mode: 'create' | 'quick_purchase') => {
    setSelectedPO(null);
    setForm(EMPTY_FORM);
    setView(mode);
  };

  const openEditDraft = () => {
    if (!selectedPO) return;
    setForm({
      vendorId: selectedPO.vendor_id,
      expectedDate: toIsoDate(selectedPO.expected_date),
      dueDate: toIsoDate(selectedPO.due_date),
      supplierInvoiceNo: selectedPO.supplier_invoice_no ?? '',
      notes: selectedPO.notes ?? '',
      discountAmount: selectedPO.discount_amount > 0 ? String(selectedPO.discount_amount) : '',
      taxRatePct: selectedPO.tax_rate && selectedPO.tax_rate > 0 ? String(selectedPO.tax_rate * 100) : '',
      shippingCost: selectedPO.shipping_cost > 0 ? String(selectedPO.shipping_cost) : '',
      lines: poItems.map(i => ({
        key: `${i.product_id}::${i.variant_id ?? 'base'}`,
        productId: i.product_id,
        variantId: i.variant_id,
        productName: i.product_name,
        sku: i.sku,
        optionSummary: i.option_summary,
        orderedQty: String(i.ordered_qty),
        unitCost: i.unit_cost > 0 ? String(i.unit_cost) : '',
        discountAmount: i.discount_amount > 0 ? String(i.discount_amount) : '',
      })),
      markPaidNow: false,
      immediatePaymentMethod: 'cash',
    });
    setView('edit');
  };

  const openReceive = () => {
    const defaults: Record<string, ReceiveEntryState> = {};
    for (const item of poItems) {
      defaults[item.id] = {
        receiveNow: String(Math.max(0, item.ordered_qty - item.received_qty)),
        rejectedQty: '0',
        actualUnitCost: '',
      };
    }
    setReceiveEntries(defaults);
    setView('receive');
  };

  const buildPayloadFromForm = () => ({
    vendorId: form.vendorId,
    expectedDate: parseIsoDate(form.expectedDate),
    dueDate: parseIsoDate(form.dueDate),
    supplierInvoiceNo: form.supplierInvoiceNo.trim() || null,
    notes: form.notes.trim() || null,
    discountAmount: parseFloat(form.discountAmount) || 0,
    taxRate: (parseFloat(form.taxRatePct) || 0) / 100,
    shippingCost: parseFloat(form.shippingCost) || 0,
    currency: currency.code,
    items: form.lines.map(l => ({
      productId: l.productId,
      variantId: l.variantId,
      productName: l.productName,
      sku: l.sku,
      optionSummary: l.optionSummary,
      orderedQty: parseInt(l.orderedQty, 10) || 0,
      unitCost: parseFloat(l.unitCost) || 0,
      discountAmount: parseFloat(l.discountAmount) || 0,
    })),
  });

  const handleSaveForm = async () => {
    setSaving(true);
    try {
      const payload = buildPayloadFromForm();
      if (view === 'edit' && selectedPO) {
        await procurementService.updateDraftPO(selectedPO.id, payload, user?.id);
        await load();
        const refreshed = await procurementService.findPOById(selectedPO.id);
        if (refreshed) await openDetail(refreshed);
        else setView('list');
      } else if (view === 'quick_purchase') {
        const res = await procurementService.quickPurchase({
          ...payload,
          createdBy: user?.id,
          platform,
        });
        if (!res.success || !res.poId) {
          Alert.alert(t('purchases.common.error'), res.error ?? t('purchases.form.saveError'));
          return;
        }
        // If markPaidNow was toggled, record full payment against persisted total_amount.
        if (form.markPaidNow) {
          const created = await procurementService.findPOById(res.poId);
          if (created && created.total_amount > 0) {
            await procurementService.recordPayment({
              purchaseOrderId: res.poId,
              amount: created.total_amount,
              method: form.immediatePaymentMethod,
              recordedBy: user?.id,
            });
          }
        }
        await load();
        const refreshed = await procurementService.findPOById(res.poId);
        if (refreshed) await openDetail(refreshed, Boolean(res.platformSyncPending));
        else setView('list');
      } else {
        const newId = await procurementService.createPO({ ...payload, createdBy: user?.id });
        await load();
        const created = await procurementService.findPOById(newId);
        if (created) await openDetail(created);
        else setView('list');
      }
    } catch (err) {
      Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.form.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitPO = async () => {
    if (!selectedPO) return;
    Alert.alert(t('purchases.detail.submit'), t('purchases.detail.submitConfirm'), [
      { text: t('purchases.common.cancel'), style: 'cancel' },
      {
        text: t('purchases.detail.submit'),
        onPress: async () => {
          try {
            await procurementService.submitPO(selectedPO.id, user?.id);
            await load();
            const refreshed = await procurementService.findPOById(selectedPO.id);
            if (refreshed) await openDetail(refreshed);
            else setView('list');
          } catch (err) {
            Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.form.saveError'));
          }
        },
      },
    ]);
  };

  const handleCancelPO = async () => {
    if (!selectedPO) return;
    Alert.alert(t('purchases.detail.cancelPO'), t('purchases.detail.cancelConfirm'), [
      { text: t('purchases.common.no'), style: 'cancel' },
      {
        text: t('purchases.detail.cancelPO'),
        style: 'destructive',
        onPress: async () => {
          try {
            await procurementService.cancelPO(selectedPO.id, user?.id);
            await load();
            setView('list');
          } catch (err) {
            Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.form.saveError'));
          }
        },
      },
    ]);
  };

  const handleReceive = async () => {
    if (!selectedPO) return;
    setSaving(true);
    try {
      const lines = poItems.map(i => {
        const entry = receiveEntries[i.id] ?? { receiveNow: '0', rejectedQty: '0', actualUnitCost: '' };
        const parsedCost = entry.actualUnitCost.trim() ? parseFloat(entry.actualUnitCost) : undefined;
        return {
          itemId: i.id,
          receiveNow: parseInt(entry.receiveNow, 10) || 0,
          rejectedQty: parseInt(entry.rejectedQty, 10) || 0,
          actualUnitCost: parsedCost !== undefined && Number.isFinite(parsedCost) ? parsedCost : undefined,
        };
      });
      const result = await procurementService.receivePO(selectedPO.id, lines, platform, user?.id);
      if (result.success) {
        await load();
        const refreshed = await procurementService.findPOById(selectedPO.id);
        if (refreshed) await openDetail(refreshed, Boolean(result.platformSyncPending));
        else setView('list');
      } else {
        Alert.alert(t('purchases.common.error'), result.error ?? t('purchases.receive.failed'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (payload: { amount: number; method: string; reference: string | null; notes: string | null }) => {
    if (!selectedPO) return;
    setSaving(true);
    try {
      await procurementService.recordPayment({
        purchaseOrderId: selectedPO.id,
        ...payload,
        recordedBy: user?.id,
      });
      setPaymentModalOpen(false);
      await load();
      const refreshed = await procurementService.findPOById(selectedPO.id);
      if (refreshed) await openDetail(refreshed, lastSyncPending);
    } catch (err) {
      Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.payment.error'));
    } finally {
      setSaving(false);
    }
  };

  const handleExportListCsv = async () => {
    try {
      const statusArg = statusFilter === 'all' || statusFilter === 'overdue' ? undefined : statusFilter;
      const csv = await procurementService.exportPurchaseOrdersCsv(undefined, undefined, statusArg, decimals);
      await exportCsvFile('purchase-orders.csv', csv);
    } catch (err) {
      Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.export.failed'));
    }
  };

  const handleExportDetailCsv = async () => {
    if (!selectedPO) return;
    try {
      const csv = await procurementService.exportPurchaseOrderDetailCsv(selectedPO.id, decimals);
      await exportCsvFile(`${formatPODisplayNumber(selectedPO)}.csv`, csv);
    } catch (err) {
      Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.export.failed'));
    }
  };

  const statusColor = (status: POStatus) =>
    status === 'received'
      ? colors.success
      : status === 'cancelled'
        ? colors.error
        : status === 'partially_received'
          ? colors.warning
          : status === 'ordered'
            ? colors.info
            : colors.textSecondary;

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
        title: { flex: 1, fontSize: typography.fontSize.xl, fontWeight: '700', color: colors.textPrimary },
        headerActions: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
        iconBtn: { padding: spacing.xs },
        controls: {
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.md,
          paddingBottom: spacing.sm,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        searchRow: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center', marginTop: spacing.sm, marginBottom: spacing.sm },
        searchWrap: {
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          paddingHorizontal: spacing.sm,
          backgroundColor: colors.inputBackground,
        },
        searchInput: {
          flex: 1,
          paddingVertical: spacing.xs,
          paddingHorizontal: spacing.xs,
          fontSize: typography.fontSize.sm,
          color: colors.textPrimary,
        },
        vendorBtn: {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs / 2,
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
          borderWidth: 1,
          borderColor: vendorFilterId ? colors.primary : colors.border,
          borderRadius: borderRadius.md,
          backgroundColor: vendorFilterId ? colors.primaryLight : colors.background,
        },
        vendorBtnText: {
          fontSize: typography.fontSize.xs,
          color: vendorFilterId ? colors.primary : colors.textSecondary,
          fontWeight: '600',
        },
        filterRow: { flexGrow: 0 },
        chip: {
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
          borderRadius: borderRadius.round,
          backgroundColor: colors.inputBackground,
          marginRight: spacing.xs,
        },
        chipActive: { backgroundColor: colors.primary },
        chipText: { fontSize: typography.fontSize.xs, color: colors.textSecondary },
        chipTextActive: { color: colors.textOnPrimary, fontWeight: '600' },
        list: { padding: spacing.md, paddingBottom: spacing.xl },
        card: {
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.md,
          marginBottom: spacing.sm,
          ...elevation.low,
        },
        cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
        cardName: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary },
        cardAmount: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary },
        cardMeta: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginTop: spacing.xs / 2 },
        cardBottom: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center', marginTop: spacing.sm },
        badge: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2, borderRadius: borderRadius.sm, borderWidth: 1 },
        badgeText: { fontSize: typography.fontSize.xs, fontWeight: '600' },
        loader: { marginTop: spacing.xl },
        empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl, gap: spacing.md },
        emptyText: { fontSize: typography.fontSize.sm, color: colors.textSecondary, textAlign: 'center' },
      }),
    [colors, vendorFilterId]
  );

  if (view === 'create' || view === 'edit' || view === 'quick_purchase') {
    return (
      <PurchaseOrderFormView
        mode={view}
        form={form}
        vendors={activeVendors}
        platform={platform}
        currencyCode={currency.code}
        isSaving={saving}
        onChange={patch => setForm(prev => ({ ...prev, ...patch }))}
        onSave={handleSaveForm}
        onCancel={() => (view === 'edit' && selectedPO ? setView('detail') : setView('list'))}
      />
    );
  }

  if (view === 'receive' && selectedPO) {
    return (
      <PurchaseOrderReceiveView
        po={selectedPO}
        items={poItems}
        vendorName={vendorName(selectedPO.vendor_id)}
        currencyCode={currency.code}
        entries={receiveEntries}
        isSaving={saving}
        onEntryChange={(itemId, patch) =>
          setReceiveEntries(prev => ({
            ...prev,
            [itemId]: { ...(prev[itemId] ?? { receiveNow: '0', rejectedQty: '0', actualUnitCost: '' }), ...patch },
          }))
        }
        onBack={() => setView('detail')}
        onConfirm={handleReceive}
      />
    );
  }

  if (view === 'detail' && selectedPO) {
    const outstanding = Math.max(0, subtractMoney(selectedPO.total_amount ?? 0, selectedPO.paid_amount ?? 0));
    return (
      <>
        <PurchaseOrderDetailView
          po={selectedPO}
          items={poItems}
          payments={poPayments}
          vendorName={vendorName(selectedPO.vendor_id)}
          currencyCode={currency.code}
          platformSyncPending={lastSyncPending}
          onBack={() => setView('list')}
          onEditDraft={openEditDraft}
          onSubmit={handleSubmitPO}
          onReceive={openReceive}
          onCancelPO={handleCancelPO}
          onRecordPayment={() => setPaymentModalOpen(true)}
          onExportCsv={handleExportDetailCsv}
        />
        <PurchasePaymentModal
          visible={paymentModalOpen}
          poDisplayNumber={formatPODisplayNumber(selectedPO)}
          outstandingAmount={outstanding}
          currencyCode={selectedPO.currency || currency.code}
          isSaving={saving}
          onSubmit={handleRecordPayment}
          onClose={() => setPaymentModalOpen(false)}
        />
      </>
    );
  }

  const filterChips: StatusFilter[] = ['all', 'overdue', 'draft', 'ordered', 'partially_received', 'received', 'cancelled'];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('purchases.orders.title')}</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={handleExportListCsv}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel={t('purchases.export.csv')}
          >
            <MaterialIcons name="download" size={22} color={colors.primary} />
          </TouchableOpacity>
          <Button title={t('purchases.orders.quickBtn')} variant="outline" size="sm" onPress={() => openCreate('quick_purchase')} />
          <Button title={t('purchases.orders.newBtn')} variant="primary" size="sm" onPress={() => openCreate('create')} />
        </View>
      </View>

      <View style={styles.controls}>
        <View style={styles.searchRow}>
          <View style={styles.searchWrap}>
            <MaterialIcons name="search" size={18} color={colors.textSecondary} />
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t('purchases.orders.searchPlaceholder')}
              placeholderTextColor={colors.textHint}
            />
          </View>
          <TouchableOpacity
            style={styles.vendorBtn}
            onPress={() => setVendorFilterOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t('purchases.vendors.filterLabel')}
          >
            <MaterialIcons name="business" size={16} color={vendorFilterId ? colors.primary : colors.textSecondary} />
            <Text style={styles.vendorBtnText} numberOfLines={1}>
              {vendorFilterId ? vendorName(vendorFilterId) : t('purchases.vendors.all')}
            </Text>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
          {filterChips.map(chip => {
            const active = statusFilter === chip;
            return (
              <TouchableOpacity
                key={chip}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setStatusFilter(chip)}
                accessibilityRole="button"
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {chip === 'all' ? t('purchases.common.all') : t(`purchases.status.${chip}`)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      ) : filteredPOs.length === 0 ? (
        <View style={styles.empty}>
          <MaterialIcons name="receipt-long" size={56} color={colors.textHint} />
          <Text style={styles.emptyText}>{t('purchases.orders.empty')}</Text>
          <Button title={t('purchases.hub.newPO')} variant="primary" size="sm" onPress={() => openCreate('create')} />
        </View>
      ) : (
        <FlatList
          data={filteredPOs}
          keyExtractor={p => p.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const c = statusColor(item.status);
            const overdue = isPOOverdue(item);
            return (
              <TouchableOpacity style={styles.card} onPress={() => openDetail(item)} accessibilityRole="button">
                <View style={styles.cardTop}>
                  <Text style={styles.cardName}>{formatPODisplayNumber(item)}</Text>
                  <Text style={styles.cardAmount}>{formatMoney(item.total_amount ?? 0, item.currency || currency.code)}</Text>
                </View>
                <Text style={styles.cardMeta}>
                  {vendorName(item.vendor_id)}
                  {item.expected_date
                    ? ` · ${t('purchases.orders.expectedShort', { date: new Date(item.expected_date).toLocaleDateString() })}`
                    : ''}
                </Text>
                <View style={styles.cardBottom}>
                  <View style={[styles.badge, { borderColor: c }]}>
                    <Text style={[styles.badgeText, { color: c }]}>{t(`purchases.status.${item.status}`)}</Text>
                  </View>
                  <View style={[styles.badge, { borderColor: colors.border }]}>
                    <Text style={[styles.badgeText, { color: colors.textSecondary }]}>
                      {t(`purchases.payment.status.${item.payment_status ?? 'unpaid'}`)}
                    </Text>
                  </View>
                  {overdue && (
                    <View style={[styles.badge, { borderColor: colors.error, backgroundColor: colors.surface }]}>
                      <Text style={[styles.badgeText, { color: colors.error }]}>{t('purchases.status.overdue')}</Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      <VendorPickerModal
        visible={vendorFilterOpen}
        vendors={vendors}
        selectedVendorId={vendorFilterId}
        onSelect={setVendorFilterId}
        onClose={() => setVendorFilterOpen(false)}
      />
    </View>
  );
};

export default PurchaseOrdersScreen;
