import * as React from "react";
import type { ReelPoolController } from "@/lib/highlight/reel-player-pool";
import type { ReelPoster } from "./reel-poster";
import type { FrameReport, ReelBinding } from "./reel-binding";

/** What a cube face's stage is bound to (it outlives the reels the face shows). */
export interface FaceStage {
  pool: ReelPoolController;
  /** The face's pooled player. */
  slot: number;
  /** The reel the face shows, null while the face is parked. */
  index: number | null;
  /** The lane's signed cover (lane mode). */
  poster: ReelPoster | null;
}

/** A face's page before it has reported (a landing's first frame): the loading stage. */
export const LOADING_FRAME: FrameReport = { source: null, playbackFailed: false, onRetry: () => undefined };

/**
 * A page's request for its face's stage (jits-19w7.3 C2): reported to the
 * face (`binding.frame`) in a layout effect, so the face redraws its one
 * `ViewerFrame` before the frame is painted; renders nothing itself. Every
 * page state renders one (a message state with `blank`), so the stage
 * always follows the page on screen.
 */
export function PageFrame({ binding, source, playbackFailed, onRetry, blank = false }: FrameReport & { binding: ReelBinding }): null {
  const send = binding.frame;
  // One stable "Try again" per page (it calls the latest), so a new callback identity is not a new report.
  const retryRef = React.useRef(onRetry);
  retryRef.current = onRetry;
  const bindingRef = React.useRef(binding);
  bindingRef.current = binding;
  // Try again also starts the slot's recovery ladder over (jits-19w7.5): reload, fresh player, then the page.
  const [retry] = React.useState(() => () => {
    const b = bindingRef.current;
    b.pool.resetRecovery(b.index);
    retryRef.current();
  });
  React.useLayoutEffect(() => {
    send({ source, playbackFailed, onRetry: retry, blank });
  }, [send, source, playbackFailed, retry, blank]);
  return null;
}

/** Two reports draw the same stage (a source is compared by what it plays, not by identity). */
export function sameFrame(a: FrameReport, b: FrameReport): boolean {
  const sa = a.source;
  const sb = b.source;
  const sameSource =
    sa === sb || (!!sa && !!sb && sa.url === sb.url && sa.posterUrl === sb.posterUrl && sa.posterPath === sb.posterPath && sa.version === sb.version);
  return sameSource && a.playbackFailed === b.playbackFailed && a.onRetry === b.onRetry && !!a.blank === !!b.blank;
}
