import React from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { colors } from '../../theme/colors';
import {
  PendingDoc, MAX_DOCS_PER_SAVE, prepareDocument, formatSize, docIcon,
} from '../../utils/propertyDocs';
import type { PropertyDocFile } from '../../store/propertyStore';

type Props = {
  /** Files already saved on the server (edit mode) */
  existing?: PropertyDocFile[];
  /** Newly picked files, uploaded when the property is saved */
  pending: PendingDoc[];
  onPendingChange: (docs: PendingDoc[]) => void;
  onDeleteExisting?: (doc: PropertyDocFile) => void;
  disabled?: boolean;
};

export default function PropertyDocumentsUploader({
  existing = [], pending, onPendingChange, onDeleteExisting, disabled,
}: Props) {
  const [busy, setBusy] = React.useState(false);

  const addAssets = async (assets: { uri: string; name?: string | null; mimeType?: string | null; size?: number | null }[]) => {
    if (!assets.length) return;
    setBusy(true);
    try {
      const next = [...pending];
      const errors: string[] = [];
      for (const a of assets) {
        if (next.length >= MAX_DOCS_PER_SAVE) {
          errors.push(`You can add up to ${MAX_DOCS_PER_SAVE} documents at a time.`);
          break;
        }
        const r = await prepareDocument(a);
        if (r.doc) next.push(r.doc);
        else if (r.error) errors.push(r.error);
      }
      onPendingChange(next);
      if (errors.length) Alert.alert('Some files were skipped', errors.join('\n\n'));
    } finally {
      setBusy(false);
    }
  };

  const pickFiles = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: '*/*', multiple: true, copyToCacheDirectory: true,
      });
      if (res.canceled) return;
      await addAssets(res.assets as any);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not open the file picker');
    }
  };

  const pickPhotos = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { Alert.alert('Permission needed', 'Allow photo access to attach images.'); return; }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'] as any, allowsMultipleSelection: true, quality: 0.8,
      } as any);
      if (res.canceled) return;
      await addAssets(res.assets.map((a: any) => ({
        uri: a.uri, name: a.fileName || `photo-${Date.now()}.jpg`, mimeType: a.mimeType || 'image/jpeg', size: a.fileSize,
      })));
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not open the gallery');
    }
  };

  const scanWithCamera = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { Alert.alert('Permission needed', 'Allow camera access to scan a document.'); return; }
      const res = await ImagePicker.launchCameraAsync({ quality: 0.8 });
      if (res.canceled) return;
      await addAssets(res.assets.map((a: any) => ({
        uri: a.uri, name: `scan-${Date.now()}.jpg`, mimeType: 'image/jpeg', size: a.fileSize,
      })));
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not open the camera');
    }
  };

  const removePending = (idx: number) => onPendingChange(pending.filter((_, i) => i !== idx));

  const confirmDeleteExisting = (d: PropertyDocFile) => {
    Alert.alert('Delete document?', `"${d.name}" will be permanently removed.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => onDeleteExisting?.(d) },
    ]);
  };

  const off = disabled || busy;

  return (
    <View style={st.wrap}>
      <Text style={st.hint}>
        Attach property papers (agreement, 7/12, NOC, photos of documents…). Any format, max 5 MB each.
        Images are compressed automatically. These files are private and are never sent through the WhatsApp property link.
      </Text>

      <View style={st.btnRow}>
        <TouchableOpacity style={[st.btn, off && st.btnOff]} onPress={pickFiles} disabled={off} activeOpacity={0.8}>
          <Ionicons name="document-attach-outline" size={18} color={colors.primary} />
          <Text style={st.btnText}>Files</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[st.btn, off && st.btnOff]} onPress={pickPhotos} disabled={off} activeOpacity={0.8}>
          <Ionicons name="images-outline" size={18} color={colors.primary} />
          <Text style={st.btnText}>Gallery</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[st.btn, off && st.btnOff]} onPress={scanWithCamera} disabled={off} activeOpacity={0.8}>
          <Ionicons name="camera-outline" size={18} color={colors.primary} />
          <Text style={st.btnText}>Camera</Text>
        </TouchableOpacity>
      </View>

      {busy && (
        <View style={st.busyRow}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={st.busyText}>Preparing & compressing…</Text>
        </View>
      )}

      {existing.map((d) => (
        <View key={d._id} style={st.row}>
          <View style={st.iconBox}><Ionicons name={docIcon(d.mimeType, d.name) as any} size={20} color={colors.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={st.name} numberOfLines={1}>{d.name}</Text>
            <Text style={st.meta}>{formatSize(d.size)} • Saved</Text>
          </View>
          {!!onDeleteExisting && (
            <TouchableOpacity onPress={() => confirmDeleteExisting(d)} disabled={disabled} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="trash-outline" size={20} color={colors.error} />
            </TouchableOpacity>
          )}
        </View>
      ))}

      {pending.map((d, i) => (
        <View key={`${d.uri}-${i}`} style={[st.row, st.rowNew]}>
          <View style={st.iconBox}><Ionicons name={docIcon(d.mimeType, d.name) as any} size={20} color={colors.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={st.name} numberOfLines={1}>{d.name}</Text>
            <Text style={st.meta}>{formatSize(d.size)}{d.compressed ? ' • Compressed' : ''} • Uploads on save</Text>
          </View>
          <TouchableOpacity onPress={() => removePending(i)} disabled={disabled} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={22} color={colors.textLight} />
          </TouchableOpacity>
        </View>
      ))}

      {!existing.length && !pending.length && !busy && (
        <Text style={st.empty}>No documents attached yet</Text>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { gap: 10 },
  hint: { fontSize: 12, lineHeight: 17, color: colors.textLight },
  btnRow: { flexDirection: 'row', gap: 10 },
  btn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 12, borderRadius: 12, borderWidth: 1.5, borderColor: colors.primary,
    borderStyle: 'dashed', backgroundColor: colors.white,
  },
  btnOff: { opacity: 0.5 },
  btnText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  busyText: { fontSize: 12, color: colors.textSecondary },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white,
  },
  rowNew: { borderColor: colors.primary, backgroundColor: '#F5F8FF' },
  iconBox: {
    width: 38, height: 38, borderRadius: 10, backgroundColor: '#EEF3FF',
    alignItems: 'center', justifyContent: 'center',
  },
  name: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  meta: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  empty: { fontSize: 12.5, color: colors.textLight, textAlign: 'center', paddingVertical: 4 },
});
