import React, { useState, useEffect, useCallback, useMemo } from 'react';
import KeyboardSafeView from '../../components/common/KeyboardSafeView';
import {
  View, Text, StyleSheet, FlatList, Platform,
  TouchableOpacity, RefreshControl,
  ScrollView, Linking, ActivityIndicator,
  Modal, Pressable, Animated,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useFocusEffectAfterTransition as useFocusEffect } from '../../navigation/useFocusEffectAfterTransition';
import { useLeadStore } from '../../store/leadStore';
import { useAdminStore } from '../../store/adminStore';
import { useCustomFieldStore } from '../../store/customFieldStore';
import { useLeadCardSettingsStore } from '../../store/leadCardSettingsStore';
import { DynamicLeadCard } from '../../components/leads/DynamicLeadCard';
import { DynamicCustomFields } from '../../components/common';
import { showConfirmModal } from '../../components/common/ConfirmModal';
import { LeadStatus } from '../../types/lead.types';
import { keyboardAvoidingBehavior } from '../../utils/platform';
import { colors } from '../../theme/colors';
import { GlassBackground, GlassSearchBar, glassSurface, glassTokens, activeFill } from '../../components/glass';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import axiosInstance from '../../api/axiosInstance';
import Toast from 'react-native-toast-message';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import AddLeadModal from '../../components/leads/admin/AddLeadModal';
import LeadFilterSheet from '../../components/leads/admin/LeadFilterSheet';
import type { LeadFilters } from '../../components/leads/admin/LeadFilterSheet';
export type { LeadFilters };


// ─────────────────────────────────────────────
const STATUS_COLORS: Record<string, string> = {
  'New': '#6B7280',
  'Interested': '#0EA5E9',
  'Contacted': '#F59E0B',
  'Not Interested': '#6B7280',
  'Pending': '#D97706',
};

type StatusFilter = {
  label: string;
  value: string;
  icon: string;
  color: string;
};

const STATUS_FILTERS: StatusFilter[] = [
  { label: 'All', value: 'All', icon: 'apps-outline', color: '#0EA5E9' },
  { label: 'New', value: 'New', icon: 'list-outline', color: '#0EA5E9' },
  { label: 'Interested', value: 'Interested', icon: 'flame-outline', color: '#0EA5E9' },
  { label: 'Contacted', value: 'Contacted', icon: 'radio-button-on-outline', color: '#F59E0B' },
  { label: 'Not Interested', value: 'Not Interested', icon: 'snow-outline', color: '#64748B' },
  { label: 'Pending', value: 'Pending', icon: 'time-outline', color: '#D97706' },
];


// ─────────────────────────────────────────────
// Date grouping helpers
// ─────────────────────────────────────────────
const formatSectionDate = (dateStr: string): string => {
  const d = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const isSameDay = (a: Date, b: Date) =>
    a.getDate() === b.getDate() &&
    a.getMonth() === b.getMonth() &&
    a.getFullYear() === b.getFullYear();

  if (isSameDay(d, today)) return 'Today';
  if (isSameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const groupLeadsByDate = (leads: any[]) => {
  const groups: Record<string, any[]> = {};
  const order: string[] = [];
  leads.forEach((lead) => {
    const key = formatSectionDate(lead.createdAt);
    if (!groups[key]) { groups[key] = []; order.push(key); }
    groups[key].push(lead);
  });
  return order.map((title) => ({ title, data: groups[title] }));
};

function HighlightText({
  text,
  query,
  textStyle,
}: {
  text: string;
  query: string;
  textStyle?: any;
}) {
  if (!query || !text) return <Text style={textStyle}>{text}</Text>;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <Text style={textStyle}>
      {parts.map((part, i) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <Text key={i} style={{ backgroundColor: '#FFF176', color: '#1A1A2E', fontWeight: '700' }}>
            {part}
          </Text>
        ) : (
          <Text key={i}>{part}</Text>
        )
      )}
    </Text>
  );
}

// ─────────────────────────────────────────────
// AddLeadModal
// ─────────────────────────────────────────────

// Skeleton placeholders: shows the shape of the list while loading
const skel = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.86)', borderRadius: 16, padding: spacing.md,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)',
  },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(14,165,233,0.18)' },
  line: { height: 14, borderRadius: 7, backgroundColor: 'rgba(148,163,184,0.3)' },
});

function LeadSkeleton() {
  const op = React.useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(op, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(op, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [op]);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading leads" style={{ gap: spacing.sm }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Animated.View key={i} style={[skel.card, { opacity: op }]}>
          <View style={skel.avatar} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={[skel.line, { width: '55%' }]} />
            <View style={[skel.line, { width: '35%', height: 10 }]} />
          </View>
          <View style={[skel.line, { width: 56, height: 22, borderRadius: 11 }]} />
        </Animated.View>
      ))}
    </View>
  );
}

// Leads load PAGE_SIZE at a time (infinite scroll) instead of the whole table at once.
const PAGE_SIZE = 40;
const MAX_REVALIDATE = 400; // cap when silently re-fetching already-loaded pages

