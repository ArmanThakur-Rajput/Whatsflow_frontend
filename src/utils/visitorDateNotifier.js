/**
 * visitorDateNotifier.js
 *
 * Do alag cron jobs chalate hain:
 *
 *  1. EVE NOTIFICATION  — har raat 8 PM IST (14:30 UTC)
 *     Kal jis lead ka visitorDate hai unhe ek din pehle remind karta hai.
 *
 *  2. DAY-OF SCHEDULER — har subah 6 AM IST (00:30 UTC)
 *     Aaj ke saare visitors fetch karta hai.
 *     Jo lead ka visitorTime set hai, usse 2 ghante pehle setTimeout se
 *     notification schedule karta hai.
 *     Jo lead ka visitorTime nahi hai, usse skip karta hai
 *     (eve notification already chal chuki hogi).
 *
 * Har notification mein:
 *   - Title : lead ka naam
 *   - Body  : lead ka phone number + context
 *   - data  : { leadId } — frontend ise click pe lead screen open karne ke liye use kare
 *
 * Notification kise bhejte hain:
 *   - Lead ka assignedTo employee (agar set hai)
 *   - Us tenant ke saare active admins
 *   (duplicates automatically skip hote hain agar admin aur employee ek hi ho)
 */

const cron = require('node-cron');
const Lead = require('../models/Lead.model');
const User = require('../models/User.model');
const Notification = require('../models/Notification.model');
const sendPushNotification = require('./sendPushNotification');
const { visitAt, dueAt, parseDateParts, istToUtc } = require('./visitTime');

// Leads without the field (legacy) are treated as 'scheduled'
const ACTIVE_VISIT = { $nin: ['completed', 'cancelled'] };

// ─── Helpers ─────────────────────────────────────────────────────────────────

const MONTHS = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
  Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
};

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                     'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Lead model mein visitorDate "DD MMM YYYY" (e.g. "21 Aug 2026") format mein
 * stored hai. Ise parse karke ek Date object return karta hai, ya null agar
 * format galat ho.
 */
function parseVisitorDate(str) {
  if (!str || typeof str !== 'string') return null;
  const parts = str.trim().split(/\s+/);
  if (parts.length !== 3) return null;
  const [day, mon, year] = parts;
  const monthIdx = MONTHS[mon];
  if (monthIdx === undefined) return null;
  const d = new Date(+year, monthIdx, +day);
  if (isNaN(d.getTime())) return null;
  return d;
}

/**
 * Aaj ki date "DD MMM YYYY" format mein return karta hai (IST).
 * FIX: toLocaleDateString() ki jagah manual construction use kiya
 * taaki Node version se "Aug." vs "Aug" mismatch na ho.
 */
function todayFormatted() {
  const now = new Date();
  // IST = UTC + 5:30
  const istMs = now.getTime() + (5.5 * 60 * 60 * 1000);
  const ist = new Date(istMs);
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  const mmm = MONTH_NAMES[ist.getUTCMonth()];
  const yyyy = ist.getUTCFullYear();
  return `${dd} ${mmm} ${yyyy}`;
}

/**
 * N din baad ki date "DD MMM YYYY" format mein return karta hai (IST).
 */
function daysFromNowFormatted(n) {
  const now = new Date();
  const istMs = now.getTime() + (5.5 * 60 * 60 * 1000);
  const ist = new Date(istMs + n * 24 * 60 * 60 * 1000);
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  const mmm = MONTH_NAMES[ist.getUTCMonth()];
  const yyyy = ist.getUTCFullYear();
  return `${dd} ${mmm} ${yyyy}`;
}

/**
 * visitorTime "10:30 AM" / "10:30 PM" format se aaj ka UTC Date object banata hai.
 * FIX: pure UTC math use kiya — toLocaleString() wala unreliable approach hata diya.
 */
function parseVisitorTime(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;

  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3].toUpperCase();

  if (meridiem === 'PM' && hours !== 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;

  // IST = UTC + 5:30
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const now = new Date();

  // Aaj ki IST date ke UTC components
  const istNow = new Date(now.getTime() + istOffsetMs);
  const y = istNow.getUTCFullYear();
  const m = istNow.getUTCMonth();
  const d = istNow.getUTCDate();

  // IST visitor time → UTC
  const visitUTC = new Date(Date.UTC(y, m, d, hours, minutes, 0) - istOffsetMs);

  if (isNaN(visitUTC.getTime())) return null;
  return visitUTC;
}

// ─── Core: recipients collect + notification bhejo ───────────────────────────

