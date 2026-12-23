import React from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Pressable,
  Alert, RefreshControl, ScrollView, Animated,
  ActivityIndicator, AccessibilityInfo,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { usePropertyStore, Property } from '../../store/propertyStore';
import { colors } from '../../theme/colors';
import { GlassBackground, GlassSearchBar, glassSurface, glassTokens, MONO, activeFill } from '../../components/glass';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { PropertyRowCard } from '../../components/properties/PropertyRowCard';
// legacy import: the plain 'expo-file-system' import breaks documentDirectory /
// writeAsStringAsync on newer Expo SDKs (SDK 54)
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

// ── API cache: data fresh hai to focus par dobara call nahi hoti ──────────────
const STALE_MS = 2 * 60 * 1000;            // 2 minute
let lastFetchedAt = 0;                     // module level → screen switch par bhi yaad rehta hai
export const invalidatePropertiesCache = () => { lastFetchedAt = 0; };

// ── Constants ─────────────────────────────────────────────────────────────────
type Range = { label: string; min: number | null; max: number | null };

const SALE_BUDGETS: Range[] = [
  { label: 'Under ₹25 L',  min: null,     max: 2500000 },
  { label: '₹25 – 50 L',   min: 2500000,  max: 5000000 },
  { label: '₹50 L – 1 Cr', min: 5000000,  max: 10000000 },
  { label: '₹1 – 2 Cr',    min: 10000000, max: 20000000 },
  { label: 'Above ₹2 Cr',  min: 20000000, max: null },
];

const RENT_BUDGETS: Range[] = [
  { label: 'Under ₹10K', min: null,  max: 10000 },
  { label: '₹10 – 20K',  min: 10000, max: 20000 },
  { label: '₹20 – 40K',  min: 20000, max: 40000 },
  { label: '₹40 – 70K',  min: 40000, max: 70000 },
  { label: 'Above ₹70K', min: 70000, max: null },
];

const INTENTS = [
  { key: 'sale', label: 'Sale', icon: 'pricetag-outline' },
  { key: 'rent', label: 'Rent', icon: 'key-outline' },
];

const TYPES = [
  { key: 'flat',       label: 'Flat',       icon: 'home-outline' },
  { key: 'shop',       label: 'Shop',       icon: 'storefront-outline' },
  { key: 'plot',       label: 'Plot',       icon: 'map-outline' },
  { key: 'commercial', label: 'Commercial', icon: 'business-outline' },
];

// BHK tumhare AddProperty ke `propertyType` field mein save hota hai
const BHK_CHIPS = [
  { key: '1rk',    label: '1 RK' },
  { key: '1bhk',   label: '1 BHK' },
  { key: '1.5bhk', label: '1.5 BHK' },
  { key: '2bhk',   label: '2 BHK' },
  { key: '2.5bhk', label: '2.5 BHK' },
  { key: '3bhk',   label: '3 BHK' },
  { key: '3.5bhk', label: '3.5 BHK' },
  { key: '4bhk+',  label: '4 BHK+' },
];

// Top segmented tabs: All / Ready to Move / Under Construction
type PossessionTab = 'all' | 'ready' | 'construction';
const POSSESSION_TABS: { key: PossessionTab; label: string }[] = [
  { key: 'all',          label: 'All' },
  { key: 'ready',        label: 'Ready to Move' },
  { key: 'construction', label: 'Under Construction' },
];
const matchesPossession = (item: any, tab: PossessionTab) => {
  if (tab === 'all') return true;
  const v = String(item?.possession ?? '').toLowerCase();
  return tab === 'ready' ? v.includes('ready') : v.includes('construction');
};

const HERO_HEIGHT = 150;

// ── Helpers ───────────────────────────────────────────────────────────────────
const parsePrice = (raw: any): number | null => {
  const n = parseFloat(String(raw ?? '').replace(/[^0-9.]/g, ''));
  return isNaN(n) ? null : n;
};

const typeKey = (item: any): string =>
  String(item?.propertyType ?? '').replace(/\s+/g, '').toLowerCase();

const getBhkKey = (item: any): string => {
  const k = typeKey(item);
  return /^4bhk/.test(k) ? '4bhk+' : k;          // "4BHK" / "4BHK+" dono 4 BHK+ mein
};

