export type VisitState = 'awaiting' | 'upcoming' | 'done' | 'cancelled';

export interface Visit {
  _id: string;                 // lead id
  name: string;
  phone: string;
  status: string;              // lead status
  assignedTo: { _id: string; name: string } | null;
  visitorDate: string;         // "DD MMM YYYY"
  visitorTime: string;         // "4:00 PM" or ''
  visitStatus: 'scheduled' | 'completed' | 'cancelled';
  visitOutcome: string;        // reason key (completed / cancelled)
  visitOutcomeNote: string;
  visitRescheduleCount: number;
  visitUpdatedAt: string | null;
  visitAt: string | null;      // exact ISO instant, null when the visit has no time
  dueAt: string;               // ISO — when the visit needs an update
  state: VisitState;
}

export interface VisitCounts {
  awaiting: number;
  upcoming: number;
  done: number;
  cancelled: number;
}
