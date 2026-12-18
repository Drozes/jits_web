import * as React from "react";
import { Linking, Pressable, Text, View } from "react-native";
import type { HighlightProgress } from "@jits/shared/api/highlights";
import { formatInstagramHandle, instagramProfileUrl } from "@jits/shared/utils";
import { regeneratingBanner } from "@/lib/highlight/highlight-copy";
import { reelMetaLine, type ReelMetaInfo } from "@/lib/highlight/reel-meta";
import { ON_MEDIA } from "@/lib/theme/palette";
import { MonoNumbers } from "@/components/match-detail/highlight/mono-numbers";
import { VIEWER_COPY } from "./viewer-copy";
import { ViewerSubjectLine } from "./viewer-subject-line";

/**
 * Bottom-left meta of a reel page (spec 8.2): the phase-1 regenerating
 * banner, the mono `OCT 04 · 0:28` line, then the reel subject's Instagram
 * handle as a small tappable `@handle` that opens their Instagram profile
 * (owner decision 2026-10-14; it replaced Open match / View profile). No
 * handle, no line. No title line (spec 020 D), except on a public winner
 * reel (jr_be spec 025 section 14): the subject's name with its source tag above the date
 * line, since that page has no progress read (`durationS` comes from the
 * lane item instead).
 */
export function ViewerMeta({
  progress,
  meta,
  durationS,
  subject,
}: {
  progress: HighlightProgress | null;
  meta: ReelMetaInfo;
  /** A page without a progress read (public): the render's duration. */
  durationS?: number | null;
  /** A public page's subject line: the name, its source tag (`FRIEND`, `YOU TIMED`, or none) and the tag's spoken words. */
  subject?: { name: string | null; tag: string | null; a11y: string; photoUrl?: string | null } | null;
}) {
  const playback = progress?.playback ?? null;
  const duration = playback ? playback.durationS : (durationS ?? null);
  const handle = meta.instagramHandle;
  const url = instagramProfileUrl(handle);
  const label = formatInstagramHandle(handle);
  const openInstagram = React.useCallback(() => {
    if (!url) return;
    // iOS hands the universal link to the Instagram app when it is installed.
    Linking.openURL(url).catch(() => {});
  }, [url]);
  return (
    <View pointerEvents="box-none" className="gap-1">
      {progress?.phase === "regenerating" ? (
        <View testID="viewer-regenerating" pointerEvents="none" className="rounded-md px-3 py-2 mb-1" style={{ backgroundColor: ON_MEDIA.badge }}>
          <Text className="font-body text-small text-ink">
            <MonoNumbers text={regeneratingBanner(progress.renderTotal)} />
          </Text>
        </View>
      ) : null}
      {subject ? <ViewerSubjectLine {...subject} /> : null}
      {duration != null ? (
        <Text testID="viewer-meta" pointerEvents="none" className="font-mono text-small uppercase" style={{ color: ON_MEDIA.text2, fontVariant: ["tabular-nums"] }}>
          {reelMetaLine(meta.dateIso, duration)}
        </Text>
      ) : null}
      {url ? (
        <Pressable
          testID="viewer-instagram-handle"
          accessibilityRole="link"
          accessibilityLabel={VIEWER_COPY.instagramLabel(label)}
          accessibilityHint={VIEWER_COPY.instagramHint}
          hitSlop={{ top: 12, bottom: 12, left: 10, right: 10 }}
          onPress={openInstagram}
          className="self-start py-1 active:opacity-70"
        >
          <Text className="font-body text-small" style={{ color: ON_MEDIA.text }}>
            {label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