async function dispatchNotification(lead, title, body, opts = {}) {
  const {
    audience = 'team',            // 'team' = admins + assigned employee, 'admins' = admins only
    type = 'alert',               // Notification.type
    data = {},                    // extra payload for deep-linking (leadId always added)
    excludeUserId = null,         // don't notify the person who just did the action
  } = opts;

  const admins = await User.find({
    tenantId: lead.tenantId,
    role: 'admin',
    isActive: true,
  }).select('_id pushTokens').lean();

  const recipientMap = new Map();
  for (const admin of admins) {
    recipientMap.set(String(admin._id), admin);
  }

  if (audience === 'team' && lead.assignedTo) {
    const emp = await User.findOne({
      _id: lead.assignedTo,
      tenantId: lead.tenantId,
      isActive: true,
    }).select('_id pushTokens').lean();
    if (emp) recipientMap.set(String(emp._id), emp);
  }

  if (excludeUserId) recipientMap.delete(String(excludeUserId));

  if (!recipientMap.size) {
    console.log(`[VisitorNotifier] No recipients found for lead "${lead.name}" — skip`);
    return;
  }

  const pushData = {
    type: 'visitor_date_reminder',
    ...data,
    leadId: String(lead._id),
  };

  const notifDocs = [...recipientMap.values()].map((u) => ({
    tenantId: lead.tenantId,
    user: u._id,
    title,
    message: body,
    type,
    broadcast: false,
    data: pushData,
  }));

  await Notification.insertMany(notifDocs);

  await Promise.allSettled(
    [...recipientMap.values()]
      .filter((u) => u.pushTokens?.length)
      .map((u) => u.pushTokens.map((t) => sendPushNotification(t, title, body, pushData)))
      .flat()
  );

  console.log(
    `[VisitorNotifier] Sent "${title}" for lead "${lead.name}" (${lead._id}) ` +
    `to ${recipientMap.size} recipient(s)`
  );
}

// ─── 1. Eve notification — 1 din pehle raat 8 PM IST ───────────────────────

async function sendEveNotifications() {
  const tomorrow = daysFromNowFormatted(1);
  console.log(`[VisitorNotifier] Eve cron running for ${tomorrow}`);

  const leads = await Lead.find({
    visitorDate: tomorrow,
    isDeleted: false,
    visitStatus: ACTIVE_VISIT,
  }).select('_id name phone tenantId assignedTo visitorDate visitorTime').lean();

  if (!leads.length) {
    console.log(`[VisitorNotifier] No leads for tomorrow (${tomorrow})`);
    return;
  }

  for (const lead of leads) {
    try {
      const timeLabel = lead.visitorTime ? ` at ${lead.visitorTime}` : '';
      const title = `🔔 Visitor Tomorrow: ${lead.name}`;
      const body = `${lead.name} (${lead.phone}) is scheduled to visit tomorrow${timeLabel}.`;
      await dispatchNotification(lead, title, body, { type: 'info', data: { type: 'visit_reminder' } });
    } catch (err) {
      console.error(`[VisitorNotifier] Eve error for lead ${lead._id}:`, err.message);
    }
  }
}

// ─── 2. Day-of scheduler — subah 6 AM IST pe chalta hai ─────────────────────

/** Schedule the "2 hours before" push for ONE lead (used by the 6 AM job and after a reschedule to today). */
function scheduleDayOfForLead(lead) {
  const visitTime = visitAt(lead.visitorDate, lead.visitorTime);
  if (!visitTime) {
    console.log(`[VisitorNotifier] Could not parse visit date/time "${lead.visitorDate} ${lead.visitorTime}" for lead ${lead._id} — skip`);
    return;
  }

  const notifyAt = visitTime.getTime() - (2 * 60 * 60 * 1000);
  const delay = notifyAt - Date.now();
  const notifyAtIST = new Date(notifyAt).toLocaleTimeString('en-IN', {
    hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
  });

  if (delay <= 0) {
    console.log(`[VisitorNotifier] 2hr window already passed for "${lead.name}" (was ${notifyAtIST} IST) — skip`);
    return;
  }

  console.log(
    `[VisitorNotifier] Scheduling day-of notif for "${lead.name}" ` +
    `at ${notifyAtIST} IST (in ${Math.round(delay / 60000)} min)`
  );

  const scheduledDate = lead.visitorDate;
  const scheduledTime = lead.visitorTime;

  setTimeout(async () => {
    try {
      // Re-check: visit may have been cancelled / completed / rescheduled meanwhile
      const fresh = await Lead.findById(lead._id)
        .select('_id name phone tenantId assignedTo visitorDate visitorTime visitStatus isDeleted').lean();
      if (!fresh || fresh.isDeleted) return;
      if (['completed', 'cancelled'].includes(fresh.visitStatus)) return;
      if (fresh.visitorDate !== scheduledDate || fresh.visitorTime !== scheduledTime) return;

      console.log(`[VisitorNotifier] Firing day-of notif for "${fresh.name}"`);
      const title = `🗓️ Visitor in 2 Hours: ${fresh.name}`;
      const body = `${fresh.name} (${fresh.phone}) is visiting at ${fresh.visitorTime} today.`;
      await dispatchNotification(fresh, title, body, { type: 'info', data: { type: 'visit_reminder' } });
    } catch (err) {
      console.error(`[VisitorNotifier] Day-of dispatch error for lead ${lead._id}:`, err.message);
    }
  }, delay);
}

