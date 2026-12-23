import React, { useMemo, useState } from 'react';
import { View, Text, FlatList, ScrollView, TouchableOpacity, RefreshControl, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { DocumentPickerAsset } from 'expo-document-picker';
import api from '../../api/axiosInstance';
import { confirmDialog } from '../../utils/confirmDialog';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import {
  Template, fetchTemplates, useLoader, stateView, Empty, SearchBar, Pills, Chip, Btn, Field, Section, Sheet,
  BubblePreview, varCount, fillBody, pickFile, fileForm, uploadConfig, HEADER_MIME, errText, fail, ok, s, themed, MONO,
  OK_BG, OK_FG, WARN_BG, WARN_FG, BAD_BG, BAD_FG,
} from './wa';
import { glassSurface, glassTokens } from '../glass';

const STATUS: Record<string, [string, string, string, string]> = {
  APPROVED: ['Approved', OK_FG, OK_BG, 'checkmark-circle'],
  PENDING: ['In review', WARN_FG, WARN_BG, 'time'],
  IN_APPEAL: ['In review', WARN_FG, WARN_BG, 'time'],
  REJECTED: ['Rejected', BAD_FG, BAD_BG, 'close-circle'],
  PAUSED: ['Paused', '#64748B', 'rgba(100,116,139,0.14)', 'pause-circle'],
};
const cap = (t: string) => (t ? t.charAt(0) + t.slice(1).toLowerCase() : '');
const HEADERS: [string, string][] = [['NONE', 'None'], ['TEXT', 'Text'], ['IMAGE', 'Image'], ['VIDEO', 'Video'], ['DOCUMENT', 'File']];
const LANGS: [string, string][] = [['en_US', 'English'], ['hi', 'Hindi'], ['mr', 'Marathi'], ['gu', 'Gujarati'], ['pa', 'Punjabi']];

export default function TemplatesSection() {
  const l = useLoader(fetchTemplates, 30000);
  const [cat, setCat] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);

  const list = l.data || [];
  const count = (st: string) => list.filter((t) => (STATUS[t.status]?.[0] || '') === st).length;
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return list.filter((x) =>
      (cat === 'ALL' || x.category === cat) &&
      (status === 'ALL' || (STATUS[x.status]?.[0] || '') === status) &&
      (!t || x.name.toLowerCase().includes(t) || x.body.toLowerCase().includes(t)));
  }, [list, cat, status, q]);

  const remove = (name: string) => confirmDialog({
    title: 'Delete template', message: `Delete "${name}" (all languages) from Meta?`, confirmText: 'Delete', destructive: true,
    onConfirm: async () => { try { await api.delete(`/whatsapp/templates/${name}`); l.reload(); ok('Template deleted'); } catch (e) { fail(e, 'Could not delete'); } },
  });

  const gate = stateView(l, 'Loading templates…');
  if (gate) return gate;

  const tile = (label: string, value: number, key: string, color: string) => (
    <TouchableOpacity key={key} activeOpacity={0.8} onPress={() => setStatus(status === key ? 'ALL' : key)}
      accessibilityRole="button" accessibilityState={{ selected: status === key }}
      style={[st.tile, status === key && st.tileOn]}>
      <Text style={[st.tileNum, { color }]}>{value}</Text>
      <Text style={st.tileLabel}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1 }}>
      <FlatList removeClippedSubviews windowSize={7} initialNumToRender={10} maxToRenderPerBatch={8}
        data={shown} keyExtractor={(t) => t.id}
        contentContainerStyle={{ padding: spacing.base, paddingBottom: 100 }}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        refreshControl={<RefreshControl refreshing={l.refreshing} onRefresh={l.refresh} tintColor={colors.primary} />}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 12 }}>
            <View style={s.row}>
              {tile('Approved', count('Approved'), 'Approved', OK_FG)}
              {tile('In review', count('In review'), 'In review', WARN_FG)}
              {tile('Rejected', count('Rejected'), 'Rejected', BAD_FG)}
            </View>
            <SearchBar value={q} onChange={setQ} placeholder="Search templates" />
            <Pills value={cat} onChange={setCat} items={[['ALL', 'All', 'apps-outline'], ['MARKETING', 'Marketing', 'megaphone-outline'], ['UTILITY', 'Utility', 'construct-outline'], ['AUTHENTICATION', 'Auth', 'key-outline']]} />
          </View>
        }
        ListEmptyComponent={<Empty icon="document-text-outline" title={list.length ? 'No match' : 'No templates yet'}
          text={list.length ? 'Change the filters or search.' : 'Create a template with a photo, video or file header. Meta reviews it, then you can broadcast it.'} />}
        renderItem={({ item }) => {
          const [label, fg, bg, icon] = STATUS[item.status] || [item.status, '#64748B', 'rgba(100,116,139,0.14)', 'help-circle'];
          return (
            <View style={s.card}>
              <View style={s.row}>
                <Text style={[s.cardTitle, { flex: 1 }]} numberOfLines={1}>{item.name}</Text>
                <Chip icon={icon} text={label} fg={fg} bg={bg} />
                <TouchableOpacity onPress={() => remove(item.name)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Delete ${item.name}`}
                  style={st.more}>
                  <Ionicons name="trash-outline" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
              <View style={st.bodyBox}>
                {!!item.headerFormat && item.headerFormat !== 'TEXT' && (
                  <View style={st.mediaTag}>
                    <Ionicons name={item.headerFormat === 'IMAGE' ? 'image' : item.headerFormat === 'VIDEO' ? 'videocam' : 'document-text'} size={14} color={colors.primaryDark} />
                    <Text style={{ fontSize: 12, fontWeight: '700', color: colors.primaryDark }}>{cap(item.headerFormat)} header</Text>
                  </View>
                )}
                {!!item.header && <Text style={{ fontWeight: '700', color: colors.textPrimary }}>{item.header}</Text>}
                <Text style={{ color: colors.textPrimary, lineHeight: 20 }} numberOfLines={4}>{item.body}</Text>
                {!!item.footer && <Text style={s.hint}>{item.footer}</Text>}
              </View>
              <View style={[s.row, { flexWrap: 'wrap' }]}>
                <Chip text={cap(item.category) || 'Template'} fg={colors.primaryDark} bg={colors.primary + '1F'} />
                <Text style={s.hint}>{item.language}{item.buttons.length ? ` · ${item.buttons.length} button${item.buttons.length > 1 ? 's' : ''}` : ''}</Text>
              </View>
              {!!item.rejectedReason && <Text style={{ color: BAD_FG, fontSize: typography.sm, fontWeight: '600' }}>Reason: {item.rejectedReason}</Text>}
            </View>
          );
        }}
      />
      <TouchableOpacity style={st.fab} onPress={() => setOpen(true)} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Create template">
        <Ionicons name="add" size={22} color="#fff" />
        <Text style={st.fabText}>New template</Text>
      </TouchableOpacity>
      <TemplateEditor visible={open} onClose={() => setOpen(false)} onDone={() => { setOpen(false); l.reload(); }} />
    </View>
  );
}

/* ───────── editor: 4 clear steps ───────── */
type TplButton = { type: string; text: string; value: string; sample: string };

function TemplateEditor({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('MARKETING');
  const [language, setLanguage] = useState('en_US');
  const [headerType, setHeaderType] = useState('NONE');
  const [header, setHeader] = useState('');
  const [headerSample, setHeaderSample] = useState('');
  const [file, setFile] = useState<DocumentPickerAsset | null>(null);
  const [body, setBody] = useState('');
  const [samples, setSamples] = useState<string[]>([]);
  const [footer, setFooter] = useState('Reply STOP to opt out');
  const [buttons, setButtons] = useState<TplButton[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const vars = varCount(body);
  const media = !!HEADER_MIME[headerType];
  const patch = (i: number, p: Partial<TplButton>) => setButtons((a) => a.map((b, j) => (j === i ? { ...b, ...p } : b)));
  const addButton = (type: string) => setButtons((a) => (a.length < 3 ? [...a, { type, text: '', value: '', sample: '' }] : a));

  const reset = () => {
    setName(''); setHeaderType('NONE'); setHeader(''); setHeaderSample(''); setFile(null);
    setBody(''); setSamples([]); setFooter('Reply STOP to opt out'); setButtons([]); setError('');
  };

  const validate = () => {
    if (!name) return 'Give the template a name';
    if (!body.trim()) return 'Message body is required';
    if (media && !file) return `Choose a sample ${headerType === 'DOCUMENT' ? 'file (PDF)' : headerType.toLowerCase()} for the header`;
    if (headerType === 'TEXT' && !header.trim()) return 'Header text is empty';
    if (Array.from({ length: vars }).some((_v, i) => !samples[i]?.trim())) return 'Fill a sample value for every {{variable}}. Meta needs it for review.';
    for (const b of buttons) {
      if (!b.text.trim()) return 'Every button needs a label';
      if (b.type === 'URL' && !/^https?:\/\//i.test(b.value)) return 'Website button needs a link starting with https://';
      if (b.type === 'PHONE_NUMBER' && !/^\+\d{8,15}$/.test(b.value)) return 'Call button needs a number like +919876543210';
    }
    return '';
  };

  const submit = async () => {
    const bad = validate();
    if (bad) return setError(bad);
    setError(''); setSaving(true);
    const data = {
      name, category, language, headerType, header, headerSample, body, footer, buttons,
      samples: Array.from({ length: vars }, (_v, i) => samples[i] || ''),
    };
    try {
      if (media && file) await api.post('/whatsapp/templates', fileForm(file, data), uploadConfig);
      else await api.post('/whatsapp/templates', data, { timeout: 30000 });
      ok('Sent to Meta for review');
      reset(); onDone();
    } catch (e) { setError(errText(e, 'Could not create template')); }
    setSaving(false);
  };

  const chips = (items: [string, string][], value: string, set: (k: string) => void) => (
    <View style={[s.row, { flexWrap: 'wrap' }]}>
      {items.map(([k, label]) => {
        const on = value === k;
        return (
          <TouchableOpacity key={k} onPress={() => set(k)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={[s.pill, on && s.pillOn]}>
            <Text style={{ fontSize: 12.5, fontWeight: '700', color: on ? '#fff' : colors.textSecondary }}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  return (
    <Sheet visible={visible} title="New template" onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.base, gap: 14, paddingBottom: 30 }}>
        <Section step={1} title="Basics">
          <Field label="Template name" value={name} placeholder="diwali_offer" autoCapitalize="none"
            onChangeText={(t: string) => setName(t.toLowerCase().replace(/[^a-z0-9_]/g, '_'))} hint="Lowercase letters, numbers and underscore only." />
          <Text style={s.label}>Category</Text>
          {chips([['MARKETING', 'Marketing'], ['UTILITY', 'Utility']], category, setCategory)}
          <Text style={s.hint}>{category === 'MARKETING' ? 'Offers, promotions, new launches.' : 'Order, appointment or account updates.'}</Text>
          <Text style={s.label}>Language</Text>
          {chips(LANGS, language, setLanguage)}
        </Section>

        <Section step={2} title="Header (photo, video or file)">
          {chips(HEADERS, headerType, (k) => { setHeaderType(k); setFile(null); })}
          {headerType === 'TEXT' && <Field label="Header text" value={header} onChangeText={setHeader} maxLength={60} placeholder="Big Diwali Sale" />}
          {headerType === 'TEXT' && varCount(header) > 0 && <Field label="Sample for header {{1}}" value={headerSample} onChangeText={setHeaderSample} />}
          {media && (
            <>
              <Btn tone="soft" icon={file ? 'checkmark-circle' : 'cloud-upload-outline'}
                label={file ? file.name : `Choose sample ${headerType === 'DOCUMENT' ? 'PDF' : headerType.toLowerCase()}`}
                onPress={async () => { const f = await pickFile(HEADER_MIME[headerType]); if (f) setFile(f); }} />
              <Text style={s.hint}>
                This is only a sample for Meta's review. You upload the real {headerType === 'DOCUMENT' ? 'file' : headerType.toLowerCase()} each time you send a broadcast.
                {headerType === 'IMAGE' ? ' JPG or PNG.' : headerType === 'VIDEO' ? ' MP4 only.' : ' PDF only.'}
              </Text>
            </>
          )}
        </Section>

        <Section step={3} title="Message">
          <Field label="Body" value={body} onChangeText={setBody} multiline maxLength={1024} placeholder="Hi {{1}}, our offer is live!"
            hint={`${body.length}/1024`} />
          <Btn tone="soft" icon="add" label="Add variable" onPress={() => setBody((b) => `${b}{{${varCount(b) + 1}}}`)} />
          {Array.from({ length: vars }, (_v, i) => (
            <Field key={i} label={`Sample for {{${i + 1}}}`} value={samples[i] || ''}
              onChangeText={(t: string) => setSamples((a) => { const n = [...a]; n[i] = t; return n; })} placeholder={i === 0 ? 'Rahul' : ''} />
          ))}
        </Section>

        <Section step={4} title="Footer and buttons">
          <Field label="Footer (optional)" value={footer} onChangeText={setFooter} maxLength={60} />
          <Text style={s.label}>Buttons (max 3)</Text>
          <View style={[s.row, { flexWrap: 'wrap' }]}>
            {[['QUICK_REPLY', 'Quick reply', 'chatbubble-outline'], ['URL', 'Website', 'link-outline'], ['PHONE_NUMBER', 'Call', 'call-outline']].map(([k, label, icon]) => (
              <TouchableOpacity key={k} onPress={() => addButton(k)} disabled={buttons.length >= 3} style={[s.pill, { flexDirection: 'row', alignItems: 'center', gap: 6, opacity: buttons.length >= 3 ? 0.4 : 1 }]}
                accessibilityRole="button" accessibilityLabel={`Add ${label} button`}>
                <Ionicons name={icon as any} size={14} color={colors.primaryDark} />
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.primaryDark }}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {buttons.map((b, i) => (
            <View key={i} style={[st.btnCard]}>
              <Field label={b.type === 'URL' ? 'Website button label' : b.type === 'PHONE_NUMBER' ? 'Call button label' : 'Quick reply label'}
                value={b.text} onChangeText={(t: string) => patch(i, { text: t })} maxLength={25} />
              {b.type === 'URL' && <Field label="Link" value={b.value} onChangeText={(t: string) => patch(i, { value: t })} autoCapitalize="none" placeholder="https://" hint="End with {{1}} for a dynamic link." />}
              {b.type === 'URL' && b.value.includes('{{1}}') && <Field label="Sample value" value={b.sample} onChangeText={(t: string) => patch(i, { sample: t })} />}
              {b.type === 'PHONE_NUMBER' && <Field label="Phone with country code" value={b.value} onChangeText={(t: string) => patch(i, { value: t })} keyboardType="phone-pad" placeholder="+919876543210" />}
              <TouchableOpacity onPress={() => setButtons((a) => a.filter((_x, j) => j !== i))} accessibilityRole="button" accessibilityLabel="Remove button" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
                <Text style={{ color: BAD_FG, fontWeight: '700' }}>Remove</Text>
              </TouchableOpacity>
            </View>
          ))}
        </Section>

        <Text style={s.label}>Preview</Text>
        <BubblePreview headerFormat={headerType === 'NONE' ? '' : headerType} header={fillBody(header, [headerSample])}
          body={fillBody(body, samples)} footer={footer} buttons={buttons} />

        {!!error && <Text accessibilityRole="alert" style={{ color: BAD_FG, fontWeight: '600' }}>{error}</Text>}
        <Btn label="Submit for review" icon="send" busy={saving} onPress={submit} />
      </ScrollView>
    </Sheet>
  );
}

const st = themed(() => {
  const g = glassTokens();
  return StyleSheet.create({
    tile: { ...glassSurface(14), flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12 },
    tileOn: { borderColor: colors.primary, backgroundColor: colors.primary + '1A' },
    tileNum: { fontSize: typography.xl, fontWeight: '800', fontFamily: MONO },
    tileLabel: { fontSize: 12, color: g.mute, fontWeight: '600' },
    more: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    bodyBox: { gap: 6, backgroundColor: g.surfaceSoft, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: g.divider },
    mediaTag: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.primary + '1F', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    btnCard: { gap: 10, padding: 12, borderRadius: 12, backgroundColor: g.surfaceSoft, borderWidth: 1, borderColor: g.border },
    fab: { position: 'absolute', right: 16, bottom: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.primary, borderRadius: 999, paddingHorizontal: 20, minHeight: 52, elevation: 5, shadowColor: colors.primary, shadowOpacity: 0.35, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
    fabText: { color: '#fff', fontWeight: '700', fontSize: typography.base },
  });
});
