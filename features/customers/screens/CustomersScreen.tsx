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
import { localCustomerService } from '../services/customer/LocalCustomerService';
import { Button } from '../../../shared/components/Button';
import { LocalCustomer } from '../repositories/LocalCustomerRepository';
import { isPhoneCustomerKey, phonesMatch } from '../domain/purchaseInsights';
import { CUSTOMER_SEGMENTS, OTHER_SEGMENT_FILTER, isCustomerSegment } from '../domain/segments';
import type { MoreStackScreenProps } from '../../../app/navigation/types';

type Nav = MoreStackScreenProps<'Customers'>['navigation'];

const CustomersScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const currency = useCurrency();

  const [customers, setCustomers] = useState<LocalCustomer[]>([]);
  const [query, setQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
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
    try {
      const all = await localCustomerService.findAll();
      setCustomers(all);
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
      setCreateError('Enter the customer name');
      return;
    }
    if (phone && phone.replace(/\D/g, '').length < 6) {
      setCreateError('Enter a valid phone number');
      return;
    }
    if (!email && !phone) {
      setCreateError('Enter a valid phone number');
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setCreateError('Enter a valid email address');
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
        setCreateMessage('A customer with this phone number already exists');
      } else if (!result.created) {
        setCreateMessage('Existing customer found');
      } else {
        setCreateMessage('Customer added');
      }
      // Reload so a created/reused customer appears in the list immediately.
      setQuery('');
      await load();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not create customer. Please try again.');
    } finally {
      setSavingCustomer(false);
    }
  }, [load, newEmail, newName, newNotes, newPhone, resetCreateForm]);

  const handleSearch = (text: string) => {
    setQuery(text);
  };

  // Rows derive from the full customer list + active search + segment filter,
  // so clearing/changing either filter always recomposes correctly.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter(c => {
      if (segmentFilter) {
        if (segmentFilter === OTHER_SEGMENT_FILTER) {
          if (!c.segment || isCustomerSegment(c.segment)) return false;
        } else if (c.segment !== segmentFilter) return false;
      }
      if (!q) return true;
      return (
        // Never match the synthetic phone key as if it were an email (C3)
        (!isPhoneCustomerKey(c.email) && c.email.toLowerCase().includes(q)) ||
        (c.name ?? '').toLowerCase().includes(q) ||
        (c.phone ?? '').includes(q) ||
        (!!c.phone && phonesMatch(c.phone, query))
      );
    });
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
        accessibilityLabel={`${displayLabel ?? ''}, ${item.totalOrders} orders`}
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
            {hasRealName ? item.name : '(no name)'}
          </Text>
          <Text style={styles.email} numberOfLines={1}>
            {/* Phone-only customers have no email: show the phone, never the synthetic key (C3) */}
            {isPhoneCustomerKey(item.email) ? (item.phone ?? '') : item.email}
          </Text>
          {item.segment ? (
            <View style={styles.segmentTag}>
              <Text style={styles.segmentText}>{item.segment}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.stats}>
          <Text style={styles.statValue}>{item.totalOrders}</Text>
          <Text style={styles.statLabel}>orders</Text>
          <Text style={styles.statValue}>{formatMoney(item.totalSpend, currency.code)}</Text>
          <Text style={styles.statLabel}>spent</Text>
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
          placeholder="Search by name, email or phone…"
          placeholderTextColor={lightColors.textHint}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
        />
      </View>

      <View style={styles.headerActions}>
        <Button
          title="Add customer"
          variant="primary"
          size="sm"
          onPress={() => {
            setCreateError(null);
            setCreateMessage(null);
            setShowCreateForm(true);
          }}
        />
      </View>
      {createMessage ? <Text style={styles.createMessage}>{createMessage}</Text> : null}

      {showCreateForm ? (
        <View style={styles.createForm}>
          <TextInput
            style={styles.createInput}
            value={newName}
            onChangeText={setNewName}
            placeholder="Name"
            placeholderTextColor={lightColors.textHint}
            autoCapitalize="words"
            accessibilityLabel="Customer name"
          />
          <TextInput
            style={styles.createInput}
            value={newPhone}
            onChangeText={setNewPhone}
            placeholder="Phone"
            placeholderTextColor={lightColors.textHint}
            keyboardType="phone-pad"
            accessibilityLabel="Customer phone"
          />
          <TextInput
            style={styles.createInput}
            value={newEmail}
            onChangeText={setNewEmail}
            placeholder="Email (optional)"
            placeholderTextColor={lightColors.textHint}
            keyboardType="email-address"
            autoCapitalize="none"
            accessibilityLabel="Customer email"
          />
          <TextInput
            style={[styles.createInput, styles.createInputMulti]}
            value={newNotes}
            onChangeText={setNewNotes}
            placeholder="Notes (optional)"
            placeholderTextColor={lightColors.textHint}
            multiline
            numberOfLines={2}
            accessibilityLabel="Customer notes"
          />
          {createError ? <Text style={styles.createError}>{createError}</Text> : null}
          <View style={styles.createActions}>
            <Button
              title="Cancel"
              variant="outline"
              size="sm"
              style={styles.createBtn}
              onPress={() => {
                setShowCreateForm(false);
                resetCreateForm();
              }}
            />
            <Button
              title={savingCustomer ? 'Creating…' : 'Create customer'}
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
          { value: null, label: 'All' },
          ...CUSTOMER_SEGMENTS.map(segment => ({ value: segment as string | null, label: segment })),
          { value: OTHER_SEGMENT_FILTER as string | null, label: 'Other' },
        ].map(option => {
          const selected = segmentFilter === option.value;
          return (
            <TouchableOpacity
              key={option.label}
              style={[styles.segmentFilterChip, selected && styles.segmentFilterChipSelected]}
              onPress={() => setSegmentFilter(option.value)}
              accessibilityRole="button"
              accessibilityLabel={`${option.label} segment filter`}
              accessibilityState={{ selected }}
            >
              <Text style={[styles.segmentFilterChipText, selected && styles.segmentFilterChipTextSelected]}>{option.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={lightColors.primary} />
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.centered}>
          <Text style={styles.emptyIcon}>👤</Text>
          <Text style={styles.emptyTitle}>
            {query ? 'No customers match your search' : segmentFilter ? 'No customers in this segment' : 'No customers yet'}
          </Text>
          <Text style={styles.emptyHint}>
            {query
              ? 'Try a different search term'
              : segmentFilter
                ? 'Try a different segment filter'
                : 'Customers are created automatically when attached to an order'}
          </Text>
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
  headerActions: {
    flexDirection: 'row',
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
});

export default CustomersScreen;
