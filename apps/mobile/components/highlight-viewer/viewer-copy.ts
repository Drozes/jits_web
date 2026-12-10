/**
 * The few viewer strings the share module's `SHARE_COPY` does not cover
 * (jr_be spec 015 section 16.6.3). Everything share / save / sheet related
 * comes from `SHARE_COPY` (`@/lib/highlight-share`); strings shared with the
 * phase-1 card (not found, replaced, the regenerating banner, "Improve this
 * reel") come from `highlight-copy.ts`.
 */
export const VIEWER_COPY = {
  close: "Close",
  back: "Back",
  paused: "Highlights are paused right now.",
  cannotPlay: "We couldn't play this reel right now.",
  making: "Your reel is being made. It will play here as soon as it's ready.",
  noHighlight: "No highlight for this video.",
  /** C-V10 (specs/matches-tab section 11): a reel that cannot play, shown 1.5 s before it is skipped. */
  cannotPlayShort: "Couldn't play this one",
  /** C-V12 to C-V14: the stories viewer's accessibility actions. */
  nextReel: "Next reel",
  previousReel: "Previous reel",
  pause: "Pause",
  play: "Play",
  /** C-V15: announced when a reel ends with a screen reader running. */
  reelEnded: "Reel ended",
  /** The reel subject's `@handle` line (owner decision 2026-10-14; replaced Open match / View profile). */
  instagramLabel: (handle: string) => `Instagram, ${handle}`,
  instagramHint: "Opens Instagram",
  /** Short visible rail labels (C-V6 to C-V8); a11y labels stay the full strings. */
  railShare: "Share",
  railSave: "Save",
  railImprove: "Improve",
  /** C-V9: the Photos permission fallback's button. */
  settings: "Settings",
  mute: "Mute",
  unmute: "Unmute",
} as const;

/** C-V11: the video area's label. `{total}` is the loaded count, with `+` while more may load. */
export function storiesPositionLabel(n: number, total: number, more: boolean, subjectLine: string): string {
  return `Reel ${n} of ${total}${more ? "+" : ""}, ${subjectLine}`;
}

/** `progress` is a 0..1 fraction (or null before the first byte): whole percent. */
export function progressPercent(progress: number | null): number {
  if (progress == null || !Number.isFinite(progress)) return 0;
  return Math.max(0, Math.min(100, Math.round(progress * 100)));
}
