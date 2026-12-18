import * as React from "react";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";

// ---- mocks ----

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockNavigate = jest.fn();

// useFocusEffect runs its callback on mount (the first focus) and records it
// so a test can simulate the tab regaining focus.
const mockFocusCallbacks: (() => void)[] = [];
// The timekeeper flag (Home's timekeeper banners read and draw only in timekeeper mode, review A r1 m-5).
// eslint-disable-next-line no-var
var mockTkFlag = { enabled: false, known: true };
jest.mock("@/lib/match-flow/use-timekeeper-enabled", () => ({ useTimekeeperEnabled: () => mockTkFlag }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, navigate: mockNavigate }),
  // The swipe viewer's entry (`openReelViewer`) pushes through the global router.
  router: { push: (...a: unknown[]) => mockPush(...a) },
  useFocusEffect: (cb: () => void) => {
    const R = require("react");
    R.useEffect(() => {
      mockFocusCallbacks.push(cb);
      cb();
    }, [cb]);
  },
}));

// Focus refetches are throttled to one per 30s, so step the clock past it.
let mockNow = 1_000_000;
function refocus() {
  mockNow += 31_000;
  act(() => {
    mockFocusCallbacks.forEach((cb) => cb());
  });
}

// Stub all lucide icons
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  const stub = () => R.createElement(RN.View, { testID: "icon" });
  return new Proxy(
    {},
    {
      get: (_target: Record<string, unknown>, prop: string) => {
        if (prop === "__esModule") return true;
        return stub;
      },
    },
  );
});

// Stub safe area: new dashboard reads insets directly via useSafeAreaInsets
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// Theme tokens — include the ELO keys the new dashboard reads
jest.mock("@/lib/theme/use-theme", () => ({
  // The milestone banner and burst read the palette.
  useResolvedColorScheme: () => "dark",
  useThemedTokens: () => ({
    primary: "#ff0000",
    foreground: "#000000",
    accentCta: "#E63946",
    textOnAccent: "#E8EDF2",
  }),
}));

// Supabase client
jest.mock("@/lib/supabase/client", () => ({
  supabase: {},
}));

// Any-match-ever read behind the practice offer (owner, 2026-10-01).
let mockHasEverPlayed: boolean | null = false;
jest.mock("@/lib/practice/use-has-ever-played", () => ({
  useHasEverPlayed: () => mockHasEverPlayed,
}));

// Toast
jest.mock("@/components/ui/toast", () => ({
  toast: { error: jest.fn(), info: jest.fn() },
}));

// Mock heavy child components to isolate the screen
jest.mock("@/components/notifications/notification-bell", () => ({
  NotificationBell: () => {
    const R = require("react");
    const RN = require("react-native");
    return R.createElement(RN.View, { testID: "notification-bell" });
  },
}));

// Renders the section title plus one pressable per "Me" row, so the screen's
// onPressMatch wiring is exercised without the real section.
jest.mock("@/components/dashboard/recent-activity-section", () => ({
  RecentActivitySection: ({
    myMatches,
    onPressMatch,
  }: {
    myMatches: { id: string; opponentName: string }[];
    onPressMatch?: (id: string) => void;
  }) => {
    const R = require("react");
    const RN = require("react-native");
    return R.createElement(
      RN.View,
      {},
      R.createElement(RN.Text, {}, "RecentActivitySection"),
      ...myMatches.map((m) =>
        R.createElement(RN.Pressable, {
          key: m.id,
          accessibilityLabel: `row ${m.id}`,
          onPress: () => onPressMatch?.(m.id),
        }),
      ),
    );
  },
}));

// The active athlete. `primary_gym_id` is overwritten per test to prove Home
// behaves the same for a gym member and a free agent now that it has no gym or
// session surface.
const mockAthlete: {
  id: string;
  display_name: string;
  current_elo: number;
  highest_elo: number;
  status: string;
  profile_photo_url: string | null;
  primary_gym_id: string | null;
  is_bot: boolean;
  practice_match_offered_at: string | null;
  practice_match_completed_at: string | null;
} = {
  id: "a1",
  display_name: "TestUser",
  current_elo: 1200,
  highest_elo: 1250,
  status: "active",
  profile_photo_url: null,
  primary_gym_id: null,
  is_bot: false,
  practice_match_offered_at: null,
  practice_match_completed_at: null,
};

const mockRefreshSoft = jest.fn(async () => undefined);

jest.mock("@/lib/auth/hooks", () => ({
  useRequireAthlete: () => ({
    user: { id: "u1" },
    athlete: mockAthlete,
    isLoading: false,
  }),
  // The practice card's refresh, and the header rating's athlete.
  useAuth: () => ({ refreshAthleteSoft: mockRefreshSoft, athlete: mockAthlete }),
}));

jest.mock("@jits/shared/api/mutations", () => ({
  markPracticeMatch: jest.fn(async () => ({ ok: true, data: {} })),
}));

jest.mock("@/lib/auth/auth-context", () => {
  const { createContext } = require("react");
  return { AuthContext: createContext(null) };
});

// Dashboard data query mocks
const mockSummary = {
  stats: { wins: 5, losses: 2, draws: 1, win_streak: 3, best_win_streak: 4 },
  rank: { current: 7, best: 3 },
  recent_matches: [],
  recent_activity: [],
};

// Mobile dropped gym sessions (jits-gewv). The session and gym reads Home used
// to make are still exported by @jits/shared (web uses them), so they are
// mocked here purely so the tests can assert Home never calls them again.
jest.mock("@jits/shared/api/queries", () => ({
  getDashboardSummary: jest.fn().mockResolvedValue(mockSummary),
  getActiveSession: jest.fn().mockResolvedValue(null),
  getGymDetail: jest.fn().mockResolvedValue(null),
  getGymsWithSessions: jest.fn().mockResolvedValue([]),
  getGymDetailResult: jest.fn().mockResolvedValue({ ok: true, data: null }),
  getGymsWithSessionsResult: jest.fn().mockResolvedValue({ ok: true, data: [] }),
  getMyActiveMatch: jest.fn().mockResolvedValue({ ok: true, data: null }),
  signPosterKey: jest.fn().mockResolvedValue("https://signed/poster.jpg"),
}));

jest.mock("@jits/shared/types/composites", () => ({}), { virtual: true });

// Home's invite fallback card reads `invites_enabled`: off (fail-closed, as an
// unmocked read here resolves) unless a test turns it on.
let mockInvitesOn = false;
jest.mock("@/lib/invites/use-invites-enabled", () => ({
  ...jest.requireActual("@/lib/invites/use-invites-enabled"),
  useInvitesEnabled: () => mockInvitesOn,
}));

// The match this athlete timekeeps (timekeeper mode A20): none unless a test says so.
const mockGetMyTimekeepingMatch = jest.fn((..._a: unknown[]) => Promise.resolve({ ok: true, data: null as unknown }));
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  // The slot reads get_my_timekeeping_match through getMyTimekeeping since the F-final cleanup (one read for
  // the match and the ended seat); this suite drives the match half and reads no ended seat.
  getMyTimekeeping: async (...a: unknown[]) => {
    const r = (await mockGetMyTimekeepingMatch(...a)) as { ok: boolean; data?: unknown } | undefined;
    return r?.ok ? { ok: true, data: { match: r.data ?? null, endedSeat: null } } : r;
  },
}));

// The Highlights carousel's source (specs/matches-tab 7, via useReelLane), and
// cold-start push routing armed by Home.
const mockGetMyHighlights = jest.fn();
const mockSignPosters = jest.fn();
jest.mock("@jits/shared/api/poster-signing", () => ({
  signPosterKeys: (...a: unknown[]) => mockSignPosters(...a),
}));
const mockMarkSeen = jest.fn();
const mockLogEvent = jest.fn();
// The highlight flags and the public winner reel source (spec 22): off unless a test says so.
const mockGetFlags = jest.fn();
const mockGetPublic = jest.fn();
jest.mock("@jits/shared/api/highlight-share", () => ({
  getHighlightFlags: (...a: unknown[]) => mockGetFlags(...a),
  getPublicHighlights: (...a: unknown[]) => mockGetPublic(...a),
  getMyHighlights: (...a: unknown[]) => mockGetMyHighlights(...a),
  markHighlightSeen: (...a: unknown[]) => mockMarkSeen(...a),
  logHighlightShareEvent: (...a: unknown[]) => mockLogEvent(...a),
}));
const mockRouterReady = jest.fn();
const mockCapture = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({
  captureMessage: (...a: unknown[]) => mockCapture(...a),
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
}));
jest.mock("@/lib/notifications/handlers", () => ({
  markNotificationRouterReady: () => mockRouterReady(),
}));
jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  return { Image: (props: Record<string, unknown>) => R.createElement(RN.View, props) };
});

