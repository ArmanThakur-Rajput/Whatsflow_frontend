import React, { useCallback, useEffect, useMemo, useState } from 'react';
import KeyboardSafeView from '../../components/common/KeyboardSafeView';
import {
  View, Text, TextInput, TouchableOpacity, FlatList, ScrollView, Linking, StyleSheet,
  Platform, ActivityIndicator, RefreshControl, StatusBar, Keyboard,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/axiosInstance';
import { confirmDialog } from '../../utils/confirmDialog';
import { colors } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { GlassBackground, glassSurface, glassTokens, activeFill, FLAT_CHAT_LIST } from '../../components/glass';
import TemplatesSection from '../../components/whatsapp/TemplatesSection';
import BroadcastSection from '../../components/whatsapp/BroadcastSection';
import {
  get, useLoader, stateView, Empty, Avatar, Chip, WindowChip, Btn, Field, SearchBar, Pills, ErrorState, ListSkeleton,
  fail, ok, stamp, clock, dayLabel, sameDay, s, themed, MONO, R, OK_BG, OK_FG, WARN_BG, WARN_FG, BAD_BG, BAD_FG, WA_GREEN,
} from '../../components/whatsapp/wa';

/* ───────── page frame: same transparent glass header as the Leads screen ───────── */
function IconBtn({ icon, onPress, label, color }: { icon: string; onPress: () => void; label: string; color?: string }) {
  const g = glassTokens();
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={label}
      style={[p.iconBtn, { backgroundColor: g.surface, borderColor: g.border }]}>
      <Ionicons name={icon as any} size={21} color={color || g.primaryDark} />
    </TouchableOpacity>
  );
}

function Page({ title, subtitle, titleColor, navigation, right, left, children, back = true }: any) {
  const focused = useIsFocused();
  const g = glassTokens();
  return (
    <GlassBackground>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        {focused && <StatusBar barStyle={g.dark ? 'light-content' : 'dark-content'} backgroundColor={g.gradient[0]} />}
        <View style={p.header}>
          {back && navigation?.canGoBack?.() && <IconBtn icon="arrow-back" label="Go back" color={g.ink} onPress={navigation.goBack} />}
          {left}
          <View style={{ flex: 1 }}>
            <Text style={[p.title, { color: titleColor || g.ink }]} numberOfLines={1} accessibilityRole="header">{title}</Text>
            {!!subtitle && <Text style={[p.sub, { color: g.body }]} numberOfLines={1}>{subtitle}</Text>}
          </View>
          {right}
        </View>
        <View style={{ flex: 1 }}>{children}</View>
      </SafeAreaView>
    </GlassBackground>
  );
}

