import React from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, RefreshControl,
  useWindowDimensions, LayoutAnimation, Platform, UIManager, AccessibilityInfo,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LineChart } from 'react-native-gifted-charts';
import { STATUS_CHART_COLORS } from '../../utils/leadStatus';
import { useAuthStore } from '../../store/authStore';
import { useAdminStore } from '../../store/adminStore';
import { usePropertyStore } from '../../store/propertyStore';
import { PropertyRowCard } from '../../components/properties/PropertyRowCard';
import { useLeadCardSettingsStore } from '../../store/leadCardSettingsStore';
import { DynamicLeadCard } from '../../components/leads/DynamicLeadCard';

import { colors } from '../../theme/colors';
import { GlassBackground, GlassCard, glassTokens, glassSurface, MONO } from '../../components/glass';
import { LinearGradient } from 'expo-linear-gradient';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import axiosInstance from '../../api/axiosInstance';

// Route name of the Properties list screen in your navigator — change if different
const PROPERTIES_ROUTE = 'AdminProperties';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// ── Dashboard palette: white surfaces, one cyan accent ──────────────────────
const ui = {
  bg: colors.background,
  card: colors.card,
  ink: colors.textPrimary,
  mute: colors.textSecondary,
  line: colors.border,
  blue: colors.primary,
  cyan: colors.primary,
  blueSoft: colors.primaryLight,
  blueEdge: colors.border,
  navy: colors.primaryDark,
  surface: colors.background,
};

// Secondary accents so the screen isn't cyan-only. Cyan stays the brand accent;
// these give each tile its own identity.
const accent = {
  indigo: '#6366F1',
  violet: '#8B5CF6',
  emerald: '#10B981',
  amber: '#F59E0B',
  rose: '#F43F5E',
};

const STATUS_FULL = ['Interested', 'Not Interested', 'Pending', 'Contacted'];
// Navy first, green last.
const NAVY = '#0F172A';
const GREEN = '#34D399';

// Respect the OS "reduce motion" setting
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduceMotion = v; }).catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { reduceMotion = v; });
const animate = () => {
  if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
};

