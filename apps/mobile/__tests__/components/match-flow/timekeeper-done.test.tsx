/**
 * The timekeeper's done screen (board P-TKS-07 frames 7, 8, 8b, 9; ACCEPTANCE
 * F07.7-a to F07.7-f, F07.8-a to F07.8-c, F07.8b-a to F07.8b-c, F07.9-a,
 * F07.x-a, X-10; plan 5.4 "Timekeeper-to-athlete step"): the matchup (TK-H2),
 * "Result recorded. Thanks for timing." (TKS-320) with the thanks rise, the
 * recorded result (no tap marks), "You can fix it until {time}." beside Edit
 * result (TKS-322, TK-ED1), the film (KEEP ELO RATED OPEN, the still-uploading
 * confirm, YOUR FILM IS UP with TIMED and Go live, the background variant),
 * and Done (TK-R4) to Home through `exitMatchTo`. Every string is compared
 * against its deck id, never retyped.
 */
import * as React from "react";
import * as fs from "fs";
import * as path from "path";
import { act, fireEvent, render, renderHook, within } from "@testing-library/react-native";
import { StyleSheet, type StyleProp, type TextStyle } from "react-native";
import type { MatchDetails } from "@jits/shared/api/queries";
import type { TimekeeperMatchState } from "@jits/shared/api/timekeeper";

jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
// The wizard's recorder (review r1 m-3): idle unless a test says it is still finishing the clip.
let mockRecorderState = "idle";
jest.mock("@/components/match-flow/match-recorder-context", () => ({ useMatchRecorder: () => ({ state: mockRecorderState }) }));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textTertiary: "#8D929D", textOnAccent: "#0D0F14", textPrimary: "#fff" }),
  useResolvedColorScheme: () => "dark",
}));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${p}` })) });
});
const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ dismissTo: mockDismissTo }) }));
const mockReconcile = jest.fn();
const mockMarkExiting = jest.fn();
const mockSync: { onMatchDisputed?: (athleteId: string) => void } = {};
jest.mock("@/lib/match-flow/match-sync-context", () => ({
  SEND_GRACE_MS: 1_500,
  useMatchSyncContext: () => ({ reconcileNow: mockReconcile, markExiting: mockMarkExiting }),
  useStepMatchSync: (p: { onMatchDisputed?: (id: string) => void }) => {
    mockSync.onMatchDisputed = p.onMatchDisputed;
    return {};
  },
}));
jest.mock("@/components/match-flow/match-upload-line", () => {
  const RN = require("react-native");
  const R = require("react");
  return { MatchUploadLine: () => R.createElement(RN.View, { testID: "match-upload-line" }) };
});
const mockUpload: { entry: { status: string; progress: number | null } | null } = { entry: null };
jest.mock("@/lib/video/match-upload-store", () => ({ useMatchUpload: () => mockUpload.entry }));
const mockBackground = { on: false };
jest.mock("@/lib/video/upload-capabilities", () => ({ isBackgroundUploadSupported: () => mockBackground.on }));
const mockStats = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  editMatchResult: jest.fn(),
  getMyTimekeepingStats: (...a: unknown[]) => mockStats(...a),
  ratedWeightOf: jest.requireActual("@jits/shared/api/timekeeper").ratedWeightOf,
}));
const mockIntent = { live: false, seq: 0, decided: false, explicit: false };
const mockGoLive = jest.fn(() => Promise.resolve(true));
/** The in-match bit and its listeners (`useArenaMatchScreen`): the match screen is mounted until a case says it left. */
const mockArenaMatch = { inMatch: true, listeners: new Set<() => void>() };
function leaveMatchScreen() {
  mockArenaMatch.inMatch = false;
  for (const l of [...mockArenaMatch.listeners]) l();
}
jest.mock("@/lib/arena/arena-store", () => ({
  useLiveIntent: () => mockIntent,
  useMatchExitCount: () => 0,
  isInArenaMatch: () => mockArenaMatch.inMatch,
  subscribeArenaMatch: (l: () => void) => {
    mockArenaMatch.listeners.add(l);
    return () => mockArenaMatch.listeners.delete(l);
  },
  arenaActions: { goLive: () => mockGoLive() },
}));
// The rise is the verdict's `RiseIn` (its own Reduce Motion state); the probe shows whether this screen asks it to play.
jest.mock("@/components/match-flow/verdict/celebration", () => {
  const RN = require("react-native");
  const R = require("react");
  return {
    RiseIn: ({ children, play }: { children: React.ReactNode; play: boolean }) =>
      R.createElement(RN.View, { testID: play ? "thanks-rise-play" : "thanks-rise-still" }, children),
  };
});

import { TimekeeperDone, doneResultView, useThanksRise, __resetThanksRiseForTests } from "@/components/match-flow/steps/timekeeper-done";
import { editEntryFor, type EditEntryInput } from "@/components/match-flow/steps/result-edit-entry";
import { Button } from "@/components/ui/elo-system/button";
import { MatchFlowProvider } from "@/lib/match-flow/match-flow-context";
import { deriveMatchRoles } from "@/lib/match-flow/match-roles";
import { readMatchExtras } from "@/lib/match-flow/match-extras";
import { matchSnapshot, planReconcile } from "@/lib/match-flow/reconcile";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";
import { SHIPPED_COPY, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { paletteFor } from "@/lib/theme/palette";
import { formatLocalTime } from "@/lib/video/film-status";
import { COMPACT_COPY } from "@/lib/video/video-status-copy";
import { TK_STATE_ADDITIONS } from "../../support/timekeeper-state-additions";
import { __resetServerClockForTests, noteServerTime } from "@/lib/arena/incoming-challenges";

/** The DISPUTED tag is an attention state: amber, never the plate's default text2. */
const DARK = paletteFor("dark");
const colorOf = (node: { props: { style: StyleProp<TextStyle> } }) => StyleSheet.flatten(node.props.style)?.color;

const NOW = Date.parse("2026-10-20T12:10:00Z");
const iso = (offsetMs: number) => new Date(NOW + offsetMs).toISOString();
const CLOSES = iso(25 * 60_000);
const UNTIL = formatLocalTime(Date.parse(CLOSES), NOW);
const PAIR = { a: "M. Reyes", b: "D. Okafor" };

const participant = (id: string, name: string, outcome: string | null) => ({
  athlete_id: id,
  display_name: name,
  current_elo: 1500,
  current_weight: 170,
  profile_photo_url: null,
  role: "competitor",
  outcome,
  elo_before: 1500,
  elo_after: outcome === "win" ? 1514 : 1486,
  elo_delta: outcome === "win" ? 14 : -14,
  weight_division_gap: 0,
});

/** A completed timekeeper-mode match, as `get_match_details` reads it for the timekeeper; OP is listed first, CH challenged. */
function matchOf(overrides: Record<string, unknown> = {}): MatchDetails {
  return {
    id: "M1",
    challenge_id: "C1",
    session_id: null,
    match_type: "ranked",
    duration_seconds: 300,
    status: "completed",
    result: "submission",
    started_at: "2026-10-20T12:00:00Z",
    completed_at: "2026-10-20T12:05:00Z",
    paused_at: null,
    total_paused_duration: 0,
    timekeeper_id: "tk",
    participants: [participant("op", "Dayo Okafor", "loss"), participant("ch", "Marco Reyes", "win")],
    requires_timekeeper: true,
    tk_weight_check_required: true,
    challenger_id: "ch",
    ended_at: "2026-10-20T12:04:30Z",
    final_elapsed_s: 228,
    result_edit_count: 0,
    result_recorded_by_admin: false,
    timekeeper: { id: "tk", display_name: "Jamal Cruz", profile_photo_url: null },
    winner_id: "ch",
    submission_type_code: "armbar",
    submission_name: "Armbar",
    finish_time_seconds: 95,
    ...overrides,
  } as unknown as MatchDetails;
}

function tkStateOf(overrides: Partial<TimekeeperMatchState> = {}): TimekeeperMatchState {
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
    editOpen: true,
    editClosesAt: CLOSES,
    startBlockers: [],
    ...overrides,
  };
}

function screenFor(match: MatchDetails, tkState: TimekeeperMatchState | null, confirmedAthleteIds: string[] = []) {
  const roles = deriveMatchRoles(match, "tk")!;
  return (
    <MatchFlowProvider match={match} roles={roles} tkState={tkState}>
      <TimekeeperDone
        matchId="M1"
        exitHref="/"
        durationSeconds={300}
        submissionTypes={[]}
        confirmedAthleteIds={confirmedAthleteIds}
        resultData={null}
        extras={readMatchExtras(match)}
      />
    </MatchFlowProvider>
  );
}

const uploading = (progress: number | null) => ({ status: "uploading", progress });
/** The button's variant: "primary" is the Signal Red fill (the elo-system Button's default). */
function variantOf(s: ReturnType<typeof render>, testID: string): string {
  const button = s.UNSAFE_getAllByType(Button).find((b) => b.props.testID === testID);
  if (!button) throw new Error(`no button ${testID}`);
  return button.props.variant ?? "primary";
}

beforeEach(() => {
  mockRecorderState = "idle";
  jest.clearAllMocks();
  mockUpload.entry = null;
  mockBackground.on = false;
  mockSync.onMatchDisputed = undefined;
  Object.assign(mockIntent, { live: false, seq: 0, decided: false, explicit: false });
  mockArenaMatch.inMatch = true;
  mockArenaMatch.listeners.clear();
  // Unread unless a case resolves it (frame 8b's cases do).
  mockStats.mockReturnValue(new Promise(() => {}));
  __resetThanksRiseForTests();
  jest.useFakeTimers({ now: NOW });
});
afterEach(() => jest.useRealTimers());

describe("frame 7: KEEP ELO RATED OPEN (today's binary)", () => {
  it("F07.7-a, F07.7-b, F07.7-c: the matchup, the thanks, the winner block, You can fix it until with Edit result", () => {
    mockUpload.entry = uploading(0.64);
    const s = render(screenFor(matchOf(), tkStateOf()));
    s.getByText(C["TK-H2"](PAIR));
    expect(s.getByTestId("timekeeper-done-title")).toHaveTextContent(C["TKS-320"]);
    s.getByText(SHIPPED_COPY.winner);
    s.getByText(SHIPPED_COPY.won(PAIR.a));
    expect(s.getByTestId("result-how-it-ended")).toHaveTextContent("Armbar");
    expect(s.getByTestId("result-match-length")).toHaveTextContent("01:35");
    expect(s.getByTestId("result-edit-until")).toHaveTextContent(C["TKS-322"]({ time: UNTIL }));
    expect(s.getByTestId("result-edit-open")).toHaveTextContent(C["TK-ED1"]);
  });

  it("F07.7-a: the shipped TK-R2 and TK-R3 are gone, and so are the confirm progress rows (D-8)", () => {
    const s = render(screenFor(matchOf(), tkStateOf(), ["op"]));
    // The retired ids' words (TK-R2 and TK-R3 left in the F-final cleanup).
    expect(s.queryByText("Result recorded")).toBeNull();
    expect(s.queryByText(`${PAIR.a} and ${PAIR.b} confirm it next. Your rating isn't affected.`)).toBeNull();
    expect(s.queryByText(SHIPPED_COPY.waiting)).toBeNull();
    expect(s.queryByText(SHIPPED_COPY.athleteConfirmed("D. OKAFOR"))).toBeNull();
    expect(s.queryByTestId(/timekeeper-done-athlete-/)).toBeNull();
  });

  it("F07.7-d, F07.7-e: the plate KEEP ELO RATED OPEN · {pct}% with its track and TKS-325", () => {
    mockUpload.entry = uploading(0.64);
    const s = render(screenFor(matchOf(), tkStateOf()));
    const plate = s.getByTestId("timekeeper-done-keep-open");
    within(plate).getByText(C["TKS-324"]({ pct: "64" }));
    within(plate).getByText(C["TKS-325"]);
    expect(plate.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 64 });
    expect(StyleSheet.flatten(s.getByTestId("timekeeper-done-upload-track").props.style).width).toBe("64%");
    // The shipped keep-open sentence is the plate's job now.
    expect(s.queryByText("Keep ELO RATED open until your film uploads.")).toBeNull();
  });

  it("F07.7-d: before the first byte lands the plate reads 0", () => {
    mockUpload.entry = uploading(null);
    const s = render(screenFor(matchOf(), tkStateOf()));
    within(s.getByTestId("timekeeper-done-keep-open")).getByText(C["TKS-324"]({ pct: "0" }));
  });

  it("F07.7-f: Done (TK-R4) is a secondary while the film uploads: no red primary on the screen", () => {
    mockUpload.entry = uploading(0.64);
    const s = render(screenFor(matchOf(), tkStateOf()));
    expect(s.getByTestId("timekeeper-done-exit")).toHaveTextContent(C["TK-R4"]);
    expect(variantOf(s, "timekeeper-done-exit")).not.toBe("primary");
  });

  it("F07.7-f negative: with no film on its way, Done is the one primary and leaves at once", () => {
    const s = render(screenFor(matchOf(), tkStateOf()));
    expect(variantOf(s, "timekeeper-done-exit")).toBe("primary");
    fireEvent.press(s.getByTestId("timekeeper-done-exit"));
    expect(mockDismissTo).toHaveBeenCalledWith("/");
    expect(s.queryByTestId("timekeeper-done-still-uploading")).toBeNull();
  });

  it("X-02, X-10: no rating anywhere, and no tap marks on a submission (the timekeeper is not the winner)", () => {
    const s = render(screenFor(matchOf(), tkStateOf()));
    expect(s.queryByText(/YOU (WON|LOST)/)).toBeNull();
    expect(s.queryByText(/1514|1486|\b14\b/)).toBeNull();
    expect(s.queryByTestId("verdict-tap-marks")).toBeNull();
  });

  it("an edit's result shows from the match in hand, not this phone's first copy", () => {
    const edited = matchOf({
      result: "draw",
      result_edit_count: 1,
      winner_id: null,
      submission_name: null,
      submission_type_code: null,
      finish_time_seconds: null,
      participants: [participant("op", "Dayo Okafor", "draw"), participant("ch", "Marco Reyes", "draw")],
    });
    const s = render(screenFor(edited, tkStateOf()));
    s.getByText(SHIPPED_COPY.draw);
    expect(s.getByTestId("result-how-it-ended")).toHaveTextContent(SHIPPED_COPY.drawValue);
    // A draw's length is the final clock.
    expect(s.getByTestId("result-match-length")).toHaveTextContent("03:48");
  });
});

