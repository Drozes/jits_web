import * as React from "react";
import { toast } from "@/components/ui/toast";
import type { SeatReleaseReason } from "@jits/shared/api/timekeeper";
import { useMatchSyncContext } from "./match-sync-context";
import { useSendCeiling } from "./send-timing";
import { releaseSeatForReason } from "./timekeeper-actions";
import { TIMEKEEPER_COPY } from "./timekeeper-copy";

/** Tries of one reasoned release before it says it could not leave (a network error each time). */
export const SEAT_RELEASE_TRIES = 3;
/** The wait between two tries. */
export const SEAT_RELEASE_RETRY_MS = 2_000;

export type SeatReleaseStatus = "idle" | "releasing" | "released" | "failed";

/**
 * The seat's reasoned end before the start (B-43, PM-TKS-28; board P-TKS-05
 * frames 5 and 6), through Foundation's `releaseSeatForReason`
 * (`release_timekeeper_seat`): `camera_denied` as soon as the camera is
 * denied with no re-ask (no trip to Settings while seated, X-11), and
 * `consent_refused` when the timekeeper refuses the recording consent on the
 * seat. One release at a time, each try bounded by `SEND_CEILING_MS`;
 * `released` is the one outcome that shows the camera exit (and only then
 * Settings, since the seat is already gone). `moved_on` re-reads (the match
 * or the seat moved on); `use_leave` means the match has started, where the
 * reasoned release does not apply and the live screen's Leave does. A
 * failure is tried again up to `SEAT_RELEASE_TRIES` times, then says
 * "Couldn't leave" (jits-o47s.30) and stays `failed`.
 */
export function useTimekeeperSeatRelease(matchId: string): {
  status: SeatReleaseStatus;
  reason: SeatReleaseReason | null;
  release: (reason: SeatReleaseReason) => void;
} {
  const { reconcileNow } = useMatchSyncContext();
  const ceiling = useSendCeiling();
  const [status, setStatus] = React.useState<SeatReleaseStatus>("idle");
  const [reason, setReason] = React.useState<SeatReleaseReason | null>(null);
  const busyRef = React.useRef(false);
  const doneRef = React.useRef(false);
  const mountedRef = React.useRef(true);
  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const release = React.useCallback(
    (why: SeatReleaseReason) => {
      if (busyRef.current || doneRef.current) return;
      busyRef.current = true;
      setReason(why);
      setStatus("releasing");
      void (async () => {
        for (let attempt = 1; attempt <= SEAT_RELEASE_TRIES; attempt++) {
          const outcome = await ceiling.within(releaseSeatForReason(matchId, why));
          if (!mountedRef.current) return;
          if (outcome === "released") {
            doneRef.current = true;
            busyRef.current = false;
            setStatus("released");
            reconcileNow();
            return;
          }
          if (outcome === "moved_on" || outcome === "use_leave") {
            busyRef.current = false;
            setStatus("idle");
            reconcileNow();
            return;
          }
          if (attempt < SEAT_RELEASE_TRIES) {
            await new Promise((r) => setTimeout(r, SEAT_RELEASE_RETRY_MS));
            if (!mountedRef.current) return;
          }
        }
        busyRef.current = false;
        setStatus("failed");
        const f = TIMEKEEPER_COPY["TKS-N11"].leaveFailed;
        toast.error({ text1: f.title, description: f.description });
        reconcileNow();
      })();
    },
    [ceiling, matchId, reconcileNow],
  );

  return { status, reason, release };
}
