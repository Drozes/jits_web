/**
 * The timekeeper's pause state machine (`timekeeper-pause.ts`; board
 * P-TKS-06 frames 2, 3, 4 and 6; B-16): one table of state, event, next
 * state and effect, covering the tap, syncing, synced, not synced with the
 * rollback, the refusal after time up, and a late server answer after the
 * rollback, with the negative cases (stale answers that must change nothing).
 */
import {
  IDLE,
  NOT_SYNCED_SHOW_MS,
  PAUSE_SYNC_MS,
  pauseReducer,
  pauseViewOf,
  type PauseEvent,
  type PauseEffect,
  type PauseSync,
} from "@/lib/match-flow/timekeeper-pause";

const TAP = "2026-12-05T12:02:46.000Z";
const SERVER = "2026-12-05T12:02:46.000Z";
const syncing = (tapId = 1): PauseSync => ({ kind: "syncing", tapId, tappedAt: TAP });
const notSynced = (tapId = 1): PauseSync => ({ kind: "not_synced", tapId });
const refused = (tapId = 1): PauseSync => ({ kind: "refused_time_up", tapId });
const ok = (tapId = 1): PauseEvent => ({ type: "answer", tapId, answer: { outcome: "ok", pausedAt: SERVER } });
const late = (tapId = 1): PauseEvent => ({ type: "answer", tapId, answer: { outcome: "not_synced" } });
const timeUp = (tapId = 1): PauseEvent => ({ type: "answer", tapId, answer: { outcome: "time_up" } });

const NONE: PauseEffect = { type: "none" };

describe("pauseReducer: the table", () => {
  it.each<[string, PauseSync, PauseEvent, PauseSync, PauseEffect]>([
    // The tap: the clock freezes at once, on the tap's server-clock instant.
    ["tap from running", IDLE, { type: "tap", tapId: 1, tappedAt: TAP }, syncing(1), { type: "freeze", pausedAt: TAP }],
    ["tap again after NOT SYNCED", notSynced(1), { type: "tap", tapId: 2, tappedAt: TAP }, syncing(2), { type: "freeze", pausedAt: TAP }],
    ["negative: a second tap while syncing does nothing", syncing(1), { type: "tap", tapId: 2, tappedAt: TAP }, syncing(1), NONE],
    ["negative: no tap counts after time up", refused(1), { type: "tap", tapId: 2, tappedAt: TAP }, refused(1), NONE],
    // Synced: the server's pause is applied (the band reads PAUSED).
    ["the server accepts", syncing(1), ok(1), IDLE, { type: "apply", pausedAt: SERVER }],
    // Not synced: a refusal, a failure or no answer rolls the clock back.
    ["the server refuses as too late (or the call fails)", syncing(1), late(1), notSynced(1), { type: "rollback" }],
    ["no answer within 5 s", syncing(1), { type: "timeout", tapId: 1 }, notSynced(1), { type: "rollback" }],
    // Refused after time up.
    ["the tap reached the server after full time", syncing(1), timeUp(1), refused(1), { type: "rollback" }],
    // A late answer after the rollback.
    ["late acceptance after the rollback: the server's pause is applied", notSynced(1), ok(1), IDLE, { type: "apply", pausedAt: SERVER }],
    ["negative: a late refusal after the rollback changes nothing", notSynced(1), late(1), notSynced(1), NONE],
    ["negative: a late time-up after the rollback changes nothing", notSynced(1), timeUp(1), notSynced(1), NONE],
    ["negative: the timeout of an answered tap changes nothing", IDLE, { type: "timeout", tapId: 1 }, IDLE, NONE],
    ["negative: an old tap's timeout while a newer tap syncs changes nothing", syncing(2), { type: "timeout", tapId: 1 }, syncing(2), NONE],
    ["negative: an old tap's refusal while a newer tap syncs changes nothing", syncing(2), late(1), syncing(2), NONE],
    ["an old tap's late acceptance while a newer tap syncs: the server is paused", syncing(2), ok(1), IDLE, { type: "apply", pausedAt: SERVER }],
    ["negative: an acceptance after time up changes nothing", refused(1), ok(1), refused(1), NONE],
    // The NOT SYNCED line goes away.
    ["clear after NOT SYNCED", notSynced(1), { type: "clear" }, IDLE, NONE],
    ["negative: clear while syncing changes nothing", syncing(1), { type: "clear" }, syncing(1), NONE],
  ])("%s", (_name, from, event, to, effect) => {
    expect(pauseReducer(from, event)).toEqual({ state: to, effect });
  });

  it("SYNCING lasts at most 5 s; NOT SYNCED shows a while after", () => {
    expect(PAUSE_SYNC_MS).toBe(5_000);
    expect(NOT_SYNCED_SHOW_MS).toBeGreaterThan(0);
  });
});

describe("pauseViewOf: what the band and the strip show", () => {
  it.each<[PauseSync, boolean, string]>([
    [IDLE, false, "running"],
    [IDLE, true, "paused"],
    [syncing(), true, "syncing"],
    [notSynced(), false, "not_synced"],
    // A later DB read that shows the pause wins over the NOT SYNCED line.
    [notSynced(), true, "paused"],
    [refused(), false, "refused_time_up"],
  ])("%j with the timer paused %s reads %s", (state, paused, view) => {
    expect(pauseViewOf(state, paused)).toBe(view);
  });
});
