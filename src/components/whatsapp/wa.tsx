// Shared building blocks for every WhatsApp screen.
// Colours come from the live app theme (`colors`) so this module always matches the rest of the app.
// Only the WhatsApp brand green is fixed.
import React, { useCallback, useRef, useState } from 'react';
import KeyboardSafeView from '../common/KeyboardSafeView';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, Modal, Platform,
  ActivityIndicator, StyleSheet, AppState, Animated,
} from 'react-native';
import { useFocusEffectAfterTransition as useFocusEffect } from '../../navigation/useFocusEffectAfterTransition';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import * as DocumentPicker from 'expo-document-picker';
import api from '../../api/axiosInstance';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { GlassSearchBar, glassSurface, glassTokens, MONO, activeFill, cardRadius, NEUTRAL_AVATAR } from '../glass';

export const WA_GREEN = '#25D366';
// Translucent tints so the same chip reads well on the light glass page AND on the dark theme.
export const OK_BG = 'rgba(22,163,74,0.14)';
export const OK_FG = '#15803D';
export const WARN_BG = 'rgba(217,119,6,0.16)';
export const WARN_FG = '#B45309';
export const BAD_BG = 'rgba(220,38,38,0.12)';
export const BAD_FG = '#B91C1C';
export { MONO };
export const R = 16;

/** StyleSheet that re-builds when the app theme changes (module-level StyleSheets freeze colours at import time). */
export function themed<T extends object>(build: () => T): T {
  let cache: T | null = null; let key = '';
  return new Proxy({} as T, {
    get(_t, prop) {
      const k = `${colors.id}|${colors.primary}`;
      if (!cache || k !== key) { cache = build(); key = k; }
      return (cache as any)[prop];
    },
  });
}

/* ───────── helpers ───────── */
export const errText = (e: any, fallback = 'Something went wrong') =>
  e?.response?.data?.message || (e?.code === 'ECONNABORTED' ? 'Server is taking too long. Try again.' : e?.message) || fallback;
export const fail = (e: any, fallback?: string) => Toast.show({ type: 'error', text1: 'WhatsApp', text2: errText(e, fallback), position: 'top' });
export const ok = (text: string) => Toast.show({ type: 'success', text1: text, position: 'top' });
export const get = (url: string) => api.get(url, { timeout: 15000 });

