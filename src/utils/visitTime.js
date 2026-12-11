/**
 * visitTime.js — shared date/time helpers for the visit lifecycle.
 * Lead.visitorDate = "DD MMM YYYY" (e.g. "05 Nov 2026"), Lead.visitorTime = "4:00 PM" (optional).
 * Everything is interpreted in IST (Asia/Kolkata, UTC+5:30), same as visitorDateNotifier.js.
 */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// A visit WITHOUT a time is treated as due at 7 PM IST.
const NO_TIME_DUE_HOUR_IST = 19;
// How long after the scheduled time a visit becomes "awaiting update".
const AWAITING_GRACE_MIN = 30;

function parseDateParts(str) {
  if (!str || typeof str !== 'string') return null;
  const parts = str.trim().split(/\s+/);
  if (parts.length !== 3) return null;
  const m = MONTHS[parts[1]];
  if (m === undefined) return null;
  const d = +parts[0], y = +parts[2];
  if (!d || !y) return null;
  return { d, m, y };
}

function parseTimeParts(str) {
  if (!str || typeof str !== 'string') return null;
  const match = str.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let h = parseInt(match[1], 10);
  const min = parseInt(match[2], 10);
  const mer = match[3].toUpperCase();
  if (mer === 'PM' && h !== 12) h += 12;
  if (mer === 'AM' && h === 12) h = 0;
  return { h, min };
}

/** IST wall-clock -> real UTC Date */
function istToUtc(y, m, d, h = 0, min = 0) {
  return new Date(Date.UTC(y, m, d, h, min, 0) - IST_OFFSET_MS);
}

/** Exact visit instant, or null if the visit has no time / bad date. */
function visitAt(visitorDate, visitorTime) {
  const dp = parseDateParts(visitorDate);
  const tp = parseTimeParts(visitorTime);
  if (!dp || !tp) return null;
  return istToUtc(dp.y, dp.m, dp.d, tp.h, tp.min);
}

/** The instant after which the visit counts as "done in time" and needs an update. */
function dueAt(visitorDate, visitorTime) {
  const dp = parseDateParts(visitorDate);
  if (!dp) return null;
  const exact = visitAt(visitorDate, visitorTime);
  if (exact) return new Date(exact.getTime() + AWAITING_GRACE_MIN * 60000);
  return istToUtc(dp.y, dp.m, dp.d, NO_TIME_DUE_HOUR_IST, 0);
}

/** "DD MMM YYYY" for a Date, in IST */
function formatVisitorDate(date) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return `${String(ist.getUTCDate()).padStart(2, '0')} ${MONTH_NAMES[ist.getUTCMonth()]} ${ist.getUTCFullYear()}`;
}

/** Normalise iOS "13-Sep-2026" / Android "13 Sept 2026" into "13 Sep 2026" */
function cleanVisitorDate(input) {
  if (!input) return '';
  let s = String(input).replace(
    /(\d{1,2})-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)-(\d{4})/i,
    (_, d, m, y) => `${String(d).padStart(2, '0')} ${m} ${y}`
  );
  s = s.replace('Sept', 'Sep');
  const dp = parseDateParts(s);
  if (!dp) return '';
  return `${String(dp.d).padStart(2, '0')} ${MONTH_NAMES[dp.m]} ${dp.y}`;
}

/** Date + N days at HH:MM IST -> { date: 'YYYY-MM-DD', time: '10:00 AM' } (FollowUp format) */
function followUpSlot({ days = 0, atTime = '10:00 AM', plusMinutes = null }) {
  let target;
  if (plusMinutes !== null) {
    target = new Date(Date.now() + plusMinutes * 60000);
    // round up to next 15 min for a clean slot
    const ist = new Date(target.getTime() + IST_OFFSET_MS);
    const mins = ist.getUTCMinutes();
    const add = (15 - (mins % 15)) % 15;
    target = new Date(target.getTime() + add * 60000);
  } else {
    const tp = parseTimeParts(atTime) || { h: 10, min: 0 };
    const ist = new Date(Date.now() + IST_OFFSET_MS + days * 86400000);
    target = istToUtc(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), tp.h, tp.min);
  }
  const ist = new Date(target.getTime() + IST_OFFSET_MS);
  const date = `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}-${String(ist.getUTCDate()).padStart(2, '0')}`;
  let h = ist.getUTCHours();
  const mer = h >= 12 ? 'PM' : 'AM';
  h = h % 12 === 0 ? 12 : h % 12;
  const time = `${h}:${String(ist.getUTCMinutes()).padStart(2, '0')} ${mer}`;
  return { date, time };
}

module.exports = {
  AWAITING_GRACE_MIN, parseDateParts, parseTimeParts, visitAt, dueAt,
  formatVisitorDate, cleanVisitorDate, followUpSlot, istToUtc, IST_OFFSET_MS, MONTH_NAMES,
};
