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



const PHONE_REGEX = /^\d{10}$/;
const EMPTY_FORM = {
  name: '', primaryPhone: '', secondaryPhone: '',
  email: '', city: '',
};

// ─────────────────────────────────────────────
// HighlightText — highlights matched query inside a string
// ─────────────────────────────────────────────
interface Employee { _id: string; name: string; }
export default function AddLeadModal({
  visible, onClose, onSuccess,
}: {
  visible: boolean;
  onClose: () => void;
  onSuccess: (leadName: string) => void;
}) {
  const { createLead } = useLeadStore();
  const { fields: customFields, fetchFields } = useCustomFieldStore();
  const insets = useSafeAreaInsets();

  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<typeof EMPTY_FORM & { assignedTo: string }> & Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [customFieldValues, setCustomFieldValues] = useState<Record<string, any>>({});

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [empLoading, setEmpLoading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    fetchFields();
    setEmpLoading(true);
    axiosInstance.get('/admin/employees')
      .then((res) => {
        const list: Employee[] = Array.isArray(res.data)
          ? res.data
          : res.data.employees ?? [];
        setEmployees(list);
      })
      .catch(() => { })
      .finally(() => setEmpLoading(false));
  }, [visible]);

  const setField = (field: keyof typeof EMPTY_FORM) => (val: string) => {
    setForm((prev) => ({ ...prev, [field]: val }));
    setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const setCustomFieldValue = (key: string, value: any) => {
    setCustomFieldValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const resetAndClose = () => {
    setForm(EMPTY_FORM);
    setErrors({});
    setIsSubmitting(false);
    setSelectedEmployee(null);
    setCustomFieldValues({});
    onClose();
  };

  const handleSubmit = async () => {
    const errs: any = {};
    if (!form.name.trim()) errs.name = 'Name is required';
    if (!form.primaryPhone.trim()) errs.primaryPhone = 'Primary phone is required';
    else if (!PHONE_REGEX.test(form.primaryPhone)) errs.primaryPhone = 'Must be a valid 10-digit number';
    if (form.secondaryPhone.trim()) {
      if (!PHONE_REGEX.test(form.secondaryPhone)) errs.secondaryPhone = 'Must be a valid 10-digit number';
      else if (form.secondaryPhone === form.primaryPhone) errs.secondaryPhone = 'Cannot match primary phone';
    }
    if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      errs.email = 'Invalid email';
    }
    for (const field of customFields) {
      if (field.required) {
        const v = customFieldValues[field.key];
        if (v === undefined || v === null || String(v).trim() === '') {
          errs[field.key] = `${field.label} is required`;
        }
      }
    }
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }

    setIsSubmitting(true);
    try {
      await createLead({
        name: form.name.trim(),
        primaryPhone: form.primaryPhone.trim(),
        secondaryPhone: form.secondaryPhone.trim() || undefined,
        email: form.email.trim() || undefined,
        city: form.city.trim() || undefined,
        source: 'Manual',
        assignedTo: selectedEmployee?._id,
        customFields: Object.keys(customFieldValues).length ? customFieldValues : undefined,
      });
      onSuccess(form.name.trim());
      resetAndClose();
    } catch (err: any) {
      const status = err?.response?.status;
      const msg: string = err?.response?.data?.message || 'Something went wrong';
      if (status === 409) {
        setErrors({
          primaryPhone: 'Lead already exists with this number.',
          secondaryPhone: form.secondaryPhone.trim() ? 'Lead already exists with this number.' : '',
        });
      } else {
        Toast.show({ type: 'error', text1: 'Error', text2: msg, visibilityTime: 3000 });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={resetAndClose}>
      <KeyboardSafeView
        style={addStyles.kav}
      >
        <TouchableOpacity style={addStyles.overlay} activeOpacity={1} onPress={resetAndClose}
          accessibilityRole="button" accessibilityLabel="Close add lead dialog" />

        <View style={addStyles.sheet}>
          <View style={addStyles.handle} />

          <View style={addStyles.sheetHeader}>
            <Text style={addStyles.sheetTitle} accessibilityRole="header">Add New Lead</Text>
            <TouchableOpacity onPress={resetAndClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={addStyles.scroll}
            contentContainerStyle={addStyles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={addStyles.sectionLabel}>REQUIRED</Text>

            <Text style={addStyles.label}>Full Name</Text>
            <TextInput
              style={[addStyles.input, errors.name ? addStyles.inputError : null]}
              accessibilityLabel="Full name"
              placeholder="e.g. Rahul Sharma"
              placeholderTextColor={colors.textLight}
              value={form.name}
              onChangeText={setField('name')}
              autoCapitalize="words"
              maxLength={120}
            />
            {errors.name ? <Text style={addStyles.errText}>{errors.name}</Text> : null}

            <Text style={addStyles.label}>Primary Phone</Text>
            <TextInput
              style={[addStyles.input, errors.primaryPhone ? addStyles.inputError : null]}
              accessibilityLabel="Primary phone"
              placeholder="10-digit mobile number"
              placeholderTextColor={colors.textLight}
              value={form.primaryPhone}
              onChangeText={(v) => setField('primaryPhone')(v.replace(/\D/g, ''))}
              keyboardType="phone-pad"
              maxLength={10}
            />
            {errors.primaryPhone ? <Text style={addStyles.errText}>{errors.primaryPhone}</Text> : null}

            <Text style={[addStyles.sectionLabel, { marginTop: spacing.md }]}>OPTIONAL</Text>

            <Text style={addStyles.label}>Secondary Phone</Text>
            <TextInput
              style={[addStyles.input, errors.secondaryPhone ? addStyles.inputError : null]}
              accessibilityLabel="Secondary phone"
              placeholder="10-digit mobile number"
              placeholderTextColor={colors.textLight}
              value={form.secondaryPhone}
              onChangeText={(v) => setField('secondaryPhone')(v.replace(/\D/g, ''))}
              keyboardType="phone-pad"
              maxLength={10}
            />
            {errors.secondaryPhone ? <Text style={addStyles.errText}>{errors.secondaryPhone}</Text> : null}

            <Text style={addStyles.label}>Email</Text>
            <TextInput
              style={[addStyles.input, errors.email ? addStyles.inputError : null]}
              accessibilityLabel="Email"
              placeholder="e.g. rahul@email.com"
              placeholderTextColor={colors.textLight}
              value={form.email}
              onChangeText={setField('email')}
              keyboardType="email-address"
              autoCapitalize="none"
              maxLength={120}
            />
            {errors.email ? <Text style={addStyles.errText}>{errors.email}</Text> : null}

            <Text style={addStyles.label}>City</Text>
            <TextInput
              style={addStyles.input}
              accessibilityLabel="City"
              placeholder="e.g. Pune"
              placeholderTextColor={colors.textLight}
              value={form.city}
              onChangeText={setField('city')}
              autoCapitalize="words"
              maxLength={80}
            />



            <Text style={[addStyles.sectionLabel, { marginTop: spacing.md }]}>ASSIGN</Text>
            <Text style={addStyles.label}>Assign to Employee</Text>

            {empLoading ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: 8 }} />
            ) : (
              <>
                <TouchableOpacity
                  style={[addStyles.input, addStyles.pickerBtn]}
                  onPress={() => setShowPicker((v) => !v)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showPicker }}
                  accessibilityLabel={`Assign to employee: ${selectedEmployee ? selectedEmployee.name : 'unassigned'}`}
                >
                  <Text style={selectedEmployee ? addStyles.pickerValue : addStyles.pickerPlaceholder}>
                    {selectedEmployee ? selectedEmployee.name : 'Leave unassigned'}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
                </TouchableOpacity>

                {showPicker && (
                  <View style={addStyles.pickerList}>
                    <TouchableOpacity
                      style={addStyles.pickerItem}
                      onPress={() => { setSelectedEmployee(null); setShowPicker(false); }}
                    >
                      <Text style={addStyles.pickerItemText}>— Leave unassigned</Text>
                    </TouchableOpacity>
                    {employees.map((emp) => (
                      <TouchableOpacity
                        key={emp._id}
                        style={[
                          addStyles.pickerItem,
                          selectedEmployee?._id === emp._id && addStyles.pickerItemActive,
                        ]}
                        onPress={() => { setSelectedEmployee(emp); setShowPicker(false); }}
                      >
                        <Text style={[
                          addStyles.pickerItemText,
                          selectedEmployee?._id === emp._id && addStyles.pickerItemTextActive,
                        ]}>
                          {emp.name}
                        </Text>
                        {selectedEmployee?._id === emp._id && (
                          <Ionicons name="checkmark" size={16} color={colors.primary} />
                        )}
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </>
            )}

            {customFields.length > 0 && (
              <>
                <Text style={[addStyles.sectionLabel, { marginTop: spacing.md }]}>ADDITIONAL INFORMATION</Text>
                <DynamicCustomFields
                  fields={customFields}
                  values={customFieldValues}
                  onChange={setCustomFieldValue}
                  errors={errors}
                />
              </>
            )}
          </ScrollView>

          <View style={[addStyles.footer, { paddingBottom: spacing.base + insets.bottom }]}>
            <TouchableOpacity style={addStyles.cancelBtn} onPress={resetAndClose} accessibilityRole="button">
              <Text style={addStyles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[addStyles.saveBtn, isSubmitting && addStyles.btnDisabled]}
              onPress={handleSubmit}
              disabled={isSubmitting}
              accessibilityRole="button"
              accessibilityLabel="Save lead"
              accessibilityState={{ disabled: isSubmitting, busy: isSubmitting }}
            >
              {isSubmitting
                ? <ActivityIndicator color={colors.white} size="small" />
                : <Text style={addStyles.saveText}>Save Lead</Text>
              }
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardSafeView>
    </Modal>
  );
}


// ─────────────────────────────────────────────
// LeadFilterSheet
// ─────────────────────────────────────────────
const addStyles = StyleSheet.create({
  kav: { flex: 1, justifyContent: 'flex-end' },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: '92%',
  },
  handle: {
    width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border,
    alignSelf: 'center', marginTop: spacing.sm, marginBottom: 2,
  },
  sheetHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: spacing.base, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  sheetTitle: { fontSize: typography.lg, fontWeight: typography.bold, color: colors.textPrimary },
  scroll: { flexGrow: 0 },
  scrollContent: { padding: spacing.base, paddingTop: 0 },
  sectionLabel: {
    fontSize: 11, fontWeight: typography.bold, color: colors.textLight,
    letterSpacing: 0.8, marginTop: spacing.md, marginBottom: 2,
  },
  label: {
    fontSize: typography.sm, fontWeight: typography.semiBold,
    color: colors.textPrimary, marginBottom: spacing.xs, marginTop: spacing.md,
  },
  input: {
    backgroundColor: colors.background, borderRadius: 10,
    padding: spacing.md, minHeight: 48, fontSize: typography.base,
    color: colors.textPrimary, borderWidth: 1, borderColor: colors.border,
  },
  inputError: { borderColor: colors.error, backgroundColor: '#FFF5F5' },
  errText: { fontSize: 12, color: colors.error, marginTop: 3, marginLeft: 2 },
  pickerBtn: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  pickerValue: { fontSize: typography.base, color: colors.textPrimary },
  pickerPlaceholder: { fontSize: typography.base, color: colors.textLight },
  pickerList: {
    backgroundColor: colors.white, borderRadius: 10, marginTop: 4,
    borderWidth: 1, borderColor: colors.border, overflow: 'hidden',
  },
  pickerItem: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.md, paddingVertical: spacing.md,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  pickerItemActive: { backgroundColor: colors.primaryLight },
  pickerItemText: { fontSize: typography.base, color: colors.textPrimary },
  pickerItemTextActive: { color: colors.primary, fontWeight: typography.semiBold },
  statusChipRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm,
  },
  statusChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: spacing.sm + 2, paddingVertical: spacing.xs + 2,
    borderRadius: 20, borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: colors.background,
  },
  statusChipDot: { width: 8, height: 8, borderRadius: 4 },
  statusChipText: { fontSize: typography.sm, color: colors.textPrimary },
  footer: {
    flexDirection: 'row', gap: spacing.md,
    padding: spacing.base, borderTopWidth: 1, borderTopColor: colors.border,
  },
  cancelBtn: {
    flex: 1, minHeight: 48, justifyContent: 'center', borderRadius: 12,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center',
  },
  cancelText: { fontSize: typography.base, color: colors.textSecondary, fontWeight: typography.semiBold },
  saveBtn: {
    flex: 2, minHeight: 48, justifyContent: 'center', borderRadius: 12,
    backgroundColor: colors.primary, alignItems: 'center',
  },
  saveText: { fontSize: typography.base, color: colors.white, fontWeight: typography.bold },
  btnDisabled: { opacity: 0.6 },
});
