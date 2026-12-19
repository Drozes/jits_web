import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

/** Per athlete: the Home photo nudge has been shown (or dismissed) and never shows again. */
export const PHOTO_NUDGE_KEY_PREFIX = "photo-nudge:v1:";

export function photoNudgeKey(athleteId: string): string {
  return `${PHOTO_NUDGE_KEY_PREFIX}${athleteId}`;
}

type Stored = { id: string; seen: boolean } | null;

/**
 * The one-time Home photo nudge (PFA M-2, SHIP AV-4-4). `eligible` is the
 * screen's call (a first ranked match is done, still no photo, and no other
 * card holds Home's red CTA). The first time it is eligible the nudge shows
 * and the athlete's AsyncStorage key is written at once, so it never shows
 * in a later session; in this session it stays until dismissed or until the
 * athlete is no longer eligible (a photo landed). A storage failure reads as
 * already seen (stay quiet rather than nag).
 */
export function usePhotoNudge(athleteId: string | null | undefined, eligible: boolean) {
  const [stored, setStored] = React.useState<Stored>(null);
  const [showing, setShowing] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!athleteId) return;
    let cancelled = false;
    AsyncStorage.getItem(photoNudgeKey(athleteId))
      .then((v) => {
        if (!cancelled) setStored({ id: athleteId, seen: v != null });
      })
      .catch(() => {
        if (!cancelled) setStored({ id: athleteId, seen: true });
      });
    return () => {
      cancelled = true;
    };
  }, [athleteId]);

  const fresh = !!athleteId && stored?.id === athleteId && !stored.seen;
  React.useEffect(() => {
    if (!athleteId || !fresh || !eligible) return;
    setShowing(athleteId);
    setStored({ id: athleteId, seen: true });
    AsyncStorage.setItem(photoNudgeKey(athleteId), "shown").catch(() => undefined);
  }, [athleteId, fresh, eligible]);

  const dismiss = React.useCallback(() => {
    setShowing(null);
    if (athleteId) AsyncStorage.setItem(photoNudgeKey(athleteId), "dismissed").catch(() => undefined);
  }, [athleteId]);

  return { visible: !!athleteId && showing === athleteId && eligible, dismiss };
}
