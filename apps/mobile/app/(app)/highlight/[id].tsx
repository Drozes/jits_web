import * as React from "react";
import { useLocalSearchParams } from "expo-router";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { ViewerShell } from "@/components/highlight-viewer/transition/viewer-shell";
import { parseHighlightSource } from "@/lib/highlight/discovery";
import { getReelSession, laneSource, parseReelLane } from "@/lib/highlight/reel-viewer-session";
import { useSuppressUploadStrip } from "@/lib/video/upload-strip-visibility";

/** The viewer's mode (`StoriesViewerMode`), read through the shell: the route imports only the shell from the viewer directory. */
type ViewerMode = React.ComponentProps<typeof ViewerShell>["mode"];

/**
 * Full-screen "Flat Stories" viewer for highlight reels (specs/matches-tab 8;
 * presentation in 8.1: a transparent modal with no native animation and no
 * native swipe-back, declared on the `highlight/[id]` Stack.Screen in
 * `app/(app)/_layout.tsx`, so the shell runs its own zoom and dismiss over
 * the surface that opened it).
 *
 * - `/highlight/<id>?source=<lane>&lane=home|matches&session=<token>`: lane
 *   mode, the stories over the lane a carousel opened with `openReelViewer`
 *   (`lib/highlight/reel-viewer-session.ts`), at the tapped reel.
 * - `/highlight/<id>?source=push|bell|home|profile|match_detail|summary`, or
 *   a lane link whose session is gone (a cold start restored the route):
 *   single-reel mode. An unknown or missing source counts as
 *   `match_detail`. `&arrival=share` (the timekeeper-mode winner push only,
 *   PM-TKS-82) lets the viewer draw the arrival share bar.
 *
 * The route has its own `BottomSheetModalProvider`: a native modal sits
 * above the root layout's provider, so a sheet portalled there (share,
 * Instagram handle, Improve this reel, report) would open BEHIND the reels
 * while the viewer counts it open and pauses (frozen video, no gestures).
 * Sheets opened inside the viewer portal here, inside the modal.
 */
export default function HighlightViewerRoute() {
  const { id, source, lane, session, arrival } = useLocalSearchParams<{ id: string; source?: string; lane?: string; session?: string; arrival?: string }>();
  // Full-screen video: no app-wide upload strip over it (jits-n2im.2).
  useSuppressUploadStrip({ kind: "all" });
  // Read once per mount: the session object stays the same while the route lives.
  const laneKey = parseReelLane(lane);
  const [mode] = React.useState<ViewerMode>(() => {
    const live = laneKey ? getReelSession(session) : null;
    if (live) return { kind: "lane", session: live };
    // An expired lane link still reports the lane it came from.
    const entry = laneKey ? laneSource(laneKey) : parseHighlightSource(source);
    return { kind: "single", highlightId: id ?? "", source: entry, ...(arrival === "share" ? { arrivalShare: true } : {}) };
  });
  return (
    <BottomSheetModalProvider>
      <ViewerShell mode={mode} />
    </BottomSheetModalProvider>
  );
}
