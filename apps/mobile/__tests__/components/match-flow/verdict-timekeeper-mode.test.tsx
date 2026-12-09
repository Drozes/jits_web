/**
 * The athlete verdicts in timekeeper mode (P-TKS-07 frames 4, 5 and 6; D-8,
 * X-07, X-10, PM-TKS-1, Round 3b items 2 and 3). One state-table case per
 * frame, strings by deck id, plus the negative cases:
 *
 * - frame 4 (winner): RESULT RECORDED BY {TK}, YOU WON, VS, the rating, the
 *   shipped Film status plate (verdict variant), the quiet dispute line, the
 *   underlined "Dispute result" link (44 px), Back to Arena the one primary;
 * - frame 5 (loser): the same plus the one ink-3 sentence; no tap marks on a
 *   submission loss (X-10);
 * - frame 6 (challenged and won): CHALLENGED BY {challenger} · DEFENDED;
 * - the plate's multi-angle default and its two helpers, one case per
 *   `isFusionLive` branch;
 * - the payoff on the first view of an old result in timekeeper mode only,
 *   with the shipped freshness rule kept for a two-athlete match (X-07);
 * - the dispute link opens the shipped form; a sent dispute turns DISPUTED.
 */
import * as React from "react";
import { act, fireEvent, render, renderHook, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  const stub = () => R.createElement(RN.View, { testID: "icon" });
  return new Proxy({}, { get: (_t: Record<string, unknown>, prop: string) => (prop === "__esModule" ? true : stub) });
});
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textPrimary: "#E8EDF2", textSecondary: "#9AA3AD", textTertiary: "#6B7480", stateNegative: "#EC6A74" }),
  useResolvedColorScheme: () => "dark",
}));
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
// The 390 by 844 window (iPhone 13 and 14) for every case in this suite (F07.4-h).
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  return { Image: () => R.createElement(RN.View, { testID: "still-image" }) };
});
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("@/lib/video/use-film-status", () => require("../../support/film-status-mock").unavailableFilmStatusModule());
jest.mock("@jits/shared/hooks/use-match-videos-realtime", () => ({ useMatchVideosRealtime: () => ({ subscribed: true }) }));

const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ dismissTo: mockDismissTo, push: jest.fn(), back: jest.fn() }) }));
const mockReconcileNow = jest.fn();
jest.mock("@/lib/match-flow/match-sync-context", () => ({
  useMatchSyncContext: () => ({ reconcileNow: mockReconcileNow }),
  useStepMatchSync: () => ({}),
}));
jest.mock("@/components/ui/toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockDetailView = jest.fn();
const mockLockSeconds = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({
  getMatchDetailView: (...a: unknown[]) => mockDetailView(...a),
  getMatchResultLockSeconds: (...a: unknown[]) => mockLockSeconds(...a),
}));
const mockRankChange = jest.fn();
jest.mock("@jits/shared/api/match-rank-change", () => ({ getMatchRankChange: (...a: unknown[]) => mockRankChange(...a) }));
jest.mock("@jits/shared/api/highlight-share", () => ({
  getHighlightFlags: () => Promise.resolve({ ok: true, data: { clipsEnabled: false, shareEnabled: false } }),
}));
const mockDispute = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({ disputeMatchResult: (...a: unknown[]) => mockDispute(...a) }));

import type { MatchDetails } from "@jits/shared/api/queries";
import { VerdictStep } from "@/components/match-flow/verdict/verdict-step";
import { DISPUTE_LINK_HIT, verdictKicker } from "@/components/match-flow/verdict/verdict-timekeeper-mode";
import { MatchFlowProvider } from "@/lib/match-flow/match-flow-context";
import { deriveMatchRoles } from "@/lib/match-flow/match-roles";
import { disputeLineParts } from "@/lib/match-flow/match-extras";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { ARENA_EXIT_LABEL, ARENA_HREF } from "@/lib/arena/constants";
import { __resetFreshForTests, __resetPlayedMomentsForTests } from "@/components/ui/elo-system/play-once";
import { __resetHeaderEloForTests } from "@/lib/rating/header-elo";
import { PHASE_COPY } from "@/lib/video/video-status-copy";
import { usePalette } from "@/lib/theme/palette";
import { keepOpenCopy } from "@/lib/video/upload-copy";
import { deriveFilmStatus } from "@/lib/video/film-status";
import { setMockFilmStatus } from "../../support/film-status-mock";
import { angle, fusion, ME, NOW, statusFixture } from "../../support/match-video-status-fixture";

