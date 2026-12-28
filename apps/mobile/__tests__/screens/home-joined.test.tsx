/**
 * The joined Home (specs/home-feed 5, 5.1, 5.4): the Home route with the real
 * strip, feed, playback hook, engine and reel signing together. Only the
 * network (Supabase, the shared reads, lobby presence) and expo-video are
 * faked, plus the device shims Jest has no native side for.
 */
import * as React from "react";
import { AppState, StyleSheet } from "react-native";
import { act, fireEvent, render, within } from "@testing-library/react-native";
import { NavigationContext } from "@react-navigation/native";

jest.mock("expo-video", () => require("../support/fake-expo-video"));

// ---- device shims ----
const mockPush = jest.fn();
const mockRouter = { push: mockPush, replace: jest.fn(), navigate: jest.fn() };
/** Every mounted focus effect, so the test can blur and focus Home as a pushed route does. */
const mockFocusEffects = new Set<{ run: () => unknown; cleanup?: unknown }>();
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  router: { push: (...a: unknown[]) => mockPush(...a) },
  useFocusEffect: (run: () => unknown) => {
    const R = require("react");
    R.useEffect(() => {
      const entry: { run: () => unknown; cleanup?: unknown } = { run, cleanup: run() };
      mockFocusEffects.add(entry);
      return () => {
        mockFocusEffects.delete(entry);
        if (typeof entry.cleanup === "function") entry.cleanup();
      };
    }, [run]);
  },
}));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  const stub = () => R.createElement(RN.View, { testID: "icon" });
  return new Proxy({}, { get: (_t, prop: string) => (prop === "__esModule" ? true : stub) });
});
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  return { Image: (props: Record<string, unknown>) => R.createElement(RN.View, props) };
});
// A sheet shows its children only while presented, like the real modal.
jest.mock("@gorhom/bottom-sheet", () => {
  const R = require("react");
  const { View, ScrollView } = require("react-native");
  const BottomSheetModal = R.forwardRef((props: { children?: React.ReactNode }, ref: unknown) => {
    const [open, setOpen] = R.useState(false);
    R.useImperativeHandle(ref, () => ({ present: () => setOpen(true), dismiss: () => setOpen(false) }));
    return open ? R.createElement(View, null, props.children) : null;
  });
  const Pass = ({ children }: { children?: React.ReactNode }) => R.createElement(View, null, children);
  return {
    BottomSheetModal,
    BottomSheetView: Pass,
    BottomSheetScrollView: ScrollView,
    BottomSheetBackdrop: () => null,
  };
});
jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3, High: 4 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
}));

