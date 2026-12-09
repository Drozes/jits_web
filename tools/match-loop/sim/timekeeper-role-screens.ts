/**
 * Page objects for the simulator AS THE TIMEKEEPER (plan 7.5; the spike
 * proved a simulator can play the role, SPIKE-SIM-TIMEKEEPER.md): the asked
 * person's sheet, the AI consent sheet, the timekeeper's face-off, live,
 * result and done screens, on the shipped flow at this base.
 *
 * Selectors are the shipped testIDs of buttons. Container testIDs
 * (`timekeep-sheet`, `faceoff-timekeeper`, `live-timer`, `timekeeper-done`)
 * are NOT in idb's tree (spike trap 1), so a screen is recognised by one of
 * its controls. idb reports some `accessibilityRole="button"` Pressables as
 * StaticText or Image (`timekeeper-done-exit`), so no selector here filters
 * on the element type: the testID is unique.
 *
 * Every press is counted and returned, never retried silently: a caller
 * that allows a second press records why (the Hold to end of spike trap 2).
 *
 * Every tap first closes a dev-build LogBox toast: the request interceptor
 * logs a warning when it drops a call, and the "Open debugger to view
 * warnings" toast then lies over the live screen's Pause and Hold to end
 * (SK1's first run lost a Pause tap to it).
 */
import type { AXElement, Idb, Query } from "./idb";
import { matches, summarise } from "./idb";
import { ExpectationTimeout } from "../lib/util";

export const TK_ROLE_UI = {
  /** The asked person's sheet ("Timekeep this match?"), which opens by itself. */
  sheetAccept: { id: "timekeep-accept" },
  sheetDecline: { id: "timekeep-decline" },
  /** "BEFORE YOU FILM": Allow and film. */
  consentAllow: { id: "ai-consent-allow" },
  /** The timekeeper's face-off Start (disabled until both athletes are ready and the camera gate passes). */
  start: { id: "faceoff-start" },
  /** Why Start is disabled, when it is. */
  startReason: { id: "faceoff-start-reason" },
  /**
   * The dev-only simulated camera stand-in's text ("SIMULATED CAMERA: READY / NOT READY").
   * Its container's testID (`dev-sim-preview`) is not in idb's tree (spike trap 1), so
   * it is read by its text, seen in SK1's first run (2026-12-05T15-57-02-667Z).
   */
  simulatedPreview: { label: /^SIMULATED CAMERA: (?:NOT )?READY$/i },
  /** Live: Hold to end, Pause. */
  end: { id: "live-end" },
  pause: { id: "live-pause-toggle" },
  /** Result form: Draw, Record. */
  draw: { id: "result-outcome-draw" },
  record: { id: "result-record" },
  /** Done screen: Edit result, Done. */
  editOpen: { id: "result-edit-open" },
  doneExit: { id: "timekeeper-done-exit" },
} as const satisfies Record<string, Query>;

/** The pause toggle's two labels (`components/match-flow/live/pause-button.tsx`). */
export const PAUSE_LABEL = { running: "Pause match clock", paused: "Resume match clock" } as const;

/** The Hold to end hold, longer than `HOLD_TO_END_MS` (1.2 s) with margin (spike trap 2). */
export const END_HOLD_S = 3;

export class TimekeeperRoleScreens {
  constructor(readonly idb: Idb) {}

  /** Close a LogBox toast or inspector before a tap; waits for it to go when one was there. */
  private async clearLogBox(): Promise<void> {
    if (await this.idb.dismissLogBox()) await new Promise((r) => setTimeout(r, 500));
  }

  /** Wait for `q`, clear any LogBox, then tap it where it is now. */
  private async tapFresh(q: Query, timeoutMs: number): Promise<AXElement> {
    await this.idb.waitFor(q, timeoutMs);
    await this.clearLogBox();
    const el = await this.idb.waitFor(q, 5_000);
    await this.idb.tap(el);
    return el;
  }

  async waitSheet(timeoutMs: number): Promise<AXElement> {
    return this.idb.waitFor(TK_ROLE_UI.sheetAccept, timeoutMs);
  }