describe("the thanks rise (F07.7-a, a registered Moment)", () => {
  it("plays once when the result was just recorded", () => {
    const fresh = matchOf({ completed_at: iso(-20_000) });
    const s = render(screenFor(fresh, tkStateOf()));
    s.getByTestId("thanks-rise-play");
    // A remount (an edit's re-read, the wizard re-entering summary) never plays it again.
    s.unmount();
    const again = render(screenFor(fresh, tkStateOf()));
    again.getByTestId("thanks-rise-still");
  });

  it("negative: reopening the done screen later (an old completion) shows the heading still", () => {
    const s = render(screenFor(matchOf({ completed_at: iso(-5 * 60_000) }), tkStateOf()));
    s.getByTestId("thanks-rise-still");
  });

  it("negative: no completion time read yet, no rise yet", () => {
    const s = render(screenFor(matchOf({ completed_at: null }), tkStateOf()));
    s.getByTestId("thanks-rise-still");
  });

  it("m-1: the normal path, mounted before the completion read lands (completed_at null), then a fresh completion arrives: it plays, once", () => {
    const s = render(screenFor(matchOf({ completed_at: null }), tkStateOf()));
    s.getByTestId("thanks-rise-still");
    const fresh = matchOf({ completed_at: iso(-5_000) });
    s.rerender(screenFor(fresh, tkStateOf()));
    s.getByTestId("thanks-rise-play");
    // A later refetch or an edit's re-read never re-decides.
    s.rerender(screenFor(matchOf({ completed_at: iso(-5_000), result_edit_count: 3 }), tkStateOf()));
    s.getByTestId("thanks-rise-play");
    s.unmount();
    render(screenFor(fresh, tkStateOf())).getByTestId("thanks-rise-still");
  });

  it("m-1 negative: mounted with no completion, then an old completion arrives (a stale cache): no rise", () => {
    const s = render(screenFor(matchOf({ completed_at: null }), tkStateOf()));
    s.rerender(screenFor(matchOf({ completed_at: iso(-5 * 60_000) }), tkStateOf()));
    s.getByTestId("thanks-rise-still");
  });

  it("m-1, the reviewer's probe: useThanksRise(null) then a completion 5 s old turns on", () => {
    const { result, rerender } = renderHook(({ at }: { at: string | null }) => useThanksRise("probe-M1", at), { initialProps: { at: null as string | null } });
    expect(result.current).toBe(false);
    rerender({ at: new Date(Date.now() - 5_000).toISOString() });
    expect(result.current).toBe(true);
  });

  it("goes through the shared RiseIn (lib/motion tokens and its Reduce Motion state), never RN Animated", () => {
    const src = fs
      .readFileSync(path.join(__dirname, "..", "..", "..", "components/match-flow/steps/timekeeper-done.tsx"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:])\/\/.*$/gm, "$1");
    expect(src).toMatch(/import \{ RiseIn \} from "\.\.\/verdict\/celebration"/);
    expect(src).not.toMatch(/\bAnimated\b/);
    expect(src).not.toMatch(/haptics\./);
  });
});

