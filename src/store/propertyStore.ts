import { create } from 'zustand';
import axiosInstance from '../api/axiosInstance';
import { cacheProperties, getCachedProperties, getCachedProperty } from '../offline/offlineRepository';

export interface PropertyDocFile {
  _id: string;
  name: string;
  mimeType?: string;
  size?: number;
  uploadedAt?: string;
}

export interface Property {
  _id: string;
  projectName: string;
  society?: string;
  [key: string]: any;
  propertyType: string;
  location: string;
  price: string;
  floor: string;
  carpetArea?: string;
  buildupArea?: string;
  sanction: 'Yes' | 'No';
  parking: 'Open' | 'Covered' | 'Common' | 'None';
  water: 'Municipal Corporation' | 'Gram Panchayat' | 'Tanker' | 'Boring';
  // optional
  intent?: 'rent' | 'buy';
  flatConfig?: string;
  buildingArea?: string;
  totalFloors?: string;
  flatsOnFloor?: string;
  lift?: 'Yes' | 'No' | '';
  wings?: string;
  facing?: string;
  amenities?: string[];
  plotArea?: string;
  address?: string;
  furnishing?: 'Unfurnished' | 'Semi-Furnished' | 'Full Furnished' | '';
  notes?: string;
  ownerName?: string;
  ownerPhone?: string;
  tenantPhone?: string;
  gmapsLink?: string;
  photos?: string[];
  // new fields
  listingType?: 'Sale' | 'Rent';
  nearbyLocalities?: string;
  monthlyRent?: string;
  securityDeposit?: string;
  propertyAge?: string;
  possession?: 'Ready to Move' | 'Under Construction' | '';
  possessionDate?: string;
  documents?: string[];
  documentFiles?: PropertyDocFile[];
  maintenance?: string;
  shareToken?: string;
  shareTokenExpiry?: string;
  status: 'available' | 'sold' | 'rented';
  createdAt?: string;
}

interface PropertyStats {
  total: number;
  available: number;
  sold: number;
}

interface PropertyStore {
  properties: Property[];
  stats: PropertyStats;
  isLoading: boolean;
  error: string | null;

  fetchProperties: (filters?: Record<string, string>) => Promise<void>;
  fetchStats: () => Promise<void>;
  createProperty: (data: Partial<Property>) => Promise<Property | undefined>;
  updateProperty: (id: string, data: Partial<Property>) => Promise<void>;
  deleteProperty: (id: string) => Promise<void>;
  setPropertyStatus: (id: string, status: 'available' | 'sold' | 'rented') => Promise<void>;
  uploadPhotos: (id: string, files: any[]) => Promise<void>;
  deletePhoto: (id: string, url: string) => Promise<void>;
  uploadDocuments: (id: string, files: { uri: string; name: string; type: string }[]) => Promise<PropertyDocFile[]>;
  deleteDocument: (id: string, docId: string) => Promise<PropertyDocFile[]>;
  getPropertyById: (id: string) => Promise<Property>;
  exportCSV: (filters?: Record<string, string>) => Promise<string>;
  createShareLink: (id: string) => Promise<{ url: string; expiresAt: string }>;
}