  /**
   * Accept on the sheet, then the consent sheet when it shows. Resolves
   * with what followed one press: the face-off, the consent then the
   * face-off, or nothing (the press did not take). Never presses twice.
   */
  async accept(timeoutMs = 20_000): Promise<{ consent: boolean; reached: "faceoff" | "nothing" }> {
    await this.tapFresh(TK_ROLE_UI.sheetAccept, timeoutMs);
    const next = await this.idb.waitAny([TK_ROLE_UI.start, TK_ROLE_UI.consentAllow], 15_000).catch(() => null);
    if (!next) return { consent: false, reached: "nothing" };
    if (next.index === 0) return { consent: false, reached: "faceoff" };
    await new Promise((r) => setTimeout(r, 800));
    await this.tapFresh(TK_ROLE_UI.consentAllow, 5_000);
    const after = await this.idb.waitFor(TK_ROLE_UI.start, timeoutMs).catch(() => null);
    return { consent: true, reached: after ? "faceoff" : "nothing" };
  }

  /** Start, once it is enabled (closing a LogBox first). */
  async startWhenEnabled(timeoutMs: number): Promise<void> {
    await this.tapFresh({ ...TK_ROLE_UI.start, enabled: true }, timeoutMs);
  }

  /** The face-off's Start state and reason line, read once. */
  async startState(els?: AXElement[]): Promise<{ present: boolean; enabled: boolean; reason: string | null; simulatedPreview: string | null }> {
    const all = els ?? (await this.idb.describe());
    const start = all.find((e) => matches(e, TK_ROLE_UI.start));
    const reason = all.find((e) => matches(e, TK_ROLE_UI.startReason));
    const preview = all.find((e) => matches(e, TK_ROLE_UI.simulatedPreview));
    return {
      present: !!start,
      enabled: !!start && start.enabled !== false,
      reason: reason?.AXLabel ?? null,
      simulatedPreview: preview?.AXLabel ?? null,
    };
  }

  async waitLive(timeoutMs: number): Promise<void> {
    await this.idb.waitFor(TK_ROLE_UI.end, timeoutMs);
  }

  /** The pause toggle's label now, or null when it is not on screen. */
  async pauseLabel(): Promise<string | null> {
    return (await this.idb.find(TK_ROLE_UI.pause))?.AXLabel ?? null;
  }

  async tapPause(): Promise<void> {
    await this.tapFresh(TK_ROLE_UI.pause, 5_000);
  }

  /**
   * Hold to end until the result form shows, at most `maxHolds` holds.
   * Returns the holds made; the caller records them (one is clean).
   */
  async holdToEnd(maxHolds = 2): Promise<number> {
    let holds = 0;
    while (holds < maxHolds) {
      await this.idb.waitFor(TK_ROLE_UI.end, 10_000);
      await this.clearLogBox();
      const end = await this.idb.waitFor(TK_ROLE_UI.end, 5_000);
      await this.idb.longPress(end, END_HOLD_S);
      holds++;
      if (await this.idb.waitFor(TK_ROLE_UI.draw, 6_000).then(() => true, () => false)) return holds;
    }
    const els = await this.idb.describe();
    throw new ExpectationTimeout(`the result form after ${holds} holds of Hold to end`, holds * 6_000, summarise(els));
  }

  /**
   * Draw, then Record; resolves once the done screen shows: its Done, or its
   * Edit result while the edit window is open (a control that closes the
   * window hides Edit result, REVIEW-H-r4 R4-M2).
   */
  async recordDraw(timeoutMs = 20_000, allowNoEdit = false): Promise<void> {
    await this.tapFresh(TK_ROLE_UI.draw, 10_000);
    await new Promise((r) => setTimeout(r, 800));
    await this.tapFresh({ ...TK_ROLE_UI.record, enabled: true }, 10_000);
    // REVIEW-H-r5 m-4: the done screen offers Edit result while the 30-minute window is open; only a
    // control that closes the window (env:edit-window-shorter-than-the-wait) may show Done alone.
    if (allowNoEdit) await this.idb.waitAny([TK_ROLE_UI.editOpen, TK_ROLE_UI.doneExit], timeoutMs);
    else await this.idb.waitFor(TK_ROLE_UI.editOpen, timeoutMs);
  }

  /** Done: leave the done screen (a request waits while a match screen is up, spike trap 5). */
  async exitDone(timeoutMs = 10_000): Promise<void> {
    await this.tapFresh(TK_ROLE_UI.doneExit, timeoutMs);
  }
}
