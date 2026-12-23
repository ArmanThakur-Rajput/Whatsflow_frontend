// WhatsApp chat media: render any message type + attach/send helpers.
// Message contract (what GET /whatsapp/chat/:leadId must return per message) is in WHATSAPP_MEDIA_BACKEND.md.
import React from 'react';
import { View, Text, Image, TouchableOpacity, Linking, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import api from '../../api/axiosInstance';
import { colors } from '../../theme/colors';
import { glassTokens } from '../glass';
import { Sheet } from './wa';

export type WaType = 'text' | 'image' | 'video' | 'audio' | 'document' | 'sticker' | 'location' | 'contacts' | 'unsupported';

const BASE = String(api.defaults.baseURL || '').replace(/\/api\/?$/, '');
/** media.url may be absolute (signed URL) or a path on our server. */
export const mediaUrl = (u?: string) => (!u ? '' : /^(https?:|file:|content:|data:)/.test(u) ? u : `${BASE}${u.startsWith('/') ? '' : '/'}${u}`);

const fmtSize = (b?: number) => (!b ? '' : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

/** Short text for the chat-list preview when the last message has no text. */
export const previewFor = (type?: string, text?: string) => {
  if (text) return text;
  switch (type) {
    case 'image': return '📷 Photo';
    case 'video': return '🎥 Video';
    case 'audio': return '🎤 Voice message';
    case 'document': return '📄 Document';
    case 'sticker': return 'Sticker';
    case 'location': return '📍 Location';
    case 'contacts': return '👤 Contact';
    default: return '';
  }
};

/** Body of one bubble, by message type. Works for incoming and outgoing. */
export function MessageBody({ item }: { item: any }) {
  const g = glassTokens();
  const type: WaType = item.type || 'text';
  const caption = item.caption || (type === 'text' ? item.text : '');
  const url = mediaUrl(item.media?.url || item.localUri);
  const open = (u: string) => u && Linking.openURL(u).catch(() => {});
  const ink = { color: colors.textPrimary, fontSize: 15, lineHeight: 21 };

  let body: React.ReactNode = null;
  if ((type === 'image' || type === 'sticker') && url) {
    body = (
      <TouchableOpacity activeOpacity={0.85} onPress={() => open(url)} accessibilityRole="imagebutton" accessibilityLabel="Open photo">
        <Image source={{ uri: url }} style={type === 'sticker' ? m.sticker : m.image} resizeMode={type === 'sticker' ? 'contain' : 'cover'} />
      </TouchableOpacity>
    );
  } else if (type === 'video') {
    body = (
      <TouchableOpacity activeOpacity={0.85} onPress={() => open(url)} style={m.video} accessibilityRole="button" accessibilityLabel="Play video">
        <Ionicons name="play-circle" size={52} color="#fff" />
        <Text style={m.videoTxt}>{item.media?.filename || 'Video'} {fmtSize(item.media?.size)}</Text>
      </TouchableOpacity>
    );
  } else if (type === 'audio') {
    body = (
      <TouchableOpacity activeOpacity={0.8} onPress={() => open(url)} style={m.file} accessibilityRole="button" accessibilityLabel="Play audio">
        <View style={[m.fileIcon, { backgroundColor: colors.primary }]}><Ionicons name="play" size={18} color="#fff" /></View>
        <Text style={[m.fileName, { color: colors.textPrimary }]}>Voice message {fmtSize(item.media?.size)}</Text>
      </TouchableOpacity>
    );
  } else if (type === 'document') {
    body = (
      <TouchableOpacity activeOpacity={0.8} onPress={() => open(url)} style={m.file} accessibilityRole="button" accessibilityLabel="Open document">
        <View style={[m.fileIcon, { backgroundColor: colors.primary + '1F' }]}><Ionicons name="document-text" size={20} color={colors.primary} /></View>
        <View style={{ flex: 1 }}>
          <Text style={[m.fileName, { color: colors.textPrimary }]} numberOfLines={2}>{item.media?.filename || 'Document'}</Text>
          {!!item.media?.size && <Text style={{ color: g.mute, fontSize: 11 }}>{fmtSize(item.media.size)}</Text>}
        </View>
      </TouchableOpacity>
    );
  } else if (type === 'location' && item.location) {
    const { latitude, longitude, name, address } = item.location;
    const q = `${latitude},${longitude}`;
    body = (
      <TouchableOpacity activeOpacity={0.8} style={m.file} accessibilityRole="button" accessibilityLabel="Open location in maps"
        onPress={() => open(Platform.OS === 'ios' ? `http://maps.apple.com/?ll=${q}&q=${encodeURIComponent(name || 'Location')}` : `geo:${q}?q=${q}(${encodeURIComponent(name || 'Location')})`)}>
        <View style={[m.fileIcon, { backgroundColor: '#F43F5E22' }]}><Ionicons name="location" size={20} color="#F43F5E" /></View>
        <View style={{ flex: 1 }}>
          <Text style={[m.fileName, { color: colors.textPrimary }]} numberOfLines={2}>{name || 'Shared location'}</Text>
          <Text style={{ color: g.mute, fontSize: 12 }} numberOfLines={2}>{address || q}</Text>
        </View>
      </TouchableOpacity>
    );
  } else if (type === 'contacts' && Array.isArray(item.contacts)) {
    body = (
      <View style={{ gap: 6 }}>
        {item.contacts.map((c: any, i: number) => (
          <TouchableOpacity key={i} activeOpacity={0.8} style={m.file} onPress={() => c.phones?.[0] && open(`tel:${c.phones[0]}`)}>
            <View style={[m.fileIcon, { backgroundColor: colors.primary + '1F' }]}><Ionicons name="person" size={20} color={colors.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={[m.fileName, { color: colors.textPrimary }]} numberOfLines={1}>{c.name || 'Contact'}</Text>
              {!!c.phones?.[0] && <Text style={{ color: g.mute, fontSize: 12 }}>{c.phones[0]}</Text>}
            </View>
          </TouchableOpacity>
        ))}
      </View>
    );
  } else if (type === 'unsupported') {
    body = <Text style={[ink, { fontStyle: 'italic', color: g.mute }]}>This message type can't be shown here.</Text>;
  }

  const showCaption = !!caption && !(type === 'text');
  return (
    <View style={{ gap: 6 }}>
      {body}
      {type === 'text' ? <Text style={ink} selectable>{item.text}</Text> : showCaption ? <Text style={ink} selectable>{caption}</Text> : null}
    </View>
  );
}

/* ── picking ── */
export type Picked = { uri: string; name: string; mime: string; type: WaType; size?: number };

const kindOf = (mime: string): WaType => mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : 'document';

export async function pickFromGallery(): Promise<Picked | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Gallery permission is needed to attach photos.');
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'] as any, quality: 0.8 });
  if (r.canceled || !r.assets?.[0]) return null;
  const a: any = r.assets[0];
  const mime = a.mimeType || (a.type === 'video' ? 'video/mp4' : 'image/jpeg');
  return { uri: a.uri, name: a.fileName || `${a.type === 'video' ? 'video' : 'photo'}-${Date.now()}.${mime.split('/')[1] || 'jpg'}`, mime, type: kindOf(mime), size: a.fileSize };
}

export async function pickFromCamera(): Promise<Picked | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Camera permission is needed to take a photo.');
  const r = await ImagePicker.launchCameraAsync({ quality: 0.8 });
  if (r.canceled || !r.assets?.[0]) return null;
  const a: any = r.assets[0];
  return { uri: a.uri, name: a.fileName || `photo-${Date.now()}.jpg`, mime: a.mimeType || 'image/jpeg', type: 'image', size: a.fileSize };
}

export async function pickDocument(): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
  if ((r as any).canceled || !(r as any).assets?.[0]) return null;
  const a: any = (r as any).assets[0];
  const mime = a.mimeType || 'application/octet-stream';
  return { uri: a.uri, name: a.name || `file-${Date.now()}`, mime, type: kindOf(mime), size: a.size };
}

