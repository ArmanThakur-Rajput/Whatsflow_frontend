import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import axiosInstance from '../../api/axiosInstance';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { vc } from '../../constants/visitTheme';
import { TIME_SLOTS } from '../../constants/visitOutcomes';
import { Visit } from '../../types/visit.types';
import { apiError, parseVisitorTime, startOfToday, toVisitorDate } from '../../utils/visitUtils';
import {
  FormHeader, LeadSummary, FieldLabel, ChipGroup, HintBanner, FooterButton, formStyles as f,
} from '../../components/visits/VisitFormParts';
import TimeClock from '../../components/visits/TimeClock';

const RESCHEDULE_OPTIONS = [
  { key: 'customer_request', label: 'Customer asked for another time', hint: 'Customer will be notified of the new slot.' },
  { key: 'customer_busy', label: 'Customer is busy / at work', hint: 'Pick a time outside their working hours.' },
  { key: 'family', label: 'Family member not available', hint: 'Choose a slot when everyone can attend.' },
  { key: 'travelling', label: 'Customer is travelling / out of town', hint: 'Pick a date after they are back.' },
  { key: 'unwell', label: 'Customer unwell / emergency', hint: 'Give them a few days before the next visit.' },
  { key: 'weather', label: 'Rain / weather / traffic', hint: 'Choose a day with a clearer forecast.' },
  { key: 'finance', label: 'Waiting for loan / finance approval', hint: 'Pick a date after the approval is expected.' },
  { key: 'running_late', label: 'Customer running late', hint: 'Move it a few hours later today, or to another day.' },
  { key: 'team', label: 'Our executive / site not available', hint: 'Confirm the new slot with the team first.' },
  { key: 'not_confirmed', label: 'Customer did not confirm', hint: 'Re-confirm by call before the new time.' },
  { key: 'other', label: 'Other', hint: 'Mention the details in the lead notes.' },
];

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW = [
  { short: 'S', full: 'Sunday' }, { short: 'M', full: 'Monday' }, { short: 'T', full: 'Tuesday' },
  { short: 'W', full: 'Wednesday' }, { short: 'T', full: 'Thursday' }, { short: 'F', full: 'Friday' },
  { short: 'S', full: 'Saturday' },
];

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** a slot is unavailable if it is already in the past (only matters when the picked day is today) */
function slotPassed(date: Date, slot: string): boolean {
  const t = parseVisitorTime(slot);
  if (!t) return false;
  const at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), t.h, t.min);
  return at.getTime() <= Date.now();
}

