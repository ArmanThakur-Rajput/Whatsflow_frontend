// Fast date formatting. Hermes' toLocaleDateString / toLocaleString (Intl) is slow on Android -
// roughly 1-5 ms per call on low-end phones - and lists/timelines call it once per row.
// These helpers give the same en-IN look without Intl.
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n: number) => (n < 10 ? '0' + n : String(n));

const toDate = (v?: string | number | Date | null): Date | null => {
  if (v === undefined || v === null || v === '') return null;
  const d = v instanceof Date ? v : new Date(v);
  return isNaN(d.getTime()) ? null : d;
};

/** 08 Dec 2026 */
export function fmtDate(v?: string | number | Date | null): string {
  const d = toDate(v);
  return d ? `${p2(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}` : '';
}

/** 8 Dec 2026 (no leading zero) */
export function fmtDateShort(v?: string | number | Date | null): string {
  const d = toDate(v);
  return d ? `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` : '';
}

/** 08 Dec */
export function fmtDayMonth(v?: string | number | Date | null): string {
  const d = toDate(v);
  return d ? `${p2(d.getDate())} ${MON[d.getMonth()]}` : '';
}

/** 08 Dec 2026, 07:10 am */
export function fmtDateTime(v?: string | number | Date | null): string {
  const d = toDate(v);
  if (!d) return '';
  const h = d.getHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${p2(d.getDate())} ${MON[d.getMonth()]} ${d.getFullYear()}, ${p2(h12)}:${p2(d.getMinutes())} ${h < 12 ? 'am' : 'pm'}`;
}

/** "Just now", "5m ago", "3h ago", "Yesterday", "08 Dec" */
export function timeAgo(iso?: string, lower = false): string {
  const d = toDate(iso);
  if (!d) return '';
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  const L = (s: string) => (lower ? s.toLowerCase() : s);
  if (mins < 1) return L('Just now');
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return L('Yesterday');
  return fmtDayMonth(d);
}
