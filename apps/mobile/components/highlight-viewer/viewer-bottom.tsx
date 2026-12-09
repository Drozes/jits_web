import * as React from "react";
import type { HighlightOutcome, HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import type { HighlightProgress } from "@jits/shared/api/highlights";
import type { ReelMetaInfo } from "@/lib/highlight/reel-meta";
import { ViewerMeta } from "./viewer-meta";
import { ViewerActions } from "./viewer-actions";
import { ReelOverlay } from "./reel-overlay";
import { reelTopLine } from "./reel-top-line";
import { ArrivalShareBar, showArrivalShareBar } from "./arrival-share-bar";
import type { ReelBinding } from "./reel-binding";
import type { ViewerShare } from "./use-viewer-share";
import type { ShareEntry } from "./use-share-entry";

/**
 * The bottom of a reel page: the meta, the right rail and, on an arrival
 * from the winner's push, the full-width Share to Instagram bar (LC-5, which
 * hides the rail Share). Every Share tap goes through the share entry (the
 * one-time Instagram sheet first when due) and says which control was tapped.
 */
export function ViewerBottom(p: {
  binding: ReelBinding;
  progress: HighlightProgress;
  meta: ReelMetaInfo;
  vs: ViewerShare;
  entry: ShareEntry;
  shareEnabled: boolean;
  source: HighlightShareSourceTag;
  outcome: HighlightOutcome | null;
  improve: () => void;
  onReport?: () => void;
}) {
  const { binding, progress, vs, entry, shareEnabled } = p;
  const bar = showArrivalShareBar({ source: p.source, arrivalShare: binding.arrivalShare === true, outcome: p.outcome, canManage: binding.canManage, shareEnabled, primaryPath: vs.share.activePath });
  const top = reelTopLine(binding);
  return (
    <ReelOverlay
      pool={binding.pool}
      index={binding.index}
      top={top}
      meta={<ViewerMeta progress={progress} meta={p.meta} />}
      rail={
        <ViewerActions
          canManage={binding.canManage}
          shareEnabled={shareEnabled}
          primaryPath={vs.share.activePath}
          canSaveToPhotos={vs.share.capabilities?.saveToPhotos ?? false}
          saving={vs.saving}
          savePermissionDenied={vs.savePermissionDenied}
          improveDisabled={progress.phase === "regenerating"}
          showArrivalShareBar={bar}
          onShare={() => entry.request("rail")}
          onSave={vs.save}
          onImprove={p.improve}
          onReport={p.onReport}
        />
      }
      bar={bar ? <ArrivalShareBar path={vs.share.activePath} onPress={() => entry.request("arrival_bar")} /> : null}
    />
  );
}
