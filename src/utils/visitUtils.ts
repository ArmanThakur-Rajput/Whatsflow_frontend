import { Visit } from '../types/visit.types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "05 Nov 2026" -> local Date at 00:00 (or null) */
export function parseVisitorDate(str?: string): Date | null {
  if (!str) return null;
  const p = str.trim().split(/\s+/);
  if (p.length !== 3) return null;
  const m = MONTHS.indexOf(p[1]);
  if (m < 0) return null;
  return new Date(+p[2], m, +p[0]);
}

/** "4:00 PM" -> { h, min } in 24h */
export function parseVisitorTime(str?: string): { h: number; min: number } | null {
  const m = (str || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const mer = m[3].toUpperCase();
  if (mer === 'PM' && h !== 12) h += 12;
  if (mer === 'AM' && h === 12) h = 0;
  return { h, min: parseInt(m[2], 10) };
}

/** Date -> "05 Nov 2026" (the format the backend stores) */
export function toVisitorDate(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function startOfToday(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

const dayDiff = (d: Date) => Math.round((d.getTime() - startOfToday().getTime()) / 86400000);

/** Exact local visit moment (null if the visit has no time) */
export function visitMoment(v: Pick<Visit, 'visitAt' | 'visitorDate' | 'visitorTime'>): Date | null {
  if (v.visitAt) return new Date(v.visitAt);
  const d = parseVisitorDate(v.visitorDate);
  const t = parseVisitorTime(v.visitorTime);
  if (!d || !t) return null;
  d.setHours(t.h, t.min, 0, 0);
  return d;
}

/** "Today" | "Tomorrow" | "Mon, 2 Nov" (+ year when not this year) */
export function dayLabel(visitorDate: string): string {
  const d = parseVisitorDate(visitorDate);
  if (!d) return visitorDate;
  const diff = dayDiff(d);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  const base = `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === new Date().getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

/** "Today, 31 Oct" — used in the summary card on the form screens */
export function dayLabelLong(visitorDate: string): string {
  const d = parseVisitorDate(visitorDate);
  if (!d) return visitorDate;
  const diff = dayDiff(d);
  const short = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  if (diff === 0) return `Today, ${short}`;
  if (diff === 1) return `Tomorrow, ${short}`;
  return `${WEEKDAYS[d.getDay()]}, ${short}`;
}

export function visitWhenLong(v: Pick<Visit, 'visitorDate' | 'visitorTime'>): string {
  return `${dayLabelLong(v.visitorDate)}${v.visitorTime ? ` · ${v.visitorTime}` : ''}`;
}

/** "Scheduled today, 31 Oct · 11:00 AM" */
export function scheduledLine(v: Pick<Visit, 'visitorDate' | 'visitorTime'>): string {
  const l = dayLabelLong(v.visitorDate);
  const lower = l.startsWith('Today') || l.startsWith('Tomorrow') ? l.charAt(0).toLowerCase() + l.slice(1) : l;
  return `Scheduled ${lower}${v.visitorTime ? ` · ${v.visitorTime}` : ''}`;
}

function span(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

/** Card time line: "Today · 11:00 AM · 2h ago" / "Today · 5:00 PM · in 4h" / "Mon, 2 Nov · 10:30 AM" */
export function cardWhen(v: Visit, now: Date): string {
  const parts = [dayLabel(v.visitorDate)];
  if (v.visitorTime) parts.push(v.visitorTime);
  const at = visitMoment(v);
  if (at) {
    const diff = at.getTime() - now.getTime();
    if (v.state === 'awaiting' && diff < 0) parts.push(`${span(-diff)} ago`);
    else if (v.state === 'upcoming' && diff > 0 && diff < 24 * 3600 * 1000) parts.push(`in ${span(diff)}`);
  }
  return parts.join(' · ');
}

export function firstName(name: string): string {
  return (name || '').trim().split(/\s+/)[0] || 'the customer';
}

/** "98765 43210" */
export function prettyPhone(p: string): string {
  return /^\d{10}$/.test(p) ? `${p.slice(0, 5)} ${p.slice(5)}` : p;
}

export function shortUpdated(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function apiError(err: any, fallback: string): string {
  return err?.response?.data?.message || fallback;
}
