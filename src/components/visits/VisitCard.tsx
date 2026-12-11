import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { vc } from '../../constants/visitTheme';
import { Visit } from '../../types/visit.types';
import { visitMoment } from '../../utils/visitUtils';

type Props = {
  visit: Visit; now: Date;
  onOpen: () => void; onComplete: () => void; onReschedule: () => void; onCancel: () => void;
};

/** "2h ago" / "in 3h" / "Yesterday" style label */
function relative(target: Date | null, now: Date): string {
  if (!target) return '';
  const diff = target.getTime() - now.getTime();
  const abs = Math.abs(diff);
  const m = Math.round(abs / 60000), h = Math.round(abs / 3600000), d = Math.round(abs / 86400000);
  const txt = m < 1 ? 'now' : m < 60 ? `${m}m` : h < 24 ? `${h}h` : `${d}d`;
  if (txt === 'now') return 'Now';
  return diff < 0 ? `${txt} ago` : `in ${txt}`;
}

const STATE = {
  awaiting:  { label: 'Needs update', icon: 'alert-circle',     bg: '#FEF3C7', fg: vc.amberText, bar: vc.amber },
  upcoming:  { label: 'Upcoming',     icon: 'calendar',         bg: vc.infoBg, fg: vc.infoText,  bar: colors.primary },
  done:      { label: 'Completed',    icon: 'checkmark-circle', bg: '#DCFCE7', fg: '#166534',    bar: vc.success },
  cancelled: { label: 'Cancelled',    icon: 'close-circle',     bg: '#FEE2E2', fg: '#991B1B',    bar: vc.danger },
} as const;

function VisitCard({ visit, now, onOpen, onComplete, onReschedule, onCancel }: Props) {
  const v: any = visit;
  const st = STATE[(v.state as keyof typeof STATE)] ?? STATE.upcoming;
  const name = v.name ?? v.leadName ?? v.customerName ?? v.fullName ?? 'Lead';
  const phone = v.phone ?? v.mobile ?? v.contactNumber;
  const when = visitMoment(visit);
  const dateText = [v.visitorDate, v.visitorTime].filter(Boolean).join(' · ');
  const note = v.visitOutcome?.reason ?? v.visitOutcome?.details ?? v.visitOutcome?.note;
  const active = v.state === 'awaiting' || v.state === 'upcoming';
  const initial = String(name).trim().charAt(0).toUpperCase() || '?';

  return (
    <View style={s.card}>
      <View style={[s.bar, { backgroundColor: st.bar }]} />
      <TouchableOpacity
        style={s.body}
        onPress={onOpen}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${st.label}${dateText ? `, ${dateText}` : ''}. Open lead`}
      >
        <View style={s.top}>
          <View style={[s.avatar, { backgroundColor: st.bg }]}>
            <Text style={[s.avatarText, { color: st.fg }]}>{initial}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.name} numberOfLines={1}>{name}</Text>
            {phone ? (
              <View style={s.metaRow}>
                <Ionicons name="call-outline" size={13} color={colors.textSecondary} accessibilityElementsHidden importantForAccessibility="no" />
                <Text style={s.meta} numberOfLines={1}>{phone}</Text>
              </View>
            ) : null}
          </View>
          <View style={[s.pill, { backgroundColor: st.bg }]}>
            <Ionicons name={st.icon as any} size={13} color={st.fg} accessibilityElementsHidden importantForAccessibility="no" />
            <Text style={[s.pillText, { color: st.fg }]}>{st.label}</Text>
          </View>
        </View>

        <View style={s.when}>
          <Ionicons name="calendar-outline" size={16} color={colors.textPrimary} accessibilityElementsHidden importantForAccessibility="no" />
          <Text style={s.whenText} numberOfLines={1}>{dateText || 'No date set'}</Text>
          {active && when ? <Text style={[s.rel, { color: st.fg }]}>{relative(when, now)}</Text> : null}
        </View>

        {!active && note ? <Text style={s.note} numberOfLines={2}>{note}</Text> : null}
      </TouchableOpacity>

      {active ? (
        <View style={s.actions}>
          <TouchableOpacity style={[s.btn, s.btnPrimary]} onPress={onComplete} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Mark visit as completed">
            <Ionicons name="checkmark" size={18} color={colors.white} />
            <Text style={s.btnPrimaryText}>Done</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.btn} onPress={onReschedule} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Reschedule visit">
            <Ionicons name="calendar-outline" size={17} color={colors.textPrimary} />
            <Text style={s.btnText}>Reschedule</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.btn, s.btnIcon]} onPress={onCancel} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Cancel visit">
            <Ionicons name="close" size={20} color={vc.danger} />
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

export default React.memo(VisitCard);

const s = StyleSheet.create({
  card: {
    backgroundColor: colors.white, borderRadius: 20, borderWidth: 1, borderColor: colors.border,
    overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  bar: { height: 4 },
  body: { padding: spacing.base, gap: spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: typography.lg, fontWeight: typography.bold },
  name: { fontSize: typography.base, fontWeight: typography.bold, color: colors.textPrimary },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  meta: { fontSize: typography.sm, color: colors.textSecondary },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  pillText: { fontSize: typography.xs, fontWeight: typography.semiBold },
  when: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.background, borderRadius: 12, paddingHorizontal: spacing.md, minHeight: 44,
  },
  whenText: { flex: 1, fontSize: typography.sm, fontWeight: typography.semiBold, color: colors.textPrimary },
  rel: { fontSize: typography.sm, fontWeight: typography.bold },
  note: { fontSize: typography.sm, color: colors.textSecondary, lineHeight: 20 },
  actions: {
    flexDirection: 'row', gap: spacing.sm, padding: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
  },
  btn: {
    flex: 1, minHeight: 44, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border,
  },
  btnPrimary: { backgroundColor: vc.success, borderColor: vc.success },
  btnPrimaryText: { fontSize: typography.sm, fontWeight: typography.semiBold, color: colors.white },
  btnText: { fontSize: typography.sm, fontWeight: typography.semiBold, color: colors.textPrimary },
  btnIcon: { flex: 0, width: 48, borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
});