function buildLeadFilters(
  searchVal: string,
  filterVal: string,
  extraFilters: LeadFilters,
  page: number,
  limit: number,
): Record<string, string> {
  const filters: Record<string, string> = { page: String(page), limit: String(limit) };
  if (searchVal.trim()) {
    filters.search = searchVal.trim();
    return filters;
  }
  // 'All' = every lead (all statuses mixed, no 30-day archive window)
  if (filterVal === 'All') filters.all = 'true';
  else filters.status = filterVal;

  if (extraFilters.dateFrom) filters.dateFrom = extraFilters.dateFrom;
  if (extraFilters.dateTo)   filters.dateTo   = extraFilters.dateTo;

  if (extraFilters.customFields) {
    Object.entries(extraFilters.customFields).forEach(([k, v]) => {
      if (v) filters[`customField_${k}`] = v as string;
    });
  }
  return filters;
}

export default function AdminLeadsScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  // FIX: Previously used fetchLeads from leadStore which hits /leads (getMyLeads).
  // Even though getMyLeads doesn't filter by assignedTo for admins, it shares
  // the Zustand `leads` state with the employee flow — causing stale state issues
  // and subtle scoping bugs in production. Switch to fetchAllLeads from adminStore
  // which hits /admin/leads (getAllLeads) — the purpose-built admin endpoint.
  const { fetchAllLeads, exportLeadsCSV } = useAdminStore();
  const { createLead, softDeleteLead } = useLeadStore(); // still needed for AddLeadModal
  const { fields: customFields, fetchFields } = useCustomFieldStore();
  React.useEffect(() => { fetchFields(); }, []);

  // Lead card settings
  const {
    fields: cardFields,
    fetchSettings: fetchCardSettings,
    hasFetched: cardSettingsFetched,
  } = useLeadCardSettingsStore();

  React.useEffect(() => {
    if (!cardSettingsFetched) {
      fetchCardSettings();
    }
  }, []);

  // ── State ──────────────────────────────────────────────────────────────────
  const [leads, setLeads] = useState<any[]>([]);
  const [allLeadsRef, setAllLeadsRef] = useState<any[]>([]); // unfiltered — for dropdown options
  const [isLoading, setIsLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);          // server-side total for the current tab/search
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const pageRef = React.useRef(1);                          // last page loaded (PAGE_SIZE per page)
  const totalRef = React.useRef(0);
  const leadsRef = React.useRef<any[]>([]);
  const loadingMoreRef = React.useRef(false);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('New');
  const [refreshing, setRefreshing] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const [activeLeadFilters, setActiveLeadFilters] = useState<LeadFilters>({});
  const [todayCount, setTodayCount] = useState<number | null>(null);
  const [isFetching, setIsFetching] = useState(false);   // any in-flight request (incl. background refresh)
  const [searchFocused, setSearchFocused] = useState(false);
  const listRef = React.useRef<FlatList<any>>(null);

  // Per-tab cache so switching status chips shows data instantly (stale-while-revalidate)
  const cacheRef = React.useRef<Record<string, { leads: any[]; total: number }>>({});
  // Guards against slow older responses overwriting newer ones
  const requestIdRef = React.useRef(0);
  // "All leads" (limit 99999) is only needed for filter-sheet dropdowns -> load lazily
  const optionsLoadedRef = React.useRef(false);

  // ── Export CSV state ───────────────────────────────────────────────────────
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFromDate, setExportFromDate] = useState<Date>(new Date());
  const [exportToDate, setExportToDate] = useState<Date>(new Date());
  const [showExportFromPicker, setShowExportFromPicker] = useState(false);
  const [showExportToPicker, setShowExportToPicker] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Flat array for FlatList — headers are inline items (type:'header').
  // No stickyHeaderIndices: that prop + rapidly changing data triggers
  // the same Android native crash as SectionList+stickySectionHeadersEnabled
  // ("addViewAt: failed to insert view into parent, index=N count=0").
  const flatData = useMemo(() => {
    if (!leads.length) return [];

    let grouped: { title: string; data: any[]; total?: number }[];
    if (activeFilter === 'New') {
      grouped = [{ title: 'New Leads', data: leads, total: totalCount }];
    } else {
      grouped = groupLeadsByDate(leads);
    }

    const flat: any[] = [];
    grouped.forEach(({ title, data, total }) => {
      flat.push({ __header: true, title, count: Math.max(data.length, total ?? 0), _id: 'header_' + title });
      data.forEach((lead) => flat.push(lead));
    });
    return flat;
  }, [leads, activeFilter, totalCount]);

  // ── Helpers ────────────────────────────────────────────────────────────────
  const getTodayFilter = React.useCallback(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }, []);

  // Fetch ALL leads — used only for custom-field dropdown options in the
  // filter sheet. Loaded lazily (first time the sheet opens), NOT on every
  // focus / tab change, because it downloads the whole lead table.
  const loadAllLeadsForOptions = React.useCallback(async () => {
    try {
      const res = await fetchAllLeads({ limit: '99999' });
      setAllLeadsRef(res.leads ?? []);
    } catch {
      optionsLoadedRef.current = false; // retry next time
    }
  }, [fetchAllLeads]);

  const openFilterSheet = React.useCallback(() => {
    setShowFilterSheet(true);
    if (!optionsLoadedRef.current) {
      optionsLoadedRef.current = true;
      loadAllLeadsForOptions();
    }
  }, [loadAllLeadsForOptions]);

  // Today's count is independent of status tab -> fetch separately,
  // only on focus / refresh / add / delete (not on every chip tap).
  const loadTodayCount = React.useCallback(async () => {
    try {
      const today = getTodayFilter();
      const res = await fetchAllLeads({ dateFrom: today, dateTo: today, limit: '1' });
      setTodayCount(res.total ?? 0);
    } catch {
      // non-critical
    }
  }, [fetchAllLeads, getTodayFilter]);

  // ── Data fetching ──────────────────────────────────────────────────────────
  // Explicit args — never closes over stale state. All callers pass current values.
  const loadLeads = React.useCallback(async (
    searchVal: string,
    filterVal: string,
    extraFilters: LeadFilters = {},
  ) => {
    const isSearch = !!searchVal.trim();
    const cacheKey = JSON.stringify([filterVal, extraFilters]);
    const cached = !isSearch ? cacheRef.current[cacheKey] : undefined;
    const reqId = ++requestIdRef.current;
    setIsFetching(true);

    loadingMoreRef.current = false;
    setIsLoadingMore(false);

    // When re-validating a cached tab keep as many pages as were already loaded,
    // so the list doesn't snap back to 40 items under the user's thumb.
    const pagesLoaded = cached
      ? Math.max(1, Math.min(Math.ceil(cached.leads.length / PAGE_SIZE), MAX_REVALIDATE / PAGE_SIZE))
      : 1;

    if (cached) {
      // Instant paint from cache, refresh silently in background
      setLeads(cached.leads);
      setTotalCount(cached.total);
      totalRef.current = cached.total;
      pageRef.current = pagesLoaded;
      setIsLoading(false);
    } else {
      // No cache: clear old tab's data right away so UI reacts immediately
      setLeads([]);
      setTotalCount(0);
      totalRef.current = 0;
      pageRef.current = 1;
      setIsLoading(true);
    }

    try {
      const filters = buildLeadFilters(searchVal, filterVal, extraFilters, 1, pagesLoaded * PAGE_SIZE);

      const mainRes = await fetchAllLeads(filters);
      if (reqId !== requestIdRef.current) return; // a newer request superseded this one

      const list = mainRes.leads ?? [];
      const total = mainRes.total ?? list.length;
      if (!isSearch) cacheRef.current[cacheKey] = { leads: list, total };
      pageRef.current = pagesLoaded;
      totalRef.current = total;
      setTotalCount(total);
      setLeads(list);
    } catch (err: any) {
      if (reqId !== requestIdRef.current) return;
      console.error('AdminLeadsScreen loadLeads error:', err?.response?.data ?? err.message);
      if (!cached) { setLeads([]); setTotalCount(0); totalRef.current = 0; }
    } finally {
      if (reqId === requestIdRef.current) { setIsLoading(false); setIsFetching(false); }
    }
  }, [fetchAllLeads]);

  // ── Effects ────────────────────────────────────────────────────────────────
  // useFocusEffect handles ALL loads (initial mount + back-navigation).
  // useEffect only fires on user-driven search/filter changes after mount.
  // Refs carry latest values into the focus callback without recreating it.
  const searchRef = React.useRef(search);
  const filterRef = React.useRef(activeFilter);
  const extraFiltersRef = React.useRef(activeLeadFilters);
  React.useEffect(() => { searchRef.current = search; }, [search]);
  React.useEffect(() => { filterRef.current = activeFilter; }, [activeFilter]);
  React.useEffect(() => { extraFiltersRef.current = activeLeadFilters; }, [activeLeadFilters]);

  React.useEffect(() => { leadsRef.current = leads; }, [leads]);

  // Infinite scroll: fetch the next PAGE_SIZE leads for whatever tab / search / filters are active.
  const loadMore = React.useCallback(async () => {
    if (loadingMoreRef.current) return;
    if (leadsRef.current.length === 0 || leadsRef.current.length >= totalRef.current) return;

    const reqId = requestIdRef.current;          // snapshot: a newer loadLeads() invalidates us
    const searchVal = searchRef.current;
    const filterVal = filterRef.current;
    const extra = extraFiltersRef.current;
    const nextPage = pageRef.current + 1;

    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    try {
      const res = await fetchAllLeads(buildLeadFilters(searchVal, filterVal, extra, nextPage, PAGE_SIZE));
      if (reqId !== requestIdRef.current) return;

      const incoming = res.leads ?? [];
      const seen = new Set(leadsRef.current.map((l) => l._id));
      const merged = [...leadsRef.current, ...incoming.filter((l) => !seen.has(l._id))];
      // Nothing new came back -> stop asking (total was stale, e.g. after a delete).
      const total = incoming.length === 0 ? merged.length : (res.total ?? merged.length);

      pageRef.current = nextPage;
      totalRef.current = total;
      leadsRef.current = merged;
      setTotalCount(total);
      setLeads(merged);
      if (!searchVal.trim()) {
        cacheRef.current[JSON.stringify([filterVal, extra])] = { leads: merged, total };
      }
    } catch {
      // keep what we have; the next scroll to the end retries
    } finally {
      if (reqId === requestIdRef.current) {
        loadingMoreRef.current = false;
        setIsLoadingMore(false);
      }
    }
  }, [fetchAllLeads]);

  useFocusEffect(
    React.useCallback(() => {
      // Dashboard card navigation: AdminLeads { filterStatus: 'New' | 'All' | 'Pending' }
      if (route.params?.openAdd) {
        setShowAddModal(true);
        navigation.setParams({ openAdd: undefined });
      }
      const incoming = route.params?.filterStatus;
      if (incoming && STATUS_FILTERS.some((f) => f.value === incoming)) {
        filterRef.current = incoming;
        searchRef.current = '';
        extraFiltersRef.current = {};
        setActiveFilter(incoming);
        setSearch('');
        setActiveLeadFilters({});
        navigation.setParams({ filterStatus: undefined, ts: undefined }); // consume once
      }
      loadLeads(searchRef.current, filterRef.current, extraFiltersRef.current);
      loadTodayCount();
      optionsLoadedRef.current = false; // refresh dropdown options next time sheet opens
    }, [loadLeads, loadTodayCount, route.params?.filterStatus, route.params?.ts])
  );

  // Status chip / advanced filter change -> load IMMEDIATELY (no debounce).
  const filterFiredOnce = React.useRef(false);
  useEffect(() => {
    if (!filterFiredOnce.current) { filterFiredOnce.current = true; return; }
    // Jump to top first so the skeleton / new list never inherits the old scroll offset
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    loadLeads(search, activeFilter, activeLeadFilters);
  }, [activeFilter, activeLeadFilters]);

  // Search typing -> debounce only here.
  const searchFiredOnce = React.useRef(false);
  useEffect(() => {
    if (!searchFiredOnce.current) { searchFiredOnce.current = true; return; }
    const t = setTimeout(() => loadLeads(search, activeFilter, activeLeadFilters), 400);
    return () => clearTimeout(t);
  }, [search]);

  const onRefresh = async () => {
    setRefreshing(true);
    cacheRef.current = {};
    await Promise.all([loadLeads(search, activeFilter, activeLeadFilters), loadTodayCount()]);
    setRefreshing(false);
  };

  const handleLeadAdded = async (leadName: string) => {
    Toast.show({
      type: 'success',
      text1: 'Lead Added',
      text2: `${leadName} has been added successfully`,
      visibilityTime: 2500,
    });
    cacheRef.current = {};
    optionsLoadedRef.current = false;
    await Promise.all([loadLeads(search, activeFilter, activeLeadFilters), loadTodayCount()]);
  };



  const enabledCardFields = useMemo(
    () => [...cardFields].filter((f) => f.enabled).sort((a, b) => a.order - b.order),
    [cardFields]
  );

  const renderLead = useCallback(({ item }: { item: any }) => {
    const handleDelete = () => {
      showConfirmModal({
        title: 'Delete Lead',
        message: `"${item.name}" ko delete karna chahte ho? Yeh Archive mein chala jayega.`,
        confirmText: 'Delete',
        cancelText: 'Cancel',
        destructive: true,
        onConfirm: async () => {
          try {
            await softDeleteLead(item._id);
            setLeads((prev) => prev.filter((l) => l._id !== item._id));
            totalRef.current = Math.max(0, totalRef.current - 1);
            setTotalCount((t) => Math.max(0, t - 1));
            Object.keys(cacheRef.current).forEach((k) => {
              const c = cacheRef.current[k];
              cacheRef.current[k] = { leads: c.leads.filter((l) => l._id !== item._id), total: Math.max(0, c.total - 1) };
            });
            loadTodayCount();
            Toast.show({ type: 'success', text1: 'Lead Deleted' });
          } catch {
            Toast.show({ type: 'error', text1: 'Delete Failed', text2: 'Please try again.' });
          }
        },
      });
    };

    return (
      <DynamicLeadCard
        lead={item}
        cardFields={enabledCardFields}
        onPress={() => navigation.navigate('AdminLeadDetail', { leadId: item._id })}
        assignedToName={item.assignedTo?.name || 'Unassigned'}
        searchQuery={search}
        extraActions={
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={handleDelete}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={`Delete lead ${item.name ?? ''}`.trim()}
          >
            <Ionicons name="trash-outline" size={16} color="#EF4444" />
          </TouchableOpacity>
        }
      />
    );
  }, [enabledCardFields, search, navigation, softDeleteLead, loadTodayCount]);

  const keyExtractor = useCallback((item: any) => item._id, []);

  const renderListItem = useCallback(({ item }: { item: any }) => {
    if (item.__header) {
      const g = glassTokens();
      return (
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleWrap}>
            <View style={[styles.sectionDot, { backgroundColor: item.title === 'Yesterday' ? '#F59E0B' : colors.primary }]} />
            <Text style={[styles.sectionTitle, { color: g.ink }]}>{item.title}</Text>
          </View>
          <View style={[glassSurface(999), styles.sectionCountPill]}>
            <Text style={[styles.sectionCount, { color: g.body }]}>{item.count}</Text>
          </View>
        </View>
      );
    }
    return renderLead({ item });
  }, [renderLead, colors.id]);

  // ── Export CSV handler (ArchiveScreen pattern) ────────────────────────────
  const handleExportCSV = React.useCallback(async () => {
    setIsExporting(true);
    try {
      const pad = (n: number) => String(n).padStart(2, '0');
      const fromStr = `${exportFromDate.getFullYear()}-${pad(exportFromDate.getMonth() + 1)}-${pad(exportFromDate.getDate())}`;
      const toStr = `${exportToDate.getFullYear()}-${pad(exportToDate.getMonth() + 1)}-${pad(exportToDate.getDate())}`;

      const csvContent = await exportLeadsCSV(fromStr, toStr);

      const fileName = `Leads_Export_${fromStr}_to_${toStr}.csv`;

      if (Platform.OS === 'web') {
        // ── Web: Blob download ──
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else {
        // ── Mobile: File save + Share sheet ──
        const fileUri = FileSystem.documentDirectory + fileName;
        await FileSystem.writeAsStringAsync(fileUri, csvContent, {
          encoding: FileSystem.EncodingType.UTF8,
        });

        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'text/csv',
            dialogTitle: 'Save or Share Leads Export',
            UTI: 'public.comma-separated-values-text',
          });
        } else {
          Toast.show({ type: 'info', text1: 'File saved', text2: fileName });
        }
      }

      Toast.show({ type: 'success', text1: 'Leads exported successfully' });
      setShowExportModal(false);
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Export failed', text2: err?.message ?? 'Try again' });
    } finally {
      setIsExporting(false);
    }
  }, [exportFromDate, exportToDate, exportLeadsCSV]);

  const activeFilterMeta = STATUS_FILTERS.find((f) => f.value === activeFilter) ?? STATUS_FILTERS[0];
  const isSearching = !!search.trim();
  const activeFilterCount =
    (activeLeadFilters.dateFrom || activeLeadFilters.dateTo ? 1 : 0) +
    Object.values(activeLeadFilters.customFields ?? {}).filter(Boolean).length;

  const subtitleText = isSearching
    ? `${totalCount} result${totalCount === 1 ? '' : 's'} for "${search.trim()}"`
    : isLoading && !leads.length
      ? ' '
      : `${totalCount} ${activeFilter === 'All' ? '' : activeFilter + ' '}lead${totalCount === 1 ? '' : 's'}`;

  const clearSearchAndFilters = () => {
    setSearch('');
    setActiveLeadFilters({});
  };

  const g = glassTokens();

  return (
    <GlassBackground>
      <SafeAreaView style={styles.safeArea} edges={['top']}>

        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: g.ink }]} accessibilityRole="header">Leads</Text>
            <View style={styles.subRow}>
              <Text style={[styles.subText, { color: g.body }]} numberOfLines={1}>{subtitleText}</Text>
              {!isSearching && todayCount !== null && (
                <Text style={[styles.subText, { color: g.body }]}>  •  {todayCount} today</Text>
              )}
              {/* Fixed-size slot: spinner toggles opacity only, so nothing below shifts */}
              <View style={styles.fetchSlot} pointerEvents="none">
                <ActivityIndicator size="small" color={colors.primary}
                  animating={isFetching && leads.length > 0}
                  style={{ opacity: isFetching && leads.length > 0 ? 1 : 0, transform: [{ scale: 0.75 }] }} />
              </View>
            </View>
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity style={styles.iconBtn} onPress={() => setShowExportModal(true)}
              accessibilityRole="button" accessibilityLabel="Export leads" activeOpacity={0.7}>
              <Ionicons name="cloud-download-outline" size={22} color={g.emerald} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={openFilterSheet}
              accessibilityRole="button"
              accessibilityLabel={activeFilterCount > 0 ? `Filters, ${activeFilterCount} applied` : 'Filters'} activeOpacity={0.7}
            >
              <Ionicons name="options-outline" size={22} color={g.primaryDark} />
              {activeFilterCount > 0 && (
                <View style={styles.filterBadge}>
                  <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={() => setShowAddModal(true)}
              accessibilityRole="button" accessibilityLabel="Add lead" activeOpacity={0.7}>
              <Ionicons name="person-add-outline" size={22} color={colors.primary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Search */}
        <View style={styles.searchWrap}>
          <GlassSearchBar
            value={search}
            onChangeText={setSearch}
            placeholder="Search by name or phone..."
            accessibilityLabel="Search leads by name or phone"
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
          />
        </View>

        {/* Status chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersContainer}
          style={styles.filtersScroll}
          keyboardShouldPersistTaps="handled"
        >
          {STATUS_FILTERS.map((f) => {
            const isActive = activeFilter === f.value && !isSearching;
            return (
              <TouchableOpacity
                key={f.value}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={`${f.label} leads`}
                style={[
                  styles.filterChip,
                  isActive ? [styles.filterChipActive, { backgroundColor: activeFill(), borderColor: activeFill() }] : glassSurface(999),
                ]}
                onPress={() => {
                  if (isSearching) setSearch('');
                  setActiveFilter(f.value);
                }}
                activeOpacity={0.7}
              >
                <Ionicons name={f.icon as any} size={15} color={isActive ? '#fff' : f.color} />
                <Text style={[styles.filterText, { color: isActive ? '#fff' : g.body, fontWeight: isActive ? '700' : '600' }]}>
                  {f.label}
                </Text>
                {isActive && (
                  <View style={[styles.chipCount, { opacity: isLoading ? 0 : 1 }]}>
                    <Text style={styles.chipCountText}>{isLoading ? '00' : totalCount > 999 ? '999+' : totalCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Active advanced-filters bar */}
        {activeFilterCount > 0 && !isSearching && (
          <View style={styles.activeFiltersBar}>
            <Ionicons name="funnel" size={13} color={colors.primary} />
            <Text style={styles.activeFiltersText}>
              {activeFilterCount} filter{activeFilterCount > 1 ? 's' : ''} applied
            </Text>
            <TouchableOpacity onPress={() => setActiveLeadFilters({})}
              hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
              accessibilityRole="button" accessibilityLabel="Clear applied filters">
              <Text style={styles.activeFiltersClear}>Clear</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Leads List — FlatList with inline header items.
             Both SectionList+stickySectionHeadersEnabled AND FlatList+stickyHeaderIndices
             trigger Android native crash ("addViewAt: failed to insert view into parent")
             when data changes rapidly. Plain FlatList with no sticky props is crash-free. */}
        <FlatList
          ref={listRef}
          data={flatData}
          keyExtractor={keyExtractor}
          renderItem={renderListItem}
          extraData={enabledCardFields}
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          ListFooterComponent={
            isLoadingMore ? (
              <View style={{ paddingVertical: 18, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            ) : null
          }
          removeClippedSubviews={false}
          maxToRenderPerBatch={12}
          updateCellsBatchingPeriod={30}
          windowSize={11}
          initialNumToRender={12}
          contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} tintColor={colors.primary} />}
          ListEmptyComponent={
            isLoading ? (
              <LeadSkeleton />
            ) : (
              <View style={styles.emptyState}>
                <View style={[styles.emptyIconWrap, { backgroundColor: `${activeFilterMeta.color}15` }]}>
                  <Ionicons
                    name={(isSearching ? 'search-outline' : activeFilterMeta.icon) as any}
                    size={34}
                    color={activeFilterMeta.color}
                  />
                </View>
                <Text style={styles.emptyText}>
                  {isSearching
                    ? 'No matching leads'
                    : `No ${activeFilter === 'All' ? '' : activeFilter + ' '}leads found`}
                </Text>
                <Text style={styles.emptySub}>
                  {isSearching
                    ? `Nothing found for "${search.trim()}". Try a different name or number.`
                    : activeFilterCount > 0
                      ? 'No leads match the applied filters.'
                      : 'New leads will show up here.'}
                </Text>
                {(isSearching || activeFilterCount > 0) ? (
                  <TouchableOpacity style={styles.emptyBtn} onPress={clearSearchAndFilters} activeOpacity={0.8} accessibilityRole="button">
                    <Text style={styles.emptyBtnText}>Clear search & filters</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity style={styles.emptyBtn} onPress={() => setShowAddModal(true)} activeOpacity={0.8} accessibilityRole="button">
                    <Ionicons name="person-add" size={15} color={colors.white} />
                    <Text style={styles.emptyBtnText}>Add a lead</Text>
                  </TouchableOpacity>
                )}
              </View>
            )
          }
        />

        <LeadFilterSheet
          visible={showFilterSheet}
          onClose={() => setShowFilterSheet(false)}
          onApply={(f) => {
            setActiveLeadFilters(f);
          }}
          initialFilters={activeLeadFilters}
          customFieldDefs={customFields}
          leads={allLeadsRef}
        />

        <AddLeadModal
          visible={showAddModal}
          onClose={() => setShowAddModal(false)}
          onSuccess={handleLeadAdded}
        />

        {/* ── Export CSV Modal ── */}
        <Modal
          visible={showExportModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowExportModal(false)}
        >
          <Pressable style={styles.exportOverlay} onPress={() => setShowExportModal(false)}>
            <Pressable style={styles.exportSheet} onPress={() => {}} accessibilityViewIsModal>
              {/* Title */}
              <View style={styles.exportHeader}>
                <Ionicons name="download-outline" size={22} color="#059669" />
                <Text style={styles.exportTitle} accessibilityRole="header">Export Leads to CSV</Text>
              </View>
              <Text style={styles.exportSubtitle}>
                Select date range based on lead creation date
              </Text>

              {/* From Date */}
              <Text style={styles.exportLabel}>From Date</Text>
              <TouchableOpacity
                style={styles.exportDateBtn}
                onPress={() => setShowExportFromPicker(true)}
                accessibilityRole="button"
                accessibilityLabel={`From date ${exportFromDate.toLocaleDateString('en-IN')}. Tap to change`}
              >
                <Ionicons name="calendar-outline" size={18} color={colors.primary} />
                <Text style={styles.exportDateText}>
                  {exportFromDate.toLocaleDateString('en-IN', {
                    day: '2-digit', month: 'short', year: 'numeric',
                  })}
                </Text>
              </TouchableOpacity>
              {showExportFromPicker && (
                <DateTimePicker
                  value={exportFromDate}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  maximumDate={exportToDate}
                  onChange={(_e, date) => {
                    setShowExportFromPicker(Platform.OS === 'ios');
                    if (date) setExportFromDate(date);
                  }}
                />
              )}

              {/* To Date */}
              <Text style={[styles.exportLabel, { marginTop: spacing.md }]}>To Date</Text>
              <TouchableOpacity
                style={styles.exportDateBtn}
                onPress={() => setShowExportToPicker(true)}
                accessibilityRole="button"
                accessibilityLabel={`To date ${exportToDate.toLocaleDateString('en-IN')}. Tap to change`}
              >
                <Ionicons name="calendar-outline" size={18} color={colors.primary} />
                <Text style={styles.exportDateText}>
                  {exportToDate.toLocaleDateString('en-IN', {
                    day: '2-digit', month: 'short', year: 'numeric',
                  })}
                </Text>
              </TouchableOpacity>
              {showExportToPicker && (
                <DateTimePicker
                  value={exportToDate}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  minimumDate={exportFromDate}
                  maximumDate={new Date()}
                  onChange={(_e, date) => {
                    setShowExportToPicker(Platform.OS === 'ios');
                    if (date) setExportToDate(date);
                  }}
                />
              )}

              {/* Buttons */}
              <View style={styles.exportActions}>
                <TouchableOpacity
                  style={styles.exportCancelBtn}
                  onPress={() => setShowExportModal(false)}
                  disabled={isExporting}
                >
                  <Text style={styles.exportCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.exportConfirmBtn, isExporting && { opacity: 0.6 }]}
                  onPress={handleExportCSV}
                  disabled={isExporting}
                  accessibilityRole="button"
                  accessibilityLabel="Export CSV"
                  accessibilityState={{ disabled: isExporting, busy: isExporting }}
                >
                  {isExporting ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="download-outline" size={16} color="#fff" />
                      <Text style={styles.exportConfirmText}>Export CSV</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </Modal>

      </SafeAreaView>
    </GlassBackground>
  );
}

// ─────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────
const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: colors.background },
  safeArea: { flex: 1 },
  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingHorizontal: spacing.base,
    paddingTop: spacing.sm, paddingBottom: spacing.sm,
  },
  subRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2, height: 20 },
  fetchSlot: { width: 22, height: 20, marginLeft: 4, alignItems: 'center', justifyContent: 'center' },
  subText: { fontSize: 12, fontWeight: '500', flexShrink: 1 },
  subDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.textLight, marginHorizontal: 7 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.3, lineHeight: 30 },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  searchWrap: { marginHorizontal: spacing.base, marginBottom: 2 },
  filterChipActive: {
    backgroundColor: colors.primary, borderRadius: 999, borderWidth: 1, borderColor: colors.primary,
  },
  countInline: { fontSize: typography.sm, fontWeight: typography.medium, color: colors.textSecondary },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 14, height: 36, borderRadius: 999,
    backgroundColor: colors.primary,
    elevation: 3, shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 6,
  },
  addBtnText: { fontSize: 12, fontWeight: '700', color: '#fff' },
  bulkDeleteBtn: {
    backgroundColor: '#FFF0F0', padding: spacing.sm,
    borderRadius: 10, borderWidth: 1, borderColor: '#FFCDD2',
  },
  exportBtn: {
    width: 44, height: 44, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#047857' + '40',
  },

  // Export Modal
  exportOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  exportSheet: {
    width: '100%', backgroundColor: colors.white,
    borderRadius: 18, padding: spacing.lg,
    elevation: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15, shadowRadius: 12,
  },
  exportHeader: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    marginBottom: 4,
  },
  exportTitle: {
    fontSize: typography.lg, fontWeight: typography.bold,
    color: colors.textPrimary,
  },
  exportSubtitle: {
    fontSize: typography.sm, color: colors.textSecondary,
    marginBottom: spacing.lg,
  },
  exportLabel: {
    fontSize: typography.sm, fontWeight: typography.semiBold,
    color: colors.textPrimary, marginBottom: spacing.xs,
  },
  exportDateBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.primaryLight, borderRadius: 10,
    paddingHorizontal: spacing.md, minHeight: 48,
    borderWidth: 1, borderColor: colors.primary + '30',
  },
  exportDateText: {
    fontSize: typography.base, color: colors.textPrimary,
    fontWeight: typography.medium,
  },
  exportActions: {
    flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg,
  },
  exportCancelBtn: {
    flex: 1, minHeight: 48, justifyContent: 'center', borderRadius: 10,
    borderWidth: 1, borderColor: colors.border,
    alignItems: 'center',
  },
  exportCancelText: {
    fontSize: typography.base, color: colors.textSecondary,
    fontWeight: typography.medium,
  },
  exportConfirmBtn: {
    flex: 2, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: spacing.xs,
    backgroundColor: '#047857', minHeight: 48,
    borderRadius: 10,
  },
  exportConfirmText: {
    fontSize: typography.base, color: '#fff',
    fontWeight: typography.bold,
  },
  filterIconBtn: {
    width: 44, height: 44, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primaryLight, borderWidth: 1, borderColor: colors.primary + '40',
    position: 'relative',
  },
  filterIconBtnActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary + '15',
  },
  filterBadge: {
    position: 'absolute', top: 0, right: 0,
    minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: colors.background,
  },
  filterBadgeText: { fontSize: 11, fontWeight: '700', color: colors.white },
  deleteBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchContainer: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.white, marginHorizontal: spacing.base,
    marginBottom: spacing.xs, borderRadius: 14, height: 48,
    paddingHorizontal: spacing.md,
    gap: spacing.sm, borderWidth: 1, borderColor: colors.border,
    elevation: 1, shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3,
  },
  searchContainerFocused: { borderColor: colors.primary, borderWidth: 1.5 },
  searchInput: { flex: 1, fontSize: typography.base, color: colors.textPrimary, paddingVertical: 0 },

  filtersScroll: { flexGrow: 0, flexShrink: 0 },
  filtersContainer: {
    paddingHorizontal: spacing.base, paddingVertical: 10,
    gap: spacing.sm, flexDirection: 'row', alignItems: 'center',
  },
  filterChip: {
    paddingHorizontal: 14, paddingVertical: 6,
    flexDirection: 'row', alignItems: 'center', gap: 6,
    minHeight: 40, justifyContent: 'center',
  },
  filterText: { fontSize: typography.sm, color: colors.textSecondary, fontWeight: typography.medium },

  listContent: {
    paddingHorizontal: spacing.base, paddingBottom: spacing.xl,
    paddingTop: spacing.xs, gap: 10,
  },
  leadCard: {
    backgroundColor: colors.white, borderRadius: 14,
    flexDirection: 'row',
    elevation: 2, shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4,
  },
  colorBar: { width: 4 },
  cardContent: { flex: 1, padding: spacing.md, gap: spacing.xs },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor:'#0EA5E9' , justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { fontSize: typography.md, fontWeight: typography.bold, color: colors.primary },
  leadInfo: { flex: 1 },
  leadName: { fontSize: typography.base, fontWeight: typography.semiBold, color: colors.textPrimary },
  leadPhone: { fontSize: typography.sm, color: colors.textSecondary },
  statusBadge: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: 8 },
  statusText: { fontSize: typography.xs, fontWeight: typography.semiBold },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  assignedChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  assignedText: { fontSize: typography.xs, color: colors.textSecondary, maxWidth: 120 },
  actionBtns: { flexDirection: 'row', gap: spacing.sm },
  actionBtn: { backgroundColor: colors.primaryLight, padding: spacing.sm, borderRadius: 8 },
  waBtn: { backgroundColor: '#E8FFF1' },
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 2, paddingTop: spacing.sm, paddingBottom: 2,
  },
  sectionTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionDot: { width: 8, height: 8, borderRadius: 4 },
  sectionTitle: { fontSize: 14, fontWeight: '700' },
  sectionCountPill: { paddingHorizontal: 10, paddingVertical: 2 },
  sectionCount: { fontSize: 11, fontWeight: '700', fontFamily: 'monospace' },
  emptyState: { alignItems: 'center', paddingTop: 80, paddingHorizontal: spacing.xl, gap: spacing.sm },
  emptyIconWrap: {
    width: 76, height: 76, borderRadius: 38,
    alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs,
  },
  emptySub: { fontSize: typography.sm, color: colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  emptyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm,
    backgroundColor: colors.primary, paddingHorizontal: spacing.lg, minHeight: 48, borderRadius: 12,
  },
  emptyBtnText: { fontSize: typography.sm, fontWeight: typography.bold, color: colors.white },
  chipCount: {
    minWidth: 24, height: 18, borderRadius: 9, paddingHorizontal: 6, backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center', justifyContent: 'center',
  },
  chipCountText: { fontSize: 10, fontWeight: '700', color: '#fff', fontFamily: 'monospace' },
  activeFiltersBar: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginHorizontal: spacing.base, marginBottom: spacing.xs,
    paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.7)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)',
  },
  activeFiltersText: { flex: 1, fontSize: typography.xs, color: colors.primary, fontWeight: typography.semiBold },
  activeFiltersClear: { fontSize: typography.xs, color: colors.primary, fontWeight: typography.bold },
  emptyText: { fontSize: typography.lg, color: colors.textSecondary, fontWeight: typography.semiBold },
  customFieldRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  customFieldLabel: { fontSize: typography.xs, color: colors.textLight, fontWeight: '600' },
  customFieldValue: { fontSize: typography.xs, color: colors.textSecondary },
});
