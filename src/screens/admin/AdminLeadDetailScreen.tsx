import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Linking, ActivityIndicator, Modal,
} from 'react-native';
import { CrossPlatformDateTimePicker } from '../../components/common';

import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import axiosInstance from '../../api/axiosInstance';
import { useLeadStore } from '../../store/leadStore';
import { useCustomFieldStore } from '../../store/customFieldStore';
import { colors } from '../../theme/colors';
import { LinearGradient } from 'expo-linear-gradient';
import { GlassBackground, GlassCard, glassTokens, MONO } from '../../components/glass';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { LeadStatus } from '../../types/lead.types';

const STATUS_COLORS: Record<string, string> = {
  'New': '#64748B',
  'Interested': '#6366F1',
  'Contacted': '#0EA5E9',
  'Not Interested': '#EF4444',
  'Pending': '#D97706',
  'Deleted': '#9CA3AF',
};

const ALL_STATUSES: LeadStatus[] = [
  'New', 'Interested', 'Contacted', 'Not Interested', 'Pending',
];

const TIMELINE_ICONS: Record<string, string> = {
  created: 'add-circle',
  status_changed: 'flag',
  note_added: 'document-text',
  followup_added: 'calendar',
  assigned: 'swap-horizontal',
  appointment_set: 'time',
};

const InfoRow = ({ icon, label, value, mono, last }: any) => {
  const g = glassTokens();
  const empty = !value;
  return (
    <View style={[styles.infoRow, !last && { borderBottomWidth: 1, borderBottomColor: g.divider }]}>
      <Ionicons name={icon} size={20} color={g.primaryDark} />
      <View style={styles.infoContent}>
        <Text style={[styles.infoLabel, { color: g.mute }]}>{label}</Text>
        <Text style={[styles.infoValue, { color: empty ? g.mute : g.ink }, mono && !empty && styles.mono]}>{value || '—'}</Text>
      </View>
    </View>
  );
};