describe("frame 8: Done while the film is still uploading", () => {
  it("F07.8-a, F07.8-b, F07.8-c: Done asks first, naming the real risk", () => {
    mockUpload.entry = uploading(0.64);
    const s = render(screenFor(matchOf(), tkStateOf()));
    fireEvent.press(s.getByTestId("timekeeper-done-exit"));
    expect(mockDismissTo).not.toHaveBeenCalled();
    const sheet = s.getByTestId("timekeeper-done-still-uploading");
    expect(sheet.props.accessibilityLabel).toBe(C["TKS-A073"]);
    within(sheet).getByText(C["TKS-327"]);
    within(sheet).getByText(C["TKS-328"]);
    expect(within(sheet).getByTestId("timekeeper-done-go-home")).toHaveTextContent(C["TKS-329"]);
    expect(within(sheet).getByTestId("timekeeper-done-stay")).toHaveTextContent(C["TKS-330"]);
    // Go to Home is the sheet's primary; Stay here is quiet text.
    expect(variantOf(s, "timekeeper-done-go-home")).toBe("primary");
    expect(variantOf(s, "timekeeper-done-stay")).not.toBe("primary");
  });

  it("F07.8-b: the copy never says leaving stops the upload", () => {
    expect(C["TKS-328"]).toMatch(/keeps going after Done/);
    expect(`${C["TKS-327"]} ${C["TKS-328"]}`).not.toMatch(/\bstop|cancel|lose|lost\b/i);
  });

  it("F07.8-c: Go to Home leaves through exitMatchTo to the screen's exitHref, busy at once", () => {
    mockUpload.entry = uploading(0.64);
    const s = render(screenFor(matchOf(), tkStateOf()));
    fireEvent.press(s.getByTestId("timekeeper-done-exit"));
    fireEvent.press(s.getByTestId("timekeeper-done-go-home"));
    expect(mockDismissTo).toHaveBeenCalledTimes(1);
    expect(mockDismissTo).toHaveBeenCalledWith("/");
    expect(s.getByTestId("timekeeper-done-go-home").props.accessibilityState).toEqual(expect.objectContaining({ busy: true }));
    // A second press while it leaves sends nothing more.
    fireEvent.press(s.getByTestId("timekeeper-done-go-home"));
    expect(mockDismissTo).toHaveBeenCalledTimes(1);
    // An exit the navigator dropped gives the buttons back at the ceiling.
    act(() => {
      jest.advanceTimersByTime(SEND_CEILING_MS);
    });
    expect(s.getByTestId("timekeeper-done-go-home").props.accessibilityState).toEqual(expect.objectContaining({ busy: false }));
  });

  it("F07.8-a negative: the film landing while the sheet is open closes it (it is no longer true)", () => {
    mockUpload.entry = uploading(0.98);
    const s = render(screenFor(matchOf(), tkStateOf()));
    fireEvent.press(s.getByTestId("timekeeper-done-exit"));
    s.getByTestId("timekeeper-done-still-uploading");
    mockUpload.entry = { status: "uploaded", progress: 1 };
    s.rerender(screenFor(matchOf(), tkStateOf()));
    expect(s.queryByTestId("timekeeper-done-still-uploading")).toBeNull();
    expect(variantOf(s, "timekeeper-done-exit")).toBe("primary");
  });

  it("F07.8-c: Stay here closes the sheet and stays", () => {
    mockUpload.entry = uploading(0.64);
    const s = render(screenFor(matchOf(), tkStateOf()));
    fireEvent.press(s.getByTestId("timekeeper-done-exit"));
    fireEvent.press(s.getByTestId("timekeeper-done-stay"));
    expect(s.queryByTestId("timekeeper-done-still-uploading")).toBeNull();
    expect(mockDismissTo).not.toHaveBeenCalled();
    s.getByTestId("timekeeper-done");
  });
});

