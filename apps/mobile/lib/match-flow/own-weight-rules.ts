import type { SeatState, WeightFlagView, WeightUpdate } from "@jits/shared/api/timekeeper";
import { formatLbs } from "@/components/match-flow/faceoff/vs-plate";
import { TIMEKEEPER_COPY, SHIPPED_COPY, formatCountdown } from "./timekeeper-copy";
import { OWN_WEIGHT_SHIPPED, type DeckLine } from "./own-weight-copy";
import { weightDivisionGap } from "./weight-division";
import type { FilmCardState } from "./own-weight-filming";
import type { FilmCardTag } from "./timekeeper-telemetry";

/**
 * The own-weight face-off's rules (timekeeper mode, simplified; boards
 * P-TKS-03 and P-TKS-04; plan 5.3 for the two-athlete match without a
 * timekeeper). Pure functions of the state the screen is drawn from, so each
 * rule has an exhaustive table test (`own-weight-rules.test.ts`) and the
 * components only lay out what these return.
 */

export type OwnWeightMode = "timekeeper" | "two_athlete";

/** After this long without a camera, the athletes see "{TK} CAN'T FILM YET" (P-TKS-03 frame 5b). */
export const CANT_FILM_AFTER_MS = 20_000;

/** The flag as it holds the match: open, answered or lapsed (a closed or no flag holds nothing). */
export function flagHolds(flag: WeightFlagView | null | undefined): boolean {
  const s = flag?.status;
  return s === "open" || s === "answered" || s === "unanswered";
}

// ---------------------------------------------------------------------------
// The status line (F03.1-m, TA-08)
// ---------------------------------------------------------------------------

export interface StatusFacts {
  mode: OwnWeightMode;
  meReady: boolean;
  oppReady: boolean;
  /** Two-athlete: `start_match` is in flight on this phone. */
  starting: boolean;
  /** A weight flag holds the match. */
  hold: boolean;
  /** My ready was cleared by the opponent's edit, or a stale tap was refused (the D-12 UPDATED state). */
  cleared: boolean;
  /** This phone films the match (the card is ON): the footer says where to put it. */
  filming: boolean;
  /** Timekeeper mode: the seat, or null while nobody is seated. */
  seat: { state: SeatState; name: string } | null;
  /** Timekeeper mode: the seat has had no camera for more than 20 s (`cant_film_since`). */
  cantFilm: boolean;
  /** Seconds until an away timekeeper's seat fails (`seat_fail_at`), or null. */
  awaySecondsLeft: number | null;
  /** The swap is still unused (`swap_available`). */
  swapAvailable: boolean;
  /** The audio capability is on and the timekeeper's sound is not muted (C7); false until the audio spike passes. */
  audio: boolean;
  /** The opponent's short name. */
  opponentName: string;
}

export interface StatusLine {
  /** Which rule fired: the testID suffix and the table test's key. */
  kind:
    | "hold"
    | "away"
    | "cant_film"
    | "cleared"
    | "starting"
    | "not_ready"
    | "waiting_opponent"
    | "waiting_timekeeper"
    | "both_ready";
  /** The line; drawn in mono caps unless `prose`. */
  text: string;
  prose: boolean;
  /** Amber for a blocker that is not mine to clear by tapping Ready (X-03); ink otherwise. */
  amber: boolean;
  /** The prose line under it, or null. */
  sub: string | null;
  /** "Ask someone else instead" under it (the one swap, D-13). */
  swap: boolean;
  /** STARTING MATCH... carries the shipped spinner. */
  spinner: boolean;
}

function line(kind: StatusLine["kind"], text: string, o: Partial<Omit<StatusLine, "kind" | "text">> = {}): StatusLine {
  return { kind, text, prose: false, amber: false, sub: null, swap: false, spinner: false, ...o };
}

/**
 * The one status line, naming the real blocker (BRIEF 4; P-TKS-03 frames 1
 * to 5b; plan 5.3). The weight hold appears here once and never in the seat.
 * Timekeeper mode names the timekeeper's blocker before mine; a two-athlete
 * match uses the shipped two-athlete strings plus the D-12 line.
 */
