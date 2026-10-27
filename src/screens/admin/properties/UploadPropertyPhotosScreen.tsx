import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Image, ActivityIndicator, Alert, Platform, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import * as ImagePicker from 'expo-image-picker';
import axiosInstance from '../../../api/axiosInstance';
import { usePropertyStore } from '../../../store/propertyStore';
import { colors } from '../../../theme/colors';
import { typography } from '../../../theme/typography';
import { spacing } from '../../../theme/spacing';

const { width } = Dimensions.get('window');
const PHOTO_SIZE = Platform.OS === 'web' ? 112 : Math.min(132, (width - spacing.base * 2 - spacing.sm * 2) / 3);

interface PickedPhoto {
  uri: string;
  fileName: string;
  mimeType: string;
  file?: any;
}

export default function UploadPropertyPhotosScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { propertyId, isEdit } = route.params as { propertyId: string; isEdit?: boolean };

  const { getPropertyById } = usePropertyStore();

  const [existingPhotos, setExistingPhotos] = useState<string[]>([]);
  const [newPhotos, setNewPhotos] = useState<PickedPhoto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [deletingUrl, setDeletingUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const webInputRef = useRef<any>(null);

  useEffect(() => {
    getPropertyById(propertyId)
      .then((p) => setExistingPhotos(p.photos || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const pickImages = async () => {
    if (Platform.OS === 'web') {
      webInputRef.current?.click();
      return;
    }

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Toast.show({ type: 'error', text1: 'Gallery permission needed' });
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.length) {
      const picked: PickedPhoto[] = result.assets.map((a, i) => ({
        uri: a.uri,
        fileName: a.fileName || `photo_${Date.now()}_${i}.jpg`,
        mimeType: a.mimeType || 'image/jpeg',
      }));
      setNewPhotos((prev) => [...prev, ...picked]);
    }
  };

  const handleWebFilesSelected = (event: any) => {
    const files: FileList | null = event?.target?.files;
    if (!files || files.length === 0) return;
    const picked: PickedPhoto[] = Array.from(files).map((file: any) => ({
      uri: URL.createObjectURL(file),
      fileName: file.name || `photo_${Date.now()}.jpg`,
      mimeType: file.type || 'image/jpeg',
      file,
    }));
    setNewPhotos((prev) => [...prev, ...picked]);
    event.target.value = '';
  };

  const removeNew = (idx: number) => {
    setNewPhotos((prev) => {
      const photo = prev[idx];
      if (Platform.OS === 'web' && photo?.uri?.startsWith('blob:')) {
        URL.revokeObjectURL(photo.uri);
      }
      return prev.filter((_, i) => i !== idx);
    });
  };

  const removeExisting = (url: string) => {
    Alert.alert('Delete Photo', 'Are you sure you want to remove this photo?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            setDeletingUrl(url);
            await axiosInstance.delete(`/property-crm/properties/${propertyId}/photos`, {
              data: { url },
            });
            setExistingPhotos((prev) => prev.filter((u) => u !== url));
            Toast.show({ type: 'success', text1: 'Photo deleted' });
          } catch {
            Toast.show({ type: 'error', text1: 'Delete failed' });
          } finally {
            setDeletingUrl(null);
          }
        },
      },
    ]);
  };

  const handleSave = async () => {
    if (newPhotos.length === 0) {
      navigation.navigate('PropertyDetail', { propertyId });
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      newPhotos.forEach((p) => {
        if (Platform.OS === 'web' && p.file) {
          formData.append('photos', p.file, p.fileName);
        } else {
          formData.append('photos', {
            uri: p.uri,
            name: p.fileName,
            type: p.mimeType,
          } as any);
        }
      });

      const uploadedCount = newPhotos.length;

      // On web, let the browser/Axios set the multipart boundary automatically.
      // Manually setting Content-Type can result in a malformed multipart request.
      await axiosInstance.post(
        `/property-crm/properties/${propertyId}/photos`,
        formData,
        {
          headers: Platform.OS === 'web'
            ? {}
            : { 'Content-Type': 'multipart/form-data' },
          transformRequest: (data) => data, // keep FormData intact
        }
      );

      // Refresh the property store before returning so the detail screen can
      // show the server-saved photo URLs instead of stale cached data.
      try {
        const refreshedProperty = await getPropertyById(propertyId);
        if (refreshedProperty?.photos) {
          setExistingPhotos(refreshedProperty.photos);
        }
      } catch {
        // The upload request succeeded; a refresh failure should not report
        // the upload itself as failed.
      }

      if (Platform.OS === 'web') {
        newPhotos.forEach((photo) => {
          if (photo.uri.startsWith('blob:')) URL.revokeObjectURL(photo.uri);
        });
      }

      setNewPhotos([]);
      Toast.show({ type: 'success', text1: `${uploadedCount} photo${uploadedCount > 1 ? 's' : ''} uploaded! 🎉` });
      navigation.navigate('PropertyDetail', { propertyId });
    } catch (err: any) {
      Toast.show({ type: 'error', text1: err?.response?.data?.message || 'Upload failed. Try again.' });
    } finally {
      setUploading(false);
    }
  };

  const totalPhotos = existingPhotos.length + newPhotos.length;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {Platform.OS === 'web' && React.createElement('input', {
        ref: webInputRef,
        type: 'file',
        accept: 'image/*',
        multiple: true,
        onChange: handleWebFilesSelected,
        style: { display: 'none' },
      } as any)}

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Property Photos</Text>
        <View style={{ width: 36 }} />
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading photos...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Stats bar */}
          <View style={styles.statsBar}>
            <View style={styles.statItem}>
              <Text style={styles.statNum}>{existingPhotos.length}</Text>
              <Text style={styles.statLabel}>Uploaded</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={[styles.statNum, { color: newPhotos.length > 0 ? colors.success : colors.textSecondary }]}>
                {newPhotos.length}
              </Text>
              <Text style={styles.statLabel}>New</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statNum}>{totalPhotos}</Text>
              <Text style={styles.statLabel}>Total</Text>
            </View>
          </View>

          {/* Photo Grid */}
          {totalPhotos > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Photos</Text>
              <View style={styles.grid}>
                {existingPhotos.map((url) => (
                  <View key={url} style={styles.photoWrap}>
                    <Image source={{ uri: url }} style={styles.photo} resizeMode="cover" />
                    {deletingUrl === url ? (
                      <View style={styles.deletingOverlay}>
                        <ActivityIndicator color="#fff" size="small" />
                      </View>
                    ) : (
                      <TouchableOpacity style={styles.removeBtn} onPress={() => removeExisting(url)}>
                        <Ionicons name="close-circle" size={24} color="#EF4444" />
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
                {newPhotos.map((p, i) => (
                  <View key={i} style={styles.photoWrap}>
                    <Image source={{ uri: p.uri }} style={styles.photo} resizeMode="cover" />
                    <View style={styles.newBadge}>
                      <Text style={styles.newBadgeText}>NEW</Text>
                    </View>
                    <TouchableOpacity style={styles.removeBtn} onPress={() => removeNew(i)}>
                      <Ionicons name="close-circle" size={24} color="#EF4444" />
                    </TouchableOpacity>
                  </View>
                ))}

                {/* Add more tile */}
                <TouchableOpacity style={styles.addMoreTile} onPress={pickImages}>
                  <Ionicons name="add" size={28} color={colors.primary} />
                  <Text style={styles.addMoreText}>Add</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            /* Empty state */
            <TouchableOpacity style={styles.emptyState} onPress={pickImages} activeOpacity={0.8}>
              <View style={styles.emptyIconWrap}>
                <Ionicons name="images-outline" size={44} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>No Photos Yet</Text>
              <Text style={styles.emptySub}>Tap to select photos from your gallery</Text>
              <View style={styles.emptyBtn}>
                <Ionicons name="camera-outline" size={18} color={colors.white} />
                <Text style={styles.emptyBtnText}>Choose Photos</Text>
              </View>
            </TouchableOpacity>
          )}

          {/* Pick button — shown only when photos exist */}
          {totalPhotos > 0 && (
            <TouchableOpacity style={styles.pickBtn} onPress={pickImages}>
              <Ionicons name="camera-outline" size={20} color={colors.primary} />
              <Text style={styles.pickBtnText}>Select More Photos</Text>
            </TouchableOpacity>
          )}

          {/* Save / Upload button */}
          <TouchableOpacity
            style={[styles.saveBtn, uploading && styles.saveBtnDisabled]}
            onPress={handleSave}
            disabled={uploading}
          >
            {uploading ? (
              <View style={styles.uploadingRow}>
                <ActivityIndicator color={colors.white} />
                <Text style={styles.saveBtnText}>Uploading {newPhotos.length} photo{newPhotos.length > 1 ? 's' : ''}...</Text>
              </View>
            ) : (
              <>
                <Ionicons
                  name={newPhotos.length > 0 ? 'cloud-upload-outline' : 'checkmark-circle-outline'}
                  size={20}
                  color={colors.white}
                />
                <Text style={styles.saveBtnText}>
                  {newPhotos.length > 0 ? `Upload ${newPhotos.length} Photo${newPhotos.length > 1 ? 's' : ''}` : 'Done'}
                </Text>
              </>
            )}
          </TouchableOpacity>

          <View style={{ height: 32 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6FB' },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.base, paddingVertical: spacing.md,
    backgroundColor: colors.white,
    borderBottomWidth: 1, borderBottomColor: colors.border,
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 3,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: '#F4F6FB', justifyContent: 'center', alignItems: 'center',
  },
  headerTitle: { fontSize: typography.lg, fontWeight: typography.bold, color: colors.textPrimary },

  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.md },
  loadingText: { fontSize: typography.sm, color: colors.textSecondary },

  content: { padding: spacing.base },

  // Stats bar
  statsBar: {
    flexDirection: 'row', backgroundColor: colors.white, borderRadius: 16,
    paddingVertical: spacing.md, marginBottom: spacing.md,
    elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 3,
  },
  statItem: { flex: 1, alignItems: 'center', gap: 2 },
  statNum: { fontSize: 22, fontWeight: '800', color: colors.textPrimary },
  statLabel: { fontSize: typography.xs, color: colors.textSecondary },
  statDivider: { width: 1, backgroundColor: colors.border, marginVertical: 4 },

  // Section
  section: {
    backgroundColor: colors.white, borderRadius: 16, padding: spacing.base,
    marginBottom: spacing.md,
    elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 3,
  },
  sectionTitle: { fontSize: typography.sm, fontWeight: '700', color: colors.textSecondary, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 0.5 },

  // Grid
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photoWrap: { width: PHOTO_SIZE, height: PHOTO_SIZE, flexGrow: 0, flexShrink: 0, borderRadius: 12, overflow: 'visible', position: 'relative' },
  photo: { width: '100%', height: '100%', borderRadius: 12, backgroundColor: '#E2E8F0' },
  removeBtn: { position: 'absolute', top: -8, right: -8, zIndex: 10, backgroundColor: '#fff', borderRadius: 12 },
  deletingOverlay: {
    position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 12, justifyContent: 'center', alignItems: 'center',
  },
  newBadge: {
    position: 'absolute', bottom: 6, left: 6,
    backgroundColor: colors.success, borderRadius: 6,
    paddingHorizontal: 6, paddingVertical: 2,
  },
  newBadgeText: { fontSize: 9, color: colors.white, fontWeight: '800', letterSpacing: 0.5 },

  // Add more tile
  addMoreTile: {
    width: PHOTO_SIZE, height: PHOTO_SIZE, flexGrow: 0, flexShrink: 0, borderRadius: 12,
    borderWidth: 2, borderColor: colors.primary, borderStyle: 'dashed',
    backgroundColor: colors.primaryLight,
    justifyContent: 'center', alignItems: 'center', gap: 4,
  },
  addMoreText: { fontSize: typography.xs, color: colors.primary, fontWeight: '600' },

  // Empty state
  emptyState: {
    backgroundColor: colors.white, borderRadius: 20, padding: spacing.xl,
    alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md,
    elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 3,
  },
  emptyIconWrap: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: colors.primaryLight, justifyContent: 'center', alignItems: 'center',
    marginBottom: spacing.xs,
  },
  emptyTitle: { fontSize: typography.lg, fontWeight: '700', color: colors.textPrimary },
  emptySub: { fontSize: typography.sm, color: colors.textSecondary, textAlign: 'center' },
  emptyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
    backgroundColor: colors.primary, borderRadius: 12,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.sm,
    marginTop: spacing.xs,
  },
  emptyBtnText: { fontSize: typography.sm, fontWeight: '700', color: colors.white },

  // Pick button
  pickBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: spacing.sm, padding: spacing.md,
    borderWidth: 1.5, borderColor: colors.primary, borderStyle: 'dashed',
    borderRadius: 14, backgroundColor: colors.primaryLight,
    marginBottom: spacing.md,
  },
  pickBtnText: { fontSize: typography.base, fontWeight: '600', color: colors.primary },

  // Save button
  saveBtn: {
    backgroundColor: colors.primary, borderRadius: 16, paddingVertical: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    elevation: 3, shadowColor: colors.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8,
  },
  saveBtnDisabled: { opacity: 0.65 },
  saveBtnText: { fontSize: typography.base, fontWeight: '700', color: colors.white },
  uploadingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
