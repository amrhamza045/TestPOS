import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { MoreStackParamList } from '../../../app/navigation/types';
import { lightColors, spacing, typography, borderRadius, elevation } from '../../../shared/utils/theme';
import { formatMoney, multiplyMoney, toCents, toDollars } from '../../../shared/utils/money';
import { useRefund } from '../hooks/useRefund';
import { RefundRecord, ProcessReturnResult } from '../services/refunds/RefundService';
import { Button } from '../../../shared/components/Button';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { useLogger } from '../../../shared/hooks/useLogger';
import { useManagerApproval } from '../../authentication/hooks/useManagerApproval';
import { useAuthContext } from '../../authentication/contexts/AuthProvider';
import { PolicyBadges } from '../components/PolicyBadges';
import { PolicyOverridePanel } from '../components/PolicyOverridePanel';
import { SaleFindPanel } from '../components/SaleFindPanel';
import { returnPolicyRepository } from '../repositories/ReturnPolicyRepository';
import { permissionService } from '../../authentication/services/permissions/PermissionService';
import { Switch } from 'react-native';
import { AmountRefundForm } from '../components/AmountRefundForm';
import { ReturnItemsForm, ReturnItemInput } from '../components/ReturnItemsForm';
import { RefundHistoryList } from '../components/RefundHistoryList';
import type { ReturnableItem } from '../components/ExchangeReturnItemsStep';
import { useTranslate } from '../../../shared/hooks/useTranslate';

interface ReturnsScreenProps {
  onGoBack?: () => void;
}

