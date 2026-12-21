import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { TextStyle } from 'react-native';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { borderRadius, spacing, typography } from '../../../shared/utils/theme';

export interface HorizontalBarItem {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  subtitle?: string;
  percent?: number;
  tone?: 'primary' | 'secondary' | 'success' | 'warning' | 'error';
}

interface HorizontalBarChartProps {
  items: HorizontalBarItem[];
  emptyLabel: string;
}

export const HorizontalBarChart: React.FC<HorizontalBarChartProps> = ({ items, emptyLabel }) => {
  const { colors } = useTheme();
  if (items.length === 0) {
    return <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{emptyLabel}</Text>;
  }

  const maxValue = Math.max(...items.map(i => Math.max(0, i.value)), 0);

  return (
    <View style={styles.barList}>
      {items.map(item => {
        const ratio = maxValue > 0 ? Math.max(0, Math.min(1, item.value / maxValue)) : 0;
        const barColor =
          item.tone === 'success'
            ? colors.success
            : item.tone === 'warning'
              ? colors.warning
              : item.tone === 'error'
                ? colors.error
                : item.tone === 'secondary'
                  ? colors.secondary
                  : colors.primary;

        return (
          <View key={item.id} style={styles.hBarRow} accessible accessibilityLabel={`${item.label}: ${item.displayValue}`}>
            <View style={styles.hBarHeader}>
              <Text style={[styles.hBarLabel, { color: colors.textPrimary }]} numberOfLines={1}>
                {item.label}
              </Text>
              <View style={styles.hBarValues}>
                <Text style={[styles.hBarValue, { color: colors.textPrimary }]}>{item.displayValue}</Text>
                {typeof item.percent === 'number' && (
                  <Text style={[styles.hBarPercent, { color: colors.textSecondary }]}>{`${item.percent}%`}</Text>
                )}
              </View>
            </View>
            <View style={[styles.hBarTrack, { backgroundColor: colors.background }]}>
              <View style={[styles.hBarFill, { width: `${ratio * 100}%`, backgroundColor: barColor }]} />
            </View>
            {item.subtitle ? <Text style={[styles.hBarSubtitle, { color: colors.textHint }]}>{item.subtitle}</Text> : null}
          </View>
        );
      })}
    </View>
  );
};

export interface TrendBucketItem {
  label: string;
  value: number;
  count: number;
}

interface VerticalTrendChartProps {
  items: TrendBucketItem[];
  formatValue: (value: number) => string;
  emptyLabel: string;
  peakLabel?: string;
}

