import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { typography } from '../theme/typography';
import { spacing } from '../theme/spacing';
import {
  callPopupAvailable, canDrawOverlays, hasCallPermissions, isIgnoringBatteryOptimizations,
  isPopupEnabled, openOverlaySettings, requestCallPermissions,
  requestIgnoreBatteryOptimizations, setPopupEnabled,
} from './native';

/**
 * Settings card: turn the incoming-call popup on/off and grant what Android needs.
 * Renders nothing on iOS / web / Android builds that do not include the native part,
 * so it is safe to ship through an OTA update.
 */
export default function CallPopupSetup() {
  const [enabled, setEnabled] = useState(false);
  const [perm, setPerm] = useState(false);
  const [overlay, setOverlay] = useState(false);
  const [battery, setBattery] = useState(false);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    const [e, p, o, b] = await Promise.all([
      isPopupEnabled(), hasCallPermissions(), canDrawOverlays(), isIgnoringBatteryOptimizations(),
    ]);
    setEnabled(e); setPerm(p); setOverlay(o); setBattery(b); setReady(true);
    return { p, o };
  }, []);

  useEffect(() => {
    if (!callPopupAvailable) return;
    refresh();
    // coming back from the Android settings screen
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => sub.remove();
  }, [refresh]);

  if (!callPopupAvailable) return null;

  const askNextMissing = async () => {
    const { p, o } = await refresh();
    if (!p) {
      const ok = await requestCallPermissions();
      setPerm(ok);
      if (!ok) return;
    }
    if (!o) openOverlaySettings();
  };

  const toggle = async (value: boolean) => {
    setPopupEnabled(value);
    setEnabled(value);
    if (value) await askNextMissing();
  };

  const allGood = perm && overlay;

  return (
    <View style={s.card}>
      <View style={s.head}>
        <View style={s.icon}><Ionicons name="call" size={20} color={colors.primary} /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Caller popup</Text>
          <Text style={s.sub}>Show lead details when a lead calls you, even if the app is closed.</Text>
        </View>
        {ready
          ? <Switch
              value={enabled}
              onValueChange={toggle}
              trackColor={{ true: colors.primary, false: colors.border }}
              thumbColor="#fff"
            />
          : <ActivityIndicator color={colors.primary} />}
      </View>

      {enabled && (
        <View style={s.list}>
          <Row ok={perm} label="Phone & call log access" action="Allow" onPress={async () => { setPerm(await requestCallPermissions()); }} />
          <Row ok={overlay} label="Display over other apps" action="Open" onPress={openOverlaySettings} />
          <Row ok={battery} label="No battery restriction (recommended)" action="Allow" onPress={requestIgnoreBatteryOptimizations} />
          {!allGood && (
            <Text style={s.warn}>The popup will not appear until the first two are allowed.</Text>
          )}
        </View>
      )}
    </View>
  );
}

function Row({ ok, label, action, onPress }: { ok: boolean; label: string; action: string; onPress: () => void }) {
  return (
    <View style={s.row}>
      <Ionicons
        name={ok ? 'checkmark-circle' : 'alert-circle-outline'}
        size={20}
        color={ok ? colors.success : colors.warning}
      />
      <Text style={s.rowText}>{label}</Text>
      {!ok && (
        <Pressable onPress={onPress} style={s.rowBtn}>
          <Text style={s.rowBtnText}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: colors.white, borderRadius: 14, borderWidth: 1, borderColor: colors.border,
    padding: spacing.base, marginHorizontal: spacing.base, marginBottom: spacing.base,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  title: { fontSize: typography.base, fontWeight: typography.semiBold, color: colors.textPrimary },
  sub: { fontSize: typography.xs, color: colors.textSecondary, marginTop: 2 },
  list: { marginTop: spacing.md, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowText: { flex: 1, fontSize: typography.sm, color: colors.textPrimary },
  rowBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.primaryLight },
  rowBtnText: { fontSize: typography.xs, fontWeight: typography.semiBold, color: colors.primary },
  warn: { fontSize: typography.xs, color: colors.warning },
});
