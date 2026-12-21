/**
 * Searchable vendor selection modal (replaces Alert.alert pickers which break on Web/Electron).
 */

import React, { useMemo, useState } from 'react';
import { Modal, View, Text, TextInput, FlatList, TouchableOpacity, StyleSheet } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { spacing, borderRadius, typography, elevation } from '../../../shared/utils/theme';
import type { VendorRow } from '../repositories/ProcurementRepository';

interface VendorPickerModalProps {
  visible: boolean;
  vendors: ReadonlyArray<VendorRow>;
  selectedVendorId: string | null;
  allowNone?: boolean;
  onSelect: (vendorId: string | null) => void;
  onClose: () => void;
}

export const VendorPickerModal: React.FC<VendorPickerModalProps> = ({
  visible,
  vendors,
  selectedVendorId,
  allowNone = true,
  onSelect,
  onClose,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslate();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter(
      v =>
        v.name.toLowerCase().includes(q) ||
        (v.contact_name?.toLowerCase().includes(q) ?? false) ||
        (v.email?.toLowerCase().includes(q) ?? false) ||
        (v.phone?.toLowerCase().includes(q) ?? false)
    );
  }, [vendors, search]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        backdrop: {
          flex: 1,
          backgroundColor: colors.overlay,
          justifyContent: 'center',
          alignItems: 'center',
          padding: spacing.md,
        },
        sheet: {
          width: '100%',
          maxWidth: 480,
          maxHeight: '80%',
          backgroundColor: colors.surface,
          borderRadius: borderRadius.lg,
          overflow: 'hidden',
          ...elevation.high,
        },
        header: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: spacing.md,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        title: {
          fontSize: typography.fontSize.lg,
          fontWeight: '700',
          color: colors.textPrimary,
        },
        searchWrap: {
          flexDirection: 'row',
          alignItems: 'center',
          margin: spacing.md,
          paddingHorizontal: spacing.sm,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: borderRadius.md,
          backgroundColor: colors.inputBackground,
        },
        searchInput: {
          flex: 1,
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.xs,
          fontSize: typography.fontSize.md,
          color: colors.textPrimary,
        },
        row: {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.md,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        rowActive: {
          backgroundColor: colors.primaryLight,
        },
        rowText: {
          flex: 1,
        },
        rowTitle: {
          fontSize: typography.fontSize.md,
          fontWeight: '600',
          color: colors.textPrimary,
        },
        rowMeta: {
          fontSize: typography.fontSize.xs,
          color: colors.textSecondary,
          marginTop: spacing.xs / 2,
        },
        empty: {
          padding: spacing.xl,
          alignItems: 'center',
        },
        emptyText: {
          fontSize: typography.fontSize.sm,
          color: colors.textSecondary,
        },
      }),
    [colors]
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('purchases.vendors.selectVendor')}</Text>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={t('purchases.common.close')}>
              <MaterialIcons name="close" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
          <View style={styles.searchWrap}>
            <MaterialIcons name="search" size={20} color={colors.textSecondary} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder={t('purchases.vendors.searchPlaceholder')}
              placeholderTextColor={colors.textHint}
            />
          </View>
          {allowNone && (
            <TouchableOpacity
              style={[styles.row, selectedVendorId === null && styles.rowActive]}
              onPress={() => {
                onSelect(null);
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel={t('purchases.vendors.noVendor')}
            >
              <Text style={styles.rowTitle}>{t('purchases.vendors.noVendor')}</Text>
              {selectedVendorId === null && <MaterialIcons name="check" size={20} color={colors.primary} />}
            </TouchableOpacity>
          )}
          <FlatList
            data={filtered}
            keyExtractor={v => v.id}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyText}>{t('purchases.vendors.empty')}</Text>
              </View>
            }
            renderItem={({ item }) => {
              const active = item.id === selectedVendorId;
              return (
                <TouchableOpacity
                  style={[styles.row, active && styles.rowActive]}
                  onPress={() => {
                    onSelect(item.id);
                    onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={item.name}
                >
                  <View style={styles.rowText}>
                    <Text style={styles.rowTitle}>{item.name}</Text>
                    {item.payment_terms || item.phone ? (
                      <Text style={styles.rowMeta}>{[item.payment_terms, item.phone].filter(Boolean).join(' · ')}</Text>
                    ) : null}
                  </View>
                  {active && <MaterialIcons name="check" size={20} color={colors.primary} />}
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
};