const OPP = "opp";
const TK = "tk";
const HIDDEN = { kind: "hidden", message: null, truncation: null, progress: null } as const;

const participant = (id: string, name: string) => ({
  athlete_id: id,
  display_name: name,
  current_elo: 1500,
  current_weight: null,
  profile_photo_url: null,
  role: "competitor",
  outcome: null,
  elo_before: null,
  elo_after: null,
  elo_delta: null,
  weight_division_gap: null,
});

/** A completed timekeeper-mode match (the board's names: M. Reyes, D. Okafor, timed by J. Cruz). */
function tkMatch(over: Record<string, unknown> = {}): MatchDetails {
  return {
    id: "M1",
    status: "completed",
    requires_timekeeper: true,
    challenger_id: ME,
    timekeeper_id: TK,
    timekeeper: { id: TK, display_name: "Jo Cruz" },
    result_edit_count: 0,
    participants: [participant(ME, "Maria Reyes"), participant(OPP, "Dan Okafor")],
    dispute_locks_at: new Date(Date.now() + 23 * 3_600_000).toISOString(),
    completed_at: new Date(Date.now() - 3_600_000).toISOString(),
    ...over,
  } as unknown as MatchDetails;
}

type Props = React.ComponentProps<typeof VerdictStep>;

function renderTk(opts: { props?: Partial<Props>; match?: Record<string, unknown>; viewer?: string } = {}) {
  const match = tkMatch(opts.match);
  const viewer = opts.viewer ?? ME;
  const roles = deriveMatchRoles(match, viewer)!;
  const me = viewer === ME ? { athleteId: ME, displayName: "Maria Reyes" } : { athleteId: OPP, displayName: "Dan Okafor" };
  const opponent = viewer === ME ? { athleteId: OPP, displayName: "Dan Okafor" } : { athleteId: ME, displayName: "Maria Reyes" };
  const props: Props = {
    matchId: "M1",
    exitHref: ARENA_HREF,
    exitLabel: ARENA_EXIT_LABEL,
    matchStatus: "completed",
    outcome: "win",
    me: { ...me, eloBefore: 1512, eloAfter: 1526, eloDelta: 14, weightDivisionGap: 0 },
    opponent,
    submissionName: "Rear Naked Choke",
    finishTimeSeconds: 252,
    resultType: "submission",
    upload: HIDDEN,
    uploadedVideoId: null,
    completedAt: (match as unknown as { completed_at: string }).completed_at,
    payoffRule: "first_view",
    ...opts.props,
  };
  return render(
    <MatchFlowProvider match={match} roles={roles}>
      <VerdictStep {...props} />
    </MatchFlowProvider>,
  );
}

const LOSER: Partial<Props> = {
  outcome: "loss",
  me: { athleteId: ME, displayName: "Maria Reyes", eloBefore: 1490, eloAfter: 1478, eloDelta: -12, weightDivisionGap: 0 },
};

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

/** Every testID in render order (the tree, depth first). */
function order(s: ReturnType<typeof render>, ids: string[]): string[] {
  const seen: string[] = [];
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(walk);
    const n = node as { props?: { testID?: string }; children?: unknown[] };
    const id = n.props?.testID;
    if (id && ids.includes(id) && !seen.includes(id)) seen.push(id);
    (n.children ?? []).forEach(walk);
  };
  walk(s.toJSON());
  return seen;
}

