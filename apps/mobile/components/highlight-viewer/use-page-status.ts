import * as React from "react";
import type { ReelItem } from "@/lib/highlight/reel-types";
import type { ReelBinding, ReelUnplayableReason } from "./reel-binding";

/**
 * A page tells the stories viewer what it knows about its reel (spec 8.3,
 * 8.9): the live render version (single-reel mode's watched version, with
 * the public item when the page fell back to one, and its length for C-V11)
 * and whether it cannot play (lane mode skips it).
 */
export function usePageStatus(
  binding: Pick<ReelBinding, "index" | "onVersion" | "onUnplayable">,
  status: { version: number | null; durationS: number | null; item: ReelItem | null; unplayable: ReelUnplayableReason | null },
): void {
  const { index, onVersion, onUnplayable } = binding;
  const { version, durationS, item, unplayable } = status;
  React.useEffect(() => {
    if (version != null) onVersion?.(index, version, item, durationS);
  }, [version, durationS, item, index, onVersion]);
  React.useEffect(() => {
    onUnplayable?.(index, unplayable);
  }, [unplayable, index, onUnplayable]);
}
