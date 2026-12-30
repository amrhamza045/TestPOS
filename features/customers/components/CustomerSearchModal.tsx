import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

interface PhoneQuickAddProps {
  initialPhone?: string;
  initialName?: string;
  onAdded: (customer: PlatformCustomer) => void;
}

/**
 * Adds a customer from a phone number and a name, with no email. This is a
 * fallback panel inside the lookup (collapsed by default) — finding an
 * existing customer comes first, creating one is the no-match path.
 */
const PhoneQuickAdd: React.FC<PhoneQuickAddProps> = ({ initialPhone = '', initialName = '', onAdded }) => {
  const { t } = useTranslate();
  const [phone, setPhone] = useState(initialPhone);
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameInputRef = useRef<TextInput>(null);

  const submit = useCallback(async () => {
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
    } catch {
      setError(t('customerSearch.phone.failed'));
    } finally {
      setBusy(false);
    }
  }, [name, onAdded, phone, t]);

  return (
    <View style={styles.panel}>
      <Text style={styles.panelTitle}>{t('customerSearch.phone.title')}</Text>
      <TextInput
        style={styles.panelInput}
        value={phone}
        onChangeText={setPhone}
        placeholder={t('customerSearch.phone.placeholder')}
        placeholderTextColor={lightColors.textSecondary}
        keyboardType="phone-pad"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        returnKeyType="next"
        onSubmitEditing={() => nameInputRef.current?.focus()}
        accessibilityLabel={t('customerSearch.phone.label')}
      />
      <TextInput
        ref={nameInputRef}
        style={styles.panelInput}
        value={name}
        onChangeText={setName}
        placeholder={t('customerSearch.phone.namePlaceholder')}
        placeholderTextColor={lightColors.textSecondary}
        autoCapitalize="words"
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
        accessibilityLabel={t('customerSearch.phone.nameLabel')}
      />
      {error ? (
        <Text style={styles.panelError} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <TouchableOpacity
        style={[styles.attachButton, (!phone.trim() || busy) && styles.attachButtonDisabled]}
        onPress={() => void submit()}
        disabled={!phone.trim() || busy}
        accessibilityRole="button"
        accessibilityState={{ disabled: !phone.trim() || busy }}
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

const LOCAL_SEARCH_DEBOUNCE_MS = 200;
const LOCAL_SEARCH_LIMIT = 20;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CustomerSearchModal: React.FC<CustomerSearchModalProps> = ({ visible, platform, onSelect, onClose }) => {
  const { t } = useTranslate();
  const {
    customers: remoteCustomers,
    isSearching: remoteIsSearching,
    error: remoteError,
    hasMore,
    search: searchRemote,
    loadMore,
    clear: clearRemote,
    isAvailable,
  } = useCustomerSearch(platform);

  const [query, setQuery] = useState('');
  const [localResults, setLocalResults] = useState<LocalCustomer[]>([]);
  const [localIsSearching, setLocalIsSearching] = useState(false);
  const [localFailed, setLocalFailed] = useState(false);
  const [emailQuery, setEmailQuery] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [showPhonePanel, setShowPhonePanel] = useState(false);
  const [showEmailPanel, setShowEmailPanel] = useState(false);
  const [phoneSeed, setPhoneSeed] = useState({ phone: '', name: '', nonce: 0 });

  const searchInputRef = useRef<TextInput>(null);
  const localTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Monotonic sequence so a slower earlier search cannot overwrite results
  // for a newer query (or a cleared search).
  const localSearchSeqRef = useRef(0);

  const trimmedQuery = query.trim();
  const isSearching = localIsSearching || (isAvailable && remoteIsSearching);

  const clearLocalSearch = useCallback(() => {
    localSearchSeqRef.current += 1;
    if (localTimerRef.current) clearTimeout(localTimerRef.current);
    localTimerRef.current = null;
    setLocalResults([]);
    setLocalIsSearching(false);
    setLocalFailed(false);
  }, []);

  const resetLookup = useCallback(() => {
    setQuery('');
    clearRemote();
    clearLocalSearch();
    setEmailQuery('');
    setEmailError(null);
    setShowPhonePanel(false);
    setShowEmailPanel(false);
  }, [clearRemote, clearLocalSearch]);

  const focusSearchInput = useCallback(() => {
    // Focus is a nicety; some hosts (tests) expose no focus method. Never
    // break rendering or a tap for it.
    if (typeof searchInputRef.current?.focus !== 'function') return;
    try {
      searchInputRef.current.focus();
    } catch {
      // Ignore focus failures.
    }
  }, []);

  // Focus the one primary search field every time the lookup opens.
  useEffect(() => {
    if (!visible) return;
    const id = setTimeout(focusSearchInput, 60);
    return () => clearTimeout(id);
  }, [visible, focusSearchInput]);

  // Cancel any pending local search on unmount.
  useEffect(() => {
    return () => {
      localSearchSeqRef.current += 1;
      if (localTimerRef.current) clearTimeout(localTimerRef.current);
    };
  }, []);

  /**
   * One query drives every source: local customers are always searched
   * (till-created and manually-created customers must be findable even when
   * a remote platform is configured), and the platform is searched too when
   * one is available. A remote failure leaves the local results usable.
   */
  const handleQueryChange = useCallback(
    (text: string) => {
      setQuery(text);
      if (isAvailable) searchRemote(text);

      const seq = ++localSearchSeqRef.current;
      if (localTimerRef.current) clearTimeout(localTimerRef.current);
      if (!text.trim()) {
        setLocalResults([]);
        setLocalIsSearching(false);
        setLocalFailed(false);
        return;
      }
      setLocalIsSearching(true);
      setLocalFailed(false);
      localTimerRef.current = setTimeout(() => {
        localCustomerService
          .searchLocalCustomers(text, LOCAL_SEARCH_LIMIT)
          .then(results => {
            if (localSearchSeqRef.current !== seq) return;
            setLocalResults(results);
            setLocalIsSearching(false);
          })
          .catch(() => {
            if (localSearchSeqRef.current !== seq) return;
            setLocalResults([]);
            setLocalIsSearching(false);
            setLocalFailed(true);
          });
      }, LOCAL_SEARCH_DEBOUNCE_MS);
    },
    [isAvailable, searchRemote]
  );

  const handleSelect = (customer: PlatformCustomer) => {
    resetLookup();
    onSelect(customer);
  };

  const handleClose = () => {
    resetLookup();
    onClose();
  };

  const handleCustomerAdded = (customer: PlatformCustomer) => {
    resetLookup();
    onSelect(customer);
    onClose();
  };

  const handleAttachEmail = () => {
    const email = emailQuery.trim();
    if (!email) return;
    if (!EMAIL_PATTERN.test(email)) {
      setEmailError(t('customerSearch.emailInvalid'));
      return;
    }
    resetLookup();
    onSelect({ id: email, platformId: email, platform: ECommercePlatform.OFFLINE, email });
    onClose();
  };

  const openPhonePanel = () => {
    // Seed the fallback from the failed search: a phone-like query goes in
    // the phone field, anything else is presumably the customer's name.
    const digits = trimmedQuery.replace(/\D/g, '');
    const phoneLike = digits.length >= 6 && trimmedQuery.replace(/[\d\s().+-]/g, '').length === 0;
    setPhoneSeed({
      phone: phoneLike ? trimmedQuery : '',
      name: phoneLike ? '' : trimmedQuery,
      nonce: Date.now(),
    });
    setShowEmailPanel(false);
    setShowPhonePanel(true);
  };

  const togglePhonePanel = () => {
    if (showPhonePanel) {
      setShowPhonePanel(false);
    } else {
      openPhonePanel();
    }
  };

  const toggleEmailPanel = () => {
    setShowPhonePanel(false);
    setEmailError(null);
    setShowEmailPanel(previous => !previous);
  };

  // The synthetic phone key (`phone-<digits>@no-email.local`) is internal
  // plumbing for phone-only customers — never show it as an email address.
  const isPhoneOnly = (c: PlatformCustomer) => isPhoneCustomerKey(c.email);

  const displayName = (c: PlatformCustomer) => {
    const parts = [c.firstName, c.lastName].filter(Boolean);
    if (parts.length > 0) return parts.join(' ');
    return isPhoneOnly(c) ? (c.phone ?? '') : c.email;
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

  // Local matches first (the till's own customers), then platform matches,
  // de-duplicated by email so the same person never appears twice.
  const mergedCustomers = useMemo(() => {
    const seen = new Set<string>();
    const merged: PlatformCustomer[] = [];
    const push = (customer: PlatformCustomer) => {
      const key = (customer.email || customer.id || '').toLowerCase();
      if (key && seen.has(key)) return;
      if (key) seen.add(key);
      merged.push(customer);
    };
    localResults.map(toPlatformCustomer).forEach(push);
    remoteCustomers.forEach(push);
    return merged;
  }, [localResults, remoteCustomers]);

  const renderCustomerItem = ({ item }: { item: PlatformCustomer }) => {
    const name = displayName(item);
    const secondary = isPhoneOnly(item) ? (item.phone ?? '') : item.email;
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
            <Text style={styles.avatarText}>{(item.firstName?.[0] || item.email?.[0] || '?').toUpperCase()}</Text>
          )}
        </View>
        <View style={styles.customerInfo}>
          <Text style={styles.customerName} numberOfLines={1}>
            {name}
          </Text>
          {!isPhoneOnly(item) && item.email ? <Text style={styles.customerEmail}>{item.email}</Text> : null}
          {item.phone && item.phone !== name ? <Text style={styles.customerPhone}>{item.phone}</Text> : null}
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

  const renderEmptyState = () => {
    if (isSearching) {
      return (
        <View style={styles.emptyState}>
          <ActivityIndicator size="large" color={lightColors.primary} />
          <Text style={styles.emptyTitle}>{t('customerSearch.searching')}</Text>
        </View>
      );
    }
    if (trimmedQuery.length > 0) {
      return (
        <View style={styles.emptyState}>
          <Text style={styles.emptyIcon}>🔍</Text>
          <Text style={styles.emptyTitle}>{t('customerSearch.noResults')}</Text>
          <Text style={styles.emptyDescription}>{t('customerSearch.noResultsHint')}</Text>
        </View>
      );
    }
    return (
      <View style={styles.emptyState}>
        <Text style={styles.emptyIcon}>👤</Text>
        <Text style={styles.emptyTitle}>{t('customerSearch.searchPrompt')}</Text>
        <Text style={styles.emptyDescription}>{t('customerSearch.searchPromptDescription')}</Text>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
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

          {/* The one primary search: local + platform, by name/email/phone */}
          <View style={styles.searchContainer}>
            <MaterialIcons name="search" size={20} color={lightColors.textSecondary} style={styles.searchIcon} />
            <TextInput
              ref={searchInputRef}
              style={styles.searchInput}
              value={query}
              onChangeText={handleQueryChange}
              placeholder={t('customerSearch.searchPlaceholder')}
              placeholderTextColor={lightColors.textSecondary}
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              returnKeyType="search"
              accessibilityLabel={t('customerSearch.searchLabel')}
              accessibilityHint={t('customerSearch.searchHint')}
            />
            {isSearching ? (
              <ActivityIndicator size="small" color={lightColors.primary} style={styles.searchSpinner} />
            ) : query.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  handleQueryChange('');
                  focusSearchInput();
                }}
                style={styles.clearButton}
                accessibilityLabel={t('customerSearch.clearSearch')}
                accessibilityRole="button"
              >
                <MaterialIcons name="close" size={18} color={lightColors.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>

          {localFailed ? (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>{t('customerSearch.localFailed')}</Text>
            </View>
          ) : null}
          {isAvailable && remoteError ? (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>{t('customerSearch.searchFailed')}</Text>
            </View>
          ) : null}

          <FlatList
            data={mergedCustomers}
            keyExtractor={item => `${item.platform}-${item.id || item.email}`}
            renderItem={renderCustomerItem}
            style={styles.list}
            contentContainerStyle={mergedCustomers.length === 0 ? styles.listEmpty : styles.listContent}
            ListEmptyComponent={renderEmptyState}
            ListFooterComponent={
              isAvailable && hasMore && remoteIsSearching ? (
                <ActivityIndicator size="small" color={lightColors.primary} style={styles.loadMoreSpinner} />
              ) : null
            }
            onEndReached={isAvailable && hasMore ? loadMore : undefined}
            onEndReachedThreshold={0.3}
            keyboardShouldPersistTaps="handled"
          />

          {/* Fallbacks, collapsed until needed: lookup first, creation second */}
          {showPhonePanel ? (
            <PhoneQuickAdd
              key={phoneSeed.nonce}
              initialPhone={phoneSeed.phone}
              initialName={phoneSeed.name}
              onAdded={handleCustomerAdded}
            />
          ) : null}
          {showEmailPanel && !isAvailable ? (
            <View style={styles.panel}>
              <Text style={styles.panelTitle}>{t('customerSearch.offlineTitle')}</Text>
              <Text style={styles.panelDescription}>{t('customerSearch.offlineDescription')}</Text>
              <TextInput
                style={styles.panelInput}
                value={emailQuery}
                onChangeText={setEmailQuery}
                placeholder={t('customerSearch.emailPlaceholder')}
                placeholderTextColor={lightColors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                autoFocus
                returnKeyType="done"
                onSubmitEditing={handleAttachEmail}
                accessibilityLabel={t('customerSearch.emailLabel')}
              />
              {emailError ? (
                <Text style={styles.panelError} accessibilityLiveRegion="polite">
                  {emailError}
                </Text>
              ) : null}
              <TouchableOpacity
                style={[styles.attachButton, !emailQuery.trim() && styles.attachButtonDisabled]}
                onPress={handleAttachEmail}
                disabled={!emailQuery.trim()}
                accessibilityRole="button"
                accessibilityState={{ disabled: !emailQuery.trim() }}
              >
                <Text style={styles.attachButtonText}>{t('customerSearch.attachEmail')}</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <View style={styles.secondaryActions}>
            <TouchableOpacity
              style={[styles.secondaryButton, showPhonePanel && styles.secondaryButtonActive]}
              onPress={togglePhonePanel}
              accessibilityRole="button"
              accessibilityState={{ expanded: showPhonePanel }}
            >
              <MaterialIcons name="person-add" size={18} color={lightColors.primary} />
              <Text style={styles.secondaryButtonText} numberOfLines={1}>
                {t('customerSearch.addByPhone')}
              </Text>
              <MaterialIcons name={showPhonePanel ? 'expand-less' : 'expand-more'} size={18} color={lightColors.textSecondary} />
            </TouchableOpacity>
            {!isAvailable ? (
              <TouchableOpacity
                style={[styles.secondaryButton, showEmailPanel && styles.secondaryButtonActive]}
                onPress={toggleEmailPanel}
                accessibilityRole="button"
                accessibilityState={{ expanded: showEmailPanel }}
              >
                <MaterialIcons name="mail-outline" size={18} color={lightColors.primary} />
                <Text style={styles.secondaryButtonText} numberOfLines={1}>
                  {t('customerSearch.enterEmailInstead')}
                </Text>
                <MaterialIcons name={showEmailPanel ? 'expand-less' : 'expand-more'} size={18} color={lightColors.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>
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
    padding: spacing.md,
  },
  container: {
    width: '100%',
    maxWidth: 560,
    height: '88%',
    maxHeight: 720,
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
  searchIcon: {
    marginRight: spacing.xs,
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
  clearButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: spacing.xs,
  },
  errorContainer: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: lightColors.error + '10',
  },
  errorText: {
    color: lightColors.error,
    fontSize: typography.fontSize.sm,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: spacing.sm,
  },
  listEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  loadMoreSpinner: {
    paddingVertical: spacing.md,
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
    flexShrink: 0,
  },
  avatarText: {
    fontSize: typography.fontSize.md,
    fontWeight: '700',
    color: lightColors.primary,
  },
  customerInfo: {
    flex: 1,
    minWidth: 0,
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
    flexShrink: 0,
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
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  emptyDescription: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
    textAlign: 'center',
  },
  secondaryActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: lightColors.border,
  },
  secondaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: lightColors.border,
    borderRadius: borderRadius.md,
    backgroundColor: lightColors.background,
  },
  secondaryButtonActive: {
    borderColor: lightColors.primary,
    backgroundColor: lightColors.primary + '15',
  },
  secondaryButtonText: {
    fontSize: typography.fontSize.sm,
    fontWeight: '600',
    color: lightColors.primary,
    flexShrink: 1,
  },
  panel: {
    padding: spacing.md,
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: lightColors.border,
    backgroundColor: lightColors.surface,
  },
  panelTitle: {
    fontSize: typography.fontSize.sm,
    fontWeight: '700',
    color: lightColors.textPrimary,
  },
  panelDescription: {
    fontSize: typography.fontSize.sm,
    color: lightColors.textSecondary,
  },
  panelInput: {
    height: 48,
    backgroundColor: lightColors.background,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    fontSize: typography.fontSize.md,
    color: lightColors.textPrimary,
    borderWidth: 1,
    borderColor: lightColors.border,
  },
  panelError: {
    color: lightColors.error,
    fontSize: typography.fontSize.sm,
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