/** The plate's multi-angle default: my angle, the opponent's and the timekeeper's, all coming in. */
function threeAngles(fusionLive: boolean) {
  const status = statusFixture({
    angles_expected: 3,
    angles_pending: 3,
    angles: [angle("me", "uploading", { progress_pct: 42 }), angle("opp", "uploading", { progress_pct: 57 }), angle("tk", "uploading", { progress_pct: 64 })],
    ...(fusionLive ? { wait_extended: false } : {}),
  });
  const view = deriveFilmStatus({
    status,
    viewerId: ME,
    local: { status: "uploading", progress: 0.42, terminal: false, message: null, discardable: false },
    nowMs: NOW,
    clockOffsetMs: 0,
  });
  return { status, view };
}

/** The themed inks the verdict draws with (ink-2, ink-3). */
const ink = () => renderHook(() => usePalette()).result.current;

beforeEach(() => {
  jest.clearAllMocks();
  __resetPlayedMomentsForTests();
  __resetFreshForTests();
  __resetHeaderEloForTests();
  setMockFilmStatus(null);
  mockDetailView.mockResolvedValue({ ok: true, data: { videos: [] } });
  mockRankChange.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "missing" } });
  mockLockSeconds.mockResolvedValue(86_400);
});

describe("frame 4: the winner (F07.4-a to F07.4-g)", () => {
  it("RESULT RECORDED BY {TK}, YOU WON, the finish, VS, the rating, the dispute group and Back to Arena, in the board's order", async () => {
    setMockFilmStatus(threeAngles(true));
    const s = renderTk();
    await flush();
    expect(s.getByTestId("verdict-kicker")).toHaveTextContent(TIMEKEEPER_COPY["TK-R5"]("J. Cruz"));
    expect(s.getByTestId("summary-verdict")).toHaveTextContent("YOU WON");
    expect(s.getByTestId("verdict-how")).toHaveTextContent("by Rear Naked Choke · 04:12");
    expect(s.getByTestId("verdict-vs-left-name")).toHaveTextContent("M. Reyes");
    expect(s.getByTestId("verdict-vs-right-name")).toHaveTextContent("D. Okafor");
    expect(s.getByTestId("verdict-vs-your-side")).toBeTruthy();
    expect(s.getByTestId("verdict-rating-card").props.accessibilityLabel).toBe("Rating 1526, up 14");
    expect(s.getByTestId("verdict-film")).toBeTruthy();
    const parts = disputeLineParts((tkMatch() as unknown as { dispute_locks_at: string }).dispute_locks_at)!;
    expect(s.getByTestId("verdict-dispute-line")).toHaveTextContent(TIMEKEEPER_COPY["TKS-313"](parts));
    expect(s.getByTestId("verdict-dispute-link")).toHaveTextContent("Dispute result");
    expect(s.getByTestId("summary-exit")).toHaveTextContent(ARENA_EXIT_LABEL);
    expect(order(s, ["verdict-kicker", "summary-verdict", "verdict-vs", "verdict-rating-card", "verdict-film", "verdict-dispute-line", "verdict-dispute-link", "summary-exit"])).toEqual([
      "verdict-kicker",
      "summary-verdict",
      "verdict-vs",
      "verdict-rating-card",
      "verdict-film",
      "verdict-dispute-line",
      "verdict-dispute-link",
      "summary-exit",
    ]);
  });

  it("the winner keeps the tap marks beside the rating (X-10) and no loser sentence", async () => {
    const s = renderTk();
    await flush();
    expect(s.getByTestId("verdict-tap-marks", { includeHiddenElements: true })).toBeTruthy();
    expect(s.queryByTestId("verdict-loser-line")).toBeNull();
  });

  it("the dispute line is ink-3 mono at normal weight; the link is an underlined ink-2 text link with a 44 px hit area, never a button", async () => {
    const s = renderTk();
    await flush();
    const line = s.getByTestId("verdict-dispute-line");
    expect(line.props.className).toBe("font-mono");
    expect(StyleSheet.flatten(line.props.style).color).toBe(ink().text3);
    const link = s.getByTestId("verdict-dispute-link");
    expect(link.props.accessibilityRole).toBe("link");
    const box = StyleSheet.flatten(link.props.style);
    expect(box.minHeight).toBe(DISPUTE_LINK_HIT);
    expect(DISPUTE_LINK_HIT).toBe(44);
    expect(box.backgroundColor).toBeUndefined();
    const text = within(link).getByText("Dispute result");
    expect(text.props.className).toBe("font-body");
    expect(StyleSheet.flatten(text.props.style).textDecorationLine).toBe("underline");
    expect(StyleSheet.flatten(text.props.style).color).toBe(ink().text2);
  });

  it("Back to Arena is the one primary: no Watch film, no Share or Invite row, no opening still, no rank strip", async () => {
    mockRankChange.mockResolvedValue({ ok: true, data: { rankBefore: 9, rankAfter: 7, passed: [] } });
    const s = renderTk();
    await flush();
    expect(s.queryByTestId("summary-watch-film")).toBeNull();
    expect(s.queryByTestId("summary-share")).toBeNull();
    expect(s.queryByTestId("summary-invite")).toBeNull();
    expect(s.queryByTestId("verdict-rank-strip")).toBeNull();
    expect(mockRankChange).not.toHaveBeenCalled();
    fireEvent.press(s.getByTestId("summary-exit"));
    expect(mockDismissTo).toHaveBeenCalledWith(ARENA_HREF);
  });

  it("F07.4-h structure at 390 by 844: the column is the window's height, a growing spacer, then the dispute group and Back to Arena last (the fit itself is H's screenshot)", async () => {
    {
      // The worst drawn case: frame 5 (the loser sentence) with the three-angle fusion plate.
      setMockFilmStatus(threeAngles(true));
      const s = renderTk({ props: LOSER });
      await flush();
      const column = s.getByTestId("verdict-timekeeper-mode");
      expect(StyleSheet.flatten(column.props.style).minHeight).toBe(844);
      const kids = (column.children as Array<{ props: { testID?: string } }>).filter((c) => typeof c === "object" && c.props?.testID);
      expect(kids.map((c) => c.props.testID)).toEqual(["verdict-top", "verdict-spacer", "verdict-bottom"]);
      expect(StyleSheet.flatten(s.getByTestId("verdict-spacer").props.style).flexGrow).toBe(1);
      const bottom = s.getByTestId("verdict-bottom").children as Array<{ props: { testID?: string } }>;
      expect(bottom.map((c) => c.props.testID)).toEqual(["verdict-dispute-group", "summary-exit"]);
      expect(within(s.getByTestId("verdict-top")).getByTestId("verdict-film")).toBeTruthy();
    }
  });
});

