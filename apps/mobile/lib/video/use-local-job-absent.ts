import * as React from "react";
import type { MatchUploadEntry } from "./match-upload-store";
import { loadUploadJob } from "./upload-persistence";

/**
 * True once this phone is KNOWN to hold no upload job of `viewerId` for the
 * match: no entry in the upload store and none persisted (jits-8pyo). False
 * while that read is in flight or fails, so the "This phone doesn't have the
 * film" state never flashes on the phone that did record before its jobs
 * load. Re-read whenever this phone's entry for the match comes or goes.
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
    loadUploadJob(matchId)
      .then((job) => {
        if (!cancelled && (!job || job.uploaderAthleteId !== viewerId)) setAbsentFor(key);
      })
      .catch(() => {
        // Unreadable storage: unknown, so never claim the clip is absent.
      });
    return () => {
      cancelled = true;
    };
  }, [key, matchId, viewerId, hasEntry]);

  return !hasEntry && key != null && absentFor === key;
}