export const initials = (n = '') => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || '#';
export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
// Intl-free formatting: toLocale*String is slow on Hermes/Android and ran once per chat row.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const clock = (d: Date) => {
  const h = d.getHours(), m = d.getMinutes();
  return `${h % 12 === 0 ? 12 : h % 12}:${m < 10 ? '0' : ''}${m} ${h < 12 ? 'AM' : 'PM'}`;
};
export const stamp = (v?: string) => {
  if (!v) return '';
  const d = new Date(v), now = new Date();
  if (sameDay(d, now)) return clock(d);
  const y = new Date(now); y.setDate(now.getDate() - 1);
  return sameDay(d, y) ? 'Yesterday' : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
export const dayLabel = (d: Date) => {
  const now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
  return sameDay(d, now) ? 'Today' : sameDay(d, y) ? 'Yesterday' : `${d.getDate()} ${FULL_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
export const timeLeft = (end?: string) => {
  if (!end) return '';
  const m = Math.floor((new Date(end).getTime() - Date.now()) / 60000);
  if (m <= 0) return '';
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m left` : `${m}m left`;
};

export const varCount = (t: string) => new Set(String(t || '').match(/\{\{\d+\}\}/g) || []).size;
export const fillBody = (t: string, v: string[]) => String(t || '').replace(/\{\{(\d+)\}\}/g, (m, n) => v[Number(n) - 1] || m);

/* ───────── templates: one shape for old and new backend responses ───────── */
export type Template = {
  id: string; name: string; language: string; category: string; status: string; rejectedReason: string;
  headerFormat: string; header: string; body: string; footer: string;
  buttons: { type: string; text: string; url: string }[];
};

export const normalizeTemplate = (t: any): Template => {
  const comps: any[] = t.components || [];
  const part = (type: string) => comps.find((c) => c.type === type);
  const h = part('HEADER');
  return {
    id: t.id || `${t.name}_${t.language || ''}`,
    name: t.name,
    language: t.language || 'en_US',
    category: String(t.category || '').toUpperCase(),
    status: String(t.status || '').toUpperCase(),
    rejectedReason: t.rejectedReason || '',
    headerFormat: t.headerFormat ?? h?.format ?? '',
    header: t.header ?? (h?.format === 'TEXT' ? h.text : '') ?? '',
    body: t.body ?? part('BODY')?.text ?? '',
    footer: t.footer ?? part('FOOTER')?.text ?? '',
    buttons: t.buttons ?? (part('BUTTONS')?.buttons || []).map((b: any) => ({ type: b.type, text: b.text, url: b.url || '' })),
  };
};

export const fetchTemplates = async (): Promise<Template[]> => {
  let raw: any;
  try { raw = (await get('/whatsapp/templates/all')).data; }
  catch (e: any) {
    if (e?.response?.status !== 404) throw e;
    raw = (await get('/whatsapp/templates')).data; // older backend
  }
  return (Array.isArray(raw) ? raw : raw?.templates || []).map(normalizeTemplate);
};

/* ───────── file pick + upload ───────── */
export async function pickFile(type: string | string[]) {
  const res = await DocumentPicker.getDocumentAsync({ type, copyToCacheDirectory: true });
  return res.canceled ? null : res.assets[0];
}
export function fileForm(asset: DocumentPicker.DocumentPickerAsset, data?: object) {
  const form = new FormData();
  if (data) form.append('data', JSON.stringify(data));
  if (Platform.OS === 'web' && (asset as any).file) form.append('file', (asset as any).file);
  else form.append('file', { uri: asset.uri, name: asset.name, type: asset.mimeType || 'application/octet-stream' } as any);
  return form;
}
export const uploadConfig = { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 90000 };
export const HEADER_MIME: Record<string, string | string[]> = {
  IMAGE: ['image/jpeg', 'image/png'], VIDEO: 'video/mp4', DOCUMENT: 'application/pdf',
};

/* ───────── data hook: loading, error, retry, polling. Never leaves a spinner stuck. ───────── */
export function useLoader<T>(fetcher: () => Promise<T>, pollMs = 0) {
  const ref = useRef(fetcher); ref.current = fetcher;
  const alive = useRef(true);
  const inFlight = useRef(false);   // never stack requests on a slow network
  const lastSig = useRef('');       // skip re-render when the poll returns identical data
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const run = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const d = await ref.current();
      if (alive.current) {
        const sig = JSON.stringify(d);
        if (sig !== lastSig.current) { lastSig.current = sig; setData(d); }
        setError('');
      }
    } catch (e) {
      if (alive.current) setError(errText(e, 'Could not load. Check your connection.'));
    } finally {
      inFlight.current = false;
      if (alive.current) setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    alive.current = true;
    run();
    // Poll only while the app is in the foreground; resume with an immediate refresh.
    let id: ReturnType<typeof setInterval> | undefined;
    const start = () => { if (pollMs && !id) id = setInterval(run, pollMs); };
    const stop = () => { if (id) { clearInterval(id); id = undefined; } };
    start();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') { run(); start(); } else stop(); });
    return () => { alive.current = false; stop(); sub.remove(); };
  }, [run, pollMs]));

  const retry = useCallback(() => { setLoading(true); setError(''); run(); }, [run]);
  const refresh = useCallback(async () => { setRefreshing(true); await run(); setRefreshing(false); }, [run]);
  return { data, setData, error, loading, refreshing, retry, refresh, reload: run };
}

