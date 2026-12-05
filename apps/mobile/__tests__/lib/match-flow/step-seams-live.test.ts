/**
 * The live seam `stepSeams` hands the live step (slice M4; ARCHITECTURE 2.3
 * "End" and "Live controls"): `endVia` straight from the capability table,
 * and, in a timekeeper-mode match with a seated timekeeper, who runs the
 * clock (short name), whether this viewer may Leave from the live screen,
 * the athletes' offline read and the no-contest instant, plus the seated
 * timekeeper's id (an athlete freezes only on their `match_ended`) and the
 * ended-by short name. A two-athlete match gets the shipped broadcast end and
 * no timekeeper seam. Also the face-off's TK-D7 input before the start
 * (spec 4.3 "Seated, before start"), table-tested per viewer and presence.
 */
import type { MatchDetails } from "@jits/shared/api/queries";
import type { TimekeeperMatchState } from "@jits/shared/api/timekeeper";
import { deriveMatchRoles } from "@/lib/match-flow/match-roles";
import { LEGACY_COUNTDOWN_SECONDS, stepSeams } from "@/lib/match-flow/step-seams";
import { TK_STATE_ADDITIONS } from "../../support/timekeeper-state-additions";

function participant(id: string, name: string) {
  return {
    athlete_id: id,
    display_name: name,
    current_elo: 1500,
    current_weight: 170,
    profile_photo_url: null,
    role: "competitor",
    outcome: null,
    elo_before: null,
    elo_after: null,
    elo_delta: null,
    weight_division_gap: null,
  };
}

function match(o: { tk: boolean; seated?: boolean }): MatchDetails {
  const seated = o.seated ?? true;
  return {
    id: "M1",
    status: "in_progress",
    duration_seconds: 300,
    participants: [participant("a-1", "Marcus Reyes"), participant("a-2", "Dana Okafor")],
    challenger_id: "a-1",
    requires_timekeeper: o.tk,
    tk_weight_check_required: true,
    timekeeper_id: o.tk && seated ? "tk-1" : null,
    timekeeper: o.tk && seated ? { id: "tk-1", display_name: "Jordan Cruz", profile_photo_url: null } : null,
  } as unknown as MatchDetails;
}

function state(o: Partial<TimekeeperMatchState>): TimekeeperMatchState {
  return {
    ...TK_STATE_ADDITIONS,
    ready: [],
    athleteChecks: [],
    timekeeperChecks: [],
    openRequest: null,
    lastRequestOutcome: null,
    presence: "online",
    offlineSince: null,
    noContestAt: null,
    reviewPending: false,
    timeoutAt: null,
    weights: [],
    editOpen: false,
    editClosesAt: null,
    startBlockers: [],
    ...o,
  };
}

const seamsFor = (m: MatchDetails, viewer: string, s: TimekeeperMatchState | null = null) => {
  const roles = deriveMatchRoles(m, viewer);
  if (!roles) throw new Error("no roles");
  return stepSeams(roles, s);
};
const live = (m: MatchDetails, viewer: string, s: TimekeeperMatchState | null = null) => seamsFor(m, viewer, s).live;

const AT = "2026-10-20T12:09:00.000Z";

describe("two-athlete match", () => {
  it("ends by broadcast and carries no timekeeper seam", () => {
    const l = live(match({ tk: false }), "a-1");
    expect(l.endVia).toBe("broadcast");
    expect(l.timekeeper).toBeUndefined();
    expect(l.controls).toBe("full");
    expect(l.endedByName).toBeUndefined();
  });
});

describe("timekeeper mode", () => {
  it("an athlete never ends the clock and watches the timekeeper by short name", () => {
    const l = live(match({ tk: true }), "a-2", state({}));
    expect(l.endVia).toBeNull();
    expect(l.controls).toBe("none");
    expect(l.timekeeper).toEqual({ id: "tk-1", name: "J. Cruz", canLeave: false, offline: false, timeoutAt: null });
  });

  it("an athlete reads the timekeeper offline and the no-contest instant from the state", () => {
    const l = live(match({ tk: true }), "a-1", state({ presence: "offline", timeoutAt: AT }));
    expect(l.timekeeper).toEqual({ id: "tk-1", name: "J. Cruz", canLeave: false, offline: true, timeoutAt: AT });
  });

  it("the timekeeper ends with end_match_clock, may Leave, and never sees themselves offline", () => {
    const l = live(match({ tk: true }), "tk-1", state({ presence: "offline", timeoutAt: AT }));
    expect(l.endVia).toBe("end_match_clock");
    expect(l.controls).toBe("full");
    expect(l.timekeeper).toEqual({ id: "tk-1", name: "J. Cruz", canLeave: true, offline: false, timeoutAt: AT });
  });

  it("before the state lands: online and no countdown", () => {
    const l = live(match({ tk: true }), "a-1", null);
    expect(l.timekeeper).toEqual({ id: "tk-1", name: "J. Cruz", canLeave: false, offline: false, timeoutAt: null });
  });

  it("no seat, no timekeeper seam", () => {
    expect(live(match({ tk: true, seated: false }), "a-1", state({})).timekeeper).toBeUndefined();
  });

  it("the athletes' ended plate names the timekeeper by short name, as TK-L2 and TK-D7 do (the deck's {NAME})", () => {
    expect(live(match({ tk: true }), "a-1", state({})).endedByName).toBe("J. Cruz");
    // The timekeeper ends it themselves; nobody else's end is named on their phone.
    expect(live(match({ tk: true }), "tk-1", state({})).endedByName).toBeUndefined();
  });
});