describe("frame 8b: the film is up", () => {
  beforeEach(() => {
    mockStats.mockResolvedValue({ ok: true, data: { timedMatches: 5 } });
  });

  it("F07.8b-a, F07.8b-b: YOUR FILM IS UP, TKS-334 and TIMED {n} MATCHES once the stat is read", async () => {
    mockUpload.entry = { status: "uploaded", progress: 1 };
    const s = render(screenFor(matchOf(), tkStateOf()));
    const plate = s.getByTestId("timekeeper-done-film-up");
    within(plate).getByText(C["TKS-333"]);
    within(plate).getByText(C["TKS-334"]);
    // Hidden while unread.
    expect(s.queryByTestId("timekeeper-done-timed")).toBeNull();
    await act(async () => {});
    const row = s.getByTestId("timekeeper-done-timed");
    within(row).getByText(C["TKS-331"]);
    within(row).getByText(C["TKS-332"]({ n: "5" }));
    expect(s.queryByTestId("timekeeper-done-keep-open")).toBeNull();
    // Edit result stays (D-10).
    s.getByTestId("result-edit-open");
  });

  it("F07.8b-a negative: TIMED is hidden at 0 and on a failed read", async () => {
    mockUpload.entry = { status: "uploaded", progress: 1 };
    mockStats.mockResolvedValue({ ok: true, data: { timedMatches: 0 } });
    const s = render(screenFor(matchOf(), tkStateOf()));
    await act(async () => {});
    expect(s.queryByTestId("timekeeper-done-timed")).toBeNull();
    mockStats.mockResolvedValue({ ok: false, error: { code: "RPC_MISSING", message: "x" } });
    const t = render(screenFor(matchOf(), tkStateOf()));
    await act(async () => {});
    expect(t.queryByTestId("timekeeper-done-timed")).toBeNull();
  });

  it("F07.8b-a negative: TIMED is not shown while the film is still uploading", async () => {
    mockUpload.entry = uploading(0.5);
    const s = render(screenFor(matchOf(), tkStateOf()));
    await act(async () => {});
    expect(s.queryByTestId("timekeeper-done-timed")).toBeNull();
  });

  it("F07.8b-c: not live going in: TKS-335 and a secondary Go live; Done stays the one primary", async () => {
    mockUpload.entry = { status: "uploaded", progress: 1 };
    const s = render(screenFor(matchOf(), tkStateOf()));
    await act(async () => {});
    s.getByText(C["TKS-335"]);
    expect(s.getByTestId("timekeeper-done-go-live")).toHaveTextContent(C["TKS-114"]);
    expect(variantOf(s, "timekeeper-done-go-live")).not.toBe("primary");
    expect(variantOf(s, "timekeeper-done-exit")).toBe("primary");
  });

  it("F07.8b-c: Go live leaves through exitMatchTo, busy at once, then runs the Arena's go-live once the match screen is gone", async () => {
    mockUpload.entry = { status: "uploaded", progress: 1 };
    const s = render(screenFor(matchOf(), tkStateOf()));
    await act(async () => {});
    fireEvent.press(s.getByTestId("timekeeper-done-go-live"));
    expect(mockDismissTo).toHaveBeenCalledWith("/");
    // Never inside the match: the Arena's driver would drop it there.
    expect(mockGoLive).not.toHaveBeenCalled();
    expect(s.getByTestId("timekeeper-done-go-live").props.accessibilityState).toEqual(expect.objectContaining({ busy: true }));
    fireEvent.press(s.getByTestId("timekeeper-done-go-live"));
    fireEvent.press(s.getByTestId("timekeeper-done-exit"));
    expect(mockDismissTo).toHaveBeenCalledTimes(1);
    s.unmount();
    leaveMatchScreen();
    expect(mockGoLive).toHaveBeenCalledTimes(1);
    // Once only.
    leaveMatchScreen();
    expect(mockGoLive).toHaveBeenCalledTimes(1);
  });

  it("F07.8b-c negative: an exit the navigator dropped chooses nothing; the buttons come back at the ceiling", async () => {
    mockUpload.entry = { status: "uploaded", progress: 1 };
    const s = render(screenFor(matchOf(), tkStateOf()));
    await act(async () => {});
    fireEvent.press(s.getByTestId("timekeeper-done-go-live"));
    act(() => {
      jest.advanceTimersByTime(SEND_CEILING_MS);
    });
    expect(s.getByTestId("timekeeper-done-go-live").props.accessibilityState).toEqual(expect.objectContaining({ busy: false }));
    leaveMatchScreen();
    expect(mockGoLive).not.toHaveBeenCalled();
  });

  it("F07.8b-c negative: live going in (the exit restores live), no Go live and no TKS-335", async () => {
    Object.assign(mockIntent, { live: true, decided: true, seq: 3, explicit: true });
    mockUpload.entry = { status: "uploaded", progress: 1 };
    const s = render(screenFor(matchOf(), tkStateOf()));
    await act(async () => {});
    expect(s.queryByTestId("timekeeper-done-go-live")).toBeNull();
    expect(s.queryByText(C["TKS-335"])).toBeNull();
    fireEvent.press(s.getByTestId("timekeeper-done-exit"));
    expect(mockGoLive).not.toHaveBeenCalled();
    expect(mockDismissTo).toHaveBeenCalledWith("/");
  });

  it("F07.8b-c negative: Go live is never offered before the film is up", async () => {
    mockUpload.entry = uploading(0.99);
    const s = render(screenFor(matchOf(), tkStateOf()));
    await act(async () => {});
    expect(s.queryByTestId("timekeeper-done-go-live")).toBeNull();
    mockUpload.entry = null;
    s.rerender(screenFor(matchOf(), tkStateOf()));
    expect(s.queryByTestId("timekeeper-done-go-live")).toBeNull();
  });

  it("at 100% Done leaves straight away (no confirm)", async () => {
    mockUpload.entry = { status: "uploaded", progress: 1 };
    const s = render(screenFor(matchOf(), tkStateOf()));
    await act(async () => {});
    fireEvent.press(s.getByTestId("timekeeper-done-exit"));
    expect(mockDismissTo).toHaveBeenCalledWith("/");
    expect(s.queryByTestId("timekeeper-done-still-uploading")).toBeNull();
  });
});

