/**
 * The wizard's three ways of moving its step (`lib/match-flow/use-wizard-sync.ts`,
 * timekeeper mode spec 6.2, ARCHITECTURE 2.2), each pinned on its own:
 *
 *  - `setStep`, the steps' setter: forward only, plus exactly the two
 *    timekeeper-mode exceptions (`isAllowedBackward`), each proven by the
 *    last snapshot the reconciler handed over: `weight` or `ready` back to
 *    `crew` after a pre-start drop-out (A5), and `summary` back to `confirm`
 *    after a result edit that reset this athlete's confirmation (A8, against
 *    the baseline fixed on entering `summary`). Never for a two-athlete match,
 *    never for the timekeeper;
 *  - the first timekeeper-mode state read, which may refine the mount step
 *    once, forward only. On the own-weight rules (timekeeper mode,
 *    simplified) a seated athlete mounts on the merged face-off (`ready`) at
 *    once, so the read never moves them, and an athlete never goes back to
 *    `confirm` (D-8);
 *  - the own-weight rules (D-9): the state hook's enable predicate and the
 *    weight-dispute no contest (an athlete's `summary`, the timekeeper's toast);
 *  - the reconciler's snapshots (their routing is `reconcile.test.ts` and
 *    `wizard-timekeeper-routing.test.tsx`); here, that the A8 baseline is the
 *    count the athlete's verdict stands on (a re-confirm after an edit, or a
 *    mount on the verdict after one), and that a step the reconciler moves
 *    in timekeeper mode re-reads the timekeeper-mode state at once.
 *
 * The reconciler and the timekeeper-mode state hook are stubbed: a test hands
 * the hook its snapshots and its state read. Where a test must show the
 * setter deciding alone, the reconciler's plan is held: the snapshot is still
 * recorded (it is the proof the setter reads), but the reconciler does not
 * move the step with it.
 */
import { act, renderHook } from "@testing-library/react-native";
import type { MatchDetails } from "@jits/shared/api/queries";

jest.mock("expo-router", () => ({ useRouter: () => ({ dismissTo: jest.fn() }) }));
// PostHog events 15 and 17, asserted in "product analytics" below. trackOnce dedupes
// per key for the life of the runtime, as the real module does.
const mockSent: unknown[][] = [];
const mockOnceKeys = new Set<string>();
jest.mock("@/lib/analytics", () => ({
  track: jest.fn(),
  trackOnce: (key: string, event: string, props: unknown) => {
    if (mockOnceKeys.has(key)) return;
    mockOnceKeys.add(key);
    mockSent.push([event, props]);
  },
}));
const mockToastInfo = jest.fn();
jest.mock("@/components/ui/toast", () => ({
  toast: { info: (...a: unknown[]) => mockToastInfo(...a), success: jest.fn(), error: jest.fn() },
}));

// The reconciler: the hook's snapshot handler, captured so a test can deliver a snapshot.
type OnSnapshot = (s: { match: MatchDetails; confirmedAthleteIds: string[] | null }) => void;
const mockReconciler: { onSnapshot: OnSnapshot | null; doneSettled: boolean | undefined } = { onSnapshot: null, doneSettled: undefined };
jest.mock("@/lib/match-flow/use-match-reconciler", () => ({
  useMatchReconciler: (p: { onSnapshot: OnSnapshot; doneSettled?: boolean }) => {
    mockReconciler.onSnapshot = p.onSnapshot;
    mockReconciler.doneSettled = p.doneSettled;
    return { reconcileNow: () => undefined, onChannelStatus: () => undefined };
  },
}));

