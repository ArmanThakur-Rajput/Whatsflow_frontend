import React, { useState, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Image, ActivityIndicator, Alert, Modal, Linking, Share, Platform,
  NativeScrollEvent, NativeSyntheticEvent, StatusBar, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { usePropertyStore, Property } from '../../../store/propertyStore';
import axiosInstance from '../../../api/axiosInstance';
import { colors } from '../../../theme/colors';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import {
  downloadDocument, shareLocalFile, openLocalFile, isImageMime, formatSize, docIcon,
} from '../../../utils/propertyDocs';

// ── Palette ──────────────────────────────────────────────────────────────────
const B = {
  blue: colors.primary,
  blueSoft: '#EEF3FF',
  ink: '#0F172A',
  mid: '#475569',
  soft: '#64748B',
  line: '#E6ECF5',
  bg: '#FFFFFF',
};

const AMENITY_TINTS = ['#2563EB', '#16A34A', '#7C3AED', '#DB2777', '#EA580C', '#0891B2'];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** WhatsApp headline without society name: "2BHK Flat in Baner" */
function buildPropertyHeadline(p: any): string {
  const what = [p.flatConfig, p.propertyType].filter(Boolean).join(' ') || 'Property';
  return p.location ? `${what} in ${p.location}` : what;
}

function formatPrice(raw: string | undefined): string {
  if (!raw) return '';
  if (raw.includes('(')) return raw;
  const num = parseFloat(raw.replace(/,/g, ''));
  if (isNaN(num) || num === 0) return raw;
  let short = '';
  if (num >= 10_000_000) short = `${(num / 10_000_000).toFixed(2).replace(/\.?0+$/, '')} Cr`;
  else if (num >= 100_000) short = `${(num / 100_000).toFixed(2).replace(/\.?0+$/, '')} L`;
  else if (num >= 1_000) short = `${(num / 1_000).toFixed(1).replace(/\.?0+$/, '')}k`;
  return short ? `${raw} (${short})` : raw;
}

/** "1.85 Cr", "85 L", "45,000" */
function shortPrice(raw: string | undefined): string {
  if (!raw) return '';
  const num = parseFloat(String(raw).replace(/[^0-9.]/g, ''));
  if (isNaN(num) || num === 0) return String(raw);
  if (num >= 10_000_000) return `${(num / 10_000_000).toFixed(2).replace(/\.?0+$/, '')} Cr`;
  if (num >= 100_000) return `${(num / 100_000).toFixed(2).replace(/\.?0+$/, '')} L`;
  return num.toLocaleString('en-IN');
}

function ordinal(f: string): string {
  if (f === 'Ground') return 'Ground';
  if (!/^\d+$/.test(String(f))) return String(f);
  const n = Number(f);
  const v = n % 100;
  const suf = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] || 'th';
  return `${n}${suf}`;
}

function withSqft(v: string): string {
  return `${v}${/sq\.?\s*ft|sqft/i.test(v) ? '' : ' sqft'}`;
}

function toNumber(v: any): number {
  const n = parseFloat(String(v ?? '').replace(/[^0-9.]/g, ''));
  return isNaN(n) ? 0 : n;
}

function amenityIcon(name: string): string {
  const n = name.toLowerCase();
  if (/pool|swim/.test(n)) return 'water-outline';
  if (/gym|fitness/.test(n)) return 'barbell-outline';
  if (/club/.test(n)) return 'business-outline';
  if (/kid|play|child/.test(n)) return 'happy-outline';
  if (/secur|guard|gate/.test(n)) return 'shield-checkmark-outline';
  if (/park(?!ing)|garden|green/.test(n)) return 'leaf-outline';
  if (/parking/.test(n)) return 'car-outline';
  if (/lift|elevator/.test(n)) return 'swap-vertical-outline';
  if (/power|backup|generator/.test(n)) return 'flash-outline';
  if (/cctv|camera/.test(n)) return 'videocam-outline';
  if (/wifi|internet/.test(n)) return 'wifi-outline';
  if (/jog|track|walk/.test(n)) return 'walk-outline';
  if (/water/.test(n)) return 'water-outline';
  return 'checkmark-circle-outline';
}

const hasValue = (v: any) => v !== undefined && v !== null && String(v).trim() !== '';

// ─── Small UI pieces ──────────────────────────────────────────────────────────
function Card({
  icon, title, actionLabel, onAction, children,
}: {
  icon: string; title: string; actionLabel?: string; onAction?: () => void; children: React.ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={styles.cardIcon}>
          <Ionicons name={icon as any} size={16} color={B.blue} />
        </View>
        <Text style={styles.cardTitle}>{title}</Text>
        {!!actionLabel && (
          <TouchableOpacity style={styles.cardAction} onPress={onAction} activeOpacity={0.7}>
            <Text style={styles.cardActionText}>{actionLabel}</Text>
            <Ionicons
              name={actionLabel === 'View All' ? 'arrow-forward' : actionLabel === 'Show More' ? 'chevron-down' : 'chevron-up'}
              size={13}
              color={B.blue}
            />
          </TouchableOpacity>
        )}
      </View>
      {children}
    </View>
  );
}

type KV = { icon: string; label: string; value: any };

function KVCell({ icon, label, value, width }: KV & { width: number }) {
  return (
    <View style={[styles.kvCell, { width }]}>
      <View style={styles.kvIcon}>
        <Ionicons name={icon as any} size={16} color={B.soft} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.kvLabel} numberOfLines={1}>{label}</Text>
        <Text style={styles.kvValue} numberOfLines={2}>{String(value)}</Text>
      </View>
    </View>
  );
}

