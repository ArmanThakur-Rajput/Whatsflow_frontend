import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axiosInstance from '../api/axiosInstance';
import { colors, applyTheme } from '../theme/colors';
import { typography } from '../theme/typography';
import { spacing } from '../theme/spacing';
import { useThemeStore } from '../store/themeStore';
import {
  DEFAULT_FIELD_KEYS, LeadCardField, useLeadCardSettingsStore,
} from '../store/leadCardSettingsStore';
import { Lead, LeadStatus } from '../types/lead.types';
import { findLeadsByNumber, cacheLeads, LookupResult } from './lookup';
import {
  getPopupNumber, minimizePopup, openApp, setBubbleInfo, setPopupExpanded,
} from './native';
import { last10, prettyPhone } from './phone';

/**
 * The call popup. Rendered by CallPopupActivity (native) on top of the dialer,
 * without opening the main app. Registered in index.ts as "CallPopup".
 */

const STATUSES: LeadStatus[] = ['New', 'Interested', 'Contacted', 'Not Interested', 'Pending'];

const STATUS_STYLE: Record<string, { bar: string; fg: string; bg: string }> = {
  New:              { bar: '#64748B', fg: '#FFFFFF', bg: '#64748B' },
  Interested:       { bar: '#6366F1', fg: '#FFFFFF', bg: '#6366F1' },
  Contacted:        { bar: '#0EA5E9', fg: '#FFFFFF', bg: '#0EA5E9' },
  'Not Interested': { bar: '#EF4444', fg: '#FFFFFF', bg: '#EF4444' },
  Pending:          { bar: '#D97706', fg: '#FFFFFF', bg: '#D97706' },
};

const FIELD_ICONS: Record<string, string> = {
  phone: 'call-outline',
  secondaryPhone: 'call-outline',
  email: 'mail-outline',
  city: 'location-outline',
  source: 'globe-outline',
  car: 'car-outline',
  campaign: 'megaphone-outline',
};

const DEFAULT_LABELS: Record<string, string> = {
  phone: 'Phone',
  secondaryPhone: 'Alt. phone',
  email: 'Email',
  city: 'City',
  source: 'Source',
  car: 'Car',
  campaign: 'Campaign',
};

// Fields the "update lead info" API accepts (same as the Edit Lead screen).
const EDITABLE_DEFAULT = new Set(['phone', 'email', 'city', 'campaign']);

function getFieldValue(lead: Lead, key: string): string | null {
  switch (key) {
    case 'phone':          return lead.phone || null;
    case 'secondaryPhone': return lead.secondaryPhone || null;
    case 'email':          return lead.email || null;
    case 'city':           return lead.city || null;
    case 'source':         return lead.source || null;
    case 'car':            return lead.car ? String(lead.car) : null;
    case 'campaign':       return lead.campaign || null;
    default: {
      const cf = lead.customFields as Record<string, any> | undefined;
      const val = cf && typeof cf === 'object' ? cf[key] : undefined;
      if (val == null || val === '') return null;
      return Array.isArray(val) ? val.join(', ') : String(val);
    }
  }
}

const isEditableField = (lead: Lead, f: LeadCardField) => {
  if (!f.isCustom) return EDITABLE_DEFAULT.has(f.key);
  const v = (lead.customFields as Record<string, any> | undefined)?.[f.key];
  return v == null || typeof v === 'string' || typeof v === 'number';
};

// Endpoint used to create a lead from an unknown caller (same body as the Add Lead screen).
// If your Add Lead screen posts somewhere else, change it here.
const CREATE_LEAD_URL = '/leads';

const BLANK_LEAD = { name: '', phone: '', status: 'New', customFields: {} } as unknown as Lead;

type Msg = { kind: 'ok' | 'err'; text: string } | null;

