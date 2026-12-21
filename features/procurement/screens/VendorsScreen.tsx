/**
 * VendorsScreen
 *
 * Supplier directory with search, active/inactive toggle, AP balance summary,
 * detail view with PO history, and scrollable validated create/edit form.
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, ActivityIndicator } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { MoreStackParamList, MoreStackScreenProps } from '../../../app/navigation/types';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { formatMoney } from '../../../shared/utils/money';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { Button } from '../../../shared/components/Button';
import { vendorService, VendorWithStats } from '../services/VendorService';
import { procurementService } from '../services/ProcurementService';
import type { PurchaseOrderRow } from '../repositories/ProcurementRepository';
import { useAuthContext } from '../../authentication/contexts/AuthProvider';
import { VendorFormView, VendorFormState } from '../components/VendorFormView';
import { VendorDetailView } from '../components/VendorDetailView';

type ViewMode = 'list' | 'detail' | 'form';

const EMPTY_FORM: VendorFormState = {
  name: '',
  contactName: '',
  email: '',
  phone: '',
  address: '',
  taxId: '',
  paymentTerms: '',
  currency: '',
  notes: '',
  isActive: true,
};

const VendorsScreen: React.FC = () => {
  const { user } = useAuthContext();
  const navigation = useNavigation<MoreStackScreenProps<'Vendors'>['navigation']>();
  const route = useRoute<RouteProp<MoreStackParamList, 'Vendors'>>();
  const currency = useCurrency();
  const { colors } = useTheme();
  const { t } = useTranslate();

  const [vendors, setVendors] = useState<VendorWithStats[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [view, setView] = useState<ViewMode>('list');
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);

  const [selectedVendor, setSelectedVendor] = useState<VendorWithStats | null>(null);
  const [vendorOrders, setVendorOrders] = useState<PurchaseOrderRow[]>([]);
  const [editing, setEditing] = useState<VendorWithStats | null>(null);
  const [form, setForm] = useState<VendorFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const deepLinkHandled = useRef(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      setVendors(await vendorService.findAllWithStats({ includeInactive: true }));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = useCallback(async (v: VendorWithStats) => {
    const orders = await procurementService.findPOsByVendor(v.id);
    setSelectedVendor(v);
    setVendorOrders(orders);
    setView('detail');
  }, []);

  useEffect(() => {
    if (deepLinkHandled.current || vendors.length === 0) return;
    const targetId = route.params?.vendorId;
    if (!targetId) return;
    const found = vendors.find(v => v.id === targetId);
    if (found) {
      deepLinkHandled.current = true;
      openDetail(found);
    }
  }, [route.params, vendors, openDetail]);

  const filteredVendors = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors.filter(v => {
      if (!showInactive && v.is_active === 0) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        (v.contact_name?.toLowerCase().includes(q) ?? false) ||
        (v.email?.toLowerCase().includes(q) ?? false) ||
        (v.phone?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [vendors, search, showInactive]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setView('form');
  };

  const openEdit = (v: VendorWithStats) => {
    setEditing(v);
    setForm({
      name: v.name,
      contactName: v.contact_name ?? '',
      email: v.email ?? '',
      phone: v.phone ?? '',
      address: v.address ?? '',
      taxId: v.tax_id ?? '',
      paymentTerms: v.payment_terms ?? '',
      currency: v.currency ?? '',
      notes: v.notes ?? '',
      isActive: v.is_active !== 0,
    });
    setView('form');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        contactName: form.contactName.trim() || null,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        taxId: form.taxId.trim() || null,
        paymentTerms: form.paymentTerms.trim() || null,
        currency: form.currency.trim() || null,
        notes: form.notes.trim() || null,
        isActive: form.isActive,
      };
      if (editing) {
        await vendorService.update(editing.id, payload, user?.id);
      } else {
        await vendorService.create(payload, user?.id);
      }
      await load();
      setView('list');
    } catch (err) {
      Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.vendors.saveError'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (v: VendorWithStats) => {
    Alert.alert(t('purchases.vendors.deleteTitle'), t('purchases.vendors.deleteMessage', { name: v.name }), [
      { text: t('purchases.common.cancel'), style: 'cancel' },
      {
        text: t('purchases.common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await vendorService.softDelete(v.id, user?.id);
            await load();
            setView('list');
          } catch (err) {
            Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.vendors.saveError'));
          }
        },
      },
    ]);
  };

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
        },
        title: { fontSize: typography.fontSize.xl, fontWeight: '700', color: colors.textPrimary },
        controls: {
          flexDirection: 'row',
          gap: spacing.sm,
          padding: spacing.md,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          alignItems: 'center',
        },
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
        toggleChip: {
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
          borderRadius: borderRadius.round,
          borderWidth: 1,
          borderColor: showInactive ? colors.primary : colors.border,
          backgroundColor: showInactive ? colors.primaryLight : colors.background,
        },
        toggleText: { fontSize: typography.fontSize.xs, color: showInactive ? colors.primary : colors.textSecondary },
        list: { padding: spacing.md, paddingBottom: spacing.xl },
        card: {
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderRadius: borderRadius.md,
          padding: spacing.md,
          marginBottom: spacing.sm,
          ...elevation.low,
        },
        cardInfo: { flex: 1 },
        cardName: { fontSize: typography.fontSize.md, fontWeight: '700', color: colors.textPrimary },
        cardMeta: { fontSize: typography.fontSize.sm, color: colors.textSecondary, marginTop: spacing.xs / 2 },
        cardRight: { alignItems: 'flex-end', gap: spacing.xs / 2 },
        apText: { fontSize: typography.fontSize.sm, fontWeight: '700', color: colors.warning },
        inactiveBadge: { fontSize: typography.fontSize.xs, color: colors.textHint },
        loader: { marginTop: spacing.xl },
        empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xl, gap: spacing.sm },
        emptyText: { fontSize: typography.fontSize.sm, color: colors.textSecondary, textAlign: 'center' },
      }),
    [colors, showInactive]
  );

  if (view === 'form') {
    return (
      <VendorFormView
        isEditing={Boolean(editing)}
        form={form}
        isSaving={saving}
        onChange={patch => setForm(prev => ({ ...prev, ...patch }))}
        onSave={handleSave}
        onCancel={() => (editing && selectedVendor ? setView('detail') : setView('list'))}
      />
    );
  }

  if (view === 'detail' && selectedVendor) {
    return (
      <VendorDetailView
        vendor={selectedVendor}
        orders={vendorOrders}
        currencyCode={currency.code}
        onBack={() => setView('list')}
        onEdit={() => openEdit(selectedVendor)}
        onDelete={() => handleDelete(selectedVendor)}
        onNewPO={() => navigation.navigate('PurchaseOrders', { mode: 'create' })}
      />
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('purchases.vendors.title')}</Text>
        <Button title={t('purchases.vendors.addBtn')} variant="primary" size="sm" onPress={openCreate} />
      </View>

      <View style={styles.controls}>
        <View style={styles.searchWrap}>
          <MaterialIcons name="search" size={18} color={colors.textSecondary} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder={t('purchases.vendors.searchPlaceholder')}
            placeholderTextColor={colors.textHint}
          />
        </View>
        <TouchableOpacity style={styles.toggleChip} onPress={() => setShowInactive(v => !v)} accessibilityRole="button">
          <Text style={styles.toggleText}>{showInactive ? t('purchases.vendors.showingAll') : t('purchases.vendors.activeOnly')}</Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      ) : filteredVendors.length === 0 ? (
        <View style={styles.empty}>
          <MaterialIcons name="business" size={56} color={colors.textHint} />
          <Text style={styles.emptyText}>{t('purchases.vendors.empty')}</Text>
        </View>
      ) : (
        <FlatList
          data={filteredVendors}
          keyExtractor={v => v.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.card} onPress={() => openDetail(item)} accessibilityRole="button">
              <View style={styles.cardInfo}>
                <Text style={styles.cardName}>{item.name}</Text>
                {item.contact_name ? <Text style={styles.cardMeta}>{item.contact_name}</Text> : null}
                {item.email || item.phone ? (
                  <Text style={styles.cardMeta}>{[item.email, item.phone].filter(Boolean).join(' · ')}</Text>
                ) : null}
              </View>
              <View style={styles.cardRight}>
                {item.stats.outstandingAP > 0 && (
                  <Text style={styles.apText}>{formatMoney(item.stats.outstandingAP, item.currency || currency.code)}</Text>
                )}
                {item.is_active === 0 ? (
                  <Text style={styles.inactiveBadge}>{t('purchases.vendors.inactive')}</Text>
                ) : (
                  <MaterialIcons name="chevron-right" size={20} color={colors.textSecondary} />
                )}
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
};

export default VendorsScreen;
