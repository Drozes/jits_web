import * as React from "react";
import { View } from "react-native";
import { Send } from "lucide-react-native";
import type { HighlightOutcome, HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { SHARE_COPY, type SharePath } from "@/lib/highlight-share";
import { Button } from "@/components/ui/elo-system/button";

/**
 * LC-5: the ONE prop the viewer derives for the arrival share bar. The bar is
 * the winner's payoff from the reel push (P-TKS-08 frame 2): it shows only
 * when the viewer was opened from the push (`source === "push"`) by a link that
 * carries `arrival=share` (PM-TKS-82: a legacy two-athlete push does not, so
 * its viewer is the shipped one), only on the
 * athlete's own WINNING reel (a loser or draw reel keeps the rail, C9 and
 * frame 7), and only when a share path exists and sharing is on (the same
 * rule that offers the rail Share). While it shows, the rail Share is hidden
 * so the page has exactly one Signal Red CTA.
 */
export function showArrivalShareBar(p: {
  source: HighlightShareSourceTag;
  /** The deep link carried `arrival=share`: only the timekeeper-mode winner push does (PM-TKS-82). */
  arrivalShare: boolean;
  outcome: HighlightOutcome | null;
  canManage: boolean;
  shareEnabled: boolean;
  primaryPath: SharePath | null;
}): boolean {
  return p.source === "push" && p.arrivalShare && p.outcome === "win" && p.canManage && p.shareEnabled && p.primaryPath !== null;
}

/**
 * The full-width "Share to Instagram" bar under the thumb (frame 2): Send
 * icon, the shipped label (uppercased by the button), Signal Red. "Share
 * reel" on a build whose only path is the share sheet, like the rail.
 */
export function ArrivalShareBar({ path, onPress }: { path: SharePath | null; onPress: () => void }) {
  const label = path === "reels" ? SHARE_COPY.shareToInstagram : SHARE_COPY.shareReel;
  return (
    <View testID="viewer-arrival-bar" pointerEvents="box-none">
      <Button
        testID="viewer-arrival-share"
        label={label}
        variant="primary"
        height={48}
        className="w-full"
        icon={(color) => <Send size={16} color={color} />}
        onPress={onPress}
      />
    </View>
  );
}