async function scheduleDayOfNotifications() {
  const today = todayFormatted();
  console.log(`[VisitorNotifier] Day-of scheduler running — today = "${today}"`);

  const leads = await Lead.find({
    visitorDate: today,
    isDeleted: false,
    visitStatus: ACTIVE_VISIT,
    visitorTime: { $nin: ['', null] },
  }).select('_id name phone tenantId assignedTo visitorDate visitorTime').lean();

  console.log(`[VisitorNotifier] Leads found with visitorTime today: ${leads.length}`);
  for (const lead of leads) {
    try { scheduleDayOfForLead(lead); }
    catch (err) { console.error(`[VisitorNotifier] Day-of schedule error for lead ${lead._id}:`, err.message); }
  }
}

// ─── 3. "Did the visit happen?" — asks the team to update the visit ─────────
// Runs every 10 min. A visit becomes "awaiting update" 30 min after its time
// (7 PM IST if it has no time). One push at that moment + ONE nudge next
// morning 9 AM IST. Only looks at today/yesterday, so old legacy visits never
// trigger a flood of notifications.

async function sendAwaitingUpdateNotifications() {
  const dates = [daysFromNowFormatted(0), daysFromNowFormatted(-1)];
  const leads = await Lead.find({
    visitorDate: { $in: dates },
    isDeleted: false,
    visitStatus: ACTIVE_VISIT,
  }).select('_id name phone tenantId assignedTo visitorDate visitorTime visitAwaitingNotifiedAt visitAwaitingRemindedAt').lean();

  const now = Date.now();

  for (const lead of leads) {
    try {
      const due = dueAt(lead.visitorDate, lead.visitorTime);
      if (!due || now < due.getTime()) continue;
      if (now - due.getTime() > 36 * 3600 * 1000) continue;

      const timeLabel = lead.visitorTime ? ` (${lead.visitorTime})` : '';
      const baseData = { type: 'visit_update_needed', action: 'update' };

      if (!lead.visitAwaitingNotifiedAt) {
        // atomic claim — avoids double sends if two instances run the cron
        const claimed = await Lead.updateOne(
          { _id: lead._id, visitAwaitingNotifiedAt: null },
          { $set: { visitAwaitingNotifiedAt: new Date() } }
        );
        if (!claimed.modifiedCount) continue;
        await dispatchNotification(
          lead,
          `Visit update needed: ${lead.name}`,
          `Did the visit${timeLabel} happen?`,
          { type: 'warning', data: baseData }
        );
      } else if (!lead.visitAwaitingRemindedAt) {
        const dp = parseDateParts(lead.visitorDate);
        const nudgeAt = istToUtc(dp.y, dp.m, dp.d + 1, 9, 0).getTime();
        if (now < nudgeAt) continue;
        const claimed = await Lead.updateOne(
          { _id: lead._id, visitAwaitingRemindedAt: null },
          { $set: { visitAwaitingRemindedAt: new Date() } }
        );
        if (!claimed.modifiedCount) continue;
        await dispatchNotification(
          lead,
          `Still pending: ${lead.name}'s visit`,
          `Yesterday's visit${timeLabel} has no update yet. Did it happen?`,
          { type: 'alert', data: baseData }
        );
      }
    } catch (err) {
      console.error(`[VisitorNotifier] Awaiting-update error for lead ${lead._id}:`, err.message);
    }
  }
}

// ─── Cron registration ───────────────────────────────────────────────────────

function startVisitorDateNotifier() {
  // ── 1. EVE NOTIFICATION — raat 8 PM IST = 14:30 UTC ─────────────────────
  cron.schedule('30 14 * * *', async () => {
    await sendEveNotifications();
  }, { timezone: 'UTC' });

  // ── 2. DAY-OF SCHEDULER — subah 6 AM IST = 00:30 UTC ────────────────────
  cron.schedule('30 0 * * *', async () => {
    await scheduleDayOfNotifications();
  }, { timezone: 'UTC' });

  // ── 3. AWAITING-UPDATE CHECK — every 10 minutes ──────────────────────────
  cron.schedule('*/10 * * * *', async () => {
    try { await sendAwaitingUpdateNotifications(); }
    catch (err) { console.error('[VisitorNotifier] Awaiting-update cron error:', err.message); }
  }, { timezone: 'UTC' });

  console.log('[VisitorNotifier] Eve (8 PM IST), Day-of (6 AM IST) & Awaiting-update (10 min) crons registered');
}

module.exports = {
  startVisitorDateNotifier, scheduleDayOfNotifications, sendEveNotifications,
  sendAwaitingUpdateNotifications, scheduleDayOfForLead, dispatchNotification,
};
