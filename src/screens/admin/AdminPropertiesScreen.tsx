import React from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Pressable,
  TextInput, Alert, RefreshControl, Image, ScrollView, Animated,
  ActivityIndicator, AccessibilityInfo,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { usePropertyStore, Property } from '../../store/propertyStore';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
// legacy import: the plain 'expo-file-system' import breaks documentDirectory /
// writeAsStringAsync on newer Expo SDKs (SDK 54)
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

// ── API cache: data fresh hai to focus par dobara call nahi hoti ──────────────
const STALE_MS = 2 * 60 * 1000;            // 2 minute
let lastFetchedAt = 0;                     // module level → screen switch par bhi yaad rehta hai
export const invalidatePropertiesCache = () => { lastFetchedAt = 0; };

// ── Constants ─────────────────────────────────────────────────────────────────
const STATUS_COLORS: Record<string, { bg: string; text: string; dot: string; label: string }> = {
  available: { bg: '#ECFDF5', text: '#047857', dot: '#10B981', label: 'Available' },
  sold:      { bg: '#FEF2F2', text: '#B91C1C', dot: '#EF4444', label: 'Sold' },
  rented:    { bg: '#FEF9E7', text: '#B45309', dot: '#F59E0B', label: 'Rented' },
};

const TYPE_ICONS: Record<string, string> = {
  Flat: 'home', Shop: 'storefront', Plot: 'map',
};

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

const HERO_HEIGHT = 150;

const hasValue = (v: any) => v !== undefined && v !== null && String(v).trim() !== '';

// ── Helpers ───────────────────────────────────────────────────────────────────
const parsePrice = (raw: any): number | null => {
  const n = parseFloat(String(raw ?? '').replace(/[^0-9.]/g, ''));
  return isNaN(n) ? null : n;
};

function formatPrice(raw: string) {
  if (!raw) return '—';
  const n = parseFloat(String(raw).replace(/[^0-9.]/g, ''));
  if (isNaN(n)) return String(raw);
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000)   return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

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
  <View style={styles.card}>
    <Bone style={{ height: HERO_HEIGHT, borderRadius: 0 }} />
    <View style={styles.cardBody}>
      <Bone style={{ height: 18, width: '65%' }} />
      <Bone style={{ height: 13, width: '45%', marginTop: 10 }} />
      <Bone style={{ height: 22, width: '35%', marginTop: 14 }} />
      <Bone style={{ height: 38, width: '100%', marginTop: 14, borderRadius: 12 }} />
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: 16 }}>
        <Bone style={{ height: 44, flex: 1, borderRadius: 12 }} />
        <Bone style={{ height: 44, flex: 1, borderRadius: 12 }} />
      </View>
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
  label, icon, active, onPress,
}: { label: string; icon?: string; active: boolean; onPress: () => void }) => (
  <TouchableOpacity
    style={[styles.fChip, active && styles.fChipActive]}
    onPress={onPress}
    activeOpacity={0.8}
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ selected: active }}
  >
    {icon ? <Ionicons name={icon as any} size={14} color={active ? colors.white : colors.textSecondary} /> : null}
    <Text style={[styles.fChipText, active && { color: colors.white }]}>{label}</Text>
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

// ── Property Card ─────────────────────────────────────────────────────────────
const Spec = ({ icon, label }: { icon: string; label: string }) => (
  <View style={styles.spec}>
    <Ionicons name={icon as any} size={14} color={colors.primary} />
    <Text style={styles.specText} numberOfLines={1}>{label}</Text>
  </View>
);

