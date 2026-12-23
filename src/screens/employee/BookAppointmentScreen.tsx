import React, { useState, useEffect } from 'react';
import KeyboardSafeView from '../../components/common/KeyboardSafeView';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import axiosInstance from '../../api/axiosInstance';
import { useScheduleStore, AvailableSlot } from '../../store/scheduleStore';
import { CrossPlatformDateTimePicker } from '../../components/common';
import { keyboardAvoidingBehavior } from '../../utils/platform';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';

// ── helpers ──────────────────────────────────────────────────────────────────
const formatDate = (d: Date) => {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${yyyy}-${mm}-${dd}`;          // stored as YYYY-MM-DD
};

const displayDate = (d: Date) => {
  const options: Intl.DateTimeFormatOptions = {
    weekday: 'short', day: 'numeric', month: 'long', year: 'numeric',
  };
  return d.toLocaleDateString('en-IN', options);
};

const formatTime = (d: Date) => {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

const displayTime = (d: Date) => {
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
};

// "14:30" -> "2:30 PM"
const displaySlotTime = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return displayTime(d);
};

// ── Picker button ─────────────────────────────────────────────────────────────
function PickerButton({
  icon, label, value, placeholder, onPress,
}: {
  icon: string; label: string; value: string; placeholder: string; onPress: () => void;
}) {
  return (
    <View style={pickerStyles.group}>
      <Text style={pickerStyles.label}>{label}</Text>
      <TouchableOpacity style={pickerStyles.btn} onPress={onPress} activeOpacity={0.75}>
        <Ionicons name={icon as any} size={20} color={value ? colors.primary : colors.textSecondary} />
        <Text style={[pickerStyles.btnText, !value && { color: colors.textLight }]}>
          {value || placeholder}
        </Text>
        <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );
}

const pickerStyles = StyleSheet.create({
  group: { gap: 6 },
  label: { fontSize: typography.sm, fontWeight: '600' as any, color: colors.textPrimary },
  btn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.white, borderRadius: 14,
    borderWidth: 1.5, borderColor: colors.border,
    paddingHorizontal: 14, paddingVertical: 14,
  },
  btnText: { flex: 1, fontSize: typography.sm, color: colors.textPrimary, fontWeight: '500' as any },
});

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function BookAppointmentScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { leadId, leadName, leadPhone } = route.params || {};

  const today = new Date();
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);

  const [showDatePicker, setShowDatePicker] = useState(false);

  const { fetchSlots } = useScheduleStore();
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [isWorkingDay, setIsWorkingDay] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(false);

  // Whenever the date changes, fetch the admin's availability for that day
  // (their working hours + break, minus anything already booked).
  useEffect(() => {
    if (!selectedDate) return;
    setSelectedSlot(null);
    setSlotsLoading(true);
    fetchSlots(formatDate(selectedDate))
      .then((res) => {
        if (res) {
          setSlots(res.slots);
          setIsWorkingDay(res.isWorking);
        } else {
          setSlots([]);
          setIsWorkingDay(true);
        }
      })
      .finally(() => setSlotsLoading(false));
  }, [selectedDate]);

  const handleBook = async () => {
    if (!selectedDate) {
      Toast.show({ type: 'error', text1: 'Date required ❌', text2: 'Please select an appointment date' });
      return;
    }
    if (!selectedSlot) {
      Toast.show({ type: 'error', text1: 'Time required ❌', text2: 'Please select an available time slot' });
      return;
    }
    setLoading(true);
    try {
      await axiosInstance.post('/leads/appointments', {
        leadId,
        appointmentDate: formatDate(selectedDate),
        appointmentTime: selectedSlot,
        description: description.trim(),
      });
      Toast.show({
        type: 'success',
        text1: '✅ Appointment Booked!',
        text2: `${leadName} — ${displayDate(selectedDate)} at ${displaySlotTime(selectedSlot)}`,
        visibilityTime: 3000,
      });
      navigation.goBack();
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Could not book appointment';
      if (err?.response?.status === 409) {
        // Someone else just took this slot — refresh so the grid reflects reality.
        if (selectedDate) {
          fetchSlots(formatDate(selectedDate)).then((res) => {
            if (res) setSlots(res.slots);
          });
        }
        setSelectedSlot(null);
      }
      Toast.show({ type: 'error', text1: 'Error ❌', text2: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardSafeView style={{ flex: 1 }}>

        {/* ── Header ── */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Book Appointment</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">

          {/* ── Lead Card ── */}
          <View style={styles.leadCard}>
            <View style={styles.leadAvatar}>
              <Text style={styles.avatarText}>{(leadName || 'L')[0].toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.leadName}>{leadName}</Text>
              <Text style={styles.leadPhone}>{leadPhone}</Text>
            </View>
            <View style={styles.bookedBadge}>
              <Text style={styles.bookedBadgeText}>Booked</Text>
            </View>
          </View>

          {/* ── Section title ── */}
          <Text style={styles.sectionTitle}>Appointment Details</Text>

          {/* ── Date picker button ── */}
          <PickerButton
            icon="calendar"
            label="Date *"
            value={selectedDate ? displayDate(selectedDate) : ''}
            placeholder="Select appointment date"
            onPress={() => setShowDatePicker(true)}
          />

          {/* ── Date picker (native inline on Android, sheet on iOS, HTML input on web) ── */}
          {showDatePicker && (
            <CrossPlatformDateTimePicker
              visible={showDatePicker}
              value={selectedDate ?? today}
              mode="date"
              title="Select Date"
              minimumDate={today}
              onChange={(selected) => setSelectedDate(selected)}
              onClose={() => setShowDatePicker(false)}
            />
          )}

          {/* ── Available time slots (from admin's schedule) ── */}
          {selectedDate && (
            <View style={{ gap: 8 }}>
              <Text style={pickerStyles.label}>Time *</Text>

              {slotsLoading ? (
                <View style={styles.slotLoadingBox}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={styles.slotLoadingText}>Checking availability...</Text>
                </View>
              ) : !isWorkingDay ? (
                <View style={styles.slotEmptyBox}>
                  <Ionicons name="moon-outline" size={20} color={colors.textLight} />
                  <Text style={styles.slotEmptyText}>
                    Not available on {selectedDate.toLocaleDateString('en-IN', { weekday: 'long' })}s. Pick another date.
                  </Text>
                </View>
              ) : slots.length === 0 ? (
                <View style={styles.slotEmptyBox}>
                  <Ionicons name="alert-circle-outline" size={20} color={colors.textLight} />
                  <Text style={styles.slotEmptyText}>No slots configured for this day.</Text>
                </View>
              ) : (
                <View style={styles.slotGrid}>
                  {slots.map((slot) => {
                    const isSelected = selectedSlot === slot.time;
                    return (
                      <TouchableOpacity
                        key={slot.time}
                        disabled={!slot.available}
                        style={[
                          styles.slotPill,
                          !slot.available && styles.slotPillDisabled,
                          isSelected && styles.slotPillSelected,
                        ]}
                        onPress={() => setSelectedSlot(slot.time)}
                      >
                        <Text style={[
                          styles.slotPillText,
                          !slot.available && styles.slotPillTextDisabled,
                          isSelected && styles.slotPillTextSelected,
                        ]}>
                          {displaySlotTime(slot.time)}
                        </Text>
                        {slot.reason === 'break' && (
                          <Text style={styles.slotPillSubtext}>Break</Text>
                        )}
                        {slot.reason === 'booked' && (
                          <Text style={styles.slotPillSubtext}>Booked</Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          {/* ── Summary chip (shows after both selected) ── */}
          {selectedDate && selectedSlot && (
            <View style={styles.summaryChip}>
              <Ionicons name="checkmark-circle" size={18} color="#059669" />
              <Text style={styles.summaryText}>
                {displayDate(selectedDate)}  •  {displaySlotTime(selectedSlot)}
              </Text>
            </View>
          )}

          {/* ── Description ── */}
          <View style={{ gap: 6 }}>
            <Text style={pickerStyles.label}>Description / Notes</Text>
            <TextInput
              style={styles.textArea}
              placeholder="Add office address, required documents, meeting instructions..."
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              placeholderTextColor={colors.textLight}
            />
          </View>

          {/* ── Info box ── */}
          <View style={styles.infoBox}>
            <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
            <Text style={styles.infoText}>
              Booking this appointment will set the lead status to{' '}
              <Text style={{ fontWeight: '700' }}>Booked</Text> and it will appear in Admin's Appointments section.
            </Text>
          </View>

          {/* ── Submit ── */}
          <TouchableOpacity
            style={[styles.bookBtn, loading && { opacity: 0.65 }]}
            onPress={handleBook}
            disabled={loading}
            activeOpacity={0.8}
          >
            <Ionicons name="checkmark-circle" size={22} color="#fff" />
            <Text style={styles.bookBtnText}>{loading ? 'Booking...' : 'Confirm Appointment'}</Text>
          </TouchableOpacity>

        </ScrollView>
      </KeyboardSafeView>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6F9' },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.md, paddingVertical: 14,
    backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  backBtn: { width: 36, height: 36, justifyContent: 'center' },
  headerTitle: { fontSize: typography.lg, fontWeight: '700' as any, color: colors.textPrimary },

  content: { padding: spacing.md, gap: 16, paddingBottom: 40 },

  leadCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: colors.white, borderRadius: 16, padding: 16,
    elevation: 3,
    shadowColor: '#000', shadowOpacity: 0.07, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
  },
  leadAvatar: {
    width: 46, height: 46, borderRadius: 23,
    backgroundColor: '#05966920', justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { fontSize: 20, fontWeight: '800' as any, color: '#059669' },
  leadName: { fontSize: typography.md, fontWeight: '700' as any, color: colors.textPrimary },
  leadPhone: { fontSize: typography.xs, color: colors.textSecondary, marginTop: 2 },
  bookedBadge: {
    backgroundColor: '#05966918', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
  },
  bookedBadgeText: { fontSize: typography.xs, color: '#059669', fontWeight: '700' as any },

  sectionTitle: {
    fontSize: typography.md, fontWeight: '700' as any, color: colors.textPrimary, marginTop: 4,
  },

  slotLoadingBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.white, borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: colors.border,
  },
  slotLoadingText: { fontSize: typography.sm, color: colors.textSecondary },
  slotEmptyBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: '#FFF8E1', borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: '#FCD34D',
  },
  slotEmptyText: { flex: 1, fontSize: typography.sm, color: '#92600A' },
  slotGrid: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 10,
  },
  slotPill: {
    minWidth: '30%', alignItems: 'center',
    backgroundColor: colors.white, borderRadius: 12,
    borderWidth: 1.5, borderColor: colors.border,
    paddingVertical: 10, paddingHorizontal: 8,
  },
  slotPillDisabled: {
    backgroundColor: '#F3F4F6', borderColor: '#E5E7EB',
  },
  slotPillSelected: {
    backgroundColor: '#05966915', borderColor: '#059669',
  },
  slotPillText: { fontSize: typography.sm, fontWeight: '600' as any, color: colors.textPrimary },
  slotPillTextDisabled: { color: colors.textLight, textDecorationLine: 'line-through' },
  slotPillTextSelected: { color: '#059669' },
  slotPillSubtext: { fontSize: 10, color: colors.textLight, marginTop: 1 },
  summaryChip: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#05966912', borderRadius: 12, padding: 12,
    borderWidth: 1, borderColor: '#05966930',
  },
  summaryText: { fontSize: typography.sm, fontWeight: '600' as any, color: '#059669' },

  textArea: {
    backgroundColor: colors.white, borderRadius: 14,
    borderWidth: 1.5, borderColor: colors.border,
    padding: 14, fontSize: typography.sm, color: colors.textPrimary, minHeight: 110,
  },

  infoBox: {
    flexDirection: 'row', gap: 8, alignItems: 'flex-start',
    backgroundColor: colors.primary + '10', borderRadius: 12, padding: 12,
  },
  infoText: { flex: 1, fontSize: typography.xs, color: colors.textPrimary, lineHeight: 18 },

  bookBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: '#059669', borderRadius: 16, paddingVertical: 17, marginTop: 4,
    elevation: 3,
    shadowColor: '#059669', shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
  },
  bookBtnText: { color: '#fff', fontSize: typography.md, fontWeight: '700' as any },
});