import DashboardScreen from "@/app/(app)/(tabs)/(home)/index";
import { duration } from "@/lib/motion";
import { __setHighlightReadThrottleForTests, resetHighlightStore } from "@/lib/highlight/highlight-store";
import { __resetSessionPulses } from "@/lib/highlight/reel-lane";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { photoNudgeKey } from "@/lib/profile/use-photo-nudge";

/** A get_my_highlights page as the shared wrapper returns it. */
function highlightsPage(items: unknown[], over: Record<string, unknown> = {}) {
  return {
    ok: true,
    data: {
      clipsEnabled: true,
      shareEnabled: true,
      items,
      nextBefore: null,
      nextBeforeId: null,
      inFlight: [],
      inFlightSupported: true,
      ...over,
    },
  };
}

// The summary has landed: the Recent Activity section replaces its skeleton.
const LOADED = "RecentActivitySection";

/** The (only) red CTA buttons on screen: one Signal Red per surface. */
function redCtas(utils: { root: { findAll: (p: (n: never) => boolean) => unknown[] } }) {
  return utils.root.findAll(
    (n: { type: unknown; props: Record<string, unknown> }) =>
      typeof n.type === "string" &&
      n.props.accessibilityRole === "button" &&
      typeof n.props.className === "string" &&
      /(^|\s)bg-cta(\s|$)/.test(n.props.className as string),
  );
}

interface QueryMocks {
  getDashboardSummary: jest.Mock;
  getActiveSession: jest.Mock;
  getGymDetail: jest.Mock;
  getGymsWithSessions: jest.Mock;
  getGymDetailResult: jest.Mock;
  getGymsWithSessionsResult: jest.Mock;
  getMyActiveMatch: jest.Mock;
}

// useCachedResource's store is a module-level Map that jest never clears
// between tests, and its key is derived from the athlete. A fixed id would hand
// each test the previous one's payload as a warm first paint, so tests would
// start green before their own mocks resolved. A fresh id per test gives each
// one a cold cache.
let athleteSeq = 0;

beforeEach(() => {
  resetHighlightStore();
  __setHighlightReadThrottleForTests(0);
  (require("@/lib/highlight/use-public-reel-lane") as typeof import("@/lib/highlight/use-public-reel-lane")).__setPublicReadThrottleForTests(0);
  __resetSessionPulses();
  // Home's Resume card reads the app-wide open-match store (F10); a match
  // left there by the previous test must not show on this one's first frame.
  (
    require("@/lib/match-flow/active-match-store") as {
      __resetActiveMatchStoreForTests: () => void;
    }
  ).__resetActiveMatchStoreForTests();
  jest.clearAllMocks();
  // Re-wire the resolved value each test since clearAllMocks resets mockResolvedValue
  const queries = require("@jits/shared/api/queries") as QueryMocks;
  queries.getDashboardSummary.mockResolvedValue(mockSummary);
  queries.getActiveSession.mockResolvedValue(null);
  queries.getGymDetail.mockResolvedValue(null);
  queries.getGymsWithSessions.mockResolvedValue([]);
  queries.getGymDetailResult.mockResolvedValue({ ok: true, data: null });
  queries.getGymsWithSessionsResult.mockResolvedValue({ ok: true, data: [] });
  queries.getMyActiveMatch.mockResolvedValue({ ok: true, data: null });
  mockGetMyHighlights.mockResolvedValue(highlightsPage([]));
  mockGetFlags.mockResolvedValue({
    ok: true,
    data: { clipsEnabled: true, shareEnabled: true, publicEnabled: false },
  });
  mockGetPublic.mockResolvedValue({ ok: true, data: { enabled: false, items: [], nextBefore: null, nextBeforeId: null } });
  mockSignPosters.mockImplementation(async (_c: unknown, keys: string[]) => keys.map((k) => `https://signed/${k}`));
  mockMarkSeen.mockResolvedValue({ ok: true, data: null });
  mockLogEvent.mockResolvedValue(undefined);
  mockAthlete.primary_gym_id = null;
  mockAthlete.is_bot = false;
  mockAthlete.practice_match_offered_at = null;
  mockAthlete.practice_match_completed_at = null;
  mockAthlete.id = `a${++athleteSeq}`;
  mockFocusCallbacks.length = 0;
  jest.spyOn(Date, "now").mockImplementation(() => mockNow);
});

// The one-time photo nudge (PFA M-2) is already spent for every athlete here,
// so the suites above see Home as before; the nudge suite clears it.
beforeEach(async () => {
  mockAthlete.profile_photo_url = null;
  await AsyncStorage.setItem(photoNudgeKey(mockAthlete.id), "shown");
});

afterEach(() => {
  jest.restoreAllMocks();
});

/**
 * Let Home's open-match read (the app-wide store, F10) land inside act. A
 * test that asserts synchronously otherwise ends with that store write still
 * pending, and it wakes the screen outside act.
 */
async function settleActiveMatchRead() {
  await act(async () => {});
}

describe("DashboardScreen", () => {
  // jits-1ez5.3: the rating moved to the header (wordmark + rating on every
  // tab root); the greeting, the display name and the EloTile hero are gone.
  it("draws no greeting, no display name and no EloTile", async () => {
    const { findByText, queryByText, queryByTestId } = render(React.createElement(DashboardScreen));
    await findByText(LOADED);
    expect(queryByText("Welcome back")).toBeNull();
    expect(queryByText("Welcome")).toBeNull();
    expect(queryByText("TestUser")).toBeNull();
    expect(queryByTestId("elo-tile-meta")).toBeNull();
    expect(queryByTestId("elo-tile-meta-placeholder", { includeHiddenElements: true })).toBeNull();
    expect(queryByText("5W · 2L · 1D")).toBeNull();
  });

  it("shows the rating once, in the header, from the athlete", async () => {
    const { findByText, getByTestId, getAllByText } = render(React.createElement(DashboardScreen));
    await findByText(LOADED);
    expect(getByTestId("header-elo")).toHaveProp("accessibilityLabel", "Your rating 1200");
    expect(getAllByText("1200")).toHaveLength(1);
    expect(getByTestId("tab-header-title-home")).toBeTruthy();
  });

  // P-Home: no "Current ELO Rating" label and no Arena nudge card (the Arena
  // tab covers it), for a gym member and a free agent alike.
  it.each([
    ["a free agent", null],
    ["a gym member", "g1"],
  ])("shows %s no Elo label and no Arena nudge card", async (_name, gymId) => {
    mockAthlete.primary_gym_id = gymId;
    // Clips off: the Highlights carousel's own "Find a match" CTA tile is not the nudge card.
    mockGetMyHighlights.mockResolvedValue(highlightsPage([], { clipsEnabled: false }));
    const { findByText, queryByText, queryByLabelText } = render(
      React.createElement(DashboardScreen),
    );
    await findByText(LOADED);
    expect(queryByText("Current ELO Rating")).toBeNull();
    expect(queryByText("Find a match")).toBeNull();
    expect(queryByText("You're live")).toBeNull();
    expect(queryByText(/Go live in the Arena/)).toBeNull();
    expect(queryByText(/Enter the Arena|Open the Arena/)).toBeNull();
    expect(queryByLabelText("Go to the Arena")).toBeNull();
  });

  it("makes no gym or session reads", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    mockAthlete.primary_gym_id = "g1";
    const { getByText } = render(React.createElement(DashboardScreen));
    await waitFor(() => {
      expect(getByText(LOADED)).toBeTruthy();
    });
    expect(queries.getDashboardSummary).toHaveBeenCalledTimes(1);
    expect(queries.getActiveSession).not.toHaveBeenCalled();
    expect(queries.getGymDetail).not.toHaveBeenCalled();
    expect(queries.getGymDetailResult).not.toHaveBeenCalled();
    expect(queries.getGymsWithSessions).not.toHaveBeenCalled();
    expect(queries.getGymsWithSessionsResult).not.toHaveBeenCalled();
  });

  it("renders no session or gym copy", async () => {
    const { getByText, queryByText } = render(React.createElement(DashboardScreen));
    await waitFor(() => {
      expect(getByText(LOADED)).toBeTruthy();
    });
    expect(queryByText(/session/i)).toBeNull();
    expect(queryByText(/Enter Lobby|Check In/)).toBeNull();
  });

  it("opens the match detail screen from a Me row, with no coming-soon toast", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getDashboardSummary.mockResolvedValue({
      ...mockSummary,
      recent_matches: [
        {
          match_id: "m-42",
          opponent_name: "Demo Red",
          outcome: "win",
          match_type: "ranked",
          elo_delta: 12,
          completed_at: "2026-09-24T12:00:00.000Z",
        },
      ],
    });
    const { toast } = require("@/components/ui/toast") as { toast: { info: jest.Mock } };
    const { findByLabelText } = render(React.createElement(DashboardScreen));

    fireEvent.press(await findByLabelText("row m-42"));

    expect(mockPush).toHaveBeenCalledWith("/(app)/match-detail/m-42");
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("refetches the summary when the tab regains focus, not on the first focus", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    const { getByText } = render(React.createElement(DashboardScreen));
    await waitFor(() => {
      expect(getByText(LOADED)).toBeTruthy();
    });
    expect(queries.getDashboardSummary).toHaveBeenCalledTimes(1);

    // A quick tab switch inside the throttle window does not refetch.
    act(() => {
      mockFocusCallbacks.forEach((cb) => cb());
    });
    expect(queries.getDashboardSummary).toHaveBeenCalledTimes(1);

    refocus();

    await waitFor(() => {
      expect(queries.getDashboardSummary).toHaveBeenCalledTimes(2);
    });
  });

  it("renders the recent activity section", async () => {
    const { getByText } = render(React.createElement(DashboardScreen));
    await waitFor(() => {
      expect(getByText("RecentActivitySection")).toBeTruthy();
    });
  });
});