// ---- network ----
let mockFeedDown = false;
let mockMatDown = false;
const REFUSED = { data: null, error: { message: "boom" } };
let mockFlags = { feed: true, autoplay: true, nearby_ask: true };
const mockRpc = jest.fn();
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    rpc: (name: string, args?: Record<string, unknown>) => {
      mockRpc(name, args);
      if (name === "get_home_flags") return Promise.resolve({ data: mockFlags, error: null });
      if (name === "get_home_feed") return Promise.resolve(mockFeedDown ? REFUSED : { data: mockPage(), error: null });
      if (name === "get_home_mat") return Promise.resolve(mockMatDown ? REFUSED : { data: mockMat(), error: null });
      return Promise.resolve({ data: null, error: { code: "PGRST202", message: "missing" } });
    },
    storage: {
      from: () => ({
        createSignedUrl: async (path: string) => ({ data: { signedUrl: `https://signed/${path}` }, error: null }),
        createSignedUrls: async (paths: string[]) => ({
          data: paths.map((path) => ({ path, signedUrl: `https://signed/${path}`, error: null })),
          error: null,
        }),
      }),
    },
  },
}));
let mockInvitesOn = false;
const mockLobby = new Set(["a1"]);
jest.mock("@/lib/arena/use-lobby-presence", () => ({
  ...jest.requireActual("@/lib/arena/use-lobby-presence"),
  useLobbyIds: () => mockLobby,
  useLobbyKnown: () => true,
}));
jest.mock("@/components/notifications/notification-bell", () => ({ NotificationBell: () => null }));
jest.mock("@jits/shared/api/highlight-share", () => ({
  ...jest.requireActual("@jits/shared/api/highlight-share"),
  getHighlightFlags: async () => ({ ok: true, data: { clipsEnabled: true, shareEnabled: true, publicEnabled: false } }),
  getPublicHighlights: async () => ({ ok: true, data: { enabled: false, items: [], nextBefore: null, nextBeforeId: null } }),
  getMyHighlights: async () => ({
    ok: true,
    data: { clipsEnabled: true, shareEnabled: true, items: [], nextBefore: null, nextBeforeId: null, inFlight: [] },
  }),
  markHighlightSeen: async () => ({ ok: true, data: null }),
  markPublicHighlightSeen: async () => ({ ok: true, data: null }),
  logHighlightShareEvent: async () => undefined,
}));
jest.mock("@jits/shared/api/queries", () => ({
  getDashboardSummary: jest.fn(async () => ({
    stats: { wins: 5, losses: 2, draws: 1, win_streak: 0, best_win_streak: 4 },
    rank: { current: 7, best: 3 },
    recent_matches: [],
    recent_activity: [],
  })),
  getMyActiveMatch: jest.fn(async () => ({ ok: true, data: null })),
  signPosterKey: jest.fn(async () => null),
}));
jest.mock("@jits/shared/api/timekeeper", () => ({
  ...jest.requireActual("@jits/shared/api/timekeeper"),
  getMyTimekeeping: async () => ({ ok: true, data: { match: null, endedSeat: null } }),
}));
jest.mock("@/lib/match-flow/use-timekeeper-enabled", () => ({
  useTimekeeperEnabled: () => ({ enabled: false, known: true }),
}));
jest.mock("@/lib/practice/use-has-ever-played", () => ({ useHasEverPlayed: () => true }));
jest.mock("@/lib/invites/use-invites-enabled", () => ({
  ...jest.requireActual("@/lib/invites/use-invites-enabled"),
  useInvitesEnabled: () => mockInvitesOn,
}));
jest.mock("@/lib/notifications/handlers", () => ({ markNotificationRouterReady: jest.fn() }));
jest.mock("@/lib/error-tracking/sentry", () => ({
  captureMessage: jest.fn(),
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
}));
const mockAthlete = {
  id: "me",
  display_name: "Alex Mora",
  first_name: "Alex",
  last_name: "Mora",
  current_elo: 1200,
  highest_elo: 1250,
  status: "active",
  // No photo, with matches played: the photo nudge is today's card here.
  profile_photo_url: null,
  primary_gym_id: "g1",
  is_bot: false,
  practice_match_offered_at: null,
  practice_match_completed_at: null,
};
jest.mock("@/lib/auth/hooks", () => ({
  useRequireAthlete: () => ({ user: { id: "u1" }, athlete: mockAthlete, isLoading: false }),
  useAuth: () => ({ refreshAthleteSoft: jest.fn(), athlete: mockAthlete }),
}));
jest.mock("@/lib/auth/auth-context", () => {
  const { createContext } = require("react");
  return { AuthContext: createContext(null) };
});

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import DashboardScreen from "@/app/(app)/(tabs)/(home)/index";
import { __resetArenaStoreForTests, IDLE_ARENA_STATE, publishArenaState } from "@/lib/arena/arena-store";
import { runHighlightStoreResets } from "@/lib/highlight/reset-registry";
import { __resetBlocksForTests } from "@/lib/moderation/block-store";
import { captureAppState } from "../support/app-state";
import { fakePlayers, fakeVideoOptions, resetFakeVideo } from "../support/fake-expo-video";
import { rawPage } from "../support/home-feed";
import RNToast from "react-native-toast-message";