describe("frame 9: background upload (after a TestFlight build)", () => {
  it("F07.9-a: capability on: YOUR ANGLE: UPLOADING, {pct}%, TKS-337, and Done is the primary with no confirm", () => {
    mockBackground.on = true;
    mockUpload.entry = uploading(0.64);
    const s = render(screenFor(matchOf(), tkStateOf()));
    const plate = s.getByTestId("timekeeper-done-upload-background");
    within(plate).getByText(COMPACT_COPY.uploading.toUpperCase());
    within(plate).getByText("64%");
    within(plate).getByText(C["TKS-337"]);
    expect(s.queryByText(C["TKS-324"]({ pct: "64" }))).toBeNull();
    expect(variantOf(s, "timekeeper-done-exit")).toBe("primary");
    fireEvent.press(s.getByTestId("timekeeper-done-exit"));
    expect(s.queryByTestId("timekeeper-done-still-uploading")).toBeNull();
    expect(mockDismissTo).toHaveBeenCalledWith("/");
  });

  it("F07.9-a: capability off (today): frame 7's copy", () => {
    mockUpload.entry = uploading(0.64);
    const s = render(screenFor(matchOf(), tkStateOf()));
    expect(s.queryByTestId("timekeeper-done-upload-background")).toBeNull();
    within(s.getByTestId("timekeeper-done-keep-open")).getByText(C["TKS-324"]({ pct: "64" }));
    expect(s.queryByText(C["TKS-337"])).toBeNull();
  });
});

describe("a recording that produced no file (spike open question 3)", () => {
  it("the recorder's pending entry that never moves: no keep-open line, no percent plate, Done leaves at once", () => {
    mockUpload.entry = { status: "pending", progress: null };
    const s = render(screenFor(matchOf(), tkStateOf()));
    expect(s.queryByTestId("timekeeper-done-keep-open")).toBeNull();
    expect(s.queryByText(/KEEP ELO RATED OPEN/)).toBeNull();
    expect(s.queryByText(/\d+%/)).toBeNull();
    expect(s.queryByTestId("match-upload-line")).toBeNull();
    expect(variantOf(s, "timekeeper-done-exit")).toBe("primary");
    fireEvent.press(s.getByTestId("timekeeper-done-exit"));
    expect(s.queryByTestId("timekeeper-done-still-uploading")).toBeNull();
    expect(mockDismissTo).toHaveBeenCalledWith("/");
  });

  it("m-3: a clip the recorder is still finishing (a one-tap Record draw at the buzzer) reads as film coming: the plate at 0%, Done secondary and asking, and Done does not flip when the upload starts", () => {
    mockRecorderState = "stopping";
    mockUpload.entry = { status: "pending", progress: null };
    const s = render(screenFor(matchOf(), tkStateOf()));
    s.getByTestId("timekeeper-done-keep-open");
    expect(s.getByText(C["TKS-324"]({ pct: "0" }))).toBeTruthy();
    expect(variantOf(s, "timekeeper-done-exit")).not.toBe("primary");
    mockRecorderState = "uploading";
    mockUpload.entry = { status: "uploading", progress: 0.1 };
    s.rerender(screenFor(matchOf(), tkStateOf()));
    expect(variantOf(s, "timekeeper-done-exit")).not.toBe("primary");
    fireEvent.press(s.getByTestId("timekeeper-done-exit"));
    s.getByTestId("timekeeper-done-still-uploading");
  });

  it("negative: a paused or failed upload keeps the shipped upload line (Try again)", () => {
    for (const status of ["paused", "error"]) {
      mockUpload.entry = { status, progress: 0.4 };
      const s = render(screenFor(matchOf(), tkStateOf()));
      s.getByTestId("match-upload-line");
      expect(s.queryByTestId("timekeeper-done-keep-open")).toBeNull();
      s.unmount();
    }
  });
});

