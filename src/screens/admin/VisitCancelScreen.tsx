import React from 'react';
import { Text, TextInput, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import axiosInstance from '../../api/axiosInstance';
import { colors } from '../../theme/colors';
import { vc } from '../../constants/visitTheme';
import { Visit } from '../../types/visit.types';
import { apiError } from '../../utils/visitUtils';
import {
  FormHeader, LeadSummary, FieldLabel, ChipGroup, HintBanner, FooterButton, formStyles as f,
} from '../../components/visits/VisitFormParts';

const REASONS = [
  { key: 'not_available', label: 'Customer not available' },
  { key: 'unreachable', label: "Can't reach customer" },
  { key: 'no_show', label: 'Customer did not show up' },
  { key: 'not_interested', label: 'Not interested anymore' },
  { key: 'changed_plan', label: 'Changed plan / postponed buying' },
  { key: 'budget', label: 'Budget does not match' },
  { key: 'location', label: 'Location / project not suitable' },
  { key: 'bought_elsewhere', label: 'Bought / booked elsewhere' },
  { key: 'finance', label: 'Loan / finance issue' },
  { key: 'family', label: 'Family not agreed' },
  { key: 'wrong_lead', label: 'Wrong or duplicate lead' },
  { key: 'other', label: 'Other' },
];

export default function VisitCancelScreen() {
  const navigation = useNavigation<any>();
  const { visit } = useRoute<any>().params as { visit: Visit };

  const [reasonKey, setReasonKey] = React.useState<string | null>(null);
  const [text, setText] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const label = REASONS.find((r) => r.key === reasonKey)?.label;
  // backend: reason kam se kam 3 characters ka hona chahiye
  const reason = [label, text.trim()].filter(Boolean).join(' — ');
  const ready = !!reasonKey && reason.length >= 3 && (reasonKey !== 'other' || text.trim().length >= 3);

  const submit = async () => {
    if (!ready || saving) return;
    setSaving(true);
    try {
      await axiosInstance.patch(`/visitors/${visit._id}/outcome`, {
        action: 'cancelled',
        reason,
      });
      Toast.show({ type: 'success', text1: 'Visit cancelled' });
      navigation.goBack();
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Could not cancel visit', text2: apiError(err, 'Please try again') });
      if (err?.response?.status === 409) navigation.goBack();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={f.screen} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FormHeader title="Cancel visit" subtitle="Tell us why it won't happen" onBack={() => navigation.goBack()} />
        <ScrollView contentContainerStyle={f.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <LeadSummary visit={visit} />

          <FieldLabel>Reason</FieldLabel>
          <ChipGroup options={REASONS} value={reasonKey} onChange={setReasonKey} />

          <FieldLabel>{reasonKey === 'other' ? 'Add the reason' : 'Add a note (optional)'}</FieldLabel>
          <TextInput
            style={f.input}
            value={text}
            onChangeText={setText}
            placeholder="Anything the team should know?"
            placeholderTextColor={colors.textLight}
            multiline
            maxLength={1000}
          />

          <HintBanner text="This visit will move to the Cancelled tab." />
        </ScrollView>
        <FooterButton label="Cancel visit" color={vc.danger} disabled={!ready} loading={saving} onPress={submit} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