const mockPage = () =>
  rawPage({
    posts: [
      { id: "a", relation: "friend", highlights: 2 },
      { id: "b", athletes: ["kit", "bram"], highlights: 2 },
    ],
  });
const RUFUS = {
  athlete_id: "a1",
  display_name: "Rufus Lee",
  first_name: "Rufus",
  last_name: "Lee",
  profile_photo_url: null,
  current_elo: 1618,
  gym_name: "Mat Club",
  relation: "friend",
};
let mockPeople: (typeof RUFUS)[] = [RUFUS];
const mockMat = () => ({ ok: true, location: "none", people: mockPeople });

/**
 * Where each post's media box is in the window. The list's viewport is 56 to
 * 1278, so "b" sits on its middle and "a" above it: a pick of "b" can only
 * come from the real boxes being measured.
 */
const mediaTops: Record<string, number> = { a: 100, b: 520 };
const native = require("react-native/jest/MockNativeMethods").default;

/** Every expo-location call that asks for, or reads, anything. */
const locationCalls = () => [
  Location.getForegroundPermissionsAsync,
  Location.requestForegroundPermissionsAsync,
  Location.getCurrentPositionAsync,
  Location.getLastKnownPositionAsync,
  Location.watchPositionAsync,
] as unknown as jest.Mock[];

/** Home's place in the navigator: a route pushed over it (the viewer) blurs it. */
const navListeners = { focus: new Set<() => void>(), blur: new Set<() => void>() };
let homeFocused = true;
const navigation = {
  isFocused: () => homeFocused,
  addListener: (event: "focus" | "blur", listener: () => void) => {
    navListeners[event].add(listener);
    return () => navListeners[event].delete(listener);
  },
};
function setHomeFocused(focused: boolean) {
  act(() => {
    homeFocused = focused;
    navListeners[focused ? "focus" : "blur"].forEach((listener) => listener());
    mockFocusEffects.forEach((entry) => {
      if (focused) entry.cleanup = entry.run();
      else {
        if (typeof entry.cleanup === "function") entry.cleanup();
        entry.cleanup = undefined;
      }
    });
  });
}
const Home = () => (
  <NavigationContext.Provider value={navigation as never}>
    <DashboardScreen />
  </NavigationContext.Provider>
);

type Screen = ReturnType<typeof render>;

beforeEach(async () => {
  jest.useFakeTimers();
  await AsyncStorage.clear();
  act(() => runHighlightStoreResets());
  __resetBlocksForTests({ athleteId: "me", loaded: true, settled: true });
  captureAppState();
  (AppState as { currentState: string }).currentState = "active";
  jest.spyOn(console, "warn").mockImplementation(() => {});
  resetFakeVideo();
  // The feed plays an item only once it reports it loaded, as the native player does.
  fakeVideoOptions.sourceLoadOnReplace = true;
  mockRpc.mockClear();
  mockPush.mockClear();
  locationCalls().forEach((call) => call.mockClear());
  mockFocusEffects.clear();
  homeFocused = true;
  mockFlags = { feed: true, autoplay: true, nearby_ask: true };
  mockPeople = [RUFUS];
  mockFeedDown = false;
  mockMatDown = false;
  mockInvitesOn = false;
  (native.measureInWindow as jest.Mock).mockImplementation(function (
    this: { props: { children?: React.ReactNode } },
    done: (x: number, y: number, width: number, height: number) => void,
  ) {
    for (const child of React.Children.toArray(this.props.children)) {
      const id = (child as React.ReactElement<{ postId?: string }>).props?.postId;
      if (id) done(16, mediaTops[id], 358, 448);
    }
  });
});

afterEach(() => {
  (native.measureInWindow as jest.Mock).mockReset();
  act(() => __resetArenaStoreForTests());
  jest.useRealTimers();
});

const advance = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

async function renderHome(): Promise<Screen> {
  const screen = render(<Home />);
  for (let i = 0; i < 5; i++) await advance(200);
  return screen;
}

