import React from 'react';
import { View, Text, StyleSheet, Pressable, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { Lead } from '../../types/lead.types';
import { LeadCardField } from '../../store/leadCardSettingsStore';
import { glassSurface, glassTokens, MONO } from '../glass/glassTheme';
import { STATUS_PALETTE } from '../../utils/leadStatus';

// bar = accent stripe, fg/bg = badge. Text colours are darkened so the badge
// label is readable (>= 4.5:1). The label itself carries the meaning, not just colour.
const STATUS_STYLE = STATUS_PALETTE;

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

// Shallow compare of the lead's own fields. Callbacks / extraActions are NOT compared:
// they are recreated by the parent on every render but only capture the same lead + stable
// functions, so ignoring them lets React.memo actually skip re-rendering during scroll.
const sameLead = (a: any, b: any) => {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  for (let i = 0; i < ka.length; i++) if (a[ka[i]] !== b[ka[i]]) return false;
  return true;
};

const areEqual = (p: DynamicLeadCardProps, n: DynamicLeadCardProps) =>
  sameLead(p.lead, n.lead) &&
  p.cardFields === n.cardFields &&
  p.dateLabel === n.dateLabel &&
  p.assignedToName === n.assignedToName &&
  p.searchQuery === n.searchQuery;

const DynamicLeadCardBase = ({
  lead,
  onPress,
  cardFields,
  onTogglePin,
  dateLabel,
  extraActions,
  assignedToName,
  searchQuery,
}: DynamicLeadCardProps) => {
  const g = glassTokens();
  const st = STATUS_STYLE[lead.status] ?? STATUS_STYLE.New;
  const showPinned = !!onTogglePin && !!lead.isPinned;
  const name = lead.name ?? '';
  const enabledFields = cardFields.filter((f) => f.enabled);
  const hasPhone = !!lead.phone;

  const summary =
    `${name || 'Lead'}, status ${lead.status}` +
    (assignedToName ? `, assigned to ${assignedToName}` : '') +
    (showPinned ? ', pinned' : '');

  return (
    <View style={[glassSurface(16), styles.leadCard, showPinned && styles.pinnedCard]}>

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
            <Ionicons name="person" size={21} color="#fff" />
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
                  <Ionicons name={iconName as any} size={13} color={g.faint} style={styles.fieldIcon} />
                  {isPhone ? (
                    <Highlight text={value} query={searchQuery} style={[styles.fieldValue, styles.mono]} numberOfLines={1} />
                  ) : (
                    <Text style={[styles.fieldValue, field.isCustom && styles.customFieldValue]} numberOfLines={1}>
                      {field.isCustom ? `${field.label}: ${value}` : value}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>

          <View style={[styles.statusBadge, { backgroundColor: st.solid, borderColor: st.solid }]}>
            <Text style={[styles.statusText, { color: '#FFFFFF' }]} numberOfLines={1}>{lead.status}</Text>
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
                <Ionicons name="person-outline" size={15} color={g.faint} />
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
              <Ionicons name="call-outline" size={ICON_MD} color={g.primaryDark} />
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.actionBtn, !hasPhone && styles.actionDisabled, pressed && styles.pressed]}
              disabled={!hasPhone}
              onPress={() => openUrl(`https://wa.me/91${(lead.phone ?? '').replace(/\D/g, '').slice(-10)}`)}
              accessibilityRole="button"
              accessibilityLabel={`WhatsApp ${name || 'lead'}`}
              accessibilityState={{ disabled: !hasPhone }}
            >
              <Ionicons name="chatbubble-outline" size={ICON_MD} color={g.emerald} />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
};

export const DynamicLeadCard = React.memo(DynamicLeadCardBase, areEqual);

const styles = StyleSheet.create({
  leadCard: { flexDirection: 'row', overflow: 'hidden' },
  pinnedCard: { borderWidth: 1.5, borderColor: colors.primary },
  body: { flex: 1 },

  main: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: 14,
    paddingBottom: spacing.sm,
  },
  pressed: { opacity: 0.7 },

  avatarCircle: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.primary,
    justifyContent: 'center', alignItems: 'center',
    flexShrink: 0,
    shadowColor: colors.primary, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 4,
  },

  leadInfo: { flex: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  leadName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fieldIcon: { width: 16, textAlign: 'center' },
  fieldValue: { flex: 1, fontSize: 12, color: colors.textSecondary },
  mono: { fontFamily: MONO, fontVariant: ['tabular-nums'] },
  customFieldValue: { color: colors.textPrimary },
  highlight: { backgroundColor: '#FEF08A', color: '#1A1A2E', fontWeight: '700' },

  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
    maxWidth: 124,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.2, flexShrink: 1 },

  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148,163,184,0.25)',
  },
  footerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  chipText: { fontSize: 12, fontWeight: '500', color: colors.textSecondary, flexShrink: 1 },
  pinPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primaryLight, borderRadius: 999,
    paddingHorizontal: spacing.sm, paddingVertical: 3,
  },
  pinText: { fontSize: 11, color: colors.primary, fontWeight: typography.bold },

  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  // plain icons, no boxes (matches reference); 40px touch target
  actionBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  whatsappBtn: {},
  actionDisabled: { opacity: 0.4 },
});