describe("P-TKS-07 removals in timekeeper mode (deviation 1, review r1 m-4)", () => {
  it("no opening still: even with a signed poster, neither the still nor its fallback plate renders", async () => {
    mockDetailView.mockResolvedValue({
      ok: true,
      data: { videos: [{ id: "v1", poster_url: "https://signed/poster.jpg", playability: "playable" }] },
    });
    const s = renderTk();
    await flush();
    await flush();
    expect(mockDetailView).toHaveBeenCalled();
    expect(s.queryByTestId("verdict-still")).toBeNull();
    expect(s.queryByTestId("verdict-still-fallback")).toBeNull();
    expect(s.queryByTestId("still-image")).toBeNull();
  });

  it("no weight-gap line (TK-WG2) with a division gap of 1", async () => {
    const s = renderTk({ props: { me: { athleteId: ME, displayName: "Maria Reyes", eloBefore: 1512, eloAfter: 1526, eloDelta: 14, weightDivisionGap: 1 } } });
    await flush();
    expect(s.queryByText(TIMEKEEPER_COPY["TK-WG2"](1))).toBeNull();
  });

  it("negative (two-athlete): the same gap and poster keep the line and the still", async () => {
    mockDetailView.mockResolvedValue({
      ok: true,
      data: { videos: [{ id: "v1", poster_url: "https://signed/poster.jpg", playability: "playable" }] },
    });
    const s = render(
      <VerdictStep
        matchId="M3"
        exitHref={ARENA_HREF}
        exitLabel={ARENA_EXIT_LABEL}
        matchStatus="completed"
        outcome="win"
        me={{ athleteId: ME, displayName: "Maria Reyes", eloBefore: 1512, eloAfter: 1526, eloDelta: 14, weightDivisionGap: 1 }}
        opponent={{ athleteId: OPP, displayName: "Dan Okafor" }}
        submissionName="Armbar"
        finishTimeSeconds={100}
        upload={HIDDEN}
        uploadedVideoId={null}
        payoffRule="fresh"
      />,
    );
    await flush();
    await flush();
    expect(s.getByText(TIMEKEEPER_COPY["TK-WG2"](1))).toBeTruthy();
    expect(s.getByTestId("verdict-still")).toBeTruthy();
  });
});