/* ───────── UI ───────── */
export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={s.center} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator color={colors.primary} />
      <Text style={s.hint}>{label}</Text>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={s.center} accessibilityRole="alert">
      <View style={[s.emptyIcon, { backgroundColor: BAD_BG, borderColor: 'rgba(220,38,38,0.25)' }]}><Ionicons name="cloud-offline-outline" size={30} color={BAD_FG} /></View>
      <Text style={s.emptyTitle}>Couldn't load</Text>
      <Text style={[s.hint, { textAlign: 'center' }]}>{message}</Text>
      <Btn label="Try again" icon="refresh" onPress={onRetry} style={{ alignSelf: 'stretch', marginTop: 8 }} />
    </View>
  );
}

/** Returns the loading / error view, or null when `data` is ready to render. */
export function stateView(l: { data: any; loading: boolean; error: string; retry: () => void }, label?: string) {
  if (l.data) return null;
  if (l.error) return <ErrorState message={l.error} onRetry={l.retry} />;
  if (l.loading) return <Loading label={label} />;
  return null;
}

export function Empty({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <View style={s.center}>
      <View style={s.emptyIcon}><Ionicons name={icon as any} size={30} color={colors.primary} /></View>
      <Text style={s.emptyTitle}>{title}</Text>
      <Text style={[s.hint, { textAlign: 'center' }]}>{text}</Text>
    </View>
  );
}

export const Avatar = React.memo(function Avatar({ name, size = 46, online }: { name: string; size?: number; online?: boolean }) {
  const g = glassTokens();
  const neutral = NEUTRAL_AVATAR && !g.dark;
  return (
    <View style={{ width: size, height: size }}>
      <View style={{
        width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: neutral ? '#E5E7EB' : colors.primary + (g.dark ? '33' : '1F'), borderWidth: neutral ? 0 : 1, borderColor: colors.primary + '40',
      }}>
        <Text style={{ color: neutral ? '#1A1A2E' : g.dark ? colors.primary : '#0369A1', fontWeight: '800', fontSize: size * 0.36 }}>{initials(name)}</Text>
      </View>
      {online && <View style={[s.online, { borderColor: g.dark ? colors.card : '#fff' }]} />}
    </View>
  );
});

export function Chip({ text, fg, bg, icon }: { text: string; fg: string; bg: string; icon?: string }) {
  return (
    <View style={[s.chip, { backgroundColor: bg }]}>
      {!!icon && <Ionicons name={icon as any} size={12} color={fg} />}
      <Text style={{ fontSize: 11, fontWeight: '700', color: fg }}>{text}</Text>
    </View>
  );
}

export function WindowChip({ open, end }: { open: boolean; end?: string }) {
  const left = open ? timeLeft(end) : '';
  const g = glassTokens();
  return open
    ? <Chip icon="time-outline" text={`Reply open${left ? ` · ${left}` : ''}`} fg={g.dark ? '#4ADE80' : OK_FG} bg={OK_BG} />
    : <Chip icon="lock-closed-outline" text="Template only" fg={g.mute} bg={g.dark ? 'rgba(148,163,184,0.16)' : 'rgba(100,116,139,0.12)'} />;
}

