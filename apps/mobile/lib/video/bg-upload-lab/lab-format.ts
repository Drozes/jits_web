/**
 * Pure display helpers of the background upload lab (bead jits-oibe.4).
 */

export interface LabProgressSample {
  bytesSent: number;
  bytesTotal: number;
  /** Unix ms when the sample arrived. */
  at: number;
  /** Bytes per second since the previous sample, or null for the first one. */
  rateBps: number | null;
}

/** The next sample for an id, with the rate measured against the previous one. */
export function nextProgressSample(
  prev: LabProgressSample | undefined,
  bytesSent: number,
  bytesTotal: number,
  at: number,
): LabProgressSample {
  if (!prev || at <= prev.at || bytesSent < prev.bytesSent) {
    return { bytesSent, bytesTotal, at, rateBps: null };
  }
  return { bytesSent, bytesTotal, at, rateBps: ((bytesSent - prev.bytesSent) * 1000) / (at - prev.at) };
}

const MIB = 1024 * 1024;

export function formatMb(bytes: number): string {
  return `${(bytes / MIB).toFixed(1)} MB`;
}

export function formatRate(rateBps: number | null): string {
  return rateBps == null ? "-" : `${(rateBps / MIB).toFixed(2)} MB/s`;
}

export function formatPercent(sent: number, total: number): string {
  return total > 0 ? `${Math.min(100, (sent / total) * 100).toFixed(1)}%` : "-";
}

/** The last progress entry written to the log for one task. */
export interface LabLoggedProgress {
  bytesSent: number;
  at: number;
}

/** A task's progress is logged at most once per this share of the file... */
export const PROGRESS_LOG_STEP = 0.05;
/** ...or once per this many ms, whichever comes first. */
export const PROGRESS_LOG_INTERVAL_MS = 10_000;

/**
 * Whether one progress event goes into the on-disk log. The first and the
 * last (all bytes sent) always do; between them, one entry per 5% of the
 * file or per 10 s. iOS can fire progress many times a second, and an
 * unthinned log rotates away the start, AppState and relaunch entries a
 * long run exists to show.
 */
export function shouldLogProgress(
  prev: LabLoggedProgress | undefined,
  bytesSent: number,
  bytesTotal: number,
  at: number,
): boolean {
  if (!prev) return true;
  if (bytesTotal > 0 && bytesSent >= bytesTotal && prev.bytesSent < bytesTotal) return true;
  if (at - prev.at >= PROGRESS_LOG_INTERVAL_MS) return true;
  return bytesTotal > 0 && bytesSent - prev.bytesSent >= bytesTotal * PROGRESS_LOG_STEP;
}