describe("DashboardScreen (zero state)", () => {
  it("renders zero values when there are no matches", async () => {
    const queries = require("@jits/shared/api/queries") as {
      getDashboardSummary: jest.Mock;
    };
    queries.getDashboardSummary.mockResolvedValue({
      stats: null,
      rank: null,
      recent_matches: [],
      recent_activity: [],
    });

    const { getByText } = render(React.createElement(DashboardScreen));
    await waitFor(() => {
      expect(getByText("1200")).toBeTruthy(); // the header rating, from the athlete
      expect(getByText(LOADED)).toBeTruthy();
    });
  });
});

describe("DashboardScreen (loading)", () => {
  it("paints the header rating before the summary has loaded", async () => {
    const queries = require("@jits/shared/api/queries") as {
      getDashboardSummary: jest.Mock;
    };
    queries.getDashboardSummary.mockReturnValue(new Promise(() => {}));

    const { getByTestId, queryByText } = render(React.createElement(DashboardScreen));
    // The rating reads only the athlete, so it is on the first frame.
    expect(getByTestId("header-elo-value")).toHaveTextContent("1200");
    // The summary-driven sections are still behind the skeleton.
    expect(queryByText("RecentActivitySection")).toBeNull();
    await settleActiveMatchRead();
  });
});

// The Arena nudge card is gone from Home (P-Home, jits-02vo.1): neither the
// offline "Find a match" nor the live "You're live" variant shows, whatever
// the arena store says.
describe("DashboardScreen without the Arena nudge card", () => {
  const store = require("@/lib/arena/arena-store") as typeof import("@/lib/arena/arena-store");

  afterEach(() => {
    store.__resetArenaStoreForTests();
  });

  it.each([
    ["offline", false],
    ["live", true],
  ])("shows no nudge copy while %s", async (_name, isLive) => {
    mockGetMyHighlights.mockResolvedValue(highlightsPage([], { clipsEnabled: false }));
    act(() => {
      store.publishArenaState({ ...store.IDLE_ARENA_STATE, isLive });
    });
    const { queryByText, queryByLabelText } = render(React.createElement(DashboardScreen));
    expect(queryByText("Find a match")).toBeNull();
    expect(queryByText("You're live")).toBeNull();
    expect(queryByText("You're in the lobby. Challenges reach you on any tab.")).toBeNull();
    expect(queryByLabelText("Go to the Arena")).toBeNull();
    await settleActiveMatchRead();
  });
});

// jits-r9a: an app killed mid-match leaves the match open with no way back.
// Home offers it as a card (never an automatic navigation), and while it shows
// Resume is Home's one red CTA.
describe("DashboardScreen resume-match card", () => {
  const store = require("@/lib/arena/arena-store") as typeof import("@/lib/arena/arena-store");
  const open = {
    ok: true,
    data: { matchId: "99999999-9999-4999-8999-999999999999", status: "in_progress", opponentName: "Demo Red" },
  };

  afterEach(() => {
    store.__resetArenaStoreForTests();
  });

  it("shows nothing extra when no match is open, and no red CTA at all", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    const utils = render(React.createElement(DashboardScreen));
    await waitFor(() => expect(queries.getMyActiveMatch).toHaveBeenCalledTimes(1));
    expect(queries.getMyActiveMatch.mock.calls[0][1]).toBe(mockAthlete.id);
    expect(utils.queryByLabelText("Resume your match")).toBeNull();
    await utils.findByText(LOADED);
    expect(redCtas(utils)).toHaveLength(0);
  });

  it("offers the open match, pushes the Arena match route on tap, and never navigates by itself", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getMyActiveMatch.mockResolvedValue(open);
    const utils = render(React.createElement(DashboardScreen));
    const { findByLabelText, getByText } = utils;

    const resume = await findByLabelText("Resume your match");
    expect(getByText("Match in progress")).toBeTruthy();
    expect(getByText(/vs Demo Red/)).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();

    // One Signal Red CTA per surface: Resume takes it.
    expect(resume.props.className).toContain("bg-cta");
    expect(redCtas(utils)).toHaveLength(1);

    fireEvent.press(resume);
    expect(mockPush).toHaveBeenCalledWith("/match/99999999-9999-4999-8999-999999999999");
  });

  it("words a not-yet-started match as waiting", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getMyActiveMatch.mockResolvedValue({
      ok: true,
      data: { matchId: "99999999-9999-4999-8999-999999999999", status: "pending", opponentName: null },
    });
    const { findByText, queryByText } = render(React.createElement(DashboardScreen));
    expect(await findByText("Match waiting to start")).toBeTruthy();
    expect(queryByText("Waiting")).toBeTruthy();
    expect(queryByText(/vs /)).toBeNull();
  });

  it("re-reads on every focus, without the summary's throttle", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    render(React.createElement(DashboardScreen));
    await waitFor(() => expect(queries.getMyActiveMatch).toHaveBeenCalledTimes(1));

    queries.getMyActiveMatch.mockResolvedValue(open);
    act(() => {
      mockFocusCallbacks.forEach((cb) => cb());
    });
    await waitFor(() => expect(queries.getMyActiveMatch).toHaveBeenCalledTimes(2));
  });

  it("drops the card once a match screen closes and the match is over", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getMyActiveMatch.mockResolvedValue(open);
    const { findByLabelText, queryByLabelText } = render(React.createElement(DashboardScreen));
    await findByLabelText("Resume your match");

    // A match screen mounts and unmounts: the exit counter bumps.
    queries.getMyActiveMatch.mockResolvedValue({ ok: true, data: null });
    function MatchScreen() {
      store.useArenaMatchScreen("00000000-0000-4000-8000-000000000000");
      return null;
    }
    const matchScreen = render(React.createElement(MatchScreen));
    // Unmount inside an async act: the exit bumps the counter, Home's exit
    // effect starts the re-read, and act only returns once that read has
    // resolved and its state update has been committed. Awaiting the update
    // itself, not a timeout, is what keeps this deterministic on a slow runner.
    await act(async () => {
      matchScreen.unmount();
    });

    expect(queries.getMyActiveMatch).toHaveBeenCalledTimes(2);
    expect(queryByLabelText("Resume your match")).toBeNull();
  });

  it("never offers a match the athlete left in this app process", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getMyActiveMatch.mockResolvedValue(open);
    const { findByLabelText } = render(React.createElement(DashboardScreen));
    await findByLabelText("Resume your match");
    // Nothing left yet: the first read excludes nothing.
    expect(queries.getMyActiveMatch.mock.calls[0][3]).toEqual([]);

    // The athlete opens m-9 and backs out of it on purpose.
    function MatchScreen() {
      store.useArenaMatchScreen("99999999-9999-4999-8999-999999999999");
      return null;
    }
    const matchScreen = render(React.createElement(MatchScreen));
    matchScreen.unmount();

    // The exit re-read asks the server to leave m-9 out.
    await waitFor(() => expect(queries.getMyActiveMatch).toHaveBeenCalledTimes(2));
    expect(queries.getMyActiveMatch.mock.calls[1][3]).toEqual(["99999999-9999-4999-8999-999999999999"]);
  });

  it("tags the card In progress / Waiting", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getMyActiveMatch.mockResolvedValue(open);
    const { findByText, queryByText } = render(React.createElement(DashboardScreen));
    expect(await findByText("In progress")).toBeTruthy();
    expect(queryByText("Live")).toBeNull();
  });

  it("keeps the card when a re-read fails", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getMyActiveMatch.mockResolvedValue(open);
    const { findByLabelText, getByLabelText } = render(React.createElement(DashboardScreen));
    await findByLabelText("Resume your match");

    queries.getMyActiveMatch.mockResolvedValue({
      ok: false,
      error: { code: "UNKNOWN", message: "offline" },
    });
    act(() => {
      mockFocusCallbacks.forEach((cb) => cb());
    });
    await waitFor(() => expect(queries.getMyActiveMatch).toHaveBeenCalledTimes(2));
    expect(getByLabelText("Resume your match")).toBeTruthy();
  });
});

