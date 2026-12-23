import React from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/authStore';
import { useLeadStore } from '../../store/leadStore';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const StatCard = ({
  icon, label, value, bgColor, iconColor, onPress, suffix,
}: {
  icon: string;
  label: string;
  value: number;
  bgColor: string;
  iconColor: string;
  onPress?: () => void;
  suffix?: string;
}) => (
  <TouchableOpacity
    style={[styles.statCard, { backgroundColor: bgColor }]}
    onPress={onPress}
    activeOpacity={onPress ? 0.7 : 1}
  >
    <Ionicons name={icon as any} size={22} color={iconColor} />
    <Text style={styles.statValue}>{value}{suffix || ''}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </TouchableOpacity>
);

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { user } = useAuthStore();
  const {
    stats,
    fetchDashboardStats,
    followUps,
    fetchTodayFollowUps,
  } = useLeadStore();
  const [refreshing, setRefreshing] = React.useState(false);

  // Skip the refetch when the tab is re-focused within 45s; pull-to-refresh forces it.
  const lastLoad = React.useRef(0);
  useFocusEffect(
    React.useCallback(() => {
      if (Date.now() - lastLoad.current < 45_000) return;
      lastLoad.current = Date.now();
      fetchDashboardStats();
      fetchTodayFollowUps();
    }, [])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    lastLoad.current = Date.now();
    await Promise.all([fetchDashboardStats(), fetchTodayFollowUps()]);
    setRefreshing(false);
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  const goToTodayLeads = () => {
    navigation.navigate('Leads');
  };

  const goToPendingLeads = () => {
    navigation.navigate('PreviousPendingLeads');
  };


  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 80 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>
              {getGreeting()}, {user?.name?.split(' ')[0]}
            </Text>
            <Text style={styles.subGreeting}>Here's your work for today</Text>
          </View>
        </View>

        {/* ── PRIMARY: Today's Leads + Previous Pending ── */}
        <View style={styles.primarySection}>
          <Text style={styles.sectionTitle}>Active Work</Text>

          <View style={styles.primaryRow}>
            {/* Today's Leads */}
            <TouchableOpacity
              style={[styles.primaryCard, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
              onPress={goToTodayLeads}
              activeOpacity={0.8}
            >
              <View style={styles.primaryCardIcon}>
                <Ionicons name="today" size={28} color={colors.primary} />
              </View>
              <Text style={[styles.primaryCardValue, { color: colors.primary }]}>
                {stats.todayLeadsCount}
              </Text>
              <Text style={styles.primaryCardLabel}>Today's Leads</Text>
              <View style={styles.goArrow}>
                <Ionicons name="arrow-forward" size={14} color={colors.primary} />
              </View>
            </TouchableOpacity>

            {/* Previous Pending Leads */}
            <TouchableOpacity
              style={[styles.primaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={goToPendingLeads}
              activeOpacity={0.8}
            >
              <View style={[styles.primaryCardIcon, { backgroundColor: colors.borderLight }]}>
                <Ionicons name="hourglass" size={28} color={colors.textSecondary} />
              </View>
              <Text style={[styles.primaryCardValue, { color: colors.textPrimary }]}>
                {stats.previousPendingCount}
              </Text>
              <Text style={styles.primaryCardLabel}>Previous Pending</Text>
              <View style={[styles.goArrow, { borderColor: colors.border }]}>
                <Ionicons name="arrow-forward" size={14} color={colors.textSecondary} />
              </View>
            </TouchableOpacity>
          </View>

        </View>

        {/* ── Status breakdown ── */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="bar-chart" size={18} color={colors.primary} />
            <Text style={styles.cardTitle}>My Lead Status</Text>
          </View>

          <View style={styles.statsRow}>
            <StatCard
              icon="flame"
              label="Interested"
              value={stats.interested}
              bgColor={colors.primaryLight}
              iconColor={colors.primaryDark}
            />
            <StatCard
              icon="partly-sunny"
              label="Contacted"
              value={stats.contacted}
              bgColor={colors.primaryLight}
              iconColor={colors.primaryDark}
            />
            <StatCard
              icon="snow"
              label="Not Interested"
              value={stats.notInterested}
              bgColor={colors.primaryLight}
              iconColor={colors.primaryDark}
            />
          </View>
          <View style={[styles.statsRow, { marginTop: spacing.sm }]}>
            <StatCard
              icon="calendar-clear"
              label="Follow Ups"
              value={stats.todayFollowUps}
              bgColor={colors.primaryLight}
              iconColor={colors.primaryDark}
              onPress={() => {}}
            />
            <StatCard
              icon="trending-up"
              label="Monthly Conversion"
              value={stats.conversionRate}
              suffix="%"
              bgColor={colors.primaryLight}
              iconColor={colors.primaryDark}
            />
            <StatCard
              icon="calendar-number"
              label="Monthly  Leads"
              value={stats.monthLeadsCount}
              bgColor={colors.primaryLight}
              iconColor={colors.primaryDark}
            />
          </View>
        </View>



        {/* ── Today's Follow-ups ── */}
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Ionicons name="time" size={18} color={colors.primary} />
            <Text style={styles.cardTitle}>Today's Follow-ups</Text>
            {stats.todayFollowUps > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{stats.todayFollowUps}</Text>
              </View>
            )}
          </View>

          {followUps.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={40} color={colors.textLight} />
              <Text style={styles.emptyText}>No follow-ups today</Text>
            </View>
          ) : (
            <View style={styles.followUpList}>
              {followUps.map((fu: any, index: number) => (
                <TouchableOpacity
                  key={fu._id || `${fu.lead?._id}-${fu.time}-${index}`}
                  style={styles.followUpItem}
                  onPress={() => navigation.navigate('LeadDetail', { leadId: fu.lead?._id })}
                >
                  <View style={styles.followUpLeft}>
                    <View style={styles.timeCircle}>
                      <Ionicons name="time" size={16} color={colors.primary} />
                    </View>
                    <View>
                      <Text style={styles.followUpName}>
                        {fu.lead?.name || 'Unknown'}
                      </Text>
                      <Text style={styles.followUpTime}>{fu.time}</Text>
                    </View>
                  </View>
                  {fu.notes ? (
                    <Text style={styles.followUpNote} numberOfLines={1}>
                      {fu.notes}
                    </Text>
                  ) : null}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.base,
    paddingBottom: spacing.lg,
  },
  greeting: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.textPrimary,
  },
  subGreeting: {
    fontSize: typography.sm,
    color: colors.textSecondary,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: typography.md,
    fontWeight: typography.bold,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  primarySection: {
    paddingHorizontal: spacing.base,
    marginBottom: spacing.lg,
  },
  primaryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  primaryCard: {
    flex: 1,
    borderRadius: 16,
    padding: spacing.md,
    alignItems: 'center',
    borderWidth: 1.5,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    position: 'relative',
    minHeight: 120,
    justifyContent: 'center',
  },
  primaryCardIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  primaryCardValue: {
    fontSize: 32,
    fontWeight: '800',
    lineHeight: 38,
  },
  primaryCardLabel: {
    fontSize: typography.xs,
    color: colors.textSecondary,
    fontWeight: typography.medium,
    textAlign: 'center',
    marginTop: 2,
  },
  goArrow: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },

  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statCard: {
    flex: 1,
    borderRadius: 14,
    padding: spacing.sm,
    alignItems: 'center',
    gap: 4,
    minHeight: 80,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
  },
  statValue: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.textPrimary,
  },
  statLabel: {
    fontSize: typography.xs,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.white,
    marginHorizontal: spacing.base,
    marginVertical: spacing.sm,
    borderRadius: 16,
    padding: spacing.base,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  cardTitle: {
    fontSize: typography.md,
    fontWeight: typography.semiBold,
    color: colors.textPrimary,
    flex: 1,
  },
  badge: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 20,
  },
  badgeText: {
    fontSize: typography.xs,
    color: colors.white,
    fontWeight: typography.bold,
  },
  conversionNote: {
    fontSize: typography.xs,
    color: colors.textLight,
    textAlign: 'right',
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  followUpList: { gap: spacing.sm },
  followUpItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.background,
    padding: spacing.md,
    borderRadius: 12,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
  },
  followUpLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  timeCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  followUpName: {
    fontSize: typography.sm,
    fontWeight: typography.semiBold,
    color: colors.textPrimary,
  },
  followUpTime: { fontSize: typography.xs, color: colors.primary },
  followUpNote: {
    fontSize: typography.xs,
    color: colors.textSecondary,
    maxWidth: 100,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },
  emptyText: {
    fontSize: typography.sm,
    color: colors.textSecondary,
  },
});