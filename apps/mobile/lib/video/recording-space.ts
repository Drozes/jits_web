import * as React from "react";
import * as FileSystem from "expo-file-system/legacy";

/**
 * Rough on-disk rate of a match recording: 720p (`camera-overlay.tsx`) at
 * about 8 Mbit/s, the high end of what iOS writes for 720p H.264/HEVC, so
 * the estimate errs toward warning. A 10-minute match is ~600 MB.
 */
export const RECORDING_BYTES_PER_SECOND = 1_000_000;
/** Headroom on top of the estimate (the bead's x1.2). */
export const RECORDING_SPACE_MARGIN = 1.2;
/** Used when the match length is unknown. */
export const DEFAULT_MATCH_SECONDS = 600;

export function estimateRecordingBytes(durationSeconds: number | null | undefined): number {
  const seconds = durationSeconds && durationSeconds > 0 ? durationSeconds : DEFAULT_MATCH_SECONDS;
  return Math.ceil(seconds * RECORDING_BYTES_PER_SECOND * RECORDING_SPACE_MARGIN);
}

/** GB to free, rounded UP to a tenth so freeing that much is always enough. */
function gbToFreeOf(bytes: number): number {
  return Math.max(1, Math.ceil(bytes / (1024 * 1024 * 1024) / 0.1)) / 10;
}

/** "1.2" GB ("1" for a whole number, as shipped). */
function gbText(gb: number): string {
  return (Math.round(gb * 10) / 10).toFixed(1).replace(/\.0$/, "");
}

/** The shipped alert for a phone without room, for `gbToFree` GB (also inside the own-weight film card, P-TKS-03 frame 1c). */
export function lowSpaceText(gbToFree: number): string {
  return `Not enough space on this phone to record. Free up ${gbText(gbToFree)} GB.`;
}

/** How many GB this phone must free to hold the recording (rounded up to a tenth), or null with room or no reading. */
export function recordingShortfallGb(freeBytes: number | null, durationSeconds: number | null | undefined): number | null {
  if (freeBytes == null || !Number.isFinite(freeBytes)) return null;
  const needed = estimateRecordingBytes(durationSeconds);
  if (freeBytes >= needed) return null;
  return gbToFreeOf(needed - freeBytes);
}

/** The warning for a phone without room for the recording, else null (deck section 8). */
export function recordingSpaceWarning(freeBytes: number | null, durationSeconds: number | null | undefined): string | null {
  const gb = recordingShortfallGb(freeBytes, durationSeconds);
  return gb == null ? null : lowSpaceText(gb);
}

/**
 * Check free disk once recording is switched on at the face-off
 * (jits-n2im.6), so a full phone is said up front instead of failing the
 * recording with a generic error. A failed read says nothing: the check
 * is advice, never a gate.
 */
export function useRecordingSpaceWarning(enabled: boolean, durationSeconds: number | null | undefined): string | null {
  const [freeBytes, setFreeBytes] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (!enabled) {
      setFreeBytes(null);
      return;
    }
    let cancelled = false;
    void Promise.resolve()
      .then(() => FileSystem.getFreeDiskStorageAsync())
      .then((bytes) => {
        if (!cancelled) setFreeBytes(bytes);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return enabled ? recordingSpaceWarning(freeBytes, durationSeconds) : null;
}

/**
 * The own-weight film card's space check (timekeeper mode, simplified;
 * P-TKS-03 frame 1c): ONCE, when the face-off opens (`enabled` turns true),
 * whatever the switch says, so a phone without room starts the card OFF with
 * the alert. The shipped hook above checks only while the legacy switch is
 * on; the legacy face-off keeps it. A failed read says nothing: the check is
 * advice, never a gate.
 */
export function useFreeSpaceAtOpen(enabled: boolean, durationSeconds: number | null | undefined): { gbToFree: number } | null {
  return useFreeSpaceCheckAtOpen(enabled, durationSeconds).lowSpace;
}

/** `useFreeSpaceAtOpen` plus whether the reading is in (`checked`: read, or the read failed), so the card can wait for it. */
export function useFreeSpaceCheckAtOpen(
  enabled: boolean,
  durationSeconds: number | null | undefined,
): { checked: boolean; lowSpace: { gbToFree: number } | null } {
  const [reading, setReading] = React.useState<{ freeBytes: number | null } | null>(null);
  const checkedRef = React.useRef(false);
  React.useEffect(() => {
    if (!enabled || checkedRef.current) return;
    checkedRef.current = true;
    let cancelled = false;
    void Promise.resolve()
      .then(() => FileSystem.getFreeDiskStorageAsync())
      .then((bytes) => {
        if (!cancelled) setReading({ freeBytes: bytes });
      })
      .catch(() => {
        if (!cancelled) setReading({ freeBytes: null });
      });
    return () => {
      cancelled = true;
      checkedRef.current = false;
    };
  }, [enabled]);
  const gb = enabled && reading ? recordingShortfallGb(reading.freeBytes, durationSeconds) : null;
  const checked = enabled && reading != null;
  return React.useMemo(() => ({ checked, lowSpace: gb == null ? null : { gbToFree: gb } }), [checked, gb]);
}
