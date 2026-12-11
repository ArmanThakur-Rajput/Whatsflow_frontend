import AsyncStorage from '@react-native-async-storage/async-storage';
import axiosInstance from '../api/axiosInstance';
import { storage } from '../utils/storage';
import { Lead } from '../types/lead.types';
import { last10 } from './phone';

const CACHE_KEY = 'call_popup_lead_cache_v1';
const CACHE_MAX = 150;

export type LookupResult =
  | { kind: 'login' }                       // no saved login
  | { kind: 'found'; leads: Lead[]; offline?: boolean }
  | { kind: 'none' };                       // number is not a lead

type Cache = Record<string, Lead[]>;

async function readCache(): Promise<Cache> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Remember the matched leads, so the popup still works with no internet. */
export async function cacheLeads(number: string, leads: Lead[]) {
  try {
    const cache = await readCache();
    delete cache[number];
    cache[number] = leads;
    const keys = Object.keys(cache);
    for (const k of keys.slice(0, Math.max(0, keys.length - CACHE_MAX))) delete cache[k];
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* cache is best effort */
  }
}

const matches = (lead: Lead, n: string) =>
  last10(lead.phone) === n || last10(lead.secondaryPhone) === n;

async function search(role: string, term: string): Promise<Lead[]> {
  // Employees: their own leads. Admins: every lead of the organisation.
  const url =
    role === 'admin'
      ? `/admin/leads?search=${encodeURIComponent(term)}`
      : `/leads?search=${encodeURIComponent(term)}`;
  const res = await axiosInstance.get(url, { timeout: 8000 });
  return (res.data?.leads || []) as Lead[];
}

/** Finds the lead(s) whose phone / secondary phone equals the calling number. */
export async function findLeadsByNumber(rawNumber: string): Promise<LookupResult> {
  const n = last10(rawNumber);
  const token = await storage.getToken();
  if (!token) return { kind: 'login' };

  const user: any = await storage.getUser();
  const role = user?.role;
  if (role !== 'admin' && role !== 'employee') return { kind: 'none' };
  if (n.length < 7) return { kind: 'none' };

  try {
    let found = (await search(role, n)).filter((l) => !l.isDeleted && matches(l, n));
    if (!found.length) {
      // some servers match from the start of the stored value only
      found = (await search(role, n.slice(-8))).filter((l) => !l.isDeleted && matches(l, n));
    }
    if (found.length) {
      cacheLeads(n, found);
      return { kind: 'found', leads: found };
    }
    return { kind: 'none' };
  } catch (e: any) {
    // No answer from the server (offline / timeout): fall back to the last known data.
    if (!e?.response) {
      const cached = (await readCache())[n];
      if (cached?.length) return { kind: 'found', leads: cached, offline: true };
    }
    return { kind: 'none' };
  }
}
