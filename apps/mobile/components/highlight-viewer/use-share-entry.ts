import * as React from "react";
import type { HighlightShareSourceTag } from "@jits/shared/api/highlight-share";
import { setOwnInstagramHandle } from "@jits/shared/api/highlight-share";
import { AuthContext } from "@/lib/auth/auth-context";
import { supabase } from "@/lib/supabase/client";
import { SHIPPED_COPY } from "@/lib/match-flow/timekeeper-copy";
import { useSendCeiling } from "@/lib/match-flow/send-timing";
import { hasAskedIgHandle, markIgHandleAsked, track } from "@/lib/highlight-share";
import { toast } from "@/components/ui/toast";

/** Which control the athlete tapped: the full-width arrival bar or the rail Share (`share_tapped` detail `surface`). */
export type ShareSurface = "arrival_bar" | "rail";

export interface ShareEntry {
  /** Every Share tap goes through here: the one-time Instagram sheet first when it is due, else straight to the share flow. */
  request: (surface: ShareSurface) => void;
  igSheetOpen: boolean;
  igSaving: boolean;
  /** "Save and share": saves the handle, logs `ig_handle_saved`, closes the sheet, then shares. A failed save keeps the sheet open. */
  saveHandle: (raw: string) => void;
  /** "Share without it": logs `ig_handle_skipped`, closes the sheet, then shares. */
  skipHandle: () => void;
  /** The sheet finished closing (answer or swipe). Only an answer continues to the share. */
  onIgSheetClosed: () => void;
}

/**
 * The share entry point of the viewer (P-TKS-08 frame 3, PM-TKS-6, PM-TKS-13).
 * The Instagram sheet appears once, before the share sheet, only when the
 * athlete has no handle and has not answered on this device (AsyncStorage
 * `ig-handle-asked.<athleteId>`). It logs `ig_handle_prompt_shown` when it
 * opens and `ig_handle_saved` or `ig_handle_skipped` on the answer; swiping
 * the sheet away is no answer (nothing is stored, no share starts, it asks
 * again next time). With no signed-in athlete in context the sheet never shows,
 * and it never shows outside an `arrival=share` arrival: a legacy reel's Share
 * (rail or otherwise) opens the shipped share sheet directly (PM-TKS-83).
 */
export function useShareEntry(
  highlightId: string,
  source: HighlightShareSourceTag,
  openShare: (surface: ShareSurface) => void,
  /** The arrival is the timekeeper-mode winner push (`source=push` and `arrival=share`). Only then can the one-time sheet show (PM-TKS-83 M1). */
  arrivalShare: boolean,
): ShareEntry {
  const auth = React.useContext(AuthContext);
  const athlete = auth?.athlete ?? null;
  const refreshAthleteSoft = auth?.refreshAthleteSoft;
  const { within } = useSendCeiling();
  const [igSheetOpen, setIgSheetOpen] = React.useState(false);
  const [igSaving, setIgSaving] = React.useState(false);
  const surfaceRef = React.useRef<ShareSurface>("rail");
  const proceedRef = React.useRef(false);
  const checkingRef = React.useRef(false);
  const savingRef = React.useRef(false);
  const openRef = React.useRef(openShare);
  openRef.current = openShare;

  const athleteId = athlete?.id ?? null;
  const hasHandle = !!athlete?.instagram_handle;

  const request = React.useCallback(
    (surface: ShareSurface) => {
      if (checkingRef.current || igSheetOpen) return;
      surfaceRef.current = surface;
      if (!arrivalShare || athleteId === null || hasHandle) {
        openRef.current(surface);
        return;
      }
      checkingRef.current = true;
      void hasAskedIgHandle(athleteId)
        .then((asked) => {
          if (asked) {
            openRef.current(surface);
            return;
          }
          track(highlightId, "ig_handle_prompt_shown", { source, surface });
          setIgSheetOpen(true);
        })
        .finally(() => {
          checkingRef.current = false;
        });
    },
    [arrivalShare, athleteId, hasHandle, highlightId, igSheetOpen, source],
  );

  const answered = React.useCallback(() => {
    proceedRef.current = true;
    setIgSheetOpen(false);
  }, []);

  const saveHandle = React.useCallback(
    (raw: string) => {
      if (athleteId === null || savingRef.current) return;
      savingRef.current = true;
      setIgSaving(true);
      void within(setOwnInstagramHandle(supabase, athleteId, raw))
        .then(async (res) => {
          if (!res.ok) {
            toast.error(SHIPPED_COPY.checkConnection);
            return;
          }
          await markIgHandleAsked(athleteId);
          track(highlightId, "ig_handle_saved", { source, surface: surfaceRef.current });
          void refreshAthleteSoft?.();
          answered();
        })
        .finally(() => {
          savingRef.current = false;
          setIgSaving(false);
        });
    },
    [answered, athleteId, highlightId, refreshAthleteSoft, source, within],
  );

  const skipHandle = React.useCallback(() => {
    if (athleteId === null || savingRef.current) return;
    void markIgHandleAsked(athleteId);
    track(highlightId, "ig_handle_skipped", { source, surface: surfaceRef.current });
    answered();
  }, [answered, athleteId, highlightId, source]);

  const onIgSheetClosed = React.useCallback(() => {
    setIgSheetOpen(false);
    if (!proceedRef.current) return;
    proceedRef.current = false;
    openRef.current(surfaceRef.current);
  }, []);

  return { request, igSheetOpen, igSaving, saveHandle, skipHandle, onIgSheetClosed };
}
