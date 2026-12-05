import type { MatchUploadEntry } from "@/lib/video/match-upload-store";

/**
 * What the timekeeper's done screen says about this phone's film (board
 * P-TKS-07 frames 7, 8, 8b, 9). Pure.
 *
 *   none       nothing to say: no entry (nothing recorded here, or this run
 *              never saw the upload), or a `pending` entry once the recorder
 *              has finished. Such an entry is a recording that produced no
 *              clip: the recorder marks the attempt `pending` before
 *              `recordAsync` and never writes the entry again when the
 *              recording ends with no file (`use-video-recorder.ts`, the
 *              no-URI and failed-start paths), so it would read `pending` for
 *              the life of the run. The screen never asks to keep the app open
 *              for a film that will never upload (spike SPIKE-SIM-TIMEKEEPER
 *              open question 3).
 *              While the recorder is still finishing (`recording` or
 *              `stopping`: the file has not resolved yet, which a one-tap
 *              "Record draw" at the buzzer can beat), `pending` is film
 *              coming: `uploading` at 0% (review r1 m-3), so Done does not
 *              start as the primary and then drop when the upload begins.
 *   uploading  the film is on its way: the plate with its percent (frame 7,
 *              or frame 9 when the binary uploads in the background).
 *   up         the film landed (frame 8b).
 *   attention  paused or failed: the shipped upload line, with its Try again.
 */
export type DoneUploadView =
  | { kind: "none" }
  | { kind: "uploading"; pct: number; background: boolean }
  | { kind: "up" }
  | { kind: "attention" };

export function doneUploadView(
  entry: Pick<MatchUploadEntry, "status" | "progress"> | null,
  backgroundUploadSupported: boolean,
  /** The wizard's recorder is still finishing the clip (`recording` or `stopping`). */
  recorderFinishing = false,
): DoneUploadView {
  switch (entry?.status) {
    case "pending":
      return recorderFinishing ? { kind: "uploading", pct: 0, background: backgroundUploadSupported } : { kind: "none" };
    case "uploading":
      return { kind: "uploading", pct: percentOf(entry.progress), background: backgroundUploadSupported };
    case "uploaded":
      return { kind: "up" };
    case "paused":
    case "error":
      return { kind: "attention" };
    default:
      return { kind: "none" };
  }
}

/** 0 to 100, whole: the server-confirmed fraction (null before the first byte lands reads 0). */
function percentOf(progress: number | null): number {
  if (progress == null || !Number.isFinite(progress)) return 0;
  return Math.round(Math.max(0, Math.min(1, progress)) * 100);
}

/**
 * Done is the one primary unless the film is still uploading in a binary
 * that cannot upload in the background (frame 7: nothing should be tapped,
 * Done is a secondary and asks first, frame 8).
 */
export function doneIsPrimary(view: DoneUploadView): boolean {
  return !(view.kind === "uploading" && !view.background);
}

/** Done asks first (frame 8) only while leaving would pause the film. */
export function doneAsksFirst(view: DoneUploadView): boolean {
  return view.kind === "uploading" && !view.background;
}