// Timekeeper mode A20, A24, PM20 (spec 9.1): the match this athlete TIMEKEEPS.
describe("DashboardScreen timekeeper card (A20)", () => {
  const ATHLETES = [
    { athleteId: "c-1", displayName: "Mina Reyes" },
    { athleteId: "o-1", displayName: "Dan Okafor" },
  ];
  const tk = (over: Record<string, unknown> = {}) => ({
    ok: true,
    data: {
      matchId: "tk-match-1",
      status: "in_progress",
      startedAt: "2026-10-20T12:00:00Z",
      endedAt: null,
      athletes: ATHLETES,
      reviewPending: false,
      editOpen: false,
      editClosesAt: null,
      ...over,
    },
  });
  const athleteOpen = {
    ok: true,
    data: { matchId: "99999999-9999-4999-8999-999999999999", status: "in_progress", opponentName: "Demo Red" },
  };

  afterEach(() => {
    mockGetMyTimekeepingMatch.mockImplementation(() => Promise.resolve({ ok: true, data: null }));
    mockInvitesOn = false;
    mockHasEverPlayed = false;
    // A test that drives the device clock with fake timers hands it back.
    jest.useRealTimers();
  });

  it("on duty: the TIMEKEEPER card with the matchup, TK-H3 and the one red CTA; a tap opens the match, nothing auto-navigates", async () => {
    mockGetMyTimekeepingMatch.mockImplementation(() => Promise.resolve(tk()));
    const utils = render(React.createElement(DashboardScreen));
    const card = await utils.findByTestId("timekeeping-resume-card");
    expect(utils.getByTestId("timekeeping-resume-role")).toHaveTextContent("TIMEKEEPER");
    expect(utils.getByTestId("timekeeping-resume-title")).toHaveTextContent("M. Reyes vs D. Okafor");
    expect(utils.getByTestId("timekeeping-resume-line")).toHaveTextContent("You run the clock and record the result.");
    expect(card).toBeTruthy();
    // Not the athlete card.
    expect(utils.queryByLabelText("Resume your match")).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
    const cta = utils.getByLabelText("Back to the match");
    expect(redCtas(utils)).toHaveLength(1);
    fireEvent.press(cta);
    expect(mockPush).toHaveBeenCalledWith("/match/tk-match-1");
  });

  it("after the clock ended: TK-H4", async () => {
    mockGetMyTimekeepingMatch.mockImplementation(() => Promise.resolve(tk({ endedAt: "2026-10-20T12:06:00Z" })));
    const utils = render(React.createElement(DashboardScreen));
    expect(await utils.findByText("The result is waiting on you.")).toBeTruthy();
    expect(utils.getByLabelText("Back to the match")).toBeTruthy();
  });

  it("in the edit window: Review result BELOW the athlete's Resume card, which keeps the one red CTA (PM20)", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getMyActiveMatch.mockResolvedValue(athleteOpen);
    mockGetMyTimekeepingMatch.mockImplementation(() =>
      Promise.resolve(tk({ status: "completed", endedAt: "2026-10-20T12:06:00Z", editOpen: true, editClosesAt: new Date(mockNow + 20 * 60_000).toISOString() })),
    );
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("timekeeping-resume-card");
    await utils.findByLabelText("Resume your match");
    expect(utils.getByTestId("timekeeping-resume-line").props.children).toMatch(/^Result recorded\. You can fix it until .+\.$/);
    const review = utils.getByLabelText("Review result");
    expect(review.props.className ?? "").not.toMatch(/(^|\s)bg-cta(\s|$)/);
    expect(redCtas(utils)).toHaveLength(1);
    // The athlete card first, the timekeeper card below it.
    type Node = { props: { testID?: unknown; accessibilityLabel?: unknown } };
    const all: Node[] = utils.UNSAFE_root.findAll((n: Node) => n.props.testID === "timekeeping-resume-card" || n.props.accessibilityLabel === "Resume your match");
    const athleteAt = all.findIndex((n) => n.props.accessibilityLabel === "Resume your match");
    const tkAt = all.findIndex((n) => n.props.testID === "timekeeping-resume-card");
    expect(athleteAt).toBeGreaterThanOrEqual(0);
    expect(tkAt).toBeGreaterThan(athleteAt);
  });

  it("on duty, a never-played athlete gets no practice offer: the timekeeper card keeps the one red CTA", async () => {
    // Practice-eligible but for the duty: no matches, never played, never offered.
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getDashboardSummary.mockResolvedValue({
      ...mockSummary,
      stats: { wins: 0, losses: 0, draws: 0, win_streak: 0, best_win_streak: 0 },
    });
    mockHasEverPlayed = false;
    mockGetMyTimekeepingMatch.mockImplementation(() => Promise.resolve(tk()));
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("timekeeping-resume-card");
    await utils.findByText(LOADED);
    expect(utils.queryByTestId("practice-offer-card")).toBeNull();
    expect(utils.getByLabelText("Back to the match").props.className).toMatch(/(^|\s)bg-cta(\s|$)/);
    expect(redCtas(utils)).toHaveLength(1);
  });

  it("on duty with an athlete Resume card too (defensive, R2 forbids it): Resume keeps the one red CTA", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getMyActiveMatch.mockResolvedValue(athleteOpen);
    mockGetMyTimekeepingMatch.mockImplementation(() => Promise.resolve(tk()));
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("timekeeping-resume-card");
    const resume = await utils.findByLabelText("Resume your match");
    expect(resume.props.className).toMatch(/(^|\s)bg-cta(\s|$)/);
    expect(utils.getByLabelText("Back to the match").props.className ?? "").not.toMatch(/(^|\s)bg-cta(\s|$)/);
    expect(redCtas(utils)).toHaveLength(1);
  });

  it("hides the invite card while it shows; the invite card comes back once the edit window closes, with no new read", async () => {
    // Fake timers own the device clock (Date.now) and the card's own deadline
    // timer, so the window closes exactly when the test advances the clock,
    // inside act, never on the wall clock of a loaded runner.
    jest.useFakeTimers({ now: mockNow });
    mockInvitesOn = true;
    const closesAt = Date.now() + 20 * 60_000;
    mockGetMyTimekeepingMatch.mockImplementation(() =>
      Promise.resolve(tk({ status: "completed", endedAt: "2026-10-20T12:06:00Z", editOpen: true, editClosesAt: new Date(closesAt).toISOString() })),
    );
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("timekeeping-resume-card");
    await utils.findByText(LOADED);
    expect(utils.queryByTestId("home-invite-card")).toBeNull();
    const reads = mockGetMyTimekeepingMatch.mock.calls.length;

    // One ms before the window closes on this device's clock: still the timekeeper's card.
    act(() => {
      jest.advanceTimersByTime(closesAt - 1 - Date.now());
    });
    expect(utils.getByTestId("timekeeping-resume-card")).toBeTruthy();
    expect(utils.queryByTestId("home-invite-card")).toBeNull();

    // The window closes: the card's own timer re-renders Home.
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(utils.getByTestId("home-invite-card")).toBeTruthy();
    expect(utils.queryByTestId("timekeeping-resume-card")).toBeNull();
    expect(mockGetMyTimekeepingMatch.mock.calls.length).toBe(reads);
  });

  it("no card once the edit window has closed, or with nothing to timekeep", async () => {
    mockGetMyTimekeepingMatch.mockImplementation(() =>
      Promise.resolve(tk({ status: "completed", editOpen: true, editClosesAt: new Date(mockNow - 1000).toISOString() })),
    );
    const closed = render(React.createElement(DashboardScreen));
    await closed.findByText(LOADED);
    await act(async () => {});
    expect(closed.queryByTestId("timekeeping-resume-card")).toBeNull();
    closed.unmount();

    mockGetMyTimekeepingMatch.mockImplementation(() => Promise.resolve({ ok: true, data: null }));
    const none = render(React.createElement(DashboardScreen));
    await none.findByText(LOADED);
    await act(async () => {});
    expect(none.queryByTestId("timekeeping-resume-card")).toBeNull();
  });
});