const RefundScreen: React.FC<ReturnsScreenProps> = ({ onGoBack }) => {
  const route = useRoute<RouteProp<MoreStackParamList, 'Refund'>>();
  const preloadedOrderId = route.params?.orderId ?? '';
  const isPreApproved = route.params?.preApproved === true;
  const currency = useCurrency();
  const {
    isInitialized,
    isLoading,
    error,
    processPaymentRefund,
    processEcommerceRefund,
    processReturn,
    getAllRefunds,
    getReturnableItems,
  } = useRefund();
  const { requestApproval, requestApprovalDetailed, isApproving } = useManagerApproval();
  const { user } = useAuthContext();
  const [refundType, setRefundType] = useState<'payment' | 'ecommerce' | 'return'>('return');
  const [orderId, setOrderId] = useState(preloadedOrderId);
  const [preApprovedOrderId, setPreApprovedOrderId] = useState<string | null>(isPreApproved && preloadedOrderId ? preloadedOrderId : null);

  useEffect(() => {
    if (preloadedOrderId) {
      setRefundType('return');
      setOrderId(preloadedOrderId);
      setPreApprovedOrderId(isPreApproved ? preloadedOrderId : null);
    }
  }, [preloadedOrderId, isPreApproved]);

  const handleSelectRefundType = (nextType: 'payment' | 'ecommerce' | 'return') => {
    if (nextType !== refundType) {
      setPreApprovedOrderId(null);
    }
    setRefundType(nextType);
  };
  const [transactionId, setTransactionId] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [refundHistory, setRefundHistory] = useState<RefundRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const logger = useLogger('ReturnsScreen');
  const { t } = useTranslate();

  // Return-specific state
  const [returnItems, setReturnItems] = useState<ReturnItemInput[]>([]);
  const [issueRefund, setIssueRefund] = useState(true);
  const [returnableItems, setReturnableItems] = useState<ReturnableItem[]>([]);
  const [loadingReturnableItems, setLoadingReturnableItems] = useState(false);
  // Order lines the return policy blocked; a manager override is offered for these
  const [policyBlockedIds, setPolicyBlockedIds] = useState<string[]>([]);
  // Final-sale designation is a manager action (same permission as overrides)
  const [canSetFinalSale, setCanSetFinalSale] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    permissionService
      .can(user.id, 'return:override')
      .then(setCanSetFinalSale)
      .catch(() => setCanSetFinalSale(false));
  }, [user?.id]);

  /** Marks or unmarks a product as final sale (non-returnable) for future returns. */
  const setFinalSale = async (productId: string, finalSale: boolean) => {
    await returnPolicyRepository.setNonReturnable(productId, finalSale);
    setReturnableItems(await getReturnableItems(orderId));
  };

  // Fetch all persisted refund history once the service initializes so previous
  // refunds stay visible when switching to a different order.
  useEffect(() => {
    if (!isInitialized) return;
    let cancelled = false;
    async function fetchRefundHistory() {
      try {
        setHistoryLoading(true);
        const history = await getAllRefunds();
        if (!cancelled) {
          setRefundHistory(history);
        }
      } catch (err) {
        logger.error('Failed to fetch refund history:', err instanceof Error ? err : new Error(String(err)));
      } finally {
        if (!cancelled) {
          setHistoryLoading(false);
        }
      }
    }

    fetchRefundHistory();
    return () => {
      cancelled = true;
    };
  }, [isInitialized, getAllRefunds, logger]);

  // Fetch returnable items when order ID changes and return type is selected
  useEffect(() => {
    if (!isInitialized) return;
    async function fetchReturnableItems() {
      if (refundType !== 'return' || !orderId) {
        setReturnableItems([]);
        return;
      }

      try {
        setLoadingReturnableItems(true);
        const items = await getReturnableItems(orderId);
        setReturnableItems(items);
      } catch (err) {
        logger.error('Failed to fetch returnable items:', err instanceof Error ? err : new Error(String(err)));
      } finally {
        setLoadingReturnableItems(false);
      }
    }

    fetchReturnableItems();
  }, [isInitialized, orderId, refundType, getReturnableItems, logger]);

  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  /** Shared outcome handling for a return attempt, with or without a manager override. */
  const finishReturn = async (result: ProcessReturnResult) => {
    if (result.success) {
      setPreApprovedOrderId(null);
      setSuccessMsg(
        `Return processed. ${result.returnIds.length} item(s) returned${issueRefund ? ` with refund of ${formatMoney(result.totalRefund, currency.code)}` : ''}.`
      );
      const history = await getAllRefunds();
      setRefundHistory(history);
      setReturnItems([]);
      setReason('');
      setPolicyBlockedIds([]);
      return;
    }
    if (result.errorCode === 'policy_blocked') {
      setPolicyBlockedIds(result.blockedOrderItemIds ?? []);
    }
    setFormError(result.error || 'Failed to process return.');
  };

  /** A manager approves the override; the service re-checks permission and the reason. */
  const handlePolicyOverride = async (overrideReason: string) => {
    const approval = await requestApprovalDetailed('return:override');
    const approver = approval.approvingUserId ?? user?.id;
    if (!approval.approved || !approver) {
      setFormError(t('returns.policy.overrideDenied'));
      return;
    }
    setFormError(null);
    const result = await processReturn({
      orderId,
      items: returnItems,
      issueRefund,
      policyOverride: { approvedByUserId: approver, reason: overrideReason },
    });
    await finishReturn(result);
  };

  const handleProcessRefund = async () => {
    setFormError(null);
    setSuccessMsg(null);

    if (!isInitialized) {
      setFormError('Returns service is not initialized.');
      return;
    }

    // Skip a second PIN prompt only once, for the exact preloaded order in
    // return mode. Cleared after the return completes or if refund type changes.
    const alreadyApproved = !!preApprovedOrderId && refundType === 'return' && orderId === preApprovedOrderId;
    if (!alreadyApproved) {
      const approved = await requestApproval('refund:process');
      if (!approved) {
        setFormError('Manager approval required to process refunds.');
        return;
      }
    }

    if (refundType === 'payment') {
      if (!transactionId || !amount) {
        setFormError('Transaction ID and amount are required.');
        return;
      }

      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        setFormError('Amount must be a positive number.');
        return;
      }

      const result = await processPaymentRefund(transactionId, parsedAmount, reason);

      if (result.success) {
        setSuccessMsg(`Refund of ${formatMoney(parsedAmount, currency.code)} processed successfully.`);
        const history = await getAllRefunds();
        setRefundHistory(history);
        setAmount('');
        setReason('');
      } else {
        setFormError(result.error || 'Failed to process refund.');
      }
    } else if (refundType === 'ecommerce') {
      if (!orderId || !amount) {
        setFormError('Order ID and amount are required.');
        return;
      }

      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        setFormError('Amount must be a positive number.');
        return;
      }

      const result = await processEcommerceRefund(orderId, {
        amount: parsedAmount,
        reason: reason,
      });

      if (result.success) {
        setSuccessMsg(`E-commerce refund of ${formatMoney(parsedAmount, currency.code)} processed successfully.`);
        const history = await getAllRefunds();
        setRefundHistory(history);
        setAmount('');
        setReason('');
      } else {
        setFormError(result.error || 'Failed to process e-commerce refund.');
      }
    } else {
      // Return processing
      if (!orderId) {
        setFormError('Order ID is required.');
        return;
      }

      if (returnItems.length === 0) {
        setFormError('Please add at least one item to return.');
        return;
      }

      // Every line must be explicitly saleable or damaged — there is no default.
      if (returnItems.some(item => typeof item.restock !== 'boolean')) {
        setFormError(t('returns.restock.required'));
        return;
      }

      const result = await processReturn(
        {
          orderId,
          items: returnItems,
          issueRefund,
        },
        // Approval was already checked at the top of handleProcessRefund (or once in Order History).
        { skipApproval: true }
      );
      await finishReturn(result);
    }
  };

  // The refundable amount for a partial quantity is the prorated share of
  // what was actually paid for the line — discount and tax allocated (RET-03).
  const refundableForQuantity = (item: ReturnableItem, quantity: number): number =>
    toDollars(Math.round((toCents(item.refundableAmount) * quantity) / item.returnableQuantity));

  const addReturnItem = (item: ReturnableItem) => {
    setReturnItems([
      ...returnItems,
      {
        orderItemId: item.orderItemId,
        productId: item.productId,
        variantId: item.variantId || undefined,
        productName: item.name,
        quantity: 1,
        refundAmount: refundableForQuantity(item, 1),
        reason: reason || undefined,
        // No default: the cashier chooses saleable or damaged before processing.
        restock: undefined,
      },
    ]);
  };

  const updateReturnItemRestock = (index: number, restock: boolean) => {
    setReturnItems(returnItems.map((item, i) => (i === index ? { ...item, restock } : item)));
  };

  const removeReturnItem = (index: number) => {
    setReturnItems(returnItems.filter((_, i) => i !== index));
  };

  const updateReturnItemQuantity = (index: number, quantity: number) => {
    const newItems = [...returnItems];
    const item = returnItems[index];
    const returnableItem = returnableItems.find(ri => ri.orderItemId === item.orderItemId);
    const maxQuantity = returnableItem?.returnableQuantity || 1;
    const clampedQty = Math.min(Math.max(1, quantity), maxQuantity);

    newItems[index] = {
      ...item,
      quantity: clampedQty,
      refundAmount: returnableItem
        ? refundableForQuantity(returnableItem, clampedQty)
        : multiplyMoney(item.refundAmount / item.quantity, clampedQty),
    };
    setReturnItems(newItems);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        {onGoBack && (
          <TouchableOpacity onPress={onGoBack} style={styles.backButton} accessibilityLabel="Go back" accessibilityRole="button">
            <MaterialIcons name="arrow-back" size={24} color={lightColors.primary} />
          </TouchableOpacity>
        )}
        <Text style={styles.title}>Returns & Refunds</Text>
      </View>

      {(error || formError) && (
        <View style={styles.errorContainer}>
          <MaterialIcons name="error-outline" size={16} color={lightColors.error} />
          <Text style={styles.errorText}>{formError || error}</Text>
          <TouchableOpacity onPress={() => setFormError(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <MaterialIcons name="close" size={16} color={lightColors.error} />
          </TouchableOpacity>
        </View>
      )}

      {successMsg && (
        <View style={styles.successContainer}>
          <MaterialIcons name="check-circle" size={16} color={lightColors.success} />
          <Text style={styles.successText}>{successMsg}</Text>
        </View>
      )}

      <View style={styles.refundTypeSelector}>
        <Button
          title="Return with Refund"
          variant={refundType === 'return' ? 'primary' : 'outline'}
          onPress={() => handleSelectRefundType('return')}
          style={styles.typeButton}
        />
        <Button
          title="E-commerce Refund"
          variant={refundType === 'ecommerce' ? 'primary' : 'outline'}
          onPress={() => handleSelectRefundType('ecommerce')}
          style={styles.typeButton}
        />
        <Button
          title="Payment Refund"
          variant={refundType === 'payment' ? 'primary' : 'outline'}
          onPress={() => handleSelectRefundType('payment')}
          style={styles.typeButton}
        />
      </View>

      <ScrollView style={styles.formScrollContainer}>
        <View style={styles.formContainer}>
          {refundType !== 'payment' && <SaleFindPanel currencyCode={currency.code} onSelect={setOrderId} />}

          {refundType === 'return' ? (
            <ReturnItemsForm
              orderId={orderId}
              returnableItems={returnableItems}
              isLoadingReturnable={loadingReturnableItems}
              returnItems={returnItems}
              issueRefund={issueRefund}
              reason={reason}
              currencyCode={currency.code}
              onOrderIdChange={setOrderId}
              onAddItem={addReturnItem}
              onRemoveItem={removeReturnItem}
              onUpdateItemQuantity={updateReturnItemQuantity}
              onUpdateItemRestock={updateReturnItemRestock}
              onIssueRefundChange={setIssueRefund}
              onReasonChange={setReason}
            />
          ) : (
            <AmountRefundForm
              idLabel={refundType === 'payment' ? 'Transaction ID' : 'Order ID'}
              idPlaceholder={refundType === 'payment' ? 'Enter transaction ID' : 'Enter order ID'}
              idValue={refundType === 'payment' ? transactionId : orderId}
              amount={amount}
              reason={reason}
              onIdChange={refundType === 'payment' ? setTransactionId : setOrderId}
              onAmountChange={setAmount}
              onReasonChange={setReason}
            />
          )}

          {refundType === 'return' &&
            returnableItems.map(i => {
              const finalSale = (i.policyBlocks ?? []).includes('final_sale');
              return (
                <View key={i.orderItemId} style={{ paddingHorizontal: spacing.md, marginBottom: spacing.xs }}>
                  <Text>{i.name}</Text>
                  <PolicyBadges blocks={i.policyBlocks ?? []} />
                  {canSetFinalSale && (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs }}>
                      <Text>{t('returns.policy.finalSaleToggle')}</Text>
                      <Switch
                        value={finalSale}
                        onValueChange={value => void setFinalSale(i.productId, value)}
                        accessibilityLabel={t('returns.policy.finalSaleToggle')}
                      />
                    </View>
                  )}
                </View>
              );
            })}

          {policyBlockedIds.length > 0 && (
            <PolicyOverridePanel
              blockedLabels={returnableItems
                .filter(i => policyBlockedIds.includes(i.orderItemId))
                .map(
                  i =>
                    `${i.name}: ${(i.policyBlocks ?? []).map(b => (b === 'final_sale' ? t('returns.policy.finalSale') : t('returns.policy.windowExpired'))).join(', ')}`
                )}
              busy={isLoading || isApproving}
              onConfirm={handlePolicyOverride}
              onCancel={() => setPolicyBlockedIds([])}
            />
          )}

          <Button
            title={refundType === 'return' ? 'Process Return' : 'Process Refund'}
            variant="danger"
            fullWidth
            loading={isLoading || isApproving}
            disabled={!isInitialized || isApproving}
            onPress={handleProcessRefund}
          />
        </View>

        <RefundHistoryList history={refundHistory} isLoading={historyLoading} currencyCode={currency.code} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: lightColors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: lightColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: lightColors.border,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: typography.fontSize.xl,
    fontWeight: '700',
    color: lightColors.textPrimary,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    margin: spacing.md,
    marginBottom: 0,
    padding: spacing.sm,
    backgroundColor: lightColors.error + '15',
    borderRadius: borderRadius.sm,
  },
  errorText: {
    flex: 1,
    color: lightColors.error,
    fontSize: typography.fontSize.sm,
  },
  successContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    margin: spacing.md,
    marginBottom: 0,
    padding: spacing.sm,
    backgroundColor: lightColors.success + '15',
    borderRadius: borderRadius.sm,
  },
  successText: {
    flex: 1,
    color: lightColors.success,
    fontSize: typography.fontSize.sm,
  },
  refundTypeSelector: {
    flexDirection: 'row',
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  typeButton: {
    flex: 1,
  },
  formScrollContainer: {
    flex: 1,
    marginBottom: spacing.md,
  },
  formContainer: {
    backgroundColor: lightColors.surface,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    ...elevation.low,
    marginBottom: spacing.md,
  },
});

export default RefundScreen;
