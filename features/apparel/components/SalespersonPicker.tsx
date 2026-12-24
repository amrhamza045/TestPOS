/**
 * Chooses who sold the sale in progress. Separate from the cashier (who takes
 * payment). Only active salespeople are offered.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { lightColors, spacing, typography, borderRadius } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import { salespersonService, SalespersonService } from '../services/SalespersonService';
import type { Salesperson } from '../services/apparelTypes';

export interface SalespersonPickerProps {
  service?: Pick<SalespersonService, 'list' | 'getActiveForSale' | 'setActiveForSale'>;
  onChange?: (person: Salesperson | null) => void;
}

export const SalespersonPicker: React.FC<SalespersonPickerProps> = ({ service = salespersonService, onChange }) => {
  const { t } = useTranslate();
  const [people, setPeople] = useState<Salesperson[]>([]);
  const [selected, setSelected] = useState<Salesperson | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [list, active] = await Promise.all([service.list(), service.getActiveForSale()]);
      if (cancelled) return;
      setPeople(list.filter(p => p.active));
      setSelected(active);
    })();
    return () => {
      cancelled = true;
    };
  }, [service]);

  const choose = useCallback(
    async (person: Salesperson | null) => {
      await service.setActiveForSale(person?.id ?? null);
      setSelected(person);
      onChange?.(person);
    },
    [service, onChange]
  );

  // Stores without salespeople see nothing here.
  if (people.length === 0 && !selected) return null;

  return (
    <View style={styles.container} accessibilityLabel={t('apparel.salesperson.title')}>
      <Text style={styles.title}>{t('apparel.salesperson.title')}</Text>
      {people.length === 0 ? (
        <Text style={styles.empty}>{t('apparel.salesperson.empty')}</Text>
      ) : (
        <View style={styles.options}>
          <Pressable
            onPress={() => choose(null)}
            accessibilityRole="button"
            accessibilityState={{ selected: selected === null }}
            style={[styles.chip, selected === null && styles.chipSelected]}
          >
            <Text style={[styles.chipText, selected === null && styles.chipTextSelected]}>{t('apparel.salesperson.none')}</Text>
          </Pressable>
          {people.map(person => {
            const isSelected = selected?.id === person.id;
            return (
              <Pressable
                key={person.id}
                onPress={() => choose(person)}
                accessibilityRole="button"
                accessibilityLabel={t('apparel.salesperson.choose', { name: person.name })}
                accessibilityState={{ selected: isSelected }}
                style={[styles.chip, isSelected && styles.chipSelected]}
              >
                <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>{person.name}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {selected ? <Text style={styles.selected}>{t('apparel.salesperson.selected', { name: selected.name })}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  title: { fontSize: typography.fontSize.sm, fontWeight: '600', color: lightColors.textPrimary },
  empty: { fontSize: typography.fontSize.sm, color: lightColors.textSecondary },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.round,
    borderWidth: 1,
    borderColor: lightColors.border,
  },
  chipSelected: { backgroundColor: lightColors.primary, borderColor: lightColors.primary },
  chipText: { fontSize: typography.fontSize.sm, color: lightColors.textPrimary },
  chipTextSelected: { color: lightColors.textOnPrimary },
  selected: { fontSize: typography.fontSize.xs, color: lightColors.textSecondary },
});