// specs/matches-tab section 7 (owner round 2): ONE carousel titled
// Highlights replaces the "Your new highlight" card. Own reels in phase 1.
describe("DashboardScreen Highlights carousel (specs/matches-tab 7)", () => {
  const store = require("@/lib/arena/arena-store") as typeof import("@/lib/arena/arena-store");
  function reel(id: string, over: Record<string, unknown> = {}) {
    return {
      highlightId: id,
      matchId: `m-${id}`,
      matchVideoId: `v-${id}`,
      version: 2,
      durationS: 28.4,
      posterPath: `${id}.jpg`,
      readyAt: "2026-10-06T10:00:00Z",
      opponentName: "Demo Red",
      matchType: "ranked",
      outcome: "win",
      playedAt: "2026-10-06T09:00:00Z",
      notifiedAt: null,
      unseen: false,
      origin: null,
      ...over,
    };
  }
  const ZERO = { wins: 0, losses: 0, draws: 0, win_streak: 0, best_win_streak: 0 };

  afterEach(() => {
    store.__resetArenaStoreForTests();
    // A test that drives the banner's timers with fake timers hands them back.
    jest.useRealTimers();
  });

  it("arms notification routing once Home is up", async () => {
    render(React.createElement(DashboardScreen));
    await waitFor(() => expect(mockRouterReady).toHaveBeenCalled());
  });

  it("renders one Highlights carousel below Resume and above Recent Activity; the old card and 'Your reels' are gone", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getMyActiveMatch.mockResolvedValue({
      ok: true,
      data: { matchId: "99999999-9999-4999-8999-999999999999", status: "in_progress", opponentName: "Demo Red" },
    });
    mockGetMyHighlights.mockResolvedValue(highlightsPage([reel("h1", { unseen: true }), reel("h2")]));
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:h1");
    await utils.findByLabelText("Resume your match");

    expect(utils.getAllByTestId("reel-carousel-home")).toHaveLength(1);
    expect(utils.getByText("Highlights")).toBeTruthy();
    expect(utils.queryByText(/Your reels/i)).toBeNull();
    expect(utils.queryByTestId("new-highlight-card")).toBeNull();
    expect(utils.queryByText("Your new highlight")).toBeNull();

    const order = utils.root
      .findAll(
        (n: { props: Record<string, unknown> }) =>
          n.props.accessibilityLabel === "Resume your match" ||
          n.props.testID === "reel-carousel-home" ||
          n.props.children === LOADED,
      )
      .map((n: { props: Record<string, unknown> }) =>
        n.props.testID === "reel-carousel-home" ? "carousel" : n.props.accessibilityLabel === "Resume your match" ? "resume" : "activity",
      )
      .filter((v: string, i: number, a: string[]) => a.indexOf(v) === i);
    expect(order).toEqual(["resume", "carousel", "activity"]);
    // Resume keeps Home's one red CTA; the carousel draws none.
    expect(redCtas(utils)).toHaveLength(1);
  });

  it("opens the tapped reel in the swipe viewer (lane session, source=home) and logs home_card_tapped", async () => {
    mockGetMyHighlights.mockResolvedValue(highlightsPage([reel("h1", { unseen: true }), reel("h2")]));
    const utils = render(React.createElement(DashboardScreen));
    fireEvent.press(await utils.findByTestId("reel-tile-ready:h2"));
    // The carousel measures the tapped tile before opening (the zoom open, jits-19w7.2): the push is async.
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/^\/highlight\/h2\?source=home&lane=home&session=.+/)));
    const token = new URLSearchParams(String(mockPush.mock.calls[0][0]).split("?")[1]).get("session");
    const { getReelSession } = require("@/lib/highlight/reel-viewer-session") as typeof import("@/lib/highlight/reel-viewer-session");
    const session = getReelSession(token ?? undefined);
    // Ready items only, in tile order, opened at the tapped one.
    expect(session?.items.map((i) => i.highlightId)).toEqual(["h1", "h2"]);
    expect(session?.startIndex).toBe(1);
    expect(mockLogEvent).toHaveBeenCalledWith(
      {},
      "h2",
      "home_card_tapped",
      expect.objectContaining({ source: "home", surface: "carousel", position: 1, unseen: false, reel_source: "own" }),
    );
  });

  it("zero matches: the C-HZ1 CTA tile (not red) and the C-Z2 ghost; the CTA switches to the Arena tab", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getDashboardSummary.mockResolvedValue({ ...mockSummary, stats: ZERO });
    const utils = render(React.createElement(DashboardScreen));
    const cta = await utils.findByLabelText("Get your first highlight. Opens the Arena tab");
    expect(utils.getByLabelText("Your first highlight lands here")).toBeTruthy();
    expect(cta.props.className ?? "").not.toMatch(/bg-cta/);
    fireEvent.press(cta);
    expect(mockNavigate).toHaveBeenCalledWith("/arena");
    expect(mockCapture).toHaveBeenCalledWith("matches.empty_cta", { level: "info", tags: { surface: "home", state: "zero", cta: "arena" } });
  });

  it("the first highlight celebrates over the carousel (C-C3), once, and logs matches.milestone_shown", async () => {
    // Fake timers own the banner's 4 s hold, its fade and the reel motions:
    // the tap's dismissal lands when the test advances the clock, never on a
    // real-time window that a loaded runner can miss.
    jest.useFakeTimers({ now: mockNow });
    (require("@/lib/milestones/milestone-store") as { __resetMilestonesForTests: () => void }).__resetMilestonesForTests();
    mockGetMyHighlights.mockResolvedValue(highlightsPage([reel("h1", { unseen: true, readyAt: new Date(mockNow - 60_000).toISOString() })]));
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:h1");
    const banner = await utils.findByTestId("milestone-banner-first_highlight");
    expect(banner.props.accessibilityLabel).toBe("Your first highlight is ready");
    expect(mockCapture).toHaveBeenCalledWith("matches.milestone_shown", { level: "info", tags: { milestone: "first_highlight" } });
    // The tap starts the fade; the banner leaves once the fade has run.
    fireEvent.press(banner);
    act(() => {
      jest.advanceTimersByTime(duration.fast);
    });
    expect(utils.queryByTestId("milestone-banner-first_highlight")).toBeNull();
    // A later visit (remount) does not celebrate again: let its milestone
    // decision (the marks load) land before asserting there is no banner.
    utils.unmount();
    const again = render(React.createElement(DashboardScreen));
    await again.findByTestId("reel-tile-ready:h1");
    await act(async () => {});
    expect(again.queryByTestId("milestone-banner-first_highlight")).toBeNull();
    expect(mockCapture.mock.calls.filter((c) => c[0] === "matches.milestone_shown")).toHaveLength(1);
  });

  it("matches but no reels: the C-L2 CTA tile then the C-L5 ghost with the recording helper", async () => {
    const utils = render(React.createElement(DashboardScreen));
    const cta = await utils.findByLabelText("Find a match. Opens the Arena tab");
    expect(utils.getByLabelText("Record your next match to get a highlight")).toBeTruthy();
    fireEvent.press(cta);
    expect(mockCapture).toHaveBeenCalledWith("matches.empty_cta", { level: "info", tags: { surface: "home", state: "no_reels", cta: "arena" } });
    expect(utils.getByText("Turn on filming at the face-off.")).toBeTruthy();
  });

  it("hides the carousel with clips off", async () => {
    mockGetMyHighlights.mockResolvedValue(highlightsPage([reel("h1")], { clipsEnabled: false }));
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByText(LOADED);
    await waitFor(() => expect(mockGetMyHighlights).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });
    expect(utils.queryByTestId("reel-carousel-home")).toBeNull();
    expect(utils.queryByText("Highlights")).toBeNull();
  });

  it("hides the carousel quietly when the read fails (no error on Home)", async () => {
    mockGetMyHighlights.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "offline" } });
    const { toast } = require("@/components/ui/toast") as { toast: { error: jest.Mock } };
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByText(LOADED);
    await waitFor(() => expect(mockGetMyHighlights).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });
    expect(utils.queryByTestId("reel-carousel-home")).toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("shows three skeleton tiles while the first read is in flight", async () => {
    mockGetMyHighlights.mockReturnValue(new Promise(() => {}));
    const utils = render(React.createElement(DashboardScreen));
    const hidden = { includeHiddenElements: true };
    expect(await utils.findByTestId("reel-tile-skeleton:2", hidden)).toBeTruthy();
    expect(utils.queryByTestId("reel-tile-skeleton:3", hidden)).toBeNull();
    await settleActiveMatchRead();
  });

  it("holds the skeletons while the match count is unknown (no wrong empty-state copy flashes)", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getDashboardSummary.mockReturnValue(new Promise(() => {}));
    const utils = render(React.createElement(DashboardScreen));
    await waitFor(() => expect(mockGetMyHighlights).toHaveBeenCalled());
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    expect(utils.getByTestId("reel-tile-skeleton:0", { includeHiddenElements: true })).toBeTruthy();
    expect(utils.queryByLabelText(/Opens the Arena tab/)).toBeNull();
  });

  it("pull to refresh re-reads the lane", async () => {
    const utils = render(React.createElement(DashboardScreen));
    await waitFor(() => expect(mockGetMyHighlights).toHaveBeenCalledTimes(1));
    mockGetMyHighlights.mockResolvedValue(highlightsPage([reel("h9")]));
    const scroll = utils.UNSAFE_getByType(require("react-native").ScrollView);
    await act(async () => {
      scroll.props.refreshControl.props.onRefresh();
    });
    expect(await utils.findByTestId("reel-tile-ready:h9")).toBeTruthy();
  });

});

