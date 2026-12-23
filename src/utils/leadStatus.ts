import { colors } from '../theme/colors';

export const CURRENT_STATUS_COLORS: Record<string, string> = {
  New: colors.statusNew,
  Interested: colors.statusInterested,
  Contacted: colors.statusContacted,
  'Not Interested': colors.statusNotInterested,
  Pending: '#D97706',
};

export const getDisplayStatus = (status?: string) => status || 'New';

export const getStatusColor = (status?: string) =>
  CURRENT_STATUS_COLORS[status || 'New'] || colors.primary;

// Single source of truth for status colours (donut chart + lead badges).
// main = dot / chart slice, fg = badge text (dark, readable), bg = badge fill.
export type StatusPalette = { main: string; fg: string; bg: string; border: string; solid: string };

// Same accent family as the dashboard tiles: indigo / cyan / amber / emerald / rose.
// bg = soft pastel fill, fg = readable dark text, border = faint tint of main (no hard outline).
export const STATUS_PALETTE: Record<string, StatusPalette> = {
  New:              { main: '#64748B', fg: '#475569', bg: '#F1F5F9', border: '#64748B26', solid: '#64748B' },
  Interested:       { main: '#6366F1', fg: '#4338CA', bg: '#ECEEFF', border: '#6366F126', solid: '#6366F1' },
  Contacted:        { main: '#0EA5E9', fg: '#0EA5E9', bg: '#E0F2FE', border: '#0EA5E926', solid: '#0EA5E9' },
  'Not Interested': { main: '#EF4444', fg: '#BE123C', bg: '#FFE8ED', border: '#F43F5E26', solid: '#EF4444' },
  Pending:          { main: '#F59E0B', fg: '#B45309', bg: '#FFF3D6', border: '#F59E0B2E', solid: '#D97706' },
  Booked:           { main: '#10B981', fg: '#047857', bg: '#DCF6EA', border: '#10B98126', solid: '#10B981' },
};

// Original chart / stripe colours (unchanged), kept separate so the Leads by Status
// chart and Monthly Leads screen look exactly as before while badges use the new palette.
export const STATUS_CHART_COLORS: Record<string, string> = {
  New: '#64748B',
  Interested: '#0F172A',
  Contacted: '#0EA5E9',
  'Not Interested': '#7E22CE',
  Pending: '#F8B84E',
  Booked: '#34D399',
};
export const getStatusChartColor = (status?: string) =>
  STATUS_CHART_COLORS[status || 'New'] || STATUS_CHART_COLORS.New;

export const getStatusPalette = (status?: string): StatusPalette =>
  STATUS_PALETTE[status || 'New'] || STATUS_PALETTE.New;
