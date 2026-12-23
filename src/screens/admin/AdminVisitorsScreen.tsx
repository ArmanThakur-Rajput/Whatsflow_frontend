import React from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import axiosInstance from '../../api/axiosInstance';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { vc } from '../../constants/visitTheme';
import { Visit, VisitCounts, VisitState } from '../../types/visit.types';
import { visitMoment } from '../../utils/visitUtils';
import VisitCard from '../../components/visits/VisitCard';
import VisitUpdateSheet from '../../components/visits/VisitUpdateSheet';

// Backend route: visitor.routes.js → visit.controller.listVisitors (mounted at /api/visitors)
const VISITS_ENDPOINT = '/visitors';

const EMPTY_COUNTS: VisitCounts = { awaiting: 0, upcoming: 0, done: 0, cancelled: 0 };

const TABS: { key: VisitState; label: string }[] = [
  { key: 'awaiting', label: 'Awaiting' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'done', label: 'Done' },
  { key: 'cancelled', label: 'Cancelled' },
];

const SECTION_TITLE: Record<VisitState, string> = {
  awaiting: 'NEEDS YOUR UPDATE',
  upcoming: 'UPCOMING',
  done: 'COMPLETED VISITS',
  cancelled: 'CANCELLED VISITS',
};

const EMPTY_COPY: Record<VisitState, { icon: string; title: string; sub: string }> = {
  awaiting:  { icon: 'checkmark-done-outline',   title: "You're all caught up",    sub: 'Visits that need an update will show up here after their time passes.' },
  upcoming:  { icon: 'calendar-outline',         title: 'No upcoming visits',      sub: 'Set a visitor date on a lead and it will appear here.' },
  done:      { icon: 'checkmark-circle-outline', title: 'No completed visits yet', sub: 'Visits you mark as completed in the last 60 days appear here.' },
  cancelled: { icon: 'close-circle-outline',     title: 'No cancelled visits',     sub: 'Cancelled visits from the last 60 days appear here.' },
};

/** sort key per tab */
function sortVisits(list: Visit[], tab: VisitState): Visit[] {
  const t = (v: Visit) => (visitMoment(v)?.getTime() ?? new Date(v.dueAt).getTime());
  const upd = (v: Visit) => (v.visitUpdatedAt ? new Date(v.visitUpdatedAt).getTime() : t(v));
  const out = [...list];
  if (tab === 'awaiting') out.sort((a, b) => t(a) - t(b));          // most overdue first
  else if (tab === 'upcoming') out.sort((a, b) => t(a) - t(b));     // soonest first
  else out.sort((a, b) => upd(b) - upd(a));                         // latest update first
  return out;
}

const Separator = () => <View style={{ height: spacing.md }} />;