export const usePropertyStore = create<PropertyStore>((set, get) => ({
  properties: [],
  stats: { total: 0, available: 0, sold: 0 },
  isLoading: false,
  error: null,

  fetchProperties: async (filters = {}) => {
    // Show the last locally cached list immediately on native devices.
    // Server results remain authoritative when the network is available.
    try {
      const cached = await getCachedProperties();
      if (cached.length && Object.keys(filters).length === 0) {
        set({ properties: cached, isLoading: false });
      }
    } catch (cacheError) {
      console.warn('Property cache read failed:', cacheError);
    }
    set({ isLoading: true });
    try {
      const params = new URLSearchParams(filters as any);
      const res = await axiosInstance.get(`/property-crm/properties?${params.toString()}`);
      const properties = res.data.properties || [];
      set({ properties, isLoading: false, error: null });
      if (Object.keys(filters).length === 0) {
        await cacheProperties(properties);
      }
    } catch (err: any) {
      // Preserve cached properties when offline instead of replacing the screen with an empty list.
      const cached = await getCachedProperties().catch(() => []);
      set({ error: err.message, isLoading: false, ...(cached.length && Object.keys(filters).length === 0 ? { properties: cached } : {}) });
    }
  },

  fetchStats: async () => {
    try {
      const res = await axiosInstance.get('/property-crm/stats');
      set({ stats: res.data });
    } catch (err: any) {
      set({ error: err.message });
    }
  },

  createProperty: async (data) => {
    try {
      const res = await axiosInstance.post('/property-crm/properties', data);
      await get().fetchProperties();
      await get().fetchStats();
      return (res.data?.property || undefined) as Property | undefined;
    } catch (err: any) {
      throw err;
    }
  },

  updateProperty: async (id, data) => {
    try {
      await axiosInstance.patch(`/property-crm/properties/${id}`, data);
      await get().fetchProperties();
    } catch (err: any) {
      throw err;
    }
  },

  deleteProperty: async (id) => {
    try {
      await axiosInstance.delete(`/property-crm/properties/${id}`);
      await get().fetchProperties();
      await get().fetchStats();
    } catch (err: any) {
      throw err;
    }
  },

  setPropertyStatus: async (id, status) => {
    try {
      await axiosInstance.patch(`/property-crm/properties/${id}/status`, { status });
      await get().fetchProperties();
      await get().fetchStats();
    } catch (err: any) {
      throw err;
    }
  },

  uploadPhotos: async (id, files) => {
    try {
      const form = new FormData();
      files.forEach((f) => form.append('photos', f));
      await axiosInstance.post(`/property-crm/properties/${id}/photos`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await get().fetchProperties();
    } catch (err: any) {
      throw err;
    }
  },

  deletePhoto: async (id, url) => {
    try {
      await axiosInstance.delete(`/property-crm/properties/${id}/photos`, { data: { url } });
      await get().fetchProperties();
    } catch (err: any) {
      throw err;
    }
  },

  // Private documents (max 5 MB each) — never part of the public share page
  uploadDocuments: async (id, files) => {
    const form = new FormData();
    files.forEach((f) => form.append('documents', f as any));
    const res = await axiosInstance.post(`/property-crm/properties/${id}/documents`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 180000, // larger uploads on slow networks
    });
    await get().fetchProperties();
    return res.data.documentFiles as PropertyDocFile[];
  },

  deleteDocument: async (id, docId) => {
    const res = await axiosInstance.delete(`/property-crm/properties/${id}/documents/${docId}`);
    await get().fetchProperties();
    return res.data.documentFiles as PropertyDocFile[];
  },

  getPropertyById: async (id: string): Promise<Property> => {
    // First check in-memory list (avoids extra network call)
    const found = get().properties.find((p) => p._id === id);
    if (found) return found;
    // Fallback: fetch from server
    try {
      const cached = await getCachedProperty(id);
      if (cached) return cached;
    } catch (cacheError) {
      console.warn('Cached property read failed:', cacheError);
    }
    const res = await axiosInstance.get(`/property-crm/properties/${id}`);
    const property = res.data.property || res.data;
    await cacheProperties([property]);
    return property;
  },

  createShareLink: async (id: string) => {
    const res = await axiosInstance.post(`/property-crm/properties/${id}/share-link`);
    return res.data as { url: string; expiresAt: string };
  },

  exportCSV: async (filters = {}) => {
    const params = new URLSearchParams(filters as any);
    const res = await axiosInstance.get(`/property-crm/properties/export-csv?${params.toString()}`, {
      responseType: 'text',
    });
    return res.data as string;
  },
}));