export function Btn({ label, onPress, off, busy, icon, tone = 'primary', style }: any) {
  const g = glassTokens();
  const bg = tone === 'primary' ? colors.primary : tone === 'danger' ? BAD_BG : tone === 'soft' ? colors.primary + '1F' : g.surface;
  const fg = tone === 'primary' ? '#fff' : tone === 'danger' ? (g.dark ? '#F87171' : BAD_FG) : tone === 'soft' ? (g.dark ? colors.primary : '#0369A1') : colors.textPrimary;
  return (
    <TouchableOpacity disabled={off || busy} onPress={onPress} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      style={[
        s.btn, { backgroundColor: bg, opacity: off ? 0.45 : 1 },
        tone === 'primary' && s.btnShadow,
        (tone === 'ghost' || tone === 'danger') && { borderWidth: 1, borderColor: tone === 'danger' ? 'rgba(220,38,38,0.28)' : g.border },
        style,
      ]}>
      {busy ? <ActivityIndicator color={fg} /> : (
        <>
          {!!icon && <Ionicons name={icon} size={18} color={fg} />}
          <Text style={{ color: fg, fontWeight: '700', fontSize: typography.base }}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

/** Same glass search field the Leads screen uses. */
export function SearchBar({ value, onChange, placeholder }: { value: string; onChange: (t: string) => void; placeholder: string }) {
  return <GlassSearchBar value={value} onChangeText={onChange} placeholder={placeholder} />;
}

/** Horizontal pill filters: [key, label, icon?][] — identical look to the Leads status chips. */
export function Pills({ items, value, onChange }: { items: ([string, string] | [string, string, string])[]; value: string; onChange: (k: string) => void }) {
  const g = glassTokens();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: 8, paddingRight: 8, paddingVertical: 2 }} style={{ flexGrow: 0 }}>
      {items.map(([k, label, icon]) => {
        const on = value === k;
        return (
          <TouchableOpacity key={k} onPress={() => onChange(k)} activeOpacity={0.8} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={[s.pill, on && s.pillOn]}>
            {!!icon && <Ionicons name={icon as any} size={15} color={on ? '#fff' : g.body} />}
            <Text style={{ fontSize: 13, fontWeight: on ? '700' : '600', color: on ? '#fff' : g.body }}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export function Field({ label, hint, error, ...p }: any) {
  const g = glassTokens();
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor={g.mute} accessibilityLabel={label} selectionColor={colors.primary} cursorColor={colors.primary} {...p}
        style={[s.input, error && { borderColor: BAD_FG }, p.multiline && { minHeight: 110, textAlignVertical: 'top' }, p.style]} />
      {!!error ? <Text style={[s.hint, { color: BAD_FG }]}>{error}</Text> : !!hint && <Text style={s.hint}>{hint}</Text>}
    </View>
  );
}

export function Section({ step, title, children }: { step?: number; title: string; children: React.ReactNode }) {
  return (
    <View style={s.card}>
      <View style={s.row}>
        {!!step && <View style={s.step}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{step}</Text></View>}
        <Text style={s.cardTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose} statusBarTranslucent>
      <KeyboardSafeView style={[s.backdrop, { paddingTop: insets.top + 24 }]}>
        <View style={[s.sheet, { paddingBottom: insets.bottom }]}>
          <View style={s.grab} />
          <View style={[s.row, { paddingHorizontal: spacing.base, paddingBottom: 12, justifyContent: 'space-between' }]}>
            <Text style={s.sheetTitle} accessibilityRole="header">{title}</Text>
            <TouchableOpacity onPress={onClose} style={s.close} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8}>
              <Ionicons name="close" size={20} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
          {children}
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}

/** Message-bubble preview. Same look is used in the template editor and the broadcast composer. */
export function BubblePreview({ headerFormat, header, body, footer, buttons }: {
  headerFormat?: string; header?: string; body: string; footer?: string; buttons?: { text: string }[];
}) {
  const mediaIcon: any = headerFormat === 'IMAGE' ? 'image' : headerFormat === 'VIDEO' ? 'videocam' : 'document-text';
  return (
    <View style={s.previewWrap}>
      <View style={s.previewBubble}>
        {!!headerFormat && headerFormat !== 'TEXT' && (
          <View style={s.previewMedia}>
            <Ionicons name={mediaIcon} size={30} color="#94A3B8" />
            <Text style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>{headerFormat.toLowerCase()} header</Text>
          </View>
        )}
        {headerFormat === 'TEXT' && !!header && <Text style={{ fontWeight: '800', color: '#111B21', marginBottom: 4 }}>{header}</Text>}
        <Text style={{ color: '#111B21', lineHeight: 20 }}>{body || 'Your message appears here'}</Text>
        {!!footer && <Text style={{ color: '#667781', fontSize: 12, marginTop: 6 }}>{footer}</Text>}
      </View>
      {(buttons || []).map((b, i) => (
        <View key={i} style={s.previewBtn}><Text style={{ color: '#027EB5', fontWeight: '600' }}>{b.text || 'Button'}</Text></View>
      ))}
    </View>
  );
}

/** Pulsing placeholder rows, same idea as the Leads list skeleton. */
export function ListSkeleton({ rows = 6, label = 'Loading' }: { rows?: number; label?: string }) {
  const op = useRef(new Animated.Value(0.5)).current;
  React.useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(op, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(op, { toValue: 0.5, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [op]);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} style={{ gap: 10, padding: spacing.base }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Animated.View key={i} style={[s.skelRow, { opacity: op }]}>
          <View style={s.skelAvatar} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={[s.skelLine, { width: '50%' }]} />
            <View style={[s.skelLine, { width: '75%', height: 10 }]} />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

export const s = themed(() => {
  const g = glassTokens();
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    center: { alignItems: 'center', gap: 8, paddingVertical: 48, paddingHorizontal: 28 },
    hint: { fontSize: typography.xs + 1, color: g.mute, lineHeight: 17 },
    label: { fontSize: typography.sm, fontWeight: '600', color: g.ink },
    card: { ...glassSurface(R), padding: 14, gap: 12 },
    cardTitle: { fontSize: typography.base, fontWeight: '700', color: g.ink },
    step: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
    input: {
      borderWidth: 1, borderColor: g.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: g.ink, fontSize: typography.base, minHeight: 48,
      backgroundColor: g.dark ? 'rgba(15,23,42,0.45)' : 'rgba(255,255,255,0.9)',
    },
    emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary + '1A', borderWidth: 1, borderColor: g.border, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
    emptyTitle: { fontSize: typography.md, fontWeight: '700', color: g.ink },
    online: { position: 'absolute', right: 0, bottom: 0, width: 13, height: 13, borderRadius: 7, backgroundColor: WA_GREEN, borderWidth: 2 },
    chip: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
    btn: { minHeight: 50, borderRadius: 14, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    btnShadow: { elevation: 3, shadowColor: colors.primary, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 6 },
    pill: { ...glassSurface(999), paddingHorizontal: 14, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    pillOn: { backgroundColor: activeFill(), borderColor: activeFill() },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    sheet: { backgroundColor: colors.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: g.border, maxHeight: '100%', flexShrink: 1 },
    grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: g.divider, marginVertical: 10 },
    sheetTitle: { fontSize: typography.md, fontWeight: '800', color: g.ink, flexShrink: 1 },
    close: { width: 36, height: 36, borderRadius: 18, backgroundColor: g.chip, borderWidth: 1, borderColor: g.border, alignItems: 'center', justifyContent: 'center' },
    previewWrap: { backgroundColor: colors.primary + '1A', borderRadius: R, padding: 14, gap: 4 },
    previewBubble: { alignSelf: 'flex-start', maxWidth: '92%', backgroundColor: '#fff', borderRadius: 12, borderTopLeftRadius: 4, padding: 10, elevation: 1 },
    previewMedia: { height: 120, minWidth: 220, borderRadius: 8, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
    previewBtn: { alignSelf: 'flex-start', width: '92%', backgroundColor: '#fff', borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginTop: 2 },
    skelRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: cardRadius(R), backgroundColor: g.surface, borderWidth: 1, borderColor: g.border },
    skelAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: NEUTRAL_AVATAR && !g.dark ? '#E5E7EB' : colors.primary + '2E' },
    skelLine: { height: 14, borderRadius: 7, backgroundColor: 'rgba(148,163,184,0.3)' },
  });
});