describe("DashboardScreen Highlights carousel with public winner reels (specs/matches-tab 22)", () => {
  const store = require("@/lib/arena/arena-store") as typeof import("@/lib/arena/arena-store");
  const ON = { ok: true, data: { clipsEnabled: true, shareEnabled: true, publicEnabled: true } };
  function own(id: string, over: Record<string, unknown> = {}) {
    return {
      highlightId: id,
      matchId: `m-${id}`,
      matchVideoId: `v-${id}`,
      version: 2,
      durationS: 28.4,
      posterPath: `${id}.jpg`,
      readyAt: "2026-10-06T10:00:00Z",
      opponentName: "Demo Red",
      matchType: "ranked",
      outcome: "loss",
      playedAt: "2026-10-06T09:00:00Z",
      notifiedAt: null,
      unseen: false,
      origin: null,
      ...over,
    };
  }
  function pub(id: string, over: Record<string, unknown> = {}) {
    return {
      highlightId: id,
      matchId: `pm-${id}`,
      matchVideoId: `pv-${id}`,
      version: 1,
      durationS: 22,
      storagePath: `${id}.mp4`,
      posterPath: `${id}.jpg`,
      readyAt: "2026-10-07T10:00:00Z",
      playedAt: "2026-10-07T09:00:00Z",
      matchType: "ranked",
      subject: { athleteId: `w-${id}`, displayName: "Dana Okafor", instagramHandle: null },
      opponent: { athleteId: `l-${id}`, displayName: "Sam Lee" },
      scope: "match",
      sourceVideoIds: null,
      audioMode: null,
      relation: "other",
      ...over,
    };
  }
  /** `get_public_highlights` answering per slice (`p_circle`). */
  function byCircle(close: unknown, others: unknown) {
    return async (_c: unknown, opts: { circle?: string }) => (opts.circle === "close" ? close : others);
  }
  function publicPage(items: unknown[], over: Record<string, unknown> = {}) {
    return { ok: true, data: { enabled: true, items, nextBefore: null, nextBeforeId: null, ...over } };
  }
  function readyIds(utils: { root: { findAll: (p: (n: never) => boolean) => unknown[] } }): string[] {
    return (utils.root.findAll(
      (n: { type: unknown; props: Record<string, unknown> }) =>
        typeof n.type === "string" && typeof n.props.testID === "string" && (n.props.testID as string).startsWith("reel-tile-ready:"),
    ) as { props: { testID: string } }[])
      .map((n) => n.props.testID.slice("reel-tile-ready:".length))
      .filter((v, i, a) => a.indexOf(v) === i);
  }

  afterEach(() => {
    store.__resetArenaStoreForTests();
  });

  it("PA-1: flag off (the default here): Home is the own carousel and no public read is made", async () => {
    mockGetMyHighlights.mockResolvedValue(highlightsPage([own("h1")]));
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:h1");
    await act(async () => {});
    expect(mockGetFlags).toHaveBeenCalled();
    expect(mockGetPublic).not.toHaveBeenCalled();
    expect(utils.queryByTestId("reel-source-chip")).toBeNull();
  });

  it("PA-1: a failed or an older-backend flag read also makes no public read", async () => {
    mockGetFlags.mockResolvedValue({ ok: true, data: { clipsEnabled: true, shareEnabled: true } });
    mockGetMyHighlights.mockResolvedValue(highlightsPage([own("h1")]));
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:h1");
    await act(async () => {});
    expect(mockGetPublic).not.toHaveBeenCalled();
  });

  it("PA-1: the RPC missing (the wrapper's disabled result) with the flag on: today's own carousel, no chips", async () => {
    mockGetFlags.mockResolvedValue(ON);
    mockGetMyHighlights.mockResolvedValue(highlightsPage([own("h1", { unseen: true }), own("h2")]));
    mockGetPublic.mockResolvedValue({ ok: true, data: { enabled: false, items: [], nextBefore: null, nextBeforeId: null } });
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:h2");
    await waitFor(() => expect(mockGetPublic).toHaveBeenCalled());
    await act(async () => {});
    expect(readyIds(utils)).toEqual(["h1", "h2"]);
    expect(utils.queryByTestId("reel-source-chip")).toBeNull();
    expect(utils.getByLabelText("Record your next match to get a highlight")).toBeTruthy();
  });

  it("D6: own unseen, then close (friend and timed) newest first, then others and own seen newest first; both timed reels of one match show", async () => {
    mockGetFlags.mockResolvedValue(ON);
    mockGetMyHighlights.mockResolvedValue(
      highlightsPage([
        own("o-unseen", { unseen: true, readyAt: "2026-10-01T10:00:00Z" }),
        own("o-seen", { readyAt: "2026-10-05T10:00:00Z" }),
      ]),
    );
    mockGetPublic.mockImplementation(
      byCircle(
        publicPage([
          pub("t-win", { relation: "timed_by_you", matchId: "TM", readyAt: "2026-10-04T10:00:01Z" }),
          pub("t-loss", { relation: "timed_by_you", matchId: "TM", outcome: "loss", readyAt: "2026-10-04T10:00:00Z" }),
          pub("f1", { relation: "friend", readyAt: "2026-10-02T10:00:00Z" }),
        ]),
        publicPage([pub("p-new", { readyAt: "2026-10-08T10:00:00Z" }), pub("p-old", { readyAt: "2026-10-03T10:00:00Z" })]),
      ),
    );
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:p-new");
    expect(utils.getAllByTestId("reel-carousel-home")).toHaveLength(1);
    expect(readyIds(utils)).toEqual(["o-unseen", "t-win", "t-loss", "f1", "p-new", "o-seen", "p-old"]);
    expect(mockGetPublic).toHaveBeenCalledWith({}, { circle: "close", limit: 10 });
    expect(mockGetPublic).toHaveBeenCalledWith({}, { circle: "others", limit: 10 });
  });

  it("D2: chips per source: YOU on own (mixed Home), FRIEND, YOU TIMED, none on anyone else's; the labels follow", async () => {
    mockGetFlags.mockResolvedValue(ON);
    mockGetMyHighlights.mockResolvedValue(highlightsPage([own("h1")]));
    mockGetPublic.mockImplementation(
      byCircle(
        publicPage([
          pub("f1", { relation: "friend", subject: { athleteId: "wf", displayName: "Fran Friend", instagramHandle: null } }),
          pub("t1", { relation: "timed_by_you", subject: { athleteId: "wt", displayName: "Tim Timed", instagramHandle: null } }),
        ]),
        publicPage([pub("p1")]),
      ),
    );
    const utils = render(React.createElement(DashboardScreen));
    const chipOf = async (id: string) => {
      const tile = await utils.findByTestId(`reel-tile-ready:${id}`);
      return within(tile).queryByTestId("reel-source-chip", { includeHiddenElements: true });
    };
    expect(await chipOf("f1")).toHaveTextContent("FRIEND");
    expect(await chipOf("h1")).toHaveTextContent("YOU");
    expect(await chipOf("t1")).toHaveTextContent("YOU TIMED");
    expect(await chipOf("p1")).toBeNull();
    expect(utils.getByLabelText("Watch Fran Friend's highlight, from a friend")).toBeTruthy();
    expect(utils.getByLabelText("Watch Tim Timed's highlight, from a match you timed")).toBeTruthy();
    expect(utils.getByLabelText("Watch Dana Okafor's highlight")).toBeTruthy();
    expect(utils.getByLabelText("Watch your highlight vs Demo Red")).toBeTruthy();
    expect(utils.queryByLabelText(/Dana Okafor's highlight, unwatched/)).toBeNull();
  });

  it("D2: a reel whose subject or opponent is blocked never shows", async () => {
    mockGetFlags.mockResolvedValue(ON);
    (require("@/lib/moderation/block-store") as typeof import("@/lib/moderation/block-store")).__resetBlocksForTests({
      athleteId: mockAthlete.id,
      ids: new Set(["w-bad", "l-bad2"]),
    });
    mockGetMyHighlights.mockResolvedValue(highlightsPage([own("h1")]));
    mockGetPublic.mockImplementation(
      byCircle(
        publicPage([]),
        publicPage([
          pub("ok"),
          pub("bad", { subject: { athleteId: "w-bad", displayName: "X", instagramHandle: null } }),
          pub("bad2", { opponent: { athleteId: "l-bad2", displayName: "Y" } }),
        ]),
      ),
    );
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:ok");
    expect(readyIds(utils)).toEqual(["ok", "h1"]);
    (require("@/lib/moderation/block-store") as typeof import("@/lib/moderation/block-store")).__resetBlocksForTests();
  });

  it("PA-6: an athlete with no reels sees today's CTA, then the public reels, and no ghost", async () => {
    mockGetFlags.mockResolvedValue(ON);
    mockGetPublic.mockResolvedValue(publicPage([pub("p1"), pub("p2", { readyAt: "2026-10-06T10:00:00Z" })]));
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:p2");
    expect(utils.getByLabelText("Find a match. Opens the Arena tab")).toBeTruthy();
    expect(utils.queryByLabelText("Record your next match to get a highlight")).toBeNull();
    expect(readyIds(utils)).toEqual(["p1", "p2"]);
    // No public reel ever celebrates as the athlete's first highlight.
    expect(utils.queryByTestId("milestone-banner-first_highlight")).toBeNull();
  });

  it("F2: a public slice with more pages never shows See all (it opens the own-only Film tab); own more does", async () => {
    mockGetFlags.mockResolvedValue(ON);
    mockGetMyHighlights.mockResolvedValue(highlightsPage([own("h1"), own("h2"), own("h3")]));
    mockGetPublic.mockImplementation(byCircle(publicPage([]), publicPage([pub("p1")], { nextBefore: "2026-10-07T10:00:00Z", nextBeforeId: "p1" })));
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:p1");
    await act(async () => {});
    expect(utils.queryByLabelText("See all, open Film")).toBeNull();
  });

  it("F3: tier 3 never flashes in before the close slice answers: own stays as is, then the close reels land in front", async () => {
    mockGetFlags.mockResolvedValue(ON);
    mockGetMyHighlights.mockResolvedValue(highlightsPage([own("o-seen", { readyAt: "2026-10-01T10:00:00Z" })]));
    let resolveClose: (v: unknown) => void = () => undefined;
    const closePending = new Promise((r) => (resolveClose = r));
    mockGetPublic.mockImplementation(async (_c: unknown, opts: { circle?: string }) =>
      opts.circle === "close" ? closePending : publicPage([pub("p-new", { readyAt: "2026-10-09T10:00:00Z" })]),
    );
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:o-seen");
    await act(async () => {
      for (let i = 0; i < 8; i++) await Promise.resolve();
    });
    // Others answered, close has not: no other reel yet, own unchanged.
    expect(readyIds(utils)).toEqual(["o-seen"]);
    await act(async () => resolveClose(publicPage([pub("f1", { relation: "friend" })], { nextBefore: "t", nextBeforeId: "f1" })));
    await utils.findByTestId("reel-tile-ready:f1");
    // Close still has pages: tier 3 (others and own seen) stays held, never shown then hidden.
    expect(readyIds(utils)).toEqual(["f1"]);
  });

  it("F4: one get_highlight_flags read for the whole Home carousel", async () => {
    mockGetFlags.mockResolvedValue(ON);
    mockGetMyHighlights.mockResolvedValue(highlightsPage([own("h1")]));
    mockGetPublic.mockImplementation(byCircle(publicPage([pub("f1", { relation: "friend" })]), publicPage([])));
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:f1");
    expect(mockGetFlags).toHaveBeenCalledTimes(1);
  });

  it("PA-8: a failed public read shows no error and keeps the own tiles", async () => {
    mockGetFlags.mockResolvedValue(ON);
    mockGetMyHighlights.mockResolvedValue(highlightsPage([own("h1"), own("h2")]));
    mockGetPublic.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "offline" } });
    const { toast } = require("@/components/ui/toast") as { toast: { error: jest.Mock } };
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:h2");
    await waitFor(() => expect(mockGetPublic).toHaveBeenCalled());
    await act(async () => {});
    expect(readyIds(utils)).toEqual(["h1", "h2"]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("M2: the tap keeps the ring; watching an own unseen reel clears it through the viewer's watched path, never moving its tile", async () => {
    mockGetFlags.mockResolvedValue(ON);
    mockGetMyHighlights.mockResolvedValue(highlightsPage([own("o-unseen", { unseen: true, readyAt: "2026-10-01T10:00:00Z" }), own("o-seen", { readyAt: "2026-10-02T10:00:00Z" })]));
    mockGetPublic.mockResolvedValue(publicPage([pub("p-new", { readyAt: "2026-10-09T10:00:00Z" })]));
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:p-new", {}, { timeout: 5000 });
    expect(readyIds(utils)).toEqual(["o-unseen", "p-new", "o-seen"]);
    fireEvent.press(utils.getByTestId("reel-tile-ready:o-unseen"));
    // Generous waits: this screen test is slow under full-suite load (it once timed out there).
    await waitFor(() => expect(mockPush).toHaveBeenCalled(), { timeout: 5000 });
    // S32 / 8.9: a reel the athlete never saw keeps its ring, so the tap alone clears nothing.
    expect(utils.queryByLabelText(/unwatched/)).not.toBeNull();
    // The viewer reports the reel watched (first frame, 1 s or its end); the shell's tracker marks it.
    const { markReelWatched } = require("@/lib/highlight/reel-seen") as typeof import("@/lib/highlight/reel-seen");
    await act(async () => {
      await markReelWatched({ highlightId: "o-unseen", version: 2, isOwn: true }, { notify: false });
    });
    await waitFor(() => expect(utils.queryByLabelText(/unwatched/)).toBeNull(), { timeout: 5000 });
    expect(mockMarkSeen).toHaveBeenCalledWith(expect.anything(), "o-unseen", 2);
    expect(readyIds(utils)).toEqual(["o-unseen", "p-new", "o-seen"]);
  }, 20000);

  it("m1: an athlete with no reels never sees a CTA flash while the match count is unknown (public reels wait)", async () => {
    mockGetFlags.mockResolvedValue(ON);
    mockGetPublic.mockResolvedValue(publicPage([pub("p1")]));
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getDashboardSummary.mockReturnValue(new Promise(() => {}));
    const utils = render(React.createElement(DashboardScreen));
    await waitFor(() => expect(mockGetMyHighlights).toHaveBeenCalled());
    await act(async () => {
      for (let i = 0; i < 8; i++) await Promise.resolve();
    });
    expect(utils.queryByLabelText(/Opens the Arena tab/)).toBeNull();
    expect(utils.queryByTestId("reel-tile-ready:p1")).toBeNull();
    expect(utils.getByTestId("reel-tile-skeleton:0", { includeHiddenElements: true })).toBeTruthy();
  });

  it("tapping a public tile opens the pager with it and logs nothing to the own-only funnel", async () => {
    mockGetFlags.mockResolvedValue(ON);
    mockGetMyHighlights.mockResolvedValue(highlightsPage([own("h1")]));
    mockGetPublic.mockResolvedValue(publicPage([pub("p1")]));
    const utils = render(React.createElement(DashboardScreen));
    fireEvent.press(await utils.findByTestId("reel-tile-ready:p1"));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/^\/highlight\/p1\?source=home&lane=home&session=.+/)));
    expect(mockLogEvent).not.toHaveBeenCalled();
    expect(mockMarkSeen).not.toHaveBeenCalled();
  });
});