const isFlat = (item: any) => {
  const k = typeKey(item);
  return k === 'flat' || BHK_CHIPS.some((c) => c.key === getBhkKey(item));
};

const matchesType = (item: any, key: string) =>
  key === 'flat' ? isFlat(item) : typeKey(item) === key;

// ── Reduced-motion aware pulse (used by skeletons) ────────────────────────────
function usePulse() {
  const opacity = React.useRef(new Animated.Value(1)).current;

  React.useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;

    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled || reduce) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, { toValue: 0.45, duration: 800, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 1,    duration: 800, useNativeDriver: true }),
        ])
      );
      loop.start();
    });

    return () => { cancelled = true; loop?.stop(); };
  }, [opacity]);

  return opacity;
}

// ── Skeleton loading (sirf pehli load par) ────────────────────────────────────
const Bone = ({ style }: { style: any }) => <View style={[styles.bone, style]} />;

const SkeletonCard = () => (
  <View style={[glassSurface(16), { padding: 12, marginBottom: 10 }]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Bone style={{ height: 11, width: '25%' }} />
        <Bone style={{ height: 16, width: '70%', marginTop: 10 }} />
        <Bone style={{ height: 12, width: '50%', marginTop: 8 }} />
        <Bone style={{ height: 18, width: '40%', marginTop: 12 }} />
      </View>
      <Bone style={{ height: 96, width: 96, borderRadius: 14 }} />
    </View>
  </View>
);

const SkeletonList = ({ bottomInset }: { bottomInset: number }) => {
  const opacity = usePulse();
  return (
    <Animated.View
      style={{ opacity, padding: spacing.base, paddingBottom: bottomInset }}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading properties"
      accessibilityState={{ busy: true }}
    >
      {[0, 1, 2].map((i) => <SkeletonCard key={i} />)}
    </Animated.View>
  );
};

// ── Filter building blocks ────────────────────────────────────────────────────
const FilterChip = ({
  label, icon, active, onPress, iconColor,
}: { label: string; icon?: string; active: boolean; onPress: () => void; iconColor?: string }) => (
  <TouchableOpacity
    style={[styles.fChip, active && styles.fChipActive, active && { backgroundColor: activeFill(), borderColor: activeFill() }]}
    onPress={onPress}
    activeOpacity={0.8}
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ selected: active }}
  >
    {icon ? <Ionicons name={icon as any} size={14} color={active ? '#fff' : (iconColor ?? colors.primary)} /> : null}
    <Text style={[styles.fChipText, active && { color: '#fff', fontWeight: '700' }]}>{label}</Text>
  </TouchableOpacity>
);

