import React from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  TextInput, Alert, RefreshControl, ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { usePropertyStore, Property } from '../../../store/propertyStore';
import { colors } from '../../../theme/colors';
import { typography } from '../../../theme/typography';
import { spacing } from '../../../theme/spacing';
// NOTE: legacy import — same as AdminLeadsScreen. The plain 'expo-file-system'
// import throws on documentDirectory / writeAsStringAsync in newer Expo SDKs.
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

const STATUS_COLORS: Record<string, { bg: string; text: string; label: string }> = {
  available: { bg: '#ECFDF5', text: '#059669', label: 'Available' },
  sold:      { bg: '#FEF2F2', text: '#EF4444', label: 'Sold' },
  rented:    { bg: '#FEF9E7', text: '#D97706', label: 'Rented' },
};

const TYPE_ICONS: Record<string, string> = {
  Flat: 'home-outline', Shop: 'storefront-outline', Plot: 'map-outline',
};

const TYPE_FILTERS: { value: string; label: string; icon: string }[] = [
  { value: '',     label: 'All Types', icon: 'apps-outline' },
  { value: 'Flat', label: 'Flat',      icon: 'home-outline' },
  { value: 'Shop', label: 'Shop',      icon: 'storefront-outline' },
  { value: 'Plot', label: 'Plot',      icon: 'map-outline' },
];

const STATUS_FILTERS: { value: string; label: string; color?: string }[] = [
  { value: '',          label: 'All Status' },
  { value: 'available', label: 'Available', color: STATUS_COLORS.available.text },
  { value: 'sold',      label: 'Sold',      color: STATUS_COLORS.sold.text },
  { value: 'rented',    label: 'Rented',    color: STATUS_COLORS.rented.text },
];

// ── Format price ──────────────────────────────────────────────────────────────
function formatPrice(raw: string) {
  if (!raw) return '—';
  const n = parseFloat(String(raw).replace(/[^0-9.]/g, ''));
  if (isNaN(n)) return raw;
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000)   return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

const hasValue = (v: any) => v !== undefined && v !== null && String(v).trim() !== '';

