/**
 * CustomerProfileScreen
 *
 * Shows a local customer's profile: purchase history, loyalty balance,
 * store credit balance, and editable fields (name, phone, notes, segment).
 *
 * Accessible from the More menu (manager/admin only).
 * Also reachable from the basket customer badge (read-only for cashiers).
 *
 * See: docs/specs/customer/crm-loyalty.md §2.2
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { lightColors, spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import { Button } from '../../../shared/components/Button';
import { formatMoney } from '../../../shared/utils/money';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { useCustomerProfile } from '../hooks/useCustomerProfile';
import { CUSTOMER_SEGMENTS, customerSegmentLabel, isCustomerSegment } from '../domain/segments';
import { customerErrorTranslationKey } from '../domain/customerErrors';
import { localCustomerService } from '../services/customer/LocalCustomerService';
import { loyaltyService } from '../services/loyalty/LoyaltyService';
import { storeCreditService } from '../services/customer/StoreCreditService';
import { useAuthContext } from '../../authentication/contexts/AuthProvider';
import { permissionService } from '../../authentication/services/permissions/PermissionService';
import type { MoreStackScreenProps } from '../../../app/navigation/types';

type Props = MoreStackScreenProps<'CustomerProfile'>;

const CustomerProfileScreen: React.FC = () => {
  const route = useRoute<Props['route']>();
  const navigation = useNavigation<Props['navigation']>();
  const { user } = useAuthContext();
  const currency = useCurrency();
  const { t } = useTranslate();
  const canEditCustomer = permissionService.canByRole(user?.role, 'customer:edit');
  const canAdjustLoyalty = permissionService.canByRole(user?.role, 'loyalty:adjust');
  const canIssueStoreCredit = permissionService.canByRole(user?.role, 'store_credit:issue');

  const { email } = route.params;
  const { customer, orderHistory, loyaltyBalance, storeCreditDollars, isLoading, error: loadError, reload } = useCustomerProfile(email);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editSegment, setEditSegment] = useState('');
  const [segmentIsOther, setSegmentIsOther] = useState(false);
  const [saving, setSaving] = useState(false);
  // Translation keys (not rendered strings) so visible errors follow language switches.
  const [editError, setEditError] = useState<string | null>(null);
  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);
  const [creditError, setCreditError] = useState<string | null>(null);

  // Loyalty adjustment
  const [showLoyaltyAdj, setShowLoyaltyAdj] = useState(false);
  const [loyaltyDelta, setLoyaltyDelta] = useState('');
  const [loyaltyReason, setLoyaltyReason] = useState('');

  // Store credit issue
  const [showCreditIssue, setShowCreditIssue] = useState(false);
  const [creditAmount, setCreditAmount] = useState('');
  const [creditReason, setCreditReason] = useState('');

  const startEdit = () => {
    setEditName(customer?.name ?? '');
    setEditPhone(customer?.phone ?? '');
    setEditNotes(customer?.notes ?? '');
    setEditSegment(customer?.segment ?? '');
    // Legacy/custom values outside the agreed set open in the "Other" field.
    setSegmentIsOther(!!customer?.segment && !isCustomerSegment(customer.segment));
    setEditError(null);
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!customer) return;
    setSaving(true);
    setEditError(null);
    try {
      const nextEmail = await localCustomerService.update(
        customer.id,
        {
          name: editName || null,
          phone: editPhone || null,
          notes: editNotes || null,
          segment: editSegment.trim() || null,
        },
        user?.id
      );
      setEditing(false);
      // A phone-number change on a phone-only customer re-keys the customer;
      // follow the profile to its new key so history/balances keep loading.
      if (nextEmail && nextEmail !== email && navigation.replace) {
        navigation.replace('CustomerProfile', { email: nextEmail });
        return;
      }
      reload();
    } catch (err) {
      setEditError(customerErrorTranslationKey(err, 'customers.profile.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleLoyaltyAdjust = async () => {
    const delta = parseInt(loyaltyDelta, 10);
    if (isNaN(delta) || delta === 0 || !loyaltyReason.trim()) return;
    try {
      await loyaltyService.adjustPoints(email, delta, loyaltyReason.trim(), user?.id);
      setLoyaltyError(null);
      setShowLoyaltyAdj(false);
      setLoyaltyDelta('');
      setLoyaltyReason('');
      reload();
    } catch {
      setLoyaltyError('customers.profile.adjustFailed');
    }
  };

  const handleCreditIssue = async () => {
    const amount = parseFloat(creditAmount);
    if (isNaN(amount) || amount <= 0 || !creditReason.trim()) return;
    const amountCents = Math.round(amount * 100);
    try {
      await storeCreditService.issue(email, amountCents, creditReason.trim(), user?.id);
      setCreditError(null);
      setShowCreditIssue(false);
      setCreditAmount('');
      setCreditReason('');
      reload();
    } catch {
      setCreditError('customers.profile.issueFailed');
    }
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={lightColors.primary} accessibilityLabel={t('common.loading')} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {loadError ? <Text style={styles.loadError}>{t('customers.profile.loadFailed')}</Text> : null}
      {/* Profile header */}
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(customer?.name?.[0] || email[0] || '?').toUpperCase()}</Text>
        </View>
        <View style={styles.profileInfo}>
          {editing ? (
            <>
              <TextInput
                style={styles.editInput}
                value={editName}
                onChangeText={setEditName}
                placeholder={t('customers.common.name')}
                placeholderTextColor={lightColors.textHint}
                accessibilityLabel={t('customers.common.customerNameLabel')}
              />
              <TextInput
                style={styles.editInput}
                value={editPhone}
                onChangeText={setEditPhone}
                placeholder={t('customers.common.phone')}
                placeholderTextColor={lightColors.textHint}
                accessibilityLabel={t('customers.common.customerPhoneLabel')}
                keyboardType="phone-pad"
              />
              <View style={styles.segmentPicker}>
                <TouchableOpacity
                  style={[styles.segmentChip, !segmentIsOther && !editSegment && styles.segmentChipSelected]}
                  onPress={() => {
                    setEditSegment('');
                    setSegmentIsOther(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('customers.segments.none')}
                  accessibilityState={{ selected: !segmentIsOther && !editSegment }}
                >
                  <Text style={[styles.segmentChipText, !segmentIsOther && !editSegment && styles.segmentChipTextSelected]}>
                    {t('customers.segments.none')}
                  </Text>
                </TouchableOpacity>
                {CUSTOMER_SEGMENTS.map(segment => {
                  const selected = !segmentIsOther && editSegment === segment;
                  return (
                    <TouchableOpacity
                      key={segment}
                      style={[styles.segmentChip, selected && styles.segmentChipSelected]}
                      onPress={() => {
                        setEditSegment(segment);
                        setSegmentIsOther(false);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={customerSegmentLabel(t, segment)}
                      accessibilityState={{ selected }}
                    >
                      <Text style={[styles.segmentChipText, selected && styles.segmentChipTextSelected]}>
                        {customerSegmentLabel(t, segment)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <TouchableOpacity
                  style={[styles.segmentChip, segmentIsOther && styles.segmentChipSelected]}
                  onPress={() => {
                    setSegmentIsOther(true);
                    if (!editSegment || isCustomerSegment(editSegment)) setEditSegment('');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={t('customers.segments.other')}
                  accessibilityState={{ selected: segmentIsOther }}
                >
                  <Text style={[styles.segmentChipText, segmentIsOther && styles.segmentChipTextSelected]}>
                    {t('customers.segments.other')}
                  </Text>
                </TouchableOpacity>
              </View>
              {segmentIsOther ? (
                <TextInput
                  style={styles.editInput}
                  value={editSegment}
                  onChangeText={setEditSegment}
                  placeholder={t('customers.segments.custom')}
                  placeholderTextColor={lightColors.textHint}
                  accessibilityLabel={t('customers.segments.custom')}
                />
              ) : null}
              <TextInput
                style={[styles.editInput, styles.editInputMulti]}
                value={editNotes}
                onChangeText={setEditNotes}
                placeholder={t('customers.common.notes')}
                placeholderTextColor={lightColors.textHint}
                accessibilityLabel={t('customers.common.customerNotesLabel')}
                multiline
                numberOfLines={2}
              />
              <View style={styles.editActions}>
                <Button title={t('common.cancel')} variant="outline" size="sm" onPress={() => setEditing(false)} style={styles.editBtn} />
                <Button
                  title={saving ? t('common.saving') : t('common.save')}
                  variant="primary"
                  size="sm"
                  onPress={saveEdit}
                  loading={saving}
                  style={styles.editBtn}
                />
              </View>
              {editError ? <Text style={styles.editError}>{t(editError)}</Text> : null}
            </>
          ) : (
            <>
              <Text style={styles.profileName}>{customer?.name || t('customers.common.noName')}</Text>
              <Text style={styles.profileEmail}>{email}</Text>
              {customer?.phone ? <Text style={styles.profileMeta}>{customer.phone}</Text> : null}
              {customer?.segment ? (
                <View style={styles.segmentTag}>
                  <Text style={styles.segmentText}>{customerSegmentLabel(t, customer.segment)}</Text>
                </View>
              ) : null}
              {customer?.notes ? <Text style={styles.profileNotes}>{customer.notes}</Text> : null}
              {canEditCustomer && (
                <TouchableOpacity
                  onPress={startEdit}
                  style={styles.editLink}
                  accessibilityRole="button"
                  accessibilityLabel={t('customers.profile.edit')}
                >
                  <MaterialIcons name="edit" size={14} color={lightColors.primary} />
                  <Text style={styles.editLinkText}>{t('customers.profile.edit')}</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
      </View>

      {/* Stats row */}
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{customer?.totalOrders ?? 0}</Text>
          <Text style={styles.statLabel}>{t('customers.profile.orders')}</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{formatMoney(customer?.totalSpend ?? 0, currency.code)}</Text>
          <Text style={styles.statLabel}>{t('customers.profile.totalSpent')}</Text>
        </View>
      </View>

      {/* Loyalty */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t('customers.profile.loyaltyPoints')}</Text>
          {canAdjustLoyalty && (
            <TouchableOpacity
              onPress={() => {
                setLoyaltyError(null);
                setShowLoyaltyAdj(v => !v);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('customers.profile.adjust')}
            >
              <Text style={styles.actionLink}>{t('customers.profile.adjust')}</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.balanceValue}>{t('customers.profile.points', { points: loyaltyBalance?.points ?? 0 })}</Text>
        <Text style={styles.balanceSub}>
          {t('customers.profile.pointsValue', { amount: formatMoney((loyaltyBalance?.valueInCents ?? 0) / 100, currency.code) })}
        </Text>
        {loyaltyBalance?.tier ? <Text style={styles.tier}>{t('customers.profile.tier', { tier: loyaltyBalance.tier })}</Text> : null}

        {showLoyaltyAdj && (
          <View style={styles.adjForm}>
            <TextInput
              style={styles.editInput}
              value={loyaltyDelta}
              onChangeText={setLoyaltyDelta}
              placeholder={t('customers.profile.pointsPlaceholder')}
              placeholderTextColor={lightColors.textHint}
              accessibilityLabel={t('customers.profile.pointsPlaceholder')}
              keyboardType="numbers-and-punctuation"
            />
            <TextInput
              style={styles.editInput}
              value={loyaltyReason}
              onChangeText={setLoyaltyReason}
              placeholder={t('customers.profile.reason')}
              placeholderTextColor={lightColors.textHint}
              accessibilityLabel={t('customers.profile.reason')}
            />
            <Button
              title={t('customers.profile.applyAdjustment')}
              variant="primary"
              size="sm"
              onPress={handleLoyaltyAdjust}
              disabled={!loyaltyDelta || !loyaltyReason}
            />
            {loyaltyError ? <Text style={styles.editError}>{t(loyaltyError)}</Text> : null}
          </View>
        )}
      </View>

      {/* Store Credit */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t('customers.profile.storeCredit')}</Text>
          {canIssueStoreCredit && (
            <TouchableOpacity
              onPress={() => {
                setCreditError(null);
                setShowCreditIssue(v => !v);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('customers.profile.issue')}
            >
              <Text style={styles.actionLink}>{t('customers.profile.issue')}</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.balanceValue}>{formatMoney(storeCreditDollars, currency.code)}</Text>

        {showCreditIssue && (
          <View style={styles.adjForm}>
            <TextInput
              style={styles.editInput}
              value={creditAmount}
              onChangeText={setCreditAmount}
              placeholder={t('customers.profile.amountPlaceholder')}
              placeholderTextColor={lightColors.textHint}
              accessibilityLabel={t('customers.profile.amountPlaceholder')}
              keyboardType="decimal-pad"
            />
            <TextInput
              style={styles.editInput}
              value={creditReason}
              onChangeText={setCreditReason}
              placeholder={t('customers.profile.reason')}
              placeholderTextColor={lightColors.textHint}
              accessibilityLabel={t('customers.profile.reason')}
            />
            <Button
              title={t('customers.profile.issueCredit')}
              variant="primary"
              size="sm"
              onPress={handleCreditIssue}
              disabled={!creditAmount || !creditReason}
            />
            {creditError ? <Text style={styles.editError}>{t(creditError)}</Text> : null}
          </View>
        )}
      </View>

      {/* Order history */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t('customers.profile.recentOrders')}</Text>
          {orderHistory.length > 0 ? (
            <TouchableOpacity
              onPress={() => navigation.navigate('OrderHistory')}
              accessibilityRole="button"
              accessibilityLabel={t('customers.profile.viewAllLabel')}
            >
              <Text style={styles.actionLink}>{t('customers.profile.viewAll')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {orderHistory.length === 0 ? (
          <Text style={styles.emptyText}>{t('customers.profile.noOrders')}</Text>
        ) : (
          orderHistory.map(order => {
            const paymentMethod = order.paymentMethod?.trim();
            return (
              <TouchableOpacity
                key={order.orderId}
                style={styles.orderRow}
                onPress={() => navigation.navigate('OrderHistory', { orderId: order.orderId })}
                accessibilityRole="button"
                accessibilityLabel={t('customers.profile.viewOrderLabel', { orderId: order.orderId.slice(-8) })}
              >
                <View style={styles.orderInfo}>
                  <Text style={styles.orderId}>#{order.orderId.slice(-8)}</Text>
                  <Text style={styles.orderMeta}>
                    {new Date(order.createdAt).toLocaleDateString()} · {order.status}
                    {paymentMethod ? ` · ${paymentMethod}` : ''}
                  </Text>
                  <Text style={styles.orderItems}>{order.items.map(i => `${i.name} ×${i.quantity}`).join(', ')}</Text>
                </View>
                <Text style={styles.orderTotal}>{formatMoney(order.total, currency.code)}</Text>
                <MaterialIcons name="chevron-right" size={20} color={lightColors.textHint} style={styles.orderChevron} />
              </TouchableOpacity>
            );
          })
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: lightColors.background },
  content: { padding: spacing.md, paddingBottom: spacing.xl },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadError: { fontSize: typography.fontSize.sm, fontWeight: '600', color: lightColors.error, marginBottom: spacing.sm },
  profileCard: {
    flexDirection: 'row',
    backgroundColor: lightColors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    ...elevation.low,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: lightColors.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  avatarText: { fontSize: 24, fontWeight: '700', color: lightColors.primary },
  profileInfo: { flex: 1 },
  profileName: { fontSize: typography.fontSize.lg, fontWeight: '700', color: lightColors.textPrimary },
  profileEmail: { fontSize: typography.fontSize.sm, color: lightColors.textSecondary, marginTop: 2 },
  profileMeta: { fontSize: typography.fontSize.sm, color: lightColors.textSecondary, marginTop: 2 },
  profileNotes: { fontSize: typography.fontSize.sm, color: lightColors.textHint, marginTop: spacing.xs, fontStyle: 'italic' },
  segmentTag: {
    alignSelf: 'flex-start',
    backgroundColor: lightColors.primary + '15',
    borderRadius: borderRadius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    marginTop: spacing.xs,
  },
  segmentText: { fontSize: typography.fontSize.xs, color: lightColors.primary, fontWeight: '600' },
  editLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.xs },
  editLinkText: { fontSize: typography.fontSize.sm, color: lightColors.primary },
  editInput: {
    backgroundColor: lightColors.inputBackground,
    borderRadius: borderRadius.sm,
    padding: spacing.sm,
    fontSize: typography.fontSize.sm,
    color: lightColors.textPrimary,
    marginBottom: spacing.xs,
    borderWidth: 1,
    borderColor: lightColors.border,
  },
  editInputMulti: { minHeight: 48, textAlignVertical: 'top' },
  editActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  editBtn: { flex: 1 },
  segmentPicker: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.xs },
  segmentChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: lightColors.border,
    backgroundColor: lightColors.surface,
  },
  segmentChipSelected: { backgroundColor: lightColors.primary, borderColor: lightColors.primary },
  segmentChipText: { fontSize: typography.fontSize.sm, color: lightColors.textSecondary },
  segmentChipTextSelected: { color: lightColors.textOnPrimary, fontWeight: '600' },
  editError: { fontSize: typography.fontSize.sm, color: lightColors.error, marginTop: spacing.xs },
  statsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  statBox: {
    flex: 1,
    backgroundColor: lightColors.surface,
    borderRadius: borderRadius.md,
    padding: spacing.md,
    alignItems: 'center',
    ...elevation.low,
  },
  statValue: { fontSize: typography.fontSize.xl, fontWeight: '700', color: lightColors.textPrimary },
  statLabel: { fontSize: typography.fontSize.xs, color: lightColors.textSecondary, marginTop: 2 },
  section: {
    backgroundColor: lightColors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    ...elevation.low,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  sectionTitle: { flexShrink: 1, fontSize: typography.fontSize.md, fontWeight: '700', color: lightColors.textPrimary },
  actionLink: { flexShrink: 0, fontSize: typography.fontSize.sm, color: lightColors.primary, fontWeight: '600' },
  balanceValue: { fontSize: typography.fontSize.xxl ?? 28, fontWeight: '800', color: lightColors.textPrimary },
  balanceSub: { fontSize: typography.fontSize.sm, color: lightColors.textSecondary, marginTop: 2 },
  tier: { fontSize: typography.fontSize.sm, color: lightColors.primary, fontWeight: '600', marginTop: spacing.xs },
  adjForm: { marginTop: spacing.sm, gap: spacing.xs },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: lightColors.border,
  },
  orderInfo: { flex: 1 },
  orderId: { fontSize: typography.fontSize.sm, fontWeight: '600', color: lightColors.textPrimary },
  orderMeta: { fontSize: typography.fontSize.xs, color: lightColors.textSecondary, marginTop: 2 },
  orderItems: { fontSize: typography.fontSize.xs, color: lightColors.textHint, marginTop: 2 },
  orderTotal: { fontSize: typography.fontSize.md, fontWeight: '700', color: lightColors.textPrimary },
  orderChevron: { marginLeft: spacing.xs, marginTop: 2 },
  emptyText: { fontSize: typography.fontSize.sm, color: lightColors.textSecondary, textAlign: 'center', paddingVertical: spacing.md },
});

export default CustomerProfileScreen;
