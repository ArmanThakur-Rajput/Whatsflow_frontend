import React from 'react';
import { View, Text, StyleSheet, Pressable, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { glassSurface, glassTokens } from '../glass/glassTheme';

// Compact property card: details on the left, photo on the right.
// Used by the admin Properties list and the dashboard "Recent Properties".
// Pass onEdit + onDelete to show the action row (list); omit them for a plain card (dashboard).

export function formatPrice(raw: any) {
  if (!raw) return '—';
  const n = parseFloat(String(raw).replace(/[^0-9.]/g, ''));
  if (isNaN(n)) return String(raw);
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(2)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(2)} L`;
  return `₹${n.toLocaleString('en-IN')}`;
}

const STATUS: Record<string, { text: string; dot: string; label: string }> = {
  available: { text: '#047857', dot: '#10B981', label: 'Available' },
  sold:      { text: '#B91C1C', dot: '#EF4444', label: 'Sold' },
  rented:    { text: '#B45309', dot: '#F59E0B', label: 'Rented' },
};
const TYPE_ICONS: Record<string, string> = { Flat: 'home', Shop: 'storefront', Plot: 'map' };
const hasVal = (v: any) => v !== undefined && v !== null && String(v).trim() !== '';

interface Props {
  item: any;
  onPress: (item: any) => void;
  onEdit?: (item: any) => void;
  onDelete?: (item: any) => void;
}

export const PropertyRowCard = React.memo(({ item, onPress, onEdit, onDelete }: Props) => {
  const g = glassTokens();
  const st = STATUS[item.status] || STATUS.available;
  const [imgFailed, setImgFailed] = React.useState(false);
  const photos = ((item.photos || []) as string[]).filter(Boolean);
  const photo = photos[0];
  const showPhoto = !!photo && !imgFailed;
  const isRent = item.listingType === 'Rent';

  const specs: string[] = [];
  if (hasVal(item.propertyType)) specs.push(String(item.propertyType));
  if (hasVal(item.floor)) specs.push(`Floor ${item.floor}`);
  if (hasVal(item.carpetArea)) specs.push(`${item.carpetArea} carpet`);

  const showActions = !!onEdit && !!onDelete;

  return (
    <Pressable
      onPress={() => onPress(item)}
      style={({ pressed }) => [glassSurface(16), styles.card, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`${item.projectName}, ${st.label}, ${formatPrice(item.price)}`}
      accessibilityHint="Opens property details"
    >
      <View style={styles.row}>
        <View style={styles.info}>
          <View style={styles.statusRow}>
            <View style={[styles.dot, { backgroundColor: st.dot }]} />
            <Text style={[styles.statusText, { color: st.text }]}>{st.label}</Text>
          </View>
          <Text style={[styles.title, { color: g.ink }]} numberOfLines={1}>{item.projectName}</Text>
          <View style={styles.locRow}>
            <Ionicons name="location-outline" size={13} color={g.faint} />
            <Text style={[styles.sub, { color: g.mute }]} numberOfLines={1}>{item.location || 'No location'}</Text>
          </View>
          <Text style={[styles.price, { color: g.ink }]}>
            {formatPrice(item.price)}
            {isRent ? <Text style={[styles.sub, { color: g.mute }]}> / month</Text> : null}
          </Text>
          {specs.length > 0 ? (
            <Text style={[styles.specs, { color: g.mute }]} numberOfLines={1}>{specs.join('  ·  ')}</Text>
          ) : null}
        </View>

        <View style={[styles.photo, { backgroundColor: colors.primary + '1F' }]}>
          {showPhoto ? (
            <Image
              source={{ uri: photo }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
              onError={() => setImgFailed(true)}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <Ionicons name={(TYPE_ICONS[item.propertyType] || 'business') as any} size={30} color={colors.primary} style={{ opacity: 0.6 }} />
          )}
          {photos.length > 1 ? (
            <View style={styles.photoCount}>
              <Ionicons name="images-outline" size={11} color="#fff" />
              <Text style={styles.photoCountText}>{photos.length}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {showActions ? (
        <View style={[styles.actions, { borderTopColor: g.divider }]}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => onEdit!(item)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${item.projectName}`}
          >
            <Ionicons name="create-outline" size={17} color={g.primaryDark} />
            <Text style={[styles.actionLabel, { color: g.primaryDark }]}>Edit</Text>
          </TouchableOpacity>
          <View style={[styles.actionDivider, { backgroundColor: g.divider }]} />
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => onDelete!(item)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${item.projectName}`}
          >
            <Ionicons name="trash-outline" size={17} color={g.rose} />
            <Text style={[styles.actionLabel, { color: g.rose }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  info: { flex: 1 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 11, fontWeight: '700' },
  title: { fontSize: 15, fontWeight: '700' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  sub: { fontSize: 12, fontWeight: '500' },
  price: { fontSize: 16, fontWeight: '800', marginTop: 6 },
  specs: { fontSize: 11, fontWeight: '500', marginTop: 4 },
  photo: { width: 96, height: 96, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  photoCount: {
    position: 'absolute', right: 6, bottom: 6, flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: 'rgba(15,23,42,0.6)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999,
  },
  photoCountText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 4, borderTopWidth: StyleSheet.hairlineWidth },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 },
  actionLabel: { fontSize: 13, fontWeight: '700' },
  actionDivider: { width: StyleSheet.hairlineWidth, height: 22 },
});

export default PropertyRowCard;