const playing = () => fakePlayers.filter((p) => p.playing).map((p) => p.source?.uri);
const REEL_B = "https://signed/b/kit/h-b.mp4";
const rpcNames = () => mockRpc.mock.calls.map(([name]) => name as string);
const stripHeightNow = (screen: Screen) => StyleSheet.flatten(screen.getByTestId("home-mat-strip").props.style).height;

it("flag off draws today's Home and reads neither the strip, the feed nor location", async () => {
  mockFlags = { feed: false, autoplay: true, nearby_ask: true };
  const screen = await renderHome();
  await advance(70_000); // past the strip's poll
  expect(screen.getByText("Recent Activity")).toBeTruthy();
  expect(screen.queryByTestId("home-feed")).toBeNull();
  expect(screen.queryByTestId("home-mat-strip")).toBeNull();
  expect(rpcNames()).toContain("get_home_flags");
  expect(rpcNames()).not.toContain("get_home_feed");
  expect(rpcNames()).not.toContain("get_home_mat");
  for (const call of locationCalls()) expect(call).not.toHaveBeenCalled();
  expect(fakePlayers).toHaveLength(0);
});

it("flag on draws the header, today's cards, the strip, the switch and then the feed", async () => {
  const screen = await renderHome();
  expect(rpcNames()).toEqual(expect.arrayContaining(["get_home_feed", "get_home_mat"]));
  const wanted = ["header-elo-value", "photo-nudge-card", "home-mat-strip", "home-scope", "home-post-a", "home-post-b"];
  const drawn = screen.UNSAFE_root
    .findAll((n: { type: unknown; props: { testID?: string } }) => typeof n.type === "string" && wanted.includes(n.props.testID ?? ""))
    .map((n: { props: { testID?: string } }) => n.props.testID);
  expect(drawn).toEqual(wanted);
  expect(within(screen.getByTestId("home-mat-strip")).getByText("Rufus")).toBeTruthy();
  // The same mock the flag-off case watches: the new Home does read the permission.
  expect(Location.getForegroundPermissionsAsync).toHaveBeenCalled();
});

it("plays the settled post, muted, over its own poster", async () => {
  const screen = await renderHome();
  expect(playing()).toEqual([REEL_B]);
  expect(fakePlayers).toHaveLength(1);
  expect(fakePlayers[0].muted).toBe(true);
  // The layer is hidden from screen readers, so the query has to ask for it.
  const layer = (id: string) =>
    within(screen.getByTestId(`home-post-media-${id}`)).queryByTestId("feed-silent-video", { includeHiddenElements: true });
  expect(layer("b")).toBeTruthy();
  expect(layer("a")).toBeNull();
  expect(screen.getByTestId("home-post-poster-b", { includeHiddenElements: true })).toBeTruthy();
});

it("autoplay off draws the feed with no player", async () => {
  mockFlags = { feed: true, autoplay: false, nearby_ask: true };
  const screen = await renderHome();
  expect(screen.getByTestId("home-post-b")).toBeTruthy();
  expect(fakePlayers).toHaveLength(0);
});

it("stops under each of the strip's sheets, and plays again once it is closed", async () => {
  const screen = await renderHome();
  expect(playing()).toEqual([REEL_B]);

  fireEvent.press(screen.getByLabelText("Rufus Lee, your friend, on the mat. Open"));
  expect(screen.getByTestId("home-mat-face-sheet")).toBeTruthy();
  expect(playing()).toEqual([]);
  fireEvent.press(screen.getByTestId("home-mat-face-arena"));
  await advance(1000);
  expect(playing()).toEqual([REEL_B]);

  fireEvent.press(screen.getByTestId("home-mat-ask-square"));
  expect(screen.getByTestId("home-mat-ask-sheet")).toBeTruthy();
  expect(playing()).toEqual([]);
  fireEvent.press(screen.getByLabelText("Close"));
  await advance(1000);
  expect(playing()).toEqual([REEL_B]);
});