// nested = upar wale filter ke "andar" dikhta hai (indent + left line)
const FilterRow = ({
  label, nested, children,
}: { label: string; nested?: boolean; children: React.ReactNode }) => (
  <View style={[styles.fRow, nested && styles.fRowNested]}>
    <Text style={styles.fLabel}>{label}</Text>
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.fChips}
    >
      {children}
    </ScrollView>
  </View>
);

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function AdminPropertiesScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { properties, stats, isLoading, fetchProperties, fetchStats, deleteProperty, exportCSV } = usePropertyStore();

  const [search, setSearch] = React.useState('');
  const [intent, setIntent] = React.useState<string | null>(null);        // sale | rent
  const [budgetIdx, setBudgetIdx] = React.useState<number | null>(null);  // intent ke andar
  const [typeF, setTypeF] = React.useState<string | null>(null);          // flat | shop | plot | commercial
  const [bhkF, setBhkF] = React.useState<string | null>(null);            // type=flat ke andar
  const [filtersOpen, setFiltersOpen] = React.useState(false);   // closed by default
  const [tab, setTab] = React.useState<PossessionTab>('all');
  const [refreshing, setRefreshing] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  // Refresh ke time store list khali kare to bhi purani list dikhti rahe → rows upar-neeche nahi bhaagengi
  const lastGood = React.useRef<Property[]>([]);
  if (properties.length > 0) lastGood.current = properties;
  const data = properties.length > 0 ? properties : (isLoading ? lastGood.current : properties);

  const load = React.useCallback(async () => {
    await Promise.all([fetchProperties({}), fetchStats()]);
    lastFetchedAt = Date.now();
  }, [fetchProperties, fetchStats]);

  // Focus par: data fresh hai to API call nahi
  useFocusEffect(React.useCallback(() => {
    if (Date.now() - lastFetchedAt >= STALE_MS) load();
  }, [load]));

  // Pull-to-refresh = force refresh
  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  }, [load]);

  const budgets = intent === 'rent' ? RENT_BUDGETS : SALE_BUDGETS;
  const budget = budgetIdx != null ? budgets[budgetIdx] : null;

  const toggleIntent = (key: string) => {
    setIntent((cur) => (cur === key ? null : key));
    setBudgetIdx(null);                           // sale/rent ke budget alag hote hain
  };
  const toggleType = (key: string) => {
    setTypeF((cur) => (cur === key ? null : key));
    setBhkF(null);
  };

  const activeCount = [intent, budgetIdx, typeF, bhkF].filter((v) => v != null).length;
  const isFiltering = search.trim() !== '' || activeCount > 0;

  const clearFilters = () => {
    setSearch(''); setIntent(null); setBudgetIdx(null); setTypeF(null); setBhkF(null);
  };

  // everything except the possession tab (so tab counts stay meaningful)
  const baseFiltered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((p) => {
      if (intent != null && String((p as any).listingType ?? '').toLowerCase() !== intent) return false;
      if (budget) {
        const price = parsePrice(p.price);
        if (price == null) return false;
        if (budget.min != null && price < budget.min) return false;
        if (budget.max != null && price > budget.max) return false;
      }
      if (typeF != null && !matchesType(p, typeF)) return false;
      if (bhkF != null && getBhkKey(p) !== bhkF) return false;
      if (!q) return true;
      return (
        (p.projectName ?? '').toLowerCase().includes(q) ||
        (p.location ?? '').toLowerCase().includes(q) ||
        (p.propertyType ?? '').toLowerCase().includes(q)
      );
    });
  }, [data, search, intent, budget, typeF, bhkF]);

  const tabCounts = React.useMemo(() => ({
    all: baseFiltered.length,
    ready: baseFiltered.filter((p) => matchesPossession(p, 'ready')).length,
    construction: baseFiltered.filter((p) => matchesPossession(p, 'construction')).length,
  }), [baseFiltered]);

  const filtered = React.useMemo(
    () => (tab === 'all' ? baseFiltered : baseFiltered.filter((p) => matchesPossession(p, tab))),
    [baseFiltered, tab]
  );

  const handleDelete = React.useCallback((item: Property) => {
    Alert.alert('Delete Property', `Delete "${item.projectName}"? This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await deleteProperty(item._id);
            fetchStats();
          } catch (e: any) {
            Alert.alert('Delete failed', e?.message ?? 'Please try again.');
          }
        },
      },
    ]);
  }, [deleteProperty, fetchStats]);

  const handleOpen = React.useCallback(
    (item: Property) => navigation.navigate('PropertyDetail', { propertyId: item._id }),
    [navigation]
  );
  const handleEdit = React.useCallback(
    (item: Property) => {
      invalidatePropertiesCache();                 // save ke baad wapas aane par fresh data
      navigation.navigate('AddProperty', { property: item });
    },
    [navigation]
  );
  const handleAdd = React.useCallback(() => {
    invalidatePropertiesCache();
    navigation.navigate('AddProperty');
  }, [navigation]);

  const handleExportCSV = async () => {
    try {
      setExporting(true);
      const csv = await exportCSV({});
      const path = FileSystem.documentDirectory + 'properties.csv';
      await FileSystem.writeAsStringAsync(path, csv, { encoding: FileSystem.EncodingType.UTF8 });
      await Sharing.shareAsync(path, { mimeType: 'text/csv', dialogTitle: 'Export Properties CSV' });
    } catch (e: any) {
      Alert.alert('Export Failed', e?.message ?? 'Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const renderItem = React.useCallback(
    ({ item }: { item: Property }) => (
      <PropertyRowCard item={item} onPress={handleOpen} onEdit={handleEdit} onDelete={handleDelete} />
    ),
    [handleOpen, handleEdit, handleDelete]
  );

  const listBottom = insets.bottom + 90;
  // Skeleton sirf tab jab pehli baar load ho raha ho aur koi data na ho
  const showSkeleton = isLoading && !refreshing && data.length === 0;

  const g = glassTokens();
  const tabLabel = POSSESSION_TABS.find((t) => t.key === tab)?.label ?? '';

  return (
    <GlassBackground>
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: g.ink }]} accessibilityRole="header">Properties</Text>
          <Text style={[styles.headerSub, { color: g.body }]}>
            {stats.total ?? data.length} total • {stats.available ?? 0} available
          </Text>
        </View>
        <View style={styles.headerBtns}>
          <TouchableOpacity
            style={[glassSurface(999), styles.exportBtn]}
            onPress={handleExportCSV}
            disabled={exporting}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Export properties as CSV"
            accessibilityState={{ disabled: exporting, busy: exporting }}
          >
            {exporting
              ? <ActivityIndicator size="small" color={colors.primary} />
              : <Ionicons name="download-outline" size={16} color={g.primaryDark} />}
            <Text style={[styles.exportLabel, { color: g.primaryDark }]}>CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={handleAdd}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Add new property"
          >
            <Ionicons name="add" size={18} color="#fff" />
            <Text style={styles.addLabel}>Add</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Section tabs: All / Ready to Move / Under Construction ── */}
      <View style={[glassSurface(999), styles.tabs]} accessibilityRole="tablist">
        {POSSESSION_TABS.map((t) => {
          const active = tab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.tab, active && styles.tabActive, active && { backgroundColor: activeFill(), shadowColor: activeFill() }]}
              onPress={() => setTab(t.key)}
              activeOpacity={0.8}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${t.label}, ${tabCounts[t.key]} properties`}
            >
              <Text style={[styles.tabText, { color: active ? '#fff' : g.body }, active && { fontWeight: '700' }]} numberOfLines={1} allowFontScaling={false}>
                {t.label}
              </Text>
              <View style={[styles.tabCount, { backgroundColor: active ? 'rgba(255,255,255,0.25)' : 'rgba(14,165,233,0.12)' }]}>
                <Text style={[styles.tabCountText, { color: active ? '#fff' : g.primaryDark }]}>{tabCounts[t.key]}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── Search + filter toggle ── */}
      <View style={styles.searchRow}>
        <GlassSearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search by name, location, type..."
          accessibilityLabel="Search properties"
          right={
            <TouchableOpacity
              onPress={() => setFiltersOpen((v) => !v)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={filtersOpen ? 'Hide filters' : 'Show filters'}
              accessibilityState={{ expanded: filtersOpen }}
              style={styles.filterToggle}
            >
              <Ionicons name={filtersOpen ? 'options' : 'options-outline'} size={20} color={g.primaryDark} />
              {activeCount > 0 && (
                <View style={styles.filterBadge}>
                  <Text style={styles.filterBadgeText}>{activeCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          }
        />
      </View>

      {/* ── Filters: Intent → Budget, Type → BHK (collapsed until the filter icon is tapped) ── */}
      {filtersOpen && (
        <View style={[glassSurface(16), styles.filterPanel]}>
          <FilterRow label="Intent">
            {INTENTS.map((it) => (
              <FilterChip
                key={it.key}
                label={it.label}
                icon={it.icon}
                iconColor={it.key === 'sale' ? g.primaryDark : colors.primary}
                active={intent === it.key}
                onPress={() => toggleIntent(it.key)}
              />
            ))}
          </FilterRow>

          {intent != null && (
            <FilterRow label="Budget" nested>
              {budgets.map((b, i) => (
                <FilterChip
                  key={b.label}
                  label={b.label}
                  active={budgetIdx === i}
                  onPress={() => setBudgetIdx(budgetIdx === i ? null : i)}
                />
              ))}
            </FilterRow>
          )}

          <FilterRow label="Type">
            {TYPES.map((t) => (
              <FilterChip
                key={t.key}
                label={t.label}
                icon={t.icon}
                iconColor={t.key === 'plot' ? g.emerald : t.key === 'commercial' ? g.body : colors.primary}
                active={typeF === t.key}
                onPress={() => toggleType(t.key)}
              />
            ))}
          </FilterRow>

          {typeF === 'flat' && (
            <FilterRow label="BHK" nested>
              {BHK_CHIPS.map((c) => (
                <FilterChip
                  key={c.key}
                  label={c.label}
                  active={bhkF === c.key}
                  onPress={() => setBhkF(bhkF === c.key ? null : c.key)}
                />
              ))}
            </FilterRow>
          )}

          {activeCount > 0 && (
            <TouchableOpacity
              style={styles.resetRow}
              onPress={clearFilters}
              accessibilityRole="button"
              accessibilityLabel="Reset all filters"
            >
              <Ionicons name="refresh-outline" size={14} color={g.primaryDark} />
              <Text style={[styles.resetText, { color: g.primaryDark }]}>Reset filters</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* ── List ── */}
      {showSkeleton ? (
        <SkeletonList bottomInset={listBottom} />
      ) : (
        <FlatList removeClippedSubviews windowSize={7} initialNumToRender={10} maxToRenderPerBatch={8}
          data={filtered}
          keyExtractor={(item) => item._id}
          renderItem={renderItem}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: spacing.base, paddingBottom: listBottom, flexGrow: 1 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            (isFiltering || tab !== 'all') && filtered.length > 0 ? (
              <Text style={[styles.resultText, { color: g.body }]}>
                {filtered.length} {filtered.length === 1 ? 'property' : 'properties'} found
              </Text>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Ionicons
                  name={isFiltering || tab !== 'all' ? 'search-outline' : 'business-outline'}
                  size={34}
                  color={colors.primary}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: g.ink }]}>
                {isFiltering ? 'No matching properties' : tab !== 'all' ? `No ${tabLabel} properties` : 'No properties yet'}
              </Text>
              <Text style={[styles.emptyText, { color: g.body }]}>
                {isFiltering
                  ? 'Try a different keyword or clear the filters.'
                  : tab !== 'all'
                    ? 'Properties marked with this possession status will show up here.'
                    : 'Add your first property to start managing your listings.'}
              </Text>
              <TouchableOpacity
                style={styles.emptyBtn}
                onPress={isFiltering ? clearFilters : tab !== 'all' ? () => setTab('all') : handleAdd}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                <Ionicons name={isFiltering || tab !== 'all' ? 'close-outline' : 'add'} size={18} color={colors.white} />
                <Text style={styles.emptyBtnText}>{isFiltering ? 'Clear filters' : tab !== 'all' ? 'Show all' : 'Add property'}</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </SafeAreaView>
    </GlassBackground>
  );
}

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: 'transparent' },

  // Header
  header:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.base, paddingTop: spacing.base, paddingBottom: spacing.md },
  headerTitle:     { fontSize: 22, fontWeight: '800', letterSpacing: -0.3, lineHeight: 30 },
  headerSub:       { fontSize: 12, fontWeight: '500', marginTop: 2 },
  headerBtns:      { flexDirection: 'row', alignItems: 'center', gap: 10 },
  exportBtn:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, height: 34, paddingHorizontal: 12 },
  exportLabel:     { fontSize: 12, fontWeight: '700' },
  addBtn:          { flexDirection: 'row', alignItems: 'center', gap: 2, height: 36, paddingLeft: 10, paddingRight: 14, borderRadius: 999, backgroundColor: colors.primary, elevation: 3, shadowColor: colors.primary, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 6 },
  addLabel:        { color: '#fff', fontSize: 12, fontWeight: '700' },

  // Possession tabs
  tabs:            { flexDirection: 'row', alignItems: 'center', marginHorizontal: spacing.base, marginBottom: spacing.md, padding: 3, gap: 0 },
  tab:             { flexGrow: 1, flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 34, paddingHorizontal: 8, borderRadius: 999 },
  tabActive:       { backgroundColor: colors.primary, elevation: 2, shadowColor: colors.primary, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.28, shadowRadius: 6 },
  tabText:         { fontSize: 11, fontWeight: '600' },
  tabCount:        { minWidth: 18, height: 16, borderRadius: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  tabCountText:    { fontSize: 9, fontWeight: '700', fontFamily: MONO },

  // Search
  searchRow:       { marginHorizontal: spacing.base },
  filterToggle:    { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  filterBadge:     { position: 'absolute', top: -4, right: -4, minWidth: 16, height: 16, paddingHorizontal: 3, borderRadius: 8, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  filterBadgeText: { color: '#fff', fontSize: 9, fontWeight: '700' },

  // Filter panel
  filterPanel:     { marginHorizontal: spacing.base, marginTop: spacing.md, paddingVertical: spacing.sm, paddingLeft: spacing.md },
  fRow:            { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  fRowNested:      { marginLeft: 14, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: 'rgba(14,165,233,0.25)' },
  fLabel:          { width: 52, fontSize: 11, fontWeight: '600', color: '#64748B' },
  fChips:          { alignItems: 'center', gap: spacing.sm, paddingRight: spacing.md },
  fChip:           { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.75)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.95)' },
  fChipActive:     { backgroundColor: colors.primary, borderColor: colors.primary },
  fChipText:       { fontSize: 11, fontWeight: '600', color: '#334155' },
  resetRow:        { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 36, marginTop: 2 },
  resetText:       { fontSize: typography.sm, fontWeight: typography.semiBold },

  resultText:      { fontSize: typography.xs, marginBottom: spacing.sm, marginLeft: 2 },

  // Card (frosted glass, image inset)
  card:            { padding: 10, marginBottom: 12 },
  cardPressed:     { opacity: 0.92 },
  cardBody:        { paddingHorizontal: 4, paddingTop: 12 },

  hero:            { height: HERO_HEIGHT, borderRadius: 16, overflow: 'hidden', backgroundColor: 'rgba(14,165,233,0.12)' },
  heroFallback:    { justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(14,165,233,0.12)' },
  heroScrim:       { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.08)' },

  statusPill:      { position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  statusDot:       { width: 6, height: 6, borderRadius: 3 },
  statusText:      { fontSize: 11, fontWeight: '700' },

  photoCount:      { position: 'absolute', top: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(15,23,42,0.65)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  photoCountText:  { color: '#fff', fontSize: 11, fontWeight: '600', fontFamily: MONO },

  cardTitle:       { fontSize: 16, fontWeight: '800', color: colors.textPrimary },
  locationRow:     { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  cardSub:         { flex: 1, fontSize: 11, fontWeight: '500', color: colors.textSecondary },
  priceText:       { fontSize: 17, fontWeight: '800', color: colors.primaryDark, marginTop: 6, fontVariant: ['tabular-nums'] },
  priceSuffix:     { fontSize: typography.sm, fontWeight: '500', color: colors.textSecondary },

  specRow:         { flexDirection: 'row', alignItems: 'center', marginTop: 10, paddingVertical: 8, paddingHorizontal: 4, backgroundColor: 'rgba(255,255,255,0.55)', borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)' },
  spec:            { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4 },
  specText:        { fontSize: 11, fontWeight: '600', color: '#334155', flexShrink: 1 },
  specDivider:     { width: 1, height: 16, backgroundColor: 'rgba(148,163,184,0.4)' },

  cardActions:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(148,163,184,0.25)' },
  actionBtn:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 36, paddingHorizontal: 16 },
  actionDivider:   { width: 1, height: 16, backgroundColor: 'rgba(148,163,184,0.45)' },
  actionLabel:     { fontSize: 12, fontWeight: '700' },

  // Skeleton
  bone:            { backgroundColor: 'rgba(148,163,184,0.3)', borderRadius: 6 },

  // Empty
  empty:           { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 56, paddingHorizontal: spacing.base },
  emptyIcon:       { width: 76, height: 76, borderRadius: 38, backgroundColor: 'rgba(14,165,233,0.14)', alignItems: 'center', justifyContent: 'center', marginBottom: spacing.base },
  emptyTitle:      { fontSize: typography.lg, fontWeight: typography.bold },
  emptyText:       { fontSize: typography.sm, textAlign: 'center', marginTop: 6, lineHeight: 20, maxWidth: 280 },
  emptyBtn:        { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 20, borderRadius: 999, backgroundColor: colors.primary, marginTop: 20 },
  emptyBtnText:    { color: '#fff', fontSize: typography.sm, fontWeight: typography.semiBold },
});
