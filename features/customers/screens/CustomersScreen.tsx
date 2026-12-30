/**
 * CustomersScreen
 *
 * Lists all local customer profiles with search and segment filtering.
 * Tapping a customer navigates to CustomerProfileScreen.
 *
 * Accessible from More → Customers (manager/admin only).
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, ActivityIndicator, RefreshControl } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { lightColors, spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { formatMoney } from '../../../shared/utils/money';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { localCustomerService } from '../services/customer/LocalCustomerService';
import { LocalCustomer } from '../repositories/LocalCustomerRepository';
import { Button } from '../../../shared/components/Button';
import type { MoreStackScreenProps } from '../../../app/navigation/types';

type Nav = MoreStackScreenProps<'Customers'>['navigation'];

const CustomersScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const currency = useCurrency();

  const [customers, setCustomers] = useState<LocalCustomer[]>([]);
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const hasReceivedFocusRef = useRef(false);

  const load = useCallback(async (mode: 'initial' | 'silent' | 'refresh' = 'initial') => {
    if (mode === 'initial') {
      setIsLoading(true);
    }
    if (mode === 'refresh') {
      setIsRefreshing(true);
    }
    setLoadError(null);
    try {
      const all = await localCustomerService.findAll();
      setCustomers(all);
    } catch {
      // A failed load must never masquerade as an empty customer list. When
      // existing rows are on screen, the error is shown as a banner instead.
      setLoadError('Could not load customers. Please try again.');
    } finally {
      if (mode === 'initial') {
        setIsLoading(false);
      }
      if (mode === 'refresh') {
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  // Initial mount is handled by the effect above. Later focuses (for example,
  // returning from CustomerProfile after an edit) silently reload so the list
  // never stays stale, without replacing the visible rows with a spinner.
  useFocusEffect(
    useCallback(() => {
      if (!hasReceivedFocusRef.current) {
        hasReceivedFocusRef.current = true;
        return;
      }
      void load('silent');
    }, [load])
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return customers;
    }
    return customers.filter(
      c => c.email.toLowerCase().includes(q) || (c.name ?? '').toLowerCase().includes(q) || (c.phone ?? '').includes(q)
    );
  }, [customers, query]);

  const handleSearch = (text: string) => {
    setQuery(text);
  };

  const renderItem = ({ item }: { item: LocalCustomer }) => (
    <TouchableOpacity
      style={styles.row}
      onPress={() => navigation.navigate('CustomerProfile', { email: item.email })}
      accessibilityRole="button"
      accessibilityLabel={`${item.name ?? item.email}, ${item.totalOrders} orders`}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{(item.name?.[0] || item.email[0] || '?').toUpperCase()}</Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {item.name || '(no name)'}
        </Text>
        <Text style={styles.email} numberOfLines={1}>
          {item.email}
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

      {loadError && customers.length > 0 ? (
        <View style={styles.errorBanner}>
          <MaterialIcons name="error-outline" size={20} color={lightColors.error} />
          <Text style={styles.errorBannerText}>{loadError}</Text>
          <Button title="Retry" variant="primary" size="sm" onPress={() => void load('refresh')} />
        </View>
      ) : null}

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={lightColors.primary} />
        </View>
      ) : loadError && customers.length === 0 ? (
        <View style={styles.centered}>
          <MaterialIcons name="error-outline" size={48} color={lightColors.error} style={styles.errorIcon} />
          <Text style={styles.emptyTitle}>Couldn't load customers</Text>
          <Text style={styles.emptyHint}>{loadError}</Text>
          <Button title="Retry" variant="primary" onPress={() => void load('initial')} style={styles.retryButton} />
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.centered}>
          <Text style={styles.emptyIcon}>👤</Text>
          <Text style={styles.emptyTitle}>{query ? 'No customers match your search' : 'No customers yet'}</Text>
          <Text style={styles.emptyHint}>
            {query ? 'Try a different search term' : 'Customers are created automatically when attached to an order'}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={() => void load('refresh')} tintColor={lightColors.primary} />
          }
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
  errorBanner: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightColors.error + '40',
    backgroundColor: lightColors.error + '10',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  errorBannerText: {
    flex: 1,
    fontSize: typography.fontSize.sm,
    color: lightColors.error,
  },
  errorIcon: {
    marginBottom: spacing.md,
  },
  retryButton: {
    marginTop: spacing.md,
    minWidth: 140,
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