export default function VisitRescheduleScreen() {
  const navigation = useNavigation<any>();
  const { visit } = useRoute<any>().params as { visit: Visit };
  const today = React.useMemo(() => startOfToday(), []);

  const [reason, setReason] = React.useState<string | null>(null);
  const [date, setDate] = React.useState<Date | null>(null);
  const [time, setTime] = React.useState<string | null>(null);
  const [viewMonth, setViewMonth] = React.useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [saving, setSaving] = React.useState(false);

  const selected = RESCHEDULE_OPTIONS.find((o) => o.key === reason);

  // Month grid: leading blanks + days
  const cells = React.useMemo(() => {
    const y = viewMonth.getFullYear(), m = viewMonth.getMonth();
    const lead = new Date(y, m, 1).getDay();
    const days = new Date(y, m + 1, 0).getDate();
    const out: (Date | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= days; d++) out.push(new Date(y, m, d));
    return out;
  }, [viewMonth]);

  const canGoPrev =
    viewMonth.getFullYear() > today.getFullYear() ||
    (viewMonth.getFullYear() === today.getFullYear() && viewMonth.getMonth() > today.getMonth());
  const quickDates = React.useMemo(() => {
    const add = (n: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);
    const fmt = (d: Date) => `${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)}`;
    return [
      { label: 'Today', d: add(0) }, { label: 'Tomorrow', d: add(1) }, { label: 'In a week', d: add(7) },
    ].map((q) => ({ ...q, sub: fmt(q.d) }));
  }, [today]);
  const pickDate = (d: Date) => { setDate(d); setViewMonth(new Date(d.getFullYear(), d.getMonth(), 1)); };
  const shiftMonth = (n: number) => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + n, 1));

  // any time can be built from the clock — a time that already passed today is not allowed
  const timePassed = !!date && !!time && slotPassed(date, time);
  const ready = !!reason && !!date && !!time && !timePassed;

  const missing = [!reason && 'reason', !date && 'date', !time && 'time'].filter(Boolean) as string[];
  const confirmLabel = ready
    ? `Confirm · ${toVisitorDate(date!)} · ${time}`
    : timePassed
      ? 'Pick a later time'
      : `Select ${missing.join(', ').replace(/, ([^,]*)$/, ' and $1')}`;

  const submit = async () => {
    if (!ready || saving) return;
    setSaving(true);
    try {
      await axiosInstance.patch(`/visitors/${visit._id}/outcome`, {
        action: 'rescheduled',
        visitorDate: toVisitorDate(date!),   // "21 Aug 2026"
        visitorTime: time,                   // "10:30 AM"
        note: (selected as any)?.label ?? reason ?? '',
      });
      Toast.show({ type: 'success', text1: 'Visit rescheduled', text2: `${toVisitorDate(date!)} · ${time}` });
      navigation.goBack();
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Could not reschedule', text2: apiError(err, 'Please try again') });
      if (err?.response?.status === 409) navigation.goBack();
    } finally {
      setSaving(false);
    }
  };

  const pt = time ? parseVisitorTime(time) : null;

  return (
    <SafeAreaView style={f.screen} edges={['top', 'bottom']}>
      <FormHeader title="Reschedule visit" subtitle="Pick a new date and time" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={f.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <LeadSummary visit={visit} />

        <FieldLabel>Why is it being moved? (required)</FieldLabel>
        <View pointerEvents={saving ? 'none' : 'auto'}>
          <ChipGroup options={RESCHEDULE_OPTIONS} value={reason} onChange={setReason} />
        </View>
        {selected ? <HintBanner text={selected.hint} /> : null}

        <FieldLabel>New date</FieldLabel>
        <View style={s.quickDates}>
          {quickDates.map((q) => {
            const on = !!date && sameDay(date, q.d);
            return (
              <TouchableOpacity
                key={q.label}
                style={[s.slot, s.quickDate, on && s.slotOn]}
                onPress={() => pickDate(q.d)}
                activeOpacity={0.6}
                accessibilityRole="button"
                accessibilityLabel={`${q.label}, ${toVisitorDate(q.d)}`}
                accessibilityState={{ selected: on }}
              >
                <Text style={[s.slotText, on && s.slotTextOn]}>{q.label}</Text>
                <Text style={[s.quickSub, on && s.slotTextOn]}>{q.sub}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={s.calendar}>
          <View style={s.calTop}>
            <Text style={s.calTitle} accessibilityRole="header" accessibilityLiveRegion="polite">
              {`${MONTH_NAMES[viewMonth.getMonth()]} ${viewMonth.getFullYear()}`}
            </Text>
            <View style={s.calNav}>
              <TouchableOpacity
                style={s.navBtn}
                onPress={() => shiftMonth(-1)}
                disabled={!canGoPrev}
                activeOpacity={0.6}
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                accessibilityState={{ disabled: !canGoPrev }}
              >
                <Ionicons name="chevron-back" size={22} color={canGoPrev ? colors.textPrimary : vc.disabled} />
              </TouchableOpacity>
              <TouchableOpacity
                style={s.navBtn}
                onPress={() => shiftMonth(1)}
                activeOpacity={0.6}
                accessibilityRole="button"
                accessibilityLabel="Next month"
              >
                <Ionicons name="chevron-forward" size={22} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={s.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {DOW.map((d, i) => <Text key={i} style={s.dow}>{d.short}</Text>)}
          </View>
          <View style={s.grid}>
            {cells.map((d, i) => {
              if (!d) return <View key={`b${i}`} style={s.cell} />;
              const past = d.getTime() < today.getTime();
              const on = !!date && sameDay(d, date);
              const isToday = sameDay(d, today);
              return (
                <TouchableOpacity
                  key={d.getDate()}
                  style={s.cell}
                  disabled={past}
                  activeOpacity={0.6}
                  onPress={() => setDate(d)}
                  accessibilityRole="button"
                  accessibilityLabel={`${DOW[d.getDay()].full}, ${toVisitorDate(d)}${isToday ? ', today' : ''}${past ? ', unavailable' : ''}`}
                  accessibilityState={{ selected: on, disabled: past }}
                >
                  <View style={[s.dayDot, isToday && !on && s.dayToday, on && s.dayDotOn]}>
                    <Text style={[s.dayText, past && s.dayPast, isToday && !on && s.dayTodayText, on && s.dayTextOn]}>
                      {d.getDate()}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={s.calNote}>Past dates are not available</Text>
        </View>

        <FieldLabel>New time</FieldLabel>
        <View style={s.slots}>
          {TIME_SLOTS.map((t) => {
            const off = !!date && slotPassed(date, t);
            const qt = parseVisitorTime(t);
            const on = !!pt && !!qt && pt.h === qt.h && pt.min === qt.min;
            return (
              <TouchableOpacity
                key={t}
                style={[s.slot, on && s.slotOn, off && s.slotOff]}
                disabled={off}
                activeOpacity={0.6}
                onPress={() => setTime(t)}
                accessibilityRole="button"
                accessibilityLabel={`${t}${off ? ', already passed' : ''}`}
                accessibilityState={{ selected: on, disabled: off }}
              >
                <Text style={[s.slotText, on && s.slotTextOn, off && s.dayPast]}>{t}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={s.quick}>Or set an exact time</Text>
        <TimeClock value={time} onChange={setTime} />
        {timePassed ? (
          <View style={s.warnRow} accessibilityLiveRegion="polite">
            <Ionicons name="alert-circle" size={14} color={vc.danger} accessibilityElementsHidden importantForAccessibility="no" />
            <Text style={s.warn}>This time has already passed today. Pick a later time.</Text>
          </View>
        ) : null}

        {/* summary: what exactly will be saved */}
        {date && time && !timePassed ? (
          <View style={s.summary} accessibilityLiveRegion="polite">
            <Ionicons name="calendar" size={18} color={vc.infoText} accessibilityElementsHidden importantForAccessibility="no" />
            <Text style={s.summaryText}>{`New schedule: ${toVisitorDate(date)} · ${time}`}</Text>
          </View>
        ) : null}
      </ScrollView>
      <FooterButton label={confirmLabel} color={colors.primary} disabled={!ready} loading={saving} onPress={submit} />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  quickDates: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  quickDate: { flex: 1, alignItems: 'center', paddingHorizontal: 4, paddingVertical: 6, borderRadius: 14 },
  quickSub: { fontSize: typography.xs, color: colors.textSecondary, marginTop: 1 },
  calendar: {
    backgroundColor: colors.white, borderRadius: 20, borderWidth: 1, borderColor: colors.border,
    padding: spacing.base, marginBottom: spacing.xs,
  },
  calTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  calTitle: { fontSize: typography.lg, fontWeight: typography.bold, color: colors.textPrimary },
  calNav: { flexDirection: 'row' },
  navBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.background, marginLeft: spacing.sm, alignItems: 'center', justifyContent: 'center' },
  calNote: { fontSize: typography.xs, color: colors.textSecondary, marginTop: spacing.sm, textAlign: 'center' },
  row: { flexDirection: 'row' },
  dow: { width: '14.2857%', textAlign: 'center', fontSize: typography.xs, fontWeight: typography.semiBold, color: colors.textSecondary, paddingVertical: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.2857%', height: 44, alignItems: 'center', justifyContent: 'center' },
  dayDot: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dayToday: { borderWidth: 1.5, borderColor: colors.primary },
  dayDotOn: { backgroundColor: colors.primary, shadowColor: colors.primary, shadowOpacity: 0.35, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  dayText: { fontSize: typography.base, color: colors.textPrimary },
  dayTodayText: { color: colors.primary, fontWeight: typography.bold },
  dayTextOn: { color: colors.white, fontWeight: typography.bold },
  dayPast: { color: vc.disabled },

  warnRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.sm },
  warn: { flex: 1, fontSize: typography.xs, color: vc.danger, fontWeight: typography.medium },
  quick: { fontSize: typography.sm, fontWeight: typography.semiBold, color: colors.textSecondary, marginTop: spacing.base, marginBottom: spacing.sm },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  slot: {
    minHeight: 44, justifyContent: 'center',
    paddingHorizontal: spacing.base, borderRadius: 999,
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border,
  },
  slotOn: { backgroundColor: vc.infoBg, borderColor: colors.primary, borderWidth: 1.5 },
  slotOff: { backgroundColor: colors.background },
  slotText: { fontSize: typography.sm, fontWeight: typography.medium, color: colors.textPrimary },
  slotTextOn: { color: vc.infoText, fontWeight: typography.semiBold },

  summary: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    marginTop: spacing.base, padding: spacing.md, borderRadius: 14, backgroundColor: vc.infoBg,
  },
  summaryText: { flex: 1, fontSize: typography.sm, fontWeight: typography.semiBold, color: vc.infoText },
});