describe("DashboardScreen practice match offer", () => {
  beforeEach(() => {
    mockHasEverPlayed = false;
  });
  const ZERO = { wins: 0, losses: 0, draws: 0, win_streak: 0, best_win_streak: 0 };

  function zeroMatches() {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getDashboardSummary.mockResolvedValue({ ...mockSummary, stats: ZERO });
  }

  it("offers the practice match to a brand-new athlete as Home's one red CTA", async () => {
    zeroMatches();
    const utils = render(React.createElement(DashboardScreen));
    expect(await utils.findByTestId("practice-offer-card")).toBeTruthy();
    // One Signal Red CTA: the practice card holds it.
    expect(utils.getByTestId("practice-offer-start").props.className).toContain("bg-cta");
    expect(redCtas(utils)).toHaveLength(1);
  });

  it("does not offer to an athlete with completed matches", async () => {
    const { getByText, queryByTestId } = render(React.createElement(DashboardScreen));
    await waitFor(() => expect(getByText(LOADED)).toBeTruthy());
    expect(queryByTestId("practice-offer-card")).toBeNull();
  });

  it("does not offer to someone who has played a match with no confirmed result yet", async () => {
    zeroMatches();
    mockHasEverPlayed = true;
    const { getByText, queryByTestId } = render(React.createElement(DashboardScreen));
    await waitFor(() => expect(getByText(LOADED)).toBeTruthy());
    expect(queryByTestId("practice-offer-card")).toBeNull();
  });

  it("does not offer while the match history is unknown", async () => {
    zeroMatches();
    mockHasEverPlayed = null;
    const { getByText, queryByTestId } = render(React.createElement(DashboardScreen));
    await waitFor(() => expect(getByText(LOADED)).toBeTruthy());
    expect(queryByTestId("practice-offer-card")).toBeNull();
  });

  it("does not offer after a practice match", async () => {
    zeroMatches();
    mockAthlete.practice_match_completed_at = "2026-09-27T00:00:00Z";
    const { getByText, queryByTestId } = render(React.createElement(DashboardScreen));
    await waitFor(() => expect(getByText(LOADED)).toBeTruthy());
    expect(queryByTestId("practice-offer-card")).toBeNull();
  });

  it("does not offer once the athlete has answered", async () => {
    zeroMatches();
    mockAthlete.practice_match_offered_at = "2026-09-26T00:00:00Z";
    const { getByText, queryByTestId } = render(React.createElement(DashboardScreen));
    await waitFor(() => expect(getByText(LOADED)).toBeTruthy());
    expect(queryByTestId("practice-offer-card")).toBeNull();
  });

  it("does not offer to a bot", async () => {
    zeroMatches();
    mockAthlete.is_bot = true;
    const { getByText, queryByTestId } = render(React.createElement(DashboardScreen));
    await waitFor(() => expect(getByText(LOADED)).toBeTruthy());
    expect(queryByTestId("practice-offer-card")).toBeNull();
  });

  it("does not offer over a match in flight", async () => {
    zeroMatches();
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getMyActiveMatch.mockResolvedValue({
      ok: true,
      data: { matchId: "m1", status: "in_progress", opponentName: "X" },
    });
    const { getByText, queryByTestId } = render(React.createElement(DashboardScreen));
    await waitFor(() => expect(getByText(LOADED)).toBeTruthy());
    await waitFor(() => expect(getByText("Match in progress")).toBeTruthy());
    expect(queryByTestId("practice-offer-card")).toBeNull();
  });

  it("Not now hides the card at once and marks skipped once", async () => {
    zeroMatches();
    const { markPracticeMatch } = require("@jits/shared/api/mutations") as {
      markPracticeMatch: jest.Mock;
    };
    const { findByTestId, queryByTestId, getByTestId } = render(
      React.createElement(DashboardScreen),
    );
    await findByTestId("practice-offer-card");
    fireEvent.press(getByTestId("practice-offer-not-now"));
    expect(queryByTestId("practice-offer-card")).toBeNull();
    expect(markPracticeMatch).toHaveBeenCalledTimes(1);
    expect(markPracticeMatch).toHaveBeenCalledWith({}, "skipped");
    await waitFor(() => expect(mockRefreshSoft).toHaveBeenCalled());
    expect(queryByTestId("practice-offer-card")).toBeNull();
  });
});