/* ───────── Settings: connector ───────── */
export function WhatsAppSettingsScreen({ navigation }: any) {
  const l = useLoader(async () => (await get('/whatsapp/config')).data, 0);
  const [form, setForm] = useState({ token: '', wabaId: '', phoneNumberId: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const cfg = l.data;

  const connect = async () => {
    setBusy(true);
    try { await api.post('/whatsapp/connect', form, { timeout: 30000 }); setForm({ token: '', wabaId: '', phoneNumberId: '' }); await l.reload(); ok('WhatsApp connected'); }
    catch (e) { fail(e); }
    setBusy(false);
  };
  const disconnect = () => confirmDialog({
    title: 'Disconnect WhatsApp?', message: 'Meta webhook goes back to what it was before. New messages will stop reaching this app.',
    confirmText: 'Disconnect', destructive: true,
    onConfirm: async () => {
      setBusy(true);
      try { await api.delete('/whatsapp/connect'); await l.reload(); ok('Disconnected'); } catch (e) { fail(e); }
      setBusy(false);
    },
  });

  const gate = stateView(l, 'Loading connector…');
  return (
    <Page title="WhatsApp connector" subtitle="Link your Meta business number" navigation={navigation}>
      {gate || (
        <ScrollView contentContainerStyle={{ padding: spacing.base, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {cfg.connected ? (
            <>
              <View style={[s.card, { borderColor: 'rgba(22,163,74,0.35)' }]}>
                <View style={s.row}>
                  <View style={[st.bigIcon, { backgroundColor: OK_BG }]}><Ionicons name="checkmark-circle" size={26} color={OK_FG} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.cardTitle}>Connected</Text>
                    <Text style={s.hint}>Messages from this number create leads automatically.</Text>
                  </View>
                </View>
                <View style={[st.divider, { backgroundColor: glassTokens().divider }]} />
                <Text style={s.label}>Phone number ID</Text><Text style={st.mono} selectable>{cfg.phoneNumberId}</Text>
                <Text style={[s.label, { marginTop: 6 }]}>WhatsApp Business Account ID</Text><Text style={st.mono} selectable>{cfg.wabaId}</Text>
              </View>
              <Btn tone="danger" icon="unlink-outline" label="Disconnect and restore webhook" busy={busy} onPress={disconnect} />
            </>
          ) : (
            <>
              <View style={s.card}>
                <Text style={s.cardTitle}>Enter your Meta details</Text>
                <Text style={s.hint}>We check them with Meta, then point this number's webhook to your server. You don't add a webhook yourself.</Text>
                <View style={{ gap: 14, marginTop: 4 }}>
                  <View style={{ gap: 6 }}>
                    <Text style={s.label}>Access token</Text>
                    <View style={[s.input, s.row, { paddingVertical: 0 }]}>
                      <TextInput style={{ flex: 1, paddingVertical: 12, color: colors.textPrimary }} placeholder="Permanent token" accessibilityLabel="Access token"
                        placeholderTextColor={glassTokens().mute} selectionColor={colors.primary} cursorColor={colors.primary} autoCapitalize="none" autoCorrect={false} secureTextEntry={!show}
                        value={form.token} onChangeText={(v) => setForm({ ...form, token: v.trim() })} />
                      <TouchableOpacity onPress={() => setShow(!show)} hitSlop={10} accessibilityLabel={show ? 'Hide token' : 'Show token'}>
                        <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={glassTokens().mute} />
                      </TouchableOpacity>
                    </View>
                  </View>
                  <Field label="WABA ID" placeholder="e.g. 1029384756" keyboardType="number-pad" value={form.wabaId}
                    onChangeText={(v: string) => setForm({ ...form, wabaId: v.trim() })} />
                  <Field label="Phone number ID" placeholder="e.g. 1098765432" keyboardType="number-pad" value={form.phoneNumberId}
                    onChangeText={(v: string) => setForm({ ...form, phoneNumberId: v.trim() })} />
                </View>
              </View>
              <Btn icon="flash-outline" label="Test and connect" busy={busy} off={!form.token || !form.wabaId || !form.phoneNumberId} onPress={connect} />
            </>
          )}
        </ScrollView>
      )}
    </Page>
  );
}

/* ───────── Tab: chats ───────── */
const STAT_META: Record<string, [string, string, string, string[]]> = {
  new: ['New', 'person-add', '#16A34A', ['new', 'newLeads', 'created']],
  duplicate: ['Duplicate', 'copy', '#0EA5E9', ['duplicate', 'duplicates', 'dup', 'duplicateLeads']],
  invalid: ['Invalid', 'alert-circle', '#D97706', ['invalid', 'invalidLeads']],
  failed: ['Failed', 'close-circle', '#DC2626', ['failed', 'failedLeads']],
};
const statVal = (stats: any, keys: string[]) => { for (const k of keys) if (stats?.[k] != null) return Number(stats[k]) || 0; return 0; };

async function loadChats() {
  const [a, c] = await Promise.all([get('/whatsapp/stats'), get('/whatsapp/chats')]);
  return { stats: a.data || {}, chats: (c.data || []) as any[] };
}

const ChatRow = React.memo(function ChatRow({ item, onOpen }: { item: any; onOpen: (leadId: string) => void }) {
  const g = glassTokens();
  return (
    <TouchableOpacity activeOpacity={0.75} style={st.chatRow} accessibilityRole="button" accessibilityLabel={`Open chat with ${item.name}`}
      onPress={() => onOpen(item.leadId)}>
      <Avatar name={item.name} online={item.windowOpen} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={s.row}>
          <Text style={st.chatName} numberOfLines={1}>{item.name}</Text>
          <Text style={st.time}>{stamp(item.lastAt)}</Text>
        </View>
        <View style={[s.row, { gap: 4 }]}>
          {item.lastDir === 'out' && <Ionicons name="checkmark-done" size={15} color={g.primaryDark} />}
          <Text style={[st.preview, { color: g.body }]} numberOfLines={1}>{item.lastText || 'No messages'}</Text>
        </View>
        <View style={[s.row, { flexWrap: 'wrap', gap: 6 }]}>
          <WindowChip open={item.windowOpen} end={item.windowEndsAt} />
          {item.optedOut && <Chip icon="notifications-off-outline" text="Opted out" fg={BAD_FG} bg={BAD_BG} />}
        </View>
      </View>
    </TouchableOpacity>
  );
});

function ChatsSection({ navigation }: any) {
  const l = useLoader(loadChats, 8000);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const openChat = useCallback((leadId: string) => navigation.navigate('WhatsAppChat', { leadId }), [navigation]);

  const chats = l.data?.chats || [];
  const list = useMemo(() => chats.filter((c) => {
    const hit = `${c.name || ''}${c.phone || ''}`.toLowerCase().includes(q.trim().toLowerCase());
    const f = filter === 'all' ? true : filter === 'open' ? c.windowOpen : filter === 'closed' ? !c.windowOpen : !!c.optedOut;
    return hit && f;
  }), [chats, q, filter]);

  if (!l.data) return l.error ? <ErrorState message={l.error} onRetry={l.retry} /> : <ListSkeleton rows={7} label="Loading chats" />;
  const stats = l.data.stats;
  const g = glassTokens();
  const openCount = chats.filter((c) => c.windowOpen).length;

  return (
    <FlatList
      data={list} keyExtractor={(c) => c.leadId} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
      removeClippedSubviews={false} windowSize={9} initialNumToRender={10} maxToRenderPerBatch={8} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={l.refreshing} tintColor={colors.primary} colors={[colors.primary]} onRefresh={l.refresh} />}
      contentContainerStyle={{ paddingHorizontal: spacing.base, paddingTop: spacing.xs, paddingBottom: spacing.xl }}
      ItemSeparatorComponent={() => FLAT_CHAT_LIST
        ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: g.divider, marginLeft: 58 }} />
        : <View style={{ height: 10 }} />}
      ListHeaderComponent={
        <View style={{ gap: 12, marginBottom: 12 }}>
          {!!l.error && <Chip icon="cloud-offline-outline" text="Offline · showing last data" fg={WARN_FG} bg={WARN_BG} />}
          <View style={st.statsCard}>
            <View style={s.row}>
              <Text style={[s.cardTitle, { flex: 1, fontSize: typography.sm }]}>Today's WhatsApp leads</Text>
              <Text style={s.hint}>{openCount} of {chats.length} can be replied to</Text>
            </View>
            <View style={{ flexDirection: 'row' }}>
              {Object.keys(STAT_META).map((k, i) => {
                const [label, icon, fg, keys] = STAT_META[k];
                const n = statVal(stats, keys);
                return (
                  <View key={k} style={[st.stat, i > 0 && { borderLeftWidth: 1, borderLeftColor: g.divider }]} accessible accessibilityLabel={`${label}: ${n}`}>
                    <Ionicons name={icon as any} size={16} color={fg} />
                    <Text style={st.statNum}>{n}</Text>
                    <Text style={st.statLabel} numberOfLines={1}>{label}</Text>
                  </View>
                );
              })}
            </View>
          </View>
          <SearchBar value={q} onChange={setQ} placeholder="Search name or number" />
          <Pills value={filter} onChange={setFilter} items={[
            ['all', `All (${chats.length})`, 'chatbubbles-outline'], ['open', 'Reply open', 'time-outline'],
            ['closed', 'Template only', 'lock-closed-outline'], ['out', 'Opted out', 'notifications-off-outline'],
          ]} />
        </View>
      }
      ListEmptyComponent={<Empty icon="chatbubbles-outline" title={q || filter !== 'all' ? 'No match' : 'No chats yet'}
        text={q || filter !== 'all' ? 'Try a different filter or search.' : 'When a customer messages your WhatsApp number, the chat shows up here and a lead is created.'} />}
      renderItem={({ item }) => <ChatRow item={item} onOpen={openChat} />} />
  );
}

