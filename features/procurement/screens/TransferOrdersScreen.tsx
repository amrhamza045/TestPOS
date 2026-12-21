/**
 * TransferOrdersScreen
 *
 * Lists transfer orders with status filter. Supports creating transfers using
 * the real searchable ProductVariantPickerModal, dispatching, receiving, and
 * cancelling with lifecycle guards and RBAC checks.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { procurementService } from '../services/ProcurementService';
import type { TransferOrderRow, TransferOrderItemRow } from '../repositories/ProcurementRepository';
import { useAuthContext } from '../../authentication/contexts/AuthProvider';
import { useEcommerceSettings } from '../../platform-clients/hooks/useEcommerceSettings';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { TransferOrdersListView, TransferStatusFilter } from '../components/TransferOrdersListView';
import { TransferOrderDetailView } from '../components/TransferOrderDetailView';
import { TransferOrderCreateView, TransferProductSelection } from '../components/TransferOrderCreateView';
import { ProductVariantPickerModal, PickedProductVariant } from '../components/ProductVariantPickerModal';

type ViewMode = 'list' | 'detail' | 'create';

const TransferOrdersScreen: React.FC = () => {
  const { user } = useAuthContext();
  const currency = useCurrency();
  const { t } = useTranslate();
  const { ecommerceSettings } = useEcommerceSettings();
  const platform = (ecommerceSettings?.platform ?? ECommercePlatform.OFFLINE) as ECommercePlatform;

  const [transfers, setTransfers] = useState<TransferOrderRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [view, setView] = useState<ViewMode>('list');
  const [statusFilter, setStatusFilter] = useState<TransferStatusFilter>('all');
  const [selectedTransfer, setSelectedTransfer] = useState<TransferOrderRow | null>(null);
  const [transferItems, setTransferItems] = useState<TransferOrderItemRow[]>([]);
  const [processing, setProcessing] = useState(false);

  const [fromLocation, setFromLocation] = useState('');
  const [toLocation, setToLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedProducts, setSelectedProducts] = useState<TransferProductSelection[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const allTransfers = await procurementService.findAllTransferOrders(statusFilter === 'all' ? undefined : statusFilter);
      setTransfers(allTransfers);
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (transfer: TransferOrderRow) => {
    const items = await procurementService.findTransferOrderItems(transfer.id);
    setSelectedTransfer(transfer);
    setTransferItems(items);
    setView('detail');
  };

  const openCreate = () => {
    setFromLocation('');
    setToLocation('');
    setNotes('');
    setSelectedProducts([]);
    setView('create');
  };

  const handlePickProduct = (picked: PickedProductVariant) => {
    setSelectedProducts(prev => {
      const idx = prev.findIndex(p => p.productId === picked.productId && (p.variantId ?? null) === picked.variantId);
      if (idx >= 0) {
        return prev.map((p, i) => (i === idx ? { ...p, quantity: String((parseInt(p.quantity, 10) || 0) + 1) } : p));
      }
      return [
        ...prev,
        {
          productId: picked.productId,
          variantId: picked.variantId,
          productName: picked.productName,
          optionSummary: picked.optionSummary,
          quantity: '1',
        },
      ];
    });
  };

  const handleCreate = async () => {
    if (!fromLocation.trim() || !toLocation.trim()) {
      Alert.alert(t('purchases.common.error'), t('purchases.transfers.locationsRequired'));
      return;
    }
    const items = selectedProducts
      .map(sp => ({
        productId: sp.productId,
        variantId: sp.variantId ?? null,
        productName: sp.optionSummary ? `${sp.productName} (${sp.optionSummary})` : sp.productName,
        transferQty: parseInt(sp.quantity, 10) || 0,
      }))
      .filter(item => item.transferQty > 0);

    if (items.length === 0) {
      Alert.alert(t('purchases.common.error'), t('purchases.transfers.itemsRequired'));
      return;
    }

    setProcessing(true);
    try {
      await procurementService.createTransferOrder({
        fromLocation: fromLocation.trim(),
        toLocation: toLocation.trim(),
        notes: notes.trim() || null,
        items,
        createdBy: user?.id ?? null,
      });
      await load();
      setView('list');
    } catch (err) {
      Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.transfers.createFailed'));
    } finally {
      setProcessing(false);
    }
  };

  const handleDispatch = async () => {
    if (!selectedTransfer) return;
    Alert.alert(t('purchases.transfers.dispatch'), t('purchases.transfers.dispatchConfirm'), [
      { text: t('purchases.common.cancel'), style: 'cancel' },
      {
        text: t('purchases.transfers.dispatch'),
        onPress: async () => {
          setProcessing(true);
          try {
            const res = await procurementService.dispatchTransferOrder(selectedTransfer.id, platform, user?.id);
            if (!res.success) {
              Alert.alert(t('purchases.common.error'), res.error ?? t('purchases.transfers.dispatchFailed'));
              return;
            }
            if (res.platformSyncPending) {
              Alert.alert(t('purchases.transfers.dispatch'), t('purchases.receive.syncPendingWarning'));
            }
            await load();
            setView('list');
          } finally {
            setProcessing(false);
          }
        },
      },
    ]);
  };

  const handleReceive = async () => {
    if (!selectedTransfer) return;
    Alert.alert(t('purchases.transfers.receive'), t('purchases.transfers.receiveConfirm'), [
      { text: t('purchases.common.cancel'), style: 'cancel' },
      {
        text: t('purchases.transfers.receive'),
        onPress: async () => {
          setProcessing(true);
          try {
            const res = await procurementService.receiveTransferOrder(selectedTransfer.id, platform, user?.id);
            if (!res.success) {
              Alert.alert(t('purchases.common.error'), res.error ?? t('purchases.transfers.receiveFailed'));
              return;
            }
            if (res.platformSyncPending) {
              Alert.alert(t('purchases.transfers.receive'), t('purchases.receive.syncPendingWarning'));
            }
            await load();
            setView('list');
          } finally {
            setProcessing(false);
          }
        },
      },
    ]);
  };

  const handleCancel = async () => {
    if (!selectedTransfer) return;
    Alert.alert(t('purchases.common.cancel'), t('purchases.transfers.cancelConfirm'), [
      { text: t('purchases.common.no'), style: 'cancel' },
      {
        text: t('purchases.common.cancel'),
        style: 'destructive',
        onPress: async () => {
          setProcessing(true);
          try {
            await procurementService.cancelTransferOrder(selectedTransfer.id, user?.id);
            await load();
            setView('list');
          } catch (err) {
            Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.transfers.cancelFailed'));
          } finally {
            setProcessing(false);
          }
        },
      },
    ]);
  };

  if (view === 'list') {
    const filteredTransfers = statusFilter === 'all' ? transfers : transfers.filter(tr => tr.status === statusFilter);
    return (
      <TransferOrdersListView
        transfers={filteredTransfers}
        statusFilter={statusFilter}
        isLoading={isLoading}
        onStatusFilterChange={setStatusFilter}
        onCreate={openCreate}
        onSelectTransfer={openDetail}
      />
    );
  }

  if (view === 'detail' && selectedTransfer) {
    return (
      <TransferOrderDetailView
        transfer={selectedTransfer}
        items={transferItems}
        isProcessing={processing}
        onBack={() => setView('list')}
        onDispatch={handleDispatch}
        onReceive={handleReceive}
        onCancel={handleCancel}
      />
    );
  }

  return (
    <>
      <TransferOrderCreateView
        selectedProducts={selectedProducts}
        fromLocation={fromLocation}
        toLocation={toLocation}
        notes={notes}
        isProcessing={processing}
        onBack={() => setView('list')}
        onFromLocationChange={setFromLocation}
        onToLocationChange={setToLocation}
        onNotesChange={setNotes}
        onOpenProductPicker={() => setPickerOpen(true)}
        onRemoveProduct={idx => setSelectedProducts(prev => prev.filter((_, i) => i !== idx))}
        onQuantityChange={(idx, quantity) => setSelectedProducts(prev => prev.map((p, i) => (i === idx ? { ...p, quantity } : p)))}
        onCreate={handleCreate}
      />
      <ProductVariantPickerModal
        visible={pickerOpen}
        platform={platform}
        currencyCode={currency.code}
        onSelect={handlePickProduct}
        onClose={() => setPickerOpen(false)}
      />
    </>
  );
};

export default TransferOrdersScreen;
