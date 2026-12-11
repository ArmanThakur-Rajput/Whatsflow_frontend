import React from 'react';
import { View, Text, StyleSheet, Pressable, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { Lead } from '../../types/lead.types';
import { LeadCardField } from '../../store/leadCardSettingsStore';

// bar = accent stripe, fg/bg = badge. Text colours are darkened so the badge
// label is readable (>= 4.5:1). The label itself carries the meaning, not just colour.
const STATUS_STYLE: Record<string, { bar: string; fg: string; bg: string }> = {
  New:              { bar: '#6B7280', fg: '#374151', bg: '#F3F4F6' },
  Interested:       { bar: '#EF4444', fg: '#B91C1C', bg: '#FEE2E2' },
  Contacted:        { bar: '#F59E0B', fg: '#92400E', bg: '#FEF3C7' },
  'Not Interested': { bar: '#3B82F6', fg: '#1D4ED8', bg: '#DBEAFE' },
  Pending:          { bar: '#D97706', fg: '#92400E', bg: '#FFEDD5' },
};

const FIELD_ICONS: Record<string, string> = {
  phone:          'call-outline',
  secondaryPhone: 'call-outline',
  email:          'mail-outline',
  city:           'location-outline',
  source:         'globe-outline',
  car:            'car-outline',
  campaign:       'megaphone-outline',
};

const ICON_SM = 14;
const ICON_MD = 20;
const TARGET = 44; // minimum touch target

function getFieldValue(lead: Lead, key: string): string | null {
  switch (key) {
    case 'phone':          return lead.phone || null;
    case 'secondaryPhone': return lead.secondaryPhone || null;
    case 'email':          return lead.email || null;
    case 'city':           return lead.city || null;
    case 'source':         return lead.source || null;
    case 'car':            return lead.car ? String(lead.car) : null;
    case 'campaign':       return lead.campaign || null;
    default:
      if (lead.customFields && typeof lead.customFields === 'object') {
        const val = (lead.customFields as Record<string, any>)[key];
        return val != null && val !== '' ? String(val) : null;
      }
      return null;
  }
}

const openUrl = (url: string) => { Linking.openURL(url).catch(() => { }); };

// Highlights the search query inside a string
function Highlight({ text, query, style, numberOfLines }: {
  text: string; query?: string; style?: any; numberOfLines?: number;
}) {
  const q = query?.trim();
  if (!q || !text) return <Text style={style} numberOfLines={numberOfLines}>{text}</Text>;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {parts.map((part, i) =>
        part.toLowerCase() === q.toLowerCase()
          ? <Text key={i} style={styles.highlight}>{part}</Text>
          : part
      )}
    </Text>
  );
}

export interface DynamicLeadCardProps {
  lead: Lead;
  onPress: () => void;
  /** Pass the user's sorted + enabled fields from leadCardSettingsStore */
  cardFields: LeadCardField[];
  onTogglePin?: () => void;
  /** Show date in the bottom row */
  dateLabel?: string;
  /** Extra action buttons (e.g. delete on the admin screen) */
  extraActions?: React.ReactNode;
  /** Show assigned-to chip (admin view) */
  assignedToName?: string;
  /** Search query used to highlight matches in name and phone */
  searchQuery?: string;
}