describe("the face-off's TK-D7 before the start (spec 4.3, no chip of its own)", () => {
  const offlineName = (m: MatchDetails, viewer: string, s: TimekeeperMatchState | null) =>
    seamsFor(m, viewer, s).faceoff.timekeeperOfflineName;

  it.each([
    ["the challenger, timekeeper offline", true, "a-1", "offline", "J. Cruz"],
    ["the opponent, timekeeper offline", true, "a-2", "offline", "J. Cruz"],
    ["an athlete, timekeeper online", true, "a-1", "online", null],
    ["the timekeeper, read offline (never of themselves)", true, "tk-1", "offline", null],
  ] as const)("%s", (_name, tk, viewer, presence, expected) => {
    expect(offlineName(match({ tk }), viewer, state({ presence }))).toBe(expected);
  });

  it("before the state lands: nothing", () => {
    expect(offlineName(match({ tk: true }), "a-1", null)).toBeNull();
  });

  it("nobody seated (picking): nothing", () => {
    expect(offlineName(match({ tk: true, seated: false }), "a-1", state({ presence: "offline" }))).toBeNull();
  });

  it("a two-athlete match: nothing", () => {
    expect(offlineName(match({ tk: false }), "a-1", null)).toBeNull();
  });
});

// ---- timekeeper mode, simplified: the countdown's length and the face-off variant (CONTRACT.md part 2 sections 5.2, 7) ----

describe("stepSeams: countdownSeconds and faceoff.variant", () => {
  const twoAthlete = (own: boolean) =>
    ({ ...match({ tk: false }), own_weight_only: own }) as unknown as MatchDetails;

  it("the legacy constant is the shipped COUNTDOWN_MS in seconds", () => {
    // Read from the source: the component module loads the Supabase client.
    const { readFileSync } = jest.requireActual<typeof import("node:fs")>("node:fs");
    const { join } = jest.requireActual<typeof import("node:path")>("node:path");
    const src = readFileSync(join(__dirname, "..", "..", "..", "components", "match-flow", "countdown", "countdown.tsx"), "utf8");
    const ms = Number(src.match(/export const COUNTDOWN_MS = ([\d_]+);/)?.[1].replace(/_/g, ""));
    expect(LEGACY_COUNTDOWN_SECONDS * 1000).toBe(ms);
  });

  it("a legacy and a timekeeper-mode match count down 3 s, whatever the state or the starter says", () => {
    for (const [m, viewer] of [[twoAthlete(false), "a-1"], [match({ tk: true }), "a-1"], [match({ tk: true }), "tk-1"]] as const) {
      const roles = deriveMatchRoles(m, viewer)!;
      expect(stepSeams(roles, state({ countdownSeconds: 10 }), 10).live.countdownSeconds).toBe(3);
    }
  });

  it("a two-athlete own-weight match takes the state's value, else the starter's, else null (never a guess)", () => {
    const roles = deriveMatchRoles(twoAthlete(true), "a-1")!;
    expect(stepSeams(roles, state({ countdownSeconds: 10 }), 3).live.countdownSeconds).toBe(10);
    expect(stepSeams(roles, state({ countdownSeconds: null }), 10).live.countdownSeconds).toBe(10);
    expect(stepSeams(roles, null, null).live.countdownSeconds).toBeNull();
    expect(stepSeams(roles).live.countdownSeconds).toBeNull();
  });

  it("the own-weight face-off mounts for an athlete on the own-weight rules only", () => {
    expect(stepSeams(deriveMatchRoles(twoAthlete(false), "a-1")!).faceoff.variant).toBe("legacy");
    expect(stepSeams(deriveMatchRoles(twoAthlete(true), "a-1")!).faceoff.variant).toBe("own_weight");
    expect(stepSeams(deriveMatchRoles(match({ tk: true }), "a-2")!).faceoff.variant).toBe("own_weight");
    expect(stepSeams(deriveMatchRoles(match({ tk: true }), "tk-1")!).faceoff.variant).toBe("legacy");
  });
});
