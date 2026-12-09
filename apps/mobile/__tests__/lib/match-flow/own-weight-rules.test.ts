/**
 * The own-weight face-off's pure rules (slice B; P-TKS-03, P-TKS-04, plan
 * 5.3): exhaustive tables, each with the state where the rule must NOT fire.
 */
import type { WeightFlagView } from "@jits/shared/api/timekeeper";
import { TIMEKEEPER_COPY as C, SHIPPED_COPY } from "@/lib/match-flow/timekeeper-copy";
import { OWN_WEIGHT_SHIPPED } from "@/lib/match-flow/own-weight-copy";
import {
  CANT_FILM_AFTER_MS,
  OFF_RUN_LIMIT,
  bigChange,
  cantFilmDueAt,
  deriveFilmCard,
  editLinkEnabled,
  filmCardTag,
  flagHolds,
  flagLinkState,
  flagPanel,
  gapStrip,
  latestEditAt,
  nextOffRun,
  noContestLine,
  panelHidesFilmCard,
  readyLabel,
  seatCantFilm,
  statusLine,
  traceTag,
  type FilmCardFacts,
  type StatusFacts,
} from "@/lib/match-flow/own-weight-rules";

const ME = "me";
const OPP = "opp";

function flag(o: Partial<WeightFlagView> = {}): WeightFlagView {
  return {
    status: "none",
    flaggerId: null,
    subjectId: null,
    openedAt: null,
    answerBy: null,
    answeredAt: null,
    answer: null,
    decideBy: null,
    before: null,
    after: null,
    myFlagUsed: false,
    cancelAllowed: true,
    outcome: null,
    ...o,
  };
}

const base = (o: Partial<StatusFacts> = {}): StatusFacts => ({
  mode: "two_athlete",
  meReady: false,
  oppReady: false,
  starting: false,
  hold: false,
  cleared: false,
  filming: true,
  seat: null,
  cantFilm: false,
  awaySecondsLeft: null,
  swapAvailable: false,
  audio: false,
  opponentName: "D. Okafor",
  ...o,
});
const tk = (o: Partial<StatusFacts> = {}) => base({ mode: "timekeeper", seat: { state: "ready", name: "J. Cruz" }, ...o });

describe("statusLine, two-athlete (TA-08: the shipped strings plus the D-12 line)", () => {
  it.each([
    ["not ready", base(), "not_ready", OWN_WEIGHT_SHIPPED.bothTapReady],
    ["ready, waiting", base({ meReady: true }), "waiting_opponent", SHIPPED_COPY.waitingFor("D. OKAFOR")],
    ["both ready", base({ meReady: true, oppReady: true }), "both_ready", OWN_WEIGHT_SHIPPED.bothReady],
    ["starting", base({ meReady: true, oppReady: true, starting: true }), "starting", SHIPPED_COPY.starting],
    ["hold", base({ hold: true, meReady: true }), "hold", SHIPPED_COPY.hold],
    ["cleared", base({ cleared: true }), "cleared", C["TKS-162"]],
  ])("%s", (_n, facts, kind, text) => {
    const l = statusLine(facts);
    expect([l.kind, l.text]).toEqual([kind, text]);
  });

  it("the shipped strings word for word", () => {
    expect(statusLine(base()).text).toBe("Match starts when you both tap ready");
    expect(statusLine(base({ meReady: true })).text).toBe("WAITING FOR D. OKAFOR...");
    expect(statusLine(base({ hold: true })).text).toBe("MATCH ON HOLD · WEIGHT CHECK");
  });

  it("names no timekeeper and offers no swap, ever (TA-07)", () => {
    const facts = [base(), base({ meReady: true }), base({ meReady: true, oppReady: true }), base({ hold: true }), base({ cleared: true })];
    for (const f of facts) {
      const l = statusLine({ ...f, seat: { state: "away", name: "J. Cruz" }, cantFilm: true, swapAvailable: true });
      expect(l.text).not.toMatch(/CRUZ|TIMEKEEPER|CAMERA/);
      expect(l.swap).toBe(false);
    }
  });

  it("PM-TKS-89: a cleared ready wins over a start call in flight; not cleared, STARTING MATCH... stays", () => {
    const cleared = statusLine(base({ cleared: true, meReady: false, oppReady: true, starting: true }));
    expect([cleared.kind, cleared.text, cleared.spinner]).toEqual(["cleared", C["TKS-162"], false]);
    // Negative: with my ready not cleared, the start in flight keeps its spinner line.
    const starting = statusLine(base({ cleared: false, meReady: true, oppReady: true, starting: true }));
    expect([starting.kind, starting.text, starting.spinner]).toEqual(["starting", SHIPPED_COPY.starting, true]);
  });

  it("the cleared line shows only while my ready is cleared (negative: ready again)", () => {
    expect(statusLine(base({ cleared: true, meReady: true })).kind).toBe("waiting_opponent");
  });

  it("the prop footer only while this phone films (negative: the card is OFF)", () => {
    expect(statusLine(base({ meReady: true })).sub).toBe(C["TKS-152"]);
    expect(statusLine(base({ meReady: true, filming: false })).sub).toBeNull();
  });
});

