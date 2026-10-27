import * as Network from 'expo-network';
import axiosInstance from '../api/axiosInstance';
import { pendingMutations, removeMutation, markMutationAttempt } from './offlineRepository';

let syncing = false;
/** Replays queued property mutations in FIFO order. Call after app startup and when connectivity returns. */
export async function syncPendingMutations() {
  if (syncing) return;
  const network = await Network.getNetworkStateAsync().catch(() => null);
  if (!network || network.isConnected === false || network.isInternetReachable === false) return;
  syncing = true;
  try {
    const queue = await pendingMutations();
    for (const item of queue) {
      try {
        const body = JSON.parse(item.body);
        if (item.method === 'POST') await axiosInstance.post(item.path, body);
        else if (item.method === 'PATCH') await axiosInstance.patch(item.path, body);
        else if (item.method === 'DELETE') await axiosInstance.delete(item.path, body == null ? undefined : { data: body });
        await removeMutation(item.id);
      } catch (error: any) {
        await markMutationAttempt(item.id);
        // Stop on first failure to preserve ordering and avoid hammering the API.
        if (!error?.response || error.response.status >= 500 || error.response.status === 429) break;
        // 4xx means server rejected the mutation; keep it queued for manual resolution.
        break;
      }
    }
  } finally {
    syncing = false;
  }
}
