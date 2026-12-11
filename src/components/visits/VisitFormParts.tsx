import React from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { vc } from '../../constants/visitTheme';
import { Visit } from '../../types/visit.types';
import { prettyPhone, visitWhenLong } from '../../utils/visitUtils';
import { OutcomeOption } from '../../constants/visitOutcomes';

// ─── Header with back arrow ──────────────────────────────────────────────────
export function FormHeader({ title, subtitle, onBack }: { title: string; subtitle: string; onBack: () => void }) {
  return (
    <View style={s.header}>
      <TouchableOpacity
        onPress={onBack}
        style={s.backBtn}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityLabel="Go back"
      >
        <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
      </TouchableOpacity>
      <View style={{ flex: 1 }}>
        <Text style={s.headerTitle}>{title}</Text>
        <Text style={s.headerSub}>{subtitle}</Text>
      </View>
    </View>
  );
}

// ─── "Rohit Sharma · 98765 43210 / Visit: Today, 31 Oct · 11:00 AM" ──────────
export function LeadSummary({ visit }: { visit: Visit }) {
  return (
    <View style={s.summary}>
      <Text style={s.summaryName} numberOfLines={1}>
        {visit.name}
        <Text style={s.summaryPhone}>{`  ·  ${prettyPhone(visit.phone)}`}</Text>
      </Text>
      <Text style={s.summaryVisit}>{`Visit: ${visitWhenLong(visit)}`}</Text>
    </View>
  );
}

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return <Text style={s.fieldLabel}>{children}</Text>;
}

// ─── Single-select chips ─────────────────────────────────────────────────────
export function ChipGroup({
  options, value, onChange,
}: { options: OutcomeOption[]; value: string | null; onChange: (key: string) => void }) {
  return (
    <View style={s.chipWrap}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <TouchableOpacity
            key={o.key}
            style={[s.chip, on && s.chipOn]}
            onPress={() => onChange(o.key)}
            activeOpacity={0.8}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
          >
            <Text style={[s.chipText, on && s.chipTextOn]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ─── Blue banner: what happens after saving ─────────────────────────────────
export function HintBanner({ text }: { text: string }) {
  return (
    <View style={s.hint}>
      <Ionicons name="notifications-outline" size={16} color={vc.infoText} style={{ marginTop: 1 }} />
      <Text style={s.hintText}>{text}</Text>
    </View>
  );
}

// ─── Pinned bottom button ────────────────────────────────────────────────────
export function FooterButton({
  label, color, disabled, loading, onPress,
}: { label: string; color: string; disabled?: boolean; loading?: boolean; onPress: () => void }) {
  const off = disabled || loading;
  return (
    <View style={s.footer}>
      <TouchableOpacity
        style={[s.footerBtn, { backgroundColor: off ? vc.disabled : color }]}
        onPress={onPress}
        disabled={off}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityState={{ disabled: !!off }}
      >
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.footerBtnText}>{label}</Text>}
      </TouchableOpacity>
    </View>
  );
}

export const formStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingHorizontal: spacing.base, paddingBottom: spacing.xl },
  input: {
    minHeight: 120, backgroundColor: colors.white, borderRadius: 14,
    borderWidth: 1, borderColor: colors.border, padding: spacing.md,
    fontSize: typography.base, color: colors.textPrimary, textAlignVertical: 'top',
  },
  caption: { fontSize: typography.sm, color: colors.textSecondary, marginTop: spacing.sm, lineHeight: 20 },
});

const s = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingHorizontal: spacing.sm, paddingTop: spacing.sm, paddingBottom: spacing.md,
  },
  backBtn: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold, color: colors.textPrimary },
  headerSub: { fontSize: typography.sm, color: colors.textSecondary, marginTop: 1 },

  summary: {
    backgroundColor: colors.white, borderRadius: 14,
    borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: 3,
  },
  summaryName: { fontSize: typography.base, fontWeight: typography.bold, color: colors.textPrimary },
  summaryPhone: { fontWeight: typography.medium, color: colors.textPrimary },
  summaryVisit: { fontSize: typography.sm, color: colors.textSecondary },

  fieldLabel: {
    fontSize: typography.sm, fontWeight: typography.semiBold, color: colors.textSecondary,
    marginTop: spacing.base, marginBottom: spacing.sm,
  },

  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.base, paddingVertical: 11, borderRadius: 999,
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border,
  },
  chipOn: { backgroundColor: vc.infoBg, borderColor: colors.primary, borderWidth: 1.5 },
  chipText: { fontSize: typography.sm, fontWeight: typography.medium, color: colors.textPrimary },
  chipTextOn: { color: vc.infoText, fontWeight: typography.semiBold },

  hint: {
    flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start',
    backgroundColor: vc.infoBg, borderRadius: 12, padding: spacing.md, marginTop: spacing.base,
  },
  hintText: { flex: 1, fontSize: typography.sm, fontWeight: typography.medium, color: vc.infoText, lineHeight: 20 },

  footer: { paddingHorizontal: spacing.base, paddingTop: spacing.sm, paddingBottom: spacing.base },
  footerBtn: { height: 56, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  footerBtnText: { color: '#fff', fontSize: typography.lg, fontWeight: typography.bold },
});
