/**
 * The timekeeper's face-off rules (`timekeeper-faceoff-view.ts`; board
 * P-TKS-05): exhaustive tables for the rows, the camera gate, Start's reason
 * (naming the athlete, the hold naming nobody, the action line after a
 * D-12 clear), the 3:00 chip threshold and the line under a pressed Start.
 * Every rule has its negative case.
 */
import type { TimekeeperStartBlocker } from "@jits/shared/api/timekeeper";
import {
  MATCH_SOUNDS_AVAILABLE,
  NO_CONTEST_CHIP_FROM_S,
  cameraGateOf,
  deriveStartGate,
  showsNoContestChip,
  startReasonIsAttention,
  startReasonText,
  startedLine,
  timekeeperFaceoffRows,
  type CameraGate,
  type StartReason,
} from "@/lib/match-flow/timekeeper-faceoff-view";

const ATHLETES = [
  { athleteId: "reyes", shortName: "M. Reyes" },
  { athleteId: "okafor", shortName: "D. Okafor" },
];
const AT = "2026-12-05T12:00:00Z";

function state(p: { ready?: string[]; blockers?: TimekeeperStartBlocker[]; updated?: string[]; answered?: string[] }) {
  return {
    ready: (p.ready ?? []).map((athleteId) => ({ athleteId, readyAt: AT })),
    weightUpdates: [
      ...(p.updated ?? []).map((athleteId) => ({ athleteId, at: AT, source: "reweigh" as const })),
      ...(p.answered ?? []).map((athleteId) => ({ athleteId, at: AT, source: "flag_answer" as const })),
    ],
    startBlockers: p.blockers ?? [],
  };
}

function gate(p: { ready?: string[]; blockers?: TimekeeperStartBlocker[]; updated?: string[]; answered?: string[] }, camera: CameraGate = "ready") {
  const s = state(p);
  return deriveStartGate({ state: s, rows: timekeeperFaceoffRows(ATHLETES, s), camera });
}

describe("timekeeperFaceoffRows: READY or NOT READY, challenger first, no weight", () => {
  it.each([
    [[], [false, false]],
    [["reyes"], [true, false]],
    [["okafor"], [false, true]],
    [["reyes", "okafor"], [true, true]],
  ])("ready %j reads %j", (ready, expected) => {
    const rows = timekeeperFaceoffRows(ATHLETES, state({ ready: ready as string[] }));
    expect(rows.map((r) => r.ready)).toEqual(expected);
    expect(rows.map((r) => r.shortName)).toEqual(["M. Reyes", "D. Okafor"]);
    // B-19: a row carries no weight and no rating, whatever the state holds.
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(["athleteId", "ready", "shortName"]);
  });

  it("before the first read: both NOT READY", () => {
    expect(timekeeperFaceoffRows(ATHLETES, null).map((r) => r.ready)).toEqual([false, false]);
  });
});

describe("cameraGateOf (D12, B-43, frame 6)", () => {
  const yes = { known: true, given: true };
  it.each([
    [{ granted: true, canAskAgain: true }, yes, "ready"],
    [{ granted: true, canAskAgain: true }, { known: true, given: false }, "no_consent"],
    // Unknown consent is not missing consent: it waits, never the fallback.
    [{ granted: true, canAskAgain: true }, { known: false, given: false }, "waiting"],
    [null, yes, "waiting"],
    [{ granted: false, canAskAgain: true }, yes, "waiting"],
    [{ granted: false, canAskAgain: false }, yes, "denied"],
    // Denied wins over a missing consent: the seat is released for the camera.
    [{ granted: false, canAskAgain: false }, { known: true, given: false }, "denied"],
  ] as const)("%j with consent %j is %s", (permission, consent, expected) => {
    expect(cameraGateOf(permission, consent)).toBe(expected);
  });
});

