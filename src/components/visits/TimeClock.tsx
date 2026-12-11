import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { vc } from '../../constants/visitTheme';
import { parseVisitorTime } from '../../utils/visitUtils';

/**
 * Tap-based time picker (replaces the analog clock): big readout + AM/PM switch,
 * 12-hour grid, 5-minute grid. Same props as before: value "10:30 AM" | null, onChange("10:30 AM").
 */
const HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const pad = (n: number) => String(n).padStart(2, '0');

type Props = { value: string | null; onChange: (t: string) => void };

export default function TimeClock({ value, onChange }: Props) {
  const [hour, setHour] = React.useState<number | null>(null);
  const [min, setMin] = React.useState<number | null>(null);
  const [period, setPeriod] = React.useState<'AM' | 'PM'>('AM');

  // keep in sync when a quick-pick chip (or parent) changes the value
  React.useEffect(() => {
    const t = value ? parseVisitorTime(value) : null;
    if (!t) return;
    setHour(t.h % 12 === 0 ? 12 : t.h % 12);
    setMin(t.min);
    setPeriod(t.h >= 12 ? 'PM' : 'AM');
  }, [value]);

  const emit = (h: number | null, m: number | null, p: 'AM' | 'PM') => {
    if (h === null) return;
    onChange(`${h}:${pad(m ?? 0)} ${p}`);
  };

  const pickHour = (h: number) => { setHour(h); if (min === null) setMin(0); emit(h, min ?? 0, period); };
  const pickMin = (m: number) => { setMin(m); emit(hour ?? 12, m, period); if (hour === null) setHour(12); };
  const pickPeriod = (p: 'AM' | 'PM') => { setPeriod(p); emit(hour, min, p); };

  const Cell = ({ label, on, onPress, a11y }: { label: string; on: boolean; onPress: () => void; a11y: string }) => (
    <TouchableOpacity
      style={[s.cell, on && s.cellOn]}
      onPress={onPress}
      activeOpacity={0.6}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected: on }}
    >
      <Text style={[s.cellText, on && s.cellTextOn]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={s.card}>
      <View style={s.readout} accessibilityLiveRegion="polite">
        <Ionicons name="time-outline" size={22} color={vc.infoText} accessibilityElementsHidden importantForAccessibility="no" />
        <Text style={[s.big, hour === null && s.bigEmpty]}>
          {hour === null ? '--:--' : `${hour}:${pad(min ?? 0)}`}
        </Text>
        <View style={s.seg}>
          {(['AM', 'PM'] as const).map((p) => (
            <TouchableOpacity
              key={p}
              style={[s.segBtn, period === p && s.segOn]}
              onPress={() => pickPeriod(p)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={p === 'AM' ? 'Morning' : 'Afternoon or evening'}
              accessibilityState={{ selected: period === p }}
            >
              <Text style={[s.segText, period === p && s.segTextOn]}>{p}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <Text style={s.label}>Hour</Text>
      <View style={s.grid}>
        {HOURS.map((h) => (
          <Cell key={h} label={String(h)} on={hour === h} onPress={() => pickHour(h)} a11y={`${h} o'clock`} />
        ))}
      </View>

      <Text style={s.label}>Minutes</Text>
      <View style={s.grid}>
        {MINUTES.map((m) => (
          <Cell key={m} label={pad(m)} on={min === m} onPress={() => pickMin(m)} a11y={`${m} minutes`} />
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: spacing.base },
  readout: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: vc.infoBg, borderRadius: 16, paddingVertical: spacing.md, paddingHorizontal: spacing.base,
    marginBottom: spacing.base,
  },
  big: { flex: 1, fontSize: 34, fontWeight: typography.bold, color: vc.infoText, letterSpacing: 1 },
  bigEmpty: { opacity: 0.45 },
  seg: { flexDirection: 'row', backgroundColor: colors.white, borderRadius: 12, padding: 3, borderWidth: 1, borderColor: colors.border },
  segBtn: { minWidth: 48, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.primary },
  segText: { fontSize: typography.sm, fontWeight: typography.semiBold, color: colors.textSecondary },
  segTextOn: { color: colors.white },
  label: { fontSize: typography.xs, fontWeight: typography.semiBold, color: colors.textSecondary, letterSpacing: 0.5, marginBottom: spacing.sm, marginTop: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  // 6 per row: (100% - 5 gaps) / 6
  cell: {
    width: '15%', flexGrow: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.background, borderWidth: 1, borderColor: 'transparent',
  },
  cellOn: { backgroundColor: colors.primary },
  cellText: { fontSize: typography.base, fontWeight: typography.medium, color: colors.textPrimary },
  cellTextOn: { color: colors.white, fontWeight: typography.bold },
});
