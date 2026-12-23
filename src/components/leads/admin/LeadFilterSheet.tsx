import React, { useState, useEffect, useCallback, useMemo } from 'react';
import KeyboardSafeView from '../../../components/common/KeyboardSafeView';
import {
  View, Text, StyleSheet, FlatList, Platform,
  TouchableOpacity, TextInput, RefreshControl,
  ScrollView, Linking, ActivityIndicator,
  Modal, Pressable, Animated,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useLeadStore } from '../../../store/leadStore';
import { useAdminStore } from '../../../store/adminStore';
import { useCustomFieldStore } from '../../../store/customFieldStore';
import { useLeadCardSettingsStore } from '../../../store/leadCardSettingsStore';
import { DynamicLeadCard } from '../../../components/leads/DynamicLeadCard';
import { DynamicCustomFields } from '../../../components/common';
import { showConfirmModal } from '../../../components/common/ConfirmModal';
import { LeadStatus } from '../../../types/lead.types';
import { keyboardAvoidingBehavior } from '../../../utils/platform';
import { colors } from '../../../theme/colors';
import { typography } from '../../../theme/typography';
import { spacing } from '../../../theme/spacing';
import axiosInstance from '../../../api/axiosInstance';
import Toast from 'react-native-toast-message';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';



export interface LeadFilters {
  dateFrom?: string;   // YYYY-MM-DD
  dateTo?: string;     // YYYY-MM-DD
  customFields?: Record<string, string>; // key -> selected value
}

interface LeadFilterSheetProps {
  visible: boolean;
  onClose: () => void;
  onApply: (filters: LeadFilters) => void;
  initialFilters: LeadFilters;
  customFieldDefs: import('../../store/customFieldStore').CustomFieldDefinition[];
  leads: any[];
}

const fmt = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
const parseDate = (s?: string) => (s ? new Date(s) : undefined);

