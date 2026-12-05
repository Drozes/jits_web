import type { MatchDetails } from "@jits/shared/api/queries";

/**
 * Fields `get_match_details` gained for the match-flow redesign (jr_be B3,
 * B4), read defensively from the match in hand. `getMatchDetails` spreads
 * the RPC's `match` object, so they are present at runtime on a new backend
 * even though `MatchDetails` does not declare them yet; on an older backend
 * every one is null and the UI leaves its piece out.
 */
export interface MatchExtras {
  winnerId: string | null;
  submissionName: string | null;
  finishTimeSeconds: number | null;
  /** When an undisputed result locks (completed_at + 24 h). */
  disputeLocksAt: string | null;
  /**
   * `matches.completed_at`: the lock-time fallback (completed_at +
   * `match_result_lock_seconds()`) when `dispute_locks_at` is absent.
   */
  completedAt: string | null;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function readMatchExtras(match: MatchDetails | null | undefined): MatchExtras {
  const m = (match ?? {}) as unknown as Record<string, unknown>;
  return {
    winnerId: str(m.winner_id),
    submissionName: str(m.submission_name),
    finishTimeSeconds: num(m.finish_time_seconds),
    disputeLocksAt: str(m.dispute_locks_at),
    completedAt: str(m.completed_at),
  };
}

/**
 * The lock time to show: the backend's `dispute_locks_at` when present, else
 * `completed_at` + the backend's lock window (`match_result_lock_seconds()`).
 * Null when neither is known; nothing is hard-coded.
 */
export function resolveDisputeLocksAt(
  disputeLocksAt: string | null,
  completedAt: string | null,
  lockSeconds: number | null,
): string | null {
  if (disputeLocksAt) return disputeLocksAt;
  if (!completedAt || lockSeconds == null) return null;
  const t = Date.parse(completedAt);
  if (!Number.isFinite(t)) return null;
  return new Date(t + lockSeconds * 1000).toISOString();
}

/** Under Confirm / Dispute: leaving is not a way to avoid the result. */
export const LEAVE_COUNTS_AS_CONFIRMING = "If you leave without disputing, it counts as confirming.";

/**
 * "Locks automatically in 23 h." Null when there is no lock time (older
 * backend) or it has already passed. The "if nobody disputes" tail is gone:
 * the line above it (LEAVE_COUNTS_AS_CONFIRMING) already says so.
 */
export function disputeLockNote(locksAt: string | null, now = Date.now()): string | null {
  if (!locksAt) return null;
  const ms = Date.parse(locksAt) - now;
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const hours = Math.floor(ms / 3_600_000);
  const when = hours >= 1 ? `${hours} h` : `${Math.max(1, Math.ceil(ms / 60_000))} min`;
  return `Locks automatically in ${when}.`;
}

/** PM-TKS-1: the `{day}` word of the verdict's dispute line (`TKS-313`). */
export const DISPUTE_DAY = { today: "TODAY", tomorrow: "TOMORROW" } as const;
export type DisputeDay = (typeof DISPUTE_DAY)[keyof typeof DISPUTE_DAY];

/**
 * "7:12 PM": an instant in the phone's local time, in the format the shipped
 * "You can fix it until {time}." line uses (hour without a leading zero,
 * two-digit minutes, AM or PM). Deterministic: no Intl, so tests and devices
 * agree.
 */
export function formatClockTime(instantMs: number): string {
  const d = new Date(instantMs);
  const h = d.getHours();
  const m = d.getMinutes();
  return `${h % 12 === 0 ? 12 : h % 12}:${m < 10 ? `0${m}` : m} ${h < 12 ? "AM" : "PM"}`;
}

/**
 * The `{time}` and `{day}` of "COUNTS NOW · OPEN TO DISPUTE UNTIL {time}
 * {day}" (PM-TKS-1, `TKS-313`), from the 24 h lock (`dispute_locks_at`, never
 * `completed_at` plus 30 minutes, never the edit time: an edit does not
 * restart the window, B-20). `{day}` is TODAY when the lock falls on the
 * phone's current local date and TOMORROW otherwise; the window is 24 hours
 * from the record and the line shows only while it is open, so no other day
 * can occur. Null when the lock is unknown or has passed: the line and the
 * "Dispute result" link are hidden then.
 */
export function disputeLineParts(locksAt: string | null, now = Date.now()): { time: string; day: DisputeDay } | null {
  if (!locksAt) return null;
  const t = Date.parse(locksAt);
  if (!Number.isFinite(t) || now >= t) return null;
  const lock = new Date(t);
  const today = new Date(now);
  const sameDay =
    lock.getFullYear() === today.getFullYear() && lock.getMonth() === today.getMonth() && lock.getDate() === today.getDate();
  return { time: formatClockTime(t), day: sameDay ? DISPUTE_DAY.today : DISPUTE_DAY.tomorrow };
}

/** True once an undisputed result can no longer be disputed. */
export function isDisputeWindowClosed(locksAt: string | null, now = Date.now()): boolean {
  if (!locksAt) return false;
  const t = Date.parse(locksAt);
  return Number.isFinite(t) && now >= t;
}