/** Current GPS position. Needs `expo-location` (npx expo install expo-location). */
export async function currentLocation(): Promise<{ latitude: number; longitude: number; name?: string; address?: string }> {
  let Location: any;
  try { Location = require('expo-location'); } catch { throw new Error('Install expo-location to share location: npx expo install expo-location'); }
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) throw new Error('Location permission is needed to share your location.');
  const p = await Location.getCurrentPositionAsync({});
  let address: string | undefined;
  try {
    const [a] = await Location.reverseGeocodeAsync(p.coords);
    address = a ? [a.name, a.street, a.city, a.region].filter(Boolean).join(', ') : undefined;
  } catch { /* address is optional */ }
  return { latitude: p.coords.latitude, longitude: p.coords.longitude, name: 'My location', address };
}

/* ── sending ── */
export const MAX_BYTES: Record<string, number> = { image: 5, video: 16, audio: 16, document: 100 };  // MB, WhatsApp Cloud API limits

export function checkSize(f: Picked) {
  const lim = MAX_BYTES[f.type] || 100;
  if (f.size && f.size > lim * 1024 * 1024) throw new Error(`${f.type[0].toUpperCase()}${f.type.slice(1)} must be under ${lim} MB (this one is ${fmtSize(f.size)}).`);
}

export async function sendMedia(leadId: string, f: Picked, caption?: string) {
  checkSize(f);
  const form = new FormData();
  form.append('file', { uri: f.uri, name: f.name, type: f.mime } as any);
  form.append('type', f.type);
  if (caption) form.append('caption', caption);
  return api.post(`/whatsapp/chat/${leadId}/media`, form, { timeout: 120000, headers: { 'Content-Type': 'multipart/form-data' } });
}