export default function CallPopupRoot(props: { phone?: string }) {
  const { width, height } = useWindowDimensions();
  const [themeReady, setThemeReady] = useState(false);
  const [number, setNumber] = useState<string>(props.phone || '');
  const [result, setResult] = useState<LookupResult | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [idx, setIdx] = useState(0);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [note, setNote] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const settingsFields = useLeadCardSettingsStore((s) => s.fields);
  const fetchSettings = useLeadCardSettingsStore((s) => s.fetchSettings);

  // The main app's ThemeProvider is not running here, so load + apply the saved theme.
  useEffect(() => {
    (async () => {
      try {
        await useThemeStore.getState().loadTheme();
        applyTheme(useThemeStore.getState().theme);
      } finally {
        setThemeReady(true);
      }
    })();
  }, []);

  // Number: from launch props, or ask the native side.
  useEffect(() => {
    (async () => {
      const n = props.phone || (await getPopupNumber()) || '';
      setNumber(n);
    })();
  }, [props.phone]);

  // Look the number up + load the lead-card layout (which fields to show).
  useEffect(() => {
    if (!number) return;
    let alive = true;
    fetchSettings().catch(() => {});
    findLeadsByNumber(number).then((r) => {
      if (!alive) return;
      setResult(r);
      if (r.kind === 'found') setLeads(r.leads);
    });
    return () => { alive = false; };
  }, [number, fetchSettings]);

  const cardFields: LeadCardField[] = useMemo(() => {
    const list = settingsFields.length
      ? [...settingsFields]
      : DEFAULT_FIELD_KEYS.map((key, i) => ({
          key, label: DEFAULT_LABELS[key] || key, enabled: true, order: i, isCustom: false,
        }));
    return list.filter((f) => f.enabled).sort((a, b) => a.order - b.order);
  }, [settingsFields]);

  const s = useMemo(() => makeStyles(), [themeReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const lead: Lead | undefined = leads[idx];

  const flash = useCallback((m: Msg) => {
    setMsg(m);
    if (m) setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 3000);
  }, []);

  const patchLocal = useCallback((id: string, patch: Partial<Lead>) => {
    setLeads((prev) => {
      const next = prev.map((l) => (l._id === id ? { ...l, ...patch } : l));
      cacheLeads(last10(number), next);
      return next;
    });
  }, [number]);

  const errText = (e: any, fallback: string) =>
    e?.response?.data?.message || (e?.response ? fallback : 'No internet connection');

  // ── actions ────────────────────────────────────────────────────────────────
  const changeStatus = async (status: LeadStatus) => {
    if (!lead || statusSaving || lead.status === status) return;
    setStatusSaving(true);
    try {
      await axiosInstance.patch(`/leads/${lead._id}/status`, { status });
      patchLocal(lead._id, { status });
      flash({ kind: 'ok', text: `Status: ${status}` });
    } catch (e: any) {
      flash({ kind: 'err', text: errText(e, 'Could not update status') });
    } finally {
      setStatusSaving(false);
    }
  };

  const saveNote = async () => {
    const text = note.trim();
    if (!lead || !text || noteSaving) return;
    setNoteSaving(true);
    try {
      await axiosInstance.patch(`/leads/${lead._id}/note`, { note: text });
      setNote('');
      flash({ kind: 'ok', text: 'Note saved' });
    } catch (e: any) {
      flash({ kind: 'err', text: errText(e, 'Could not save note') });
    } finally {
      setNoteSaving(false);
    }
  };

  const startEdit = () => {
    // Known lead -> edit it. Unknown number -> blank form with the caller's number filled in.
    const base: Lead = lead ?? BLANK_LEAD;
    const d: Record<string, string> = { name: base.name || '' };
    for (const f of cardFields) {
      if (isEditableField(base, f)) d[f.key] = getFieldValue(base, f.key) || '';
    }
    // keep phone editable even if it is switched off in the card settings
    if (d.phone === undefined) d.phone = base.phone || '';
    if (!lead) d.phone = last10(number);
    setDraft(d);
    setPopupExpanded(true);
    setEditing(true);
  };

  const saveEdit = async () => {
    if (saving) return;
    const base: Lead = lead ?? BLANK_LEAD;
    const name = (draft.name || '').trim();
    const cleanPhone = (draft.phone || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    if (!name || !cleanPhone) return flash({ kind: 'err', text: 'Name and phone are required' });
    if (!/^\d{10}$/.test(cleanPhone)) return flash({ kind: 'err', text: 'Phone must be exactly 10 digits' });

    const customFields: Record<string, any> = { ...(base.customFields || {}) };
    for (const f of cardFields) {
      if (!f.isCustom || draft[f.key] === undefined) continue;
      const original = customFields[f.key];
      const v = draft[f.key];
      customFields[f.key] =
        typeof original === 'number' && v.trim() !== '' && !isNaN(Number(v)) ? Number(v) : v;
    }

    const body = {
      name,
      phone: cleanPhone,
      email: (draft.email ?? base.email ?? '').trim(),
      city: (draft.city ?? base.city ?? '').trim(),
      campaign: (draft.campaign ?? base.campaign ?? '').trim(),
      customFields,
    };

    setSaving(true);
    try {
      if (lead) {
        await axiosInstance.patch(`/leads/${lead._id}/info`, body);
        patchLocal(lead._id, {
          name, phone: cleanPhone, email: body.email, city: body.city,
          campaign: body.campaign, customFields,
        });
        flash({ kind: 'ok', text: 'Lead updated' });
      } else {
        // unknown caller -> create a brand new lead
        await axiosInstance.post(CREATE_LEAD_URL, { ...body, status: 'New' });
        // reload from the server so we get the real _id (status / note work right away)
        const r = await findLeadsByNumber(number);
        if (r.kind === 'found') {
          setLeads(r.leads);
          setIdx(0);
        }
        setResult(r.kind === 'found' ? r : { kind: 'found', leads: [] });
        flash({ kind: 'ok', text: 'Lead added' });
      }
      setEditing(false);
      setPopupExpanded(false);
    } catch (e: any) {
      flash({
        kind: 'err',
        text: e?.response?.status === 409
          ? (e.response.data?.message || 'This phone number already exists')
          : errText(e, lead ? 'Could not update lead' : 'Could not add lead'),
      });
    } finally {
      setSaving(false);
    }
  };

  // ── render pieces ──────────────────────────────────────────────────────────
  const st = lead ? (STATUS_STYLE[lead.status] ?? { bar: colors.primary, fg: colors.primary, bg: colors.primaryLight }) : null;
  const barColor = st ? st.bar : colors.primary;
  const phoneText = number ? prettyPhone(number) : 'Incoming call';

  // compact "list card" view (same look as the leads list)
  const renderCompactInfo = () => {
    if (!lead) return null;
    return (
      <View style={s.leadInfo}>
        <Text style={s.leadName} numberOfLines={1}>{lead.name || 'Lead'}</Text>
        {cardFields.map((f) => {
          const value = getFieldValue(lead, f.key);
          if (!value) return null;
          const isPhone = f.key === 'phone' || f.key === 'secondaryPhone';
          return (
            <View key={f.key} style={s.fieldRow}>
              <Ionicons
                name={(FIELD_ICONS[f.key] || 'ellipse-outline') as any}
                size={14}
                color={colors.textSecondary}
                style={s.fieldIcon}
              />
              <Text style={[s.fieldValue, f.isCustom && s.customFieldValue]} numberOfLines={1}>
                {isPhone ? prettyPhone(value) : f.isCustom ? `${f.label}: ${value}` : value}
              </Text>
            </View>
          );
        })}
      </View>
    );
  };

  const renderStatusBlock = () => (
    <>
      <Text style={s.sectionLabel}>Status</Text>
      <View style={s.chips}>
        {STATUSES.map((status) => {
          const on = lead?.status === status;
          const c = STATUS_STYLE[status];
          return (
            <Pressable
              key={status}
              onPress={() => changeStatus(status)}
              disabled={statusSaving}
              style={[s.chip, on && { backgroundColor: c.bg, borderColor: c.bar }]}
            >
              <Text style={[s.chipText, on && { color: c.fg, fontWeight: typography.bold }]}>{status}</Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );

  const renderNoteBlock = () => (
    <>
      <Text style={s.sectionLabel}>Add note</Text>
      <View style={s.noteRow}>
        <TextInput
          style={[s.input, { flex: 1, minHeight: 44, maxHeight: 96 }]}
          value={note}
          onChangeText={setNote}
          placeholder="Write a note…"
          placeholderTextColor={colors.textLight}
          multiline
        />
        <Pressable
          onPress={saveNote}
          disabled={!note.trim() || noteSaving}
          style={[s.noteBtn, (!note.trim() || noteSaving) && s.dim]}
          accessibilityLabel="Save note"
        >
          {noteSaving
            ? <ActivityIndicator size="small" color="#fff" />
            : <Ionicons name="send" size={18} color="#fff" />}
        </Pressable>
      </View>
    </>
  );

  const renderEditForm = () => {
    const base: Lead = lead ?? BLANK_LEAD;
    return (
      <>
        <View style={s.fieldBlock}>
          <Text style={s.fieldLabel}>Name</Text>
          <TextInput
            style={s.input}
            value={draft.name}
            onChangeText={(t) => setDraft((d) => ({ ...d, name: t }))}
            placeholder="Full name"
            placeholderTextColor={colors.textLight}
          />
        </View>

        {cardFields.map((f) => {
          if (!isEditableField(base, f)) return null;
          const label = f.isCustom ? f.label : DEFAULT_LABELS[f.key] || f.label;
          return (
            <View key={f.key} style={s.fieldBlock}>
              <Text style={s.fieldLabel}>{label}</Text>
              <TextInput
                style={s.input}
                value={draft[f.key] ?? ''}
                onChangeText={(t) => setDraft((d) => ({ ...d, [f.key]: t }))}
                keyboardType={f.key === 'phone' ? 'phone-pad' : f.key === 'email' ? 'email-address' : 'default'}
                autoCapitalize={f.key === 'email' ? 'none' : 'sentences'}
                placeholder={label}
                placeholderTextColor={colors.textLight}
              />
            </View>
          );
        })}

        {/* status / note need an existing lead */}
        {lead && renderStatusBlock()}
        {lead && renderNoteBlock()}
      </>
    );
  };

  const renderMessage = () =>
    !!msg && (
      <View style={[s.msg, msg.kind === 'ok' ? s.msgOk : s.msgErr]}>
        <Text style={s.msgText}>{msg.text}</Text>
      </View>
    );

  const IconBtn = ({
    icon, onPress, label, solid, disabled,
  }: { icon: string; onPress: () => void; label: string; solid?: boolean; disabled?: boolean }) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [s.actionBtn, solid && s.actionSolid, disabled && s.dim, pressed && s.pressed]}
    >
      <Ionicons name={icon as any} size={20} color={solid ? '#fff' : colors.primary} />
    </Pressable>
  );

  // card -> native floating bubble (stays on top of every app until its X is pressed)
  const minimize = () => { setEditing(false); setPopupExpanded(false); minimizePopup(); };

  // what the native bubble should show
  useEffect(() => {
    setBubbleInfo(lead ? (lead.name || '?').charAt(0).toUpperCase() : '📞', barColor);
  }, [lead, barColor]);

  const ready = themeReady && !!result;
  const hasLead = ready && result!.kind === 'found' && !!lead;
  // unknown caller (or login ok but no lead yet) -> can add a new lead
  const canAdd = ready && !hasLead && result!.kind !== 'login';

  // ── edit mode: big form (edit existing lead, or add a new one) ────────────
  if (editing && (hasLead || canAdd)) {
    return (
      <View style={[s.root, s.dimBg]}>
        <KeyboardAvoidingView behavior="padding" style={s.centerWrap} pointerEvents="box-none">
          <View style={[s.formCard, { maxHeight: Math.round(height * 0.88) }]}>
            <View style={[s.topBar, { backgroundColor: barColor }]} />
            <View style={s.formHeader}>
              <View style={s.avatarSm}>
                <Text style={s.avatarTextSm}>
                  {lead ? (lead.name || '?').charAt(0).toUpperCase() : '+'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.formTitle} numberOfLines={1}>{lead ? 'Edit lead' : 'Add lead'}</Text>
                <Text style={s.pillSub} numberOfLines={1}>{phoneText}</Text>
              </View>
              {st && lead && (
                <View style={[s.statusBadge, { backgroundColor: st.bg }]}>
                  <Text style={[s.statusText, { color: st.fg }]} numberOfLines={1}>{lead.status}</Text>
                </View>
              )}
            </View>

            {renderMessage()}

            <ScrollView
              style={s.scroll}
              contentContainerStyle={s.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {renderEditForm()}
            </ScrollView>

            <View style={s.formFooter}>
              <IconBtn icon="close" label="Cancel" onPress={() => { setEditing(false); setPopupExpanded(false); }} disabled={saving} />
              <Pressable
                onPress={saveEdit}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Save"
                style={({ pressed }) => [s.actionBtn, s.actionSolid, s.saveBtn, pressed && s.pressed]}
              >
                {saving
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <Ionicons name="checkmark" size={22} color="#fff" />}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    );
  }

  // ── default: compact card, same style as the leads list ───────────────────
  return (
    <View style={s.root} pointerEvents="box-none">
      {/* tap outside the card = become a bubble (only the bubble's X closes everything) */}
      <Pressable style={StyleSheet.absoluteFill} onPress={minimize} />

      <View style={s.topWrap} pointerEvents="box-none">
        <View style={s.leadCard}>
          <View style={[s.colorBar, { backgroundColor: barColor }]} />

          <View style={s.body}>
            {!ready ? (
              <View style={s.center}>
                <ActivityIndicator color={colors.primary} />
                <Text style={s.muted}>Checking number…</Text>
              </View>
            ) : result!.kind === 'login' ? (
              <View style={s.center}>
                <Ionicons name="lock-closed-outline" size={26} color={colors.textLight} />
                <Text style={s.emptyTitle}>Login required</Text>
                <Text style={s.muted}>Open the app and log in to see lead details here.</Text>
              </View>
            ) : !hasLead ? (
              <View style={s.main}>
                <View style={s.avatarCircle}>
                  <Ionicons name="call" size={20} color={colors.primary} />
                </View>
                <View style={s.leadInfo}>
                  <Text style={s.leadName} numberOfLines={1}>Unknown number</Text>
                  <View style={s.fieldRow}>
                    <Ionicons name="call-outline" size={14} color={colors.textSecondary} style={s.fieldIcon} />
                    <Text style={s.fieldValue} numberOfLines={1}>{phoneText}</Text>
                  </View>
                  <Text style={s.muted2}>This number is not in your leads. Tap + to add it.</Text>
                </View>
              </View>
            ) : (
              <ScrollView
                style={{ maxHeight: Math.round(height * 0.5), flexGrow: 0 }}
                showsVerticalScrollIndicator={false}
              >
                <View style={s.main}>
                  <View style={s.avatarCircle}>
                    <Text style={s.avatarText}>{(lead!.name || '?').charAt(0).toUpperCase()}</Text>
                  </View>
                  {renderCompactInfo()}
                  {st && (
                    <View style={[s.statusBadge, { backgroundColor: st.bg }]}>
                      <Text style={[s.statusText, { color: st.fg }]} numberOfLines={1}>{lead!.status}</Text>
                    </View>
                  )}
                </View>
              </ScrollView>
            )}

            {renderMessage()}

            {/* footer: meta left, icon-only actions right */}
            <View style={s.footer}>
              <View style={s.footerLeft}>
                {leads.length > 1 && (
                  <View style={s.pagerRow}>
                    <Pressable
                      disabled={idx === 0}
                      onPress={() => setIdx(idx - 1)}
                      hitSlop={10}
                      style={[s.pagerBtn, idx === 0 && s.dim]}
                    >
                      <Ionicons name="chevron-back" size={14} color={colors.primary} />
                    </Pressable>
                    <Text style={s.chipText}>{idx + 1}/{leads.length}</Text>
                    <Pressable
                      disabled={idx === leads.length - 1}
                      onPress={() => setIdx(idx + 1)}
                      hitSlop={10}
                      style={[s.pagerBtn, idx === leads.length - 1 && s.dim]}
                    >
                      <Ionicons name="chevron-forward" size={14} color={colors.primary} />
                    </Pressable>
                  </View>
                )}
                {result?.kind === 'found' && result.offline ? (
                  <View style={s.chip2}>
                    <Ionicons name="cloud-offline-outline" size={14} color={colors.textSecondary} />
                    <Text style={s.chipText}>Saved data</Text>
                  </View>
                ) : null}
              </View>

              <View style={s.actions}>
                {hasLead && <IconBtn icon="create-outline" label="Edit" onPress={startEdit} />}
                {canAdd && <IconBtn icon="person-add-outline" label="Add lead" onPress={startEdit} />}
                <IconBtn icon="open-outline" label="Open app" onPress={() => openApp()} solid />
                <IconBtn icon="remove" label="Minimize" onPress={minimize} />
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

function makeStyles() {
  const TARGET = 44;
  return StyleSheet.create({
    // no full-screen dim: the card only takes the space it needs
    root: { flex: 1, backgroundColor: 'transparent' },
    dimBg: { backgroundColor: 'rgba(0,0,0,0.4)' },
    topWrap: { paddingHorizontal: 12, paddingTop: 36 },
    centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },

    // ── compact card (mirrors DynamicLeadCard) ──
    leadCard: {
      backgroundColor: colors.white,
      borderRadius: 16,
      flexDirection: 'row',
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.border,
      elevation: 8,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.15,
      shadowRadius: 6,
    },
    colorBar: { width: 4 },
    body: { flex: 1 },

    main: {
      flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md,
      padding: spacing.md, paddingBottom: spacing.sm,
    },
    avatarCircle: {
      width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryLight,
      justifyContent: 'center', alignItems: 'center', flexShrink: 0,
    },
    avatarText: { fontSize: typography.md, fontWeight: typography.bold, color: colors.primary },
    leadInfo: { flex: 1, gap: 4 },
    leadName: { fontSize: typography.base, fontWeight: typography.semiBold, color: colors.textPrimary },
    fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    fieldIcon: { width: 16, textAlign: 'center' },
    fieldValue: { flex: 1, fontSize: typography.sm, color: colors.textSecondary },
    customFieldValue: { color: colors.textPrimary },
    statusBadge: {
      paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: 999,
      flexShrink: 0, maxWidth: 110,
    },
    statusText: { fontSize: typography.xs, fontWeight: typography.semiBold },

    footer: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      gap: spacing.sm, marginHorizontal: spacing.md,
      paddingTop: spacing.xs, paddingBottom: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
    },
    footerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
    pagerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    pagerBtn: {
      width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primaryLight,
      alignItems: 'center', justifyContent: 'center',
    },
    chip2: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    chipText: { fontSize: typography.xs, color: colors.textSecondary },

    actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    actionBtn: {
      width: TARGET, height: TARGET, borderRadius: 12, backgroundColor: colors.primaryLight,
      alignItems: 'center', justifyContent: 'center',
    },
    actionSolid: { backgroundColor: colors.primary },
    saveBtn: { flex: 1, width: undefined },
    pressed: { opacity: 0.7 },
    dim: { opacity: 0.4 },

    center: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.lg, paddingHorizontal: spacing.md, gap: 6 },
    emptyTitle: { fontSize: typography.base, fontWeight: typography.bold, color: colors.textPrimary },
    muted: { fontSize: typography.sm, color: colors.textSecondary, textAlign: 'center' },
    muted2: { fontSize: typography.xs, color: colors.textSecondary, marginTop: 2 },

    msg: { marginHorizontal: spacing.md, marginBottom: spacing.sm, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
    msgOk: { backgroundColor: '#D1FAE5' },
    msgErr: { backgroundColor: '#FEE2E2' },
    msgText: { fontSize: typography.sm, color: '#1F2937', fontWeight: typography.medium },

    // ── edit form (bigger) ──
    formCard: {
      width: '100%', maxWidth: 440, backgroundColor: colors.white, borderRadius: 20,
      overflow: 'hidden', borderWidth: 1, borderColor: colors.border, elevation: 12,
    },
    topBar: { height: 5 },
    formHeader: {
      flexDirection: 'row', alignItems: 'center', gap: spacing.md,
      paddingHorizontal: spacing.base, paddingVertical: spacing.md,
    },
    formTitle: { fontSize: typography.md, fontWeight: typography.bold, color: colors.textPrimary },
    scroll: { flexGrow: 0 },
    scrollContent: { paddingHorizontal: spacing.base, paddingBottom: spacing.base, gap: 10 },
    fieldBlock: { gap: 4 },
    fieldLabel: { fontSize: typography.xs, color: colors.textSecondary },
    input: {
      borderWidth: 1, borderColor: colors.border, borderRadius: 10,
      paddingHorizontal: 12, paddingVertical: 8,
      fontSize: typography.base, color: colors.textPrimary, backgroundColor: colors.background,
    },
    sectionLabel: {
      fontSize: typography.xs, fontWeight: typography.semiBold, color: colors.textSecondary,
      textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 4,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999,
      borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white,
    },
    noteRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
    noteBtn: {
      width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primary,
      alignItems: 'center', justifyContent: 'center',
    },
    formFooter: {
      flexDirection: 'row', gap: 10, padding: spacing.base,
      borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
    },
  });
}