// The timekeeper-mode state: null until a test lands a read.
const mockTk: {
  state: { ready: { athleteId: string; readyAt: string }[] } | null;
  lostAccess: boolean;
  seatEndReason: string | null;
} = { state: null, lostAccess: false, seatEndReason: null };
const mockTkRefresh = jest.fn();
/** The last `doneSettled` the wizard passed to the state poll. */
const mockTkPoll: { doneSettled: boolean | undefined } = { doneSettled: undefined };
/** What the wizard passed the state hook and its poll last (the own-weight enable predicate, section 5.2). */
const mockTkParams: { enabled?: boolean; rules?: unknown } = {};
jest.mock("@/lib/match-flow/use-timekeeper-state", () => ({
  timekeeperStatePollMs: (_step: unknown, _viewer: unknown, doneSettled?: boolean, rules?: unknown) => {
    mockTkPoll.doneSettled = doneSettled;
    mockTkParams.rules = rules;
    return null;
  },
  useTimekeeperState: (p: { enabled: boolean }) => {
    mockTkParams.enabled = p.enabled;
    return { state: mockTk.state, lostAccess: mockTk.lostAccess, seatEndReason: mockTk.seatEndReason, refresh: mockTkRefresh };
  },
}));

// The reconciler's plan, held on demand (see the header).
const mockPlan = { hold: false };
jest.mock("@/lib/match-flow/reconcile", () => {
  const actual = jest.requireActual("@/lib/match-flow/reconcile");
  return {
    ...actual,
    planReconcile: (p: unknown) => (mockPlan.hold ? { type: "none" } : actual.planReconcile(p)),
  };
});

import { useWizardSync } from "@/lib/match-flow/use-wizard-sync";
import type { MatchStep } from "@/lib/match-flow/step-router";

const ME = "me-1";
const OPP = "opp-1";
const TK = "tk-1";

function participant(id: string, name: string, outcome: string | null) {
  return {
    athlete_id: id,
    display_name: name,
    current_elo: 1200,
    current_weight: 170,
    profile_photo_url: null,
    role: "competitor",
    outcome,
    elo_before: null,
    elo_after: null,
    elo_delta: null,
    weight_division_gap: 0,
  };
}

interface RowOpts {
  /** Timekeeper mode (default) or the two-athlete flow. */
  timekeeperMode?: boolean;
  /** The seated timekeeper; null while the athletes pick. */
  timekeeperId?: string | null;
  resultEditCount?: number;
  /** D-9: a two-athlete match on the own-weight rules. */
  ownWeightOnly?: boolean;
  cancelReason?: string | null;
}

function row(status: string, o: RowOpts = {}): MatchDetails {
  const tkMode = o.timekeeperMode ?? true;
  const tkId = o.timekeeperId === undefined ? (tkMode ? TK : null) : o.timekeeperId;
  const done = status === "completed";
  return {
    id: "M1",
    challenge_id: null,
    session_id: null,
    match_type: "ranked",
    duration_seconds: 300,
    status,
    result: done ? "submission" : null,
    started_at: status === "pending" ? null : "2026-10-20T12:00:00.000Z",
    completed_at: done ? "2026-10-20T12:06:00.000Z" : null,
    paused_at: null,
    total_paused_duration: 0,
    timekeeper_id: tkId,
    participants: [participant(ME, "Mina Park", done ? "win" : null), participant(OPP, "Demo Okafor", done ? "loss" : null)],
    requires_timekeeper: tkMode,
    tk_weight_check_required: true,
    challenger_id: ME,
    ended_at: null,
    final_elapsed_s: null,
    timekeeper_deadline_at: null,
    cancel_reason: o.cancelReason ?? null,
    own_weight_only: o.ownWeightOnly ?? false,
    result_edit_count: o.resultEditCount ?? 0,
    result_edited_at: null,
    result_recorded_by_admin: false,
    timekeeper: tkId ? { id: tkId, display_name: "Jo Cruz", profile_photo_url: null } : null,
  } as unknown as MatchDetails;
}

function mount(viewerId: string, match: MatchDetails) {
  const hook = renderHook(
    ({ m }: { m: MatchDetails }) =>
      useWizardSync({
        matchId: "M1",
        currentAthleteId: viewerId,
        exitHref: "/arena",
        match: m,
        ready: true,
        // The match in hand is the test's prop: a snapshot does not replace it.
        applyMatch: () => undefined,
        refresh: () => undefined,
      }),
    { initialProps: { m: match } },
  );
  return hook;
}