export default function LeadFilterSheet({ visible, onClose, onApply, initialFilters, customFieldDefs, leads }: LeadFilterSheetProps) {
  const insets = useSafeAreaInsets();

  const [dateFrom, setDateFrom] = React.useState<Date | undefined>(parseDate(initialFilters.dateFrom));
  const [dateTo, setDateTo] = React.useState<Date | undefined>(parseDate(initialFilters.dateTo));
  const [cfValues, setCfValues] = React.useState<Record<string, string>>(initialFilters.customFields ?? {});
  const [openDropdown, setOpenDropdown] = React.useState<string | null>(null);

  // Android date picker state
  const [showFromPicker, setShowFromPicker] = React.useState(false);
  const [showToPicker, setShowToPicker] = React.useState(false);

  // Sync when sheet reopens with new initialFilters
  React.useEffect(() => {
    if (visible) {
      setDateFrom(parseDate(initialFilters.dateFrom));
      setDateTo(parseDate(initialFilters.dateTo));
      setCfValues(initialFilters.customFields ?? {});
      setOpenDropdown(null);
    }
  }, [visible]);

  // Show all active custom fields
  const allCustomFields = React.useMemo(
    () => customFieldDefs.filter((f) => f.isActive !== false),
    [customFieldDefs]
  );

  // For text/number fields — derive unique values from existing leads data
  const customFieldOptions = React.useMemo(() => {
    const map: Record<string, string[]> = {};
    allCustomFields.forEach((f) => {
      if (f.type === 'text' || f.type === 'number') {
        const seen = new Set<string>();
        leads.forEach((l) => {
          const val = l.customFields?.[f.key];
          if (val !== undefined && val !== null && String(val).trim()) {
            seen.add(String(val).trim());
          }
        });
        map[f.key] = Array.from(seen).sort((a, b) =>
          a.localeCompare(b, undefined, { sensitivity: 'base' })
        );
      }
    });
    return map;
  }, [allCustomFields, leads]);

  // Count active filters for badge
  const activeCount =
    (dateFrom ? 1 : 0) + (dateTo ? 1 : 0) +
    Object.values(cfValues).filter(Boolean).length;

  const handleApply = () => {
    onApply({
      dateFrom: dateFrom ? fmt(dateFrom) : undefined,
      dateTo: dateTo ? fmt(dateTo) : undefined,
      customFields: Object.keys(cfValues).length ? cfValues : undefined,
    });
    onClose();
  };

  const handleReset = () => {
    setDateFrom(undefined);
    setDateTo(undefined);
    setCfValues({});
    setOpenDropdown(null);
  };

  const DateRow = ({ label, value, onPress }: { label: string; value?: Date; onPress: () => void }) => (
    <TouchableOpacity style={fStyles.dateRow} onPress={onPress} activeOpacity={0.7}>
      <Ionicons name="calendar-outline" size={18} color={value ? colors.primary : colors.textSecondary} />
      <Text style={[fStyles.dateText, value && fStyles.dateTextActive]}>
        {value ? fmt(value) : label}
      </Text>
      {value && (
        <TouchableOpacity onPress={(e) => { e.stopPropagation(); }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="close-circle" size={16} color={colors.textSecondary} />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );

  const DropdownField = ({ fieldKey, label, options, value, onChange }: {
    fieldKey: string; label: string; options: string[]; value: string; onChange: (v: string) => void;
  }) => {
    const isOpen = openDropdown === fieldKey;
    return (
      <View style={fStyles.dropdownWrapper}>
        <TouchableOpacity
          style={[fStyles.dropdownTrigger, value && fStyles.dropdownTriggerActive]}
          onPress={() => setOpenDropdown(isOpen ? null : fieldKey)}
          activeOpacity={0.8}
        >
          <Text style={[fStyles.dropdownLabel, value && fStyles.dropdownLabelActive]} numberOfLines={1}>
            {value || label}
          </Text>
          <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={16}
            color={value ? colors.primary : colors.textSecondary} />
        </TouchableOpacity>
        {isOpen && (
          <View style={fStyles.dropdownList}>
            <TouchableOpacity style={fStyles.dropdownItem} onPress={() => { onChange(''); setOpenDropdown(null); }}>
              <Text style={fStyles.dropdownItemTextMuted}>— Clear</Text>
            </TouchableOpacity>
            {options.map((opt) => (
              <TouchableOpacity key={opt} style={[fStyles.dropdownItem, value === opt && fStyles.dropdownItemActive]}
                onPress={() => { onChange(opt); setOpenDropdown(null); }}>
                <Text style={[fStyles.dropdownItemText, value === opt && fStyles.dropdownItemTextActive]}>{opt}</Text>
                {value === opt && <Ionicons name="checkmark" size={16} color={colors.primary} />}
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={fStyles.overlay} onPress={onClose} />
      <KeyboardSafeView style={fStyles.sheetWrap}>
        <View style={[fStyles.sheet, { paddingBottom: insets.bottom + 8 }]}>
          {/* Handle */}
          <View style={fStyles.handle} />

          {/* Title row */}
          <View style={fStyles.titleRow}>
            <Text style={fStyles.title}>Advanced Filters</Text>
            {activeCount > 0 && (
              <View style={fStyles.badge}><Text style={fStyles.badgeText}>{activeCount}</Text></View>
            )}
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView style={fStyles.scroll} contentContainerStyle={fStyles.scrollContent}
            showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

            {/* Date Range */}
            <Text style={fStyles.sectionLabel}>DATE RANGE</Text>
            <View style={fStyles.dateGroup}>
              <View style={{ flex: 1 }}>
                <Text style={fStyles.inputLabel}>From</Text>
                <>
                  <DateRow label="Select date" value={dateFrom} onPress={() => setShowFromPicker(true)} />
                  {showFromPicker && (
                    <DateTimePicker value={dateFrom ?? new Date()} mode="date"
                      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                      maximumDate={dateTo ?? new Date()}
                      onChange={(_, d) => { setShowFromPicker(false); if (d) setDateFrom(d); }} />
                  )}
                </>
              </View>
              <View style={fStyles.dateSep}><Text style={fStyles.dateSepText}>→</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={fStyles.inputLabel}>To</Text>
                <>
                  <DateRow label="Select date" value={dateTo} onPress={() => setShowToPicker(true)} />
                  {showToPicker && (
                    <DateTimePicker value={dateTo ?? new Date()} mode="date"
                      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                      minimumDate={dateFrom} maximumDate={new Date()}
                      onChange={(_, d) => { setShowToPicker(false); if (d) setDateTo(d); }} />
                  )}
                </>
              </View>
            </View>

            {/* Custom fields — all types */}
            {allCustomFields.length > 0 && (
              <>
                <Text style={fStyles.sectionLabel}>CUSTOM FIELDS</Text>
                {allCustomFields.map((f) => (
                  <View key={f._id} style={{ marginBottom: spacing.sm }}>
                    <Text style={fStyles.inputLabel}>{f.label}</Text>

                    {f.type === 'select' && Array.isArray(f.options) && f.options.length > 0 ? (
                      <DropdownField
                        fieldKey={f.key} label={`All — ${f.label}`}
                        options={f.options} value={cfValues[f.key] ?? ''}
                        onChange={(v) => setCfValues((prev) => ({ ...prev, [f.key]: v }))}
                      />
                    ) : f.type === 'date' ? (
                      <>
                        <TouchableOpacity
                          style={fStyles.dateRow}
                          onPress={() => setOpenDropdown(openDropdown === f.key ? null : f.key)}
                          activeOpacity={0.7}
                        >
                          <Ionicons name="calendar-outline" size={18}
                            color={cfValues[f.key] ? colors.primary : colors.textSecondary} />
                          <Text style={[fStyles.dateText, cfValues[f.key] && fStyles.dateTextActive]}>
                            {cfValues[f.key] || `Select ${f.label}`}
                          </Text>
                          {cfValues[f.key] && (
                            <TouchableOpacity onPress={() => setCfValues((prev) => ({ ...prev, [f.key]: '' }))}
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                              <Ionicons name="close-circle" size={16} color={colors.textSecondary} />
                            </TouchableOpacity>
                          )}
                        </TouchableOpacity>
                        {openDropdown === f.key && (
                          <DateTimePicker
                            value={cfValues[f.key] ? new Date(cfValues[f.key]) : new Date()}
                            mode="date" display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                            onChange={(_, d) => {
                              setOpenDropdown(null);
                              if (d) setCfValues((prev) => ({ ...prev, [f.key]: fmt(d) }));
                            }}
                          />
                        )}
                      </>
                    ) : (
                      // text / number — dropdown from existing lead data
                      // if no data yet, fallback to text input
                      (customFieldOptions[f.key] ?? []).length > 0 ? (
                        <DropdownField
                          fieldKey={f.key} label={`All — ${f.label}`}
                          options={customFieldOptions[f.key]}
                          value={cfValues[f.key] ?? ''}
                          onChange={(v) => setCfValues((prev) => ({ ...prev, [f.key]: v }))}
                        />
                      ) : (
                        <TextInput
                          style={fStyles.textInput}
                          placeholder={`No data yet for ${f.label}`}
                          placeholderTextColor={colors.textLight}
                          keyboardType={f.type === 'number' ? 'numeric' : 'default'}
                          value={cfValues[f.key] ?? ''}
                          onChangeText={(v) => setCfValues((prev) => ({ ...prev, [f.key]: v }))}
                        />
                      )
                    )}
                  </View>
                ))}
              </>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={fStyles.footer}>
            <TouchableOpacity style={fStyles.resetBtn} onPress={handleReset}>
              <Text style={fStyles.resetText}>Reset</Text>
            </TouchableOpacity>
            <TouchableOpacity style={fStyles.applyBtn} onPress={handleApply}>
              <Text style={fStyles.applyText}>Apply Filters</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}

const fStyles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: '92%',
    flex: 1,
  },
  handle: {
    width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border,
    alignSelf: 'center', marginTop: spacing.sm, marginBottom: 4,
  },
  titleRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    paddingHorizontal: spacing.base, paddingVertical: spacing.md,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  title: { flex: 1, fontSize: typography.lg, fontWeight: typography.bold, color: colors.textPrimary },
  badge: {
    backgroundColor: colors.primary, borderRadius: 10,
    paddingHorizontal: 7, paddingVertical: 2,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: colors.white },
  scroll: { flex: 1 },
  scrollContent: { padding: spacing.base, gap: spacing.sm },
  sectionLabel: {
    fontSize: 11, fontWeight: '700', color: colors.textLight,
    letterSpacing: 0.8, marginTop: spacing.md, marginBottom: spacing.xs,
  },
  inputLabel: {
    fontSize: typography.sm, fontWeight: typography.semiBold,
    color: colors.textSecondary, marginBottom: 4,
  },
  dateGroup: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  dateSep: { paddingBottom: 10 },
  dateSepText: { fontSize: typography.lg, color: colors.textSecondary },
  dateRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    borderWidth: 1, borderColor: colors.border, borderRadius: 10,
    padding: spacing.sm, backgroundColor: colors.background,
    minHeight: 44,
  },
  dateText: { flex: 1, fontSize: typography.sm, color: colors.textLight },
  dateTextActive: { color: colors.primary, fontWeight: '600' },
  textInput: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 10,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2,
    backgroundColor: colors.background, minHeight: 44,
    fontSize: typography.sm, color: colors.textPrimary,
  },
  dropdownWrapper: { zIndex: 10 },
  dropdownTrigger: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    borderWidth: 1, borderColor: colors.border, borderRadius: 10,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2,
    backgroundColor: colors.background, minHeight: 44,
  },
  dropdownTriggerActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight + '30' },
  dropdownLabel: { flex: 1, fontSize: typography.sm, color: colors.textLight },
  dropdownLabelActive: { color: colors.primary, fontWeight: '600' },
  dropdownList: {
    marginTop: 4,
    backgroundColor: colors.white, borderRadius: 10,
    borderWidth: 1, borderColor: colors.border,
    elevation: 6, shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.12, shadowRadius: 6,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.md, minHeight: 48,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  dropdownItemActive: { backgroundColor: colors.primaryLight },
  dropdownItemText: { fontSize: typography.sm, color: colors.textPrimary },
  dropdownItemTextActive: { color: colors.primary, fontWeight: '700' },
  dropdownItemTextMuted: { fontSize: typography.sm, color: colors.textSecondary, fontStyle: 'italic' },
  footer: {
    flexDirection: 'row', gap: spacing.md,
    padding: spacing.base, borderTopWidth: 1, borderTopColor: colors.border,
  },
  resetBtn: {
    flex: 1, paddingVertical: spacing.md, borderRadius: 12,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center',
  },
  resetText: { fontSize: typography.base, color: colors.textSecondary, fontWeight: typography.semiBold },
  applyBtn: {
    flex: 2, paddingVertical: spacing.md, borderRadius: 12,
    backgroundColor: colors.primary, alignItems: 'center',
  },
  applyText: { fontSize: typography.base, color: colors.white, fontWeight: typography.bold },
});

// ─────────────────────────────────────────────
// Main Screen
// ─────────────────────────────────────────────
