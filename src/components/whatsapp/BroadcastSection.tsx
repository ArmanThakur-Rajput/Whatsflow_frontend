import React, { useState } from 'react';
import { View, Text, FlatList, ScrollView, TouchableOpacity, Switch, RefreshControl, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api from '../../api/axiosInstance';
import { confirmDialog } from '../../utils/confirmDialog';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import {
  Template, fetchTemplates, get, useLoader, stateView, Empty, Avatar, Btn, Field, Section, Sheet, SearchBar, BubblePreview,
  varCount, fillBody, pickFile, fileForm, uploadConfig, HEADER_MIME, errText, fail, ok, stamp, s, themed, MONO, OK_FG, BAD_FG, WARN_FG,
} from './wa';
import { glassTokens } from '../glass';

type Job = { _id: string; name: string; template: string; total: number; sent: number; delivered: number; read: number; failed: number; status: string; error: string; createdAt: string };
type Person = { leadId: string; name: string; phone: string; optedOut: boolean };

const num = (v: any) => Number(v) || 0;
const normalizeJob = (j: any): Job => ({
  _id: j._id, name: j.name || j.templateName || j.template || 'Broadcast', template: j.templateName || j.template || '',
  total: num(j.total), sent: num(j.sent), delivered: num(j.delivered), read: num(j.read), failed: num(j.failed),
  status: j.status || (num(j.sent) + num(j.failed) >= num(j.total) ? 'completed' : 'sending'), error: j.error || '', createdAt: j.createdAt,
});

async function loadAll() {
  const [b, c] = await Promise.all([get('/whatsapp/broadcasts'), get('/whatsapp/chats')]);
  const jobs: Job[] = (Array.isArray(b.data) ? b.data : b.data?.broadcasts || []).map(normalizeJob);
  const people: Person[] = (c.data || []).map((p: any) => ({ leadId: p.leadId, name: p.name || p.phone, phone: p.phone, optedOut: !!p.optedOut }));
  return { jobs, people };
}

export default function BroadcastSection() {
  const l = useLoader(loadAll, 10000);
  const [contacts, setContacts] = useState(false);
  const [composer, setComposer] = useState(false);
  const [leadIds, setLeadIds] = useState<string[]>([]);

  const gate = stateView(l, 'Loading broadcasts…');
  if (gate) return gate;
  const { jobs, people } = l.data!;
  const optedIn = people.filter((p) => !p.optedOut).length;
  const sum = (k: keyof Job) => jobs.reduce((a, j) => a + (j[k] as number), 0);

  const openComposer = (ids: string[] = []) => { setContacts(false); setLeadIds(ids); setComposer(true); };

  return (
    <View style={{ flex: 1 }}>
      <FlatList removeClippedSubviews windowSize={7} initialNumToRender={10} maxToRenderPerBatch={8}
        data={jobs} keyExtractor={(j) => j._id}
        contentContainerStyle={{ padding: spacing.base, paddingBottom: 32 }}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        refreshControl={<RefreshControl refreshing={l.refreshing} onRefresh={l.refresh} tintColor={colors.primary} />}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 14 }}>
            <View style={s.card}>
              <View style={s.row}>
                <View style={b.icon}><Ionicons name="megaphone" size={20} color={colors.primaryDark} /></View>
                <Text style={[s.cardTitle, { flex: 1 }]}>Campaign overview</Text>
                <Text style={s.hint}>All time</Text>
              </View>
              <View style={{ flexDirection: 'row' }}>
                {([['Total', sum('total')], ['Sent', sum('sent')], ['Delivered', sum('delivered')], ['Read', sum('read')]] as [string, number][]).map(([lb, v], i) => (
                  <View key={lb} style={[b.cell, i > 0 && { borderLeftWidth: 1, borderLeftColor: glassTokens().divider }]}>
                    <Text style={b.val}>{v}</Text>
                    <Text style={s.hint}>{lb}</Text>
                  </View>
                ))}
              </View>
            </View>

            <Btn icon="paper-plane" label="New broadcast" onPress={() => openComposer()} />

            <TouchableOpacity style={[s.card, s.row]} onPress={() => setContacts(true)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Contacts and opt-in">
              <View style={b.icon}><Ionicons name="people" size={20} color={colors.primaryDark} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.cardTitle}>Contacts and opt-in</Text>
                <Text style={s.hint}>{optedIn} opted in · {people.length - optedIn} opted out</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textLight} />
            </TouchableOpacity>

            <Text style={s.cardTitle}>Recent broadcasts</Text>
          </View>
        }
        ListEmptyComponent={<Text style={[s.hint, { textAlign: 'center' }]}>No broadcasts yet.</Text>}
        renderItem={({ item }) => {
          const pct = item.total ? Math.min(100, Math.round(((item.read || item.sent + item.failed) / item.total) * 100)) : 0;
          const sending = item.status === 'sending' || item.status === 'queued';
          return (
            <View style={s.card}>
              <View style={s.row}>
                <Text style={[s.cardTitle, { flex: 1 }]} numberOfLines={1}>{item.name}</Text>
                <Text style={[s.hint, { color: sending ? WARN_FG : item.failed ? BAD_FG : OK_FG, fontWeight: '700' }]}>{sending ? 'Sending…' : 'Done'}</Text>
              </View>
              <View style={b.track}><View style={[b.fill, { width: `${pct}%`, backgroundColor: item.failed ? '#F59E0B' : colors.primary }]} /></View>
              <Text style={s.hint}>{item.sent} sent · {item.failed} failed · {item.total} total · {stamp(item.createdAt)}</Text>
              {!!item.error && <Text style={{ color: BAD_FG, fontWeight: '600' }}>{item.error}</Text>}
            </View>
          );
        }}
      />
      <Composer visible={composer} leadIds={leadIds} optedIn={optedIn} onClose={() => setComposer(false)} onSent={() => { setComposer(false); l.reload(); }} />
      <ContactsSheet visible={contacts} people={people} onClose={() => setContacts(false)} onChanged={l.reload} onBroadcast={openComposer} />
    </View>
  );
}