const PropertyCard = React.memo(({
  item, onPress, onEdit, onDelete,
}: {
  item: Property;
  onPress: (item: Property) => void;
  onEdit: (item: Property) => void;
  onDelete: (item: Property) => void;
}) => {
  const st = STATUS_COLORS[item.status] || STATUS_COLORS.available;
  const icon = TYPE_ICONS[item.propertyType] || 'business';
  const [imgFailed, setImgFailed] = React.useState(false);
  const [imgLoaded, setImgLoaded] = React.useState(false);

  const photos = (((item as any).photos || []) as string[]).filter(Boolean);
  const photo = photos[0];
  const showPhoto = !!photo && !imgFailed;
  const isRent = (item as any).listingType === 'Rent';

  const specs: { icon: string; label: string }[] = [];
  if (hasValue(item.propertyType)) specs.push({ icon: 'layers-outline', label: String(item.propertyType) });
  if (hasValue(item.floor))        specs.push({ icon: 'business-outline', label: `Floor ${item.floor}` });
  if (hasValue(item.carpetArea))   specs.push({ icon: 'resize-outline', label: `${item.carpetArea} carpet` });

  return (
    <Pressable
      onPress={() => onPress(item)}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      accessibilityRole="button"
      accessibilityLabel={`${item.projectName}, ${st.label}, ${formatPrice(item.price)}`}
      accessibilityHint="Opens property details"
    >
      {/* Hero image */}
      <View style={styles.hero}>
        {showPhoto ? (
          <>
            {!imgLoaded && (
              <View style={[StyleSheet.absoluteFill, styles.heroFallback]}>
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            )}
            <Image
              source={{ uri: photo }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              onLoad={() => setImgLoaded(true)}
              onError={() => setImgFailed(true)}
              accessibilityIgnoresInvertColors
            />
            <View style={styles.heroScrim} pointerEvents="none" />
          </>
        ) : (
          <View style={[StyleSheet.absoluteFill, styles.heroFallback]}>
            <Ionicons name={icon as any} size={44} color={colors.primary} style={{ opacity: 0.55 }} />
          </View>
        )}

        <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
          <View style={[styles.statusDot, { backgroundColor: st.dot }]} />
          <Text style={[styles.statusText, { color: st.text }]}>{st.label}</Text>
        </View>

        {photos.length > 1 && (
          <View style={styles.photoCount}>
            <Ionicons name="images-outline" size={12} color="#fff" />
            <Text style={styles.photoCountText}>{photos.length}</Text>
          </View>
        )}
      </View>

      {/* Body */}
      <View style={styles.cardBody}>
        <Text style={styles.cardTitle} numberOfLines={1}>{item.projectName}</Text>

        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={14} color={colors.textSecondary} />
          <Text style={styles.cardSub} numberOfLines={1}>{item.location || 'No location'}</Text>
        </View>

        <Text style={styles.priceText}>
          {formatPrice(item.price)}
          {isRent ? <Text style={styles.priceSuffix}> / month</Text> : null}
        </Text>

        {specs.length > 0 && (
          <View style={styles.specRow}>
            {specs.map((s, i) => (
              <React.Fragment key={s.label}>
                {i > 0 && <View style={styles.specDivider} />}
                <Spec icon={s.icon} label={s.label} />
              </React.Fragment>
            ))}
          </View>
        )}

        <View style={styles.cardActions}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.editBtn]}
            onPress={() => onEdit(item)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${item.projectName}`}
          >
            <Ionicons name="create-outline" size={18} color={colors.primary} />
            <Text style={[styles.actionLabel, { color: colors.primary }]}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.deleteBtn]}
            onPress={() => onDelete(item)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${item.projectName}`}
          >
            <Ionicons name="trash-outline" size={18} color="#DC2626" />
            <Text style={[styles.actionLabel, { color: '#DC2626' }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Pressable>
  );
});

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
  const [filtersOpen, setFiltersOpen] = React.useState(true);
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

  const filtered = React.useMemo(() => {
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
      <PropertyCard item={item} onPress={handleOpen} onEdit={handleEdit} onDelete={handleDelete} />
    ),
    [handleOpen, handleEdit, handleDelete]
  );

  const listBottom = insets.bottom + 90;
  // Skeleton sirf tab jab pehli baar load ho raha ho aur koi data na ho
  const showSkeleton = isLoading && !refreshing && data.length === 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Properties</Text>
          <Text style={styles.headerSub}>
            {stats.total ?? data.length} total · {stats.available ?? 0} available
          </Text>
        </View>
        <View style={styles.headerBtns}>
          <TouchableOpacity
            style={styles.exportBtn}
            onPress={handleExportCSV}
            disabled={exporting}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Export properties as CSV"
            accessibilityState={{ disabled: exporting, busy: exporting }}
          >
            {exporting
              ? <ActivityIndicator size="small" color={colors.primary} />
              : <Ionicons name="download-outline" size={18} color={colors.primary} />}
            <Text style={styles.exportLabel}>CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={handleAdd}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Add new property"
          >
            <Ionicons name="add" size={24} color={colors.white} />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Search + filter toggle ── */}
      <View style={styles.searchRow}>
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color={colors.textSecondary} style={{ marginLeft: spacing.md }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name, location, type…"
            placeholderTextColor={colors.textLight}
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Search properties"
          />
          {search ? (
            <TouchableOpacity
              onPress={() => setSearch('')}
              style={styles.clearBtn}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={18} color={colors.textLight} />
            </TouchableOpacity>
          ) : null}
        </View>
        <TouchableOpacity
          style={[styles.filterToggle, filtersOpen && styles.filterToggleOn]}
          onPress={() => setFiltersOpen((v) => !v)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={filtersOpen ? 'Hide filters' : 'Show filters'}
          accessibilityState={{ expanded: filtersOpen }}
        >
          <Ionicons name="options-outline" size={20} color={filtersOpen ? colors.white : colors.primary} />
          {activeCount > 0 && (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{activeCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* ── Filters: Intent → Budget, Type → BHK ── */}
      {filtersOpen && (
        <View style={styles.filterPanel}>
          <FilterRow label="Intent">
            {INTENTS.map((it) => (
              <FilterChip
                key={it.key}
                label={it.label}
                icon={it.icon}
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
              <Ionicons name="refresh-outline" size={14} color={colors.primary} />
              <Text style={styles.resetText}>Reset filters</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* ── List ── */}
      {showSkeleton ? (
        <SkeletonList bottomInset={listBottom} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item._id}
          renderItem={renderItem}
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
            isFiltering && filtered.length > 0 ? (
              <Text style={styles.resultText}>
                {filtered.length} {filtered.length === 1 ? 'property' : 'properties'} found
              </Text>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Ionicons
                  name={isFiltering ? 'search-outline' : 'business-outline'}
                  size={34}
                  color={colors.primary}
                />
              </View>
              <Text style={styles.emptyTitle}>
                {isFiltering ? 'No matching properties' : 'No properties yet'}
              </Text>
              <Text style={styles.emptyText}>
                {isFiltering
                  ? 'Try a different keyword or clear the filters.'
                  : 'Add your first property to start managing your listings.'}
              </Text>
              <TouchableOpacity
                style={styles.emptyBtn}
                onPress={isFiltering ? clearFilters : handleAdd}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                <Ionicons name={isFiltering ? 'close-outline' : 'add'} size={18} color={colors.white} />
                <Text style={styles.emptyBtnText}>{isFiltering ? 'Clear filters' : 'Add property'}</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: colors.background },

  // Header
  header:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.base, paddingTop: spacing.base, paddingBottom: spacing.md },
  headerTitle:     { fontSize: typography.xl, fontWeight: typography.bold, color: colors.textPrimary },
  headerSub:       { fontSize: typography.sm, color: colors.textSecondary, marginTop: 2 },
  headerBtns:      { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  exportBtn:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderWidth: 1.5, borderColor: colors.primary, borderRadius: 12, paddingHorizontal: spacing.md },
  exportLabel:     { fontSize: typography.sm, color: colors.primary, fontWeight: typography.semiBold },
  addBtn:          { backgroundColor: colors.primary, width: 44, height: 44, borderRadius: 14, justifyContent: 'center', alignItems: 'center', elevation: 3, shadowColor: colors.primary, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.25, shadowRadius: 6 },

  // Search
  searchRow:       { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.base },
  searchWrap:      { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderRadius: 14, borderWidth: 1, borderColor: colors.border, minHeight: 48 },
  searchInput:     { flex: 1, paddingVertical: 12, paddingHorizontal: spacing.sm, fontSize: typography.sm, color: colors.textPrimary },
  clearBtn:        { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  filterToggle:    { width: 48, height: 48, borderRadius: 14, borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.white, justifyContent: 'center', alignItems: 'center' },
  filterToggleOn:  { backgroundColor: colors.primary },
  filterBadge:     { position: 'absolute', top: -6, right: -6, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: '#EF4444', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colors.background },
  filterBadgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },

  // Filter panel
  filterPanel:     { backgroundColor: colors.white, marginHorizontal: spacing.base, marginTop: spacing.sm, borderRadius: 16, borderWidth: 1, borderColor: colors.border, paddingVertical: spacing.sm, paddingLeft: spacing.md },
  fRow:            { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  fRowNested:      { marginLeft: 14, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: colors.primaryLight },
  fLabel:          { width: 52, fontSize: typography.xs, fontWeight: typography.semiBold, color: colors.textSecondary },
  fChips:          { alignItems: 'center', gap: spacing.sm, paddingRight: spacing.md },
  fChip:           { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: colors.border },
  fChipActive:     { backgroundColor: colors.primary, borderColor: colors.primary },
  fChipText:       { fontSize: typography.sm, fontWeight: typography.semiBold, color: colors.textSecondary },
  resetRow:        { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 36, marginTop: 2 },
  resetText:       { fontSize: typography.sm, fontWeight: typography.semiBold, color: colors.primary },

  resultText:      { fontSize: typography.xs, color: colors.textSecondary, marginBottom: spacing.sm, marginLeft: 2 },

  // Card
  card:            { backgroundColor: colors.white, borderRadius: 20, marginBottom: spacing.base, overflow: 'hidden', elevation: 3, shadowColor: '#0F172A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 10, borderWidth: 1, borderColor: '#EEF0F3' },
  cardPressed:     { opacity: 0.92 },
  cardBody:        { padding: 16 },

  hero:            { height: HERO_HEIGHT, backgroundColor: colors.primaryLight },
  heroFallback:    { justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primaryLight },
  heroScrim:       { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.10)' },

  statusPill:      { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  statusDot:       { width: 7, height: 7, borderRadius: 4 },
  statusText:      { fontSize: typography.xs, fontWeight: typography.semiBold },

  photoCount:      { position: 'absolute', top: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(15,23,42,0.65)', borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  photoCountText:  { color: '#fff', fontSize: 11, fontWeight: '600' },

  cardTitle:       { fontSize: typography.lg, fontWeight: typography.bold, color: colors.textPrimary },
  locationRow:     { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  cardSub:         { flex: 1, fontSize: typography.sm, color: colors.textSecondary },
  priceText:       { fontSize: typography.xl, fontWeight: typography.bold, color: colors.primary, marginTop: 10 },
  priceSuffix:     { fontSize: typography.sm, fontWeight: '500', color: colors.textSecondary },

  specRow:         { flexDirection: 'row', alignItems: 'center', marginTop: 14, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: '#F8FAFC', borderRadius: 12 },
  spec:            { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  specText:        { fontSize: typography.sm, fontWeight: typography.semiBold, color: colors.textPrimary, flexShrink: 1 },
  specDivider:     { width: 1, height: 16, backgroundColor: colors.border, marginHorizontal: 10 },

  cardActions:     { flexDirection: 'row', gap: spacing.sm, marginTop: 16 },
  actionBtn:       { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: 12 },
  editBtn:         { backgroundColor: colors.primaryLight },
  deleteBtn:       { backgroundColor: '#FEF2F2' },
  actionLabel:     { fontSize: typography.sm, fontWeight: typography.semiBold },

  // Skeleton
  bone:            { backgroundColor: '#E5E7EB', borderRadius: 6 },

  // Empty
  empty:           { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 56, paddingHorizontal: spacing.base },
  emptyIcon:       { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.base },
  emptyTitle:      { fontSize: typography.lg, fontWeight: typography.bold, color: colors.textPrimary },
  emptyText:       { fontSize: typography.sm, color: colors.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 20, maxWidth: 280 },
  emptyBtn:        { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 20, borderRadius: 12, backgroundColor: colors.primary, marginTop: 20 },
  emptyBtnText:    { color: colors.white, fontSize: typography.sm, fontWeight: typography.semiBold },
});
