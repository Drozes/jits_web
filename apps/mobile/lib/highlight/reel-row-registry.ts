import type { ReelLaneKey } from "./reel-types";
import type { Rect } from "./viewer-transition-math";

/**
 * The bridge between an open stories viewer and the reel row that opened it
 * (specs/matches-tab 8.4, S26, S29, S30; jits-19w7.2). The viewer is a
 * separate route, so it cannot hold the row's refs: each mounted carousel
 * registers one handle per lane here, and the viewer's shell asks it to
 * hide the lifted tile and, on close, to follow the reel current at close and
 * report that tile's poster rect to fly into.
 *
 * One handle per lane: Home's row is `home`, the Film tab's is `matches`.
 * A row that unmounts takes its handle with it, and every call on a lane
 * with no row is a no-op (the shell then fades out instead).
 */
export interface ReelRowHandle {
  /**
   * Scroll the row, without animation, so this reel's tile is fully visible
   * (unchanged when it already is, otherwise centred, clamped to the ends),
   * hide that tile, and resolve its poster rect in window coordinates. A
   * reel with no tile in the row scrolls to the last ready tile and resolves
   * null; so does a tile that cannot be measured.
   */
  follow(highlightId: string): Promise<Rect | null>;
  /** Hide one ready tile (the reel lifted into the viewer), or show them all again (null). */
  setHidden(highlightId: string | null): void;
}

/** How long a close waits for the row to scroll and measure before it falls back to the fade. */
export const ROW_FOLLOW_TIMEOUT_MS = 160;

const rows = new Map<ReelLaneKey, ReelRowHandle>();

/** Register a lane's row; returns the unregister function (a no-op once another row took the lane). */
export function registerReelRow(lane: ReelLaneKey, handle: ReelRowHandle): () => void {
  rows.set(lane, handle);
  return () => {
    if (rows.get(lane) === handle) rows.delete(lane);
  };
}

export function getReelRow(lane: ReelLaneKey | null): ReelRowHandle | null {
  return lane ? (rows.get(lane) ?? null) : null;
}

/** Hide the lifted tile (or show every tile again with null). Safe with no row. */
export function setReelRowHidden(lane: ReelLaneKey | null, highlightId: string | null): void {
  try {
    getReelRow(lane)?.setHidden(highlightId);
  } catch {
    // A row mid-unmount: nothing to hide.
  }
}

/**
 * Ask the lane's row to follow `highlightId` (see `ReelRowHandle.follow`).
 * Never rejects and never waits longer than `timeoutMs`: no row, a failed
 * or slow measure all resolve null, and the shell fades out instead.
 */
export function followReelRow(lane: ReelLaneKey | null, highlightId: string, timeoutMs = ROW_FOLLOW_TIMEOUT_MS): Promise<Rect | null> {
  const row = getReelRow(lane);
  if (!row) return Promise.resolve(null);
  return new Promise((resolve) => {
    let done = false;
    const finish = (rect: Rect | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(rect);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      row.follow(highlightId).then(finish, () => finish(null));
    } catch {
      finish(null);
    }
  });
}

/** Tests only. */
export function __resetReelRowsForTests(): void {
  rows.clear();
}