export function statusLine(f: StatusFacts): StatusLine {
  const opp = f.opponentName;
  const footer = f.filming ? TIMEKEEPER_COPY["TKS-152"] : null;
  if (f.hold) return line("hold", SHIPPED_COPY.hold, { amber: true });
  if (f.mode === "two_athlete") {
    if (f.starting) return line("starting", SHIPPED_COPY.starting, { spinner: true });
    if (f.cleared && !f.meReady) return line("cleared", TIMEKEEPER_COPY["TKS-162"], { amber: true });
    if (!f.meReady) return line("not_ready", OWN_WEIGHT_SHIPPED.bothTapReady, { prose: true });
    if (!f.oppReady) return line("waiting_opponent", SHIPPED_COPY.waitingFor(opp.toUpperCase()), { sub: footer });
    return line("both_ready", OWN_WEIGHT_SHIPPED.bothReady, { sub: footer });
  }
  const seat = f.seat;
  const tk = seat?.name ?? "";
  const stay = f.meReady ? TIMEKEEPER_COPY["TKS-165"] : null;
  if (seat?.state === "away") {
    return line("away", TIMEKEEPER_COPY["TKS-164"]({ timekeeper: tk, m: formatCountdown(f.awaySecondsLeft ?? 0) }), {
      amber: true,
      sub: stay,
      swap: f.swapAvailable,
    });
  }
  if (seat && seat.state === "not_ready" && f.cantFilm) {
    return line("cant_film", TIMEKEEPER_COPY["TKS-166"]({ timekeeper: tk }), { amber: true, sub: stay, swap: f.swapAvailable });
  }
  if (f.cleared && !f.meReady) return line("cleared", TIMEKEEPER_COPY["TKS-162"], { amber: true });
  if (!f.meReady) {
    // Frame 1 names the camera while the seat is not ready; with the seat ready, TKS-N47 in the same
    // pattern (PM-TKS-88; it replaces the retired TK-F6).
    return seat?.state === "ready"
      ? line("not_ready", TIMEKEEPER_COPY["TKS-N47"]({ timekeeper: tk }))
      : line("not_ready", TIMEKEEPER_COPY["TKS-141"]({ timekeeper: tk }));
  }
  if (!f.oppReady) return line("waiting_opponent", TIMEKEEPER_COPY["TKS-151"]({ athleteB: opp }), { sub: footer });
  if (seat?.state !== "ready") return line("waiting_timekeeper", TIMEKEEPER_COPY["TKS-151"]({ athleteB: tk }), { sub: footer });
  const starts = TIMEKEEPER_COPY["TK-F5"](tk);
  return line("both_ready", f.audio ? `${starts} · ${TIMEKEEPER_COPY["TKS-V09"]}` : starts, { sub: TIMEKEEPER_COPY["TKS-158"] });
}

/** The seat is "can't film" once it has gone `CANT_FILM_AFTER_MS` without a camera (server clock). */
export function seatCantFilm(state: SeatState | null | undefined, cantFilmSince: string | null | undefined, now: number): boolean {
  if (state !== "not_ready" || !cantFilmSince) return false;
  const since = Date.parse(cantFilmSince);
  return Number.isFinite(since) && now - since >= CANT_FILM_AFTER_MS;
}

/** When the can't-film line is due (to re-render then), or null. */
export function cantFilmDueAt(cantFilmSince: string | null | undefined): string | null {
  if (!cantFilmSince) return null;
  const since = Date.parse(cantFilmSince);
  return Number.isFinite(since) ? new Date(since + CANT_FILM_AFTER_MS).toISOString() : null;
}

// ---------------------------------------------------------------------------
// The opponent's weight card (F03.1-d/f, F03.2-a, F03.4)
// ---------------------------------------------------------------------------

/** The gap strip ("1.1 LBS APART · SAME DIVISION") and whether TK-WG1 shows (division gap above 0). */
export function gapStrip(mine: number | null, theirs: number | null): { text: string; note: boolean } | null {
  if (mine == null || theirs == null) return null;
  const gap = weightDivisionGap(mine, theirs);
  const division = gap > 0 ? OWN_WEIGHT_SHIPPED.divisionsApart(gap) : OWN_WEIGHT_SHIPPED.sameDivision;
  return { text: `${OWN_WEIGHT_SHIPPED.lbsApart(formatLbs(Math.abs(mine - theirs)))} · ${division}`, note: gap > 0 };
}

/** The trace tag: the opponent's match weight is more than 5.0 lbs under their profile (the server sends the value only then). */
export function traceTag(underProfileLbs: number | null | undefined): string | null {
  return underProfileLbs != null && underProfileLbs > 0 ? TIMEKEEPER_COPY["TKS-148"]({ n: formatLbs(underProfileLbs) }) : null;
}