describe("frame 5: the loser (F07.5-a, F07.5-b; X-10)", () => {
  it("YOU LOST, the down delta, the one ink-3 sentence above the link, and no tap marks on a submission loss", async () => {
    const s = renderTk({ props: LOSER });
    await flush();
    expect(s.getByTestId("summary-verdict")).toHaveTextContent("YOU LOST");
    expect(s.getByTestId("summary-elo-delta")).toHaveTextContent("▼ −12");
    expect(s.getByTestId("verdict-loser-line")).toHaveTextContent(TIMEKEEPER_COPY["TKS-317"]);
    expect(StyleSheet.flatten(s.getByTestId("verdict-loser-line").props.style).color).toBe(ink().text3);
    expect(order(s, ["verdict-dispute-line", "verdict-loser-line", "verdict-dispute-link"])).toEqual(["verdict-dispute-line", "verdict-loser-line", "verdict-dispute-link"]);
    expect(s.queryByTestId("verdict-tap-marks", { includeHiddenElements: true })).toBeNull();
    expect(s.queryByTestId("verdict-confetti", { includeHiddenElements: true })).toBeNull();
  });
});

describe("frame 6: challenged and won (F07.6-a)", () => {
  it("the challenged winner reads CHALLENGED BY {challenger} · DEFENDED", async () => {
    const s = renderTk({ viewer: OPP, props: { outcome: "win" } });
    await flush();
    expect(s.getByTestId("verdict-kicker")).toHaveTextContent(TIMEKEEPER_COPY["TKS-318"]({ athleteA: "M. Reyes" }));
  });

  it("negative: the challenger who won, and a challenged athlete who lost, read who recorded it", () => {
    const match = tkMatch();
    const asChallenger = deriveMatchRoles(match, ME)!;
    const asChallenged = deriveMatchRoles(match, OPP)!;
    expect(verdictKicker(asChallenger, true, false)).toBe(TIMEKEEPER_COPY["TK-R5"]("J. Cruz"));
    expect(verdictKicker(asChallenged, false, false)).toBe(TIMEKEEPER_COPY["TK-R5"]("J. Cruz"));
    expect(verdictKicker(asChallenged, true, false)).toBe(TIMEKEEPER_COPY["TKS-318"]({ athleteA: "M. Reyes" }));
    expect(verdictKicker(asChallenger, true, true)).toBe(TIMEKEEPER_COPY["TK-R5b"]);
  });
});

