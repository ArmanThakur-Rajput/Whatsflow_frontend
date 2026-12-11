import React from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, RefreshControl,
  useWindowDimensions, LayoutAnimation, Platform, UIManager, AccessibilityInfo,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BarChart, LineChart } from 'react-native-gifted-charts';
import { useAuthStore } from '../../store/authStore';
import { useAdminStore } from '../../store/adminStore';
import { usePropertyStore } from '../../store/propertyStore';

import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import axiosInstance from '../../api/axiosInstance';
import Svg, { Path, Circle } from 'react-native-svg';

// Route name of the Properties list screen in your navigator — change if different
const PROPERTIES_ROUTE = 'AdminProperties';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// ── Dashboard palette (matches the new design) ───────────────────────────────
const ui = {
  bg: '#F4F7FD',
  card: '#FFFFFF',
  ink: '#0F1B3D',
  mute: '#566280', // darkened for >= 4.5:1 on tinted surfaces
  line: '#E8EDF7',
  // Brand accent: comes from the app theme so dashboard + tab navigator always match.
  blue: colors.primary,
  cyan: colors.primary,
  blueSoft: colors.primaryLight,
  blueEdge: colors.primaryLight,
  navy: '#1E2A55',
  surface: '#F8FAFE',
};

const RADIUS = 20; // one corner radius for every card

type Tone = { edge: string; tint: string; circle: string; fg: string };
const TONES: Record<'green' | 'purple' | 'blue' | 'amber' | 'red' | 'sky', Tone> = {
  green:  { edge: '#34C38F', tint: '#F2FBF7', circle: '#DDF5EA', fg: '#047857' },
  purple: { edge: '#8B7CF6', tint: '#F6F4FF', circle: '#E6E1FF', fg: '#6D5BD0' },
  blue:   { edge: colors.primary, tint: '#F4FBFD', circle: colors.primaryLight, fg: colors.primaryDark },
  amber:  { edge: '#F5B544', tint: '#FFFAF0', circle: '#FDEBC8', fg: '#92400E' },
  red:    { edge: '#F26B6B', tint: '#FFF4F4', circle: '#FDDCDC', fg: '#DC2626' },
  sky:    { edge: '#38BDF8', tint: '#F0F9FF', circle: '#D8F0FD', fg: '#0369A1' },
};

const STATUS_FULL = ['Interested', 'Contacted', 'Not Interested', 'Pending'];

// Respect the OS "reduce motion" setting
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduceMotion = v; }).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { reduceMotion = v; });
const animate = () => {
  if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
};

// Lucide "user" glyph (inline SVG via react-native-svg)
const UserIcon = ({ size = 24, color = '#000' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
    strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Circle cx="12" cy="7" r="4" />
    <Path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
  </Svg>
);

// ── Stat card ────────────────────────────────────────────────────────────────
const StatCard = ({
  icon, label, value, tone, onPress,
}: {
  icon: string; label: string; value: number; tone: Tone; onPress?: () => void;
}) => (
  <TouchableOpacity
    style={[styles.statCard, { backgroundColor: tone.tint, borderLeftColor: tone.edge }]}
    onPress={onPress}
    disabled={!onPress}
    activeOpacity={0.75}
    accessibilityRole={onPress ? 'button' : undefined}
    accessibilityLabel={`${label} ${value}`}
    accessibilityHint={onPress ? 'Opens details' : undefined}
  >
    <View style={[styles.statIconWrap, { backgroundColor: tone.circle }]}>
      <Ionicons name={icon as any} size={20} color={tone.fg} />
    </View>
    <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    <View style={styles.statFooter}>
      <Text style={styles.statLabel} numberOfLines={2}>{label}</Text>
      {onPress ? (
        <View style={[styles.statChevron, { backgroundColor: tone.circle }]}>
          <Ionicons name="chevron-forward" size={12} color={tone.fg} />
        </View>
      ) : null}
    </View>
  </TouchableOpacity>
);

// ── Collapsible row-card (Leads by Status / Trend) ───────────────────────────
const CollapseCard = ({
  icon, title, subtitle, open, onToggle, children,
}: {
  icon: string; title: string; subtitle: string; open: boolean;
  onToggle: () => void; children: React.ReactNode;
}) => (
  <View style={styles.collapseCard}>
    <TouchableOpacity style={styles.collapseHead} onPress={onToggle} activeOpacity={0.8}
      accessibilityRole="button" accessibilityState={{ expanded: open }}
      accessibilityLabel={`${title}. ${subtitle}`}>
      <View style={styles.collapseIcon}>
        <Ionicons name={icon as any} size={20} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.collapseTitle}>{title}</Text>
        <Text style={styles.collapseSub}>{subtitle}</Text>
      </View>
      <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={18} color={ui.mute} />
    </TouchableOpacity>
    {open ? <View style={styles.collapseBody}>{children}</View> : null}
  </View>
);