/* ───────── composer ───────── */
function Composer({ visible, leadIds, optedIn, onClose, onSent }: { visible: boolean; leadIds: string[]; optedIn: number; onClose: () => void; onSent: () => void }) {
  const tpls = useLoaderOnOpen(visible);
  const [tpl, setTpl] = useState<Template | null>(null);
  const [name, setName] = useState('');
  const [params, setParams] = useState<string[]>([]);
  const [headerValue, setHeaderValue] = useState('');
  const [urlValue, setUrlValue] = useState('');
  const [mediaId, setMediaId] = useState('');
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);

  const choose = (t: Template | null) => {
    setTpl(t); setHeaderValue(''); setUrlValue(''); setMediaId(''); setFileName('');
    setParams(Array.from({ length: varCount(t?.body || '') }, (_v, i) => (i === 0 ? '{{name}}' : '')));
  };
  const close = () => { choose(null); setName(''); onClose(); };
  const mime = tpl ? HEADER_MIME[tpl.headerFormat] : undefined;
  const needsLink = !!tpl?.buttons.some((x) => x.url.includes('{{1}}'));

  const upload = async () => {
    const f = await pickFile(mime!); if (!f) return;
    setBusy(true);
    try { const r = await api.post('/whatsapp/media', fileForm(f), uploadConfig); setMediaId(r.data.mediaId); setFileName(f.name); ok('File uploaded'); }
    catch (e) { fail(e, 'Upload failed'); }
    setBusy(false);
  };

  const missing = !tpl ? 'Choose a template' : !name.trim() ? 'Name this campaign'
    : mime && !mediaId ? `Upload the ${tpl.headerFormat.toLowerCase()} first` : params.some((p) => !p.trim()) ? 'Fill all variables' : '';

  const send = () => {
    if (!tpl || missing) return;
    const count = leadIds.length || optedIn;
    confirmDialog({
      title: 'Send broadcast', message: `Send "${tpl.name}" to ${count} contact(s)? Customers who sent STOP are skipped. Meta charges apply per message.`, confirmText: 'Send',
      onConfirm: async () => {
        setBusy(true);
        try {
          const r = await api.post('/whatsapp/broadcasts', {
            name, templateName: tpl.name, template: tpl.name, language: tpl.language, params, headerValue, urlValue, mediaId, leadIds,
          }, { timeout: 60000 });
          ok(r.data?.message || 'Broadcast started'); close(); onSent();
        } catch (e) { fail(e, 'Could not send'); }
        setBusy(false);
      },
    });
  };

  return (
    <Sheet visible={visible} title="New broadcast" onClose={close}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.base, gap: 14, paddingBottom: 30 }}>
        <View style={[s.row, b.to]}>
          <Ionicons name="people" size={18} color={colors.primaryDark} />
          <Text style={{ flex: 1, color: colors.primaryDark, fontWeight: '600' }}>
            To: {leadIds.length ? `${leadIds.length} selected contacts` : `all ${optedIn} opted-in contacts`}
          </Text>
        </View>

        {!tpl ? (
          <Section step={1} title="Choose an approved template">
            {tpls.error ? <Text style={{ color: BAD_FG }}>{tpls.error}</Text>
              : !tpls.data ? <Text style={s.hint}>Loading templates…</Text>
              : tpls.data.length ? tpls.data.map((t) => (
                <TouchableOpacity key={t.id} style={b.pick} onPress={() => choose(t)} accessibilityRole="button" accessibilityLabel={`Use ${t.name}`}>
                  <View style={s.row}>
                    <Text style={[s.cardTitle, { flex: 1 }]} numberOfLines={1}>{t.name}</Text>
                    {!!t.headerFormat && t.headerFormat !== 'TEXT' && <Ionicons name={t.headerFormat === 'IMAGE' ? 'image' : t.headerFormat === 'VIDEO' ? 'videocam' : 'document-text'} size={16} color={colors.primaryDark} />}
                  </View>
                  <Text style={s.hint} numberOfLines={3}>{t.body}</Text>
                </TouchableOpacity>
              )) : <Text style={s.hint}>No approved template yet. Create one in the Templates tab and wait for Meta's approval.</Text>}
          </Section>
        ) : (
          <>
            <Btn tone="soft" icon="swap-horizontal" label={`${tpl.name} · change`} onPress={() => choose(null)} />
            <Section step={2} title="Fill the details">
              <Field label="Campaign name" value={name} onChangeText={setName} maxLength={80} placeholder="Diwali offer – Nov" />
              {params.map((v, i) => (
                <Field key={i} label={`Value for {{${i + 1}}}`} value={v} hint={i === 0 ? 'Type {{name}} to use each customer\'s first name.' : undefined}
                  onChangeText={(t: string) => setParams((a) => a.map((x, j) => (j === i ? t : x)))} />
              ))}
              {tpl.headerFormat === 'TEXT' && varCount(tpl.header) > 0 && <Field label="Header value" value={headerValue} onChangeText={setHeaderValue} />}
              {!!mime && <Btn tone="soft" busy={busy} icon={mediaId ? 'checkmark-circle' : 'cloud-upload-outline'}
                label={fileName || `Upload ${tpl.headerFormat === 'DOCUMENT' ? 'file' : tpl.headerFormat.toLowerCase()}`} onPress={upload} />}
              {needsLink && <Field label="Link value" value={urlValue} onChangeText={setUrlValue} autoCapitalize="none" />}
            </Section>
            <Text style={s.label}>Preview</Text>
            <BubblePreview headerFormat={tpl.headerFormat} header={fillBody(tpl.header, [headerValue])} body={fillBody(tpl.body, params)} footer={tpl.footer} buttons={tpl.buttons} />
            {!!missing && <Text style={s.hint}>{missing}</Text>}
            <Btn icon="send" label="Send broadcast" busy={busy} off={!!missing} onPress={send} />
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}

// loads approved templates each time the composer opens
function useLoaderOnOpen(visible: boolean) {
  const [data, setData] = useState<Template[] | null>(null);
  const [error, setError] = useState('');
  const last = React.useRef(false);
  React.useEffect(() => {
    if (visible && !last.current) {
      setData(null); setError('');
      fetchTemplates().then((t) => setData(t.filter((x) => x.status === 'APPROVED'))).catch((e) => setError(errText(e, 'Could not load templates')));
    }
    last.current = visible;
  }, [visible]);
  return { data, error };
}

/* ───────── contacts + opt-in ───────── */
function ContactsSheet({ visible, people, onClose, onChanged, onBroadcast }: {
  visible: boolean; people: Person[]; onClose: () => void; onChanged: () => void; onBroadcast: (ids: string[]) => void;
}) {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const t = q.trim().toLowerCase();
  const shown = people.filter((p) => !t || p.name.toLowerCase().includes(t) || p.phone.includes(t));
  const toggle = (id: string) => setPicked((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  const setOpt = async (id: string, optedOut: boolean) => {
    try { await api.patch(`/whatsapp/contacts/${id}/opt`, { optedOut }); if (optedOut) setPicked((a) => a.filter((x) => x !== id)); onChanged(); }
    catch (e) { fail(e); }
  };
  return (
    <Sheet visible={visible} title="Contacts and opt-in" onClose={onClose}>
      <View style={{ paddingHorizontal: spacing.base, gap: 8, paddingBottom: 10 }}>
        <SearchBar value={q} onChange={setQ} placeholder="Search name or number" />
        <Text style={s.hint}>Customers who reply STOP are opted out automatically. Use the switch to change it by hand.</Text>
      </View>
      <FlatList removeClippedSubviews windowSize={7} initialNumToRender={10} maxToRenderPerBatch={8} data={shown} keyExtractor={(p) => p.leadId} style={{ flexShrink: 1 }}
        contentContainerStyle={{ paddingHorizontal: spacing.base, paddingBottom: 12, gap: 8 }}
        ListEmptyComponent={<Empty icon="people-outline" title="No contacts" text="Contacts appear after they message your WhatsApp number." />}
        renderItem={({ item: p }) => (
          <View style={[s.card, s.row, { paddingVertical: 10 }]}>
            <TouchableOpacity disabled={p.optedOut} onPress={() => toggle(p.leadId)} hitSlop={10} accessibilityRole="checkbox"
              accessibilityState={{ checked: picked.includes(p.leadId), disabled: p.optedOut }} accessibilityLabel={`Select ${p.name}`}>
              <Ionicons name={picked.includes(p.leadId) ? 'checkbox' : 'square-outline'} size={24} color={p.optedOut ? colors.border : colors.primary} />
            </TouchableOpacity>
            <Avatar name={p.name} size={38} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '600', color: colors.textPrimary }} numberOfLines={1}>{p.name}</Text>
              <Text style={{ color: p.optedOut ? BAD_FG : colors.textSecondary, fontSize: typography.xs + 1 }}>{p.optedOut ? 'Opted out' : 'Opted in'} · +91 {p.phone}</Text>
            </View>
            <Switch value={!p.optedOut} onValueChange={(on) => setOpt(p.leadId, !on)} trackColor={{ true: colors.primary, false: colors.border }} thumbColor="#fff"
              accessibilityLabel={`Opt-in for ${p.name}`} />
          </View>
        )} />
      <View style={{ padding: spacing.base }}>
        <Btn icon="paper-plane" off={!picked.length} label={picked.length ? `Broadcast to ${picked.length}` : 'Select contacts to broadcast'} onPress={() => { const ids = picked; setPicked([]); onBroadcast(ids); }} />
      </View>
    </Sheet>
  );
}

const b = themed(() => {
  const g = glassTokens();
  return StyleSheet.create({
    icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary + '1F', alignItems: 'center', justifyContent: 'center' },
    cell: { flex: 1, alignItems: 'center', gap: 2 },
    val: { fontSize: typography.lg, fontWeight: '800', color: g.ink, fontFamily: MONO },
    track: { height: 6, borderRadius: 3, backgroundColor: g.divider, overflow: 'hidden' },
    fill: { height: 6, borderRadius: 3 },
    to: { padding: 12, borderRadius: 12, backgroundColor: colors.primary + '1A' },
    pick: { gap: 4, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: g.border, backgroundColor: g.surfaceSoft },
  });
});
