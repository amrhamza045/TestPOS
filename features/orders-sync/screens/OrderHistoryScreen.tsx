import React, { useState, useCallback, useEffect, useRef } from 'react';
import { formatDate as formatDisplayDate } from '../../../shared/utils/dateTimeFormat';
import { useDateTimeFormat } from '../../../shared/hooks/useDateTimeFormat';
import { receiptPrintItemFields } from '../../hardware/domain/receiptDocument';
import { resolveReturnWindowDays } from '../../returns/domain/returnPolicy';
import { receiptConfigService } from '../../hardware/services/printer/ReceiptConfigService';
import { View, Text, Alert, RefreshControl, Platform } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useAuthContext } from '../../authentication/contexts/AuthProvider';
import { useDailyReport, DailyReportData } from '../hooks/useDailyReport';
import type { MoreStackScreenProps } from '../../../app/navigation/types';
import { lightColors } from '../../../shared/utils/theme';
import { LocalOrder } from '../../basket/services/BasketServiceInterface';
import { formatMoney } from '../../../shared/utils/money';
import ShiftModal from '../components/ShiftModal';
import ReportModal from '../components/ReportModal';
import ReceiptModal from '../components/ReceiptModal';
import { AlterationModal } from '../../apparel/components/AlterationModal';
import { PromotionEditorModal } from '../../pricing/components/PromotionEditorModal';
import { OrderHistoryHeader } from '../components/OrderHistoryHeader';
import { SyncQueueBanner } from '../components/SyncQueueBanner';
import { OrderHistoryListItem } from '../components/OrderHistoryListItem';
import { orderHistoryStyles as styles } from '../components/orderHistoryStyles';
import { useCurrency } from '../../platform-clients/hooks/useCurrency';
import { useEcommerceSettings } from '../../platform-clients/hooks/useEcommerceSettings';
import { useLogger } from '../../../shared/hooks/useLogger';
import { PrinterServiceFactory } from '../../hardware/services/printer/PrinterServiceFactory';
import { useOrderHistory } from '../hooks/useOrderHistory';
import { useManagerApproval } from '../../authentication/hooks/useManagerApproval';
import { useCheckoutContext } from '../../checkout/contexts/CheckoutProvider';
import { posConfig } from '../../platform-clients/services/config/POSConfigService';
import { getFiscalService } from '../../fiscal/services/FiscalServiceFactory';
import { getFiscalAuthorityAdapter } from '../../fiscal/services/authorities/getFiscalAuthorityAdapter';

interface OrderHistoryScreenProps extends MoreStackScreenProps<'OrderHistory'> {}

const formatDate = (timestamp: number): string => {
  return formatDisplayDate(timestamp);
};