function snapshot(match: MatchDetails, confirmedAthleteIds: string[] | null = []) {
  act(() => mockReconciler.onSnapshot?.({ match, confirmedAthleteIds }));
}

function setStep(hook: ReturnType<typeof mount>, next: MatchStep) {
  act(() => hook.result.current.setStep(next));
}

beforeEach(() => {
  mockReconciler.onSnapshot = null;
  mockReconciler.doneSettled = undefined;
  mockTkPoll.doneSettled = undefined;
  mockTk.state = null;
  mockTk.lostAccess = false;
  mockTk.seatEndReason = null;
  mockPlan.hold = false;
  mockTkRefresh.mockClear();
  mockToastInfo.mockClear();
  mockTkParams.enabled = undefined;
  mockTkParams.rules = undefined;
});

describe("setStep: weight or ready back to crew (A5)", () => {
  it.each<MatchStep>(["weight", "ready"])("from %s, once the last snapshot proves a pre-start drop-out", (from) => {
    const hook = mount(ME, row("pending", { timekeeperId: null }));
    expect(hook.result.current.step).toBe("crew");
    // The last snapshot: still pending, nobody seated.
    snapshot(row("pending", { timekeeperId: null }));
    setStep(hook, "weight");
    if (from === "ready") setStep(hook, "ready");
    expect(hook.result.current.step).toBe(from);
    setStep(hook, "crew");
    expect(hook.result.current.step).toBe("crew");
  });

  it("not from the merged face-off once the last snapshot has someone seated", () => {
    const hook = mount(ME, row("pending", { timekeeperId: null }));
    snapshot(row("pending"));
    // Timekeeper mode, simplified: a seated athlete is on the one merged face-off (ready).
    expect(hook.result.current.step).toBe("ready");
    setStep(hook, "crew");
    expect(hook.result.current.step).toBe("ready");
  });

  it("reads the LAST snapshot: a seat after the drop-out refuses the move", () => {
    const hook = mount(ME, row("pending", { timekeeperId: null }));
    snapshot(row("pending", { timekeeperId: null }));
    setStep(hook, "weight");
    snapshot(row("pending"));
    expect(hook.result.current.step).toBe("ready");
    setStep(hook, "crew");
    expect(hook.result.current.step).toBe("ready");
  });

  it("not before any snapshot has proven anything", () => {
    const hook = mount(ME, row("pending"));
    expect(hook.result.current.step).toBe("ready");
    setStep(hook, "crew");
    expect(hook.result.current.step).toBe("ready");
  });

  it("never in a two-athlete match", () => {
    const hook = mount(ME, row("pending", { timekeeperMode: false }));
    snapshot(row("pending", { timekeeperMode: false }));
    for (const from of ["weight", "ready"] as const) {
      setStep(hook, from);
      setStep(hook, "crew");
      expect(hook.result.current.step).toBe(from);
    }
  });

  it("never for the timekeeper", () => {
    const hook = mount(TK, row("pending"));
    expect(hook.result.current.step).toBe("weight");
    // Their seat gone: the snapshot is recorded, and proves nothing for them.
    snapshot(row("pending", { timekeeperId: null }));
    setStep(hook, "crew");
    expect(hook.result.current.step).toBe("weight");
  });
});

