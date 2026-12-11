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

const QUICK = [
  { key: 'booked', label: 'Booked / token paid' },
  { key: 'interested', label: 'Interested' },
  { key: 'negotiation', label: 'Negotiating price' },
  { key: 'follow_up', label: 'Needs follow-up' },
  { key: 'think', label: 'Needs time to decide' },
  { key: 'family_visit', label: 'Will visit again with family' },
  { key: 'documents', label: 'Documents / finance pending' },
  { key: 'other_option', label: 'Comparing other options' },
  { key: 'budget', label: 'Budget mismatch' },
  { key: 'not_interested', label: 'Not interested' },
];

export default function VisitCompleteScreen() {
  const navigation = useNavigation<any>();
  const { visit } = useRoute<any>().params as { visit: Visit };

  const [quick, setQuick] = React.useState<string | null>(null);
  const [text, setText] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const submit = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const label = QUICK.find((q) => q.key === quick)?.label;
      const details = [label, text.trim()].filter(Boolean).join(' — ');
      await axiosInstance.patch(`/visitors/${visit._id}/outcome`, {
        action: 'completed',
        details,
      });
      Toast.show({ type: 'success', text1: 'Visit marked as completed' });
      navigation.goBack();
    } catch (err: any) {
      Toast.show({ type: 'error', text1: 'Could not update visit', text2: apiError(err, 'Please try again') });
      if (err?.response?.status === 409) navigation.goBack();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={f.screen} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FormHeader title="Visit completed" subtitle="Add how it went (optional)" onBack={() => navigation.goBack()} />
        <ScrollView contentContainerStyle={f.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <LeadSummary visit={visit} />

          <FieldLabel>How did it go?</FieldLabel>
          <ChipGroup options={QUICK} value={quick} onChange={setQuick} />

          <FieldLabel>Details</FieldLabel>
          <TextInput
            style={f.input}
            value={text}
            onChangeText={setText}
            placeholder="What was discussed? Any next step?"
            placeholderTextColor={colors.textLight}
            multiline
            maxLength={1000}
          />
          <Text style={f.caption}>This is saved in the lead's timeline.</Text>

          <HintBanner text="This visit will move to the Done tab." />
        </ScrollView>
        <FooterButton label="Mark as completed" color={vc.success} loading={saving} onPress={submit} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
