import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import axiosInstance from '../../api/axiosInstance';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// ── Brand tokens ────────────────────────────────────────────────────────────
const C = {
  blue:       '#2157C9',
  blueDark:   '#1947A9',
  blueLight:  '#E0F2FE',
  green:      '#16A34A',
  greenLight: '#DCFCE7',
  amber:      '#D97706',
  amberLight: '#FEF9C3',
  red:        '#DC2626',
  redLight:   '#FEE2E2',
  ink:        '#1A1A2E',
  inkMid:     '#334155',
  inkSoft:    '#6B7280',
  inkFaint:   '#9CA3AF',
  border:     '#E5E7EB',
  surface:    '#F5F7FA',
  white:      '#ffffff',
};

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Format ISO date → IST readable: "28 Oct 2026 · 3:45 PM" */
function formatIST(iso?: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    // Convert to IST (+5:30)
    const istMs = d.getTime() + 5.5 * 60 * 60 * 1000;
    const ist = new Date(istMs);

    const day   = ist.getUTCDate();
    const month = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][ist.getUTCMonth()];
    const year  = ist.getUTCFullYear();
    let   h     = ist.getUTCHours();
    const m     = String(ist.getUTCMinutes()).padStart(2, '0');
    const ampm  = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;

    return `${day} ${month} ${year} · ${h}:${m} ${ampm}`;
  } catch {
    return '';
  }
}

/** Pluralise BHK label safely */
function bhkLabel(v?: string | number): string {
  if (!v) return '';
  const s = String(v).trim();
  return s.toLowerCase().includes('bhk') ? s : `${s} BHK`;
}

