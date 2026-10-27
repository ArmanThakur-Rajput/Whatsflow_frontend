import React, { useState, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Image, ActivityIndicator, Dimensions, FlatList, Alert, Modal, Linking, Share, Platform, NativeScrollEvent, NativeSyntheticEvent, Vibration,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { useCallback } from 'react';
import { usePropertyStore, Property } from '../../../store/propertyStore';
import { colors } from '../../../theme/colors';
import { typography } from '../../../theme/typography';
import { spacing } from '../../../theme/spacing';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

const { width } = Dimensions.get('window');

// ─── Price display helper ─────────────────────────────────────────────────────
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

function InfoRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>
        <Ionicons name={icon as any} size={16} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

export default function PropertyDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { propertyId } = route.params as { propertyId: string };
  const { getPropertyById, deleteProperty } = usePropertyStore();

  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);

  const [photoViewerVisible, setPhotoViewerVisible] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState(0);
  const photos = (property?.photos || []).filter(Boolean);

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
  function buildFullWhatsAppText(p: any, extraLine?: string): string {
    const isRent = p.listingType === 'Rent';
    const lines: string[] = [
      '*KIN PROPERTY MANAGEMENT*',
      '_Your Property, Our Trust_',
      '',
      `🏠 *${p.projectName}*`,
      `📍 ${p.location}`,
      `🏷️ ${p.propertyType}${p.flatConfig ? ` | ${p.flatConfig}` : ''}`,
      `${isRent ? '🏘️ For Rent' : '💼 For Sale'} | ${p.listingType || 'Sale'}`,
    ];
    if (isRent && p.monthlyRent) lines.push(`💰 Rent: ₹${Number(String(p.monthlyRent).replace(/,/g,'')).toLocaleString('en-IN')}/mo`);
    else lines.push(`💰 Price: ${formatPrice(p.price)}`);
    if (isRent && p.securityDeposit) lines.push(`🔐 Deposit: ₹${Number(String(p.securityDeposit).replace(/,/g,'')).toLocaleString('en-IN')}`);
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

  // Button 2: Short intro + deployed link (24 hrs)
  const handleWhatsAppLink = async () => {
    if (!property) return;
    setGeneratingLink(true);
    try {
      const { url } = await createShareLink(property._id);
      const p = property;
      const isRent = p.listingType === 'Rent';
      const lines = [
        '*KIN PROPERTY MANAGEMENT*',
        '_Your Property, Our Trust_',
        '',
        `🏠 *${p.projectName}*`,
        `📍 ${p.location}`,
        `🏷️ ${p.propertyType}${p.flatConfig ? ` | ${p.flatConfig}` : ''}`,
        `${isRent ? '🏘️ For Rent' : '💼 For Sale'}`,
        p.monthlyRent ? `💰 ₹${Number(String(p.monthlyRent).replace(/,/g,'')).toLocaleString('en-IN')}/mo` : `💰 ${formatPrice(p.price)}`,
        '',
        '👇 *View full property details (photos + all info):*',
        url,
        '',
        '_Link valid for 24 hours_',
        '_Contact us for site visit_',
      ];
      await openWhatsApp(lines.join('\n'));
    } catch (e: any) {
      Alert.alert('Error', e?.response?.data?.message || e.message || 'Could not generate link');
    } finally { setGeneratingLink(false); }
  };

  const downloadOne = async (uri: string, index: number) => {
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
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
      } else {
        const directory = FileSystem.cacheDirectory || FileSystem.documentDirectory || '';
        const result = await FileSystem.downloadAsync(uri, `${directory}property-image-${index + 1}.jpg`);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(result.uri, { mimeType: 'image/jpeg' });
        }
      }
    } catch {
      Alert.alert('Download failed', 'Image download nahi ho paayi. Image URL/storage access check karo.');
    }
  };

  const downloadAllPhotos = async () => {
    if (!photos.length) return;
    for (let i = 0; i < photos.length; i++) {
      await downloadOne(photos[i], i);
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
      <SafeAreaView style={styles.container} edges={['top']}>
        <ActivityIndicator style={{ flex: 1 }} color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (!property) return null;

  const statusColor = property.status === 'available' ? colors.success : property.status === 'sold' ? colors.error : colors.warning;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} nestedScrollEnabled={false}>

        {/* ── Hero Image Carousel with overlaid back button ── */}
        <View style={styles.heroContainer}>
          {(property.photos?.length ?? 0) > 0 ? (
            <>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                scrollEventThrottle={16}
                onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
                  const index = Math.round(e.nativeEvent.contentOffset.x / width);
                  setCurrentPhotoIndex(index);
                  setActivePhotoIndex(index);
                }}
              >
                {(property.photos || []).map((uri, index) => (
                  <TouchableOpacity
                    key={uri}
                    activeOpacity={0.92}
                    onPress={() => { setActivePhotoIndex(index); setPhotoViewerVisible(true); }}
                  >
                    <Image
                      source={{ uri }}
                      style={styles.heroImage}
                      resizeMode="cover"
                    />
                  </TouchableOpacity>
                ))}
              </ScrollView>
              {/* Dot indicators */}
              {(property.photos?.length ?? 0) > 1 && (
                <View style={styles.dotRow}>
                  {(property.photos || []).map((_, i) => (
                    <View key={i} style={[styles.dot, i === currentPhotoIndex && styles.dotActive]} />
                  ))}
                </View>
              )}
              {/* Photo count badge */}
              <View style={styles.photoCountBadge}>
                <Ionicons name="images-outline" size={12} color="#fff" />
                <Text style={styles.photoCountText}>{currentPhotoIndex + 1}/{property.photos?.length}</Text>
              </View>
            </>
          ) : (
            <View style={styles.heroPlaceholder}>
              <Ionicons name="business-outline" size={52} color="#94A3B8" />
              <Text style={styles.heroPlaceholderText}>No Photos</Text>
            </View>
          )}

          {/* Overlaid back button */}
          <TouchableOpacity style={styles.floatingBack} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
          </TouchableOpacity>

          {/* Status badge overlaid on image */}
          <View style={[styles.floatingStatus, { backgroundColor: statusColor }]}>
            <View style={styles.statusDot} />
            <Text style={styles.floatingStatusText}>
              {property.status === 'available' ? 'Available' : property.status === 'sold' ? 'Sold' : 'Rented'}
            </Text>
          </View>
        </View>

        {/* ── Detail Content ── */}
        <View style={styles.detailContent}>

        {/* Title + Price card */}
        <View style={styles.titleCard}>
          <View style={styles.titleRow}>
            <Text style={styles.name} numberOfLines={2}>{property.projectName}</Text>
          </View>
          <Text style={styles.sub}>{property.propertyType}{property.intent ? ` · ${property.intent === 'buy' ? 'For Sale' : 'For Rent'}` : ''}</Text>
          {property.price ? (
            <View style={styles.priceRow}>
              <Text style={styles.priceSymbol}>₹</Text>
              <Text style={styles.price}>{formatPrice(property.price)}</Text>
            </View>
          ) : null}
        </View>

        {/* Property Details — all fields */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Listing Info</Text>
          {(property as any).listingType && <InfoRow icon="pricetag-outline" label="Listing Type" value={(property as any).listingType} />}
          <InfoRow icon="location-outline" label="Location" value={property.location || '—'} />
          {(property as any).nearbyLocalities && <InfoRow icon="map-outline" label="Nearby Localities" value={(property as any).nearbyLocalities} />}
          {property.address && <InfoRow icon="map-outline" label="Address" value={property.address} />}
        </View>

        {/* Price & Rent */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Price Details</Text>
          {(property as any).listingType === 'Rent' ? (
            <>
              {(property as any).monthlyRent && <InfoRow icon="cash-outline" label="Monthly Rent" value={`₹${Number(String((property as any).monthlyRent).replace(/,/g,'')).toLocaleString('en-IN')}/mo`} />}
              {(property as any).securityDeposit && <InfoRow icon="shield-checkmark-outline" label="Security Deposit" value={`₹${Number(String((property as any).securityDeposit).replace(/,/g,'')).toLocaleString('en-IN')}`} />}
            </>
          ) : (
            <InfoRow icon="cash-outline" label="Sale Price" value={formatPrice(property.price)} />
          )}
          {(property as any).maintenance && <InfoRow icon="construct-outline" label="Maintenance" value={`₹${(property as any).maintenance}/mo`} />}
        </View>

        {/* Possession */}
        {((property as any).possession || (property as any).propertyAge) && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Possession & Age</Text>
            {(property as any).possession && <InfoRow icon="home-outline" label="Possession" value={(property as any).possession} />}
            {(property as any).possessionDate && <InfoRow icon="calendar-outline" label="Expected Date" value={(property as any).possessionDate} />}
            {(property as any).propertyAge && <InfoRow icon="time-outline" label="Property Age" value={(property as any).propertyAge} />}
          </View>
        )}

        {/* Property Specs */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Property Details</Text>
          {property.floor && <InfoRow icon="layers-outline" label="Floor" value={property.floor === 'Ground' ? 'Ground Floor' : `${property.floor}${/^\d+$/.test(property.floor) ? (Number(property.floor) % 100 >= 11 && Number(property.floor) % 100 <= 13 ? 'th' : ({1:'st',2:'nd',3:'rd'} as Record<number,string>)[Number(property.floor) % 10] || 'th') : ''} Floor`} />}
          {(property as any).totalFloors && <InfoRow icon="business-outline" label="Total Floors" value={(property as any).totalFloors} />}
          {property.flatConfig && <InfoRow icon="home-outline" label="Configuration" value={property.flatConfig} />}
          {property.carpetArea && <InfoRow icon="expand-outline" label="Carpet Area" value={`${property.carpetArea}${/sq\.?\s*ft|sqft/i.test(property.carpetArea) ? '' : ' sqft'}`} />}
          {property.buildupArea && <InfoRow icon="grid-outline" label="Buildup Area" value={`${property.buildupArea}${/sq\.?\s*ft|sqft/i.test(property.buildupArea) ? '' : ' sqft'}`} />}
          {property.plotArea && <InfoRow icon="map-outline" label="Plot Area" value={property.plotArea} />}
          {property.buildingArea && <InfoRow icon="business-outline" label="Building Area" value={property.buildingArea} />}
          {property.flatsOnFloor && <InfoRow icon="apps-outline" label="Flats on Floor" value={property.flatsOnFloor} />}
          {property.wings && <InfoRow icon="git-branch-outline" label="Wings" value={property.wings} />}
          {(property as any).furnishing && <InfoRow icon="bed-outline" label="Furnishing" value={(property as any).furnishing} />}
          {property.facing && <InfoRow icon="compass-outline" label="Facing" value={property.facing} />}
          {property.sanction && <InfoRow icon="document-attach-outline" label="Sanction" value={property.sanction} />}
          {property.parking && <InfoRow icon="car-outline" label="Parking" value={property.parking} />}
          {property.water && <InfoRow icon="water-outline" label="Water Source" value={property.water} />}
          {property.lift && <InfoRow icon="trending-up-outline" label="Lift" value={property.lift} />}
          {property.amenities?.length ? (
            <InfoRow icon="checkmark-circle-outline" label="Amenities" value={property.amenities.join(', ')} />
          ) : null}
          {property.gmapsLink && <InfoRow icon="navigate-outline" label="Google Maps Link" value={property.gmapsLink} />}
          {property.notes && <InfoRow icon="document-text-outline" label="Notes" value={property.notes} />}
        </View>

        {/* Documents */}
        {(property as any).documents?.length ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Documents Available</Text>
            {(property as any).documents.map((doc: string) => (
              <InfoRow key={doc} icon="document-outline" label="" value={doc} />
            ))}
          </View>
        ) : null}

        {/* Contact Details */}
        {(property.ownerName || property.ownerPhone || property.tenantPhone) && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Contact Details</Text>
            {property.ownerName && <InfoRow icon="person-outline" label="Owner Name" value={property.ownerName} />}
            {property.ownerPhone && <InfoRow icon="call-outline" label="Owner Phone" value={property.ownerPhone} />}
            {property.tenantPhone && <InfoRow icon="call-outline" label="Tenant Phone" value={property.tenantPhone} />}
          </View>
        )}

        {/* Action Buttons */}
        <View style={styles.actionsCard}>
          {/* Button 1: Full details text */}
          <TouchableOpacity style={[styles.actionBtn, styles.whatsappBtn]} onPress={handleWhatsAppDetailed}>
            <Ionicons name="logo-whatsapp" size={20} color="#fff" />
            <Text style={styles.actionBtnText}>WhatsApp Text</Text>
          </TouchableOpacity>
          {/* Button 2: Share link (24hr) */}
          <TouchableOpacity style={[styles.actionBtn, styles.whatsappBtnLink]} onPress={handleWhatsAppLink} disabled={generatingLink}>
            {generatingLink
              ? <ActivityIndicator size="small" color="#fff" />
              : <><Ionicons name="link-outline" size={18} color="#fff" /><Text style={styles.actionBtnText}>Share Link</Text></>}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.photosBtn]}
            onPress={() => navigation.navigate('UploadPropertyPhotos', { propertyId: property._id, isEdit: true })}
          >
            <Ionicons name="images-outline" size={20} color={colors.primary} />
            <Text style={[styles.actionBtnText, { color: colors.primary }]}>Manage Photos</Text>
          </TouchableOpacity>
        </View>

        </View>{/* end detailContent */}

        <Modal
          visible={photoViewerVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setPhotoViewerVisible(false)}
        >
          <View style={styles.viewerOverlay}>
            <View style={styles.viewerHeader}>
              <Text style={styles.viewerCount}>{photos.length ? `${activePhotoIndex + 1} / ${photos.length}` : 'Photos'}</Text>
              <TouchableOpacity onPress={() => setPhotoViewerVisible(false)} style={styles.viewerClose}>
                <Ionicons name="close" size={24} color="#FFFFFF" />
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
            <View style={styles.viewerButtons}>
              <TouchableOpacity
                style={styles.viewerButton}
                disabled={!photos.length}
                onPress={() => downloadOne(photos[activePhotoIndex], activePhotoIndex)}
              >
                <Ionicons name="download-outline" size={18} color="#FFFFFF" />
                <Text style={styles.viewerButtonText}>Download This</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.viewerButton}
                disabled={!photos.length}
                onPress={downloadAllPhotos}
              >
                <Ionicons name="cloud-download-outline" size={18} color="#FFFFFF" />
                <Text style={styles.viewerButtonText}>Download All Images</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6FB' },
  content: { paddingBottom: 48 },

  // ── Hero ──
  heroContainer: { width, height: 300, backgroundColor: '#E2E8F0', position: 'relative', overflow: 'hidden' },
  heroImage: { width, height: 300, backgroundColor: '#E2E8F0' },
  heroPlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8 },
  heroPlaceholderText: { fontSize: typography.sm, color: '#94A3B8' },

  floatingBack: {
    position: 'absolute', top: 14, left: 14,
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.92)',
    justifyContent: 'center', alignItems: 'center',
    elevation: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 4,
  },
  floatingStatus: {
    position: 'absolute', bottom: 14, left: 14,
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.7)' },
  floatingStatusText: { fontSize: typography.xs, fontWeight: typography.bold, color: '#fff', letterSpacing: 0.3 },

  dotRow: {
    position: 'absolute', bottom: 14, alignSelf: 'center',
    flexDirection: 'row', gap: 5, left: 0, right: 0, justifyContent: 'center',
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  dotActive: { width: 18, backgroundColor: '#fff' },
  photoCountBadge: {
    position: 'absolute', top: 14, right: 14,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 12,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  photoCountText: { color: '#fff', fontSize: 11, fontWeight: '700' },

  // ── Content ──
  detailContent: { paddingHorizontal: spacing.base, paddingTop: spacing.base },

  // Title card
  titleCard: {
    backgroundColor: colors.white, borderRadius: 20, padding: spacing.base,
    gap: 6, marginBottom: spacing.md,
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 6,
  },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  name: { fontSize: typography.xl, fontWeight: '800', color: colors.textPrimary, flex: 1, lineHeight: 26 },
  sub: { fontSize: typography.sm, color: colors.textSecondary, marginTop: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 4 },
  priceSymbol: { fontSize: typography.lg, fontWeight: '700', color: colors.primary },
  price: { fontSize: 26, fontWeight: '800', color: colors.primary, letterSpacing: -0.5 },

  // Detail card
  card: {
    backgroundColor: colors.white, borderRadius: 20, padding: spacing.base, gap: spacing.sm,
    marginBottom: spacing.md,
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 6,
  },
  sectionTitle: { fontSize: typography.base, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 2 },
  infoIcon: {
    width: 34, height: 34, borderRadius: 10,
    backgroundColor: colors.primaryLight, justifyContent: 'center', alignItems: 'center',
  },
  infoLabel: { fontSize: 11, color: colors.textSecondary, marginBottom: 1 },
  infoValue: { fontSize: typography.sm, fontWeight: '600', color: colors.textPrimary },

  // Actions
  actionsCard: {
    flexDirection: 'row', gap: spacing.sm,
    paddingHorizontal: spacing.base, marginTop: spacing.xs,
  },
  actionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.xs, paddingVertical: 14, borderRadius: 16,
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 4,
  },
  whatsappBtn: { backgroundColor: '#25D366' },
  whatsappBtnLink: { backgroundColor: '#0284C7' },
  photosBtn: { backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.primary },
  actionBtnText: { fontSize: typography.sm, fontWeight: '700', color: '#fff' },

  // Viewer
  viewerOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'space-between', paddingTop: 28, paddingBottom: 28 },
  viewerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 },
  viewerCount: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  viewerClose: { padding: 8 },
  viewerImageRow: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  viewerArrow: { width: 42, alignItems: 'center', justifyContent: 'center', paddingVertical: 16 },
  viewerImage: { flex: 1, height: '82%' as any },
  viewerButtons: { flexDirection: 'row', gap: 10, paddingHorizontal: 14 },
  viewerButton: { flex: 1, minHeight: 48, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, borderRadius: 14, backgroundColor: colors.primary },
  viewerButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