// ── Property Card ─────────────────────────────────────────────────────────────
const PropertyCard = React.memo(({
  item, onEdit, onDelete,
}: {
  item: Property;
  onEdit: (p: Property) => void;
  onDelete: (p: Property) => void;
}) => {
  const st = STATUS_COLORS[item.status] || STATUS_COLORS.available;
  const icon = TYPE_ICONS[item.propertyType] || 'business-outline';

  const specs = [
    hasValue(item.floor)       ? { label: 'Floor',   value: String(item.floor) } : null,
    hasValue(item.carpetArea)  ? { label: 'Carpet',  value: String(item.carpetArea) } : null,
    hasValue(item.buildupArea) ? { label: 'Buildup', value: String(item.buildupArea) } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  const tags = [
    hasValue(item.parking) && item.parking !== 'None'
      ? { icon: 'car-outline', label: `Parking: ${item.parking}` } : null,
    hasValue(item.sanction) ? { icon: 'checkmark-circle-outline', label: `Sanction: ${item.sanction}` } : null,
    hasValue(item.water)    ? { icon: 'water-outline', label: String(item.water) } : null,
  ].filter(Boolean) as { icon: string; label: string }[];

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.9} onPress={() => onEdit(item)}>
      <View style={[styles.cardBar, { backgroundColor: st.text }]} />
      <View style={styles.cardBody}>
        {/* Header */}
        <View style={styles.cardHeader}>
          <View style={styles.cardIconWrap}>
            <Ionicons name={icon as any} size={20} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle} numberOfLines={1}>{item.projectName}</Text>
            <View style={styles.locationRow}>
              <Ionicons name="location-outline" size={12} color={colors.textSecondary} />
              <Text style={styles.cardSub} numberOfLines={1}>{item.location || 'No location'}</Text>
            </View>
          </View>
          <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
            <View style={[styles.statusDot, { backgroundColor: st.text }]} />
            <Text style={[styles.statusText, { color: st.text }]}>{st.label}</Text>
          </View>
        </View>

        {/* Price */}
        <View style={styles.priceRow}>
          <Text style={styles.price}>{formatPrice(item.price)}</Text>
          <View style={styles.typeTag}>
            <Text style={styles.typeTagText}>{item.propertyType}</Text>
          </View>
        </View>

        {/* Specs */}
        {specs.length > 0 && (
          <View style={styles.specStrip}>
            {specs.map((sp, i) => (
              <View key={sp.label} style={[styles.specCell, i > 0 && styles.specCellDivider]}>
                <Text style={styles.specLabel}>{sp.label}</Text>
                <Text style={styles.specValue} numberOfLines={1}>{sp.value}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Tags */}
        {tags.length > 0 && (
          <View style={styles.chipRow}>
            {tags.map((t) => <Chip key={t.label} icon={t.icon} label={t.label} />)}
          </View>
        )}

        {/* Actions */}
        <View style={styles.cardActions}>
          <TouchableOpacity style={[styles.actionBtn, styles.editBtn]} onPress={() => onEdit(item)} activeOpacity={0.7}>
            <Ionicons name="create-outline" size={16} color={colors.primary} />
            <Text style={[styles.actionLabel, { color: colors.primary }]}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, styles.deleteBtn]} onPress={() => onDelete(item)} activeOpacity={0.7}>
            <Ionicons name="trash-outline" size={16} color="#EF4444" />
            <Text style={[styles.actionLabel, { color: '#EF4444' }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
});

const Chip = ({ icon, label }: { icon: string; label: string }) => (
  <View style={styles.chip}>
    <Ionicons name={icon as any} size={12} color={colors.textSecondary} />
    <Text style={styles.chipText}>{label}</Text>
  </View>
);

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function AdminPropertiesScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { properties, stats, isLoading, fetchProperties, fetchStats, deleteProperty, exportCSV } = usePropertyStore();

  const [search, setSearch] = React.useState('');
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [filterType, setFilterType] = React.useState('');
  const [filterStatus, setFilterStatus] = React.useState('');
  const [refreshing, setRefreshing] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  const load = React.useCallback(async () => {
    const f: Record<string, string> = {};
    if (filterType)   f.propertyType = filterType;
    if (filterStatus) f.status       = filterStatus;
    // awaited so pull-to-refresh spinner lasts until data is really back
    await Promise.all([fetchProperties(f), fetchStats()]);
  }, [filterType, filterStatus, fetchProperties, fetchStats]);

  useFocusEffect(React.useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  // Search filter (client-side)
  const filtered = React.useMemo(() => {
    if (!search.trim()) return properties;
    const q = search.trim().toLowerCase();
    return properties.filter(
      (p) =>
        (p.projectName ?? '').toLowerCase().includes(q) ||
        (p.location ?? '').toLowerCase().includes(q) ||
        (p.propertyType ?? '').toLowerCase().includes(q)
    );
  }, [properties, search]);

  const hasActiveFilters = !!(filterType || filterStatus || search.trim());
  const clearAll = () => { setSearch(''); setFilterType(''); setFilterStatus(''); };

  const handleEdit = React.useCallback(
    (p: Property) => navigation.navigate('AddProperty', { property: p }),
    [navigation],
  );

  const handleDelete = React.useCallback((p: Property) => {
    Alert.alert('Delete property', `"${p.projectName}" will be permanently deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await deleteProperty(p._id);
            fetchStats();
          } catch (e: any) {
            Alert.alert('Delete failed', e?.message ?? 'Please try again.');
          }
        },
      },
    ]);
  }, [deleteProperty, fetchStats]);

  const handleExportCSV = async () => {
    try {
      setExporting(true);
      const f: Record<string, string> = {};
      if (filterType)   f.propertyType = filterType;
      if (filterStatus) f.status       = filterStatus;
      const csv = await exportCSV(f);
      const path = FileSystem.documentDirectory + 'properties.csv';
      await FileSystem.writeAsStringAsync(path, csv, { encoding: FileSystem.EncodingType.UTF8 });
      await Sharing.shareAsync(path, { mimeType: 'text/csv', dialogTitle: 'Export Properties CSV' });
    } catch (e: any) {
      Alert.alert('Export failed', e?.message ?? 'Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const renderItem = React.useCallback(({ item }: { item: Property }) => (
    <PropertyCard item={item} onEdit={handleEdit} onDelete={handleDelete} />
  ), [handleEdit, handleDelete]);

  const showFullLoader = isLoading && !refreshing && properties.length === 0;
  const showBgLoader = isLoading && !refreshing && properties.length > 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Properties</Text>
          <View style={styles.headerSubRow}>
            <Text style={styles.headerSub}>{stats.total} total</Text>
            <View style={styles.subDot} />
            <Text style={[styles.headerSub, { color: STATUS_COLORS.available.text }]}>
              {stats.available} available
            </Text>
            {showBgLoader && (
              <ActivityIndicator size="small" color={colors.primary}
                style={{ marginLeft: 6, transform: [{ scale: 0.75 }] }} />
            )}
          </View>
        </View>
        <View style={styles.headerBtns}>
          <TouchableOpacity
            style={styles.exportBtn}
            onPress={handleExportCSV}
            disabled={exporting}
            accessibilityLabel="Export CSV"
            activeOpacity={0.7}
          >
            {exporting
              ? <ActivityIndicator size="small" color="#059669" />
              : <Ionicons name="download-outline" size={19} color="#059669" />}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => navigation.navigate('AddProperty')}
            accessibilityLabel="Add property"
            activeOpacity={0.8}
          >
            <Ionicons name="add" size={24} color={colors.white} />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Search ── */}
      <View style={[styles.searchWrap, searchFocused && styles.searchWrapFocused]}>
        <Ionicons name="search" size={18} color={searchFocused ? colors.primary : colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, location, type…"
          placeholderTextColor={colors.textLight}
          value={search}
          onChangeText={setSearch}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          returnKeyType="search"
          autoCorrect={false}
          selectionColor={colors.primary}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {/* ── Filters ── */}
      <ScrollView
        horizontal showsHorizontalScrollIndicator={false}
        style={styles.filterScroll} contentContainerStyle={styles.filterRow}
        keyboardShouldPersistTaps="handled"
      >
        {TYPE_FILTERS.map((t) => {
          const active = filterType === t.value;
          return (
            <TouchableOpacity
              key={t.value || 'all-type'}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => setFilterType(t.value)}
              activeOpacity={0.7}
            >
              <Ionicons name={t.icon as any} size={14} color={active ? colors.white : colors.textSecondary} />
              <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      <ScrollView
        horizontal showsHorizontalScrollIndicator={false}
        style={styles.filterScroll} contentContainerStyle={styles.filterRow}
        keyboardShouldPersistTaps="handled"
      >
        {STATUS_FILTERS.map((s) => {
          const active = filterStatus === s.value;
          return (
            <TouchableOpacity
              key={s.value || 'all-status'}
              style={[
                styles.filterChip,
                active && (s.color
                  ? { backgroundColor: s.color + '18', borderColor: s.color }
                  : styles.filterChipActive),
              ]}
              onPress={() => setFilterStatus(s.value)}
              activeOpacity={0.7}
            >
              {s.color ? <View style={[styles.statusDot, { backgroundColor: s.color }]} /> : null}
              <Text
                style={[
                  styles.filterChipText,
                  active && (s.color
                    ? { color: s.color, fontWeight: typography.bold }
                    : styles.filterChipTextActive),
                ]}
              >
                {s.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* ── Result count ── */}
      {!showFullLoader && (
        <View style={styles.resultRow}>
          <Text style={styles.resultText}>
            {filtered.length} {filtered.length === 1 ? 'property' : 'properties'}
          </Text>
          {hasActiveFilters && (
            <TouchableOpacity onPress={clearAll} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={styles.clearText}>Clear all</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* ── List ── */}
      {showFullLoader ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.emptySub}>Loading properties…</Text>
        </View>
      ) : (
        <FlatList removeClippedSubviews maxToRenderPerBatch={8}
          data={filtered}
          keyExtractor={(item) => item._id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: spacing.base, paddingTop: spacing.xs, paddingBottom: insets.bottom + 90 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={6}
          windowSize={7}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
          ListEmptyComponent={
            <View style={styles.centered}>
              <View style={styles.emptyIconWrap}>
                <Ionicons
                  name={hasActiveFilters ? 'search-outline' : 'business-outline'}
                  size={34} color={colors.primary}
                />
              </View>
              <Text style={styles.emptyText}>
                {hasActiveFilters ? 'No matching properties' : 'No properties yet'}
              </Text>
              <Text style={styles.emptySub}>
                {hasActiveFilters
                  ? 'Try a different search or remove some filters.'
                  : 'Add your first property to see it here.'}
              </Text>
              {hasActiveFilters ? (
                <TouchableOpacity style={styles.emptyBtn} onPress={clearAll} activeOpacity={0.8}>
                  <Text style={styles.emptyBtnText}>Clear search & filters</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={styles.emptyBtn} onPress={() => navigation.navigate('AddProperty')} activeOpacity={0.8}>
                  <Ionicons name="add" size={18} color={colors.white} />
                  <Text style={styles.emptyBtnText}>Add property</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: colors.background },

  // header
  header:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.base, paddingTop: spacing.base, paddingBottom: spacing.sm },
  headerTitle:     { fontSize: typography.xxl, fontWeight: typography.bold, color: colors.textPrimary },
  headerSubRow:    { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  headerSub:       { fontSize: typography.xs, color: colors.textSecondary, fontWeight: typography.medium },
  subDot:          { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.textLight, marginHorizontal: 7 },
  headerBtns:      { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  exportBtn:       { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#05966940' },
  addBtn:          { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary, elevation: 3, shadowColor: colors.primary, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4 },

  // search
  searchWrap:      { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.white, marginHorizontal: spacing.base, borderRadius: 14, height: 46, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 3 },
  searchWrapFocused: { borderColor: colors.primary, borderWidth: 1.5 },
  searchInput:     { flex: 1, paddingVertical: 0, fontSize: typography.sm, color: colors.textPrimary },

  // filters
  filterScroll:    { flexGrow: 0, flexShrink: 0, marginBottom: spacing.xs },
  filterRow:       { paddingHorizontal: spacing.base, gap: spacing.sm, alignItems: 'center' },
  filterChip:      { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: spacing.md, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  filterChipActive:{ backgroundColor: colors.primary, borderColor: colors.primary },
  filterChipText:  { fontSize: typography.xs, color: colors.textSecondary, fontWeight: typography.medium },
  filterChipTextActive: { color: colors.white, fontWeight: typography.semiBold },

  resultRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.base + 2, paddingTop: spacing.xs, paddingBottom: 2 },
  resultText:      { fontSize: typography.xs, color: colors.textSecondary, fontWeight: typography.semiBold },
  clearText:       { fontSize: typography.xs, color: colors.primary, fontWeight: typography.bold },

  // card
  card:            { flexDirection: 'row', backgroundColor: colors.white, borderRadius: 16, marginBottom: spacing.md, overflow: 'hidden', elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, borderWidth: 1, borderColor: '#F3F4F6' },
  cardBar:         { width: 4 },
  cardBody:        { flex: 1, padding: spacing.base },
  cardHeader:      { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardIconWrap:    { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primaryLight, justifyContent: 'center', alignItems: 'center' },
  cardTitle:       { fontSize: typography.base, fontWeight: typography.bold, color: colors.textPrimary },
  locationRow:     { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  cardSub:         { flex: 1, fontSize: typography.xs, color: colors.textSecondary },
  statusPill:      { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: 10 },
  statusDot:       { width: 6, height: 6, borderRadius: 3 },
  statusText:      { fontSize: typography.xs, fontWeight: typography.semiBold },

  priceRow:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md },
  price:           { fontSize: typography.xl, fontWeight: typography.bold, color: colors.textPrimary },
  typeTag:         { backgroundColor: colors.primaryLight, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: 8 },
  typeTagText:     { fontSize: typography.xs, color: colors.primary, fontWeight: typography.semiBold },

  specStrip:       { flexDirection: 'row', marginTop: spacing.sm, backgroundColor: '#F5F7FA', borderRadius: 10, borderWidth: 1, borderColor: '#EEF2F6' },
  specCell:        { flex: 1, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm, alignItems: 'center' },
  specCellDivider: { borderLeftWidth: 1, borderLeftColor: '#EEF2F6' },
  specLabel:       { fontSize: 10, color: colors.textLight, fontWeight: typography.medium },
  specValue:       { fontSize: typography.sm, color: colors.textPrimary, fontWeight: typography.semiBold, marginTop: 2 },

  chipRow:         { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
  chip:            { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F5F5F5', paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: 8 },
  chipText:        { fontSize: 11, color: colors.textSecondary },

  cardActions:     { flexDirection: 'row', marginTop: spacing.md, gap: spacing.sm },
  actionBtn:       { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 38, borderRadius: 10 },
  editBtn:         { backgroundColor: colors.primaryLight },
  deleteBtn:       { backgroundColor: '#FFF0F0' },
  actionLabel:     { fontSize: typography.xs, fontWeight: typography.semiBold },

  // empty / loading
  centered:        { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60, paddingHorizontal: spacing.xl, gap: spacing.sm },
  emptyIconWrap:   { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryLight, marginBottom: spacing.xs },
  emptyText:       { fontSize: typography.lg, color: colors.textSecondary, fontWeight: typography.semiBold },
  emptySub:        { fontSize: typography.sm, color: colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  emptyBtn:        { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm, backgroundColor: colors.primary, paddingHorizontal: spacing.lg, paddingVertical: 11, borderRadius: 12 },
  emptyBtnText:    { fontSize: typography.sm, fontWeight: typography.bold, color: colors.white },
});