// ── Big stat tile (Total Leads / Pending / Properties) ───────────────────────
const BigStat = ({ icon, iconColor, label, value, onPress }: {
  icon: string; iconColor: string; label: string; value: number; onPress?: () => void;
}) => {
  const g = glassTokens();
  return (
    <GlassCard style={styles.bigStat} onPress={onPress} accessibilityLabel={`${label} ${value}`}>
      <Ionicons name={icon as any} size={20} color={iconColor} />
      <View style={{ marginTop: 6 }}>
        <Text style={[styles.bigStatValue, { color: g.ink }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        <Text style={[styles.bigStatLabel, { color: g.body }]} numberOfLines={2}>{label}</Text>
      </View>
    </GlassCard>
  );
};

// ── Small stat tile (Today / Staff / Requests) ───────────────────────────────
const MiniStat = ({ label, value, tint, onPress }: { label: string; value: number; tint?: string; onPress?: () => void }) => {
  const g = glassTokens();
  return (
    <GlassCard style={styles.miniStat} onPress={onPress} accessibilityLabel={`${label} ${value}`}>
      <Text style={[styles.miniLabel, { color: g.mute }]} numberOfLines={1}>{label}</Text>
      <Text style={[styles.miniValue, { color: tint ?? g.ink }]}>{value}</Text>
    </GlassCard>
  );
};

// ── Collapsible glass card (Leads by Status / Trend) ─────────────────────────
const CollapseCard = ({
  icon, title, subtitle, open, onToggle, children, minHeight, onLayout,
}: {
  icon: string; title: string; subtitle: string; open: boolean;
  onToggle: () => void; children: React.ReactNode;
  minHeight?: number; onLayout?: (e: any) => void;
}) => {
  const g = glassTokens();
  return (
    <View onLayout={onLayout} style={[glassSurface(20), styles.collapseCard, open && minHeight ? { minHeight } : null]}>
      <TouchableOpacity style={styles.collapseHead} onPress={onToggle} activeOpacity={0.8}
        accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}. ${subtitle}`}>
        <Ionicons name={icon as any} size={20} color={g.body} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, { color: g.ink }]}>{title}</Text>
          <Text style={[styles.collapseSub, { color: g.mute }]}>{subtitle}</Text>
        </View>
        <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={18} color={g.mute} />
      </TouchableOpacity>
      {open ? <View style={styles.collapseBody}>{children}</View> : null}
    </View>
  );
};

export default function AdminDashboardScreen() {
  const navigation = useNavigation<any>();
  const { user } = useAuthStore();
  const { width, height } = useWindowDimensions();
  // Make the Leads-by-Status card end just above the nav bar on the first screen.
  const [viewportH, setViewportH] = React.useState(0);
  const [headerH, setHeaderH] = React.useState(0);
  const [statusY, setStatusY] = React.useState(0);
  const statusMinH = viewportH && statusY
    ? Math.min(Math.max(viewportH - headerH - statusY - 8, 180), 460)
    : undefined;
  const compact = height < 700; // small phones: tighten a bit more
  const insets = useSafeAreaInsets();
  const {
    stats, monthlyTrend,
    fetchAdminStats, fetchAllLeads, fetchMonthlyTrend,
  } = useAdminStore();
  const { stats: propertyStats, fetchStats: fetchPropertyStats, properties, fetchProperties } = usePropertyStore();
  const [refreshing, setRefreshing] = React.useState(false);
  const [propertyReqCount, setPropertyReqCount] = React.useState(0);
  const [recentLeads, setRecentLeads] = React.useState<any[]>([]);
  const [recentTab, setRecentTab] = React.useState<'leads' | 'properties'>('leads');

  // Same card fields the Leads list uses, so Recent Leads looks identical.
  const { fields: cardFields, fetchSettings: fetchCardSettings, hasFetched: cardSettingsFetched } = useLeadCardSettingsStore();
  React.useEffect(() => { if (!cardSettingsFetched) fetchCardSettings(); }, []);
  const enabledCardFields = React.useMemo(
    () => [...cardFields].filter((f) => f.enabled).sort((a, b) => a.order - b.order),
    [cardFields],
  );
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

  // Latest 3 leads (newest first). Fetch a few extra and sort client-side so
  // we never depend on the API's default ordering.
  const fetchRecentLeads = React.useCallback(async () => {
    try {
      const { leads } = await fetchAllLeads({ page: '1', limit: '20' });
      const sorted = [...leads].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      setRecentLeads(sorted.slice(0, 3));
    } catch {
      setRecentLeads([]);
    }
  }, [fetchAllLeads]);

  // Latest 3 properties (newest first). createdAt can be missing on old rows,
  // so fall back to the Mongo _id, whose leading bytes are a timestamp.
  const recentProperties = React.useMemo(() => {
    const ts = (p: any) => (p.createdAt ? new Date(p.createdAt).getTime() : 0);
    return [...properties]
      .sort((a: any, b: any) => (ts(b) - ts(a)) || String(b._id).localeCompare(String(a._id)))
      .slice(0, 3);
  }, [properties]);

  // Refetch on focus only when data is older than 60s (pull-to-refresh always works).
  // The trend query only runs once its card is opened.
  const lastLoad = React.useRef(0);
  useFocusEffect(
    React.useCallback(() => {
      if (Date.now() - lastLoad.current < 60_000) return;
      lastLoad.current = Date.now();
      fetchAdminStats();
      fetchRecentLeads();
      fetchPropertyStats();
      fetchProperties();
      fetchPropReqCount();
    }, [fetchPropReqCount, fetchRecentLeads])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    lastLoad.current = Date.now();
    await Promise.all([fetchAdminStats(), fetchRecentLeads(), fetchPropertyStats(), fetchProperties(), trendOpen ? fetchMonthlyTrend() : Promise.resolve()]);
    fetchPropReqCount();
    setRefreshing(false);
  };

  const toggleStatus = () => { animate(); setStatusOpen((v) => !v); };
  const toggleTrend = () => { animate(); setTrendOpen((v) => { if (!v && monthlyTrend.length === 0) fetchMonthlyTrend(); return !v; }); };

  // ── Bar chart data ───────────────────────────────────────────────────────────
  // Status counts from /admin/stats.
  const labelStyle = { color: ui.mute, fontSize: 11 };
  const statusBarData = [
    { value: stats.interested || 0, label: 'Interested', frontColor: NAVY, textColor: '#FFFFFF' },
    { value: stats.notInterested || 0, label: 'Not Interested', frontColor: STATUS_CHART_COLORS['Not Interested'], textColor: '#FFFFFF' },
    { value: stats.pendingLeads || 0, label: 'Pending', frontColor: STATUS_CHART_COLORS.Pending, textColor: '#3B2600' },
    { value: stats.contacted || 0, label: 'Contacted', frontColor: GREEN, textColor: '#04342C' },
  ];
  const hasBarData = statusBarData.some((d) => d.value > 0);
  const statusTotal = statusBarData.reduce((acc, d) => acc + d.value, 0);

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

  const lineSpacing = Math.max(
    (CHART_WIDTH - 40) / Math.max(lineData.length - 1, 1),
    40,
  );

  const monthRangeLabel = React.useMemo(() => {
    const now = new Date();
    const monthShort = now.toLocaleDateString('en-IN', { month: 'short' });
    return `1–${now.getDate()} ${monthShort}`;
  }, []);

  const g = glassTokens();
  const todayCount = stats.todayLeads || 0;

  return (
    <GlassBackground>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView
          onLayout={(e) => setViewportH(e.nativeEvent.layout.height)}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[ui.blue]} tintColor={ui.blue} />
          }
        >
          {/* Header */}
          <View style={styles.header} onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}>
            <View>
              <Text style={[styles.eyebrow, { color: g.mute }]}>WHATSFLOW CRM</Text>
              <Text style={[styles.title, { color: g.ink }]} accessibilityRole="header">Dashboard</Text>
            </View>
            <View style={[glassSurface(999), styles.datePill]}>
              <Ionicons name="calendar-outline" size={15} color={colors.primary} />
              <Text style={[styles.datePillText, { color: g.body }]}>{monthRangeLabel}</Text>
            </View>
          </View>

          <View style={styles.body}>
            {/* Monthly Leads hero */}
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => navigation.navigate('MonthlyLeads')}
              accessibilityRole="button"
              accessibilityLabel={`Monthly leads ${stats.monthLeads || 0}, ${monthRangeLabel}`}
            >
              <LinearGradient
                colors={[colors.primary, colors.primary]}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={[styles.hero, { borderColor: colors.primary }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.heroLabel, { color: 'rgba(255,255,255,0.85)' }]}>MONTHLY LEADS</Text>
                  <View style={styles.heroRow}>
                    <Text style={[styles.heroValue, { color: '#FFFFFF' }]}>{stats.monthLeads || 0}</Text>
                    <View style={styles.heroPill}>
                      <Ionicons name="arrow-up" size={11} color="#FFFFFF" />
                      <Text style={[styles.heroPillText, { color: '#FFFFFF' }]}>{todayCount} today</Text>
                    </View>
                  </View>
                  <Text style={[styles.heroSub, { color: 'rgba(255,255,255,0.85)' }]}>{monthRangeLabel} · tap to view all</Text>
                </View>
                <Ionicons name="bar-chart" size={30} color="#FFFFFF" />
              </LinearGradient>
            </TouchableOpacity>

            {/* Total Leads / Pending / Properties */}
            <View style={styles.row3}>
              <BigStat icon="layers-outline" iconColor={accent.indigo} label="Total Leads" value={stats.totalLeads || 0}
                onPress={() => navigation.navigate('AdminLeads', { filterStatus: 'All', ts: Date.now() })} />
              <BigStat icon="time-outline" iconColor={g.amber} label="Pending Leads" value={stats.pendingLeads || 0}
                onPress={() => navigation.navigate('AdminLeads', { filterStatus: 'Pending', ts: Date.now() })} />
              <BigStat icon="business-outline" iconColor={accent.violet} label="Total Properties" value={propertyStats.total || 0}
                onPress={() => navigation.navigate(PROPERTIES_ROUTE)} />
            </View>

            {/* Today / Active Staff / Requests */}
            <View style={styles.row3}>
              <MiniStat label="Today Leads" value={todayCount}
                onPress={() => navigation.navigate('AdminLeads', { filterStatus: 'New', ts: Date.now() })} />
              <MiniStat label="Active Staff" value={stats.activeEmployees || 0}
                onPress={() => navigation.navigate('AdminEmployees')} />
              <MiniStat label="Requests" value={propertyReqCount}
                onPress={() => navigation.navigate('PropertyRequests')} />
            </View>

            {/* Quick Actions */}
            <View style={[glassSurface(16), styles.qaCard]}>
              {!compact ? <Text style={[styles.qaTitle, { color: g.ink }]}>Quick Actions</Text> : null}
              <View style={styles.qaGrid}>
                {([
                  { label: 'Add Lead', icon: 'person-add-outline', color: NAVY, onPress: () => navigation.navigate('AdminLeads', { openAdd: true, ts: Date.now() }) },
                  { label: 'Property', icon: 'home-outline', color: STATUS_CHART_COLORS['Not Interested'], onPress: () => navigation.navigate('AddProperty') },
                  { label: 'Archive', icon: 'archive-outline', color: STATUS_CHART_COLORS.Pending, onPress: () => navigation.navigate('LeadArchive') },
                  { label: 'Visit', icon: 'calendar-outline', color: GREEN, onPress: () => navigation.navigate('AdminVisitors') },
                ] as const).map((q) => (
                  <TouchableOpacity key={q.label} style={[styles.qaBtn, { backgroundColor: g.chip }]} onPress={q.onPress}
                    accessibilityRole="button" accessibilityLabel={q.label} activeOpacity={0.75}>
                    <View style={styles.qaIconBox}><Ionicons name={q.icon as any} size={20} color={q.color} /></View>
                    <Text style={[styles.qaLabel, { color: g.body }]} numberOfLines={1}>{q.label}</Text>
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
              onLayout={(e) => setStatusY(e.nativeEvent.layout.y)}
            >
          {hasBarData ? (
            <>
              {/* Single stacked bar, light -> dark cyan. No grid lines, no axis. */}
              <View style={styles.stackBar} accessibilityRole="image"
                accessibilityLabel={statusBarData.map((d, i) => `${STATUS_FULL[i]} ${d.value}`).join(', ')}>
                {statusBarData.map((d, i) => {
                  if (d.value <= 0) return null;
                  const pct = (d.value / statusTotal) * 100;
                  const dim = selectedBar && selectedBar.label !== STATUS_FULL[i];
                  return (
                    <TouchableOpacity
                      key={STATUS_FULL[i]}
                      activeOpacity={0.8}
                      style={[styles.stackSeg, { flex: d.value, backgroundColor: d.frontColor, opacity: dim ? 0.35 : 1 }]}
                      onPress={() => setSelectedBar(
                        selectedBar?.label === STATUS_FULL[i] ? null : { label: STATUS_FULL[i], value: d.value },
                      )}
                      accessibilityRole="button"
                      accessibilityLabel={`${STATUS_FULL[i]} ${d.value} leads`}
                    >
                      {pct >= 12 ? (
                        <Text style={[styles.stackPct, { color: d.textColor }]} numberOfLines={1}>
                          {Math.round(pct)}%
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.legendGrid}>
                {statusBarData.map((d, i) => (
                  <View key={STATUS_FULL[i]} style={styles.legendCell}>
                    <View style={styles.legendHead}>
                      <View style={[styles.legendDot, { backgroundColor: d.frontColor }]} />
                      <Text style={styles.legendLabel} numberOfLines={1}>{STATUS_FULL[i]}</Text>
                    </View>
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

            {/* Visitors */}
            <GlassCard
              radius={16}
              style={styles.visitors}
              onPress={() => navigation.navigate('AdminVisitors')}
              accessibilityLabel={`Visitors, ${stats.upcomingVisitors || 0} scheduled site visits`}
            >
              <Ionicons name="location-outline" size={24} color={accent.emerald} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.visitorsTitle, { color: g.ink }]}>Visitors</Text>
                <Text style={[styles.visitorsSub, { color: g.body }]}>
                  {stats.upcomingVisitors || 0} Scheduled site visit{(stats.upcomingVisitors || 0) === 1 ? '' : 's'}
                </Text>
              </View>
              <View style={[styles.visitorsBadge, { backgroundColor: accent.emerald + '22' }]}>
                <Text style={[styles.visitorsBadgeText, { color: g.emerald }]}>{stats.upcomingVisitors || 0}</Text>
              </View>
            </GlassCard>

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

            {/* Recent: Leads / Properties toggle */}
            <View>
              <View style={styles.recentHead}>
                <View style={[styles.segment, { backgroundColor: g.chip, borderColor: g.border }]}>
                  {([
                    { key: 'leads', label: 'Recent Leads', icon: 'people-outline' },
                    { key: 'properties', label: 'Recent Properties', icon: 'business-outline' },
                  ] as const).map((t) => {
                    const active = recentTab === t.key;
                    return (
                      <TouchableOpacity
                        key={t.key}
                        activeOpacity={0.8}
                        onPress={() => { animate(); setRecentTab(t.key); }}
                        style={[styles.segBtn, active && { backgroundColor: colors.primary }]}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={t.label}
                      >
                        <Ionicons name={t.icon as any} size={14} color={active ? '#FFFFFF' : g.mute} />
                        <Text style={[styles.segText, { color: active ? '#FFFFFF' : g.mute }]} numberOfLines={1}>{t.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TouchableOpacity
                  onPress={() => recentTab === 'leads'
                    ? navigation.navigate('AdminLeads', { filterStatus: 'All', ts: Date.now() })
                    : navigation.navigate(PROPERTIES_ROUTE)}
                  hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel={recentTab === 'leads' ? 'See all leads' : 'See all properties'}
                >
                  <Text style={[styles.seeAll, { color: g.primaryDark }]}>See All</Text>
                </TouchableOpacity>
              </View>

              {recentTab === 'leads' ? (
                recentLeads.length === 0 ? (
                  <View style={[glassSurface(16), styles.emptyChart]}>
                    <Ionicons name="people-outline" size={44} color={g.mute} />
                    <Text style={[styles.emptyText, { color: g.mute }]}>No leads yet.</Text>
                  </View>
                ) : (
                  <View style={{ gap: 10 }}>
                    {recentLeads.map((lead) => (
                      <DynamicLeadCard
                        key={lead._id}
                        lead={lead}
                        cardFields={enabledCardFields}
                        onPress={() => navigation.navigate('AdminLeadDetail', { leadId: lead._id })}
                        assignedToName={lead.assignedTo?.name || 'Unassigned'}
                      />
                    ))}
                  </View>
                )
              ) : recentProperties.length === 0 ? (
                <View style={[glassSurface(16), styles.emptyChart]}>
                  <Ionicons name="business-outline" size={44} color={g.mute} />
                  <Text style={[styles.emptyText, { color: g.mute }]}>No properties yet.</Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {recentProperties.map((prop: any) => (
                    <PropertyRowCard
                      key={prop._id}
                      item={prop}
                      onPress={() => navigation.navigate('PropertyDetail', { propertyId: prop._id })}
                    />
                  ))}
                </View>
              )}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </GlassBackground>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.base, paddingTop: 6, paddingBottom: 8,
  },
  eyebrow: { fontSize: 11, fontWeight: '600', letterSpacing: 1 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3, lineHeight: 28 },
  datePill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6 },
  datePillText: { fontSize: 12, fontWeight: '600' },

  body: { paddingHorizontal: spacing.base, gap: 10 },

  // hero (light card — cyan only as a small accent)
  hero: {
    borderRadius: 22, padding: 14, flexDirection: 'row', alignItems: 'center',
    borderWidth: 1,
    shadowColor: colors.primary, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.25, shadowRadius: 12, elevation: 4,
  },
  heroLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  heroValue: { fontSize: 32, fontWeight: '800', lineHeight: 38, fontVariant: ['tabular-nums'] },
  heroPill: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  heroPillText: { fontSize: 11, fontWeight: '700' },
  heroSub: { fontSize: 11, fontWeight: '500', marginTop: 2 },

  // stat tiles
  row3: { flexDirection: 'row', gap: 10 },
  bigStat: { flex: 1, padding: 10, minHeight: 78, justifyContent: 'space-between' },
  bigStatValue: { fontSize: 22, fontWeight: '800', lineHeight: 26, fontVariant: ['tabular-nums'] },
  bigStatLabel: { fontSize: 11, fontWeight: '600', marginTop: 4 },
  miniStat: { flex: 1, paddingVertical: 8, paddingHorizontal: 12 },
  miniLabel: { fontSize: 11, fontWeight: '600' },
  miniValue: { fontSize: 20, fontWeight: '800', marginTop: 2, fontVariant: ['tabular-nums'] },

  // visitors
  visitors: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  visitorsTitle: { fontSize: 14, fontWeight: '700' },
  visitorsSub: { fontSize: 12, marginTop: 1 },
  visitorsBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, minWidth: 30, alignItems: 'center' },
  visitorsBadgeText: { fontSize: 12, fontWeight: '700', fontFamily: MONO },

  // quick actions
  qaCard: { padding: 10 },
  qaTitle: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  qaGrid: { flexDirection: 'row', gap: 8 },
  qaBtn: { flex: 1, flexBasis: 0, alignItems: 'center', justifyContent: 'center', gap: 3, height: 58, borderRadius: 14 },
  qaIconBox: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  qaLabel: { fontSize: 10, fontWeight: '600', lineHeight: 13, textAlign: 'center', includeFontPadding: false },

  // generic card / collapsible
  card: { padding: 14 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  seeAll: { fontSize: typography.sm, fontWeight: '700' },
  collapseCard: { overflow: 'hidden' },
  collapseHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  collapseSub: { fontSize: typography.xs, marginTop: 2 },
  collapseBody: { paddingHorizontal: 14, paddingBottom: 14 },

  // chart bits
  tooltipBox: {
    backgroundColor: colors.primary + '1F', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8,
    marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  tooltipLabel: { fontSize: typography.sm, fontWeight: '600', color: ui.navy },
  tooltipValue: { fontSize: typography.sm, fontWeight: '700', color: ui.navy },
  barTooltipBubble: {
    backgroundColor: '#334155', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4,
    marginBottom: 4, alignSelf: 'center', alignItems: 'center',
  },
  barTooltipText: { color: '#fff', fontSize: typography.xs, fontWeight: '700' },
  linePointerBubble: { backgroundColor: '#334155', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  linePointerText: { color: '#fff', fontSize: 10, opacity: 0.8 },
  linePointerValue: { color: '#fff', fontSize: typography.sm, fontWeight: '700' },
  emptyChart: { alignItems: 'center', paddingVertical: 24, gap: 8 },
  emptyText: { fontSize: typography.base, textAlign: 'center', paddingHorizontal: 16 },

  stackBar: { flexDirection: 'row', height: 32, borderRadius: 16, overflow: 'hidden', gap: 2, marginTop: 4 },
  stackSeg: { alignItems: 'center', justifyContent: 'center', minWidth: 6 },
  stackPct: { fontSize: typography.xs, fontWeight: '800' },
  legendGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, marginTop: 14 },
  legendCell: { width: '50%', paddingRight: 8 },
  legendHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  // legend
  legend: { marginTop: 12, gap: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { flex: 1, fontSize: typography.sm, color: ui.mute },
  legendValue: { fontSize: typography.base, fontWeight: '700', color: ui.ink, marginLeft: 18, marginTop: 2 },

  // recent toggle
  recentHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  segment: { flex: 1, flexDirection: 'row', padding: 3, borderRadius: 999, borderWidth: 1, gap: 2 },
  segBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 999 },
  segText: { fontSize: 12, fontWeight: '700', flexShrink: 1 },

  // performers
  empRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, marginBottom: 8,
  },
  rankCircle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontSize: typography.sm, fontWeight: '700' },
  empName: { fontSize: typography.sm, fontWeight: '600' },
  empMeta: { fontSize: typography.xs },
  empCount: { fontSize: typography.base, fontWeight: '700' },
  pill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10 },
  pillText: { fontSize: typography.xs, fontWeight: '700' },
});
