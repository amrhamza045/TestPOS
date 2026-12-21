import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { TextStyle } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { spacing, typography } from '../../../shared/utils/theme';

export interface TableColumn<TRow> {
  key: string;
  label: string;
  align?: 'left' | 'right';
  flex?: number;
  minWidth?: number;
  render: (row: TRow) => string;
  sortValue?: (row: TRow) => number | string;
}

interface ReportDataTableProps<TRow> {
  columns: TableColumn<TRow>[];
  rows: TRow[];
  getRowKey: (row: TRow) => string;
  emptyLabel: string;
  defaultSortKey?: string;
  defaultSortDesc?: boolean;
  maxRows?: number;
}

export function ReportDataTable<TRow>({
  columns,
  rows,
  getRowKey,
  emptyLabel,
  defaultSortKey,
  defaultSortDesc = true,
  maxRows = 50,
}: ReportDataTableProps<TRow>): React.ReactElement {
  const { colors } = useTheme();
  const [sortKey, setSortKey] = useState<string | null>(defaultSortKey ?? null);
  const [sortDesc, setSortDesc] = useState<boolean>(defaultSortDesc);

  const sortedRows = useMemo(() => {
    const col = sortKey ? columns.find(c => c.key === sortKey) : undefined;
    if (!col?.sortValue) return rows.slice(0, maxRows);
    const getVal = col.sortValue;
    return [...rows]
      .sort((a, b) => {
        const av = getVal(a);
        const bv = getVal(b);
        const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
        return sortDesc ? -cmp : cmp;
      })
      .slice(0, maxRows);
  }, [columns, maxRows, rows, sortDesc, sortKey]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDesc(prev => !prev);
    } else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  if (rows.length === 0) {
    return <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{emptyLabel}</Text>;
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.tableScroll}>
      <View style={styles.table}>
        <View style={[styles.headerRow, { borderBottomColor: colors.border }]}>
          {columns.map(col => {
            const sortable = Boolean(col.sortValue);
            const active = sortKey === col.key;
            const textAlign = col.align === 'right' ? 'right' : 'left';
            const content = (
              <View style={[styles.headerCellInner, col.align === 'right' && styles.alignEnd]}>
                <Text style={[styles.headerText, { color: active ? colors.primary : colors.textSecondary, textAlign }]} numberOfLines={1}>
                  {col.label}
                </Text>
                {sortable && (
                  <MaterialIcons
                    name={active ? (sortDesc ? 'arrow-drop-down' : 'arrow-drop-up') : 'unfold-more'}
                    size={14}
                    color={active ? colors.primary : colors.textHint}
                  />
                )}
              </View>
            );

            return sortable ? (
              <TouchableOpacity
                key={col.key}
                style={[styles.cell, { flex: col.flex ?? 1, minWidth: col.minWidth ?? spacing.xxl * 2 }]}
                onPress={() => handleSort(col.key)}
                accessibilityRole="button"
                accessibilityLabel={col.label}
              >
                {content}
              </TouchableOpacity>
            ) : (
              <View key={col.key} style={[styles.cell, { flex: col.flex ?? 1, minWidth: col.minWidth ?? spacing.xxl * 2 }]}>
                {content}
              </View>
            );
          })}
        </View>

        {sortedRows.map(row => (
          <View key={getRowKey(row)} style={[styles.dataRow, { borderBottomColor: colors.divider }]}>
            {columns.map(col => (
              <View key={col.key} style={[styles.cell, { flex: col.flex ?? 1, minWidth: col.minWidth ?? spacing.xxl * 2 }]}>
                <Text
                  style={[styles.cellText, { color: colors.textPrimary, textAlign: col.align === 'right' ? 'right' : 'left' }]}
                  numberOfLines={1}
                >
                  {col.render(row)}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const weightSemiBold = typography.fontWeight.semiBold as TextStyle['fontWeight'];

const styles = StyleSheet.create({
  tableScroll: {
    flexGrow: 1,
  },
  table: {
    flexGrow: 1,
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    paddingBottom: spacing.xs,
  },
  dataRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  cell: {
    paddingHorizontal: spacing.xs,
    justifyContent: 'center',
  },
  headerCellInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  alignEnd: {
    justifyContent: 'flex-end',
  },
  headerText: {
    fontSize: typography.fontSize.xs,
    fontWeight: weightSemiBold,
  },
  cellText: {
    fontSize: typography.fontSize.sm,
  },
  emptyText: {
    fontSize: typography.fontSize.sm,
    paddingVertical: spacing.sm,
  },
});
