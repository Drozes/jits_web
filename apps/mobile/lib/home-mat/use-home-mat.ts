/**
 * The data behind the Home "On the mat now" strip (spec 028, section 5.2).
 *
 * `get_home_mat()` is read on focus, every 60 s while focused and in the
 * foreground, on return to the foreground, and (debounced) when the lobby set
 * changes. No read waits for location. Beside the read, a NON-live viewer
 * with location permission ALREADY granted sends one `browse` reading through
 * the limiter the Arena uses, on focus and foreground and then every 100 s;
 * an accepted reading is followed by one more read. Nothing here asks for
 * permission by itself, and nothing is read or located unless Home is focused
 * and the app is active.
 *
 * A focus or foreground reading that came to nothing (no fix, or not sent)
 * is tried once more with the next 60 s read.
 *
 * A failed read keeps the last good list for 2 minutes. An answer older than
 * that counts as not read at all. State is tagged with the athlete it was
 * read for, so a sign-out or account switch shows nothing of the previous
 * athlete's.
 */
import * as React from "react";
import { AppState } from "react-native";
import * as Location from "expo-location";
import { getHomeMat, type HomeMat } from "@jits/shared/api/home-mat";
import { supabase } from "@/lib/supabase/client";
import { reportBrowseReading, type BrowseOutcome } from "@/lib/arena/browse-reading";
import { useIsArenaLive } from "@/lib/arena/arena-store";
import { readMatchLocationRequired } from "@/lib/arena/match-location-flag";
import { useLobbyIds, useLobbyKnown } from "@/lib/arena/use-lobby-presence";
import { trackPermissionRequest } from "@/lib/permissions/permission-request";
import { isAskDismissed, rememberAskDismissed } from "./ask-dismissal";
import { buildHomeMatView, type HomeMatView, type NearbyPermission } from "./model";

export const HOME_MAT_REFRESH_MS = 60_000;
/** The strip's own browse pace after focus and foreground (the Arena keeps its). */
export const HOME_MAT_LOCATE_MS = 100_000;
export const HOME_MAT_DEBOUNCE_MS = 1_500;
/** How long the last good list outlives failed reads. */
export const HOME_MAT_KEEP_MS = 120_000;
/** How long presence is waited for, or its last set held, before the quiet row. */
export const HOME_MAT_PRESENCE_WAIT_MS = 10_000;
/** The server answers a `nearby` read from its cache for this long. */
export const HOME_MAT_SERVER_CACHE_MS = 5_000;
/** How long an empty first list stays a skeleton while a reading is out. */
export const HOME_MAT_EMPTY_HOLD_MS = 1_500;
/**
 * The same just after location was granted from the ask. Longer: the first fix
 * may take its whole 10 s, and the reading or its read normally ends it first.
 */
export const HOME_MAT_GRANT_HOLD_MS = 12_000;

export async function readNearbyPermission(): Promise<NearbyPermission> {
  try {
    const p = await Location.getForegroundPermissionsAsync();
    if (p.granted) return "granted";
    return p.canAskAgain ? "askable" : "blocked";
  } catch {
    return "unknown";
  }
}

interface Snapshot {
  owner: string;
  data: HomeMat | null;
  /** When `data` was read. */
  at: number;
  /** When the last read, good or failed, came back. */
  readAt: number;
  failed: boolean;
}

/** Too old to say anything from: it counts as not read yet. */
function isExpired(s: Snapshot, now: number): boolean {
  return now - (s.data ? s.at : s.readAt) >= HOME_MAT_KEEP_MS;
}

/** The read an accepted reading asks for. `notBefore` is set once the answer before it is in. */
interface FollowUp {
  notBefore: number | null;
}

interface Gate {
  owner: string;
  permission: NearbyPermission;
  dismissed: boolean;
}

export interface UseHomeMat {
  view: HomeMatView;
  /** Show the system prompt (only ever from a tap), then read again. */
  requestNearby: () => Promise<void>;
  /** "Not now": hides the ask for 14 days. */
  dismissAsk: () => void;
}