describe("the shipped Film status plate, verdict variant, multi-angle default (F07.4-c, F07.4-d)", () => {
  it("isFusionLive: 'Film is coming in from 3 phones.' with 'Your highlight uses every angle that arrives.'", async () => {
    setMockFilmStatus(threeAngles(true));
    const s = renderTk();
    await flush();
    const plate = s.getByTestId("verdict-film");
    expect(within(plate).getByText(PHASE_COPY.collectingManyLine(3))).toBeTruthy();
    expect(within(plate).getByText(PHASE_COPY.collectingManyHelper)).toBeTruthy();
    expect(within(plate).queryByText(PHASE_COPY.collectingOneHelper)).toBeNull();
  });

  it("not fusion live: the same header with 'Your highlight starts as soon as it's in.'", async () => {
    setMockFilmStatus(threeAngles(false));
    const s = renderTk();
    await flush();
    const plate = s.getByTestId("verdict-film");
    expect(within(plate).getByText(PHASE_COPY.collectingManyLine(3))).toBeTruthy();
    expect(within(plate).getByText(PHASE_COPY.collectingOneHelper)).toBeTruthy();
    expect(within(plate).queryByText(PHASE_COPY.collectingManyHelper)).toBeNull();
  });

  it("my angle uploading carries the keep-open line", async () => {
    setMockFilmStatus(threeAngles(true));
    const s = renderTk();
    await flush();
    expect(within(s.getByTestId("verdict-film")).getByText(keepOpenCopy(false))).toBeTruthy();
  });
});

/**
 * ACCEPTANCE F07.4-e (Round 3b item 3, a board note): this athlete's filming was off, so only the timekeeper's
 * angle is coming. The shipped Film plate shows one row, no keep-open line, "Your film is on its way." and
 * "Your highlight starts as soon as it's in."
 */
describe("filming off: the single-row Film plate (F07.4-e)", () => {
  function timekeeperOnly() {
    const status = statusFixture({ angles_expected: 1, angles_pending: 1, angles: [angle("tk", "uploading", { progress_pct: 64 })] });
    const view = deriveFilmStatus({ status, viewerId: ME, local: null, nowMs: NOW, clockOffsetMs: 0 });
    return { status, view };
  }

  it("one row, the one-angle line and helper, no keep-open line", async () => {
    setMockFilmStatus(timekeeperOnly());
    const s = renderTk();
    await flush();
    const plate = s.getByTestId("verdict-film");
    within(plate).getByText(PHASE_COPY.collectingOneLine);
    within(plate).getByText(PHASE_COPY.collectingOneHelper);
    // One angle row (its role and tag parts carry their own testIDs).
    const rows = within(plate).queryAllByTestId(/^film-row-/).filter((r) => !/^film-row-(role|tag|retry|discard)-/.test(String(r.props.testID)));
    expect(rows).toHaveLength(1);
    expect(within(plate).queryByText(keepOpenCopy(false))).toBeNull();
  });

  it("negative: with my own angle uploading, the keep-open line shows and the line counts the phones", async () => {
    setMockFilmStatus(threeAngles(false));
    const s = renderTk();
    await flush();
    const plate = s.getByTestId("verdict-film");
    within(plate).getByText(keepOpenCopy(false));
    expect(within(plate).queryByText(PHASE_COPY.collectingOneLine)).toBeNull();
  });
});

describe("the dispute window (PM-TKS-1, F07.4-f)", () => {
  it("negative: once the window has closed, the line and the link are gone; Back to Arena stays", async () => {
    const s = renderTk({ match: { dispute_locks_at: new Date(Date.now() - 60_000).toISOString() } });
    await flush();
    expect(s.queryByTestId("verdict-dispute-line")).toBeNull();
    expect(s.queryByTestId("verdict-dispute-link")).toBeNull();
    expect(s.getByTestId("summary-exit")).toBeTruthy();
  });

  it("without dispute_locks_at the lock is completed_at plus the backend window (no 30 min guess)", async () => {
    const completed = Date.now() - 3_600_000;
    const s = renderTk({ match: { dispute_locks_at: null, completed_at: new Date(completed).toISOString() } });
    await flush();
    const parts = disputeLineParts(new Date(completed + 86_400_000).toISOString())!;
    expect(s.getByTestId("verdict-dispute-line")).toHaveTextContent(TIMEKEEPER_COPY["TKS-313"](parts));
  });

  it("the link opens the shipped dispute form; a sent dispute turns the verdict DISPUTED with no dispute group", async () => {
    mockDispute.mockResolvedValue({ ok: true, data: null });
    const s = renderTk();
    await flush();
    fireEvent.press(s.getByTestId("verdict-dispute-link"));
    expect(s.getByTestId("verdict-dispute-form")).toBeTruthy();
    await act(async () => {
      fireEvent.press(s.getByTestId("dispute-submit"));
    });
    await flush();
    expect(mockDispute).toHaveBeenCalledWith({ tag: "client" }, "M1", undefined);
    expect(s.getByTestId("summary-verdict")).toHaveTextContent("DISPUTED");
    expect(s.getByTestId("summary-disputed-note")).toBeTruthy();
    expect(s.queryByTestId("verdict-dispute-link")).toBeNull();
    expect(mockReconcileNow).toHaveBeenCalled();
  });

  it("Back from the form returns to the verdict", async () => {
    const s = renderTk();
    await flush();
    fireEvent.press(s.getByTestId("verdict-dispute-link"));
    fireEvent.press(s.getByTestId("dispute-back"));
    expect(s.getByTestId("verdict-timekeeper-mode")).toBeTruthy();
  });
});