describe("Edit result (A8, A24, D-10)", () => {
  it("is offered while the window is open", () => {
    const s = render(screenFor(matchOf(), tkStateOf()));
    expect(s.getByTestId("result-edit-open")).toHaveTextContent(C["TK-ED1"]);
    expect(s.queryByTestId("result-edit-closed")).toBeNull();
  });

  it("closes the moment the server's window passes (TK-ED8), before any read says so", () => {
    const s = render(screenFor(matchOf(), tkStateOf({ editClosesAt: iso(60_000) })));
    s.getByTestId("result-edit-open");
    act(() => {
      jest.advanceTimersByTime(61_000);
    });
    expect(s.queryByTestId("result-edit-open")).toBeNull();
    expect(s.queryByTestId("result-edit-until")).toBeNull();
    expect(s.getByTestId("result-edit-closed")).toHaveTextContent(C["TK-ED8"]);
    // The next read (closed, no edit_closes_at any more) agrees.
    s.rerender(screenFor(matchOf(), tkStateOf({ editOpen: false, editClosesAt: null })));
    expect(s.getByTestId("result-edit-closed")).toHaveTextContent(C["TK-ED8"]);
  });

  it("D-8: confirmations no longer close it (TK-ED6 is gone)", () => {
    const s = render(screenFor(matchOf(), tkStateOf(), ["ch", "op"]));
    s.getByTestId("result-edit-open");
    expect(s.queryByText("Editing is closed. Both athletes confirmed.")).toBeNull();
  });

  it("closed by a dispute: DISPUTED, then TK-ED5 once the broadcast names the athlete", () => {
    const s = render(screenFor(matchOf({ status: "disputed" }), tkStateOf({ editOpen: false, editClosesAt: null })));
    expect(s.getByTestId("timekeeper-done-status")).toHaveTextContent(SHIPPED_COPY.disputed);
    expect(colorOf(s.getByTestId("timekeeper-done-status"))).toBe(DARK.amber);
    expect(s.queryByTestId("result-edit-open")).toBeNull();
    expect(s.queryByTestId("result-edit-closed")).toBeNull();
    act(() => mockSync.onMatchDisputed?.("op"));
    expect(mockReconcile).toHaveBeenCalledTimes(1);
    expect(s.getByTestId("result-edit-closed")).toHaveTextContent(C["TK-ED5"]("D. Okafor"));
  });

  it("nothing until the timekeeper-mode state is read", () => {
    const s = render(screenFor(matchOf(), null));
    expect(s.queryByTestId("result-edit-open")).toBeNull();
    expect(s.queryByTestId("result-edit-closed")).toBeNull();
  });

  describe("on the server's clock, not this phone's (holistic review MINOR-3)", () => {
    /** This phone's clock minus the server's: positive runs ahead, negative behind. */
    const phoneAhead = (ms: number) => noteServerTime(iso(-ms), NOW, "roundtrip");
    afterEach(() => __resetServerClockForTests());

    it("a phone 2 minutes behind: Edit result closes at the server's close (TK-ED8), not 2 minutes later", () => {
      phoneAhead(-120_000);
      // One minute left on the server's clock, three on this phone's.
      const s = render(screenFor(matchOf(), tkStateOf({ editClosesAt: iso(120_000 + 60_000) })));
      s.getByTestId("result-edit-open");
      act(() => {
        jest.advanceTimersByTime(61_000);
      });
      expect(s.queryByTestId("result-edit-open")).toBeNull();
      expect(s.getByTestId("result-edit-closed")).toHaveTextContent(C["TK-ED8"]);
    });

    it("a phone 2 minutes ahead: Edit result stays open until the server's close, though this clock is past it", () => {
      phoneAhead(120_000);
      // One minute left on the server's clock; a minute gone already on this phone's.
      const s = render(screenFor(matchOf(), tkStateOf({ editClosesAt: iso(-120_000 + 60_000) })));
      s.getByTestId("result-edit-open");
      expect(s.queryByTestId("result-edit-closed")).toBeNull();
      act(() => {
        jest.advanceTimersByTime(61_000);
      });
      expect(s.queryByTestId("result-edit-open")).toBeNull();
      expect(s.getByTestId("result-edit-closed")).toHaveTextContent(C["TK-ED8"]);
    });
  });
});