describe("setStep: summary back to confirm (A8)", () => {
  /** An athlete on their verdict at edit count 0 (the baseline), the reconciler's plan held. */
  function onVerdict(viewerId = ME, timekeeperMode = true) {
    const hook = mount(viewerId, row("completed", { timekeeperMode }));
    expect(hook.result.current.step).toBe("summary");
    mockPlan.hold = true;
    return hook;
  }

  it("D-8: not even once the result was edited past the baseline and their confirmation is gone (no athlete confirm)", () => {
    const hook = onVerdict();
    snapshot(row("completed", { resultEditCount: 1 }), []);
    setStep(hook, "confirm");
    expect(hook.result.current.step).toBe("summary");
  });

  it("not while the edit count is still the baseline", () => {
    const hook = onVerdict();
    snapshot(row("completed"), []);
    setStep(hook, "confirm");
    expect(hook.result.current.step).toBe("summary");
  });

  it("not while their confirmation is still listed, and the baseline is not used up by that read", () => {
    const hook = onVerdict();
    // The confirmations read straddles the edit: it still lists them.
    snapshot(row("completed", { resultEditCount: 1 }), [ME]);
    setStep(hook, "confirm");
    expect(hook.result.current.step).toBe("summary");
    // D-8: the next consistent read proves the edit, and still no confirm for a timekeeper-mode athlete.
    snapshot(row("completed", { resultEditCount: 1 }), []);
    setStep(hook, "confirm");
    expect(hook.result.current.step).toBe("summary");
  });

  it("not while the confirmations are unknown", () => {
    const hook = onVerdict();
    snapshot(row("completed", { resultEditCount: 1 }), null);
    setStep(hook, "confirm");
    expect(hook.result.current.step).toBe("summary");
  });

  it("never for the timekeeper (their summary is the done screen)", () => {
    const hook = onVerdict(TK);
    snapshot(row("completed", { resultEditCount: 1 }), []);
    setStep(hook, "confirm");
    expect(hook.result.current.step).toBe("summary");
  });

  it("never in a two-athlete match", () => {
    const hook = onVerdict(ME, false);
    snapshot(row("completed", { timekeeperMode: false, resultEditCount: 1 }), []);
    setStep(hook, "confirm");
    expect(hook.result.current.step).toBe("summary");
  });
});

describe("setStep: nothing else moves back", () => {
  it.each<[MatchStep, MatchStep]>([
    ["ready", "weight"],
    ["live", "ready"],
    ["result", "live"],
    ["summary", "result"],
  ])("%s to %s is refused, whatever the snapshot", (from, to) => {
    const hook = mount(ME, row("pending", { timekeeperId: null }));
    snapshot(row("pending", { timekeeperId: null }));
    for (const s of ["weight", "ready", "live", "end", "result", "confirm", "summary"] as const) {
      setStep(hook, s);
      if (s === from) break;
    }
    expect(hook.result.current.step).toBe(from);
    setStep(hook, to);
    expect(hook.result.current.step).toBe(from);
  });
});

describe("the first timekeeper-mode state read and the mount step", () => {
  it("a seated athlete mounts on the merged face-off at once; the state read changes nothing", () => {
    const hook = mount(ME, row("pending"));
    expect(hook.result.current.step).toBe("ready");
    mockTk.state = { ready: [] };
    hook.rerender({ m: row("pending") });
    expect(hook.result.current.step).toBe("ready");
  });

  it("keeps an athlete who tapped ready before the read landed on ready, though it shows them not ready", () => {
    const hook = mount(ME, row("pending"));
    setStep(hook, "ready");
    // The read was taken before their tap reached the server.
    mockTk.state = { ready: [] };
    hook.rerender({ m: row("pending") });
    expect(hook.result.current.step).toBe("ready");
  });

  it("an athlete still picking stays on crew whatever the read says", () => {
    const hook = mount(ME, row("pending", { timekeeperId: null }));
    mockTk.state = { ready: [{ athleteId: ME, readyAt: "R" }] };
    hook.rerender({ m: row("pending", { timekeeperId: null }) });
    expect(hook.result.current.step).toBe("crew");
  });

  it("never moves back: the reconciler moved on before the read landed", () => {
    const pending = row("pending");
    const hook = mount(ME, pending);
    // The start reached this phone through a snapshot (the match in hand is
    // still the pending one for this render), before any state read.
    snapshot(row("in_progress"));
    expect(hook.result.current.step).toBe("live");
    mockTk.state = { ready: [{ athleteId: ME, readyAt: "R" }] };
    hook.rerender({ m: pending });
    expect(hook.result.current.step).toBe("live");
  });

  it("a later read never moves the step", () => {
    const hook = mount(ME, row("pending"));
    mockTk.state = { ready: [] };
    hook.rerender({ m: row("pending") });
    mockTk.state = { ready: [{ athleteId: ME, readyAt: "R" }] };
    hook.rerender({ m: row("pending") });
    expect(hook.result.current.step).toBe("ready");
  });
});

