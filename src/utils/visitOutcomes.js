/**
 * visitOutcomes.js — SINGLE source of truth for every reason the user can pick
 * on the Complete / Reschedule / Cancel screens, and what the system does for each.
 *
 *   notify   : who gets an immediate push + in-app notification
 *              'team'   -> assigned employee + all admins
 *              'admins' -> admins only (informational, no action needed from the employee)
 *   priority : 'alert' | 'warning' | 'info' | 'success'   (Notification.type)
 *   leadStatus: lead.status to set (null = leave as is)
 *   followUp : { days, atTime, note }  or { plusMinutes, note }  or null
 *              -> creates a FollowUp doc (shows in the employee's follow-up list)
 *
 * The same keys + hint texts are mirrored in the app: src/constants/visitOutcomes.ts
 */
const COMPLETED = {
  ready_to_book: {
    label: 'Ready to book',
    notify: 'team', priority: 'success', leadStatus: 'Interested',
    followUp: { plusMinutes: 180, note: 'Customer is ready to book — share booking / payment details' },
    title: (n) => `🔥 Hot lead: ${n} is ready to book`,
  },
  second_visit: {
    label: 'Wants a second visit',
    notify: 'team', priority: 'info', leadStatus: 'Interested',
    followUp: { days: 1, atTime: '10:00 AM', note: 'Customer wants a second visit — fix a date' },
    title: (n) => `Visit done: ${n} wants a second visit`,
  },
  needs_time: {
    label: 'Needs time to decide',
    notify: 'team', priority: 'info', leadStatus: null,
    followUp: { days: 3, atTime: '10:00 AM', note: 'Customer needed time to decide — check in' },
    title: (n) => `Visit done: ${n} needs time to decide`,
  },
  price_concern: {
    label: 'Price / budget concern',
    notify: 'team', priority: 'warning', leadStatus: null,
    followUp: { days: 2, atTime: '11:00 AM', note: 'Price concern — share offers / alternatives' },
    title: (n) => `Visit done: ${n} has a price concern`,
  },
  not_interested: {
    label: 'Not interested',
    notify: 'admins', priority: 'warning', leadStatus: 'Not Interested',
    followUp: null,
    title: (n) => `Visit done: ${n} is not interested`,
  },
};

const RESCHEDULE = {
  customer_asked:       { label: 'Customer asked to change', notify: 'team',   priority: 'info' },
  customer_unavailable: { label: 'Customer unavailable',     notify: 'team',   priority: 'info' },
  team_unavailable:     { label: 'Our team unavailable',     notify: 'admins', priority: 'warning' },
  weather_travel:       { label: 'Weather / travel issue',   notify: 'team',   priority: 'info' },
  not_available_to_show:{ label: 'Not available to show',    notify: 'admins', priority: 'warning' },
  other:                { label: 'Other',                    notify: 'team',   priority: 'info' },
};

const CANCEL = {
  no_longer_interested: {
    label: 'No longer interested', notify: 'admins', priority: 'warning', leadStatus: 'Not Interested', followUp: null,
  },
  went_elsewhere: {
    label: 'Went with someone else', notify: 'admins', priority: 'warning', leadStatus: 'Not Interested', followUp: null,
  },
  budget_mismatch: {
    label: 'Budget mismatch', notify: 'team', priority: 'warning', leadStatus: null,
    followUp: { days: 7, atTime: '11:00 AM', note: 'Budget mismatch — share options within budget' },
  },
  not_reachable: {
    label: 'Customer not reachable', notify: 'team', priority: 'alert', leadStatus: null,
    followUp: { days: 1, atTime: '10:00 AM', note: 'Customer was not reachable — try calling again' },
  },
  customer_unavailable: {
    label: 'Customer unavailable', notify: 'team', priority: 'info', leadStatus: null,
    followUp: { days: 2, atTime: '10:00 AM', note: 'Customer was unavailable — reschedule the visit' },
  },
  no_longer_available: {
    label: 'No longer available', notify: 'team', priority: 'warning', leadStatus: null,
    followUp: { days: 1, atTime: '10:00 AM', note: 'Original option no longer available — offer alternatives' },
  },
  other: {
    label: 'Other', notify: 'team', priority: 'info', leadStatus: null, followUp: null, detailsRequired: true,
  },
};

module.exports = { COMPLETED, RESCHEDULE, CANCEL };