describe("DashboardScreen timekeeper banners (P-TKS-02 frames 2b to 4)", () => {
  const notices = require("@/lib/match-flow/timekeeper-notices") as typeof import("@/lib/match-flow/timekeeper-notices");

  beforeEach(() => {
    mockTkFlag = { enabled: true, known: true };
  });
  afterEach(() => {
    notices.__resetTimekeeperNoticesForTests();
    mockTkFlag = { enabled: false, known: true };
  });

  it("draws a released timekeeper's notice above the resume cards, with no red CTA of its own", async () => {
    notices.postTimekeeperNotice({ kind: "seat_ended", matchId: "99999999-9999-4999-8999-999999999999", reason: "swapped" });
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByText(LOADED);
    expect(utils.getByTestId("home-tk-notice-title")).toHaveTextContent("Not needed this time");
    expect(redCtas(utils)).toHaveLength(0);
  });

  it("draws no timekeeper banner when there is nothing to say", async () => {
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByText(LOADED);
    expect(utils.queryByTestId("home-tk-notice")).toBeNull();
    expect(utils.queryByTestId("home-tk-standby")).toBeNull();
    expect(utils.queryByTestId("home-tk-request")).toBeNull();
  });

  it("draws no timekeeper banner with the flag off, even with a notice posted (m-5)", async () => {
    mockTkFlag = { enabled: false, known: true };
    notices.postTimekeeperNotice({ kind: "seat_ended", matchId: "99999999-9999-4999-8999-999999999999", reason: "swapped" });
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByText(LOADED);
    expect(utils.queryByTestId("home-tk-notice")).toBeNull();
  });
});

describe("DashboardScreen photo nudge (PFA M-2, SHIP AV-4-4)", () => {
  beforeEach(async () => {
    await AsyncStorage.removeItem(photoNudgeKey(mockAthlete.id));
  });

  it("shows once after a first ranked match with no photo, as Home's one red CTA, and stores that it showed", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getDashboardSummary.mockResolvedValue({
      ...mockSummary,
      stats: { wins: 1, losses: 0, draws: 0, win_streak: 1, best_win_streak: 1 },
    });
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("photo-nudge-card");
    expect(utils.getByText("Put a face to your rating")).toBeTruthy();
    expect(utils.getByText("First ranked match")).toBeTruthy();
    expect(utils.queryByText("Your photo")).toBeNull();
    expect(redCtas(utils)).toHaveLength(1);
    await waitFor(async () => expect(await AsyncStorage.getItem(photoNudgeKey(mockAthlete.id))).toBe("shown"));
    utils.unmount();

    // A later visit (a new mount) never shows it again.
    const again = render(React.createElement(DashboardScreen));
    await again.findByText(LOADED);
    await act(async () => undefined);
    expect(again.queryByTestId("photo-nudge-card")).toBeNull();
  });

  it("sits above the Highlights rail, which sits above Recent Activity (SHIP AV-4-4)", async () => {
    mockGetMyHighlights.mockResolvedValue(
      highlightsPage([
        {
          highlightId: "h1",
          matchId: "m-h1",
          matchVideoId: "v-h1",
          version: 2,
          durationS: 28.4,
          posterPath: "h1.jpg",
          readyAt: "2026-10-06T10:00:00Z",
          opponentName: "Demo Red",
          matchType: "ranked",
          outcome: "win",
          playedAt: "2026-10-06T09:00:00Z",
          notifiedAt: null,
          unseen: false,
          origin: null,
        },
      ]),
    );
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("reel-tile-ready:h1");
    await utils.findByTestId("photo-nudge-card");
    const order = utils.root
      .findAll(
        (n: { props: Record<string, unknown> }) =>
          n.props.testID === "photo-nudge-card" || n.props.testID === "reel-carousel-home" || n.props.children === LOADED,
      )
      .map((n: { props: Record<string, unknown> }) =>
        n.props.testID === "photo-nudge-card" ? "nudge" : n.props.testID === "reel-carousel-home" ? "carousel" : "activity",
      )
      .filter((v: string, i: number, a: string[]) => a.indexOf(v) === i);
    expect(order).toEqual(["nudge", "carousel", "activity"]);
  });

  it("never claims a first match after several: the eyebrow is neutral", async () => {
    // mockSummary has 8 ranked matches (5-2-1) and the nudge was never shown.
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByTestId("photo-nudge-card");
    expect(utils.getByText("Your photo")).toBeTruthy();
    expect(utils.queryByText("First ranked match")).toBeNull();
    expect(utils.getByText("Put a face to your rating")).toBeTruthy();
  });

  it("Not now hides it and stores the dismissal", async () => {
    const utils = render(React.createElement(DashboardScreen));
    fireEvent.press(await utils.findByTestId("photo-nudge-not-now"));
    expect(utils.queryByTestId("photo-nudge-card")).toBeNull();
    await waitFor(async () => expect(await AsyncStorage.getItem(photoNudgeKey(mockAthlete.id))).toBe("dismissed"));
  });

  it("the X dismisses it too", async () => {
    const utils = render(React.createElement(DashboardScreen));
    fireEvent.press(await utils.findByLabelText("Dismiss"));
    expect(utils.queryByTestId("photo-nudge-card")).toBeNull();
  });

  it("never shows with a photo, and stays unspent until there is one", async () => {
    mockAthlete.profile_photo_url = "a1/profile.jpg";
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByText(LOADED);
    await act(async () => undefined);
    expect(utils.queryByTestId("photo-nudge-card")).toBeNull();
    expect(await AsyncStorage.getItem(photoNudgeKey(mockAthlete.id))).toBeNull();
  });

  it("never shows before a first ranked match", async () => {
    const queries = require("@jits/shared/api/queries") as QueryMocks;
    queries.getDashboardSummary.mockResolvedValue({
      ...mockSummary,
      stats: { wins: 0, losses: 0, draws: 0, win_streak: 0, best_win_streak: 0 },
    });
    const utils = render(React.createElement(DashboardScreen));
    await utils.findByText(LOADED);
    await act(async () => undefined);
    expect(utils.queryByTestId("photo-nudge-card")).toBeNull();
  });
});