describe("D-8: a timekeeper-mode athlete stays on the verdict through every edit", () => {
  it("edits and stale reads never send them to confirm, whether they mounted before or after an edit", () => {
    for (const mountCount of [0, 1]) {
      const hook = mount(ME, row("completed", { resultEditCount: mountCount }));
      expect(hook.result.current.step).toBe("summary");
      for (const [count, ids] of [[1, []], [1, null], [2, []], [3, [OPP]]] as const) {
        snapshot(row("completed", { resultEditCount: count }), ids === null ? null : [...ids]);
        expect(hook.result.current.step).toBe("summary");
      }
      setStep(hook, "confirm");
      expect(hook.result.current.step).toBe("summary");
      hook.unmount();
    }
  });
});

describe("a step the reconciler moves re-reads the timekeeper-mode state at once", () => {
  it("in timekeeper mode, on each move (a seat, the start, the end), not at the next poll", () => {
    const hook = mount(ME, row("pending", { timekeeperId: null }));
    expect(hook.result.current.step).toBe("crew");
    mockTkRefresh.mockClear();
    snapshot(row("pending"));
    expect(hook.result.current.step).toBe("ready");
    expect(mockTkRefresh).toHaveBeenCalledTimes(1);
    snapshot(row("in_progress"));
    expect(hook.result.current.step).toBe("live");
    expect(mockTkRefresh).toHaveBeenCalledTimes(2);
    snapshot({ ...row("in_progress"), ended_at: "2026-10-20T12:05:00.000Z" } as MatchDetails);
    expect(hook.result.current.step).toBe("result");
    expect(mockTkRefresh).toHaveBeenCalledTimes(3);
  });

  it("not for a snapshot that leaves the step where it is", () => {
    mount(ME, row("pending"));
    mockTkRefresh.mockClear();
    snapshot(row("pending"));
    expect(mockTkRefresh).not.toHaveBeenCalled();
  });

  it("never in a two-athlete match", () => {
    const hook = mount(ME, row("pending", { timekeeperMode: false }));
    mockTkRefresh.mockClear();
    snapshot(row("in_progress", { timekeeperMode: false }));
    expect(hook.result.current.step).toBe("live");
    expect(mockTkRefresh).not.toHaveBeenCalled();
  });
});

describe("the timekeeper's done screen stops both polls once nothing on it can change (jits-o47s.44)", () => {
  const settled = () => [mockReconciler.doneSettled, mockTkPoll.doneSettled];

  it("polls while a confirmation is owed, and stops on the snapshot that lists both", () => {
    mount(TK, row("completed"));
    expect(settled()).toEqual([false, false]);
    snapshot(row("completed"), [ME]);
    expect(settled()).toEqual([false, false]);
    snapshot(row("completed"), [ME, OPP]);
    expect(settled()).toEqual([true, true]);
  });

  it("keeps the last known confirmations through a read that could not list them", () => {
    mount(TK, row("completed"));
    snapshot(row("completed"), [ME, OPP]);
    snapshot(row("completed"), null);
    expect(settled()).toEqual([true, true]);
  });

  it("stops on a voided match and keeps polling a disputed one", () => {
    const hook = mount(TK, row("disputed"));
    snapshot(row("disputed"), [ME, OPP]);
    expect(settled()).toEqual([false, false]);
    hook.rerender({ m: row("voided") });
    expect(settled()).toEqual([true, true]);
  });
});