describe("the payoff on first view, timekeeper mode only (X-07, F07.4-i)", () => {
  const old = () => new Date(Date.now() - 12 * 3_600_000).toISOString();

  it("timekeeper mode: an old result plays on its first view, once (a remount is static)", async () => {
    const first = renderTk({ props: { completedAt: old() } });
    await flush();
    expect(first.getByTestId("verdict-confetti", { includeHiddenElements: true })).toBeTruthy();
    first.unmount();
    const again = renderTk({ props: { completedAt: old() } });
    await flush();
    expect(again.queryByTestId("verdict-confetti", { includeHiddenElements: true })).toBeNull();
  });

  it("negative (two-athlete, payoffRule fresh): the same old result stays static, the shipped freshness rule", async () => {
    const s = render(
      <VerdictStep
        matchId="M2"
        exitHref={ARENA_HREF}
        exitLabel={ARENA_EXIT_LABEL}
        matchStatus="completed"
        outcome="win"
        me={{ athleteId: ME, displayName: "Maria Reyes", eloBefore: 1512, eloAfter: 1526, eloDelta: 14, weightDivisionGap: 0 }}
        opponent={{ athleteId: OPP, displayName: "Dan Okafor" }}
        submissionName="Armbar"
        finishTimeSeconds={100}
        upload={HIDDEN}
        uploadedVideoId={null}
        completedAt={old()}
        payoffRule="fresh"
      />,
    );
    await flush();
    expect(s.queryByTestId("verdict-confetti", { includeHiddenElements: true })).toBeNull();
    expect(s.queryByTestId("verdict-timekeeper-mode")).toBeNull();
    expect(s.getByTestId("summary-watch-film")).toBeTruthy();
  });
});

describe("a draw and a dispute in timekeeper mode", () => {
  it("a draw: DRAW in amber, the dispute line and link, no loser sentence", async () => {
    const s = renderTk({ props: { outcome: "draw", resultType: "draw", submissionName: null, me: { athleteId: ME, displayName: "Maria Reyes", eloBefore: 1500, eloAfter: 1497, eloDelta: -3, weightDivisionGap: 0 } } });
    await flush();
    expect(s.getByTestId("summary-verdict")).toHaveTextContent("DRAW");
    expect(s.getByTestId("verdict-dispute-link")).toBeTruthy();
    expect(s.queryByTestId("verdict-loser-line")).toBeNull();
  });

  it("negative: a disputed match shows the review note and no dispute group", async () => {
    const s = renderTk({ props: { matchStatus: "disputed" } });
    await flush();
    expect(s.getByTestId("summary-verdict")).toHaveTextContent("DISPUTED");
    expect(s.getByTestId("summary-disputed-note")).toBeTruthy();
    expect(s.queryByTestId("verdict-dispute-line")).toBeNull();
    expect(s.queryByTestId("verdict-dispute-link")).toBeNull();
  });
});
