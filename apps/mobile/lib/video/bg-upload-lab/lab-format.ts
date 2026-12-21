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