describe("statusLine, timekeeper mode (F03.1-m: the real blocker, the hold once)", () => {
  it.each([
    ["not ready, camera coming up", tk({ seat: { state: "not_ready", name: "J. Cruz" } }), "not_ready", C["TKS-141"]({ timekeeper: "J. Cruz" })],
    ["not ready, seat ready", tk(), "not_ready", C["TKS-N47"]({ timekeeper: "J. Cruz" })],
    ["ready, waiting for the opponent", tk({ meReady: true }), "waiting_opponent", C["TKS-151"]({ athleteB: "D. Okafor" })],
    ["both ready, seat ready", tk({ meReady: true, oppReady: true }), "both_ready", C["TK-F5"]("J. Cruz")],
    ["both ready, seat not ready", tk({ meReady: true, oppReady: true, seat: { state: "not_ready", name: "J. Cruz" } }), "waiting_timekeeper", C["TKS-151"]({ athleteB: "J. Cruz" })],
    ["away", tk({ meReady: true, seat: { state: "away", name: "J. Cruz" }, awaySecondsLeft: 24 }), "away", C["TKS-164"]({ timekeeper: "J. Cruz", m: "0:24" })],
    ["can't film", tk({ meReady: true, seat: { state: "not_ready", name: "J. Cruz" }, cantFilm: true }), "cant_film", C["TKS-166"]({ timekeeper: "J. Cruz" })],
    ["cleared", tk({ cleared: true }), "cleared", C["TKS-162"]],
    ["hold", tk({ hold: true, seat: { state: "away", name: "J. Cruz" } }), "hold", SHIPPED_COPY.hold],
  ])("%s", (_n, facts, kind, text) => {
    const l = statusLine(facts);
    expect([l.kind, l.text]).toEqual([kind, text]);
  });

  it("PM-TKS-88: not ready with the seat ready is TKS-N47 in frame 1's caps pattern, never the retired TK-F6 prose", () => {
    const l = statusLine(tk());
    expect(l).toMatchObject({ kind: "not_ready", text: "READY WHEN YOU ARE · J. CRUZ IS READY", prose: false });
    expect(l.text).not.toMatch(/starts the match once you're both ready/i);
    // Negative: with the seat not ready the camera line stays.
    expect(statusLine(tk({ seat: { state: "not_ready", name: "J. Cruz" } })).text).toBe(C["TKS-141"]({ timekeeper: "J. Cruz" }));
  });

  it("frame 3: the countdown line under it; the beeps only with the audio capability (C7)", () => {
    expect(statusLine(tk({ meReady: true, oppReady: true })).sub).toBe(C["TKS-158"]);
    expect(statusLine(tk({ meReady: true, oppReady: true, audio: true })).text).toBe(`J. CRUZ STARTS THE MATCH · ${C["TKS-V09"]}`);
    expect(statusLine(tk({ meReady: true, oppReady: true })).text).not.toMatch(/BEEPS/);
  });

  it("away and can't film: You stay ready (when ready) and the one swap (when unused), in amber", () => {
    const away = statusLine(tk({ meReady: true, seat: { state: "away", name: "J. Cruz" }, awaySecondsLeft: 3, swapAvailable: true }));
    expect([away.sub, away.swap, away.amber]).toEqual([C["TKS-165"], true, true]);
    const used = statusLine(tk({ seat: { state: "away", name: "J. Cruz" }, awaySecondsLeft: 3, swapAvailable: false }));
    expect([used.sub, used.swap]).toEqual([null, false]);
  });

  it("the hold appears once, in the status line, never with the seat's words", () => {
    const l = statusLine(tk({ hold: true, seat: { state: "away", name: "J. Cruz" } }));
    expect(l.text).not.toMatch(/CRUZ/);
  });
});

describe("the can't-film moment (P-TKS-03 frame 5b, 20 s)", () => {
  const since = "2026-12-05T10:00:00.000Z";
  const t0 = Date.parse(since);
  it("only after 20 s, only for a seat that is not ready", () => {
    expect(seatCantFilm("not_ready", since, t0 + CANT_FILM_AFTER_MS - 1)).toBe(false);
    expect(seatCantFilm("not_ready", since, t0 + CANT_FILM_AFTER_MS)).toBe(true);
    expect(seatCantFilm("ready", since, t0 + 60_000)).toBe(false);
    expect(seatCantFilm("away", since, t0 + 60_000)).toBe(false);
    expect(seatCantFilm("not_ready", null, t0 + 60_000)).toBe(false);
    expect(cantFilmDueAt(since)).toBe("2026-12-05T10:00:20.000Z");
    expect(cantFilmDueAt(null)).toBeNull();
  });
});

describe("the opponent's weight card", () => {
  it("gap strip, one decimal, TK-WG1 only when the division gap is above 0", () => {
    expect(gapStrip(172.5, 171.4)).toEqual({ text: "1.1 LBS APART · SAME DIVISION", note: false });
    expect(gapStrip(172.5, 175)).toEqual({ text: "2.5 LBS APART · SAME DIVISION", note: false });
    expect(gapStrip(140, 200)?.note).toBe(true);
    expect(gapStrip(140, 200)?.text).toMatch(/DIVISIONS? APART$/);
    expect(gapStrip(null, 171.4)).toBeNull();
    expect(gapStrip(172.5, null)).toBeNull();
  });

  it("the trace tag, neutral, only when the server sends the amount", () => {
    expect(traceTag(8)).toBe("8.0 LBS UNDER PROFILE");
    expect(traceTag(null)).toBeNull();
    expect(traceTag(undefined)).toBeNull();
  });

  it("an edit is news, a flag answer never is (R-6, the fallback by `at`)", () => {
    const f = flag({ answeredAt: "2026-12-05T10:01:00Z" });
    const ups = [
      { athleteId: OPP, at: "2026-12-05T10:00:00Z", source: "reweigh" as const },
      { athleteId: OPP, at: "2026-12-05T10:01:00Z", source: null },
      { athleteId: ME, at: "2026-12-05T10:02:00Z", source: "reweigh" as const },
    ];
    expect(latestEditAt(ups, OPP, f)).toBe("2026-12-05T10:00:00Z");
    expect(latestEditAt([{ athleteId: OPP, at: "x", source: "flag_answer" }], OPP, null)).toBeNull();
    expect(latestEditAt(undefined, OPP, null)).toBeNull();
  });
});

describe("the weight flag", () => {
  it.each([
    ["no flag", flag(), "available"],
    ["my flag open", flag({ status: "open", flaggerId: ME, subjectId: OPP, myFlagUsed: true }), "used"],
    ["my flag closed, spent", flag({ status: "closed", myFlagUsed: true }), "used"],
    ["their flag on me", flag({ status: "open", flaggerId: OPP, subjectId: ME }), "busy"],
    ["their flag answered", flag({ status: "answered", flaggerId: OPP, subjectId: ME }), "busy"],
    ["their flag closed", flag({ status: "closed", flaggerId: OPP, subjectId: ME }), "available"],
  ])("link: %s", (_n, f, want) => {
    expect(flagLinkState(f, ME, false)).toBe(want);
  });

  it("the link goes at Start (negative: present until then)", () => {
    expect(flagLinkState(flag(), ME, true)).toBe("hidden");
    expect(flagLinkState(null, ME, false)).toBe("available");
  });

  it.each([
    [flag({ status: "open", flaggerId: ME, subjectId: OPP }), "flagger_waiting"],
    [flag({ status: "open", flaggerId: OPP, subjectId: ME }), "subject_answer"],
    [flag({ status: "answered", flaggerId: ME, subjectId: OPP }), "decide"],
    [flag({ status: "answered", flaggerId: OPP, subjectId: ME }), "subject_waits"],
    [flag({ status: "unanswered", flaggerId: ME, subjectId: OPP }), "decide_no_answer"],
    [flag({ status: "unanswered", flaggerId: OPP, subjectId: ME }), "subject_lapsed"],
    [flag({ status: "closed", flaggerId: ME, subjectId: OPP }), "none"],
    [flag(), "none"],
  ])("panel %#", (f, want) => {
    expect(flagPanel(f, ME)).toBe(want);
  });

  it("the hold: open, answered and lapsed; never none or closed", () => {
    expect(["open", "answered", "unanswered"].every((s) => flagHolds(flag({ status: s as WeightFlagView["status"] })))).toBe(true);
    expect(flagHolds(flag({ status: "closed" }))).toBe(false);
    expect(flagHolds(flag())).toBe(false);
    expect(flagHolds(null)).toBe(false);
  });

  it("panels that ask for input hide the film card (frames 3 and 5), the others keep it (frame 4)", () => {
    expect(panelHidesFilmCard("subject_answer")).toBe(true);
    expect(panelHidesFilmCard("decide")).toBe(true);
    expect(panelHidesFilmCard("decide_no_answer")).toBe(true);
    for (const p of ["none", "flagger_waiting", "subject_waits", "subject_lapsed"] as const) expect(panelHidesFilmCard(p)).toBe(false);
  });
});

describe("the NO CONTEST line (P-TKS-04 frame 7, PM-TKS-47, PM-TKS-40, TA-S31)", () => {
  const names = { me: "M. Reyes", opponent: "D. Okafor" };
  it.each([
    ["flagger, re-weighed", { flaggerId: ME, subjectId: OPP, outcome: "cancelled", answer: "reweighed" }, "TKS-V11"],
    ["flagged, re-weighed", { flaggerId: OPP, subjectId: ME, outcome: "cancelled", answer: "reweighed" }, "TKS-215"],
    ["flagger, kept", { flaggerId: ME, subjectId: OPP, outcome: "cancelled", answer: "kept" }, "TKS-V24"],
    ["flagged, kept", { flaggerId: OPP, subjectId: ME, outcome: "cancelled", answer: "kept" }, "TKS-V23"],
    ["flagger, no-answer card", { flaggerId: ME, subjectId: OPP, outcome: "cancelled_no_answer" }, "TKS-N16"],
    ["flagged, no-answer card", { flaggerId: OPP, subjectId: ME, outcome: "cancelled_no_answer" }, "TKS-N17"],
    ["neutral lapse", { flaggerId: ME, subjectId: OPP, outcome: "no_answer" }, "TKS-N03"],
    ["face-off timeout", { flaggerId: OPP, subjectId: ME, outcome: "faceoff_timeout" }, "TKS-N03"],
  ] as const)("%s", (_n, o, id) => {
    const r = noContestLine(flag({ status: "closed", ...(o as Partial<WeightFlagView>) }), ME, names);
    expect(r.line.id).toBe(id);
    expect(r).not.toHaveProperty("fallback");
  });

  it("the flagged athlete is never blamed; the opponent's name fills the line", () => {
    const r = noContestLine(flag({ status: "closed", flaggerId: OPP, subjectId: ME, outcome: "cancelled", answer: "reweighed" }), ME, names);
    expect(C["TKS-215"](r.line.params as { athleteA: string })).toBe("D. Okafor cancelled after your re-weigh. This doesn't count against you.");
  });

  it("no closing flag in the read: the neutral line", () => {
    expect(noContestLine(null, ME, names).line.id).toBe("TKS-N03");
  });
});

describe("Ready and Edit", () => {
  it("Ready at {w} lbs, one decimal (PM-TKS-38)", () => {
    expect(readyLabel(172.5)).toBe("Ready at 172.5 lbs");
    expect(readyLabel(173)).toBe("Ready at 173.0 lbs");
    expect(readyLabel(171.38)).toBe("Ready at 171.4 lbs");
    expect(readyLabel(null)).toBe("Ready at -- lbs");
  });

  it("Edit until the cap (B-40)", () => {
    expect(editLinkEnabled(2)).toBe(true);
    expect(editLinkEnabled(1)).toBe(true);
    expect(editLinkEnabled(null)).toBe(true);
    expect(editLinkEnabled(0)).toBe(false);
  });

  it("the big change: more than 5.0 lbs either way asks first (negative: exactly 5.0 does not)", () => {
    expect(bigChange(172.5, 167.4, 5)).toBe("less");
    expect(bigChange(172.5, 177.6, 5)).toBe("more");
    expect(bigChange(172.5, 167.5, 5)).toBeNull();
    expect(bigChange(172.5, 177.5, 5)).toBeNull();
    expect(bigChange(null, 100, 5)).toBeNull();
  });
});

describe("the film card's state (plan 3.2 row P-TKS-03)", () => {
  const facts = (o: Partial<FilmCardFacts> = {}): FilmCardFacts => ({
    choice: null,
    camera: { granted: true, canAskAgain: true },
    consent: true,
    lowSpace: false,
    atCap: false,
    offRun: false,
    locked: null,
    ...o,
  });
  it.each([
    ["permission and consent present: ON", facts(), "on"],
    ["consent missing: first time", facts({ consent: false }), "off_first_time"],
    ["permission not asked yet: first time", facts({ camera: { granted: false, canAskAgain: true } }), "off_first_time"],
    ["permission unknown: first time", facts({ camera: null }), "off_first_time"],
    ["camera denied for good", facts({ camera: { granted: false, canAskAgain: false } }), "off_camera_denied"],
    ["low space at open", facts({ lowSpace: true }), "off_low_space"],
    ["turned on despite low space", facts({ lowSpace: true, choice: true }), "on"],
    ["at the cap", facts({ atCap: true }), "off_cap"],
    ["at the cap beats a choice", facts({ atCap: true, choice: true }), "off_cap"],
    ["3 OFFs in a row", facts({ offRun: true }), "off_run"],
    ["turned on after the run", facts({ offRun: true, choice: true }), "on"],
    ["turned off", facts({ choice: false }), "off_choice"],
    ["at Ready, ON", facts({ locked: { on: true, state: "on" } }), "on_locked"],
    ["at Ready, OFF", facts({ locked: { on: false, state: "off_choice" } }), "off_choice"],
  ])("%s", (_n, f, want) => {
    expect(deriveFilmCard(f)).toBe(want);
  });

  it("the funnel tag at Ready (section 13)", () => {
    expect(filmCardTag("on_locked")).toBe("on");
    expect(filmCardTag("on")).toBe("on");
    expect(filmCardTag("off_choice")).toBe("off_choice");
    expect(filmCardTag("off_run")).toBe("off_choice");
    expect(filmCardTag("off_first_time")).toBe("off_first_time");
    expect(filmCardTag("off_camera_denied")).toBe("off_first_time");
    expect(filmCardTag("off_low_space")).toBe("off_low_space");
    expect(filmCardTag("off_cap")).toBe("off_cap");
  });

  it("the OFF memory: only an OFF by choice counts; ON resets; other OFFs leave it (question 19)", () => {
    expect(OFF_RUN_LIMIT).toBe(3);
    expect(nextOffRun(2, { state: "off_choice", choice: false })).toBe(3);
    expect(nextOffRun(2, { state: "on_locked", choice: null })).toBe(0);
    expect(nextOffRun(2, { state: "off_low_space", choice: null })).toBe(2);
    expect(nextOffRun(2, { state: "off_cap", choice: null })).toBe(2);
    expect(nextOffRun(2, { state: "off_first_time", choice: null })).toBe(2);
    expect(nextOffRun(3, { state: "off_run", choice: null })).toBe(3);
  });
});
