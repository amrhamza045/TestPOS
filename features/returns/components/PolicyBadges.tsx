import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { lightColors, spacing, borderRadius } from '../../../shared/utils/theme';
import { useTranslate } from '../../../shared/hooks/useTranslate';
import type { PolicyBlock } from '../domain/returnPolicy';

/** Badges shown next to a sold line that the return policy blocks. Renders nothing when returnable. */
export const PolicyBadges: React.FC<{ blocks: PolicyBlock[] }> = ({ blocks }) => {
  const { t } = useTranslate();
  if (blocks.length === 0) return null;
  return (
    <View style={styles.row}>
      {blocks.map(block => (
        <View key={block} style={styles.badge} accessibilityRole="text">
          <Text style={styles.text}>{block === 'final_sale' ? t('returns.policy.finalSale') : t('returns.policy.windowExpired')}</Text>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: borderRadius.sm,
    backgroundColor: lightColors.warning,
  },
  text: { fontSize: 11, fontWeight: '600', color: lightColors.surface },
});