/** Format budget/price with ₹ and lakh/cr shorthand */
function budgetLabel(v?: string | number): string {
  if (v === undefined || v === null || v === '') return '';
  const s = String(v).trim();
  // If it's already formatted text, return as-is
  if (isNaN(Number(s.replace(/[₹,\s]/g, '')))) return s;
  const n = Number(s.replace(/[₹,\s]/g, ''));
  if (n >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(2)} Cr`;
  if (n >= 1_00_000)    return `₹${(n / 1_00_000).toFixed(1)} L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

// ── Types ────────────────────────────────────────────────────────────────────
type PropertyRequest = {
  _id?: string;
  id?: string;
  requestId: string;
  sessionId?: string;
  location?: string;
  bhk?: string | number;
  budget?: string | number;
  price?: string | number;
  society?: string;
  status?: string;
  propertyType?: string;
  notes?: string;
  createdAt?: string;
  customerName?: string;
  customerPhone?: string;
  minBudget?: string | number;
  maxBudget?: string | number;
  possession?: string;
  floor?: string;
  facing?: string;
  parking?: string;
  furnishing?: string;
};

// ── Detail Bottom Sheet ───────────────────────────────────────────────────────
function DetailSheet({
  visible,
  item,
  onClose,
  onComplete,
}: {
  visible: boolean;
  item: PropertyRequest | null;
  onClose: () => void;
  onComplete: (item: PropertyRequest) => void;
}) {
  if (!item) return null;

  const isPending = !item.status || item.status.toLowerCase() === 'pending';

  // ── Info block: icon + label above, value below ──────────────────────────
  const InfoBlock = ({
    icon,
    label,
    value,
    accent,
    fullWidth,
  }: {
    icon: string;
    label: string;
    value?: string | number;
    accent?: string;
    fullWidth?: boolean;
  }) => {
    if (value === undefined || value === null || String(value).trim() === '') return null;
    return (
      <View style={[ds.block, fullWidth && ds.blockFull]}>
        <View style={[ds.blockIcon, accent ? { backgroundColor: accent + '22' } : {}]}>
          <Ionicons name={icon as any} size={14} color={accent || C.blue} />
        </View>
        <Text style={ds.blockLabel}>{label}</Text>
        <Text style={ds.blockValue} numberOfLines={3}>{String(value)}</Text>
      </View>
    );
  };

  const budget = item.budget ?? item.price;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={ds.backdrop}>
        <TouchableOpacity style={ds.backdropTouch} activeOpacity={1} onPress={onClose} />
        <View style={ds.sheet}>
          {/* Handle */}
          <View style={ds.handle} />

          {/* ── Sheet Header ── */}
          <View style={ds.sheetHeader}>
            {/* Status pill */}
            <View style={[
              ds.statusPill,
              { backgroundColor: isPending ? C.amberLight : C.greenLight },
            ]}>
              <View style={[
                ds.statusDot,
                { backgroundColor: isPending ? C.amber : C.green },
              ]} />
              <Text style={[
                ds.statusText,
                { color: isPending ? '#92400E' : '#166534' },
              ]}>
                {isPending ? 'Pending' : 'Completed'}
              </Text>
            </View>

            <TouchableOpacity onPress={onClose} style={ds.closeBtn} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
              <Ionicons name="close" size={18} color={C.inkSoft} />
            </TouchableOpacity>
          </View>

          {/* ── Hero summary ── */}
          <View style={ds.hero}>
            <View style={ds.heroIcon}>
              <Ionicons name="home-outline" size={22} color={C.blue} />
            </View>
            <View style={{ flex: 1 }}>
              {/* Big readable summary line */}
              <Text style={ds.heroTitle} numberOfLines={3}>
                {[
                  item.bhk ? bhkLabel(item.bhk) : null,
                  item.propertyType || null,
                  (item.society || item.location) ? `in ${item.society || item.location}` : null,
                ].filter(Boolean).join(' ') || 'Property Request'}
              </Text>
              {budget ? (
                <Text style={ds.heroBudget}>Budget: {budgetLabel(budget)}</Text>
              ) : null}
              <Text style={ds.heroId}>Req #{item.requestId}</Text>
            </View>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={ds.scrollContent}
          >

            {/* ── Section: What they want ── */}
            <View style={ds.section}>
              <Text style={ds.sectionLabel}>What they're looking for</Text>
              <View style={ds.blocksRow}>
                <InfoBlock icon="home-outline"   label="BHK"           value={bhkLabel(item.bhk)}          accent={C.blue}  />
                <InfoBlock icon="layers-outline" label="Type"          value={item.propertyType}            accent={C.blue}  />
                <InfoBlock icon="cash-outline"   label="Budget"        value={budgetLabel(budget)}          accent={C.green} />
                <InfoBlock icon="location-outline" label="Location"    value={item.location}                accent={C.blue}  />
                <InfoBlock icon="business-outline" label="Project / Society" value={item.society}           accent={C.blue}  />
                {item.minBudget || item.maxBudget ? (
                  <InfoBlock
                    icon="bar-chart-outline"
                    label="Budget Range"
                    value={[
                      item.minBudget ? budgetLabel(item.minBudget) : null,
                      item.maxBudget ? budgetLabel(item.maxBudget) : null,
                    ].filter(Boolean).join(' – ')}
                    accent={C.green}
                  />
                ) : null}
                <InfoBlock icon="cube-outline"    label="Possession"   value={item.possession}              accent={C.inkSoft} />
                <InfoBlock icon="layers-outline"  label="Floor Pref."  value={item.floor}                   accent={C.inkSoft} />
                <InfoBlock icon="compass-outline" label="Facing"       value={item.facing}                  accent={C.inkSoft} />
                <InfoBlock icon="car-outline"     label="Parking"      value={item.parking}                 accent={C.inkSoft} />
                <InfoBlock icon="bed-outline"     label="Furnishing"   value={item.furnishing}              accent={C.inkSoft} />
              </View>
            </View>

            {/* ── Notes (full width if present) ── */}
            {!!item.notes && (
              <View style={ds.section}>
                <Text style={ds.sectionLabel}>Additional notes</Text>
                <View style={ds.notesBox}>
                  <Ionicons name="chatbubble-ellipses-outline" size={14} color={C.inkSoft} style={{ marginTop: 1 }} />
                  <Text style={ds.notesText}>{item.notes}</Text>
                </View>
              </View>
            )}

            {/* ── Customer info (if any) ── */}
            {(item.customerName || item.customerPhone) && (
              <View style={ds.section}>
                <Text style={ds.sectionLabel}>Customer</Text>
                <View style={ds.blocksRow}>
                  <InfoBlock icon="person-outline" label="Name"  value={item.customerName}  accent={C.blue} />
                  <InfoBlock icon="call-outline"   label="Phone" value={item.customerPhone} accent={C.blue} />
                </View>
              </View>
            )}

            {/* ── Meta ── */}
            <View style={ds.section}>
              <Text style={ds.sectionLabel}>Request info</Text>
              <View style={ds.metaRow}>
                <Ionicons name="time-outline" size={14} color={C.inkFaint} />
                <Text style={ds.metaText}>
                  {item.createdAt ? formatIST(item.createdAt) : 'Time unavailable'}
                </Text>
              </View>
            </View>

          </ScrollView>

          {/* ── Footer CTA ── */}
          {isPending && (
            <View style={ds.footer}>
              <TouchableOpacity
                style={ds.completeBtn}
                activeOpacity={0.85}
                onPress={() => onComplete(item)}
              >
                <Ionicons name="checkmark-circle" size={20} color="#fff" />
                <Text style={ds.completeBtnText}>Mark as Complete</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function PropertyRequestsScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [requests, setRequests]   = useState<PropertyRequest[]>([]);
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError]         = useState('');

  const [detailItem, setDetailItem]       = useState<PropertyRequest | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);

  const loadRequests = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const response = await axiosInstance.get('/property-requests?status=pending');
      const payload = response.data;
      const rows = Array.isArray(payload)
        ? payload
        : (payload?.data ?? payload?.requests ?? payload?.items ?? []);
      if (!Array.isArray(rows)) throw new Error('Unexpected response from server');
      setRequests(
        rows.filter((r: PropertyRequest) =>
          String(r.status ?? '').toLowerCase() === 'pending'
        )
      );
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Failed to load requests');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { loadRequests(); }, [loadRequests]);

  const quickComplete = useCallback((item: PropertyRequest) => {
    if (!item.requestId) {
      Toast.show({ type: 'error', text1: 'Request ID missing' });
      return;
    }
    (async () => {
      try {
        await axiosInstance.patch(
          `/property-requests/${encodeURIComponent(item.requestId)}/complete`
        );
        setRequests(cur => cur.filter(r => r.requestId !== item.requestId));
        setDetailVisible(false);
        Toast.show({ type: 'success', text1: 'Marked as complete ✓' });
      } catch (e: any) {
        Toast.show({
          type: 'error', text1: 'Could not complete',
          text2: e?.response?.data?.message || e?.message,
        });
      }
    })();
  }, []);

  // ── Card ──────────────────────────────────────────────────────────────────
  const renderItem = ({ item }: { item: PropertyRequest }) => {
    const budget = item.budget ?? item.price;
    const time   = item.createdAt ? formatIST(item.createdAt) : '';

    return (
      <TouchableOpacity
        style={s.card}
        activeOpacity={0.88}
        onPress={() => { setDetailItem(item); setDetailVisible(true); }}
      >
        {/* Left accent */}
        <View style={s.accent} />

        <View style={s.cardInner}>
          {/* Row 1: title + tick */}
          <View style={s.cardTop}>
            <View style={{ flex: 1 }}>
              {/* Primary summary: "2 BHK Flat · Baner" */}
              <Text style={s.cardTitle} numberOfLines={2}>
                {[
                  item.bhk ? bhkLabel(item.bhk) : null,
                  item.propertyType ? item.propertyType : null,
                ].filter(Boolean).join(' ') || item.society || item.location || 'Property Request'}
              </Text>
              {/* Location */}
              {!!(item.society || item.location) && (
                <View style={s.locRow}>
                  <Ionicons name="location-outline" size={11} color={C.inkFaint} />
                  <Text style={s.locText} numberOfLines={1}>
                    {[item.society, item.location].filter(Boolean).join(', ')}
                  </Text>
                </View>
              )}
            </View>

            {/* Quick-complete tick */}
            <TouchableOpacity
              style={s.tick}
              onPress={() => quickComplete(item)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="checkmark" size={16} color="#fff" />
            </TouchableOpacity>
          </View>

          {/* Row 2: Budget + BHK chips */}
          {!!(budget || item.bhk || item.propertyType) && (
            <View style={s.chips}>
              {!!budget && (
                <View style={[s.chip, { backgroundColor: '#ECFDF5' }]}>
                  <Ionicons name="cash-outline" size={11} color={C.green} />
                  <Text style={[s.chipText, { color: C.green }]}>{budgetLabel(budget)}</Text>
                </View>
              )}
              {!!item.bhk && (
                <View style={s.chip}>
                  <Ionicons name="home-outline" size={11} color={C.blue} />
                  <Text style={s.chipText}>{bhkLabel(item.bhk)}</Text>
                </View>
              )}
              {!!item.propertyType && (
                <View style={s.chip}>
                  <Text style={s.chipText}>{item.propertyType}</Text>
                </View>
              )}
            </View>
          )}

          {/* Notes preview */}
          {!!item.notes && (
            <Text style={s.notes} numberOfLines={1}>{item.notes}</Text>
          )}

          {/* Footer: time + view cta */}
          <View style={s.cardFoot}>
            {!!time && (
              <View style={s.timeRow}>
                <Ionicons name="time-outline" size={11} color={C.inkFaint} />
                <Text style={s.timeText}>{time}</Text>
              </View>
            )}
            <View style={s.viewRow}>
              <Text style={s.viewText}>View details</Text>
              <Ionicons name="chevron-forward" size={12} color={C.blue} />
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={s.safe} edges={[]}>
      <StatusBar barStyle="light-content" backgroundColor={C.blueDark} translucent />

      {/* Header */}
      <LinearGradient colors={[C.blueDark, C.blue]} style={[s.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={s.headerTitle}>Property Requests</Text>
          <Text style={s.headerSub}>Tap a card to see full details</Text>
        </View>
        <View style={s.countBadge}>
          <Text style={s.countText}>{requests.length}</Text>
        </View>
      </LinearGradient>

      {/* Sub-header */}
      <View style={s.subHeader}>
        <View>
          <Text style={s.subTitle}>Pending Requests</Text>
          <Text style={s.subSub}>Tap ✓ on a card to mark complete</Text>
        </View>
        <TouchableOpacity style={s.refreshBtn} onPress={() => loadRequests(true)}>
          <Ionicons name="refresh" size={18} color={C.blue} />
        </TouchableOpacity>
      </View>

      {/* Content */}
      {loading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color={C.blue} />
          <Text style={s.mutedText}>Loading requests…</Text>
        </View>
      ) : error ? (
        <View style={s.center}>
          <View style={[s.emptyBox, { backgroundColor: C.redLight }]}>
            <Ionicons name="cloud-offline-outline" size={30} color={C.red} />
          </View>
          <Text style={s.emptyTitle}>Could not load</Text>
          <Text style={s.mutedText}>{error}</Text>
          <TouchableOpacity style={s.retryBtn} onPress={() => loadRequests()}>
            <Ionicons name="refresh" size={15} color="#fff" />
            <Text style={s.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : requests.length === 0 ? (
        <View style={s.center}>
          <View style={[s.emptyBox, { backgroundColor: C.greenLight }]}>
            <Ionicons name="checkmark-done-circle-outline" size={32} color={C.green} />
          </View>
          <Text style={s.emptyTitle}>All caught up!</Text>
          <Text style={s.mutedText}>No pending property requests.</Text>
          <TouchableOpacity style={s.retryBtn} onPress={() => loadRequests(true)}>
            <Ionicons name="refresh" size={15} color="#fff" />
            <Text style={s.retryText}>Refresh</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList removeClippedSubviews windowSize={7} initialNumToRender={10} maxToRenderPerBatch={8}
          data={requests}
          keyExtractor={(item, i) => item.requestId || item._id || item.id || String(i)}
          renderItem={renderItem}
          contentContainerStyle={s.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadRequests(true)}
              tintColor={C.blue}
            />
          }
        />
      )}

      <DetailSheet
        visible={detailVisible}
        item={detailItem}
        onClose={() => setDetailVisible(false)}
        onComplete={quickComplete}
      />
    </SafeAreaView>
  );
}

// ── Screen styles ─────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.surface },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingBottom: 14, minHeight: 68,
  },
  headerTitle: { color: '#fff', fontSize: 16, fontWeight: '800' },
  headerSub:   { color: '#C7D9FF', fontSize: 11, marginTop: 2 },
  countBadge:  {
    backgroundColor: '#fff', minWidth: 30, height: 30,
    borderRadius: 15, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8,
  },
  countText: { color: C.blue, fontWeight: '800', fontSize: 14 },

  subHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10,
  },
  subTitle:   { fontSize: 15, fontWeight: '800', color: C.ink },
  subSub:     { fontSize: 11, color: C.inkSoft, marginTop: 3 },
  refreshBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: C.blueLight, alignItems: 'center', justifyContent: 'center',
  },

  list: { paddingHorizontal: 14, paddingBottom: 32, paddingTop: 4 },

  // ── Card ──────────────────────────────────────────────────────────────────
  card: {
    backgroundColor: C.white,
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1, borderColor: C.border,
    flexDirection: 'row',
    overflow: 'hidden',
    elevation: 2,
    shadowColor: C.ink, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
    width: '100%', maxWidth: SCREEN_WIDTH - 28,
  },
  accent: { width: 4, backgroundColor: C.blue },
  cardInner: { flex: 1, padding: 13 },

  cardTop: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: C.ink, lineHeight: 21 },

  locRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3 },
  locText: { fontSize: 11, color: C.inkFaint, flex: 1 },

  tick: {
    width: 32, height: 32, borderRadius: 9,
    backgroundColor: C.green,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginLeft: 8,
  },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip:  {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: C.blueLight,
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5,
  },
  chipText: { color: C.blue, fontSize: 12, fontWeight: '700' },

  notes: { color: C.inkMid, fontSize: 12, lineHeight: 17, marginBottom: 8, fontStyle: 'italic' },

  cardFoot: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  timeRow:  { flexDirection: 'row', alignItems: 'center', gap: 3 },
  timeText: { fontSize: 11, color: C.inkFaint },
  viewRow:  { flexDirection: 'row', alignItems: 'center', gap: 2 },
  viewText: { color: C.blue, fontSize: 12, fontWeight: '700' },

  // ── Empty/error ───────────────────────────────────────────────────────────
  center: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 28, paddingBottom: 60,
  },
  emptyBox:  {
    width: 64, height: 64, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center', marginBottom: 16,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: C.ink, textAlign: 'center' },
  mutedText:  { color: C.inkSoft, fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  retryBtn:   {
    marginTop: 20, flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: C.blue, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 11,
  },
  retryText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});