/** The latest own-weight edit of an athlete (never a flag answer, which clears nothing: R-6). */
export function latestEditAt(updates: readonly WeightUpdate[] | null | undefined, athleteId: string, flag: WeightFlagView | null | undefined): string | null {
  let latest: string | null = null;
  for (const u of updates ?? []) {
    if (u.athleteId !== athleteId) continue;
    // An older server sends no source: an update at the flag's answer is the answer (fallback of 0.1 row 6).
    const answer = u.source === "flag_answer" || (u.source == null && flag?.answeredAt != null && u.at === flag.answeredAt);
    if (answer) continue;
    if (!latest || Date.parse(u.at) > Date.parse(latest)) latest = u.at;
  }
  return latest;
}

// ---------------------------------------------------------------------------
// The weight flag (P-TKS-04)
// ---------------------------------------------------------------------------

export type FlagLink = "available" | "used" | "busy" | "hidden";

/**
 * The flag link by the opponent's weight, present until Start (F03.1-e):
 * `used` once my one flag is spent (YOUR FLAG IS USED); `busy` while the
 * other athlete's flag runs (one at a time, PM-TKS-10 item 2).
 */
export function flagLinkState(flag: WeightFlagView | null | undefined, meId: string, started: boolean): FlagLink {
  if (started) return "hidden";
  if (flag?.myFlagUsed || (flag?.flaggerId === meId && flagHolds(flag))) return "used";
  if (flagHolds(flag)) return "busy";
  return "available";
}

export type FlagPanel =
  | "none"
  /** My flag is open, no answer yet: the status line holds, nothing to tap. */
  | "flagger_waiting"
  /** Frame 5: the decision card after the answer. */
  | "decide"
  /** Frame 8: the decision card after 2:00 without an answer (two-athlete). */
  | "decide_no_answer"
  /** Frame 3: the amber re-weigh panel. */
  | "subject_answer"
  /** Frame 4: I answered; the flagger decides. */
  | "subject_waits"
  /** TA-S30: I did not answer in 2:00; the flagger decides now. */
  | "subject_lapsed";

/** Which flag panel this athlete sees (D-6 refined, B-41). */
export function flagPanel(flag: WeightFlagView | null | undefined, meId: string): FlagPanel {
  if (!flag || !flagHolds(flag)) return "none";
  const flagger = flag.flaggerId === meId;
  const subject = flag.subjectId === meId;
  if (flag.status === "open") return flagger ? "flagger_waiting" : subject ? "subject_answer" : "none";
  if (flag.status === "answered") return flagger ? "decide" : subject ? "subject_waits" : "none";
  return flagger ? "decide_no_answer" : subject ? "subject_lapsed" : "none";
}

/** A panel that asks for my input hides the film card (P-TKS-04 frames 3 and 5); its choice is kept. */
export function panelHidesFilmCard(panel: FlagPanel): boolean {
  return panel === "subject_answer" || panel === "decide" || panel === "decide_no_answer";
}

/**
 * The line on the weight-dispute NO CONTEST screen (P-TKS-04 frame 7,
 * PM-TKS-47, PM-TKS-40, TA-S31), by who I was in the flag and how it ended.
 * The two kept-weight lines carry their PM-TKS-47 ids; `fallback` is the
 * drawn re-weigh sentence until the generated module carries them.
 */
export function noContestLine(
  flag: WeightFlagView | null | undefined,
  meId: string,
  names: { me: string; opponent: string },
): { line: DeckLine; fallback: DeckLine | null } {
  const flagger = flag?.flaggerId === meId;
  const subject = flag?.subjectId === meId;
  const outcome = flag?.outcome ?? null;
  const kept = flag?.answer === "kept";
  if (outcome === "cancelled" && (flagger || subject)) {
    if (flagger) {
      const reweighed: DeckLine = { id: "TKS-V11", params: { athleteB: names.opponent } };
      return kept ? { line: { id: "TKS-V24", params: { athleteB: names.opponent } }, fallback: reweighed } : { line: reweighed, fallback: null };
    }
    const reweighed: DeckLine = { id: "TKS-215", params: { athleteA: names.opponent } };
    return kept ? { line: { id: "TKS-V23", params: { athleteA: names.opponent } }, fallback: reweighed } : { line: reweighed, fallback: null };
  }
  if (outcome === "cancelled_no_answer" && flagger) return { line: { id: "TKS-N16", params: { athleteB: names.opponent } }, fallback: null };
  if (outcome === "cancelled_no_answer" && subject) return { line: { id: "TKS-N17", params: { athleteA: names.opponent } }, fallback: null };
  // A neutral lapse (no_answer), a face-off timeout with a hold, or a closing flag the read does not carry.
  return { line: { id: "TKS-N03", params: {} }, fallback: null };
}

