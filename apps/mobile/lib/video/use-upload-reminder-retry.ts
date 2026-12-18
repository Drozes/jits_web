import * as React from "react";
import { UPLOAD_REMINDER_FROM } from "@/lib/notifications/upload-reminder";
import { useMatchUpload, type MatchUploadEntry } from "./match-upload-store";
import { isTerminalUploadClass } from "./upload-errors";
import { retryMatchUpload } from "./upload-control";

/**
 * Whether opening a match from an upload reminder should restart this
 * phone's upload for it (jits-8pyo, PLAN 2.4): only a job that is parked
 * ("paused" or "error") for a reason a retry can fix. Never for a terminal
 * class (the clip is gone, too large, refused: Discard is the way out) and
 * never for a clip waiting on AI consent (that needs the athlete's OK, which
 * the Film status row asks for).
 */
export function shouldRetryFromReminder(entry: MatchUploadEntry | null): boolean {
  if (!entry) return false;
  if (entry.status !== "paused" && entry.status !== "error") return false;
  if (entry.errorClass === "needs_consent") return false;
  return !isTerminalUploadClass(entry.errorClass);
}

/**
 * Match detail opened from an upload reminder (`from=upload_reminder`):
 * restart this phone's parked upload once, so a tap on the push is all it
 * takes. A job that is already running, or that the launch sweep resumes on
 * its own, is left alone. Fires at most once per screen and match, also
 * when the job only reaches the store after the screen mounted.
 */
export function useUploadReminderRetry(matchId: string | null | undefined, from: string | string[] | undefined): void {
  const fromReminder = (Array.isArray(from) ? from[0] : from) === UPLOAD_REMINDER_FROM;
  const entry = useMatchUpload(matchId ?? "");
  const fired = React.useRef<string | null>(null);
  const eligible = fromReminder && !!matchId && shouldRetryFromReminder(entry);

  React.useEffect(() => {
    if (!eligible || !matchId || fired.current === matchId) return;
    fired.current = matchId;
    void retryMatchUpload(matchId);
  }, [eligible, matchId]);
}