describe("deriveStartGate and its reason (frames 1, 2, 3, 6; P-TKS-04 frame 6)", () => {
  it("waits for the first state read", () => {
    expect(deriveStartGate({ state: null, rows: timekeeperFaceoffRows(ATHLETES, null), camera: "ready" })).toEqual({
      canStart: false,
      reason: { kind: "waiting_both" },
    });
  });

  it("frame 1: one athlete not ready names them (WAITING FOR D. OKAFOR)", () => {
    const g = gate({ ready: ["reyes"], blockers: ["athletes_not_ready"] });
    expect(g.reason).toEqual({ kind: "waiting_for", name: "D. Okafor" });
    expect(startReasonText(g.reason as StartReason)).toBe("WAITING FOR D. OKAFOR");
  });

  it("frame 2: after D. Okafor's own-weight edit, M. Reyes not ready: the change and the action", () => {
    const g = gate({ ready: ["okafor"], blockers: ["athletes_not_ready"], updated: ["okafor"] });
    expect(g.reason).toEqual({ kind: "ask_ready", updated: "D. Okafor", name: "M. Reyes" });
    expect(startReasonText(g.reason as StartReason)).toBe("D. OKAFOR UPDATED WEIGHT · ASK M. REYES TO TAP READY");
  });

  it("negative: the not-ready athlete's own edit is no action line, only who Start waits for", () => {
    const g = gate({ ready: ["okafor"], blockers: ["athletes_not_ready"], updated: ["reyes"] });
    expect(g.reason).toEqual({ kind: "waiting_for", name: "M. Reyes" });
  });

  it("negative (m-7): the other athlete's flag answer is no edit, so Start just waits for the not-ready athlete", () => {
    const g = gate({ ready: ["okafor"], blockers: ["athletes_not_ready"], answered: ["okafor"] });
    expect(g.reason).toEqual({ kind: "waiting_for", name: "M. Reyes" });
  });

  it("an edit with an unknown source (null) counts as an edit", () => {
    const s0 = { ...state({ ready: ["okafor"], blockers: ["athletes_not_ready"] }), weightUpdates: [{ athleteId: "okafor", at: AT, source: null }] };
    expect(deriveStartGate({ state: s0, rows: timekeeperFaceoffRows(ATHLETES, s0), camera: "ready" }).reason).toEqual({
      kind: "ask_ready",
      updated: "D. Okafor",
      name: "M. Reyes",
    });
  });

  it("both not ready: WAITING FOR BOTH ATHLETES, even after an edit", () => {
    expect(gate({ blockers: ["athletes_not_ready"] }).reason).toEqual({ kind: "waiting_both" });
    expect(gate({ blockers: ["athletes_not_ready"], updated: ["okafor"] }).reason).toEqual({ kind: "waiting_both" });
  });

  it("a weight hold names nobody and wins over every other blocker", () => {
    for (const blockers of [["weight_flagged"], ["athletes_not_ready", "weight_flagged"], ["timekeeper_required", "weight_flagged"]] as TimekeeperStartBlocker[][]) {
      const g = gate({ ready: ["reyes"], blockers });
      expect(g).toEqual({ canStart: false, reason: { kind: "hold" } });
      expect(startReasonText(g.reason as StartReason)).toBe("ON HOLD · WEIGHT CHECK");
      expect(startReasonText(g.reason as StartReason)).not.toMatch(/REYES|OKAFOR/);
    }
  });

  it("the other server blockers wait (never open Start)", () => {
    for (const b of ["timekeeper_required", "weight_recheck_pending", "weight_check_pending", "other"] as TimekeeperStartBlocker[]) {
      expect(gate({ ready: ["reyes", "okafor"], blockers: [b] })).toEqual({ canStart: false, reason: { kind: "waiting_both" } });
    }
  });

  it("the server's recording blocker reads the camera (or the consent, frame 6)", () => {
    expect(gate({ ready: ["reyes", "okafor"], blockers: ["timekeeper_not_recording"] }, "waiting").reason).toEqual({ kind: "camera" });
    expect(gate({ ready: ["reyes", "okafor"], blockers: ["timekeeper_not_recording"] }, "no_consent").reason).toEqual({ kind: "allow_recording" });
  });

  it("frame 6: both ready, consent missing: ALLOW RECORDING TO START", () => {
    const g = gate({ ready: ["reyes", "okafor"] }, "no_consent");
    expect(g).toEqual({ canStart: false, reason: { kind: "allow_recording" } });
    expect(startReasonText(g.reason as StartReason)).toBe("ALLOW RECORDING TO START");
  });

  it("both ready, the camera not up: WAITING FOR YOUR CAMERA; denied too (the seat is being released)", () => {
    expect(gate({ ready: ["reyes", "okafor"] }, "waiting").reason).toEqual({ kind: "camera" });
    expect(gate({ ready: ["reyes", "okafor"] }, "denied").reason).toEqual({ kind: "camera" });
    expect(startReasonText({ kind: "camera" })).toBe("WAITING FOR YOUR CAMERA");
  });

  it("frame 3: both ready and the camera up: Start is open, no reason", () => {
    expect(gate({ ready: ["reyes", "okafor"] })).toEqual({ canStart: true, reason: null });
  });

  it("amber only for a line that asks for an action or holds the match", () => {
    expect(startReasonIsAttention({ kind: "ask_ready", updated: "a", name: "b" })).toBe(true);
    expect(startReasonIsAttention({ kind: "hold" })).toBe(true);
    expect(startReasonIsAttention({ kind: "allow_recording" })).toBe(true);
    expect(startReasonIsAttention({ kind: "waiting_for", name: "a" })).toBe(false);
    expect(startReasonIsAttention({ kind: "waiting_both" })).toBe(false);
    expect(startReasonIsAttention({ kind: "camera" })).toBe(false);
  });
});

describe("the chip above the plate (C7, TK-D9 from 3:00)", () => {
  it.each([
    [null, false],
    [600, false],
    [181, false],
    [180, true],
    [179, true],
    [0, true],
  ])("%s s left shows the NO CONTEST chip: %s", (s, shows) => {
    expect(showsNoContestChip(s)).toBe(shows);
  });

  it("the threshold is 3:00", () => {
    expect(NO_CONTEST_CHIP_FROM_S).toBe(180);
  });
});

describe("the line under a pressed Start (C7)", () => {
  it("LISTEN FOR THE BEEPS only with the match sounds on and not muted", () => {
    expect(startedLine({ available: true, muted: false })).toBe("LISTEN FOR THE BEEPS");
  });

  it.each([
    [false, false],
    [false, true],
    [true, true],
  ])("negative: available %s, muted %s: the shipped synced line", (available, muted) => {
    expect(startedLine({ available, muted })).toBe("SYNCED TO SERVER CLOCK · ALL PHONES");
  });

  it("this build has no match sounds yet (the audio spike decides)", () => {
    expect(MATCH_SOUNDS_AVAILABLE).toBe(false);
  });
});