const TABS: [string, string, string][] = [['chats', 'Chats', 'chatbubbles'], ['templates', 'Templates', 'document-text'], ['broadcast', 'Broadcast', 'megaphone']];

export function WhatsAppTabScreen({ navigation }: any) {
  const [tab, setTab] = useState('chats');
  const g = glassTokens();
  return (
    <Page title="WhatsApp" titleColor={g.dark ? WA_GREEN : '#1FA855'} navigation={navigation} back={false}
      left={<Ionicons name="logo-whatsapp" size={32} color={WA_GREEN} accessibilityLabel="WhatsApp" />}
      right={<IconBtn icon="settings-outline" label="WhatsApp connector settings" onPress={() => navigation.navigate('WhatsAppSettings')} />}>
      <View style={st.tabs} accessibilityRole="tablist">
        {TABS.map(([k, label, icon]) => {
          const on = tab === k;
          return (
            <TouchableOpacity key={k} onPress={() => setTab(k)} activeOpacity={0.8} style={[st.tab, on && st.tabOn]}
              accessibilityRole="tab" accessibilityState={{ selected: on }}>
              <Ionicons name={(on ? icon : `${icon}-outline`) as any} size={17} color={on ? '#fff' : g.body} />
              <Text style={{ fontWeight: on ? '700' : '600', fontSize: typography.sm, color: on ? '#fff' : g.body }}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <View style={{ flex: 1, marginTop: spacing.sm }}>
        {tab === 'chats' ? <ChatsSection navigation={navigation} /> : tab === 'templates' ? <TemplatesSection /> : <BroadcastSection />}
      </View>
    </Page>
  );
}

/* ───────── Chat ───────── */
const Bubble = React.memo(function Bubble({ item }: { item: any }) {
  const out = item.direction === 'out';
  const g = glassTokens();
  return (
    <View style={[st.bubble, out ? st.bubbleOut : st.bubbleIn]}>
      <Text style={{ color: colors.textPrimary, fontSize: 15, lineHeight: 21 }} selectable>{item.text}</Text>
      <View style={st.meta}>
        <Text style={[st.bubbleTime, { color: g.mute }]}>{clock(new Date(item.createdAt))}</Text>
        {out && <Ionicons name={item.pending && !item.sentOk ? 'time-outline' : 'checkmark-done'} size={14} color={item.pending && !item.sentOk ? g.faint : g.primaryDark} />}
      </View>
    </View>
  );
});

export function WhatsAppChatScreen({ route, navigation }: any) {
  const { leadId } = route.params;
  const insets = useSafeAreaInsets();
  const g = glassTokens();
  const l = useLoader(async () => (await get(`/whatsapp/chat/${leadId}`)).data, 5000);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<any[]>([]);   // optimistic messages, shown instantly while the API call runs
  const [kbOpen, setKbOpen] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKbOpen(true));
    const b = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKbOpen(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  const data = l.data;

  const items = useMemo(() => {
    const server: any[] = data?.messages || [];
    // drop an optimistic message as soon as the server list contains it (allow 1 min of clock skew)
    const extra = pending.filter((pm) => !server.some((m) => m.direction === 'out' && m.text === pm.text && new Date(m.createdAt).getTime() >= pm.ts - 60000));
    const out: any[] = []; let prev: Date | null = null;
    for (const m of [...server, ...extra]) {
      const d = new Date(m.createdAt);
      if (!prev || !sameDay(prev, d)) out.push({ _id: `d${m._id}`, day: dayLabel(d) });
      out.push(m); prev = d;
    }
    return out.reverse();
  }, [data, pending]);

  const send = async () => {
    const t = text.trim(); if (!t || busy) return;
    const ts = Date.now();
    const tmp = { _id: `tmp${ts}`, direction: 'out', text: t, createdAt: new Date(ts).toISOString(), pending: true, sentOk: false, ts };
    setBusy(true); setText(''); setPending((a) => [...a, tmp]);
    try {
      await api.post(`/whatsapp/chat/${leadId}`, { text: t }, { timeout: 20000 });
      setPending((a) => a.map((m) => (m._id === tmp._id ? { ...m, sentOk: true } : m)));
      await l.reload();
    } catch (e) {
      setPending((a) => a.filter((m) => m._id !== tmp._id));
      setText((cur) => cur || t);   // give the text back so nothing is lost
      fail(e);
    }
    setBusy(false);
  };
  const name = data?.name || 'Chat';
  const canSend = !!text.trim() && !busy;

  return (
    <Page navigation={navigation} title={name} subtitle={data?.phone ? `+91 ${data.phone}` : ''} left={<Avatar name={name} size={40} online={!!data?.windowOpen} />}
      right={data?.phone ? <IconBtn icon="call" label={`Call ${name}`} onPress={() => Linking.openURL(`tel:${data.phone}`)} /> : undefined}>
      <KeyboardSafeView>
        {!data ? (l.error ? <ErrorState message={l.error} onRetry={l.retry} /> : <View style={{ marginTop: 40 }}><ActivityIndicator color={colors.primary} /></View>) : (
          <>
            <View style={{ paddingHorizontal: spacing.base, paddingTop: 2 }}><WindowChip open={data.windowOpen} end={data.windowEndsAt} /></View>
            <FlatList inverted data={items} keyExtractor={(m) => m._id} contentContainerStyle={{ paddingVertical: 10 }}
              keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}
              removeClippedSubviews={false} windowSize={11} initialNumToRender={16} maxToRenderPerBatch={10}
              ListEmptyComponent={<View style={{ transform: [{ scaleY: -1 }] }}><Empty icon="chatbubble-outline" title="No messages" text="Messages with this customer will show here." /></View>}
              renderItem={({ item }) => item.day ? (
                <View style={st.dayChip}><Text style={{ fontSize: 12, color: g.body, fontWeight: '600' }}>{item.day}</Text></View>
              ) : <Bubble item={item} />} />
            {data.optedOut && (
              <View style={[st.note, { backgroundColor: BAD_BG, marginHorizontal: 12, marginBottom: 6 }]}>
                <Ionicons name="notifications-off-outline" size={18} color={g.dark ? '#F87171' : BAD_FG} />
                <Text style={{ flex: 1, color: g.dark ? '#F87171' : BAD_FG, fontSize: typography.sm }}>This customer replied STOP. Don't send promotions.</Text>
              </View>
            )}
            {data.windowOpen ? (
              <View style={[st.composer, { paddingBottom: 8 + (kbOpen ? 0 : insets.bottom) }]}>
                <TextInput value={text} onChangeText={setText} multiline placeholder="Type a message" placeholderTextColor={g.mute}
                  selectionColor={colors.primary} cursorColor={colors.primary} accessibilityLabel="Message" style={st.composerInput} />
                <TouchableOpacity onPress={send} disabled={!canSend} accessibilityRole="button" accessibilityLabel="Send message"
                  accessibilityState={{ disabled: !canSend }} activeOpacity={0.8}
                  style={[st.sendBtn, { opacity: canSend ? 1 : 0.45 }]}>
                  <Ionicons name="send" size={19} color="#fff" style={{ marginLeft: 2 }} />
                </TouchableOpacity>
              </View>
            ) : (
              <View style={[st.note, st.closedNote, { marginBottom: 12 + insets.bottom }]}>
                <Ionicons name="time-outline" size={20} color={g.mute} />
                <Text style={{ flex: 1, color: g.body, lineHeight: 19 }}>
                  24-hour window is closed. You can reply once the customer messages again, or send an approved template from Broadcast.
                </Text>
              </View>
            )}
          </>
        )}
      </KeyboardSafeView>
    </Page>
  );
}

// The in-app chat button now lives in the lead detail quick-action row, so this is a pass-through.
export const withChat = (Screen: any) => Screen;

/* ───────── styles ───────── */
const p = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.base, paddingTop: spacing.sm, paddingBottom: spacing.sm },
  iconBtn: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.3, lineHeight: 30 },
  sub: { fontSize: 12, fontWeight: '500', marginTop: 1 },
  logo: { width: 44, height: 44, borderRadius: 14, backgroundColor: WA_GREEN, alignItems: 'center', justifyContent: 'center', elevation: 3, shadowColor: WA_GREEN, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 6 },
});

