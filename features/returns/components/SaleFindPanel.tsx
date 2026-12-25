import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { lightColors, spacing, borderRadius } from '../../../shared/utils/theme';
import { Button } from '../../../shared/components/Button';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { useDateTimeFormat } from '../../../shared/hooks/useDateTimeFormat';
import { formatMoney } from '../../../shared/utils/money';
import { getOrderRepository } from '../../orders-sync/repositories/OrderRepository';
import type { OrderRow } from '../../orders-sync/repositories/OrderRepository';
import { parseSaleQuery } from '../domain/saleQuery';
import { findSales, orderNumberOf, sqliteSaleLookupSource } from '../services/SaleLookupService';

interface SaleFindPanelProps {
  currencyCode: string;
  onSelect: (orderId: string) => void;
}

const AUTOCOMPLETE_DEBOUNCE_MS = 200;

/**
 * Find a sale by receipt barcode / order number (partial match), phone,
 * or date (DD-MM-YYYY, DD/MM/YYYY, or YYYY-MM-DD) with live autocomplete.
 */
export const SaleFindPanel: React.FC<SaleFindPanelProps> = ({ currencyCode, onSelect }) => {
  const { t } = useTranslate();
  const { formatDateTime } = useDateTimeFormat();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<OrderRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const requestIdRef = useRef(0);

  const search = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      setResults(null);
      return;
    }
    const requestId = ++requestIdRef.current;
    setBusy(true);
    try {
      const found = await findSales(parseSaleQuery(trimmed), sqliteSaleLookupSource(getOrderRepository()));
      if (requestId === requestIdRef.current) {
        setResults(found);
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setBusy(false);
      }
    }
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      return undefined;
    }
    const timer = setTimeout(() => {
      void search(trimmed);
    }, AUTOCOMPLETE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, search]);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t('returns.find.title')}</Text>
      <View style={styles.searchRow}>
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          placeholder={t('returns.find.placeholder')}
          accessibilityLabel={t('returns.find.title')}
          onSubmitEditing={() => void search(query)}
          returnKeyType="search"
        />
        <Button
          title={t('returns.find.search')}
          variant="secondary"
          onPress={() => void search(query)}
          disabled={busy || query.trim() === ''}
        />
      </View>
      {results !== null && results.length === 0 && <Text style={styles.empty}>{t('returns.find.empty')}</Text>}
      {results?.map(order => (
        <TouchableOpacity key={order.id} style={styles.result} onPress={() => onSelect(order.id)} accessibilityRole="button">
          <Text style={styles.resultTitle}>
            #{orderNumberOf(order.id)} · {formatMoney(order.total, currencyCode)}
          </Text>
          <Text style={styles.resultMeta}>
            {formatDateTime(order.created_at)} · {order.status}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { padding: spacing.md, gap: spacing.xs },
  title: { fontSize: 14, fontWeight: '700', color: lightColors.textPrimary },
  searchRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: lightColors.divider,
    borderRadius: borderRadius.sm,
    padding: spacing.sm,
    color: lightColors.textPrimary,
  },
  empty: { fontSize: 13, color: lightColors.textSecondary, paddingVertical: spacing.xs },
  result: {
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: lightColors.divider,
    borderRadius: borderRadius.sm,
    backgroundColor: lightColors.surface,
  },
  resultTitle: { fontSize: 14, fontWeight: '600', color: lightColors.textPrimary },
  resultMeta: { fontSize: 12, color: lightColors.textSecondary },
});