const OrderHistoryScreen: React.FC<OrderHistoryScreenProps> = ({ route }: OrderHistoryScreenProps) => {
  const { getSyncQueueStatus, unsyncedOrdersCount } = useCheckoutContext();
  const { user } = useAuthContext();
  const navigation = useNavigation<MoreStackScreenProps<'OrderHistory'>['navigation']>();
  const focusedOrderId = route?.params?.orderId;
  const { currentShift, openShift, closeShift, generateReport, getReportLines } = useDailyReport();
  const logger = useLogger('OrderHistoryScreen');
  const currency = useCurrency();
  const { ecommerceSettings } = useEcommerceSettings();
  const isOffline = !ecommerceSettings?.platform || ecommerceSettings.platform.toLowerCase() === 'offline';
  useDateTimeFormat();

  const {
    orders,
    focusedOrder,
    refreshing,
    dayOffset,
    isToday,
    isCashier,
    isAdmin,
    syncingOrderId,
    onRefresh,
    handlePreviousDay,
    handleNextDay,
    handleResyncOrder,
    handleDeleteOrder,
    loadOrders,
    getDayStart: getOffset,
  } = useOrderHistory(focusedOrderId);

  useFocusEffect(
    useCallback(() => {
      void loadOrders();
    }, [loadOrders])
  );

  // Shift management state
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [shiftModalMode, setShiftModalMode] = useState<'open' | 'close'>('open');
  const [cashAmount, setCashAmount] = useState('');
  const [isProcessingShift, setIsProcessingShift] = useState(false);

  // Report state
  const [currentReport, setCurrentReport] = useState<DailyReportData | null>(null);
  const [showReportModal, setShowReportModal] = useState(false);

  // Receipt preview state
  const [selectedOrder, setSelectedOrder] = useState<LocalOrder | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const handledFocusedOrderIdRef = useRef<string | null>(null);
  const [showAlterationModal, setShowAlterationModal] = useState(false);
  const [showPromotionModal, setShowPromotionModal] = useState(false);
  const { requestApproval } = useManagerApproval();

  const handlePrintReceipt = useCallback((order: LocalOrder) => {
    setSelectedOrder(order);
    setShowReceiptModal(true);
  }, []);

  // Deep link from a customer's Recent Orders row: open that order's receipt
  // details once it has loaded. The ref stops the modal reopening after the
  // user closes it and the history reloads.
  useEffect(() => {
    if (!focusedOrder || handledFocusedOrderIdRef.current === focusedOrder.id) return;
    handledFocusedOrderIdRef.current = focusedOrder.id;
    handlePrintReceipt(focusedOrder);
  }, [focusedOrder, handlePrintReceipt]);

  const handleExchange = useCallback(
    async (orderId: string) => {
      const approved = await requestApproval('exchange:process');
      if (!approved) return;
      navigation.navigate('Exchange', { orderId });
    },
    [navigation, requestApproval]
  );

  const handleRefund = useCallback(
    async (orderId: string) => {
      const approved = await requestApproval('refund:process');
      if (!approved) return;
      navigation.navigate('Refund', { orderId, preApproved: true });
    },
    [navigation, requestApproval]
  );

  const handlePrintReceiptConfirm = useCallback(
    async (gift: boolean = false) => {
      if (!selectedOrder) return;
      const printerService = PrinterServiceFactory.getInstance();
      if (!printerService.isConnectedToPrinter()) {
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.print();
          return;
        }
        Alert.alert('No Printer', 'No printer connected. Please connect a printer in Settings → Printer.');
        return;
      }
      try {
        // Derive the fiscal receipt QR from the immutable record on every
        // reprint — it is not stored on the order (F11).
        let fiscalQr: string | undefined;
        if (selectedOrder.fiscalNumber && posConfig.values.fiscalEnabled) {
          const record = await getFiscalService()
            .getRecord(selectedOrder.id)
            .catch(() => null);
          if (record) {
            const adapter = getFiscalAuthorityAdapter(posConfig.values.fiscalJurisdiction ?? 'generic');
            fiscalQr = adapter.receiptOutcome?.(record)?.receiptQrUrl;
          }
        }
        const receiptData = {
          // Full id: the receipt barcode encodes it so returns can scan it back in
          orderId: selectedOrder.id,
          fiscalNumber: selectedOrder.fiscalNumber,
          fiscalQr,
          gift,
          items: selectedOrder.items.map(item => ({
            name: item.name,
            quantity: item.quantity,
            price: item.price,
            ...receiptPrintItemFields(item, currency.symbol, receiptConfigService.getConfig().language),
          })),
          subtotal: selectedOrder.subtotal,
          tax: selectedOrder.tax,
          total: selectedOrder.total,
          paymentMethod: selectedOrder.paymentMethod ?? 'Unknown',
          paymentLines: selectedOrder.payments?.map(p => ({
            method: p.method,
            amount: p.amount,
            cardBrand: p.cardBrand,
            last4: p.last4,
            transactionId: p.transactionId,
          })),
          date: selectedOrder.createdAt,
          cashierName: selectedOrder.cashierName ?? 'Unknown',
          customerName: selectedOrder.customerName,
          returnWindowDays: resolveReturnWindowDays(posConfig.values.returnWindowDays),
          currencySymbol: currency.symbol,
        };
        const success = await printerService.printReceipt(receiptData);
        if (!success) Alert.alert('Print Failed', 'Could not print the receipt.');
      } catch (err) {
        logger.error({ message: 'Failed to print receipt' }, err instanceof Error ? err : new Error(String(err)));
        Alert.alert('Print Error', err instanceof Error ? err.message : 'Failed to print receipt.');
      }
    },
    [selectedOrder, currency.symbol, logger]
  );

  // ============ Shift Actions ============

  const handleOpenShift = useCallback(() => {
    setShiftModalMode('open');
    setCashAmount('');
    setShowShiftModal(true);
  }, []);

  const handleCloseShift = useCallback(() => {
    setShiftModalMode('close');
    setCashAmount('');
    setShowShiftModal(true);
  }, []);

  const handleShiftSubmit = useCallback(async () => {
    const amount = parseFloat(cashAmount);
    if (isNaN(amount) || amount < 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid cash amount.');
      return;
    }

    setIsProcessingShift(true);
    try {
      if (shiftModalMode === 'open') {
        await openShift(user?.username || 'Unknown', user?.id || 'unknown', amount);
        Alert.alert('Shift Opened', `Shift started with ${formatMoney(amount, currency.code)} opening cash.`);
      } else {
        const closedShift = await closeShift(amount);
        const report = await generateReport(orders, closedShift);
        setCurrentReport(report);
        setShowReportModal(true);
        Alert.alert('Shift Closed', 'Daily report generated. You can now print it.');
      }
      setShowShiftModal(false);
      setCashAmount('');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to process shift');
    } finally {
      setIsProcessingShift(false);
    }
  }, [cashAmount, shiftModalMode, openShift, closeShift, generateReport, orders, user, currency.code]);

  const handleGenerateReport = useCallback(async () => {
    try {
      const report = currentShift
        ? await generateReport(orders)
        : await generateReport(orders, {
            id: 'daily-summary',
            cashierId: '',
            cashierName: user?.username || 'All',
            startTime: new Date(0),
            endTime: new Date(Date.now() + 86_400_000),
            openingCash: 0,
            closingCash: null,
            status: 'closed',
          });
      setCurrentReport(report);
      setShowReportModal(true);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to generate report');
    }
  }, [currentShift, generateReport, orders, user?.username]);

  const handlePrintReport = useCallback(async () => {
    if (!currentReport) return;
    const printerService = PrinterServiceFactory.getInstance();
    if (!printerService.isConnectedToPrinter()) {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.print();
        return;
      }
      Alert.alert('No Printer', 'No printer connected. Please connect a printer in Settings → Printer.');
      return;
    }
    try {
      const lines = getReportLines(currentReport);
      // Build a minimal ReceiptData from the report lines as plain text
      const receiptData = {
        orderId: `REPORT-${currentReport.date.toISOString().slice(0, 10)}`,
        items: lines.map(line => ({ name: line, quantity: 1, price: 0 })),
        subtotal: currentReport.summary.netSales,
        tax: currentReport.summary.totalTax,
        total: currentReport.summary.totalSales,
        paymentMethod: 'Report',
        date: currentReport.date,
        cashierName: currentReport.shift.cashierName,
        currencySymbol: currency.symbol,
      };
      const success = await printerService.printReceipt(receiptData);
      if (!success) Alert.alert('Print Failed', 'Could not print the report.');
    } catch (err) {
      logger.error({ message: 'Failed to print report' }, err instanceof Error ? err : new Error(String(err)));
      Alert.alert('Print Error', err instanceof Error ? err.message : 'Failed to print report.');
    }
  }, [currentReport, getReportLines, currency.symbol, logger]);

  // ============ Render ============

  const renderOrderItem = ({ item: order }: { item: LocalOrder }) => (
    <OrderHistoryListItem
      order={order}
      isSyncing={syncingOrderId === order.id}
      isAdmin={isAdmin}
      onResync={handleResyncOrder}
      onDelete={handleDeleteOrder}
      onPrintReceipt={handlePrintReceipt}
      onExchange={handleExchange}
      onRefund={handleRefund}
    />
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <MaterialIcons name="receipt-long" size={64} color={lightColors.textSecondary} />
      <Text style={styles.emptyTitle}>No Orders Found</Text>
      <Text style={styles.emptySubtitle}>
        {isCashier ? 'Your orders for today will appear here' : `No orders for ${formatDate(getOffset(dayOffset))}`}
      </Text>
    </View>
  );

  const [syncQueueStatus, setSyncQueueStatus] = React.useState<{ pending: number; failed: number }>({ pending: 0, failed: 0 });

  React.useEffect(() => {
    getSyncQueueStatus().then(setSyncQueueStatus);
  }, [getSyncQueueStatus]);

  return (
    <View style={styles.container}>
      <OrderHistoryHeader
        orderCount={orders.length}
        unsyncedOrdersCount={isOffline ? 0 : unsyncedOrdersCount}
        shiftOpen={!!currentShift}
        isCashier={isCashier}
        isToday={isToday}
        dateLabel={isToday ? 'Today' : formatDate(getOffset(dayOffset))}
        onPreviousDay={handlePreviousDay}
        onNextDay={handleNextDay}
        onOpenShift={handleOpenShift}
        onCloseShift={handleCloseShift}
        onViewReport={handleGenerateReport}
        onAlterations={() => setShowAlterationModal(true)}
        onPromotions={async () => {
          // Editing promotions changes prices for every sale, so a manager signs off first.
          const approved = await requestApproval('discount:manual');
          if (approved) setShowPromotionModal(true);
        }}
      />

      <PromotionEditorModal visible={showPromotionModal} onClose={() => setShowPromotionModal(false)} />

      <AlterationModal visible={showAlterationModal} onClose={() => setShowAlterationModal(false)} orders={orders} />

      {!isOffline && <SyncQueueBanner pending={syncQueueStatus.pending} failed={syncQueueStatus.failed} />}

      <FlashList
        data={orders}
        keyExtractor={item => item.id}
        renderItem={renderOrderItem}
        ListEmptyComponent={renderEmpty}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={orders.length === 0 ? styles.emptyList : undefined}
        showsVerticalScrollIndicator={false}
      />

      <ShiftModal
        visible={showShiftModal}
        mode={shiftModalMode}
        cashAmount={cashAmount}
        isProcessing={isProcessingShift}
        onCashAmountChange={setCashAmount}
        onSubmit={handleShiftSubmit}
        onClose={() => setShowShiftModal(false)}
      />

      <ReportModal visible={showReportModal} report={currentReport} onPrint={handlePrintReport} onClose={() => setShowReportModal(false)} />

      <ReceiptModal
        returnWindowDays={resolveReturnWindowDays(posConfig.values.returnWindowDays)}
        visible={showReceiptModal}
        order={selectedOrder}
        onPrint={gift => void handlePrintReceiptConfirm(gift)}
        onClose={() => setShowReceiptModal(false)}
      />
    </View>
  );
};

export default OrderHistoryScreen;