it("stops under an incoming challenge, and plays while it is set aside with Later", async () => {
  const screen = await renderHome();
  expect(playing()).toEqual([REEL_B]);
  const incoming = { challengeId: "c1", challengerId: "a1", challengerName: "Rufus Lee", createdAt: new Date().toISOString() };
  const prompt = async (incomingTucked: boolean) => {
    act(() =>
      publishArenaState({ ...IDLE_ARENA_STATE, incoming: incoming as never, incomingCount: 1, incomingTucked }),
    );
    await advance(1000);
  };
  await prompt(false); // up
  expect(playing()).toEqual([]);
  await prompt(true); // "Later"
  expect(playing()).toEqual([REEL_B]);
  await prompt(false); // reopened from the chip
  expect(playing()).toEqual([]);
  expect(screen.getByTestId("home-feed")).toBeTruthy();
});

it("stops when the viewer takes over from Home, and plays again on return", async () => {
  const screen = await renderHome();
  expect(playing()).toEqual([REEL_B]);
  fireEvent.press(screen.getByTestId("home-post-media-b"));
  await advance(100);
  expect(mockPush).toHaveBeenCalled();
  // The viewer is a route: Home loses focus.
  setHomeFocused(false);
  expect(playing()).toEqual([]);
  await advance(2000);
  expect(playing()).toEqual([]);
  setHomeFocused(true);
  await advance(1000);
  expect(playing()).toEqual([REEL_B]);
});

it("the strip keeps one height from loading through the ask and Not now", async () => {
  mockPeople = [];
  const screen = render(<Home />);
  await advance(0);
  const first = stripHeightNow(screen);
  for (let i = 0; i < 5; i++) await advance(200);
  expect(screen.getByTestId("home-mat-ask")).toBeTruthy();
  expect(stripHeightNow(screen)).toBe(first);
  fireEvent.press(screen.getByTestId("home-mat-ask-not-now"));
  await advance(200);
  expect(screen.getByTestId("home-mat-nobody")).toBeTruthy();
  expect(stripHeightNow(screen)).toBe(first);
});

it("with nobody on the mat, the invite is the strip's button and never a card", async () => {
  mockInvitesOn = true;
  mockFlags = { feed: true, autoplay: true, nearby_ask: false };
  mockPeople = [];
  const screen = await renderHome();
  expect(screen.queryByTestId("home-invite-card")).toBeNull();
  expect(screen.queryByText(/Got a training partner/)).toBeNull();
  const button = within(screen.getByTestId("home-mat-strip")).getByLabelText("Invite a training partner");
  fireEvent.press(button);
  expect(mockPush).toHaveBeenCalledWith("/invite?from=home");
});

it("with somebody on the mat there is no invite on the new Home at all", async () => {
  mockInvitesOn = true;
  const screen = await renderHome();
  expect(screen.queryByTestId("home-invite-card")).toBeNull();
  expect(screen.queryByLabelText("Invite a training partner")).toBeNull();
});

it("flag off keeps the invite card on today's Home", async () => {
  mockInvitesOn = true;
  mockFlags = { feed: false, autoplay: true, nearby_ask: true };
  const screen = await renderHome();
  expect(screen.getByTestId("home-invite-card")).toBeTruthy();
});

it("says a failed pull once, and nothing when only the strip's own read fails", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  const show = jest.spyOn(RNToast, "show").mockImplementation(() => {});
  const screen = await renderHome();
  const pull = async () => {
    await act(async () => void screen.getByTestId("home-feed").props.refreshControl.props.onRefresh());
    await advance(200);
  };
  mockMatDown = true;
  await advance(70_000); // the strip's poll fails
  await pull();
  expect(rpcNames().filter((n) => n === "get_home_mat").length).toBeGreaterThan(1);
  expect(show).not.toHaveBeenCalled();
  mockFeedDown = true;
  await advance(70_000); // both polls fail, quietly
  expect(show).not.toHaveBeenCalled();
  await pull();
  expect(show.mock.calls.map(([p]) => p.text1)).toEqual(["Could not refresh"]);
  show.mockRestore();
});
