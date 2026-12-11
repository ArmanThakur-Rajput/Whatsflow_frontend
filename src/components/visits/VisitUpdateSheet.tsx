import React from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { vc } from '../../constants/visitTheme';
import { Visit } from '../../types/visit.types';
import { firstName, scheduledLine } from '../../utils/visitUtils';

type Action = 'complete' | 'reschedule' | 'cancel';

/** "Did Rohit's visit happen?" — opens when the user taps the "Visit update needed" notification. */
export default function VisitUpdateSheet({
  visit, onClose, onPick,
}: { visit: Visit | null; onClose: () => void; onPick: (a: Action) => void }) {
  const insets = useSafeAreaInsets();
  if (!visit) return null;

  const rows: { a: Action; icon: string; tint: string; fg: string; title: string; sub: string }[] = [
    { a: 'complete',   icon: 'checkmark',        tint: vc.successBg, fg: vc.success, title: 'Completed',   sub: 'Visit happened — add details' },
    { a: 'reschedule', icon: 'calendar-outline', tint: vc.infoBg,    fg: vc.infoText, title: 'Reschedule', sub: 'Pick a new date and time' },
    { a: 'cancel',     icon: 'close',            tint: vc.dangerBg,  fg: vc.danger,  title: 'Cancelled',   sub: "Visit won't happen — add the reason" },
  ];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.overlay} onPress={onClose} accessibilityLabel="Close" />
      <View style={[s.sheet, { paddingBottom: insets.bottom + spacing.base }]}>
        <View style={s.grab} />
        <Text style={s.title}>{`Did ${firstName(visit.name)}'s visit happen?`}</Text>
        <Text style={s.sub}>{scheduledLine(visit)}</Text>

        {rows.map((r) => (
          <TouchableOpacity key={r.a} style={s.row} activeOpacity={0.8} onPress={() => onPick(r.a)}>
            <View style={[s.tile, { backgroundColor: r.tint }]}>
              <Ionicons name={r.icon as any} size={24} color={r.fg} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.rowTitle}>{r.title}</Text>
              <Text style={s.rowSub}>{r.sub}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)' },
  sheet: {
    backgroundColor: colors.background, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingHorizontal: spacing.base, paddingTop: spacing.sm,
  },
  grab: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: spacing.base },
  title: { fontSize: typography.xl, fontWeight: typography.bold, color: colors.textPrimary },
  sub: { fontSize: typography.sm, color: colors.textSecondary, marginTop: 2, marginBottom: spacing.base },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, marginBottom: spacing.sm,
  },
  tile: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: typography.base, fontWeight: typography.bold, color: colors.textPrimary },
  rowSub: { fontSize: typography.sm, color: colors.textSecondary, marginTop: 1 },
});