/** The lobby set, held briefly across a channel loss. */
function usePresentIds(athleteId: string): {
  presentIds: ReadonlySet<string> | null;
  presenceFailed: boolean;
  lobbyKey: string;
} {
  const lobbyIds = useLobbyIds();
  const known = useLobbyKnown();
  const lastKnown = React.useRef<{ owner: string; ids: ReadonlySet<string> } | null>(null);
  if (known) lastKnown.current = { owner: athleteId, ids: lobbyIds };
  const held = lastKnown.current?.owner === athleteId ? lastKnown.current.ids : null;
  const [gaveUp, setGaveUp] = React.useState(false);
  React.useEffect(() => {
    setGaveUp(false);
    if (known) return undefined;
    const t = setTimeout(() => setGaveUp(true), HOME_MAT_PRESENCE_WAIT_MS);
    return () => clearTimeout(t);
  }, [known, athleteId]);
  const lobbyKey = React.useMemo(() => [...lobbyIds].sort().join(","), [lobbyIds]);
  const presentIds = known ? lobbyIds : gaveUp ? null : held;
  return { presentIds, presenceFailed: !known && gaveUp, lobbyKey };
}

export function useHomeMat(athleteId: string, focused: boolean, nearbyAsk: boolean): UseHomeMat {
  const { presentIds, presenceFailed, lobbyKey } = usePresentIds(athleteId);
  const isLive = useIsArenaLive();
  const [snapshot, setSnapshot] = React.useState<Snapshot | null>(null);
  const [gate, setGate] = React.useState<Gate | null>(null);
  /** The athlete whose empty first list is still a skeleton. */
  const [holding, setHolding] = React.useState<string | null>(null);

  const inputRef = React.useRef({ athleteId, focused, isLive, nearbyAsk });
  inputRef.current = { athleteId, focused, isLive, nearbyAsk };
  const mounted = React.useRef(true);
  /** The read out now. Per athlete, so a hung one never holds up the next one's. */
  const inflight = React.useRef<{ owner: string } | null>(null);
  const again = React.useRef(false);
  const snapshotRef = React.useRef<Snapshot | null>(null);
  const gateRef = React.useRef<Gate | null>(null);
  /** The next read sends a browse reading beside it (focus, foreground, or one retry). */
  const locateDue = React.useRef<"focus" | "retry" | null>(null);
  /** The focus reading got nothing: the next 60 s read tries once more. */
  const retryDue = React.useRef(false);
  /** The read an accepted reading asked for is out. */
  const followUpReading = React.useRef(false);
  const locating = React.useRef(0);
  const followUp = React.useRef<FollowUp | null>(null);
  const followUpTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  /** When the latest answer came back `nearby`, else null. */
  const nearbyAnswerAt = React.useRef<number | null>(null);

  const commit = React.useCallback((next: Snapshot | null) => {
    snapshotRef.current = next;
    setSnapshot(next);
  }, []);

  const releaseHold = React.useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    setHolding(null);
  }, []);

  const startHold = React.useCallback(
    (owner: string, ms: number) => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      holdTimer.current = setTimeout(releaseHold, ms);
      setHolding(owner);
    },
    [releaseHold],
  );

  /** Every write of the gate goes through here. */
  const commitGate = React.useCallback(
    (owner: string, permission: NearbyPermission, dismissed: boolean) => {
      const prev = gateRef.current?.owner === owner ? gateRef.current : null;
      // "Not now" is never undone by a read that started before the tap.
      const next: Gate = { owner, permission, dismissed: dismissed || (prev?.dismissed ?? false) };
      gateRef.current = next;
      setGate(next);
      const asked = !next.dismissed && (prev?.permission === "askable" || prev?.permission === "blocked");
      // The ask was just answered with a grant: "nobody" is not known until the
      // reading is in, so hold the skeleton and take that reading.
      if (asked && permission === "granted" && inputRef.current.nearbyAsk && inputRef.current.focused) {
        locateDue.current = "focus";
        startHold(owner, HOME_MAT_GRANT_HOLD_MS);
      }
    },
    [startHold],
  );

  const clearFollowUp = React.useCallback(() => {
    if (followUpTimer.current) clearTimeout(followUpTimer.current);
    followUpTimer.current = null;
    followUp.current = null;
  }, []);

  /** Home is on screen for this athlete and the app is active. */
  const canRead = React.useCallback(
    (owner: string) =>
      mounted.current &&
      inputRef.current.athleteId === owner &&
      inputRef.current.focused &&
      AppState.currentState === "active",
    [],
  );

  // `read`, `locate` and `pumpFollowUp` call each other. Every one of them is
  // stable, so the empty dependency list here never leaves a stale closure.
  const read = React.useCallback(async () => {
    const owner = inputRef.current.athleteId;
    if (!canRead(owner)) return;
    if (inflight.current?.owner === owner) {
      again.current = true;
      return;
    }
    const run = { owner };
    inflight.current = run;
    again.current = false;
    // A read that another athlete's read replaced says nothing any more.
    const stale = () => !mounted.current || inputRef.current.athleteId !== owner || inflight.current !== run;
    try {
      const [permission, dismissed] = await Promise.all([readNearbyPermission(), isAskDismissed(owner)]);
      if (stale()) return;
      commitGate(owner, permission, dismissed);
      if (!canRead(owner)) return;
      // A read sent from here on sees the accepted reading: it is the follow-up.
      let second = false;
      const due = followUp.current;
      if (due) {
        due.notBefore ??= nearbyAnswerAt.current === null ? 0 : nearbyAnswerAt.current + HOME_MAT_SERVER_CACHE_MS;
        if (Date.now() >= due.notBefore) {
          clearFollowUp();
          second = true;
          followUpReading.current = true;
        }
      }
      const sent = getHomeMat(supabase);
      // Beside the read, never before it. A live viewer already has a fresh
      // go_live reading.
      const why = locateDue.current;
      if (why) {
        locateDue.current = null;
        if (permission === "granted") void locate(owner, why === "focus");
      }
      const res = await sent;
      if (stale()) return;
      const now = Date.now();
      const prev = snapshotRef.current;
      const usable = prev && prev.owner === owner && !isExpired(prev, now) && prev.data ? prev : null;
      if (res.ok) {
        nearbyAnswerAt.current = res.data.location === "nearby" ? now : null;
        // The first list: if it is empty, give the reading a moment.
        // A hold already running (the grant's, which is longer) is left alone.
        if (!usable && permission === "granted" && !holdTimer.current && (locating.current > 0 || followUp.current)) {
          startHold(owner, HOME_MAT_EMPTY_HOLD_MS);
        }
        commit({ owner, data: res.data, at: now, readAt: now, failed: false });
      } else {
        console.warn("[home-mat] get_home_mat failed:", res.error.hint, res.error.message);
        commit({ owner, data: usable?.data ?? null, at: usable?.at ?? 0, readAt: now, failed: true });
      }
      if (second) releaseHold();
    } finally {
      if (inflight.current === run) {
        inflight.current = null;
        followUpReading.current = false;
        if (again.current && mounted.current) {
          again.current = false;
          void read();
        } else {
          pumpFollowUp();
        }
      }
    }
  }, []);

  /** Sends the follow-up read now, or once the server's cache has run out. */
  const pumpFollowUp = React.useCallback(() => {
    const due = followUp.current;
    if (!due || inflight.current?.owner === inputRef.current.athleteId || !mounted.current) return;
    due.notBefore ??= nearbyAnswerAt.current === null ? 0 : nearbyAnswerAt.current + HOME_MAT_SERVER_CACHE_MS;
    if (followUpTimer.current) clearTimeout(followUpTimer.current);
    followUpTimer.current = null;
    const wait = due.notBefore - Date.now();
    if (wait <= 0) {
      void read();
      return;
    }
    followUpTimer.current = setTimeout(() => {
      followUpTimer.current = null;
      due.notBefore = 0;
      void read();
    }, wait);
  }, [read]);

  /** One browse reading; never holds up a read. `fromFocus`: one retry if it gets nothing. */
  const locate = React.useCallback(
    async (owner: string, fromFocus = false) => {
      const wanted = () => canRead(owner) && !inputRef.current.isLive;
      let outcome: BrowseOutcome = "skipped";
      locating.current += 1;
      try {
        if (canRead(owner) && (await readMatchLocationRequired()) && wanted()) {
          outcome = await reportBrowseReading(wanted);
        }
      } catch (err) {
        console.warn("[home-mat] browse reading failed:", err instanceof Error ? err.message : "unknown");
      } finally {
        locating.current -= 1;
        if (mounted.current && inputRef.current.athleteId === owner) {
          if (outcome === "accepted" && inputRef.current.focused) {
            retryDue.current = false;
            followUp.current ??= { notBefore: null };
            pumpFollowUp();
          } else {
            if (fromFocus && (outcome === "no_fix" || outcome === "skipped")) retryDue.current = true;
            // Another reading, or an accepted one's read, may still add people.
            if (locating.current === 0 && !followUp.current && !followUpReading.current) releaseHold();
          }
        }
      }
    },
    [canRead, pumpFollowUp, releaseHold],
  );

  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const debounce = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Focus: read now, then every 60 s, and on every return to the foreground,
  // with a browse reading on each of those returns and every 100 s after.
  // The polls stop while the app is in the background.
  React.useEffect(() => {
    if (!focused) return undefined;
    let poll: ReturnType<typeof setInterval> | null = null;
    let locatePoll: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (poll) clearInterval(poll);
      if (locatePoll) clearInterval(locatePoll);
      poll = null;
      locatePoll = null;
    };
    const start = () => {
      stop();
      poll = setInterval(() => {
        if (retryDue.current) {
          retryDue.current = false;
          locateDue.current ??= "retry";
        }
        void read();
      }, HOME_MAT_REFRESH_MS);
      locatePoll = setInterval(() => void locate(athleteId), HOME_MAT_LOCATE_MS);
    };
    const resume = () => {
      // An answer from before a long absence is not shown while the new one loads.
      const held = snapshotRef.current;
      if (held && isExpired(held, Date.now())) commit(null);
      retryDue.current = false;
      locateDue.current = "focus";
      void read();
    };
    resume();
    if (AppState.currentState !== "background") start();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        resume();
        start();
      } else if (state === "background") {
        stop();
      }
    });
    return () => {
      stop();
      sub.remove();
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = null;
      locateDue.current = null;
      retryDue.current = false;
      followUpReading.current = false;
      nearbyAnswerAt.current = null;
      clearFollowUp();
      releaseHold();
    };
  }, [focused, athleteId, read, locate, commit, clearFollowUp, releaseHold]);

  // A lobby change: one debounced read for a burst.
  const seenKey = React.useRef(lobbyKey);
  React.useEffect(() => {
    if (seenKey.current === lobbyKey) return;
    seenKey.current = lobbyKey;
    if (!inputRef.current.focused || debounce.current) return;
    debounce.current = setTimeout(() => {
      debounce.current = null;
      void read();
    }, HOME_MAT_DEBOUNCE_MS);
  }, [lobbyKey, read]);

  // Failed reads: the kept list is dropped when its 2 minutes are up.
  React.useEffect(() => {
    if (!snapshot?.failed || !snapshot.data) return undefined;
    const t = setTimeout(
      () => {
        if (snapshotRef.current === snapshot) commit({ ...snapshot, data: null });
      },
      Math.max(0, snapshot.at + HOME_MAT_KEEP_MS - Date.now()),
    );
    return () => clearTimeout(t);
  }, [snapshot, commit]);

  const requestNearby = React.useCallback(async () => {
    const owner = inputRef.current.athleteId;
    if (!inputRef.current.nearbyAsk) return;
    try {
      const current = await Location.getForegroundPermissionsAsync();
      // Checked again: the flag may have been turned off meanwhile.
      if (!current.granted && current.canAskAgain && inputRef.current.nearbyAsk) {
        await trackPermissionRequest(() => Location.requestForegroundPermissionsAsync());
      }
    } catch (err) {
      console.warn("[home-mat] location request failed:", err instanceof Error ? err.message : "unknown");
    }
    const permission = await readNearbyPermission();
    if (!mounted.current || inputRef.current.athleteId !== owner) return;
    commitGate(owner, permission, false);
    if (permission === "granted") {
      locateDue.current = "focus";
      await read();
    }
  }, [read, commitGate]);

  const dismissAsk = React.useCallback(() => {
    const owner = inputRef.current.athleteId;
    commitGate(owner, gateRef.current?.owner === owner ? gateRef.current.permission : "unknown", true);
    void rememberAskDismissed(owner);
  }, [commitGate]);

  const mine = snapshot?.owner === athleteId && !isExpired(snapshot, Date.now()) ? snapshot : null;
  const myGate = gate?.owner === athleteId ? gate : null;
  const view = buildHomeMatView({
    data: mine?.data ?? null,
    failed: mine?.failed ?? false,
    presentIds,
    presenceFailed,
    selfId: athleteId,
    nearbyAsk,
    permission: myGate?.permission ?? "unknown",
    dismissed: myGate?.dismissed ?? false,
    holding: holding === athleteId,
  });

  return { view, requestNearby, dismissAsk };
}