export default function PropertyDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const heroRef = useRef<ScrollView>(null);
  const [showAllDetails, setShowAllDetails] = useState(false);
  const [showAllAmenities, setShowAllAmenities] = useState(false);
  const [showFullNotes, setShowFullNotes] = useState(false);
  const { propertyId } = route.params as { propertyId: string };
  const { getPropertyById, deleteProperty } = usePropertyStore();

  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);

  const [photoViewerVisible, setPhotoViewerVisible] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);
  const photos = (property?.photos || []).filter(Boolean);

  // ── Photo download state ────────────────────────────────────────────────────
  const [dl, setDl] = useState<{ mode: 'one' | 'all' | null; done: number; total: number }>(
    { mode: null, done: 0, total: 0 },
  );
  const [dlNote, setDlNote] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const dlNoteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isDownloading = dl.mode !== null;

  // ── Uploaded documents (private files) ─────────────────────────────────────
  const [docBusy, setDocBusy] = useState<{ id: string; action: 'view' | 'share' } | null>(null);
  const [docPreview, setDocPreview] = useState<{ uri: string; name: string; mimeType?: string } | null>(null);

  React.useEffect(() => () => { if (dlNoteTimer.current) clearTimeout(dlNoteTimer.current); }, []);

  const showDlNote = (kind: 'success' | 'error', text: string) => {
    if (dlNoteTimer.current) clearTimeout(dlNoteTimer.current);
    setDlNote({ kind, text });
    dlNoteTimer.current = setTimeout(() => setDlNote(null), 2800);
  };

  // ── WhatsApp helpers ────────────────────────────────────────────────────────
  const { createShareLink } = usePropertyStore();
  const [generatingLink, setGeneratingLink] = React.useState(false);

  const openWhatsApp = async (message: string) => {
    const url = `whatsapp://send?text=${encodeURIComponent(message)}`;
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) await Linking.openURL(url);
      else await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`);
    } catch { await Share.share({ message }); }
  };

  // Build the full WhatsApp message with all details
  // (society / project name is intentionally NOT included)
  function buildFullWhatsAppText(p: any, extraLine?: string): string {
    const isRent = p.listingType === 'Rent';
    const lines: string[] = [
      '*KIN PROPERTY MANAGEMENT*',
      'Your Property, Our Trust',
      '',
      `🏠 *${buildPropertyHeadline(p)}*`,
      `${isRent ? '🏘️ For Rent' : '💼 For Sale'} | ${p.listingType || 'Sale'}`,
    ];
    if (isRent) lines.push(`💰 Rent: ₹${toNumber(p.price).toLocaleString('en-IN')}/mo`);
    else lines.push(`💰 Price: ${formatPrice(p.price)}`);
    if (isRent && toNumber(p.securityDeposit) > 0) lines.push(`🔐 Deposit: ₹${toNumber(p.securityDeposit).toLocaleString('en-IN')}`);
    if (p.maintenance) lines.push(`🔧 Maintenance: ₹${p.maintenance}/mo`);
    lines.push('');
    if (p.floor) lines.push(`🏢 Floor: ${p.floor}${p.totalFloors ? ` / ${p.totalFloors}` : ''}`);
    if (p.carpetArea) lines.push(`📐 Carpet: ${p.carpetArea}`);
    if (p.buildupArea) lines.push(`📏 Buildup: ${p.buildupArea}`);
    if (p.furnishing) lines.push(`🛋️ ${p.furnishing}`);
    if (p.parking) lines.push(`🚗 Parking: ${p.parking}`);
    if (p.sanction) lines.push(`✅ Sanction: ${p.sanction}`);
    if (p.possession) lines.push(`${p.possession === 'Ready to Move' ? '✅' : '🏗️'} ${p.possession}${p.possessionDate ? ` (${p.possessionDate})` : ''}`);
    if (p.propertyAge) lines.push(`📅 Age: ${p.propertyAge}`);
    if (p.facing) lines.push(`🧭 Facing: ${p.facing}`);
    if (p.lift) lines.push(`🛗 Lift: ${p.lift}`);
    if (p.nearbyLocalities) lines.push(`🗺️ Near: ${p.nearbyLocalities}`);
    if (p.amenities?.length) lines.push(`✨ Amenities: ${p.amenities.slice(0,6).join(', ')}${p.amenities.length > 6 ? ` +${p.amenities.length - 6} more` : ''}`);
    if (p.documents?.length) lines.push(`📄 Docs: ${p.documents.join(', ')}`);
    lines.push('');
    if (p.gmapsLink) lines.push(`📌 Map: ${p.gmapsLink}`);
    if (extraLine) { lines.push(''); lines.push(extraLine); }
    lines.push('');
    lines.push('_Contact us for more details & site visit._');
    return lines.join('\n');
  }

  // Button 1: Full details text on WhatsApp
  const handleWhatsAppDetailed = async () => {
    if (!property) return;
    await openWhatsApp(buildFullWhatsAppText(property));
  };

  // ── Instagram helpers ───────────────────────────────────────────────────────
  const [generatingIgLink, setGeneratingIgLink] = React.useState(false);

  // Creates the 24hr share link and returns a full public URL
  const resolveShareUrl = async (id: string): Promise<string> => {
    const { url } = await createShareLink(id);
    const rawShareUrl = String(url || '').trim();
    const backendBaseUrl = String(axiosInstance.defaults.baseURL || '').replace(/\/+$/, '');
    const backendOrigin = backendBaseUrl.replace(/\/api\/?$/, '');
    return /^https?:\/\//i.test(rawShareUrl)
      ? rawShareUrl
      : `${backendOrigin}${rawShareUrl.startsWith('/') ? rawShareUrl : `/${rawShareUrl}`}`;
  };

  // Share Info — builds the 24hr link message and opens the system share sheet
  // (Instagram, WhatsApp, etc.). No native module needed, works via OTA update.
  const handleShareInfo = async () => {
    if (!property) return;
    setGeneratingIgLink(true);
    try {
      const shareUrl = await resolveShareUrl(property._id);
      const p: any = property;
      const isRent = p.listingType === 'Rent';
      const depositVal = toNumber(p.securityDeposit);
      const priceStr = isRent
        ? `₹${toNumber(p.price).toLocaleString('en-IN')}/mo`
        : formatPrice(p.price);

      const message = [
        'KIN PROPERTY MANAGEMENT',
        '',
        `🏠 ${buildPropertyHeadline(p)}`,
        priceStr ? `💰 ${priceStr}` : '',
        isRent && depositVal > 0 ? `🔐 Deposit: ₹${depositVal.toLocaleString('en-IN')}` : '',
        '',
        '📲 View full details, photos & more:',
        shareUrl,
        '',
        'Contact us for site visit',
      ].filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');

      if (Platform.OS === 'web') {
        try { await (navigator as any).clipboard?.writeText(message); } catch { /* ignore */ }
        Alert.alert('Copied', 'Message copied. Paste it in Instagram.');
        await Linking.openURL('https://www.instagram.com/direct/inbox/');
        return;
      }

      // System share sheet — pick Instagram (Direct) and the chat; text comes pre-filled.
      try {
        await Share.share({ message });
      } catch {
        // Fallback: just open Instagram
        Linking.openURL('instagram://direct-inbox').catch(() =>
          Linking.openURL('https://www.instagram.com/direct/inbox/'));
      }
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || e?.message || 'Could not generate link');
    } finally {
      setGeneratingIgLink(false);
    }
  };

  // WhatsApp Share — generates a 24hr property page link with clean title
  const handleWhatsAppLink = async () => {
    if (!property) return;
    setGeneratingLink(true);
    try {
      const { url } = await createShareLink(property._id);

      // Backend may return a relative path such as /api/property-crm/share/<token>.
      // Convert it to a complete public URL for WhatsApp.
      const rawShareUrl = String(url || '').trim();
      const backendBaseUrl = String(axiosInstance.defaults.baseURL || '').replace(/\/+$/, '');
      const backendOrigin = backendBaseUrl.replace(/\/api\/?$/, '');
      const shareUrl = /^https?:\/\//i.test(rawShareUrl)
        ? rawShareUrl
        : `${backendOrigin}${rawShareUrl.startsWith('/') ? rawShareUrl : `/${rawShareUrl}`}`;

      const p = property;
      const isRent = p.listingType === 'Rent';
      const depositVal = toNumber((p as any).securityDeposit);
      const priceStr = isRent
        ? `₹${toNumber(p.price).toLocaleString('en-IN')}/mo`
        : formatPrice(p.price);

      // Clean title line — "2BHK Flat in Baner" (no society name)
      const titleLine = `🏠 *${buildPropertyHeadline(p)}*`;

      const lines = [
        '*KIN PROPERTY MANAGEMENT*',
        '',
        titleLine,
        priceStr ? `💰 ${priceStr}` : '',
        isRent && depositVal > 0 ? `🔐 Deposit: ₹${depositVal.toLocaleString('en-IN')}` : '',
        '',
        '📲 View full details, photos & more:',
        shareUrl,
        '',
        ' Contact us for  site visit',
      ].filter(l => l !== undefined) as string[];

      await openWhatsApp(lines.join('\n'));
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || (e as any).message || 'Could not generate link');
    } finally { setGeneratingLink(false); }
  };

  // Web: browser download via <a download>
  const downloadOneWeb = async (uri: string, index: number) => {
    const response = await fetch(uri);
    if (!response.ok) throw new Error('Could not download image');
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `property-${(property?.projectName || 'image').replace(/[^a-z0-9-_]/gi, '-')}-${index + 1}.jpg`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  };

  // Native: ask gallery permission once (add-only access is enough to save)
  const ensureGalleryPermission = async (): Promise<boolean> => {
    const current = await MediaLibrary.getPermissionsAsync(true);
    if (current.granted) return true;
    const asked = await MediaLibrary.requestPermissionsAsync(true);
    if (asked.granted) return true;
    Alert.alert(
      'Allow photo access',
      'To save property photos straight to your gallery, allow photo access in Settings.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ],
    );
    return false;
  };

  // Native: download to cache -> save into the gallery -> delete the temp file
  const saveOneToGallery = async (uri: string, index: number) => {
    const ext = (uri.split('?')[0].match(/\.(jpe?g|png|webp|heic)$/i)?.[1] || 'jpg').toLowerCase();
    const name = (property?.projectName || 'property').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    const dir = FileSystem.cacheDirectory || FileSystem.documentDirectory || '';
    const res = await FileSystem.downloadAsync(uri, `${dir}${name}-${index + 1}-${Date.now()}.${ext}`);
    if (res.status && res.status >= 400) throw new Error('Download failed');
    try {
      await MediaLibrary.saveToLibraryAsync(res.uri);
    } finally {
      FileSystem.deleteAsync(res.uri, { idempotent: true }).catch(() => {});
    }
  };

  const downloadOne = async (uri: string, index: number) => {
    if (isDownloading) return;
    setDl({ mode: 'one', done: 0, total: 1 });
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        await downloadOneWeb(uri, index);
        showDlNote('success', 'Photo downloaded');
        return;
      }
      if (!(await ensureGalleryPermission())) return;
      await saveOneToGallery(uri, index);
      showDlNote('success', 'Saved to gallery');
    } catch {
      showDlNote('error', "Couldn't save the photo. Check your connection and try again.");
    } finally {
      setDl({ mode: null, done: 0, total: 0 });
    }
  };

  const downloadAllPhotos = async () => {
    if (!photos.length || isDownloading) return;
    setDl({ mode: 'all', done: 0, total: photos.length });
    try {
      const isWeb = Platform.OS === 'web' && typeof document !== 'undefined';
      if (!isWeb && !(await ensureGalleryPermission())) return;

      let ok = 0;
      for (let i = 0; i < photos.length; i++) {
        try {
          if (isWeb) await downloadOneWeb(photos[i], i);
          else await saveOneToGallery(photos[i], i);
          ok++;
        } catch { /* keep going, report at the end */ }
        setDl((d) => ({ ...d, done: i + 1 }));
      }

      if (ok === photos.length) {
        showDlNote('success', `${ok} photo${ok > 1 ? 's' : ''} ${isWeb ? 'downloaded' : 'saved to gallery'}`);
      } else if (ok > 0) {
        showDlNote('error', `${ok} of ${photos.length} saved. Some photos failed.`);
      } else {
        showDlNote('error', "Couldn't save the photos. Check your connection and try again.");
      }
    } finally {
      setDl({ mode: null, done: 0, total: 0 });
    }
  };

  // Refetch whenever this screen becomes active again (e.g. after photo upload).
  // Keep the currently displayed property visible during background refreshes.
  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      getPropertyById(propertyId)
        .then((freshProperty) => {
          if (isActive && freshProperty) setProperty(freshProperty);
        })
        .catch(() => {
          // Keep the current details visible if a background refresh fails.
        })
        .finally(() => {
          if (isActive) setLoading(false);
        });

      return () => {
        isActive = false;
      };
    }, [propertyId, getPropertyById])
  );

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center' }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!property) return null;

  const p: any = property;
  const isRent = p.listingType === 'Rent' || property.intent === 'rent';
  const statusColor = property.status === 'available' ? '#16A34A' : property.status === 'sold' ? '#DC2626' : '#D97706';
  const statusLabel = property.status === 'available' ? 'Available' : property.status === 'sold' ? 'Sold' : 'Rented';
  const statusIcon = property.status === 'available' ? 'checkmark-circle' : property.status === 'sold' ? 'close-circle' : 'time';

  // ── Responsive sizing ──
  const contentW = Math.min(width, 720);
  const heroW = contentW - 32;
  const heroH = Math.round(heroW * 0.62);
  const innerW = contentW - 32 - 28; // screen margin + card padding
  const kvCols = contentW >= 560 ? 3 : 2;
  const kvW = Math.floor((innerW - 12 * (kvCols - 1)) / kvCols);
  const amCols = 3; // Fixed 3-column amenities grid


  // ── Thumbnails (max 6 slots, last one shows +N) ──
  // View: images open in an in-app preview, everything else opens in a viewer app.
  const handleViewDoc = async (d: any) => {
    if (docBusy) return;
    setDocBusy({ id: d._id, action: 'view' });
    try {
      const uri = await downloadDocument(property!._id, d);
      if (isImageMime(d.mimeType, d.name)) setDocPreview({ uri, name: d.name, mimeType: d.mimeType });
      else await openLocalFile(uri, d.mimeType);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not open the document');
    } finally { setDocBusy(null); }
  };

  // Share: only THIS file goes out, via the system share sheet (WhatsApp, Gmail, Drive…).
  const handleShareDoc = async (d: any) => {
    if (docBusy) return;
    setDocBusy({ id: d._id, action: 'share' });
    try {
      const uri = await downloadDocument(property!._id, d);
      await shareLocalFile(uri, d.mimeType, d.name);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not share the document');
    } finally { setDocBusy(null); }
  };

  const slots = Math.min(photos.length, 6);
  const thumbW = slots > 0 ? Math.floor((heroW - 8 * (slots - 1)) / slots) : 0;
  const extraPhotos = photos.length > 6 ? photos.length - 5 : 0;

  const goToPhoto = (i: number) => {
    setCurrentPhotoIndex(i);
    setActivePhotoIndex(i);
    heroRef.current?.scrollTo({ x: i * heroW, animated: true });
  };

  // ── Price ──
  const rentNum = toNumber(property.price);
  const depositNum = toNumber(p.securityDeposit);
  const showRent = isRent && rentNum > 0;
  const showDeposit = isRent && depositNum > 0;
  const mainPrice = showRent
    ? `₹${rentNum.toLocaleString('en-IN')}`
    : property.price ? `₹${shortPrice(property.price)}` : '';
  const depositText = showDeposit
    ? `Deposit ₹${depositNum.toLocaleString('en-IN')}` : '';

  // ── Title ──
  const title = [property.flatConfig, property.propertyType].filter(Boolean).join(' ') || property.projectName;
  const locationLine = [property.projectName, property.location].filter(Boolean).join(', ');

  // ── Stats bar ──
  const stats = [
    property.flatConfig && { icon: 'bed-outline', value: property.flatConfig, label: 'Config' },
    (property.carpetArea || property.buildupArea) && {
      icon: 'expand-outline',
      value: String(property.carpetArea || property.buildupArea).replace(/\s*(sq\.?\s*ft|sqft)\s*$/i, ''),
      label: 'Sq. Ft.',
    },
    property.floor && { icon: 'layers-outline', value: ordinal(property.floor), label: 'Floor' },
    property.parking && { icon: 'car-outline', value: property.parking, label: 'Parking' },
  ].filter(Boolean) as { icon: string; value: string; label: string }[];

  // ── Key details ──
  const floorText = property.floor
    ? (p.totalFloors ? `${ordinal(property.floor)} of ${p.totalFloors}` : `${ordinal(property.floor)} Floor`)
    : '';
  const keyItems: KV[] = ([
    { icon: 'business-outline', label: 'Project', value: property.projectName },
    { icon: 'home-outline', label: 'Property Type', value: property.propertyType },
    { icon: 'cash-outline', label: showRent ? 'Rent' : 'Price', value: mainPrice ? `${mainPrice}${showRent ? '/mo' : ''}` : '' },
    { icon: 'expand-outline', label: 'Built-up Area', value: property.buildupArea ? withSqft(property.buildupArea) : '' },
    { icon: 'layers-outline', label: 'Floor', value: floorText },
    { icon: 'calendar-outline', label: 'Possession', value: p.possession },
    { icon: 'compass-outline', label: 'Facing', value: property.facing },
    { icon: 'bed-outline', label: 'Furnishing', value: p.furnishing },
    { icon: 'resize-outline', label: 'Carpet Area', value: property.carpetArea ? withSqft(property.carpetArea) : '' },
    { icon: 'shield-checkmark-outline', label: 'Security Deposit', value: showDeposit ? `₹${depositNum.toLocaleString('en-IN')}` : '' },
    { icon: 'construct-outline', label: 'Maintenance', value: p.maintenance ? `₹${p.maintenance}/mo` : '' },
    { icon: 'time-outline', label: 'Property Age', value: p.propertyAge },
    { icon: 'calendar-number-outline', label: 'Expected Date', value: p.possessionDate },
    { icon: 'map-outline', label: 'Plot Area', value: property.plotArea },
    { icon: 'business-outline', label: 'Building Area', value: property.buildingArea },
    { icon: 'apps-outline', label: 'Flats on Floor', value: property.flatsOnFloor },
    { icon: 'git-branch-outline', label: 'Wings', value: property.wings },
    { icon: 'document-attach-outline', label: 'Sanction', value: property.sanction },
    { icon: 'water-outline', label: 'Water Source', value: property.water },
    { icon: 'trending-up-outline', label: 'Lift', value: property.lift },
  ] as KV[]).filter((k) => hasValue(k.value));
  const keyShown = showAllDetails ? keyItems : keyItems.slice(0, kvCols * 4);

  // ── Amenities ──
  const amenities: string[] = (property.amenities || []).filter(Boolean);
  const amShown = showAllAmenities ? amenities : amenities.slice(0, 9);

  // ── Notes ──
  const notes = property.notes || '';
  const notesLong = notes.length > 150;

  const contactRows = [
    property.ownerName && { icon: 'person-outline', label: 'Owner', value: property.ownerName, phone: '' },
    property.ownerPhone && { icon: 'call-outline', label: 'Owner phone', value: property.ownerPhone, phone: property.ownerPhone },
    property.tenantPhone && { icon: 'call-outline', label: 'Tenant phone', value: property.tenantPhone, phone: property.tenantPhone },
  ].filter(Boolean) as { icon: string; label: string; value: string; phone: string }[];


  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" translucent />

      {/* ── Top bar ── */}
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <View style={[styles.topInner, { width: contentW }]}>
          <TouchableOpacity style={styles.roundBtn} onPress={() => navigation.goBack()} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="arrow-back" size={20} color={B.ink} />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Property Details</Text>
          <View style={styles.plainBtn} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ alignItems: 'center', paddingTop: 6, paddingBottom: insets.bottom + 110 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ width: contentW, paddingHorizontal: 16 }}>

          {/* ── Hero ── */}
          <View style={[styles.hero, { width: heroW, height: heroH }]}>
            {photos.length > 0 ? (
              <ScrollView
                ref={heroRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                scrollEventThrottle={16}
                onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
                  const index = Math.round(e.nativeEvent.contentOffset.x / heroW);
                  setCurrentPhotoIndex(index);
                  setActivePhotoIndex(index);
                }}
              >
                {photos.map((uri, index) => (
                  <TouchableOpacity
                    key={`${uri}-${index}`}
                    activeOpacity={0.95}
                    onPress={() => { setActivePhotoIndex(index); setPhotoViewerVisible(true); }}
                  >
                    <Image source={{ uri }} style={{ width: heroW, height: heroH }} resizeMode="cover" />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <View style={styles.heroEmpty}>
                <Ionicons name="image-outline" size={42} color="#9AA7BD" />
                <Text style={styles.heroEmptyText}>No photos yet</Text>
              </View>
            )}

            {photos.length > 0 && (
              <View style={styles.counterBadge} pointerEvents="none">
                <Ionicons name="camera-outline" size={15} color="#fff" />
                <Text style={styles.counterText}>{currentPhotoIndex + 1}/{photos.length}</Text>
              </View>
            )}

            <View style={[styles.statusBadge, { backgroundColor: statusColor }]} pointerEvents="none">
              <Ionicons name={statusIcon as any} size={14} color="#fff" />
              <Text style={styles.statusBadgeText}>{statusLabel}</Text>
            </View>
          </View>

          {/* ── Thumbnails ── */}
          {photos.length > 1 && (
            <View style={styles.thumbRow}>
              {photos.slice(0, slots).map((uri, i) => {
                const isMore = extraPhotos > 0 && i === slots - 1;
                const active = i === currentPhotoIndex && !isMore;
                return (
                  <TouchableOpacity
                    key={`${uri}-t${i}`}
                    activeOpacity={0.85}
                    onPress={() => (isMore ? (setActivePhotoIndex(i), setPhotoViewerVisible(true)) : goToPhoto(i))}
                    style={[styles.thumb, { width: thumbW, height: Math.round(thumbW * 0.8) }, active && styles.thumbActive]}
                  >
                    <Image source={{ uri }} style={styles.thumbImg} resizeMode="cover" />
                    {isMore && (
                      <View style={styles.thumbMore}>
                        <Text style={styles.thumbMoreText}>+{extraPhotos}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* ── Title + price ── */}
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={2}>{title}</Text>
          </View>

          {!!mainPrice && (
            <View style={styles.priceRow}>
              <Text style={styles.price}>{mainPrice}</Text>
              {showRent && <Text style={styles.priceSuffix}>/month</Text>}
            </View>
          )}
          {!!depositText && <Text style={styles.perSqft}>{depositText}</Text>}

          {!!locationLine && (
            <TouchableOpacity
              style={styles.locRow}
              activeOpacity={property.gmapsLink ? 0.7 : 1}
              disabled={!property.gmapsLink}
              onPress={() =>
                Linking.openURL(property.gmapsLink as string).catch(() =>
                  Alert.alert('Error', 'Could not open the map link'))
              }
            >
              <Ionicons name="location-outline" size={18} color={B.soft} />
              <Text style={styles.locText} numberOfLines={2}>{locationLine}</Text>
              {!!property.gmapsLink && <Ionicons name="navigate-outline" size={16} color={B.blue} />}
            </TouchableOpacity>
          )}

          {/* ── Stats bar ── */}
          {stats.length > 0 && (
            <View style={styles.statsBar}>
              {stats.map((s, i) => (
                <View key={s.label} style={[styles.statItem, i > 0 && styles.statDivider]}>
                  <Ionicons name={s.icon as any} size={22} color={B.soft} />
                  <Text style={styles.statValue} numberOfLines={1}>{s.value}</Text>
                  <Text style={styles.statLabel}>{s.label}</Text>
                </View>
              ))}
            </View>
          )}

          {/* ── Uploaded documents (kept near the top for quick access) ── */}
          {!!p.documentFiles?.length && (
            <Card icon="folder-open-outline" title={`Property Documents (${p.documentFiles.length})`}>
              {p.documentFiles.map((d: any, i: number) => {
                const busyView = docBusy?.id === d._id && docBusy.action === 'view';
                const busyShare = docBusy?.id === d._id && docBusy.action === 'share';
                return (
                  <View key={d._id} style={[styles.fileRow, i > 0 && styles.contactLine]}>
                    <View style={styles.fileIcon}>
                      <Ionicons name={docIcon(d.mimeType, d.name) as any} size={20} color={B.blue} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fileName} numberOfLines={1}>{d.name}</Text>
                      <Text style={styles.fileMeta}>{formatSize(d.size)}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.fileBtn}
                      onPress={() => handleViewDoc(d)}
                      disabled={!!docBusy}
                      activeOpacity={0.7}
                    >
                      {busyView
                        ? <ActivityIndicator size="small" color={B.blue} />
                        : <><Ionicons name="eye-outline" size={16} color={B.blue} /><Text style={styles.fileBtnText}>View</Text></>}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.fileBtn, styles.fileBtnSolid]}
                      onPress={() => handleShareDoc(d)}
                      disabled={!!docBusy}
                      activeOpacity={0.7}
                    >
                      {busyShare
                        ? <ActivityIndicator size="small" color="#fff" />
                        : <><Ionicons name="share-social-outline" size={16} color="#fff" /><Text style={[styles.fileBtnText, { color: '#fff' }]}>Share</Text></>}
                    </TouchableOpacity>
                  </View>
                );
              })}
              <Text style={styles.filePrivacy}>
                Private files — not included when you share the property on WhatsApp.
              </Text>
            </Card>
          )}

          {/* ── Key details ── */}
          {keyItems.length > 0 && (
            <Card
              icon="document-text-outline"
              title="Key Details"
              actionLabel={keyItems.length > kvCols * 4 ? (showAllDetails ? 'Show Less' : 'View All') : undefined}
              onAction={() => setShowAllDetails((v) => !v)}
            >
              <View style={styles.kvGrid}>
                {keyShown.map((k) => (
                  <KVCell key={k.label} {...k} width={kvW} />
                ))}
              </View>
            </Card>
          )}

          {/* ── Amenities ── */}
          {amenities.length > 0 && (
            <Card
              icon="sparkles-outline"
              title="Amenities"
              actionLabel={amenities.length > 9 ? (showAllAmenities ? 'Show Less' : 'View All') : undefined}
              onAction={() => setShowAllAmenities((v) => !v)}
            >
              <View style={styles.amGrid}>
                {amShown.map((a, i) => {
                  const tint = AMENITY_TINTS[i % AMENITY_TINTS.length];
                  return (
                    <View key={`${a}-${i}`} style={[styles.amTile, { backgroundColor: tint + '12' }]}>
                      <Ionicons name={amenityIcon(a) as any} size={24} color={tint} />
                      <Text style={styles.amText} numberOfLines={2}>{a}</Text>
                    </View>
                  );
                })}
              </View>
            </Card>
          )}

          {/* ── Description / notes ── */}
          {!!notes && (
            <Card
              icon="reader-outline"
              title="Description"
              actionLabel={notesLong ? (showFullNotes ? 'Show Less' : 'Show More') : undefined}
              onAction={() => setShowFullNotes((v) => !v)}
            >
              <Text style={styles.desc} numberOfLines={showFullNotes || !notesLong ? undefined : 3}>{notes}</Text>
            </Card>
          )}

          {/* ── Documents ── */}
          {!!p.documents?.length && (
            <Card icon="documents-outline" title="Documents">
              <View style={styles.docWrap}>
                {p.documents.map((d: string) => (
                  <View key={d} style={styles.docChip}>
                    <Ionicons name="checkmark-circle" size={15} color="#16A34A" />
                    <Text style={styles.docText}>{d}</Text>
                  </View>
                ))}
              </View>
            </Card>
          )}

          {/* ── Contact ── */}
          {contactRows.length > 0 && (
            <Card icon="person-circle-outline" title="Contact">
              {contactRows.map((c, i) => (
                <View key={c.label} style={[styles.contactRow, i > 0 && styles.contactLine]}>
                  <View style={styles.kvIcon}>
                    <Ionicons name={c.icon as any} size={16} color={B.soft} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.kvLabel}>{c.label}</Text>
                    <Text style={styles.kvValue}>{c.value}</Text>
                  </View>
                  {!!c.phone && (
                    <TouchableOpacity
                      style={styles.callBtn}
                      onPress={() => Linking.openURL(`tel:${c.phone}`)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="call" size={17} color="#fff" />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </Card>
          )}
        </View>
      </ScrollView>

      {/* ── Bottom bar ── */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={[styles.bottomInner, { width: contentW - 32 }]}>
          <TouchableOpacity
            style={styles.outlineBtn}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('UploadPropertyPhotos', { propertyId: property._id, isEdit: true })}
          >
            <Ionicons name="images-outline" size={20} color={B.blue} />
            <Text style={styles.outlineBtnText}>Photos</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.solidBtn}
            activeOpacity={0.85}
            onPress={handleShareInfo}
            disabled={generatingIgLink}
          >
            {generatingIgLink ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Ionicons name="share-social-outline" size={20} color="#fff" />
                <Text style={styles.solidBtnText}>Share Info</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Full-screen photo viewer ── */}
      <Modal visible={!!docPreview} transparent animationType="fade" onRequestClose={() => setDocPreview(null)}>
        <View style={styles.docPreviewWrap}>
          <View style={[styles.docPreviewBar, { paddingTop: insets.top + 8 }]}>
            <TouchableOpacity onPress={() => setDocPreview(null)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="close" size={26} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.docPreviewTitle} numberOfLines={1}>{docPreview?.name}</Text>
            <TouchableOpacity
              onPress={() => docPreview && shareLocalFile(docPreview.uri, docPreview.mimeType, docPreview.name).catch(() => {})}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="share-social-outline" size={24} color="#fff" />
            </TouchableOpacity>
          </View>
          {!!docPreview && <Image source={{ uri: docPreview.uri }} resizeMode="contain" style={styles.docPreviewImg} />}
        </View>
      </Modal>

      <Modal
        visible={photoViewerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!isDownloading) setPhotoViewerVisible(false); }}
      >
        <View style={[styles.viewerOverlay, { paddingTop: insets.top + 10, paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>
          <View style={styles.viewerHeader}>
            <View style={styles.viewerCountPill}>
              <Text style={styles.viewerCount}>{photos.length ? `${activePhotoIndex + 1} / ${photos.length}` : 'Photos'}</Text>
            </View>
            <TouchableOpacity
              onPress={() => setPhotoViewerVisible(false)}
              style={styles.viewerClose}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Close"
            >
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          {photos.length > 0 && (
            <View style={styles.viewerImageRow}>
              <TouchableOpacity
                style={styles.viewerArrow}
                disabled={activePhotoIndex <= 0}
                onPress={() => setActivePhotoIndex((i) => Math.max(0, i - 1))}
              >
                <Ionicons name="chevron-back" size={28} color={activePhotoIndex <= 0 ? '#777' : '#FFFFFF'} />
              </TouchableOpacity>
              <Image source={{ uri: photos[activePhotoIndex] }} resizeMode="contain" style={styles.viewerImage} />
              <TouchableOpacity
                style={styles.viewerArrow}
                disabled={activePhotoIndex >= photos.length - 1}
                onPress={() => setActivePhotoIndex((i) => Math.min(photos.length - 1, i + 1))}
              >
                <Ionicons name="chevron-forward" size={28} color={activePhotoIndex >= photos.length - 1 ? '#777' : '#FFFFFF'} />
              </TouchableOpacity>
            </View>
          )}

          {/* Result message (floats above buttons so layout never jumps) */}
          {dlNote && (
            <View pointerEvents="none" style={[styles.dlNoteWrap, { bottom: Math.max(insets.bottom, 12) + 92 }]}>
              <View style={[styles.dlNote, dlNote.kind === 'success' ? styles.dlNoteOk : styles.dlNoteErr]}>
                <Ionicons
                  name={dlNote.kind === 'success' ? 'checkmark-circle' : 'alert-circle'}
                  size={18} color="#FFFFFF"
                />
                <Text style={styles.dlNoteText}>{dlNote.text}</Text>
              </View>
            </View>
          )}

          {/* Progress (download all) */}
          <View style={styles.dlTrack}>
            {dl.mode === 'all' && dl.total > 0 && (
              <View style={[styles.dlFill, { width: `${(dl.done / dl.total) * 100}%` as any }]} />
            )}
          </View>

          <View style={styles.viewerButtons}>
            <TouchableOpacity
              style={[styles.dlBtnPrimary, (isDownloading || !photos.length) && styles.dlBtnDisabled]}
              disabled={!photos.length || isDownloading}
              onPress={() => downloadOne(photos[activePhotoIndex], activePhotoIndex)}
              activeOpacity={0.85}
            >
              {dl.mode === 'one'
                ? <ActivityIndicator size="small" color="#FFFFFF" />
                : <Ionicons name="download-outline" size={20} color="#FFFFFF" />}
              <Text style={styles.dlBtnPrimaryText}>{dl.mode === 'one' ? 'Saving…' : 'Download'}</Text>
            </TouchableOpacity>
            {photos.length > 1 && (
              <TouchableOpacity
                style={[styles.dlBtnGhost, isDownloading && styles.dlBtnDisabled]}
                disabled={isDownloading}
                onPress={downloadAllPhotos}
                activeOpacity={0.85}
              >
                {dl.mode === 'all'
                  ? <ActivityIndicator size="small" color="#FFFFFF" />
                  : <Ionicons name="albums-outline" size={20} color="#FFFFFF" />}
                <Text style={styles.dlBtnGhostText}>
                  {dl.mode === 'all' ? `Saving ${dl.done}/${dl.total}` : `Download all (${photos.length})`}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: B.bg },

  // Top bar
  topBar: { backgroundColor: B.bg, alignItems: 'center', paddingBottom: 8, paddingHorizontal: 16 },
  topInner: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 },
  roundBtn: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: B.bg,
    borderWidth: 1, borderColor: B.line, justifyContent: 'center', alignItems: 'center',
    elevation: 2, shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
  },
  topTitle: { flex: 1, fontSize: 19, fontWeight: '700', color: B.ink },
  plainBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },

  // Hero
  hero: { borderRadius: 18, overflow: 'hidden', backgroundColor: '#E8EEF8' },
  heroEmpty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8 },
  heroEmptyText: { fontSize: 13, color: '#8A98B1' },
  counterBadge: {
    position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: 'rgba(15,23,42,0.6)', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7,
  },
  counterText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  statusBadge: {
    position: 'absolute', top: 14, right: 14, flexDirection: 'row', alignItems: 'center', gap: 6,
    borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7,
  },
  statusBadgeText: { color: '#fff', fontSize: 13, fontWeight: '600' },

  // Thumbs
  thumbRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  thumb: { borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  thumbActive: { borderColor: B.blue },
  thumbImg: { width: '100%', height: '100%' },
  thumbMore: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center' },
  thumbMoreText: { color: '#fff', fontSize: 18, fontWeight: '700' },

  // Title
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 18 },
  title: { flex: 1, fontSize: 25, fontWeight: '700', color: B.ink, letterSpacing: -0.4 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 8 },
  price: { fontSize: 27, fontWeight: '700', color: B.blue, letterSpacing: -0.5 },
  priceSuffix: { fontSize: 14, color: B.soft, fontWeight: '500' },
  perSqft: { fontSize: 14, color: B.soft, marginTop: 4 },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 10 },
  locText: { flex: 1, fontSize: 15, color: B.mid },

  // Stats
  statsBar: {
    flexDirection: 'row', backgroundColor: '#F3F6FC', borderRadius: 16,
    paddingVertical: 14, marginTop: 18, marginBottom: 16,
  },
  statItem: { flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  statDivider: { borderLeftWidth: 1, borderLeftColor: '#DDE5F2' },
  statValue: { fontSize: 15, fontWeight: '700', color: B.ink, marginTop: 2 },
  statLabel: { fontSize: 12, color: B.soft },

  // Cards
  card: {
    backgroundColor: B.bg, borderRadius: 18, borderWidth: 1, borderColor: B.line,
    padding: 14, marginBottom: 14,
    elevation: 1, shadowColor: '#0F172A', shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 2 },
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  cardIcon: { width: 28, height: 28, borderRadius: 8, backgroundColor: B.blueSoft, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: B.ink },
  cardAction: {
    flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: B.blueSoft,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16,
  },
  cardActionText: { color: B.blue, fontSize: 13, fontWeight: '600' },

  // Key details
  kvGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 16 },
  kvCell: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kvIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#F3F6FC', justifyContent: 'center', alignItems: 'center' },
  kvLabel: { fontSize: 12, color: B.soft },
  kvValue: { fontSize: 14, fontWeight: '600', color: B.ink, marginTop: 1 },

  // Amenities
  amGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', columnGap: '5%', rowGap: 10 },
  amTile: { width: '30%', maxWidth: '30%', flexBasis: '30%', flexGrow: 0, flexShrink: 0, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 4, alignItems: 'center', gap: 8, minHeight: 84, justifyContent: 'center' },
  amText: { fontSize: 12, color: B.mid, textAlign: 'center' },

  // Description / docs
  desc: { fontSize: 15, color: B.mid, lineHeight: 23 },
  // Uploaded document rows
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  fileIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: B.blueSoft, justifyContent: 'center', alignItems: 'center' },
  fileName: { fontSize: 14, fontWeight: '600', color: B.ink },
  fileMeta: { fontSize: 12, color: B.soft, marginTop: 2 },
  fileBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minWidth: 66, height: 34,
    paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: B.blue, backgroundColor: B.bg,
  },
  fileBtnSolid: { backgroundColor: B.blue },
  fileBtnText: { fontSize: 12.5, fontWeight: '600', color: B.blue },
  filePrivacy: { fontSize: 11.5, color: B.soft, marginTop: 6 },
  docPreviewWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' },
  docPreviewBar: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingBottom: 10 },
  docPreviewTitle: { flex: 1, color: '#fff', fontSize: 15, fontWeight: '600' },
  docPreviewImg: { flex: 1, width: '100%' },

  docWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  docChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F0FAF4',
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16,
  },
  docText: { fontSize: 13, color: '#166534', fontWeight: '500' },

  // Map / contact
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  contactLine: { borderTopWidth: 1, borderTopColor: B.line },
  callBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#16A34A', justifyContent: 'center', alignItems: 'center' },

  // Bottom bar
  bottomBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center',
    backgroundColor: B.bg, borderTopWidth: 1, borderTopColor: B.line, paddingTop: 12, paddingHorizontal: 16,
  },
  bottomInner: { flexDirection: 'row', gap: 12, maxWidth: '100%' },
  outlineBtn: {
    flex: 1, height: 54, borderRadius: 16, borderWidth: 1.5, borderColor: B.blue,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: B.bg,
  },
  outlineBtnText: { color: B.blue, fontSize: 16, fontWeight: '600' },
  solidBtn: {
    flex: 1.5, height: 54, borderRadius: 16, backgroundColor: B.blue,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  solidBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },

  // Viewer
  viewerOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'space-between' },
  viewerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 },
  viewerCountPill: { backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20 },
  viewerCount: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  viewerClose: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  viewerImageRow: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  viewerArrow: { width: 42, alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
  viewerImage: { flex: 1, height: '82%' as any },
  viewerButtons: { flexDirection: 'row', gap: 10, paddingHorizontal: 14 },
  dlBtnPrimary: { flex: 1, minHeight: 52, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 16, backgroundColor: colors.primary },
  dlBtnPrimaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  dlBtnGhost: { flex: 1.25, minHeight: 52, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  dlBtnGhostText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  dlBtnDisabled: { opacity: 0.55 },
  dlTrack: { height: 3, marginHorizontal: 14, marginBottom: 10, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
  dlFill: { height: 3, backgroundColor: '#FFFFFF' },
  dlNoteWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  dlNote: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 22, maxWidth: '88%' },
  dlNoteOk: { backgroundColor: '#16A34A' },
  dlNoteErr: { backgroundColor: '#DC2626' },
  dlNoteText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', flexShrink: 1 },
});