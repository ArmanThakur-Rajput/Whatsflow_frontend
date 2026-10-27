import { Platform } from 'react-native';
import { openOfflineDb, isNativeOfflineDbSupported } from './realmDb';

export type QueuedMethod = 'POST' | 'PATCH' | 'DELETE';

export async function cacheProperties(properties: any[], dirty = false) {
  if (!isNativeOfflineDbSupported() || !Array.isArray(properties)) return;
  const realm = await openOfflineDb();
  if (!realm) return;
  realm.write(() => {
    for (const property of properties) {
      if (!property?._id) continue;
      const old = realm.objectForPrimaryKey<any>('PropertyCache', String(property._id));
      // Do not overwrite a local unsynced edit with a server refresh.
      if (old?.dirty && !dirty) continue;
      realm.create('PropertyCache', {
        _id: String(property._id), data: JSON.stringify(property), updatedAt: new Date(), dirty,
      }, RealmUpdateMode);
    }
  });
}

const RealmUpdateMode = 'modified' as const;

export async function getCachedProperties(): Promise<any[]> {
  if (!isNativeOfflineDbSupported()) return [];
  const realm = await openOfflineDb();
  if (!realm) return [];
  return realm.objects<any>('PropertyCache').sorted('updatedAt', true).map((item) => {
    try { return JSON.parse(item.data); } catch { return null; }
  }).filter(Boolean);
}

export async function getCachedProperty(id: string): Promise<any | null> {
  if (!isNativeOfflineDbSupported()) return null;
  const realm = await openOfflineDb();
  if (!realm) return null;
  const row = realm.objectForPrimaryKey<any>('PropertyCache', String(id));
  if (!row) return null;
  try { return JSON.parse(row.data); } catch { return null; }
}

export async function saveLocalProperty(property: any, dirty = true) {
  if (!isNativeOfflineDbSupported() || !property?._id) return;
  const realm = await openOfflineDb();
  if (!realm) return;
  realm.write(() => realm.create('PropertyCache', {
    _id: String(property._id), data: JSON.stringify(property), updatedAt: new Date(), dirty,
  }, RealmUpdateMode));
}

export async function removeCachedProperty(id: string) {
  if (!isNativeOfflineDbSupported()) return;
  const realm = await openOfflineDb();
  if (!realm) return;
  realm.write(() => {
    const row = realm.objectForPrimaryKey('PropertyCache', String(id));
    if (row) realm.delete(row);
  });
}

export async function queueMutation(method: QueuedMethod, path: string, body?: any) {
  if (!isNativeOfflineDbSupported()) throw new Error('Offline queue is available in the native app only.');
  const realm = await openOfflineDb();
  if (!realm) throw new Error('Offline database unavailable.');
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  realm.write(() => realm.create('SyncOperation', {
    id, method, path, body: JSON.stringify(body ?? null), createdAt: new Date(), attempts: 0,
  }));
  return id;
}

export async function pendingMutations() {
  if (!isNativeOfflineDbSupported()) return [];
  const realm = await openOfflineDb();
  if (!realm) return [];
  return realm.objects<any>('SyncOperation').sorted('createdAt').map((x) => ({
    id: x.id, method: x.method as QueuedMethod, path: x.path, body: x.body, attempts: x.attempts,
  }));
}

export async function markMutationAttempt(id: string) {
  const realm = await openOfflineDb();
  if (!realm) return;
  realm.write(() => {
    const row = realm.objectForPrimaryKey<any>('SyncOperation', id);
    if (row) row.attempts += 1;
  });
}
export async function removeMutation(id: string) {
  const realm = await openOfflineDb();
  if (!realm) return;
  realm.write(() => {
    const row = realm.objectForPrimaryKey('SyncOperation', id);
    if (row) realm.delete(row);
  });
}
export async function markPropertySynced(id: string) {
  const realm = await openOfflineDb();
  if (!realm) return;
  realm.write(() => {
    const row = realm.objectForPrimaryKey<any>('PropertyCache', String(id));
    if (row) row.dirty = false;
  });
}