export const sendLocation = (leadId: string, loc: { latitude: number; longitude: number; name?: string; address?: string }) =>
  api.post(`/whatsapp/chat/${leadId}`, { type: 'location', location: loc }, { timeout: 20000 });

/* ── attach sheet ── */
export function AttachSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (k: 'camera' | 'gallery' | 'document' | 'location') => void }) {
  const g = glassTokens();
  const opts: [string, string, string, string][] = [
    ['camera', 'Camera', 'camera', '#F43F5E'], ['gallery', 'Photos & videos', 'images', '#8B5CF6'],
    ['document', 'Document', 'document-text', '#0EA5E9'], ['location', 'Location', 'location', '#10B981'],
  ];
  return (
    <Sheet visible={visible} title="Send" onClose={onClose}>
      <View style={m.grid}>
        {opts.map(([k, label, icon, c]) => (
          <TouchableOpacity key={k} style={m.opt} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={label} onPress={() => { onClose(); onPick(k as any); }}>
            <View style={[m.optIcon, { backgroundColor: c }]}><Ionicons name={icon as any} size={24} color="#fff" /></View>
            <Text style={{ color: g.body, fontSize: 12, fontWeight: '600', textAlign: 'center' }}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </Sheet>
  );
}

const m = StyleSheet.create({
  image: { width: 220, height: 220, borderRadius: 10, backgroundColor: '#E5E7EB' },
  sticker: { width: 130, height: 130 },
  video: { width: 220, height: 140, borderRadius: 10, backgroundColor: '#0F172A', alignItems: 'center', justifyContent: 'center', gap: 4 },
  videoTxt: { color: '#CBD5E1', fontSize: 11 },
  file: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 210, padding: 8, borderRadius: 10, backgroundColor: 'rgba(100,116,139,0.1)' },
  fileIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  fileName: { fontSize: 14, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, paddingBottom: 24, gap: 16 },
  opt: { width: 76, alignItems: 'center', gap: 6 },
  optIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
