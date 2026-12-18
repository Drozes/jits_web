import * as React from "react";
import type { MatchUploadEntry } from "./match-upload-store";
import { probeUploadJob } from "./upload-persistence";

/**
 * True once this phone is KNOWN to hold no upload job of `viewerId` for the
 * match: no entry in the upload store, and storage answered with no record
 * (or another athlete's) (jits-8pyo). False while that read is in flight,
 * and also when storage cannot be read or the record is unreadable: that is
 * unknown, not absent, so "I didn't film this" stays hidden on the phone
 * that did record. Re-read whenever this phone's entry for the match comes
 * or goes.
 */
export function useLocalJobAbsent(
  matchId: string | null | undefined,
  viewerId: string | null | undefined,
  entry: MatchUploadEntry | null,
): boolean {
  const [absentFor, setAbsentFor] = React.useState<string | null>(null);
  const hasEntry = entry != null;
  const key = matchId && viewerId ? `${viewerId}::${matchId}` : null;

  React.useEffect(() => {
    setAbsentFor(null);
    if (!key || !matchId || !viewerId || hasEntry) return;
    let cancelled = false;
    probeUploadJob(matchId)
      .then((probe) => {
        if (cancelled) return;
        const absent = probe.state === "missing" || (probe.state === "found" && probe.job.uploaderAthleteId !== viewerId);
        if (absent) setAbsentFor(key);
      })
      .catch(() => {
        // Unknown: never claim the clip is absent.
      });
    return () => {
      cancelled = true;
    };
  }, [key, matchId, viewerId, hasEntry]);

  return !hasEntry && key != null && absentFor === key;
}
