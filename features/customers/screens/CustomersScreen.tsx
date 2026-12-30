/**
 * CustomersScreen
 *
 * Lists all local customer profiles with search and segment filtering.
 * Tapping a customer navigates to CustomerProfileScreen.
 *
 * Accessible from More → Customers (manager/admin only).
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, ScrollView, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useNavigation } from '@react-navigation/native';
import { lightColors, spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { formatMoney } from '../../../shared/utils/money';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { localCustomerService } from '../services/customer/LocalCustomerService';
import { Button } from '../../../shared/components/Button';
import { LocalCustomer } from '../repositories/LocalCustomerRepository';
import { isPhoneCustomerKey } from '../domain/purchaseInsights';
import { filterAndRankCustomers } from '../domain/customerSearch';
import { CUSTOMER_SEGMENTS, OTHER_SEGMENT_FILTER, customerSegmentLabel, isCustomerSegment } from '../domain/segments';
import { customerErrorTranslationKey } from '../domain/customerErrors';
import type { MoreStackScreenProps } from '../../../app/navigation/types';

type Nav = MoreStackScreenProps<'Customers'>['navigation'];

const CustomersScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const currency = useCurrency();
  const { t } = useTranslate();

  const [customers, setCustomers] = useState<LocalCustomer[]>([]);
  const [query, setQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createMessage, setCreateMessage] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadFailed(false);
    try {
      const all = await localCustomerService.findAll();
      setCustomers(all);
    } catch {
      setLoadFailed(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resetCreateForm = useCallback(() => {
    setNewName('');
    setNewPhone('');
    setNewEmail('');
    setNewNotes('');
    setCreateError(null);
  }, []);

  const handleCreateCustomer = useCallback(async () => {
    const name = newName.trim();
    const phone = newPhone.trim();
    const email = newEmail.trim();
    if (!name) {
      setCreateError('customers.validation.nameRequired');
      return;
    }
    if (phone && phone.replace(/\D/g, '').length < 6) {
      setCreateError('customers.validation.validPhone');
      return;
    }
    if (!email && !phone) {
      setCreateError('customers.validation.validPhone');
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setCreateError('customers.validation.validEmail');
      return;
    }

    setSavingCustomer(true);
    setCreateError(null);
    setCreateMessage(null);
    try {
      const result = await localCustomerService.createCustomer({
        name,
        phone: phone || null,
        email: email || null,
        notes: newNotes.trim() || null,
      });
      setShowCreateForm(false);
      resetCreateForm();
      if (result.duplicatePhone) {
        setCreateMessage('customers.validation.duplicatePhone');
      } else if (!result.created) {
        setCreateMessage('customers.create.existingFound');
      } else {
        setCreateMessage('customers.create.added');
      }
      // Reload so a created/reused customer appears in the list immediately.
      setQuery('');
      await load();
    } catch (err) {
      setCreateError(customerErrorTranslationKey(err, 'customers.create.failed'));
    } finally {
      setSavingCustomer(false);
    }
  }, [load, newEmail, newName, newNotes, newPhone, resetCreateForm, t]);

  const handleSearch = (text: string) => {
    setQuery(text);
  };

  // Rows derive from the full customer list + active search + segment filter,
  // so clearing/changing either filter always recomposes correctly.
  const filtered = useMemo(() => {
    const segmented = customers.filter(c => {
      if (!segmentFilter) return true;
      if (segmentFilter === OTHER_SEGMENT_FILTER) {
        return !!c.segment && !isCustomerSegment(c.segment);
      }
      return c.segment === segmentFilter;
    });
    // Same matcher as checkout lookup: tokenized name/email, formatted
    // phone fragments, synthetic keys never matched as text, best first.
    return filterAndRankCustomers(segmented, query);
  }, [customers, query, segmentFilter]);

  const renderItem = ({ item }: { item: LocalCustomer }) => {
    const phoneOnly = isPhoneCustomerKey(item.email);
    // Legacy rows can have the synthetic key stored as the name; treat those
    // as nameless so the key is never shown as a name/initial either.
    const hasRealName = !!item.name && !(phoneOnly && item.name === item.email);
    const displayLabel = hasRealName ? item.name : phoneOnly ? item.phone : item.email;
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => navigation.navigate('CustomerProfile', { email: item.email })}
        accessibilityRole="button"
        accessibilityLabel={t('customers.list.customerLabel', { name: displayLabel ?? '', count: item.totalOrders })}
      >
        <View style={styles.avatar}>
          {phoneOnly && !hasRealName ? (
            <MaterialIcons name="phone" size={20} color={lightColors.primary} />
          ) : (
            <Text style={styles.avatarText}>{((hasRealName ? item.name?.[0] : item.email[0]) || '?').toUpperCase()}</Text>
          )}
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {hasRealName ? item.name : t('customers.common.noName')}
          </Text>
          <Text style={styles.email} numberOfLines={1}>
            {/* Phone-only customers have no email: show the phone, never the synthetic key (C3) */}
            {isPhoneCustomerKey(item.email) ? (item.phone ?? '') : item.email}
          </Text>
          {item.segment ? (
            <View style={styles.segmentTag}>
              <Text style={styles.segmentText}>{customerSegmentLabel(t, item.segment)}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.stats}>
          <Text style={styles.statValue}>{item.totalOrders}</Text>
          <Text style={styles.statLabel}>{t('customers.list.orders')}</Text>
          <Text style={styles.statValue}>{formatMoney(item.totalSpend, currency.code)}</Text>
          <Text style={styles.statLabel}>{t('customers.list.spent')}</Text>
        </View>
        <MaterialIcons name="chevron-right" size={20} color={lightColors.textSecondary} />
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {/* Search bar */}
      <View style={styles.searchBar}>
        <MaterialIcons name="search" size={20} color={lightColors.textSecondary} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={handleSearch}
          placeholder={t('customers.list.searchPlaceholder')}
          placeholderTextColor={lightColors.textHint}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel={t('customers.list.searchLabel')}
        />
        {query.length > 0 ? (
          <TouchableOpacity
            style={styles.searchClearButton}
            onPress={() => setQuery('')}
            accessibilityLabel={t('customers.list.clearSearch')}
            accessibilityRole="button"
          >
            <MaterialIcons name="close" size={18} color={lightColors.textSecondary} />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.headerActions}>
        <Button
          title={t('customers.list.addCustomer')}
          variant="primary"
          size="sm"
          onPress={() => {
            setCreateError(null);
            setCreateMessage(null);
            setShowCreateForm(true);
          }}
        />
      </View>
      {createMessage ? <Text style={styles.createMessage}>{t(createMessage)}</Text> : null}
      {loadFailed && !isLoading ? <Text style={styles.loadError}>{t('customers.list.loadFailed')}</Text> : null}

      {showCreateForm ? (
        <View style={styles.createForm}>
          <TextInput
            style={styles.createInput}
            value={newName}
            onChangeText={setNewName}
            placeholder={t('customers.common.name')}
            placeholderTextColor={lightColors.textHint}
            autoCapitalize="words"
            accessibilityLabel={t('customers.common.customerNameLabel')}
          />
          <TextInput
            style={styles.createInput}
            value={newPhone}
            onChangeText={setNewPhone}
            placeholder={t('customers.common.phone')}
            placeholderTextColor={lightColors.textHint}
            keyboardType="phone-pad"
            accessibilityLabel={t('customers.common.customerPhoneLabel')}
          />
          <TextInput
            style={styles.createInput}
            value={newEmail}
            onChangeText={setNewEmail}
            placeholder={t('customers.common.emailOptional')}
            placeholderTextColor={lightColors.textHint}
            keyboardType="email-address"
            autoCapitalize="none"
            accessibilityLabel={t('customers.common.customerEmailLabel')}
          />
          <TextInput
            style={[styles.createInput, styles.createInputMulti]}
            value={newNotes}
            onChangeText={setNewNotes}
            placeholder={t('customers.common.notesOptional')}
            placeholderTextColor={lightColors.textHint}
            multiline
            numberOfLines={2}
            accessibilityLabel={t('customers.common.customerNotesLabel')}
          />
          {createError ? <Text style={styles.createError}>{t(createError)}</Text> : null}
          <View style={styles.createActions}>
            <Button
              title={t('common.cancel')}
              variant="outline"
              size="sm"
              style={styles.createBtn}
              onPress={() => {
                setShowCreateForm(false);
                resetCreateForm();
              }}
            />
            <Button
              title={savingCustomer ? t('customers.create.creating') : t('customers.create.submit')}
              variant="primary"
              size="sm"
              loading={savingCustomer}
              style={styles.createBtn}
              onPress={() => void handleCreateCustomer()}
            />
          </View>
        </View>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.segmentFilterBar}
        contentContainerStyle={styles.segmentFilterContent}
      >
        {[
          { value: null, label: t('customers.segments.all') },
          ...CUSTOMER_SEGMENTS.map(segment => ({ value: segment as string | null, label: customerSegmentLabel(t, segment) })),
          { value: OTHER_SEGMENT_FILTER as string | null, label: t('customers.segments.other') },
        ].map(option => {
          const selected = segmentFilter === option.value;
          return (
            <TouchableOpacity
              key={option.label}
              style={[styles.segmentFilterChip, selected && styles.segmentFilterChipSelected]}
              onPress={() => setSegmentFilter(option.value)}
              accessibilityRole="button"
              accessibilityLabel={t('customers.segments.filterLabel', { segment: option.label })}
              accessibilityState={{ selected }}
            >
              <Text style={[styles.segmentFilterChipText, selected && styles.segmentFilterChipTextSelected]}>{option.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={lightColors.primary} accessibilityLabel={t('common.loading')} />
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.centered}>
          <Text style={styles.emptyIcon}>👤</Text>
          <Text style={styles.emptyTitle}>
            {query
              ? t('customers.list.searchEmptyTitle')
              : segmentFilter
                ? t('customers.list.segmentEmptyTitle')
                : t('customers.list.emptyTitle')}
          </Text>
          <Text style={styles.emptyHint}>
            {query
              ? t('customers.list.searchEmptyHint')
              : segmentFilter
                ? t('customers.list.segmentEmptyHint')
                : t('customers.list.emptyHint')}
          </Text>
          {query || segmentFilter ? (
            <Button
              title={t('customers.list.clearFilters')}
              variant="outline"
              size="sm"
              style={styles.clearFiltersButton}
              onPress={() => {
                setQuery('');
                setSegmentFilter(null);
              }}
            />
          ) : null}
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: lightColors.background,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: lightColors.surface,
    margin: spacing.md,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: lightColors.border,
    ...elevation.low,
  },
  searchIcon: {
    marginRight: spacing.xs,
  },
  searchInput: {
    flex: 1,
    height: 44,
    fontSize: typography.fontSize.md,
    color: lightColors.textPrimary,
  },
  searchClearButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  createMessage: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    fontSize: typography.fontSize.sm,
    fontWeight: '600',
    color: lightColors.primary,
  },
  loadError: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    fontSize: typography.fontSize.sm,
    fontWeight: '600',
    color: lightColors.error,
    textAlign: 'center',
  },
  createForm: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    padding: spacing.md,
    backgroundColor: lightColors.surface,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightColors.border,
    gap: spacing.sm,
    ...elevation.low,
  },
  createInput: {
    backgroundColor: lightColors.inputBackground,
    borderRadius: borderRadius.sm,
    padding: spacing.sm,
    fontSize: typography.fontSize.md,
    color: lightColors.textPrimary,
    borderWidth: 1,
    borderColor: lightColors.border,
  },
  createInputMulti: { minHeight: 44, textAlignVertical: 'top' },
  createError: { fontSize: typography.fontSize.sm, color: lightColors.error },
  createActions: { flexDirection: 'row', gap: spacing.sm },
  createBtn: { flex: 1 },
  segmentFilterBar: { flexGrow: 0, marginBottom: spacing.sm },
  segmentFilterContent: { paddingHorizontal: spacing.md, gap: spacing.xs },
  segmentFilterChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightColors.border,
    backgroundColor: lightColors.surface,
  },
  segmentFilterChipSelected: { backgroundColor: lightColors.primary, borderColor: lightColors.primary },
  segmentFilterChipText: { fontSize: typography.fontSize.sm, color: lightColors.textSecondary },
  segmentFilterChipTextSelected: { color: lightColors.textOnPrimary, fontWeight: '600' },
  list: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: lightColors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    ...elevation.low,
  },
  separator: {
    height: spacing.xs,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: lightColors.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: typography.fontSize.lg,
    fontWeight: '700',
    color: lightColors.primary,
  },
  info: {
    flex: 1,
    marginRight: spacing.sm,
  },
  name: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: lightColors.textPrimary,
  },
  email: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
    marginTop: 2,
  },
  segmentTag: {
    alignSelf: 'flex-start',
    backgroundColor: lightColors.primary + '15',
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.xs,
    paddingVertical: 1,
    marginTop: spacing.xs,
  },
  segmentText: {
    fontSize: typography.fontSize.xs,
    color: lightColors.primary,
    fontWeight: '600',
  },
  stats: {
    alignItems: 'flex-end',
    flexShrink: 0,
    marginRight: spacing.xs,
  },
  statValue: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    color: lightColors.textPrimary,
  },
  statLabel: {
    fontSize: typography.fontSize.xs,
    color: lightColors.textSecondary,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: spacing.md,
  },
  emptyTitle: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: lightColors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  emptyHint: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
    textAlign: 'center',
  },
  clearFiltersButton: {
    marginTop: spacing.md,
  },
});

export default CustomersScreen;
