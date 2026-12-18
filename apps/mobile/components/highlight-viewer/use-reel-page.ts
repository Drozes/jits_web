import * as React from "react";
import type { HighlightDetail, HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { useMyHighlight } from "@/lib/highlight/use-my-highlight";
import { useHighlightRating } from "@/lib/highlight/use-highlight-rating";
import { peekHighlightProgress, rememberHighlightProgress } from "@/lib/highlight/reel-prefetch";
import { track } from "@/lib/highlight-share";
import { useViewerOpened } from "./use-viewer-opened";
import { useViewerShare } from "./use-viewer-share";
import { useViewerRefresh } from "./use-viewer-refresh";
import type { ReelBinding, ReelUnplayableReason } from "./reel-binding";
import { usePageStatus } from "./use-page-status";

const NOOP = () => undefined;

/**
 * One viewer page's wiring: the reel's progress + signed live render
 * (`useMyHighlight`), offered to the page's pooled player. Only the CURRENT
 * page reads progress and subscribes to it (spec 8.3); a neighbour draws
 * from the cached read (`peekHighlightProgress`) and its prefetched
 * signature. `viewer_opened` for the current page only; the share flow and
 * the phase-1 rating sheet, both forced off when the reel is not the
 * athlete's (`binding.canManage` false); sheet state reported to the
 * viewer, which turns its gestures off while one is open; the live version
 * and an unplayable reel reported to the viewer (the watched rule and the
 * error skip).
 */
export function useReelPage(detail: HighlightDetail, source: HighlightShareSourceTag, binding: ReelBinding) {
  const { pool, index, active, canManage } = binding;
  const seed = binding.prefetched ? peekHighlightProgress(detail.matchVideoId) : null;
  // Every page signs through the shared signature cache (round 4): a reopen within the reuse window loads the same URL.
  const my = useMyHighlight(detail.matchVideoId, 0, { preferCached: true, live: active, seed });
  useViewerRefresh(active ? my.reload : NOOP);
  const playback = my.progress?.playback ?? null;
  const version = playback?.version ?? detail.version;
  React.useEffect(() => {
    if (active && my.progress) rememberHighlightProgress(my.progress);
  }, [active, my.progress]);
  useViewerOpened(detail.highlightId, active ? (playback?.version ?? null) : null, source, {
    swiped: binding.swiped,
    method: binding.method,
    firstOpen: binding.firstOpen,
    own: canManage,
  });
  const shareDetail = React.useMemo(
    () => (canManage ? detail : { ...detail, shareEnabled: false }),
    [canManage, detail],
  );
  const vs = useViewerShare(shareDetail, playback?.durationS ?? null, source, playback?.version ?? null);
  const fb = useHighlightRating(detail.highlightId, version, my.refresh);
  const { openImprove } = fb;
  const improve = React.useCallback(() => {
    if (!canManage) return;
    track(detail.highlightId, "improve_tapped", { source });
    openImprove();
  }, [canManage, detail.highlightId, openImprove, source]);

  const src = my.source;
  const { signedAt, signMaxAgeMs } = my;
  // The signature's real age (round 5): a URL from the cache may be up to 45 min old already.
  React.useEffect(() => {
    pool.offer(index, src ? `${detail.highlightId}:${src.version}` : "", src, signedAt ?? undefined, signMaxAgeMs);
  }, [pool, index, detail.highlightId, src, signedAt, signMaxAgeMs]);
  const { onPlayerError } = my;
  React.useEffect(() => {
    pool.onError(index, onPlayerError);
    return () => pool.onError(index, null);
  }, [pool, index, onPlayerError]);

  const unplayable = unplayableReason(my.playbackFailed, my.progress && !playback ? my.progress.phase : null);
  usePageStatus(binding, { version: playback?.version ?? null, durationS: playback?.durationS ?? null, item: null, unplayable });

  const modalOpen = vs.sheetOpen || fb.sheetOpen;
  // An open sheet pauses the visible reel until it closes (spec 8.3).
  React.useEffect(() => {
    if (!active || !modalOpen) return;
    pool.setSuspended(true);
    return () => pool.setSuspended(false);
  }, [active, modalOpen, pool]);
  const { onModalChange } = binding;
  React.useEffect(() => {
    if (!onModalChange) return;
    onModalChange(modalOpen);
    return () => {
      if (modalOpen) onModalChange(false);
    };
  }, [modalOpen, onModalChange]);

  return { my, vs, fb, improve, shareEnabled: shareDetail.shareEnabled };
}

/** A reel being made again (planning, rendering, regenerating) is not a failure: the page waits for it (spec 8.3). */
const IN_FLIGHT = new Set(["waiting_for_analysis", "planning", "rendering", "regenerating"]);

/** Why a page cannot play: its player failed, or its progress has no playable render (a lane skips it). */
function unplayableReason(playbackFailed: boolean, phaseWithoutPlayback: string | null): ReelUnplayableReason | null {
  if (playbackFailed) return "player_error";
  if (phaseWithoutPlayback == null || IN_FLIGHT.has(phaseWithoutPlayback)) return null;
  return phaseWithoutPlayback === "invalidated" ? "replaced" : "failed";
}
