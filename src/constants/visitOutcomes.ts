/**
 * Options shown on the Complete / Reschedule / Cancel screens.
 * Keys MUST match backend utils/visitOutcomes.js.
 * `hint` = the blue banner that tells the user exactly what happens after saving.
 */
export interface OutcomeOption {
  key: string;
  label: string;
  hint: string;
}

export const COMPLETED_OPTIONS: OutcomeOption[] = [
  { key: 'ready_to_book',  label: 'Ready to book',          hint: 'Team is notified now · Follow-up reminder in 3 hours · Lead marked Interested' },
  { key: 'second_visit',   label: 'Wants a second visit',   hint: 'Team is notified now · Follow-up reminder tomorrow, 10:00 AM · Lead marked Interested' },
  { key: 'needs_time',     label: 'Needs time to decide',   hint: 'Team is notified now · Follow-up reminder in 3 days, 10:00 AM' },
  { key: 'price_concern',  label: 'Price / budget concern', hint: 'Team is notified now · Follow-up reminder in 2 days, 11:00 AM' },
  { key: 'not_interested', label: 'Not interested',         hint: 'Admins are notified · Lead marked Not Interested · No follow-up' },
];

export const RESCHEDULE_OPTIONS: OutcomeOption[] = [
  { key: 'customer_asked',        label: 'Customer asked to change', hint: 'Team is notified · Visit reminders reset for the new time' },
  { key: 'customer_unavailable',  label: 'Customer unavailable',     hint: 'Team is notified · Visit reminders reset for the new time' },
  { key: 'team_unavailable',      label: 'Our team unavailable',     hint: 'Admins are notified now · Visit reminders reset for the new time' },
  { key: 'weather_travel',        label: 'Weather / travel issue',   hint: 'Team is notified · Visit reminders reset for the new time' },
  { key: 'not_available_to_show', label: 'Not available to show',    hint: 'Admins are notified now · Visit reminders reset for the new time' },
  { key: 'other',                 label: 'Other',                    hint: 'Team is notified · Visit reminders reset for the new time' },
];

export const CANCEL_OPTIONS: OutcomeOption[] = [
  { key: 'no_longer_interested', label: 'No longer interested',     hint: 'Admins are notified · Lead marked Not Interested · No reminder' },
  { key: 'went_elsewhere',       label: 'Went with someone else',   hint: 'Admins are notified · Lead marked Not Interested · No reminder' },
  { key: 'budget_mismatch',      label: 'Budget mismatch',          hint: 'Team is notified now · Reminder in 7 days to share options' },
  { key: 'not_reachable',        label: 'Customer not reachable',   hint: 'Team is notified now · Reminder tomorrow, 10:00 AM to call again' },
  { key: 'customer_unavailable', label: 'Customer unavailable',     hint: 'Team is notified now · Reminder in 2 days to reschedule' },
  { key: 'no_longer_available',  label: 'No longer available',      hint: 'Team is notified now · Reminder tomorrow, 10:00 AM to offer alternatives' },
  { key: 'other',                label: 'Other (details required)', hint: 'Team is notified now · No reminder' },
];

const ALL = [...COMPLETED_OPTIONS, ...CANCEL_OPTIONS];

export function outcomeLabel(key: string): string {
  return ALL.find((o) => o.key === key)?.label.replace(' (details required)', '') ?? '';
}

// Reschedule time slots (same as the design)
export const TIME_SLOTS = ['10:00 AM', '11:00 AM', '12:00 PM', '4:00 PM', '5:00 PM', '6:00 PM'];
