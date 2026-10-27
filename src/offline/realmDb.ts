import { Platform } from 'react-native';
import Realm from 'realm';

/** Realm is native-only in this app. Web continues using the existing API path. */
class PropertyCache extends Realm.Object {
  _id!: string;
  data!: string;
  updatedAt!: Date;
  dirty!: boolean;
  static schema: Realm.ObjectSchema = {
    name: 'PropertyCache',
    primaryKey: '_id',
    properties: {
      _id: 'string',
      data: 'string',
      updatedAt: 'date',
      dirty: { type: 'bool', default: false },
    },
  };
}

class SyncOperation extends Realm.Object {
  id!: string;
  method!: string;
  path!: string;
  body!: string;
  createdAt!: Date;
  attempts!: number;
  static schema: Realm.ObjectSchema = {
    name: 'SyncOperation',
    primaryKey: 'id',
    properties: {
      id: 'string',
      method: 'string',
      path: 'string',
      body: 'string',
      createdAt: 'date',
      attempts: { type: 'int', default: 0 },
    },
  };
}

let realmPromise: Promise<Realm> | null = null;
export function isNativeOfflineDbSupported() {
  return Platform.OS === 'android' || Platform.OS === 'ios';
}
export function openOfflineDb(): Promise<Realm | null> {
  if (!isNativeOfflineDbSupported()) return Promise.resolve(null);
  if (!realmPromise) {
    realmPromise = Realm.open({ schema: [PropertyCache, SyncOperation], schemaVersion: 1 })
      .catch((error) => { realmPromise = null; throw error; });
  }
  return realmPromise;
}
export { PropertyCache, SyncOperation };
