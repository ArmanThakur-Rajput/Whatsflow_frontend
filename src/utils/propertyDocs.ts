import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import axiosInstance from '../api/axiosInstance';
import { storage } from './storage';

export const MAX_DOC_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_DOCS_PER_SAVE = 10;

export type PendingDoc = {
  uri: string;
  name: string;
  mimeType: string;
  size: number;
  compressed?: boolean;
};

export const isImageMime = (m?: string, name?: string) =>
  /^image\//i.test(m || '') || /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(name || '');

export const formatSize = (bytes?: number) => {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const docIcon = (mime?: string, name?: string): string => {
  const n = (name || '').toLowerCase();
  if (isImageMime(mime, name)) return 'image-outline';
  if (/pdf/.test(mime || '') || n.endsWith('.pdf')) return 'document-text-outline';
  if (/\.(xlsx?|csv)$/.test(n)) return 'grid-outline';
  if (/\.(docx?|rtf|txt)$/.test(n)) return 'reader-outline';
  return 'document-attach-outline';
};

const sizeOf = async (uri: string, fallback?: number) => {
  try {
    const info: any = await FileSystem.getInfoAsync(uri);
    if (info?.exists && typeof info.size === 'number') return info.size as number;
  } catch {}
  return fallback ?? 0;
};

/**
 * Turns a picked file into something uploadable.
 *  - Images are always compressed (resized + JPEG) until they are well under 5 MB.
 *  - Other formats (PDF, Word, Excel…) can't be compressed on the phone, so they must be <= 5 MB.
 * Returns { doc } on success or { error } with a user-friendly message.
 */
export async function prepareDocument(asset: {
  uri: string; name?: string | null; mimeType?: string | null; size?: number | null;
}): Promise<{ doc?: PendingDoc; error?: string }> {
  const name = asset.name || `document-${Date.now()}`;
  const mime = asset.mimeType || (isImageMime(undefined, name) ? 'image/jpeg' : 'application/octet-stream');
  let size = await sizeOf(asset.uri, asset.size ?? 0);

  if (isImageMime(mime, name) && !/gif|svg/i.test(mime)) {
    try {
      // Lazy require so the app still works if the package isn't installed yet
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const IM = require('expo-image-manipulator');
      let width = 1800;
      let quality = 0.7;
      let uri = asset.uri;
      let out = size;
      for (let i = 0; i < 4; i++) {
        const r = await IM.manipulateAsync(asset.uri, [{ resize: { width } }], {
          compress: quality, format: IM.SaveFormat.JPEG,
        });
        uri = r.uri;
        out = await sizeOf(r.uri, 0);
        if (out > 0 && out <= 2 * 1024 * 1024) break; // good enough
        width = Math.round(width * 0.75);
        quality = Math.max(0.4, quality - 0.1);
      }
      if (out > 0 && out <= MAX_DOC_BYTES && (size === 0 || out < size || /heic|heif/i.test(mime + name))) {
        return {
          doc: {
            uri, mimeType: 'image/jpeg', size: out, compressed: true,
            name: name.replace(/\.[^.]+$/, '') + '.jpg',
          },
        };
      }
    } catch {
      // fall through to the plain size check
    }
  }

  if (size > MAX_DOC_BYTES) {
    return { error: `"${name}" is ${formatSize(size)}. Max allowed is 5 MB per document.` };
  }
  return { doc: { uri: asset.uri, name, mimeType: mime, size } };
}

// ─── Download (authenticated) + open / share ────────────────────────────────
const safeFileName = (n: string) => (n || 'document').replace(/[^\w.\-() ]+/g, '_');

/** Downloads a private document to the app cache and returns its local file uri. */
export async function downloadDocument(
  propertyId: string,
  doc: { _id: string; name: string },
): Promise<string> {
  const token = await storage.getToken();
  const base = String(axiosInstance.defaults.baseURL || '').replace(/\/$/, '');
  const url = `${base}/property-crm/properties/${propertyId}/documents/${doc._id}/file`;
  const dir = `${FileSystem.cacheDirectory}property-docs/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const dest = `${dir}${doc._id}-${safeFileName(doc.name)}`;
  const res = await FileSystem.downloadAsync(url, dest, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (res.status !== 200) {
    await FileSystem.deleteAsync(dest, { idempotent: true }).catch(() => {});
    throw new Error('Could not download the document');
  }
  return res.uri;
}

/** Opens the share sheet for a local file (user picks WhatsApp / Gmail / Drive …). */
export async function shareLocalFile(uri: string, mimeType?: string, title?: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device');
  await Sharing.shareAsync(uri, {
    mimeType: mimeType || 'application/octet-stream',
    dialogTitle: title || 'Share document',
    UTI: mimeType === 'application/pdf' ? 'com.adobe.pdf' : undefined,
  });
}

/** Opens a non-image file in an external viewer app (Android) or the system sheet (iOS). */
export async function openLocalFile(uri: string, mimeType?: string) {
  if (Platform.OS === 'android') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const IntentLauncher = require('expo-intent-launcher');
      const contentUri = await FileSystem.getContentUriAsync(uri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
        type: mimeType || '*/*',
      });
      return;
    } catch {
      // package missing / no viewer app -> fall back to the share sheet
    }
  }
  await shareLocalFile(uri, mimeType, 'Open document');
}