describe("PM-TKS-5, PM-TKS-60 (F07.x-a): no voided or admin-recorded variant", () => {
  it("voided: the done screen leaves at once through the shipped no-contest exit with TK-NC4, once", () => {
    const voided = matchOf({ status: "voided" });
    const roles = deriveMatchRoles(voided, "tk")!;
    // The reconciler keeps the timekeeper on summary on a void (reconcile.ts timekeeperTargetFor), so the screen leaves itself.
    expect(planReconcile({ current: "summary", snapshot: matchSnapshot(voided, null, 0), roles })).toEqual({ type: "none" });
    const { toast } = jest.requireMock("@/components/ui/toast") as { toast: { info: jest.Mock } };
    const s = render(screenFor(voided, tkStateOf()));
    const nc4 = C["TK-NC4"]({ a: roles.athletes[0].shortName, b: roles.athletes[1].shortName });
    expect(toast.info).toHaveBeenCalledTimes(1);
    expect(toast.info).toHaveBeenCalledWith({ text1: nc4.title, description: nc4.description });
    expect(mockMarkExiting).toHaveBeenCalledTimes(1);
    expect(mockDismissTo).toHaveBeenCalledTimes(1);
    expect(mockDismissTo).toHaveBeenCalledWith("/");
    // No voided variant: no edit and no new line while it leaves.
    expect(s.queryByTestId("result-edit-open")).toBeNull();
    expect(s.queryByTestId("result-edit-until")).toBeNull();
    s.rerender(screenFor(voided, tkStateOf()));
    expect(mockDismissTo).toHaveBeenCalledTimes(1);
  });

  it("negative: a completed or disputed match does not leave on its own", () => {
    const { toast } = jest.requireMock("@/components/ui/toast") as { toast: { info: jest.Mock } };
    render(screenFor(matchOf(), tkStateOf()));
    render(screenFor(matchOf({ status: "disputed" }), tkStateOf()));
    expect(mockDismissTo).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("voided: an athlete's phone exits through the shipped void exit", () => {
    const voided = matchOf({ status: "voided" });
    const athlete = deriveMatchRoles(voided, "ch")!;
    expect(planReconcile({ current: "summary", snapshot: matchSnapshot(voided, null, 0), roles: athlete })).toEqual({ type: "exit", reason: "voided" });
  });

  it("an admin's record: no Edit result and no closed line (PM19, edit_closed_admin), no new string", () => {
    const s = render(screenFor(matchOf({ result_recorded_by_admin: true }), tkStateOf({ editOpen: false, editClosesAt: null })));
    expect(s.queryByTestId("result-edit-open")).toBeNull();
    expect(s.queryByTestId("result-edit-closed")).toBeNull();
    expect(s.queryByTestId("result-edit-until")).toBeNull();
  });
});

describe("editEntryFor (the server's refusal order)", () => {
  const base: EditEntryInput = {
    canEdit: true,
    status: "completed",
    recordedByAdmin: false,
    editOpen: true,
    closesAt: iso(60_000),
    disputerName: null,
    now: NOW,
  };
  it.each<[string, Partial<EditEntryInput>, ReturnType<typeof editEntryFor>]>([
    ["open, with the server's close time", {}, { kind: "open", closesAt: iso(60_000) }],
    ["a viewer who may not edit (caps.canEditResult false), whatever the state", { canEdit: false }, { kind: "hidden" }],
    ["a viewer who may not edit, on a disputed match", { canEdit: false, status: "disputed", disputerName: "D. Okafor" }, { kind: "hidden" }],
    ["disputed, named", { status: "disputed", disputerName: "D. Okafor" }, { kind: "closed", line: C["TK-ED5"]("D. Okafor") }],
    ["disputed, not named yet", { status: "disputed" }, { kind: "closed", line: null }],
    ["a dispute wins over the window", { status: "disputed", disputerName: "D. Okafor", now: NOW + 120_000 }, { kind: "closed", line: C["TK-ED5"]("D. Okafor") }],
    ["not a completed result (voided)", { status: "voided" }, { kind: "hidden" }],
    ["still in progress", { status: "in_progress" }, { kind: "hidden" }],
    ["an admin's record", { recordedByAdmin: true }, { kind: "hidden" }],
    ["the state not read yet", { editOpen: null }, { kind: "hidden" }],
    ["the window passed", { now: NOW + 61_000 }, { kind: "closed", line: C["TK-ED8"] }],
    ["closed with no reason in sight", { editOpen: false, closesAt: null }, { kind: "closed", line: C["TK-ED8"] }],
    ["closed inside a window still running, its reason not read yet: no line, never the window's", { editOpen: false }, { kind: "closed", line: null }],
    ["open with no close time known", { closesAt: null }, { kind: "open", closesAt: null }],
    ["open with an unreadable close time", { closesAt: "not a time" }, { kind: "open", closesAt: null }],
  ])("%s", (_name, overrides, expected) => {
    expect(editEntryFor({ ...base, ...overrides })).toEqual(expected);
  });
});

describe("doneResultView", () => {
  const roles = deriveMatchRoles(matchOf(), "tk")!;
  const extras = { submissionName: "Armbar", finishTimeSeconds: 95 };
  it("the match in hand's result first; never the tap marks (X-10)", () => {
    expect(doneResultView(roles, { result: "draw" }, extras, 228, [])).toEqual({
      winnerName: "Marco Reyes",
      isDraw: false,
      submissionName: "Armbar",
      lengthSeconds: 95,
      tap: false,
    });
  });
  it("this phone's copy before the result is read, named from the catalogue", () => {
    const unread = deriveMatchRoles(matchOf({ participants: [participant("op", "Dayo Okafor", null), participant("ch", "Marco Reyes", null)] }), "tk")!;
    const types = [{ code: "armbar", display_name: "Armbar" }] as never[];
    expect(
      doneResultView(unread, { result: "submission", winnerId: "op", submissionCode: "armbar", finishTimeSeconds: 61 }, { submissionName: null, finishTimeSeconds: null }, 228, types),
    ).toEqual({ winnerName: "Dayo Okafor", isDraw: false, submissionName: "Armbar", lengthSeconds: 61, tap: false });
  });
});