export const DynamicLeadCard = React.memo(({
  lead,
  onPress,
  cardFields,
  onTogglePin,
  dateLabel,
  extraActions,
  assignedToName,
  searchQuery,
}: DynamicLeadCardProps) => {
  const st = STATUS_STYLE[lead.status] ?? { bar: colors.primary, fg: colors.primary, bg: colors.primaryLight };
  const showPinned = !!onTogglePin && !!lead.isPinned;
  const name = lead.name ?? '';
  const enabledFields = cardFields.filter((f) => f.enabled);
  const hasPhone = !!lead.phone;

  const summary =
    `${name || 'Lead'}, status ${lead.status}` +
    (assignedToName ? `, assigned to ${assignedToName}` : '') +
    (showPinned ? ', pinned' : '');

  return (
    <View style={[styles.leadCard, showPinned && styles.pinnedCard]}>
      <View style={[styles.colorBar, { backgroundColor: st.bar }]} />

      <View style={styles.body}>
        {/* Main tap area: opens the lead */}
        <Pressable
          onPress={onPress}
          style={({ pressed }) => [styles.main, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={summary}
          accessibilityHint="Opens lead details"
          android_ripple={{ color: colors.primaryLight }}
        >
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarText}>{name.charAt(0).toUpperCase() || '?'}</Text>
          </View>

          <View style={styles.leadInfo}>
            <View style={styles.nameRow}>
              <Highlight text={name} query={searchQuery} style={styles.leadName} numberOfLines={1} />
            </View>

            {enabledFields.map((field) => {
              const value = getFieldValue(lead, field.key);
              if (!value) return null;
              const iconName = FIELD_ICONS[field.key] || 'ellipse-outline';
              const isPhone = field.key === 'phone' || field.key === 'secondaryPhone';
              return (
                <View key={field.key} style={styles.fieldRow}>
                  <Ionicons name={iconName as any} size={ICON_SM} color={colors.textSecondary} style={styles.fieldIcon} />
                  {isPhone ? (
                    <Highlight text={value} query={searchQuery} style={styles.fieldValue} numberOfLines={1} />
                  ) : (
                    <Text style={[styles.fieldValue, field.isCustom && styles.customFieldValue]} numberOfLines={1}>
                      {field.isCustom ? `${field.label}: ${value}` : value}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>

          <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
            <Text style={[styles.statusText, { color: st.fg }]} numberOfLines={1}>{lead.status}</Text>
          </View>
        </Pressable>

        {/* Footer: meta on the left, actions on the right */}
        <View style={styles.footer}>
          <View style={styles.footerLeft}>
            {showPinned ? (
              <Pressable
                onPress={onTogglePin}
                hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                style={styles.pinPill}
                accessibilityRole="button"
                accessibilityLabel="Pinned. Tap to unpin"
              >
                <Ionicons name="bookmark" size={12} color={colors.primary} />
                <Text style={styles.pinText}>Pinned</Text>
              </Pressable>
            ) : null}
            {assignedToName ? (
              <View style={styles.chip}>
                <Ionicons name="person-outline" size={ICON_SM} color={colors.textSecondary} />
                <Text style={styles.chipText} numberOfLines={1}>{assignedToName}</Text>
              </View>
            ) : dateLabel ? (
              <View style={styles.chip}>
                <Ionicons name="calendar-outline" size={ICON_SM} color={colors.textSecondary} />
                <Text style={styles.chipText} numberOfLines={1}>{dateLabel}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.actions}>
            {extraActions}
            <Pressable
              style={({ pressed }) => [styles.actionBtn, !hasPhone && styles.actionDisabled, pressed && styles.pressed]}
              disabled={!hasPhone}
              onPress={() => openUrl(`tel:${lead.phone}`)}
              accessibilityRole="button"
              accessibilityLabel={`Call ${name || 'lead'}`}
              accessibilityState={{ disabled: !hasPhone }}
            >
              <Ionicons name="call" size={ICON_MD} color={colors.primary} />
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.actionBtn, styles.whatsappBtn, !hasPhone && styles.actionDisabled, pressed && styles.pressed]}
              disabled={!hasPhone}
              onPress={() => openUrl(`https://wa.me/91${(lead.phone ?? '').replace(/\D/g, '').slice(-10)}`)}
              accessibilityRole="button"
              accessibilityLabel={`WhatsApp ${name || 'lead'}`}
              accessibilityState={{ disabled: !hasPhone }}
            >
              <Ionicons name="logo-whatsapp" size={ICON_MD} color="#128C4A" />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  leadCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    flexDirection: 'row',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    elevation: 2,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  pinnedCard: { borderWidth: 1.5, borderColor: colors.primary, elevation: 4 },
  colorBar: { width: 4 },
  body: { flex: 1 },

  main: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    paddingBottom: spacing.sm,
  },
  pressed: { opacity: 0.7 },

  avatarCircle: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center', alignItems: 'center',
    flexShrink: 0,
  },
  avatarText: { fontSize: typography.md, fontWeight: typography.bold, color: colors.primary },

  leadInfo: { flex: 1, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  leadName: {
    flex: 1,
    fontSize: typography.base,
    fontWeight: typography.semiBold,
    color: colors.textPrimary,
  },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fieldIcon: { width: 16, textAlign: 'center' },
  fieldValue: { flex: 1, fontSize: typography.sm, color: colors.textSecondary },
  customFieldValue: { color: colors.textPrimary },
  highlight: { backgroundColor: '#FEF08A', color: '#1A1A1A', fontWeight: '700' },

  statusBadge: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: 999,
    flexShrink: 0,
    maxWidth: 110,
  },
  statusText: { fontSize: typography.xs, fontWeight: typography.semiBold },

  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  footerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  chipText: { fontSize: typography.xs, color: colors.textSecondary, flexShrink: 1 },
  pinPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primaryLight, borderRadius: 999,
    paddingHorizontal: spacing.sm, paddingVertical: 3,
  },
  pinText: { fontSize: 11, color: colors.primary, fontWeight: typography.bold },

  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  actionBtn: {
    width: TARGET, height: TARGET, borderRadius: 12,
    backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  whatsappBtn: { backgroundColor: '#E8FFF1' },
  actionDisabled: { opacity: 0.4 },
});
