import * as React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { FilmCardState } from "./own-weight-filming";

/**
 * The film card's per-match store (slice B; CONTRACT.md part 2 section 6.5):
 * the wizard's `useOwnWeightFilming` derives the card into it, the card
 * inside the recorder's provider reads it and publishes the camera
 * permission, and the face-off reads whether this phone films (the announce,
 * and the intent the ready press writes first, R4-02). Module level and kept
 * apart from the hook's module so a test that stubs the hook still has a
 * store. Also the OFF memory (question 19): its own per-device key, never
 * RECORDING_OPTIN_KEY.
 *
 * Per match, this phone's choice, its frozen card at Ready (its recording
 * intent) and whether its Ready was counted are also kept on the device
 * (`filmCardMatchKey`), so a cold reopen of a pending face-off keeps an OFF
 * choice and a cold re-entry into a match in progress films when this
 * phone's intent was on (PM-TKS-69; REVIEW-B-r1 M-4).
 */

/** The per-device run of matches in which the athlete turned the card OFF (question 19). Never `RECORDING_OPTIN_KEY`. */
export const FILM_CARD_OFF_RUN_KEY = "match-flow:film-card-off-run";
/** This phone's card for one match (choice, frozen card, counted), on the device. */
export const filmCardMatchKey = (matchId: string) => `match-flow:film-card:${matchId}`;

type Camera = { granted: boolean; canAskAgain: boolean } | null;

export interface FilmCardEntry {
  choice: boolean | null;
  camera: Camera;
  atCap: boolean;
  /** The upload preflight answered (or failed) for this match. */
  capChecked: boolean;
  locked: { on: boolean; state: FilmCardState } | null;
  state: FilmCardState;
  lowSpace: { gbToFree: number } | null;
  /** My ready as the face-off last read it (its presses return the state at once); null until the face-off reads one. */
  ready: boolean | null;
  /** This match's device record was read (or there was none). */
  hydrated: boolean;
  /** Every input of the default rule is in (or the card was frozen): until then the card draws nothing that can change, and nothing films. */
  settled: boolean;
  /** This match's Ready was counted (the funnel event and the OFF memory), on this device. */
  counted: boolean;
}

const EMPTY: FilmCardEntry = {
  choice: null,
  camera: null,
  atCap: false,
  capChecked: false,
  locked: null,
  state: "off_first_time",
  lowSpace: null,
  ready: null,
  hydrated: false,
  settled: false,
  counted: false,
};
const hydrating = new Map<string, Promise<void>>();
const entries = new Map<string, FilmCardEntry>();
const listeners = new Set<() => void>();
let offRun = 0;
let offRunLoaded: Promise<void> | null = null;

function emit() {
  for (const l of listeners) l();
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
export function entryOf(matchId: string): FilmCardEntry {
  return entries.get(matchId) ?? EMPTY;
}
export function patchFilmCard(matchId: string, next: Partial<FilmCardEntry>) {
  const cur = entryOf(matchId);
  const merged = { ...cur, ...next };
  if ((Object.keys(next) as (keyof FilmCardEntry)[]).every((k) => cur[k] === merged[k])) return;
  entries.set(matchId, merged);
  emit();
}

/** What this phone keeps of a match's card. */
function persist(matchId: string): void {
  const e = entryOf(matchId);
  const record = { choice: e.choice, locked: e.locked, counted: e.counted };
  void AsyncStorage.setItem(filmCardMatchKey(matchId), JSON.stringify(record)).catch(() => undefined);
}

/** Read this match's device record once per app run; a choice or a frozen card already made in this run wins. */
export function hydrateFilmCard(matchId: string): Promise<void> {
  let pending = hydrating.get(matchId);
  if (!pending) {
    pending = AsyncStorage.getItem(filmCardMatchKey(matchId))
      .then((raw) => {
        const v = raw ? (JSON.parse(raw) as { choice?: unknown; locked?: unknown; counted?: unknown }) : null;
        const cur = entryOf(matchId);
        const locked =
          v && typeof v.locked === "object" && v.locked !== null && typeof (v.locked as { on?: unknown }).on === "boolean"
            ? (v.locked as FilmCardEntry["locked"])
            : null;
        patchFilmCard(matchId, {
          hydrated: true,
          choice: cur.choice ?? (typeof v?.choice === "boolean" ? v.choice : null),
          locked: cur.locked ?? locked,
          counted: cur.counted || v?.counted === true,
        });
      })
      .catch(() => patchFilmCard(matchId, { hydrated: true }));
    hydrating.set(matchId, pending);
  }
  return pending;
}

/** Freeze the card at Ready (or open it again after a D-12 clear), and keep it on the device. */
export function lockFilmCard(matchId: string, locked: FilmCardEntry["locked"]): void {
  patchFilmCard(matchId, { locked });
  persist(matchId);
}

export function loadOffRun(): Promise<void> {
  if (!offRunLoaded) {
    offRunLoaded = AsyncStorage.getItem(FILM_CARD_OFF_RUN_KEY)
      .then((raw) => {
        const v = raw ? (JSON.parse(raw) as { n?: unknown; last?: unknown }) : null;
        offRun = typeof v?.n === "number" && v.n >= 0 ? v.n : 0;
        emit();
      })
      .catch(() => undefined);
  }
  return offRunLoaded;
}

export function saveOffRun(n: number, matchId: string) {
  offRun = n;
  void AsyncStorage.setItem(FILM_CARD_OFF_RUN_KEY, JSON.stringify({ n, last: matchId })).catch(() => undefined);
}

/** The card publishes the camera permission the recorder reads (simulated on the dev simulator). */
export function publishFilmCamera(matchId: string, camera: Camera): void {
  const cur = entryOf(matchId).camera;
  if (cur?.granted === camera?.granted && cur?.canAskAgain === camera?.canAskAgain) return;
  patchFilmCard(matchId, { camera });
}

/** The face-off's freshest view of my ready (a press returns it before the wizard's next read); the card freezes on it. */
export function publishFilmReady(matchId: string, ready: boolean): void {
  if (entryOf(matchId).ready === ready) return;
  patchFilmCard(matchId, { ready });
}

/** The athlete's choice on the card this match (ignored once frozen at Ready). Turning it ON ends the run of OFFs (question 19). */
export function setFilmCardOn(matchId: string, on: boolean): void {
  if (entryOf(matchId).locked) return;
  patchFilmCard(matchId, { choice: on });
  persist(matchId);
  if (on && offRun > 0) saveOffRun(0, matchId);
}

/** This match's card as the wizard's hook last derived it (the face-off's ready press and the card read it). */
export function useFilmCard(matchId: string): FilmCardEntry {
  const get = React.useCallback(() => entryOf(matchId), [matchId]);
  return React.useSyncExternalStore(subscribe, get, get);
}

/** Whether this phone films the match, read outside React (the ready press writes it as the intent first). */
export function filmCardRecording(matchId: string): boolean {
  const e = entryOf(matchId);
  if (e.locked) return e.locked.on;
  return e.settled && e.state === "on";
}


/** The run of OFFs as last read or written. */
export function offRunNow(): number {
  return offRun;
}

/** True the first time a match's Ready is counted on this device (the funnel event and the OFF memory, once each). */
export function countReady(matchId: string): boolean {
  if (entryOf(matchId).counted) return false;
  patchFilmCard(matchId, { counted: true });
  persist(matchId);
  return true;
}

/** Tests only. */
export function __resetFilmCardStoreForTests(): void {
  entries.clear();
  hydrating.clear();
  offRun = 0;
  offRunLoaded = null;
  emit();
}
