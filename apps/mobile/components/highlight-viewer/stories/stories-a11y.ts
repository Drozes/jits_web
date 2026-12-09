import * as React from "react";
import { AccessibilityInfo, type AccessibilityActionEvent, type AccessibilityActionInfo } from "react-native";
import { reelPlayerLabel } from "@/lib/highlight/highlight-copy";
import type { ReelItem } from "@/lib/highlight/reel-types";
import { storiesPositionLabel, VIEWER_COPY } from "../viewer-copy";

/**
 * Accessibility of the stories viewer (specs/matches-tab 8.7, PM21): the
 * gestures are not discoverable with a screen reader, so the video area is
 * one adjustable element (swipe up / down = next / previous) with custom
 * actions, the magic tap toggles pause and the escape closes. With a
 * screen reader running there is no auto-advance and no hold.
 */

/** VoiceOver / TalkBack is running (kept current by one listener per mount). */
export function useScreenReaderEnabled(): boolean {
  const [on, setOn] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    try {
      AccessibilityInfo.isScreenReaderEnabled?.()
        .then((v) => {
          if (alive) setOn(v === true);
        })
        .catch(() => undefined);
    } catch {
      // No accessibility module (tests): no screen reader.
    }
    let sub: { remove: () => void } | undefined;
    try {
      sub = AccessibilityInfo.addEventListener?.("screenReaderChanged", (v: boolean) => setOn(v === true));
    } catch {
      sub = undefined;
    }
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return on;
}

export function announce(message: string): void {
  try {
    AccessibilityInfo.announceForAccessibility?.(message);
  } catch {
    // Never fail playback over an announcement.
  }
}

/** Single-reel mode has no lane item before its page loads: the subject line stays generic. */
const SINGLE_SUBJECT = "Highlight reel";

/** The reel's subject line inside C-V11 (the shipped player label: whose reel and its length). */
export function storiesSubjectLine(item: ReelItem | null, ownDurationS: number | null = null): string {
  if (!item) return ownDurationS != null ? reelPlayerLabel(ownDurationS) : SINGLE_SUBJECT;
  return reelPlayerLabel(item.durationS, { isOwn: item.isOwn, name: item.opponentName });
}

/** C-V11 for the current reel: `Reel {n} of {total}, {subject line}` (`+` while more may load). */
export function storiesLabel(index: number, count: number, more: boolean, item: ReelItem | null, ownDurationS: number | null = null): string {
  return storiesPositionLabel(index + 1, count, more, storiesSubjectLine(item, ownDurationS));
}

export type StoriesA11yCommand = "next" | "previous" | "toggle" | "close";

/** The adjustable element's actions: C-V12, C-V13, C-V14 (Pause or Play), C-V4, plus the magic tap and escape. */
export function storiesActions(paused: boolean): AccessibilityActionInfo[] {
  return [
    { name: "increment" },
    { name: "decrement" },
    { name: "magicTap" },
    { name: "escape" },
    { name: "next", label: VIEWER_COPY.nextReel },
    { name: "previous", label: VIEWER_COPY.previousReel },
    { name: "toggle", label: paused ? VIEWER_COPY.play : VIEWER_COPY.pause },
    { name: "close", label: VIEWER_COPY.close },
  ];
}

/** Maps an accessibility action to the viewer's command (swipe up on an adjustable element is increment = next). */
export function storiesCommand(e: AccessibilityActionEvent): StoriesA11yCommand | null {
  switch (e.nativeEvent.actionName) {
    case "increment":
    case "next":
      return "next";
    case "decrement":
    case "previous":
      return "previous";
    case "magicTap":
    case "toggle":
      return "toggle";
    case "escape":
    case "close":
      return "close";
    default:
      return null;
  }
}