export const VerticalTrendChart: React.FC<VerticalTrendChartProps> = ({ items, formatValue, emptyLabel, peakLabel }) => {
  const { colors } = useTheme();
  const maxValue = Math.max(...items.map(i => Math.max(0, i.value)), 0);

  if (items.length === 0 || maxValue === 0) {
    return <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{emptyLabel}</Text>;
  }

  let peakIndex = 0;
  for (let i = 1; i < items.length; i++) {
    if (items[i].value > items[peakIndex].value) {
      peakIndex = i;
    }
  }
  const peakItem = items[peakIndex];
  const chartHeight = spacing.xxl * 2 + spacing.lg;

  return (
    <View>
      <View style={styles.trendSummaryRow}>
        <Text style={[styles.axisText, { color: colors.textHint }]}>{formatValue(maxValue)}</Text>
        {peakLabel && (
          <Text style={[styles.peakBadgeText, { color: colors.primaryDark }]}>
            {`${peakLabel}: ${peakItem.label} (${formatValue(peakItem.value)})`}
          </Text>
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={items.length > 10} contentContainerStyle={styles.trendScroll}>
        <View style={[styles.trendGrid, { height: chartHeight, borderBottomColor: colors.border }]}>
          {items.map((item, idx) => {
            const pct = maxValue > 0 ? Math.max(0, item.value / maxValue) : 0;
            const barHeight = item.value > 0 ? Math.max(spacing.xs, Math.round(pct * (chartHeight - spacing.lg))) : 0;
            const isPeak = idx === peakIndex && item.value > 0;
            const shortLabel = item.label.length === 10 ? item.label.slice(5) : item.label.slice(0, 2);

            return (
              <View
                key={item.label}
                style={styles.trendColumn}
                accessible
                accessibilityLabel={`${item.label}: ${formatValue(item.value)}, ${item.count}`}
              >
                <View style={styles.trendBarSlot}>
                  {barHeight > 0 ? (
                    <View
                      style={[
                        styles.trendBar,
                        {
                          height: barHeight,
                          backgroundColor: isPeak ? colors.primaryDark : colors.primary,
                        },
                      ]}
                    />
                  ) : (
                    <View style={[styles.trendZeroTick, { backgroundColor: colors.border }]} />
                  )}
                </View>
                <Text style={[styles.trendTickLabel, { color: isPeak ? colors.textPrimary : colors.textHint }]} numberOfLines={1}>
                  {shortLabel}
                </Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
};

export interface StackedShareSegment {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  percent: number;
}

interface StackedShareBarProps {
  segments: StackedShareSegment[];
  emptyLabel: string;
}

export const StackedShareBar: React.FC<StackedShareBarProps> = ({ segments, emptyLabel }) => {
  const { colors } = useTheme();
  const visible = segments.filter(s => s.value > 0);
  if (visible.length === 0) {
    return <Text style={[styles.emptyText, { color: colors.textSecondary }]}>{emptyLabel}</Text>;
  }

  const palette = [colors.primary, colors.success, colors.secondary, colors.info, colors.primaryDark, colors.warning, colors.error];
  const total = visible.reduce((sum, s) => sum + s.value, 0);

  return (
    <View style={styles.stackedWrap}>
      <View style={[styles.stackedTrack, { backgroundColor: colors.background }]}>
        {visible.map((seg, idx) => (
          <View
            key={seg.id}
            style={{
              flex: total > 0 ? seg.value / total : 1,
              backgroundColor: palette[idx % palette.length],
              height: '100%',
            }}
          />
        ))}
      </View>
      <View style={styles.legendWrap}>
        {visible.map((seg, idx) => (
          <View key={seg.id} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: palette[idx % palette.length] }]} />
            <Text style={[styles.legendLabel, { color: colors.textPrimary }]} numberOfLines={1}>
              {seg.label}
            </Text>
            <Text style={[styles.legendValue, { color: colors.textSecondary }]}>{`${seg.displayValue} (${seg.percent}%)`}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const weightMedium = typography.fontWeight.medium as TextStyle['fontWeight'];
const weightSemiBold = typography.fontWeight.semiBold as TextStyle['fontWeight'];

const styles = StyleSheet.create({
  emptyText: {
    fontSize: typography.fontSize.sm,
    paddingVertical: spacing.sm,
  },
  barList: {
    gap: spacing.sm,
  },
  hBarRow: {
    gap: spacing.xs / 2,
  },
  hBarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  hBarLabel: {
    flex: 1,
    fontSize: typography.fontSize.sm,
    fontWeight: weightMedium,
  },
  hBarValues: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  hBarValue: {
    fontSize: typography.fontSize.sm,
    fontWeight: weightSemiBold,
  },
  hBarPercent: {
    fontSize: typography.fontSize.xs,
  },
  hBarTrack: {
    height: spacing.sm,
    borderRadius: borderRadius.round,
    overflow: 'hidden',
  },
  hBarFill: {
    height: '100%',
    borderRadius: borderRadius.round,
  },
  hBarSubtitle: {
    fontSize: typography.fontSize.xs,
  },
  trendSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  axisText: {
    fontSize: typography.fontSize.xs,
  },
  peakBadgeText: {
    fontSize: typography.fontSize.xs,
    fontWeight: weightSemiBold,
  },
  trendScroll: {
    flexGrow: 1,
  },
  trendGrid: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    flexGrow: 1,
    gap: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: spacing.xs,
  },
  trendColumn: {
    flex: 1,
    minWidth: spacing.lg,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
  },
  trendBarSlot: {
    flex: 1,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  trendBar: {
    width: '72%',
    borderTopLeftRadius: borderRadius.sm,
    borderTopRightRadius: borderRadius.sm,
  },
  trendZeroTick: {
    width: '60%',
    height: spacing.xs / 2,
    borderRadius: borderRadius.xs,
  },
  trendTickLabel: {
    fontSize: typography.fontSize.xs,
    marginTop: spacing.xs / 2,
  },
  stackedWrap: {
    gap: spacing.sm,
  },
  stackedTrack: {
    flexDirection: 'row',
    height: spacing.md,
    borderRadius: borderRadius.round,
    overflow: 'hidden',
  },
  legendWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  legendDot: {
    width: spacing.sm,
    height: spacing.sm,
    borderRadius: borderRadius.round,
  },
  legendLabel: {
    fontSize: typography.fontSize.xs,
    fontWeight: weightMedium,
  },
  legendValue: {
    fontSize: typography.fontSize.xs,
  },
});