// ---------------------------------------------------------------------------
// Ready, Edit
// ---------------------------------------------------------------------------

/** "Ready at {w} lbs" with my rated weight, one decimal (PM-TKS-38). */
export function readyLabel(myWeight: number | null): string {
  return TIMEKEEPER_COPY["TKS-142"]({ weightA: myWeight != null ? formatLbs(myWeight) : "--" });
}

/** "Not my weight? Edit": until Start; disabled once the server says no edits are left (B-40). */
export function editLinkEnabled(editsLeft: number | null | undefined): boolean {
  return editsLeft == null || editsLeft > 0;
}

/** The big-change step (P-TKS-01 frame 2b, PM-TKS-10 item 1): more than 5.0 lbs either way asks first. */
export function bigChange(from: number | null, to: number, thresholdLbs: number): "less" | "more" | null {
  if (from == null) return null;
  const d = Math.round((to - from) * 10) / 10;
  if (Math.abs(d) <= thresholdLbs) return null;
  return d < 0 ? "less" : "more";
}

// ---------------------------------------------------------------------------
// The film card (P-TKS-03 frames 1 to 2, plan 3.2)
// ---------------------------------------------------------------------------

export interface FilmCardFacts {
  /** The athlete's choice this match: null untouched (the default rule decides). */
  choice: boolean | null;
  /** The camera permission as the recorder reads it (null: not known yet). */
  camera: { granted: boolean; canAskAgain: boolean } | null;
  /** This athlete's recording consent is current. */
  consent: boolean;
  /** Free space under the estimate at face-off open. */
  lowSpace: boolean;
  /** The upload preflight said this athlete is at today's cap (B-39). */
  atCap: boolean;
  /** 3 OFFs in a row on this device (question 19). */
  offRun: boolean;
  /** At Ready: the card's state is frozen as the state line (or OFF). */
  locked: { on: boolean; state: FilmCardState } | null;
}

/**
 * The film card's state (Round 3b and 4): ON by default exactly when the
 * phone has camera permission, current consent, room and is under the cap,
 * and fewer than 3 OFFs in a row; otherwise OFF with the matching line. A
 * choice made this match wins over the default, except the cap, which the
 * server would refuse anyway. At Ready the state is frozen.
 */
export function deriveFilmCard(f: FilmCardFacts): FilmCardState {
  if (f.locked) return f.locked.on ? "on_locked" : f.locked.state;
  if (f.atCap) return "off_cap";
  const permitted = f.camera?.granted === true;
  if (f.choice === true) return permitted && f.consent ? "on" : f.camera == null ? "off_first_time" : "off_camera_denied";
  if (f.choice === false) return "off_choice";
  if (f.camera && !f.camera.granted && !f.camera.canAskAgain) return "off_camera_denied";
  if (!f.consent || !permitted) return "off_first_time";
  if (f.lowSpace) return "off_low_space";
  if (f.offRun) return "off_run";
  return "on";
}

/** The card state at Ready, as the funnel counts it (section 13). */
export function filmCardTag(state: FilmCardState): FilmCardTag {
  switch (state) {
    case "on":
    case "on_locked":
      return "on";
    case "off_first_time":
    case "off_camera_denied":
      return "off_first_time";
    case "off_low_space":
      return "off_low_space";
    case "off_cap":
      return "off_cap";
    default:
      return "off_choice";
  }
}

/** The OFF memory (question 19, A5): what a match's frozen card does to the run of OFFs on this device. */
export function nextOffRun(run: number, card: { state: FilmCardState; choice: boolean | null }): number {
  if (card.state === "on" || card.state === "on_locked") return 0;
  // Only an OFF by choice counts: not low space, the cap, a missing permission, or a card that started OFF and was left.
  if (card.choice === false) return run + 1;
  return run;
}

/** How many OFFs in a row start the card OFF (question 19). */
export const OFF_RUN_LIMIT = 3;
