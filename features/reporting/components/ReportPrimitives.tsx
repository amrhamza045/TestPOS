import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import type { TextStyle, ViewStyle } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTheme } from '../../../shared/contexts/ThemeProvider';
import { useResponsive } from '../../../shared/hooks/useResponsive';
import { borderRadius, elevation, spacing, typography } from '../../../shared/utils/theme';

export type KpiTone = 'default' | 'primary' | 'success' | 'warning' | 'error';

interface ReportCardProps {
  children: React.ReactNode;
  style?: ViewStyle;
}

export const ReportCard: React.FC<ReportCardProps> = ({ children, style }) => {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
};

interface ReportSectionHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ComponentProps<typeof MaterialIcons>['name'];
  rightSlot?: React.ReactNode;
}

export const ReportSectionHeader: React.FC<ReportSectionHeaderProps> = ({ title, subtitle, icon, rightSlot }) => {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionTitleGroup}>
        {icon && <MaterialIcons name={icon} size={18} color={colors.primary} style={styles.sectionIcon} />}
        <View style={styles.sectionTextWrap}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>{subtitle}</Text> : null}
        </View>
      </View>
      {rightSlot ? <View>{rightSlot}</View> : null}
    </View>
  );
};

interface ReportKpiCardProps {
  label: string;
  value: string;
  subtitle?: string;
  deltaPct?: number | null;
  inverseDelta?: boolean;
  tone?: KpiTone;
  columns: number;
}

export const ReportKpiCard: React.FC<ReportKpiCardProps> = ({
  label,
  value,
  subtitle,
  deltaPct,
  inverseDelta = false,
  tone = 'default',
  columns,
}) => {
  const { colors } = useTheme();

  let valueColor = colors.textPrimary;
  if (tone === 'primary') valueColor = colors.primary;
  else if (tone === 'success') valueColor = colors.success;
  else if (tone === 'warning') valueColor = colors.warningText;
  else if (tone === 'error') valueColor = colors.error;

  const hasDelta = typeof deltaPct === 'number' && Number.isFinite(deltaPct);
  const isPositiveMove = hasDelta ? (inverseDelta ? deltaPct <= 0 : deltaPct >= 0) : true;
  const deltaBg = isPositiveMove ? colors.successBackground : colors.errorBackground;
  const deltaFg = isPositiveMove ? colors.successText : colors.error;
  const deltaPrefix = hasDelta && deltaPct > 0 ? '+' : '';
  const widthPct = columns >= 4 ? '23.5%' : columns === 3 ? '31.5%' : '48%';

  return (
    <View
      style={[
        styles.kpiCard,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          minWidth: widthPct,
          flexBasis: widthPct,
        },
      ]}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <Text style={[styles.kpiLabel, { color: colors.textSecondary }]} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.kpiValue, { color: valueColor }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {(subtitle || hasDelta) && (
        <View style={styles.kpiFooter}>
          {hasDelta && (
            <View style={[styles.deltaBadge, { backgroundColor: deltaBg }]}>
              <MaterialIcons name={deltaPct >= 0 ? 'arrow-upward' : 'arrow-downward'} size={12} color={deltaFg} />
              <Text style={[styles.deltaText, { color: deltaFg }]}>{`${deltaPrefix}${deltaPct}%`}</Text>
            </View>
          )}
          {subtitle ? (
            <Text style={[styles.kpiSubtitle, { color: colors.textHint }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      )}
    </View>
  );
};

interface ReportKpiGridProps {
  children: React.ReactNode;
}

export const ReportKpiGrid: React.FC<ReportKpiGridProps> = ({ children }) => {
  return <View style={styles.kpiGrid}>{children}</View>;
};

export const useReportKpiColumns = (): number => {
  const { isWide, isDesktop, isTablet } = useResponsive();
  if (isWide || isDesktop) return 4;
  if (isTablet) return 3;
  return 2;
};

interface ReportEmptyStateProps {
  icon?: React.ComponentProps<typeof MaterialIcons>['name'];
  title: string;
  message: string;
}

export const ReportEmptyState: React.FC<ReportEmptyStateProps> = ({ icon = 'assessment', title, message }) => {
  const { colors } = useTheme();
  return (
    <View style={[styles.emptyState, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <MaterialIcons name={icon} size={36} color={colors.textHint} />
      <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>{title}</Text>
      <Text style={[styles.emptyMessage, { color: colors.textSecondary }]}>{message}</Text>
    </View>
  );
};

interface ReportNoticeBannerProps {
  message: string;
  tone?: 'info' | 'warning' | 'error';
}

export const ReportNoticeBanner: React.FC<ReportNoticeBannerProps> = ({ message, tone = 'info' }) => {
  const { colors } = useTheme();
  const bg = tone === 'error' ? colors.errorBackground : tone === 'warning' ? colors.warningBackground : colors.hover;
  const fg = tone === 'error' ? colors.error : tone === 'warning' ? colors.warningText : colors.primaryDark;
  const icon = tone === 'error' ? 'error-outline' : tone === 'warning' ? 'warning-amber' : 'info-outline';

  return (
    <View style={[styles.noticeBanner, { backgroundColor: bg, borderColor: fg }]} accessibilityRole="alert">
      <MaterialIcons name={icon} size={18} color={fg} />
      <Text style={[styles.noticeText, { color: fg }]}>{message}</Text>
    </View>
  );
};

interface ReportLoadingBarProps {
  label: string;
}

export const ReportLoadingBar: React.FC<ReportLoadingBarProps> = ({ label }) => {
  const { colors } = useTheme();
  return (
    <View style={styles.loadingBar}>
      <ActivityIndicator size="small" color={colors.primary} />
      <Text style={[styles.loadingText, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
};

const weightMedium = typography.fontWeight.medium as TextStyle['fontWeight'];
const weightSemiBold = typography.fontWeight.semiBold as TextStyle['fontWeight'];
const weightBold = typography.fontWeight.bold as TextStyle['fontWeight'];

const styles = StyleSheet.create({
  card: {
    borderRadius: borderRadius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    ...elevation.low,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  sectionIcon: {
    marginRight: spacing.xs,
  },
  sectionTextWrap: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: typography.fontSize.md,
    fontWeight: weightBold,
  },
  sectionSubtitle: {
    fontSize: typography.fontSize.xs,
    marginTop: spacing.xs / 2,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  kpiCard: {
    flexGrow: 1,
    borderRadius: borderRadius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    ...elevation.low,
  },
  kpiLabel: {
    fontSize: typography.fontSize.xs,
    fontWeight: weightMedium,
  },
  kpiValue: {
    fontSize: typography.fontSize.xl,
    fontWeight: weightBold,
    marginTop: spacing.xs,
  },
  kpiFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  deltaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: borderRadius.round,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs / 2,
  },
  deltaText: {
    fontSize: typography.fontSize.xs,
    fontWeight: weightSemiBold,
    marginLeft: spacing.xs / 2,
  },
  kpiSubtitle: {
    fontSize: typography.fontSize.xs,
    flexShrink: 1,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    borderRadius: borderRadius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
  },
  emptyTitle: {
    fontSize: typography.fontSize.md,
    fontWeight: weightSemiBold,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  emptyMessage: {
    fontSize: typography.fontSize.sm,
    textAlign: 'center',
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    borderLeftWidth: spacing.xs,
  },
  noticeText: {
    flex: 1,
    fontSize: typography.fontSize.xs,
    fontWeight: weightMedium,
  },
  loadingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  loadingText: {
    fontSize: typography.fontSize.xs,
  },
});
