import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { lightColors, spacing, borderRadius } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import type { ReturnLineInput } from '../services/exchange/ExchangeService';

interface ExchangeRestockChooserProps {
  returnItems: ReturnLineInput[];
  onChange: (index: number, restock: boolean) => void;
}

/**
 * Every returned line needs an explicit "saleable" or "damaged" choice before the exchange can
 * complete. Nothing is pre-selected, so stock is never returned by accident.
 */
export const ExchangeRestockChooser: React.FC<ExchangeRestockChooserProps> = ({ returnItems, onChange }) => {
  const { t } = useTranslate();
  if (returnItems.length === 0) return null;
  return (
    <View style={styles.container}>
      {returnItems.map((line, index) => (
        <View key={`${line.orderItemId}-${index}`} style={styles.row}>
          <Text style={styles.name} numberOfLines={1}>
            {line.productName} × {line.quantity}
          </Text>
          <View style={styles.choices}>
            {([true, false] as const).map(value => {
              const selected = line.restock === value;
              return (
                <TouchableOpacity
                  key={String(value)}
                  onPress={() => onChange(index, value)}
                  style={[styles.choice, selected && styles.choiceSelected]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
                    {value ? t('returns.restock.saleable') : t('returns.restock.damaged')}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { padding: spacing.md, gap: spacing.sm },
  row: { gap: spacing.xs },
  name: { fontSize: 14, fontWeight: '600', color: lightColors.textPrimary },
  choices: { flexDirection: 'row', gap: spacing.sm },
  choice: {
    flex: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: lightColors.divider,
    alignItems: 'center',
  },
  choiceSelected: { backgroundColor: lightColors.primary, borderColor: lightColors.primary },
  choiceText: { fontSize: 12, color: lightColors.textPrimary, textAlign: 'center' },
  choiceTextSelected: { color: lightColors.surface, fontWeight: '600' },
});
