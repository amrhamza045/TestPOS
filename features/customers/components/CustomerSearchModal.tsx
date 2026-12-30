import React, { useCallback, useRef, useState } from 'react';
import { View, Text, Modal, StyleSheet, TouchableOpacity, FlatList, ActivityIndicator, TextInput } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { lightColors, spacing, typography, borderRadius, elevation } from '../../../shared/utils/theme';
import { PlatformCustomer } from '../services/customer/CustomerServiceInterface';
import { useCustomerSearch } from '../hooks/useCustomerSearch';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { localCustomerService } from '../services/customer/LocalCustomerService';
import { isPlausiblePhone, isPhoneCustomerKey } from '../domain/purchaseInsights';
import { LocalCustomer } from '../repositories/LocalCustomerRepository';

/** Adds a customer from a phone number and a name, with no email. */
const PhoneQuickAdd: React.FC<{ onAdded: (customer: PlatformCustomer) => void }> = ({ onAdded }) => {
  const { t } = useTranslate();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!isPlausiblePhone(phone)) {
      setError(t('customerSearch.phone.invalid'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const key = await localCustomerService.quickAddByPhone(phone, name);
      // Select the stored record, not the typed inputs: on a find-or-create
      // reuse the key may point at an existing customer with its own
      // stored name/phone, which is what checkout should attach.
      const stored = await localCustomerService.findByEmail(key);
      onAdded({
        id: key,
        platformId: key,
        platform: ECommercePlatform.OFFLINE,
        email: key,
        firstName: stored?.name ?? (name.trim() || undefined),
        phone: stored?.phone ?? phone.replace(/\D/g, ''),
      });
      setPhone('');
      setName('');
    } catch {
      setError(t('customerSearch.phone.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 8, gap: 8 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: lightColors.textSecondary }}>{t('customerSearch.phone.title')}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TextInput
          style={[styles.emailInput, { flex: 1 }]}
          value={phone}
          onChangeText={setPhone}
          placeholder={t('customerSearch.phone.placeholder')}
          placeholderTextColor={lightColors.textSecondary}
          keyboardType="phone-pad"
          accessibilityLabel={t('customerSearch.phone.label')}
        />
        <TextInput
          style={[styles.emailInput, { flex: 1 }]}
          value={name}
          onChangeText={setName}
          placeholder={t('customerSearch.phone.namePlaceholder')}
          placeholderTextColor={lightColors.textSecondary}
          accessibilityLabel={t('customerSearch.phone.nameLabel')}
        />
      </View>
      {error && <Text style={{ color: lightColors.error, fontSize: 13 }}>{error}</Text>}
      <TouchableOpacity
        style={[styles.attachButton, (!phone.trim() || busy) && styles.attachButtonDisabled]}
        onPress={submit}
        disabled={!phone.trim() || busy}
        accessibilityRole="button"
      >
        <Text style={styles.attachButtonText}>{t('customerSearch.phone.add')}</Text>
      </TouchableOpacity>
    </View>
  );
};

interface CustomerSearchModalProps {
  visible: boolean;
  platform: ECommercePlatform | undefined;
  onSelect: (customer: PlatformCustomer) => void;
  onClose: () => void;
}

const CustomerSearchModal: React.FC<CustomerSearchModalProps> = ({ visible, platform, onSelect, onClose }) => {
  const { t } = useTranslate();
  const { customers, isSearching, error, hasMore, search, loadMore, clear, isAvailable } = useCustomerSearch(platform);
  const [query, setQuery] = useState('');
  const [localQuery, setLocalQuery] = useState('');
  const [localResults, setLocalResults] = useState<LocalCustomer[]>([]);
  // Monotonic sequence so a slower earlier search cannot overwrite results
  // for a newer query (or a cleared search).
  const localSearchSeqRef = useRef(0);

  const clearLocalSearch = useCallback(() => {
    localSearchSeqRef.current += 1;
    setLocalQuery('');
    setLocalResults([]);
  }, []);

  const handleLocalQueryChange = useCallback(async (text: string) => {
    const seq = ++localSearchSeqRef.current;
    setLocalQuery(text);
    if (!text.trim()) {
      setLocalResults([]);
      return;
    }
    const results = await localCustomerService.searchLocalCustomers(text, 5);
    if (localSearchSeqRef.current !== seq) return;
    setLocalResults(results);
  }, []);

  const handleChangeText = (text: string) => {
    setQuery(text);
    search(text);
  };

  const handleSelect = (customer: PlatformCustomer) => {
    onSelect(customer);
    setQuery('');
    clear();
    clearLocalSearch();
  };

  const handleClose = () => {
    setQuery('');
    clear();
    clearLocalSearch();
    onClose();
  };

  // The synthetic phone key (`phone-<digits>@no-email.local`) is internal
  // plumbing for phone-only customers — never show it as an email address.
  const isPhoneOnly = (c: PlatformCustomer) => isPhoneCustomerKey(c.email);

  const displayName = (c: PlatformCustomer) => {
    const parts = [c.firstName, c.lastName].filter(Boolean);
    if (parts.length > 0) return parts.join(' ');
    return isPhoneOnly(c) ? (c.phone ?? '') : c.email;
  };

  const secondaryText = (c: PlatformCustomer) => (isPhoneOnly(c) ? (c.phone ?? '') : c.email);

  const renderCustomerItem = ({ item }: { item: PlatformCustomer }) => {
    const name = displayName(item);
    const secondary = secondaryText(item);
    const hasName = !!(item.firstName || item.lastName);
    // For a nameless phone-only customer the display name IS the phone, so
    // the secondary line and accessibility label must not repeat it.
    const showSecondary = !!secondary && secondary !== name;
    return (
      <TouchableOpacity
        style={styles.customerItem}
        onPress={() => handleSelect(item)}
        accessibilityLabel={showSecondary ? `${name}, ${secondary}` : name}
        accessibilityRole="button"
        accessibilityHint={t('customerSearch.selectHint')}
      >
        <View style={styles.customerAvatar}>
          {isPhoneOnly(item) && !hasName ? (
            <MaterialIcons name="phone" size={18} color={lightColors.primary} />
          ) : (
            <Text style={styles.avatarText}>{(item.firstName?.[0] || item.email[0] || '?').toUpperCase()}</Text>
          )}
        </View>
        <View style={styles.customerInfo}>
          <Text style={styles.customerName}>{name}</Text>
          {!isPhoneOnly(item) && <Text style={styles.customerEmail}>{item.email}</Text>}
          {item.phone && item.phone !== name && <Text style={styles.customerPhone}>{item.phone}</Text>}
        </View>
        {item.orderCount !== undefined && (
          <View style={styles.customerStats}>
            <Text style={styles.statValue}>{item.orderCount}</Text>
            <Text style={styles.statLabel}>{t('customerSearch.orders')}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const toPlatformCustomer = (c: LocalCustomer): PlatformCustomer => ({
    id: c.email,
    platformId: c.email,
    platform: ECommercePlatform.OFFLINE,
    email: c.email,
    firstName: c.name ?? undefined,
    phone: c.phone ?? undefined,
    orderCount: c.totalOrders,
  });

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>{t('customerSearch.title')}</Text>
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeButton}
              accessibilityLabel={t('customerSearch.closeLabel')}
              accessibilityRole="button"
            >
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Quick add by phone: a customer with no email, attached straight to the sale */}
          <PhoneQuickAdd
            onAdded={customer => {
              onSelect(customer);
              setQuery('');
              onClose();
            }}
          />

          {!isAvailable ? (
            <View style={styles.offlineContainer}>
              <Text style={styles.offlineTitle}>{t('customerSearch.offlineTitle')}</Text>
              <Text style={styles.offlineDescription}>{t('customerSearch.offlineDescription')}</Text>
              <TextInput
                style={styles.emailInput}
                value={query}
                onChangeText={setQuery}
                placeholder={t('customerSearch.emailPlaceholder')}
                placeholderTextColor={lightColors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                autoFocus
                accessibilityLabel={t('customerSearch.emailLabel')}
              />
              <TouchableOpacity
                style={[styles.attachButton, !query.trim() && styles.attachButtonDisabled]}
                onPress={() => {
                  const email = query.trim();
                  if (!email) return;
                  onSelect({ id: email, platformId: email, platform: ECommercePlatform.OFFLINE, email });
                  setQuery('');
                  onClose();
                }}
                disabled={!query.trim()}
                accessibilityRole="button"
              >
                <Text style={styles.attachButtonText}>{t('customerSearch.attachEmail')}</Text>
              </TouchableOpacity>

              {/* Find an existing local customer by name or phone */}
              <TextInput
                style={styles.emailInput}
                value={localQuery}
                onChangeText={text => {
                  void handleLocalQueryChange(text);
                }}
                placeholder={t('customerSearch.searchPlaceholder')}
                placeholderTextColor={lightColors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel={t('customerSearch.searchLabel')}
              />
              <View>
                {localResults.map(c => (
                  <View key={c.id}>{renderCustomerItem({ item: toPlatformCustomer(c) })}</View>
                ))}
              </View>
            </View>
          ) : (
            <>
              {/* Search input */}
              <View style={styles.searchContainer}>
                <TextInput
                  style={styles.searchInput}
                  value={query}
                  onChangeText={handleChangeText}
                  placeholder={t('customerSearch.searchPlaceholder')}
                  placeholderTextColor={lightColors.textSecondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                  accessibilityLabel={t('customerSearch.searchLabel')}
                  accessibilityHint={t('customerSearch.searchHint')}
                />
                {isSearching && <ActivityIndicator size="small" color={lightColors.primary} style={styles.searchSpinner} />}
              </View>

              {/* Error */}
              {error && (
                <View style={styles.errorContainer}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              {/* Results */}
              <FlatList
                data={customers}
                keyExtractor={item => item.id}
                renderItem={renderCustomerItem}
                style={styles.list}
                contentContainerStyle={customers.length === 0 ? styles.listEmpty : undefined}
                ListEmptyComponent={
                  !isSearching && query.length > 0 ? (
                    <View style={styles.emptyState}>
                      <Text style={styles.emptyIcon}>🔍</Text>
                      <Text style={styles.emptyTitle}>{t('customerSearch.noResults')}</Text>
                      <Text style={styles.emptyDescription}>{t('customerSearch.noResultsHint')}</Text>
                    </View>
                  ) : !isSearching && query.length === 0 ? (
                    <View style={styles.emptyState}>
                      <Text style={styles.emptyIcon}>👤</Text>
                      <Text style={styles.emptyTitle}>{t('customerSearch.searchPrompt')}</Text>
                      <Text style={styles.emptyDescription}>{t('customerSearch.searchPromptDescription')}</Text>
                    </View>
                  ) : undefined
                }
                onEndReached={hasMore ? loadMore : undefined}
                onEndReachedThreshold={0.3}
              />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: lightColors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    width: '90%',
    maxWidth: 500,
    maxHeight: '80%',
    backgroundColor: lightColors.surface,
    borderRadius: borderRadius.lg,
    ...elevation.medium,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: lightColors.border,
  },
  title: {
    fontSize: typography.fontSize.lg,
    fontWeight: '700',
    color: lightColors.textPrimary,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: lightColors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeText: {
    fontSize: typography.fontSize.md,
    color: lightColors.textSecondary,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: lightColors.border,
  },
  searchInput: {
    flex: 1,
    height: 44,
    backgroundColor: lightColors.background,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    fontSize: typography.fontSize.md,
    color: lightColors.textPrimary,
  },
  searchSpinner: {
    marginLeft: spacing.sm,
  },
  errorContainer: {
    padding: spacing.md,
    backgroundColor: lightColors.error + '10',
  },
  errorText: {
    color: lightColors.error,
    fontSize: typography.fontSize.sm,
  },
  list: {
    flex: 1,
  },
  listEmpty: {
    flex: 1,
    justifyContent: 'center',
  },
  customerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: lightColors.border,
  },
  customerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: lightColors.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: typography.fontSize.md,
    fontWeight: '700',
    color: lightColors.primary,
  },
  customerInfo: {
    flex: 1,
  },
  customerName: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: lightColors.textPrimary,
  },
  customerEmail: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
    marginTop: 2,
  },
  customerPhone: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
    marginTop: 1,
  },
  customerStats: {
    alignItems: 'center',
    marginLeft: spacing.sm,
  },
  statValue: {
    fontSize: typography.fontSize.md,
    fontWeight: '700',
    color: lightColors.textPrimary,
  },
  statLabel: {
    fontSize: typography.fontSize.xs,
    color: lightColors.textSecondary,
  },
  emptyState: {
    alignItems: 'center',
    padding: spacing.xl,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: spacing.md,
  },
  emptyTitle: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: lightColors.textPrimary,
    marginBottom: spacing.xs,
  },
  emptyDescription: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
    textAlign: 'center',
  },
  offlineContainer: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  offlineTitle: {
    fontSize: typography.fontSize.md,
    fontWeight: '600',
    color: lightColors.textPrimary,
  },
  offlineDescription: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
  },
  emailInput: {
    height: 48,
    backgroundColor: lightColors.background,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    fontSize: typography.fontSize.md,
    color: lightColors.textPrimary,
    borderWidth: 1,
    borderColor: lightColors.border,
  },
  attachButton: {
    backgroundColor: lightColors.primary,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    alignItems: 'center',
  },
  attachButtonDisabled: {
    opacity: 0.4,
  },
  attachButtonText: {
    color: lightColors.textOnPrimary,
    fontWeight: '700',
    fontSize: typography.fontSize.md,
  },
});

export default CustomerSearchModal;