export default function AdminVisitorsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const listRef = React.useRef<FlatList<Visit>>(null);

  const [visits, setVisits] = React.useState<Visit[]>([]);
  const [counts, setCounts] = React.useState<VisitCounts>(EMPTY_COUNTS);
  const [tab, setTab] = React.useState<VisitState>('awaiting');
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const [now, setNow] = React.useState(new Date());
  const [sheetVisit, setSheetVisit] = React.useState<Visit | null>(null);
  const firstLoad = React.useRef(true);
  const hasData = React.useRef(false);

  const fetchVisits = React.useCallback(async () => {
    try {
      const res = await axiosInstance.get(VISITS_ENDPOINT);
      // Backend returns { leads: [{ ..., visitState, visitAt }], counts: { ..., completed } }
      // Screen expects { state, dueAt, visitUpdatedAt } and counts.done — map it here.
      const rawLeads: any[] = res.data.leads || res.data.visits || [];
      const list: Visit[] = rawLeads.map((l) => ({
        ...l,
        state: ((l.visitState ?? l.state) === 'completed' ? 'done' : (l.visitState ?? l.state)) as VisitState,
        dueAt: l.visitAt ?? l.dueAt,
        visitUpdatedAt: l.visitOutcome?.closedAt ?? l.visitUpdatedAt,
      }));
      const rc = res.data.counts || {};
      const c: VisitCounts = {
        awaiting: rc.awaiting ?? 0,
        upcoming: rc.upcoming ?? 0,
        done: rc.done ?? rc.completed ?? 0,
        cancelled: rc.cancelled ?? 0,
      };
      setVisits(list);
      setCounts(c);
      setNow(new Date());
      setLoadError(false);
      hasData.current = true;
      // First time on screen: land on the tab that needs attention
      if (firstLoad.current) {
        firstLoad.current = false;
        setTab(c.awaiting > 0 ? 'awaiting' : c.upcoming > 0 ? 'upcoming' : 'awaiting');
      }
      return list;
    } catch {
      setLoadError(true);
      // full-screen error state is shown when there is no data; otherwise keep stale data + toast
      if (hasData.current) Toast.show({ type: 'error', text1: 'Error', text2: 'Could not refresh visits' });
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // Refresh on every focus (also after coming back from Complete / Reschedule / Cancel)
  useFocusEffect(
    React.useCallback(() => {
      fetchVisits();
      const timer = setInterval(() => setNow(new Date()), 60000);   // keep "2h ago" fresh
      return () => clearInterval(timer);
    }, [fetchVisits])
  );

  // Notification tap → navigate('AdminVisitors', { promptLeadId }) → open the "Did the visit happen?" sheet
  const promptLeadId: string | undefined = route.params?.promptLeadId;
  React.useEffect(() => {
    if (!promptLeadId || loading) return;
    const v = visits.find((x) => x._id === promptLeadId);
    navigation.setParams({ promptLeadId: undefined });
    if (v && (v.state === 'awaiting' || v.state === 'upcoming')) {
      setTab(v.state);
      setSheetVisit(v);
    } else {
      Toast.show({ type: 'info', text1: 'Already updated', text2: 'This visit has no pending update.' });
    }
  }, [promptLeadId, loading, visits, navigation]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchVisits();
    setRefreshing(false);
  };

  const retry = () => {
    setLoading(true);
    setLoadError(false);
    fetchVisits();
  };

  const selectTab = (k: VisitState) => {
    if (k === tab) return;
    setTab(k);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });   // new tab always starts at the top
  };

  const go = React.useCallback(
    (screen: 'VisitComplete' | 'VisitReschedule' | 'VisitCancel', visit: Visit) =>
      navigation.navigate(screen, { visit }),
    [navigation],
  );

  const onSheetPick = (a: 'complete' | 'reschedule' | 'cancel') => {
    const v = sheetVisit;
    setSheetVisit(null);
    if (!v) return;
    go(a === 'complete' ? 'VisitComplete' : a === 'reschedule' ? 'VisitReschedule' : 'VisitCancel', v);
  };

  const data = React.useMemo(
    () => sortVisits(visits.filter((v) => v.state === tab), tab),
    [visits, tab]
  );

  const renderItem = React.useCallback(
    ({ item }: { item: Visit }) => (
      <VisitCard
        visit={item}
        now={now}
        onOpen={() => navigation.navigate('AdminLeadDetail', { leadId: item._id })}
        onComplete={() => go('VisitComplete', item)}
        onReschedule={() => go('VisitReschedule', item)}
        onCancel={() => go('VisitCancel', item)}
      />
    ),
    [now, navigation, go],
  );

  const active = counts.awaiting + counts.upcoming;
  const subtitle =
    counts.awaiting > 0
      ? `${active} active · ${counts.awaiting} ${counts.awaiting === 1 ? 'needs' : 'need'} your update`
      : `${active} active · everything is up to date`;

  const empty = EMPTY_COPY[tab];
  const showError = loadError && !hasData.current;

  return (
    <View style={s.wrapper}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View style={s.header}>
          <TouchableOpacity
            style={s.backBtn}
            onPress={() => navigation.goBack()}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={s.title} accessibilityRole="header">Visitors</Text>
            <Text style={s.subtitle}>{subtitle}</Text>
          </View>
        </View>

        <View style={s.tabs} accessibilityRole="tablist">
          {TABS.map((t) => {
            const on = t.key === tab;
            const needs = t.key === 'awaiting' && counts.awaiting > 0;
            return (
              <TouchableOpacity
                key={t.key}
                style={[s.tab, on && s.tabOn, needs && !on && s.tabNeeds]}
                onPress={() => selectTab(t.key)}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityLabel={`${t.label}, ${counts[t.key]} ${counts[t.key] === 1 ? 'visit' : 'visits'}${needs ? ', needs your update' : ''}`}
                accessibilityState={{ selected: on }}
              >
                {/* dot = second signal besides the amber border (colour is never the only cue) */}
                {needs && !on ? <View style={s.needsDot} /> : null}
                <Text style={[s.tabLabel, on && s.tabTextOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                  {t.label}
                </Text>
                <Text style={[s.tabCount, on && s.tabTextOn]}>{counts[t.key]}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading ? (
          <View style={s.center} accessibilityLiveRegion="polite" accessibilityLabel="Loading visits">
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : showError ? (
          <View style={s.center}>
            <View style={s.empty}>
              <Ionicons name="cloud-offline-outline" size={56} color={colors.textLight} accessibilityElementsHidden importantForAccessibility="no" />
              <Text style={s.emptyTitle}>Couldn't load visits</Text>
              <Text style={s.emptySub}>Check your connection and try again.</Text>
              <TouchableOpacity
                style={s.retryBtn}
                onPress={retry}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Retry loading visits"
              >
                <Ionicons name="refresh" size={18} color={colors.white} />
                <Text style={s.retryText}>Retry</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <FlatList removeClippedSubviews maxToRenderPerBatch={8}
            ref={listRef}
            data={data}
            keyExtractor={(v) => v._id}
            renderItem={renderItem}
            ListHeaderComponent={
              data.length ? (
                <Text style={[s.section, tab === 'awaiting' && { color: vc.amberText }]} accessibilityRole="header">
                  {SECTION_TITLE[tab]}
                </Text>
              ) : null
            }
            ItemSeparatorComponent={Separator}
            contentContainerStyle={[s.list, { paddingBottom: insets.bottom + 24 }]}
            showsVerticalScrollIndicator={false}
            initialNumToRender={6}
            windowSize={7}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} tintColor={colors.primary} />}
            ListEmptyComponent={
              <View style={s.empty}>
                <Ionicons name={empty.icon as any} size={56} color={colors.textLight} accessibilityElementsHidden importantForAccessibility="no" />
                <Text style={s.emptyTitle}>{empty.title}</Text>
                <Text style={s.emptySub}>{empty.sub}</Text>
              </View>
            }
          />
        )}
      </SafeAreaView>

      <VisitUpdateSheet visit={sheetVisit} onClose={() => setSheetVisit(null)} onPick={onSheetPick} />
    </View>
  );
}

const s = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    paddingHorizontal: spacing.base, paddingTop: spacing.sm, paddingBottom: spacing.md,
  },
  backBtn: {
    width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primaryLight,
    justifyContent: 'center', alignItems: 'center',
  },
  title: { fontSize: 28, fontWeight: typography.bold, color: colors.textPrimary },
  subtitle: { fontSize: typography.sm, color: colors.textSecondary, marginTop: 2 },

  tabs: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.base, paddingBottom: spacing.base },
  tab: {
    flex: 1, minHeight: 60, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 4,
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border,
  },
  tabOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabNeeds: { borderColor: vc.amber, borderWidth: 1.5 },
  needsDot: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: vc.amber },
  tabLabel: { fontSize: typography.sm, fontWeight: typography.semiBold, color: colors.textPrimary },
  tabCount: { fontSize: typography.base, fontWeight: typography.bold, color: colors.textPrimary, marginTop: 2 },
  tabTextOn: { color: colors.white },

  list: { paddingHorizontal: spacing.base, flexGrow: 1 },
  section: {
    fontSize: typography.sm, fontWeight: typography.bold, color: colors.textSecondary,
    marginBottom: spacing.md, letterSpacing: 0.4,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingTop: 72, gap: spacing.sm, paddingHorizontal: spacing.xl },
  emptyTitle: { fontSize: typography.lg, fontWeight: typography.bold, color: colors.textSecondary },
  emptySub: { fontSize: typography.sm, color: colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  retryBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.base,
    minHeight: 48, paddingHorizontal: spacing.xl, borderRadius: 999, backgroundColor: colors.primary,
  },
  retryText: { fontSize: typography.base, fontWeight: typography.semiBold, color: colors.white },
});