// ── Detail sheet styles ───────────────────────────────────────────────────────
const ds = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  backdropTouch: { ...StyleSheet.absoluteFillObject },

  sheet: {
    backgroundColor: C.white,
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    maxHeight: '92%',
    paddingBottom: 34,
  },
  handle: {
    width: 40, height: 4, backgroundColor: C.border, borderRadius: 2,
    alignSelf: 'center', marginTop: 10, marginBottom: 2,
  },

  // Sheet header: status + close
  sheetHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8,
  },
  statusPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20,
  },
  statusDot:  { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 12, fontWeight: '700' },
  closeBtn:   {
    width: 30, height: 30, borderRadius: 8,
    backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center',
  },

  // Hero row
  hero: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    paddingHorizontal: 20, paddingBottom: 16,
    borderBottomWidth: 1, borderBottomColor: C.border,
  },
  heroIcon: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: C.blueLight, alignItems: 'center', justifyContent: 'center',
    marginTop: 2, flexShrink: 0,
  },
  heroTitle:  { fontSize: 17, fontWeight: '800', color: C.ink, lineHeight: 24, flex: 1 },
  heroBudget: { fontSize: 14, color: C.green, fontWeight: '700', marginTop: 4 },
  heroId:     { fontSize: 11, color: C.inkFaint, marginTop: 4 },

  scrollContent: { paddingBottom: 16 },

  // Section
  section: { paddingHorizontal: 20, paddingTop: 20 },
  sectionLabel: {
    fontSize: 11, fontWeight: '700', color: C.inkFaint,
    textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 12,
  },

  // Info blocks grid
  blocksRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  block: {
    backgroundColor: C.surface, borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: C.border,
    minWidth: (SCREEN_WIDTH - 40 - 30) / 2,
    flex: 1,
  },
  blockFull: { width: '100%', flex: undefined },
  blockIcon: {
    width: 26, height: 26, borderRadius: 8,
    backgroundColor: C.blueLight,
    alignItems: 'center', justifyContent: 'center', marginBottom: 8,
  },
  blockLabel: { fontSize: 10, fontWeight: '600', color: C.inkFaint, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.4 },
  blockValue: { fontSize: 14, fontWeight: '700', color: C.ink, lineHeight: 20 },

  // Notes box
  notesBox: {
    flexDirection: 'row', gap: 8, alignItems: 'flex-start',
    backgroundColor: '#FFFBEB', borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: '#FDE68A',
  },
  notesText: { flex: 1, fontSize: 13, color: C.inkMid, lineHeight: 20 },

  // Meta row
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: 13, color: C.inkSoft },

  // Footer
  footer: {
    paddingHorizontal: 20, paddingTop: 14,
    borderTopWidth: 1, borderTopColor: C.border,
  },
  completeBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, backgroundColor: C.green, borderRadius: 14, paddingVertical: 15,
  },
  completeBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
