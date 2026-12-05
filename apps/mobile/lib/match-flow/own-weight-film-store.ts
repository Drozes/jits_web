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
 */

/** The per-device run of matches in which the athlete turned the card OFF (question 19). Never `RECORDING_OPTIN_KEY`. */
export const FILM_CARD_OFF_RUN_KEY = "match-flow:film-card-off-run";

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
}

const EMPTY: FilmCardEntry = { choice: null, camera: null, atCap: false, capChecked: false, locked: null, state: "off_first_time", lowSpace: null, ready: null };
const entries = new Map<string, FilmCardEntry>();
const listeners = new Set<() => void>();
/** Matches whose Ready was counted (funnel event, OFF memory), once each per app run. */
const counted = new Set<string>();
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
  if (on && offRun > 0) saveOffRun(0, matchId);
}

/** This match's card as the wizard's hook last derived it (the face-off's ready press and the card read it). */
export function useFilmCard(matchId: string): FilmCardEntry {
  const get = React.useCallback(() => entryOf(matchId), [matchId]);
  return React.useSyncExternalStore(subscribe, get, get);
}

/** Whether this phone films the match, read outside React (the ready press writes it as the intent first). */
export function filmCardRecording(matchId: string): boolean {
  const s = entryOf(matchId).state;
  return s === "on" || s === "on_locked";
}


/** The run of OFFs as last read or written. */
export function offRunNow(): number {
  return offRun;
}

/** True the first time a match's Ready is counted this app run (the funnel event and the OFF memory, once each). */
export function countReady(matchId: string): boolean {
  if (counted.has(matchId)) return false;
  counted.add(matchId);
  return true;
}

/** Tests only. */
export function __resetFilmCardStoreForTests(): void {
  entries.clear();
  counted.clear();
  offRun = 0;
  offRunLoaded = null;
  emit();
}