const st = themed(() => {
  const g = glassTokens();
  return StyleSheet.create({
    bigIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    divider: { height: 1, marginVertical: 6 },
    mono: { fontSize: typography.base, color: g.ink, fontFamily: MONO },
    // segmented glass tabs (active = solid primary pill, like the bottom dock)
    tabs: { ...glassSurface(999), flexDirection: 'row', gap: 4, padding: 4, marginHorizontal: spacing.base, marginTop: 2 },
    tab: { flex: 1, height: 42, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', borderRadius: 21 },
    tabOn: { backgroundColor: activeFill(), elevation: 3, shadowColor: activeFill(), shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 8 },
    statsCard: { ...glassSurface(R), paddingVertical: 8, paddingHorizontal: 12, gap: 6 },
    stat: { flex: 1, alignItems: 'center', gap: 1 },
    statIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
    statNum: { fontSize: typography.md, fontWeight: '800', color: g.ink, fontFamily: MONO },
    statLabel: { fontSize: 11, color: g.mute, fontWeight: '500' },
    chatRow: FLAT_CHAT_LIST
      ? { flexDirection: 'row', gap: 12, paddingVertical: 12, paddingHorizontal: 2 }
      : { ...glassSurface(R), flexDirection: 'row', gap: 12, padding: 12 },
    chatName: { flex: 1, fontSize: typography.base, fontWeight: '700', color: g.ink },
    preview: { flex: 1, fontSize: typography.sm },
    time: { fontSize: 12, color: g.faint },
    note: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: 12, alignItems: 'flex-start' },
    closedNote: { ...glassSurface(14), marginHorizontal: 12, marginTop: 6, alignItems: 'center' },
    dayChip: { alignSelf: 'center', backgroundColor: g.chip, borderWidth: 1, borderColor: g.divider, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, marginVertical: 8 },
    bubble: { maxWidth: '80%', marginHorizontal: 12, marginVertical: 2, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6, borderRadius: 16, borderWidth: 1 },
    bubbleIn: { alignSelf: 'flex-start', backgroundColor: g.surface, borderColor: g.border, borderTopLeftRadius: 4 },
    bubbleOut: { alignSelf: 'flex-end', backgroundColor: colors.primaryLight, borderColor: colors.primary + '40', borderTopRightRadius: 4 },
    meta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 4, marginTop: 2 },
    bubbleTime: { fontSize: 11 },
    composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 8 },
    composerInput: { ...glassSurface(24), flex: 1, minHeight: 48, maxHeight: 120, paddingHorizontal: 18, paddingTop: 13, paddingBottom: 13, fontSize: 15, color: g.ink, elevation: 0, shadowOpacity: 0 },
    sendBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', elevation: 3, shadowColor: colors.primary, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 8 },
  });
});