describe("the own-weight rules (D-9; CONTRACT.md part 2 sections 5 and 6.9)", () => {
  it("reads the state for timekeeper mode and an own-weight two-athlete match, never for a legacy one", () => {
    mount(ME, row("pending", { timekeeperMode: false }));
    expect(mockTkParams.enabled).toBe(false);
    mount(ME, row("pending", { timekeeperMode: false, ownWeightOnly: true }));
    expect(mockTkParams.enabled).toBe(true);
    expect(mockTkParams.rules).toEqual({ mode: "self_run", weightRules: "own_only", countdownKnown: false });
    mount(ME, row("pending"));
    expect(mockTkParams.enabled).toBe(true);
  });

  it("an own-weight two-athlete match mounts on the one face-off (ready) and refreshes the state on a move", () => {
    const hook = mount(ME, row("pending", { timekeeperMode: false, ownWeightOnly: true }));
    expect(hook.result.current.step).toBe("ready");
    mockTkRefresh.mockClear();
    snapshot(row("in_progress", { timekeeperMode: false, ownWeightOnly: true }));
    expect(hook.result.current.step).toBe("live");
    expect(mockTkRefresh).toHaveBeenCalledTimes(1);
  });

  it("a weight-dispute cancel takes an athlete to the NO CONTEST screen (summary), with no toast", () => {
    for (const o of [{ timekeeperMode: false, ownWeightOnly: true }, {}] as RowOpts[]) {
      const hook = mount(ME, row("pending", o));
      snapshot(row("cancelled", { ...o, cancelReason: "weight_dispute" }));
      expect(hook.result.current.step).toBe("summary");
      hook.unmount();
    }
    expect(mockToastInfo).not.toHaveBeenCalled();
  });

  it("an athlete reopening a weight-dispute no contest mounts on it", () => {
    const hook = mount(ME, row("cancelled", { cancelReason: "weight_dispute" }));
    expect(hook.result.current.step).toBe("summary");
  });

  it("the timekeeper exits a weight-dispute cancel with its one-line toast", () => {
    mount(TK, row("pending"));
    snapshot(row("cancelled", { cancelReason: "weight_dispute" }));
    expect(mockToastInfo).toHaveBeenCalledWith({ text1: "No contest: weight check. No rating change.", description: "" });
  });

  it("a legacy two-athlete match exits a weight_dispute cancel as shipped", () => {
    mount(ME, row("pending", { timekeeperMode: false }));
    snapshot(row("cancelled", { timekeeperMode: false, cancelReason: "weight_dispute" }));
    expect(mockToastInfo).toHaveBeenCalledWith({ text1: "Match cancelled", description: "This match was cancelled." });
  });
});

describe("the timekeeper loses the seat (TK-K17, C11)", () => {
  it("exits with the reasoned line when the state hook has a seat-end reason other than camera or consent", () => {
    mockTk.lostAccess = true;
    mockTk.seatEndReason = "seat_failed";
    mount(TK, row("pending"));
    expect(mockToastInfo).toHaveBeenCalledWith({
      text1: "You're no longer timekeeping this match.",
      description: "Your camera wasn't ready in time, so we asked the next person.",
    });
  });

  it.each(["camera_denied", "consent_refused"])("%s: no exit and no toast; the reasoned exit state instead (REVIEW-C-r1 M-2)", (reason) => {
    mockTk.lostAccess = true;
    mockTk.seatEndReason = reason;
    const hook = mount(TK, row("pending"));
    expect(mockToastInfo).not.toHaveBeenCalled();
    expect(hook.result.current.seatEndedExit).toMatchObject({ reason, athleteA: "M. Park", athleteB: "D. Okafor" });
    // A later cancelled snapshot does not exit over it either.
    snapshot(row("cancelled"));
    expect(mockToastInfo).not.toHaveBeenCalled();
  });

  it("exits with the one-line toast without a reason", () => {
    mockTk.lostAccess = true;
    mount(TK, row("pending"));
    expect(mockToastInfo).toHaveBeenCalledWith({ text1: "You're no longer timekeeping this match.", description: "" });
  });
});

