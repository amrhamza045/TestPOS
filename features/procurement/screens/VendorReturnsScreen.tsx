/**
 * VendorReturnsScreen
 *
 * Lists vendor returns (debit notes) with status filter, supports creating
 * returns against partially received OR fully received POs (capped at
 * received - already returned qty), and confirming/cancelling returns.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { Alert } from 'react-native';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { procurementService } from '../services/ProcurementService';
import { vendorService } from '../services/VendorService';
import type {
  VendorReturnRow,
  VendorReturnItemRow,
  PurchaseOrderRow,
  PurchaseOrderItemRow,
  VendorRow,
} from '../repositories/ProcurementRepository';
import { useAuthContext } from '../../authentication/contexts/AuthProvider';
import { useEcommerceSettings } from '../../platform-clients/hooks/useEcommerceSettings';
import { ECommercePlatform } from '../../../shared/utils/platforms';
import { VendorReturnsListView, VendorReturnStatusFilter } from '../components/VendorReturnsListView';
import { VendorReturnDetailView } from '../components/VendorReturnDetailView';
import { VendorReturnCreateView, ReturnQtyEntry } from '../components/VendorReturnCreateView';

type ViewMode = 'list' | 'detail' | 'create';

const VendorReturnsScreen: React.FC = () => {
  const { user } = useAuthContext();
  const currency = useCurrency();
  const { t } = useTranslate();
  const { ecommerceSettings } = useEcommerceSettings();
  const platform = (ecommerceSettings?.platform ?? ECommercePlatform.OFFLINE) as ECommercePlatform;

  const [returns, setReturns] = useState<VendorReturnRow[]>([]);
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [view, setView] = useState<ViewMode>('list');
  const [statusFilter, setStatusFilter] = useState<VendorReturnStatusFilter>('all');
  const [selectedReturn, setSelectedReturn] = useState<VendorReturnRow | null>(null);
  const [returnItems, setReturnItems] = useState<VendorReturnItemRow[]>([]);
  const [processing, setProcessing] = useState(false);

  const [selectedPOId, setSelectedPOId] = useState('');
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [notes, setNotes] = useState('');
  const [poItems, setPoItems] = useState<PurchaseOrderItemRow[]>([]);
  const [alreadyReturnedByKey, setAlreadyReturnedByKey] = useState<Map<string, number>>(new Map());
  const [returnQtys, setReturnQtys] = useState<ReturnQtyEntry>({});

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const [allReturns, allVendors, receivedPOs, partialPOs] = await Promise.all([
        procurementService.findAllVendorReturns(statusFilter === 'all' ? undefined : statusFilter),
        vendorService.findAll({ includeInactive: true }),
        procurementService.findAllPOs('received'),
        procurementService.findAllPOs('partially_received'),
      ]);
      setReturns(allReturns);
      setVendors(allVendors);
      setPurchaseOrders([...partialPOs, ...receivedPOs]);
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (vendorReturn: VendorReturnRow) => {
    const items = await procurementService.findVendorReturnItems(vendorReturn.id);
    setSelectedReturn(vendorReturn);
    setReturnItems(items);
    setView('detail');
  };

  const openCreate = () => {
    setSelectedPOId('');
    setSelectedVendorId('');
    setNotes('');
    setPoItems([]);
    setAlreadyReturnedByKey(new Map());
    setReturnQtys({});
    setView('create');
  };

  const handlePOSelect = async (poId: string) => {
    setSelectedPOId(poId);
    if (!poId) {
      setPoItems([]);
      setAlreadyReturnedByKey(new Map());
      setReturnQtys({});
      return;
    }

    const po = purchaseOrders.find(p => p.id === poId);
    if (!po) return;
    setSelectedVendorId(po.vendor_id ?? '');
    const [items, alreadyReturned] = await Promise.all([
      procurementService.findPOItems(poId),
      procurementService.getAlreadyReturnedQtyByPO(poId),
    ]);
    setPoItems(items);
    setAlreadyReturnedByKey(alreadyReturned);
    const qtys: ReturnQtyEntry = {};
    for (const item of items) {
      qtys[item.id] = { qty: '', reason: '' };
    }
    setReturnQtys(qtys);
  };

  const handleCreate = async () => {
    if (!selectedPOId || !selectedVendorId) {
      Alert.alert(t('purchases.common.error'), t('purchases.returns.selectPORequired'));
      return;
    }

    const itemsToReturn = Object.entries(returnQtys).flatMap(([itemId, data]) => {
      const qty = parseInt(data.qty, 10) || 0;
      if (qty <= 0) return [];
      const poItem = poItems.find(i => i.id === itemId);
      if (!poItem) return [];
      return [
        {
          productId: poItem.product_id,
          variantId: poItem.variant_id ?? null,
          productName: poItem.product_name,
          returnQty: qty,
          unitCost: poItem.landed_unit_cost && poItem.landed_unit_cost > 0 ? poItem.landed_unit_cost : poItem.unit_cost,
          reason: data.reason.trim() || null,
        },
      ];
    });

    if (itemsToReturn.length === 0) {
      Alert.alert(t('purchases.common.error'), t('purchases.returns.qtyRequired'));
      return;
    }

    setProcessing(true);
    try {
      await procurementService.createVendorReturn({
        purchaseOrderId: selectedPOId,
        vendorId: selectedVendorId,
        notes: notes.trim() || null,
        items: itemsToReturn,
        createdBy: user?.id ?? null,
      });
      await load();
      setView('list');
    } catch (err) {
      Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.returns.createFailed'));
    } finally {
      setProcessing(false);
    }
  };

  const handleConfirm = async () => {
    if (!selectedReturn) return;
    Alert.alert(t('purchases.returns.confirmAction'), t('purchases.returns.confirmMessage'), [
      { text: t('purchases.common.cancel'), style: 'cancel' },
      {
        text: t('purchases.returns.confirmAction'),
        onPress: async () => {
          setProcessing(true);
          try {
            const res = await procurementService.confirmVendorReturn(selectedReturn.id, platform, user?.id);
            if (!res.success) {
              Alert.alert(t('purchases.common.error'), res.error ?? t('purchases.returns.confirmFailed'));
              return;
            }
            if (res.platformSyncPending) {
              Alert.alert(t('purchases.returns.confirmAction'), t('purchases.receive.syncPendingWarning'));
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
    if (!selectedReturn) return;
    Alert.alert(t('purchases.common.cancel'), t('purchases.returns.cancelMessage'), [
      { text: t('purchases.common.no'), style: 'cancel' },
      {
        text: t('purchases.common.cancel'),
        style: 'destructive',
        onPress: async () => {
          setProcessing(true);
          try {
            await procurementService.cancelVendorReturn(selectedReturn.id, user?.id);
            await load();
            setView('list');
          } catch (err) {
            Alert.alert(t('purchases.common.error'), err instanceof Error ? err.message : t('purchases.returns.cancelFailed'));
          } finally {
            setProcessing(false);
          }
        },
      },
    ]);
  };

  const updateReturnQty = (itemId: string, field: 'qty' | 'reason', value: string) => {
    setReturnQtys(prev => ({
      ...prev,
      [itemId]: { ...(prev[itemId] ?? { qty: '', reason: '' }), [field]: value },
    }));
  };

  if (view === 'list') {
    const filteredReturns = statusFilter === 'all' ? returns : returns.filter(r => r.status === statusFilter);
    return (
      <VendorReturnsListView
        returns={filteredReturns}
        vendors={vendors}
        currencyCode={currency.code}
        statusFilter={statusFilter}
        isLoading={isLoading}
        onStatusFilterChange={setStatusFilter}
        onCreate={openCreate}
        onSelectReturn={openDetail}
      />
    );
  }

  if (view === 'detail' && selectedReturn) {
    const vendor = vendors.find(v => v.id === selectedReturn.vendor_id);
    return (
      <VendorReturnDetailView
        vendorReturn={selectedReturn}
        items={returnItems}
        vendorName={vendor?.name ?? t('purchases.vendors.unknown')}
        currencyCode={currency.code}
        isProcessing={processing}
        onBack={() => setView('list')}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    );
  }

  return (
    <VendorReturnCreateView
      purchaseOrders={purchaseOrders}
      vendors={vendors}
      selectedPOId={selectedPOId}
      selectedVendorId={selectedVendorId}
      notes={notes}
      poItems={poItems}
      alreadyReturnedByKey={alreadyReturnedByKey}
      returnQtys={returnQtys}
      currencyCode={currency.code}
      isProcessing={processing}
      onBack={() => setView('list')}
      onSelectPO={handlePOSelect}
      onNotesChange={setNotes}
      onReturnQtyChange={updateReturnQty}
      onCreate={handleCreate}
    />
  );
};

export default VendorReturnsScreen;