function formatCustomFieldValue(value: any, type: string): string {
  if (value === undefined || value === null || value === '') return '';
  if (type === 'date') {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  return String(value);
}

export default function AdminLeadDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { leadId } = route.params || {};
  const { selectedLead, fetchLeadById, isLoading, updateStatus, clearSelectedLead } = useLeadStore();
  const { fields: customFields, fetchFields } = useCustomFieldStore();

  const [showTimelineModal, setShowTimelineModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);

  // ── Visitor date + time picker state ──
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [pendingDate, setPendingDate] = useState<Date | null>(null); // date chosen, waiting for time

  useEffect(() => {
    if (!leadId) { navigation.goBack(); return; }
    fetchLeadById(leadId);
    return () => { clearSelectedLead(); };
  }, [leadId]);

  useEffect(() => {
    fetchFields(true);
  }, []);

  const lead = selectedLead;

  if (isLoading || !lead) {
    return (
      <GlassBackground>
        <SafeAreaView style={styles.container}>
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        </SafeAreaView>
      </GlassBackground>
    );
  }

  const statusColor = STATUS_COLORS[lead.status] || colors.primary;

  const handleStatusChange = async (newStatus: LeadStatus) => {
    setShowStatusModal(false);
    try {
      await updateStatus(leadId, newStatus);
      Toast.show({
        type: 'success',
        text1: 'Status Updated ✅',
        text2: `Status changed to ${newStatus}`,
        visibilityTime: 2000,
      });
    } catch {
      Toast.show({
        type: 'error',
        text1: 'Update Failed ❌',
        text2: 'Could not update status',
      });
    }
  };

  // Step 1 — date selected → open time picker
  const handleDateSelected = (selectedDate: Date) => {
    setShowDatePicker(false);
    setPendingDate(selectedDate);
    // Small delay taaki date picker close ho pehle
    setTimeout(() => setShowTimePicker(true), 300);
  };

  // Step 2 — time selected → combine date + time → save
  const handleTimeSelected = async (selectedTime: Date) => {
    setShowTimePicker(false);
    const base = pendingDate || new Date();

    // Date aur time combine karo
    const combined = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate(),
      selectedTime.getHours(),
      selectedTime.getMinutes(),
      0,
    );

    const dateStr = combined.toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
    });
    const timeStr = combined.toLocaleTimeString('en-IN', {
      hour: '2-digit', minute: '2-digit', hour12: true,
    });

    try {
      await axiosInstance.patch(`/leads/${leadId}/visitor-date`, {
        visitorDate: dateStr,
        visitorTime: timeStr,
      });
      await fetchLeadById(leadId);
      Toast.show({
        type: 'success',
        text1: 'Visitor Date & Time Set ✅',
        text2: `${dateStr} at ${timeStr}`,
        visibilityTime: 2500,
      });
    } catch {
      Toast.show({
        type: 'error',
        text1: 'Update Failed ❌',
        text2: 'Could not update visitor date',
      });
    }
    setPendingDate(null);
  };

  // Agar user time picker close kare bina select kiye — sirf date save karo
  const handleTimeClose = async () => {
    setShowTimePicker(false);
    if (!pendingDate) return;

    const dateStr = pendingDate.toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
    });
    try {
      await axiosInstance.patch(`/leads/${leadId}/visitor-date`, {
        visitorDate: dateStr,
        visitorTime: null,
      });
      await fetchLeadById(leadId);
      Toast.show({
        type: 'success',
        text1: 'Visitor Date Set ✅',
        text2: dateStr,
        visibilityTime: 2000,
      });
    } catch {
      Toast.show({ type: 'error', text1: 'Update Failed ❌', text2: 'Could not update visitor date' });
    }
    setPendingDate(null);
  };

  // visitorTime lead pe stored hai
  const visitorTime = (lead as any).visitorTime;

  const g = glassTokens();

  return (
    <GlassBackground>
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => navigation.goBack()}
          accessibilityRole="button" accessibilityLabel="Back to leads">
          <Ionicons name="arrow-back" size={22} color={g.ink} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: g.ink }]} accessibilityRole="header">Lead Details</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => navigation.navigate('EditLead', { leadId })}
            accessibilityRole="button" accessibilityLabel="Edit lead"
          >
            <Ionicons name="create-outline" size={21} color={g.primaryDark} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerBtn}
            onPress={() => navigation.navigate('AssignLead', {
              leadId: lead._id,
              currentEmployee: lead.assignedTo,
            })}
            accessibilityRole="button" accessibilityLabel="Transfer lead"
          >
            <Ionicons name="swap-horizontal" size={21} color={g.primaryDark} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {/* Hero profile */}
        <GlassCard radius={24} style={styles.profileCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={32} color="#fff" />
          </View>
          <Text style={[styles.leadName, { color: g.ink }]}>{lead.name}</Text>
          <Text style={[styles.leadPhone, { color: g.body }]}>{lead.phone}</Text>
          {lead.secondaryPhone ? (
            <Text style={[styles.leadPhone, { color: g.body }]}>{lead.secondaryPhone}</Text>
          ) : null}

          <View style={styles.pillRow}>
            <TouchableOpacity
              style={[styles.pill, { backgroundColor: statusColor, borderColor: statusColor }]}
              onPress={() => setShowStatusModal(true)}
              accessibilityRole="button" accessibilityLabel={`Status ${lead.status}. Tap to change`}
            >
              <Text style={[styles.pillText, { color: '#FFFFFF' }]}>{lead.status}</Text>
              <Ionicons name="chevron-down" size={15} color="#FFFFFF" />
            </TouchableOpacity>

            <View style={[styles.pill, { backgroundColor: g.chip, borderColor: g.border }]}>
              <Ionicons name="person-outline" size={14} color={g.faint} />
              <Text style={[styles.pillText, { color: g.body }]}>
                {typeof lead.assignedTo === 'object'
                  ? (lead.assignedTo as any)?.name || 'Unassigned'
                  : 'Unassigned'}
              </Text>
            </View>
          </View>

          {/* Visitor date + time — tap to edit */}
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => setShowDatePicker(true)}
            style={{ alignSelf: 'stretch', marginTop: 16 }}
            accessibilityRole="button" accessibilityLabel="Set visitor date and time"
          >
            <LinearGradient
              colors={[colors.primary, colors.primaryDark]}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
              style={styles.visitorDateBtn}
            >
              <Ionicons name="calendar-outline" size={18} color="#fff" />
              <Text style={styles.visitorDateText}>
                {lead.visitorDate
                  ? `${lead.visitorDate}${visitorTime ? `  •  ${visitorTime}` : ''}`
                  : 'Set Visitor Date & Time'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </GlassCard>

        {/* Quick actions (plain icons, 5 columns) */}
        <GlassCard radius={16} style={styles.actionRow}>
          {([
            { label: 'Call', icon: 'call-outline', color: g.primaryDark, onPress: () => Linking.openURL(`tel:${lead.phone}`) },
            { label: 'WhatsApp', icon: 'chatbubble-outline', color: g.emerald, onPress: () => Linking.openURL(`https://wa.me/91${lead.phone}`) },
            { label: 'Chat', icon: 'chatbubbles-outline', color: colors.primary, onPress: () => navigation.navigate('WhatsAppChat', { leadId: lead._id }) },
            { label: 'Add Note', icon: 'document-text-outline', color: colors.primary, onPress: () => navigation.navigate('AddNote', { leadId: lead._id }) },
            { label: 'Timeline', icon: 'time-outline', color: g.amber, onPress: () => setShowTimelineModal(true) },
          ] as const).map((a) => (
            <TouchableOpacity key={a.label} style={styles.actionBtn} onPress={a.onPress}
              accessibilityRole="button" accessibilityLabel={a.label} activeOpacity={0.7}>
              <Ionicons name={a.icon as any} size={22} color={a.color} />
              <Text style={[styles.actionLabel, { color: g.body }]} numberOfLines={1}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </GlassCard>

        {/* Customer Info */}
        <GlassCard radius={24} style={styles.card}>
          <Text style={[styles.cardTitle, { color: g.ink }]}>Customer Information</Text>
          <InfoRow icon="person-outline" label="Name" value={lead.name} />
          <InfoRow icon="call-outline" label="Primary Phone" value={lead.phone} mono />
          {lead.secondaryPhone ? (
            <InfoRow icon="call-outline" label="Secondary Phone" value={lead.secondaryPhone} mono />
          ) : null}
          <InfoRow icon="mail-outline" label="Email" value={lead.email} />
          <InfoRow icon="location-outline" label="City" value={lead.city} last={!(lead.customFields && Object.keys(lead.customFields as any).length)} />
          {lead.customFields && Object.entries(
            lead.customFields instanceof Map
              ? Object.fromEntries(lead.customFields)
              : (lead.customFields as Record<string, any>)
          )
            .filter(([, val]) => val !== undefined && val !== null && val !== '')
            .map(([key, val]) => {
              const def = customFields.find((f) => f.key === key);
              const label = def?.label ?? key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
              const type = def?.type ?? 'text';
              return (
                <InfoRow
                  key={key}
                  icon="information-circle-outline"
                  label={label}
                  value={formatCustomFieldValue(val, type)}
                />
              );
            })}
        </GlassCard>

        {/* Lead Info */}
        <GlassCard radius={24} style={styles.card}>
          <Text style={[styles.cardTitle, { color: g.ink }]}>Lead Information</Text>
          <InfoRow icon="globe-outline" label="Source" value={lead.source} />
          <InfoRow icon="megaphone-outline" label="Campaign" value={lead.campaign} />
          <InfoRow icon="time-outline" label="Created" last
            value={new Date(lead.createdAt).toLocaleDateString('en-IN', {
              day: 'numeric', month: 'short', year: 'numeric'
            })} />
        </GlassCard>

        {/* Visitor Section */}
        {(lead.visitorDate || visitorTime) && (
          <GlassCard radius={24} style={styles.card}>
            <Text style={[styles.cardTitle, { color: g.ink }]}>Visitor Schedule</Text>
            {lead.visitorDate ? (
              <InfoRow icon="calendar-outline" label="Visitor Date" value={lead.visitorDate} last={!visitorTime} />
            ) : null}
            {visitorTime ? (
              <InfoRow icon="time-outline" label="Visitor Time" value={visitorTime} last />
            ) : null}
          </GlassCard>
        )}

        {/* Notes */}
        {lead.notes && lead.notes.length > 0 && (
          <GlassCard radius={24} style={styles.card}>
            <Text style={[styles.cardTitle, { color: g.ink }]}>Notes ({lead.notes.length})</Text>
            {(lead.notes as any[]).map((note, index) => (
              <View key={index} style={[styles.noteItem, { backgroundColor: g.chip, borderColor: g.border }]}>
                <Text style={[styles.noteContent, { color: g.ink }]}>{note.content}</Text>
                <Text style={[styles.noteTime, { color: g.mute }]}>
                  {new Date(note.createdAt).toLocaleDateString('en-IN')}
                </Text>
              </View>
            ))}
          </GlassCard>
        )}

        <View style={{ height: spacing.xl }} />
      </ScrollView>

      {/* Status Modal */}
      <Modal
        visible={showStatusModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowStatusModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          onPress={() => setShowStatusModal(false)}
          activeOpacity={1}
        >
          <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
            <Text style={styles.modalTitle}>Change Status</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {ALL_STATUSES.map((status) => {
                const sColor = STATUS_COLORS[status];
                const isActive = lead.status === status;
                return (
                  <TouchableOpacity
                    key={status}
                    style={[styles.statusOption, isActive && styles.statusOptionActive]}
                    onPress={() => handleStatusChange(status)}
                  >
                    <View style={[styles.statusDot, { backgroundColor: sColor }]} />
                    <Text style={[
                      styles.statusOptionText,
                      isActive && { color: colors.primary, fontWeight: typography.bold },
                    ]}>
                      {status}
                    </Text>
                    {isActive && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Step 1 — Date Picker */}
      {showDatePicker && (
        <CrossPlatformDateTimePicker
          visible={showDatePicker}
          value={new Date()}
          mode="date"
          title="Select Visitor Date"
          onChange={handleDateSelected}
          onClose={() => setShowDatePicker(false)}
        />
      )}

      {/* Step 2 — Time Picker (opens after date is chosen) */}
      {showTimePicker && (
        <CrossPlatformDateTimePicker
          visible={showTimePicker}
          value={new Date()}
          mode="time"
          title="Select Visitor Time"
          onChange={handleTimeSelected}
          onClose={handleTimeClose}
        />
      )}

      {/* Timeline Modal */}
      <Modal
        visible={showTimelineModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowTimelineModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          onPress={() => setShowTimelineModal(false)}
          activeOpacity={1}
        >
          <View style={styles.modalContent} onStartShouldSetResponder={() => true}>
            <Text style={styles.modalTitle}>Activity Timeline</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {lead.timeline && lead.timeline.length > 0 ? (
                [...lead.timeline]
                  .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                  .map((entry) => (
                    <View key={entry._id} style={styles.timelineRow}>
                      <View style={styles.timelineIconWrap}>
                        <Ionicons
                          name={(TIMELINE_ICONS[entry.type] || 'ellipse') as any}
                          size={16}
                          color={colors.primary}
                        />
                      </View>
                      <View style={styles.timelineContent}>
                        <Text style={styles.timelineDescription}>{entry.description}</Text>
                        <Text style={styles.timelineTime}>
                          {new Date(entry.createdAt).toLocaleString('en-IN', {
                            day: '2-digit', month: 'short', year: 'numeric',
                            hour: '2-digit', minute: '2-digit', hour12: true,
                          })}
                        </Text>
                      </View>
                    </View>
                  ))
              ) : (
                <Text style={styles.timelineEmptyText}>No activity recorded yet</Text>
              )}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
    </GlassBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll: { paddingHorizontal: spacing.base, paddingTop: 4, gap: 14 },
  header: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base, paddingTop: spacing.base, paddingBottom: 12,
  },
  headerBtn: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  profileCard: { alignItems: 'center', padding: 20 },
  avatar: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: colors.primary, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 4,
  },
  leadName: { fontSize: 22, fontWeight: '800', marginTop: 12, textAlign: 'center' },
  leadPhone: { fontSize: 14, fontWeight: '500', marginTop: 4, fontFamily: MONO, fontVariant: ['tabular-nums'] },
  pillRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, borderWidth: 1,
  },
  pillText: { fontSize: 12, fontWeight: '600' },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  visitorDateBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 13, paddingHorizontal: 16, borderRadius: 16,
    shadowColor: colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 8, elevation: 3,
  },
  visitorDateText: { fontSize: 14, color: '#fff', fontWeight: '700' },
  actionRow: { flexDirection: 'row', paddingVertical: 12, paddingHorizontal: 8 },
  actionBtn: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 4 },
  actionLabel: { fontSize: 11, fontWeight: '600' },
  card: { padding: 16 },
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 8 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  infoContent: { flex: 1 },
  infoLabel: { fontSize: 11, fontWeight: '500' },
  infoValue: { fontSize: 14, fontWeight: '600', marginTop: 1 },
  mono: { fontFamily: MONO, fontVariant: ['tabular-nums'] },
  noteItem: {
    borderRadius: 14,
    padding: spacing.md, marginBottom: spacing.sm,
    borderWidth: 1,
  },
  noteContent: { fontSize: typography.sm, color: colors.textPrimary },
  noteTime: { fontSize: typography.xs, color: colors.textSecondary, marginTop: 4 },
  modalOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.id === 'dark' ? colors.card : 'rgba(255,255,255,0.96)', borderTopLeftRadius: 28,
    borderTopRightRadius: 28, padding: spacing.base, maxHeight: '70%', paddingBottom: 50,
  },
  modalTitle: {
    fontSize: typography.lg, fontWeight: typography.bold,
    color: colors.textPrimary, marginBottom: spacing.md, textAlign: 'center',
  },
  timelineRow: {
    flexDirection: 'row', gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1, borderBottomColor: colors.borderLight,
  },
  timelineIconWrap: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: colors.primaryLight,
    justifyContent: 'center', alignItems: 'center',
  },
  timelineContent: { flex: 1 },
  timelineDescription: { fontSize: typography.sm, color: colors.textPrimary },
  timelineTime: { fontSize: typography.xs, color: colors.textSecondary, marginTop: 2 },
  timelineEmptyText: {
    fontSize: typography.sm, color: colors.textSecondary,
    textAlign: 'center', paddingVertical: spacing.xl,
  },
  statusOption: {
    flexDirection: 'row', alignItems: 'center',
    gap: spacing.md, paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm, borderRadius: 10, marginBottom: 4,
  },
  statusOptionActive: { backgroundColor: colors.primaryLight },
  statusOptionText: { flex: 1, fontSize: typography.base, color: colors.textPrimary },
});