describe("product analytics (PostHog events 15 and 17)", () => {
  beforeEach(() => {
    mockSent.length = 0;
    mockOnceKeys.clear();
  });
  const sent = (name: string) => mockSent.filter(([e]) => e === name).map(([, p]) => p);

  it("match_completed: once when the step becomes summary, with mode and role only", () => {
    const hook = mount(ME, row("in_progress", { timekeeperMode: false }));
    expect(hook.result.current.step).toBe("live");
    expect(sent("match_completed")).toEqual([]);
    setStep(hook, "end");
    setStep(hook, "result");
    setStep(hook, "confirm");
    expect(sent("match_completed")).toEqual([]);
    setStep(hook, "summary");
    expect(sent("match_completed")).toEqual([{ match_id: "M1", mode: "self_run", role: "challenger" }]);
    // Re-renders and a repeat move send nothing more.
    setStep(hook, "summary");
    hook.rerender({ m: row("completed", { timekeeperMode: false }) });
    expect(sent("match_completed")).toHaveLength(1);
  });

  it("match_completed: a summary the reconciler moves to counts too", () => {
    const hook = mount(ME, row("in_progress", { timekeeperMode: false }));
    snapshot(row("completed", { timekeeperMode: false }), [ME, OPP]);
    expect(hook.result.current.step).toBe("summary");
    expect(sent("match_completed")).toEqual([{ match_id: "M1", mode: "self_run", role: "challenger" }]);
  });

  it("match_abandoned: a cancelled two-athlete snapshot exits as cancelled at its stage", () => {
    const hook = mount(ME, row("in_progress", { timekeeperMode: false }));
    expect(hook.result.current.step).toBe("live");
    snapshot(row("cancelled", { timekeeperMode: false }));
    expect(sent("match_abandoned")).toEqual([
      { match_id: "M1", mode: "self_run", role: "challenger", stage: "live", reason: "cancelled" },
    ]);
    // A second exit trigger sends nothing more.
    act(() => hook.result.current.exitCancelled());
    expect(sent("match_abandoned")).toHaveLength(1);
  });

  it("match_abandoned: a timekeeper-mode cancel sends the server's cancel reason code", () => {
    const hook = mount(OPP, row("pending"));
    expect(hook.result.current.step).toBe("ready");
    snapshot(row("cancelled", { cancelReason: "faceoff_timeout" }));
    expect(sent("match_abandoned")).toEqual([
      { match_id: "M1", mode: "timekeeper", role: "opponent", stage: "before_start", reason: "faceoff_timeout" },
    ]);
  });

  it("match_abandoned: a voided result exits as voided, after the live step", () => {
    mount(ME, row("completed", { timekeeperMode: false }));
    snapshot(row("voided", { timekeeperMode: false }), [ME, OPP]);
    expect(sent("match_abandoned")).toEqual([
      { match_id: "M1", mode: "self_run", role: "challenger", stage: "after_live", reason: "voided" },
    ]);
  });

  it("match_abandoned: a remote cancel (the wizard's exitCancelled) is a plain cancel", () => {
    const hook = mount(ME, row("pending", { timekeeperMode: false }));
    act(() => hook.result.current.exitCancelled("They left."));
    expect(sent("match_abandoned")).toEqual([
      { match_id: "M1", mode: "self_run", role: "challenger", stage: "before_start", reason: "cancelled" },
    ]);
  });

  it("match_abandoned: the timekeeper who lost the seat sends lost_seat", () => {
    mockTk.lostAccess = true;
    mockTk.seatEndReason = "camera_denied";
    mount(TK, row("pending"));
    expect(sent("match_abandoned")).toEqual([
      { match_id: "M1", mode: "timekeeper", role: "timekeeper", stage: "before_start", reason: "lost_seat" },
    ]);
  });

  it("match_started: the step leaving the face-off for live (the timer_started path) sends it once", () => {
    const hook = mount(ME, row("pending", { timekeeperMode: false }));
    expect(hook.result.current.step).toBe("weight");
    setStep(hook, "ready");
    expect(sent("match_started")).toEqual([]);
    setStep(hook, "live");
    expect(sent("match_started")).toEqual([{ match_id: "M1", mode: "self_run", role: "challenger", challenge_id: null }]);
    setStep(hook, "end");
    expect(sent("match_started")).toHaveLength(1);
    // Nothing else for a match that simply goes on.
    expect(mockSent.map(([e]) => e)).toEqual(["match_started"]);
  });

  it("match_started: a timekeeper-mode athlete moved from ready to live by a snapshot", () => {
    const hook = mount(OPP, row("pending"));
    expect(hook.result.current.step).toBe("ready");
    snapshot(row("in_progress"));
    expect(hook.result.current.step).toBe("live");
    expect(sent("match_started")).toEqual([{ match_id: "M1", mode: "timekeeper", role: "opponent", challenge_id: null }]);
  });

  it("match_started: a mount straight on live (a resume) is not a start", () => {
    const hook = mount(ME, row("in_progress", { timekeeperMode: false }));
    expect(hook.result.current.step).toBe("live");
    setStep(hook, "end");
    expect(sent("match_started")).toEqual([]);
  });

  it("match_abandoned: nothing for a match already cancelled or voided when it was opened", () => {
    const cancelled = mount(ME, row("cancelled", { timekeeperMode: false }));
    snapshot(row("cancelled", { timekeeperMode: false }));
    act(() => cancelled.result.current.exitCancelled());
    cancelled.unmount();
    const voided = mount(ME, row("voided", { timekeeperMode: false }));
    snapshot(row("voided", { timekeeperMode: false }), [ME, OPP]);
    voided.unmount();
    expect(sent("match_abandoned")).toEqual([]);
  });

  it("a weight-dispute no contest (ready to summary) is match_abandoned weight_dispute before the start, never started or completed", () => {
    const cases: [string, RowOpts, string][] = [
      [ME, { timekeeperMode: false, ownWeightOnly: true }, "self_run"],
      [OPP, {}, "timekeeper"],
    ];
    for (const [viewer, o, mode] of cases) {
      mockSent.length = 0;
      mockOnceKeys.clear();
      const hook = mount(viewer, row("pending", o));
      expect(hook.result.current.step).toBe("ready");
      snapshot(row("cancelled", { ...o, cancelReason: "weight_dispute" }));
      expect(hook.result.current.step).toBe("summary");
      // The match in hand catches up (applyMatch is a no-op here); still nothing more.
      hook.rerender({ m: row("cancelled", { ...o, cancelReason: "weight_dispute" }) });
      expect(sent("match_abandoned")).toEqual([
        { match_id: "M1", mode, role: viewer === ME ? "challenger" : "opponent", stage: "before_start", reason: "weight_dispute" },
      ]);
      expect(sent("match_started")).toEqual([]);
      expect(sent("match_completed")).toEqual([]);
      hook.unmount();
    }
  });

  it("a normal match (ready, live, summary) still sends match_started and match_completed, and no match_abandoned", () => {
    const hook = mount(OPP, row("pending"));
    expect(hook.result.current.step).toBe("ready");
    snapshot(row("in_progress"));
    expect(hook.result.current.step).toBe("live");
    snapshot(row("completed"), [ME, OPP]);
    expect(hook.result.current.step).toBe("summary");
    expect(sent("match_started")).toEqual([{ match_id: "M1", mode: "timekeeper", role: "opponent", challenge_id: null }]);
    expect(sent("match_completed")).toEqual([{ match_id: "M1", mode: "timekeeper", role: "opponent" }]);
    expect(sent("match_abandoned")).toEqual([]);
  });
});
