import * as React from "react";
import { Text } from "react-native";
import { ON_MEDIA } from "@/lib/theme/palette";
import { SwipeHint } from "./swipe-hint";
import { VIEWER_COPY } from "./viewer-copy";
import type { ReelBinding } from "./reel-binding";

/** Above a pager page's meta: the swipe hint (C-V1), else C-V2 on the last page, else nothing. */
export function reelTopLine(binding: Pick<ReelBinding, "showHint" | "caughtUp">): React.ReactNode {
  if (binding.showHint) return <SwipeHint />;
  if (!binding.caughtUp) return null;
  return (
    <Text testID="viewer-caught-up" className="font-mono text-caption uppercase tracking-caps text-center tabular-nums" style={{ color: ON_MEDIA.text2 }}>
      {VIEWER_COPY.caughtUp}
    </Text>
  );
}