export default function AdminDashboardScreen() {
  const navigation = useNavigation<any>();
  const { user } = useAuthStore();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const {
    stats, performanceData, monthlyTrend,
    fetchAdminStats, fetchEmployees, fetchPerformanceDashboard, fetchMonthlyTrend,
  } = useAdminStore();
  const { stats: propertyStats, fetchStats: fetchPropertyStats } = usePropertyStore();
  const [refreshing, setRefreshing] = React.useState(false);
  const [propertyReqCount, setPropertyReqCount] = React.useState(0);
  const [selectedBar, setSelectedBar] = React.useState<{ label: string; value: number } | null>(null);
  const [selectedPoint, setSelectedPoint] = React.useState<{ label: string; value: number } | null>(null);
  const [statusOpen, setStatusOpen] = React.useState(true); // key chart visible without a tap
  const [trendOpen, setTrendOpen] = React.useState(false);

  // Card is capped at 480 wide; subtract screen gutter + card padding.
  const CHART_WIDTH = Math.min(width, 480) - spacing.base * 2 - 32 - 24;

  const fetchPropReqCount = React.useCallback(() => {
    axiosInstance.get('/property-requests?status=pending')
      .then((res) => {
        const payload = res.data;
        const rows = Array.isArray(payload) ? payload : (payload?.data ?? payload?.requests ?? payload?.items ?? []);
        setPropertyReqCount(Array.isArray(rows) ? rows.filter((r: any) => String(r.status ?? '').toLowerCase() === 'pending').length : 0);
      })
      .catch(() => setPropertyReqCount(0));
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      fetchAdminStats();
      fetchEmployees();
      fetchPerformanceDashboard();
      fetchMonthlyTrend();
      fetchPropertyStats();
      fetchPropReqCount();
    }, [fetchPropReqCount])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchAdminStats(), fetchEmployees(), fetchPerformanceDashboard(), fetchMonthlyTrend(), fetchPropertyStats()]);
    fetchPropReqCount();
    setRefreshing(false);
  };

  const toggleStatus = () => { animate(); setStatusOpen((v) => !v); };
  const toggleTrend = () => { animate(); setTrendOpen((v) => !v); };

  // ── Bar chart data ───────────────────────────────────────────────────────────
  // Status counts from /admin/stats.
  const labelStyle = { color: ui.mute, fontSize: 11 };
  const statusBarData = [
    { value: stats.interested || 0, label: 'Interested', frontColor: colors.statusInterested, labelTextStyle: labelStyle },
    { value: stats.contacted || 0, label: 'Contacted', frontColor: colors.statusContacted, labelTextStyle: labelStyle },
    { value: stats.notInterested || 0, label: 'Not Int.', frontColor: colors.statusNotInterested, labelTextStyle: labelStyle },
    { value: stats.pendingLeads || 0, label: 'Pending', frontColor: '#D97706', labelTextStyle: labelStyle },
  ];
  const hasBarData = statusBarData.some((d) => d.value > 0);
  const barMax = Math.max(...statusBarData.map((d) => d.value), 1);

  // ── Line chart data ──────────────────────────────────────────────────────────
  const hasTrendData = monthlyTrend.length > 0;
  const lineData = hasTrendData
    ? monthlyTrend.map((p) => ({
      value: p.count,
      label: p.label,
      labelTextStyle: labelStyle,
      dataPointText: String(p.count),
    }))
    : [{ value: 0, label: '—', labelTextStyle: labelStyle, dataPointText: '0' }];
  const lineMax = Math.max(...lineData.map((d) => d.value), 1);

  const BAR_WIDTH = 38;
  const barSpacing = Math.max(
    (CHART_WIDTH - BAR_WIDTH * statusBarData.length - 32) / statusBarData.length,
    12,
  );
  const lineSpacing = Math.max(
    (CHART_WIDTH - 40) / Math.max(lineData.length - 1, 1),
    40,
  );

  const topPerformers = [...performanceData]
    .sort((a, b) => b.bookedToday - a.bookedToday || b.totalBooked - a.totalBooked)
    .slice(0, 5);

  const monthRangeLabel = React.useMemo(() => {
    const now = new Date();
    const monthShort = now.toLocaleDateString('en-IN', { month: 'short' });
    return `1–${now.getDate()} ${monthShort}`;
  }, []);

  const firstName = user?.name?.split(' ')[0] ?? '';

  const statCards: { key: string; icon: string; label: string; value: number; tone: Tone; onPress: () => void }[] = [
    { key: 'today', icon: 'calendar-outline', label: 'Today Leads', value: stats.todayLeads || 0, tone: TONES.green,
      onPress: () => navigation.navigate('AdminLeads', { filterStatus: 'New', ts: Date.now() }) },
    { key: 'emp', icon: 'person-outline', label: 'Active Employees', value: stats.activeEmployees || 0, tone: TONES.purple,
      onPress: () => navigation.navigate('AdminEmployees') },
    { key: 'total', icon: 'layers-outline', label: 'Total Leads', value: stats.totalLeads || 0, tone: TONES.blue,
      onPress: () => navigation.navigate('AdminLeads', { filterStatus: 'All', ts: Date.now() }) },
    { key: 'props', icon: 'business-outline', label: 'Total Properties', value: propertyStats.total || 0, tone: TONES.amber,
      onPress: () => navigation.navigate(PROPERTIES_ROUTE) },
    { key: 'pending', icon: 'time-outline', label: 'Pending Leads', value: stats.pendingLeads || 0, tone: TONES.red,
      onPress: () => navigation.navigate('AdminLeads', { filterStatus: 'Pending', ts: Date.now() }) },
    { key: 'reqs', icon: 'document-text-outline', label: 'Property Requests', value: propertyReqCount, tone: TONES.sky,
      onPress: () => navigation.navigate('PropertyRequests') },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[ui.blue]} tintColor={ui.blue} />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.logoWrap}>
              <Ionicons name="shield-checkmark" size={26} color={ui.cyan} />
            </View>
            <View>
              <Text style={styles.greeting} accessibilityRole="header">Admin Panel</Text>
              {firstName ? <Text style={styles.subGreeting}>Welcome back, {firstName}</Text> : null}
              
            </View>
          </View>
          <TouchableOpacity
            style={styles.avatar}
            onPress={() => navigation.navigate('Settings')}
            accessibilityRole="button"
            accessibilityLabel="Open profile"
          >
            <UserIcon size={24} color={ui.ink} />
          </TouchableOpacity>
        </View>

        {/* Monthly Leads hero */}
        <TouchableOpacity
          style={styles.hero}
          onPress={() => navigation.navigate('MonthlyLeads')}
          activeOpacity={0.88}
          accessibilityRole="button"
          accessibilityLabel={`Monthly leads ${stats.monthLeads || 0}, ${monthRangeLabel}`}
        >
          
          <View style={styles.heroIcon}>
            <Ionicons name="stats-chart-outline" size={28} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroValue}>{stats.monthLeads || 0}</Text>
            <Text style={styles.heroLabel}>Monthly Leads</Text>
            <Text style={styles.heroSub}>{monthRangeLabel} </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={ui.mute} />
        </TouchableOpacity>

        {/* Stats grid */}
        <View style={styles.statsGrid}>
          {statCards.map((c) => (
            <StatCard key={c.key} icon={c.icon} label={c.label} value={c.value} tone={c.tone} onPress={c.onPress} />
          ))}
        </View>

        {/* Upcoming Visitors */}
        <TouchableOpacity
          style={styles.visitors}
          onPress={() => navigation.navigate('AdminVisitors')}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`Visitors, ${stats.upcomingVisitors || 0} scheduled site visits`}
        >
          <View style={styles.visitorsIcon}>
            <Ionicons name="location-outline" size={20} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.visitorsTitle}>Visitors</Text>
            <Text style={styles.visitorsSub}>Scheduled site visits</Text>
          </View>
          <View style={styles.visitorsBadge}>
            <Text style={styles.visitorsBadgeText}>{stats.upcomingVisitors || 0}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={ui.mute} />
        </TouchableOpacity>

        {/* Quick Actions */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={[styles.cardHeadIcon, { backgroundColor: ui.blueSoft }]}>
              <Ionicons name="flash-outline" size={18} color={ui.blue} />
            </View>
            <Text style={styles.cardTitle}>Quick Actions</Text>
          </View>
          <View style={styles.quickActions}>
            {([
              { label: 'Add Employee', icon: 'person-add-outline', tone: TONES.blue, route: 'AddEmployee' },
              { label: 'All Leads', icon: 'list-outline', tone: TONES.purple, route: 'AdminLeads' },
              { label: 'Employees', icon: 'people-outline', tone: TONES.amber, route: 'AdminEmployees' },
              { label: 'Archive', icon: 'archive-outline', tone: TONES.green, route: 'LeadArchive' },
            ] as const).map((q) => (
              <TouchableOpacity key={q.label} style={styles.quickBtn} onPress={() => navigation.navigate(q.route)}
                accessibilityRole="button" accessibilityLabel={q.label} activeOpacity={0.75}>
                <View style={[styles.quickIcon, { backgroundColor: q.tone.circle }]}>
                  <Ionicons name={q.icon as any} size={22} color={q.tone.fg} />
                </View>
                <Text style={styles.quickLabel} numberOfLines={2}>{q.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        {/* Leads by Status */}
        <CollapseCard
          icon="bar-chart-outline"
          title="Leads by Status"
          subtitle="Tap a bar to see the count"
          open={statusOpen}
          onToggle={toggleStatus}
        >
          {hasBarData ? (
            <>
              {selectedBar ? (
                <View style={styles.tooltipBox}>
                  <Text style={styles.tooltipLabel}>{selectedBar.label}</Text>
                  <Text style={styles.tooltipValue}>{selectedBar.value} leads</Text>
                </View>
              ) : null}
              <BarChart
                data={statusBarData}
                width={CHART_WIDTH}
                height={200}
                barWidth={BAR_WIDTH}
                barBorderRadius={6}
                spacing={barSpacing}
                initialSpacing={16}
                endSpacing={8}
                maxValue={barMax + Math.ceil(barMax * 0.25)}
                noOfSections={4}
                yAxisThickness={0}
                xAxisThickness={1}
                xAxisColor={ui.line}
                rulesColor={ui.line}
                xAxisLabelTextStyle={labelStyle}
                yAxisTextStyle={labelStyle}
                isAnimated
                animationDuration={600}
                showGradient={false}
                onPress={(item: any) => setSelectedBar({ label: item.label, value: item.value })}
                renderTooltip={(item: any) => (
                  <View style={{ width: BAR_WIDTH, alignItems: 'center' }}>
                    <View style={styles.barTooltipBubble}>
                      <Text style={styles.barTooltipText}>{item.value}</Text>
                    </View>
                  </View>
                )}
              />
              <View style={styles.legend}>
                {statusBarData.map((d, i) => (
                  <View key={STATUS_FULL[i]} style={styles.legendRow}>
                    <View style={[styles.legendDot, { backgroundColor: d.frontColor }]} />
                    <Text style={styles.legendLabel}>{STATUS_FULL[i]}</Text>
                    <Text style={styles.legendValue}>{d.value}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <View style={styles.emptyChart}>
              <Ionicons name="bar-chart-outline" size={44} color={ui.mute} />
              <Text style={styles.emptyText}>No leads to chart yet. Add or import leads to see the split.</Text>
            </View>
          )} 
        </CollapseCard>

        {/* Monthly Trend */}
        <CollapseCard
          icon="trending-up-outline"
          title="Monthly Leads Trend"
          subtitle="Tap a point to see the month's total"
          open={trendOpen}
          onToggle={toggleTrend}
        >
          {selectedPoint ? (
            <View style={styles.tooltipBox}>
              <Text style={styles.tooltipLabel}>{selectedPoint.label}</Text>
              <Text style={styles.tooltipValue}>{selectedPoint.value} leads</Text>
            </View>
          ) : null}
          <LineChart
            data={lineData}
            width={CHART_WIDTH}
            height={200}
            spacing={lineSpacing}
            initialSpacing={8}
            maxValue={lineMax + Math.ceil(lineMax * 0.25)}
            noOfSections={4}
            color={ui.blue}
            thickness={3}
            curved
            isAnimated
            animationDuration={700}
            yAxisThickness={0}
            xAxisThickness={1}
            xAxisColor={ui.line}
            xAxisLabelTextStyle={labelStyle}
            yAxisTextStyle={labelStyle}
            dataPointsColor={ui.blue}
            dataPointsRadius={5}
            startFillColor={ui.blue}
            endFillColor="#FFFFFF"
            startOpacity={0.2}
            endOpacity={0.02}
            areaChart
            focusEnabled
            showDataPointOnFocus
            showStripOnFocus
            showTextOnFocus
            stripColor={ui.blueEdge}
            stripHeight={160}
            rulesType="dashed"
            rulesColor={ui.line}
            rulesLength={CHART_WIDTH - 20}
            onFocus={(item: any) => setSelectedPoint({ label: item.label, value: item.value })}
            pointerConfig={{
              pointerStripHeight: 200,
              pointerStripColor: ui.blueEdge,
              pointerStripWidth: 2,
              pointerColor: ui.blue,
              radius: 6,
              pointerLabelWidth: 100,
              pointerLabelHeight: 44,
              activatePointersOnLongPress: false,
              autoAdjustPointerLabelPosition: true,
              pointerLabelComponent: (items: any) => (
                <View style={styles.linePointerBubble}>
                  <Text style={styles.linePointerText}>{items[0]?.label}</Text>
                  <Text style={styles.linePointerValue}>{items[0]?.value} leads</Text>
                </View>
              ),
            }}
          />
        </CollapseCard>

        {/* Top Performers */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={[styles.cardHeadIcon, { backgroundColor: TONES.amber.circle }]}>
              <Ionicons name="trophy-outline" size={18} color={TONES.amber.fg} />
            </View>
            <Text style={styles.cardTitle}>Top Performers Today</Text>
            <TouchableOpacity onPress={() => navigation.navigate('AdminPerformance')} hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              accessibilityRole="button" accessibilityLabel="See all performers">
              <Text style={styles.seeAll}>See All</Text>
            </TouchableOpacity>
          </View>

          {topPerformers.length === 0 ? (
            <View style={styles.emptyChart}>
              <Ionicons name="people-outline" size={44} color={ui.mute} />
              <Text style={styles.emptyText}>No performance data for today yet.</Text>
            </View>
          ) : (
            topPerformers.map((perf, index) => {
              const rankColors = ['#F5B544', '#A8B3C7', '#CD7F32'];
              const good = perf.conversionRate >= 50;
              return (
                <View key={perf.employee._id} style={styles.empRow}>
                  <View style={[styles.rankCircle, { backgroundColor: rankColors[index] || '#CBD5E1' }]}>
                    <Text style={styles.rankText}>{index + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.empName} numberOfLines={1}>{perf.employee.name}</Text>
                    <Text style={styles.empMeta}>{perf.assignedToday} assigned • {perf.previousPending} pending</Text>
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <Text style={styles.empCount}>{perf.bookedToday}</Text>
                    <Text style={styles.empMeta}>booked</Text>
                  </View>
                  <View style={[styles.pill, { backgroundColor: good ? '#DDF5EA' : '#FDEBC8' }]}>
                    <Text style={[styles.pillText, { color: good ? '#047857' : '#92400E' }]}>
                      {perf.conversionRate}%
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const SHADOW = {
  elevation: 2,
  shadowColor: '#1E2A55',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.07,
  shadowRadius: 8,
} as const;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ui.bg },

  // header
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.base, paddingTop: spacing.base, paddingBottom: spacing.base,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  logoWrap: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  greeting: { fontSize: 22, fontWeight: '800', color: ui.ink, letterSpacing: -0.3 },
  subGreeting: { fontSize: typography.sm, color: ui.mute, marginTop: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bellBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: ui.card,
    alignItems: 'center', justifyContent: 'center', ...SHADOW,
  },
  bellDot: {
    position: 'absolute', top: 10, right: 11, width: 9, height: 9, borderRadius: 5,
    backgroundColor: '#EF4444', borderWidth: 1.5, borderColor: ui.card,
  },
  avatar: {
    width: 46, height: 46, borderRadius: 23, backgroundColor: ui.card,
    borderWidth: 1, borderColor: ui.line, ...SHADOW,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontSize: 17, fontWeight: '700' },

  // hero
  hero: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    marginHorizontal: spacing.base, marginBottom: 14,
    backgroundColor: ui.card, borderRadius: RADIUS, padding: 14,
    borderWidth: 1, borderColor: ui.blueEdge, overflow: 'hidden', ...SHADOW,
  },
  
  
  heroIcon: {
    width: 60, height: 60, borderRadius: 30, backgroundColor: ui.cyan,
    alignItems: 'center', justifyContent: 'center',
  },
  heroValue: { fontSize: 28, fontWeight: '800', color: ui.ink, lineHeight: 36 },
  heroLabel: { fontSize: typography.base, fontWeight: '700', color: ui.ink },
  heroSub: { fontSize: typography.xs, color: ui.mute, marginTop: 2 },

  // stat cards
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: spacing.base, marginBottom: 12 },
  statCard: {
    flexGrow: 1, flexBasis: '45%', borderRadius: RADIUS, padding: 14, borderLeftWidth: 3, minHeight: 130,
    justifyContent: 'space-between', ...SHADOW,
  },
  statIconWrap: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 28, fontWeight: '800', color: ui.ink, marginTop: 8 },
  statFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  statLabel: { flex: 1, fontSize: typography.sm, color: ui.mute, fontWeight: '500' },
  statChevron: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },

  // visitors
  visitors: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    marginHorizontal: spacing.base, marginBottom: 12,
    backgroundColor: ui.card, borderRadius: RADIUS, padding: 14,
    borderWidth: 1, borderColor: ui.line, ...SHADOW,
  },
  visitorsIcon: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: ui.cyan,
    alignItems: 'center', justifyContent: 'center',
  },
  visitorsTitle: { fontSize: typography.base, fontWeight: '700', color: ui.ink },
  visitorsSub: { fontSize: typography.xs, color: ui.mute, marginTop: 2 },
  visitorsBadge: {
    backgroundColor: ui.blue, borderRadius: 16, minWidth: 34, height: 28,
    paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center',
  },
  visitorsBadgeText: { color: '#fff', fontSize: typography.sm, fontWeight: '700' },

  // collapsible cards
  collapseCard: {
    backgroundColor: ui.card, marginHorizontal: spacing.base, marginBottom: 12,
    borderRadius: RADIUS, borderWidth: 1, borderColor: ui.line, overflow: 'hidden', ...SHADOW,
  },
  collapseHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  collapseIcon: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: ui.cyan,
    alignItems: 'center', justifyContent: 'center',
  },
  collapseTitle: { fontSize: typography.base, fontWeight: '700', color: ui.ink },
  collapseSub: { fontSize: typography.xs, color: ui.mute, marginTop: 2 },
  collapseBody: { paddingHorizontal: 12, paddingBottom: 14 },

  // generic card
  card: {
    backgroundColor: ui.card, marginHorizontal: spacing.base, marginBottom: 12,
    borderRadius: RADIUS, padding: 14, borderWidth: 1, borderColor: ui.line, ...SHADOW,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  cardHeadIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: ui.ink },
  seeAll: { fontSize: typography.sm, color: ui.blue, fontWeight: '700' },

  // chart bits
  tooltipBox: {
    backgroundColor: ui.blueSoft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8,
    marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  tooltipLabel: { fontSize: typography.sm, fontWeight: '600', color: ui.blue },
  tooltipValue: { fontSize: typography.sm, fontWeight: '700', color: ui.blue },
  barTooltipBubble: {
    backgroundColor: ui.ink, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4,
    marginBottom: 4, alignSelf: 'center', alignItems: 'center',
  },
  barTooltipText: { color: '#fff', fontSize: typography.xs, fontWeight: '700' },
  linePointerBubble: { backgroundColor: ui.ink, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  linePointerText: { color: '#fff', fontSize: 10, opacity: 0.8 },
  linePointerValue: { color: '#fff', fontSize: typography.sm, fontWeight: '700' },
  emptyChart: { alignItems: 'center', paddingVertical: 24, gap: 8 },
  emptyText: { fontSize: typography.base, color: ui.mute, textAlign: 'center', paddingHorizontal: 16 },

  // legend
  legend: { marginTop: 12, gap: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { flex: 1, fontSize: typography.sm, color: ui.mute },
  legendValue: { fontSize: typography.sm, fontWeight: '700', color: ui.ink },

  // performers
  empRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 10, paddingHorizontal: 12, backgroundColor: ui.surface,
    borderRadius: 14, marginBottom: 8,
  },
  rankCircle: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontSize: typography.xs, fontWeight: '700', color: ui.ink },
  empName: { fontSize: typography.sm, fontWeight: '600', color: ui.ink },
  empMeta: { fontSize: typography.xs, color: ui.mute },
  empCount: { fontSize: typography.base, fontWeight: '700', color: '#047857' },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10 },
  pillText: { fontSize: typography.xs, fontWeight: '700' },

  // quick actions
  quickActions: { flexDirection: 'row', justifyContent: 'space-between' },
  quickBtn: { alignItems: 'center', width: '23%', gap: 6 },
  quickIcon: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontSize: 12, color: ui.ink, fontWeight: '600', textAlign: 'center' },
});