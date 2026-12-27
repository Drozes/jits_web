/**
 * The strip's data hook (spec 028, 5.2): `get_home_mat` on focus, every 60 s
 * while focused and in the foreground, on return to the foreground and
 * (debounced) on lobby changes; one `browse` reading first through the
 * limiter the Arena shares; a failed read keeps the last list for 2 minutes;
 * nothing of a previous athlete's is ever shown.
 */
import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockPermission = jest.fn();
const mockRequest = jest.fn();
jest.mock("expo-location", () => ({
  getForegroundPermissionsAsync: () => mockPermission(),
  requestForegroundPermissionsAsync: () => mockRequest(),
}));
const mockReading = jest.fn();
jest.mock("@/lib/invites/location", () => ({ readLocationOnce: (...a: unknown[]) => mockReading(...a) }));
const mockBrowse = jest.fn();
const mockNearby = jest.fn();
jest.mock("@jits/shared/api/location", () => ({
  getArenaNearby: (...a: unknown[]) => mockNearby(...a),
  reportBrowsePresence: (...a: unknown[]) => mockBrowse(...a),
}));
jest.mock("@/lib/location/device-location-store", () => ({
  getDeviceLocationOwner: () => "me",
  recordAcceptedReading: jest.fn(),
}));
const mockHomeMat = jest.fn();
jest.mock("@jits/shared/api/home-mat", () => ({ getHomeMat: (...a: unknown[]) => mockHomeMat(...a) }));
let mockLive = false;
jest.mock("@/lib/arena/arena-store", () => ({ useIsArenaLive: () => mockLive }));
let mockFlag = true;
jest.mock("@/lib/arena/match-location-flag", () => ({
  readMatchLocationRequired: () => Promise.resolve(mockFlag),
  markMatchLocationRequired: jest.fn(),
}));
let mockLobby: { ids: Set<string>; known: boolean } = { ids: new Set(), known: true };
jest.mock("@/lib/arena/use-lobby-presence", () => ({
  useLobbyIds: () => mockLobby.ids,
  useLobbyKnown: () => mockLobby.known,
}));

import { __resetArenaNearbyForTests, useArenaNearby } from "@/lib/arena/use-arena-nearby";
import {
  HOME_MAT_DEBOUNCE_MS,
  HOME_MAT_KEEP_MS,
  HOME_MAT_PRESENCE_WAIT_MS,
  HOME_MAT_REFRESH_MS,
  useHomeMat,
} from "@/lib/home-mat/use-home-mat";
import { askDismissalKey } from "@/lib/home-mat/ask-dismissal";

const person = (id: string) => ({
  athlete_id: id,
  display_name: id,
  first_name: id,
  last_name: null,
  profile_photo_url: null,
  current_elo: 1500,
  gym_name: null,
  relation: "friend" as const,
});
const answer = (ids: string[], location = "nearby") => ({
  ok: true,
  data: { location, people: ids.map(person) },
});
const FAILED = { ok: false, error: { hint: "unknown", message: "offline" } };

let appStateHandlers: ((s: string) => void)[] = [];
function setAppState(s: string) {
  Object.defineProperty(AppState, "currentState", { value: s, configurable: true });
}
async function flush() {
  await act(async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  });
}
async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  await flush();
}
async function emitAppState(s: string) {
  setAppState(s);
  await act(async () => {
    for (const h of [...appStateHandlers]) h(s);
  });
  await flush();
}

interface Props {
  athleteId: string;
  focused: boolean;
  nearbyAsk: boolean;
}
const BASE: Props = { athleteId: "me", focused: true, nearbyAsk: true };
function mount(over: Partial<Props> = {}) {
  return renderHook((p: Props) => useHomeMat(p.athleteId, p.focused, p.nearbyAsk), {
    initialProps: { ...BASE, ...over },
  });
}
const ids = (view: ReturnType<typeof useHomeMat>["view"]): string[] =>
  view.kind === "people" ? view.people.map((p) => p.athlete_id) : view.kind === "one" ? [view.person.athlete_id] : [];

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  __resetArenaNearbyForTests();
  await AsyncStorage.clear();
  setAppState("active");
  mockLive = false;
  mockFlag = true;
  mockLobby = { ids: new Set(["ana", "ben"]), known: true };
  appStateHandlers = [];
  jest.spyOn(AppState, "addEventListener").mockImplementation(((_e: string, h: (s: string) => void) => {
    appStateHandlers.push(h);
    return {
      remove: () => {
        appStateHandlers = appStateHandlers.filter((x) => x !== h);
      },
    };
  }) as never);
  jest.spyOn(console, "warn").mockImplementation(() => {});
  mockPermission.mockResolvedValue({ granted: true, canAskAgain: true });
  mockRequest.mockResolvedValue({ granted: true, canAskAgain: true });
  mockReading.mockResolvedValue({ status: "ok", reading: { lat: 1, lng: 2, accuracyM: 12 } });
  mockBrowse.mockResolvedValue({ ok: true, data: { ok: true, verdict: "recorded" } });
  mockNearby.mockResolvedValue({ ok: true, data: { mode: "no_location", onTheMat: [], close: [] } });
  mockHomeMat.mockResolvedValue(answer(["ana", "ben"]));
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("reads", () => {
  it("reads on focus, after one browse reading, and never asks", async () => {
    const order: string[] = [];
    mockBrowse.mockImplementation(async () => {
      order.push("browse");
      return { ok: true, data: {} };
    });
    mockHomeMat.mockImplementation(async () => {
      order.push("read");
      return answer(["ana", "ben"]);
    });
    const { result } = mount();
    expect(result.current.view).toEqual({ kind: "loading" });
    await flush();
    expect(order).toEqual(["browse", "read"]);
    expect(mockReading).toHaveBeenCalledWith({ ask: false });
    expect(mockRequest).not.toHaveBeenCalled();
    expect(ids(result.current.view)).toEqual(["ana", "ben"]);
  });

  it.each([
    ["live", () => (mockLive = true)],
    ["without permission", () => mockPermission.mockResolvedValue({ granted: false, canAskAgain: true })],
    ["with the location flag off", () => (mockFlag = false)],
  ])("sends no browse reading when %s", async (_name, arrange) => {
    arrange();
    mount();
    await flush();
    expect(mockHomeMat).toHaveBeenCalledTimes(1);
    expect(mockBrowse).not.toHaveBeenCalled();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it("still reads when the browse reading throws", async () => {
    mockBrowse.mockRejectedValue(new Error("boom"));
    const { result } = mount();
    await flush();
    expect(ids(result.current.view)).toEqual(["ana", "ben"]);
  });

  it("reads every 60 seconds while focused", async () => {
    mount();
    await flush();
    await advance(HOME_MAT_REFRESH_MS);
    await advance(HOME_MAT_REFRESH_MS);
    expect(mockHomeMat).toHaveBeenCalledTimes(3);
  });

  it("does nothing while not focused, and stops when focus leaves", async () => {
    const { rerender } = mount({ focused: false });
    await advance(HOME_MAT_REFRESH_MS * 3);
    expect(mockHomeMat).not.toHaveBeenCalled();
    expect(mockPermission).not.toHaveBeenCalled();
    rerender({ ...BASE, focused: true });
    await flush();
    rerender({ ...BASE, focused: false });
    await advance(HOME_MAT_REFRESH_MS * 3);
    expect(mockHomeMat).toHaveBeenCalledTimes(1);
    expect(appStateHandlers).toHaveLength(0);
  });

  it("stops in the background and reads again on return", async () => {
    mount();
    await flush();
    await emitAppState("background");
    await advance(HOME_MAT_REFRESH_MS * 3);
    expect(mockHomeMat).toHaveBeenCalledTimes(1);
    await emitAppState("active");
    expect(mockHomeMat).toHaveBeenCalledTimes(2);
    await advance(HOME_MAT_REFRESH_MS);
    expect(mockHomeMat).toHaveBeenCalledTimes(3);
  });

  it("debounces a burst of lobby changes into one read", async () => {
    const { rerender } = mount();
    await flush();
    for (const next of [["ana"], ["ana", "c"], ["ana", "c", "d"]]) {
      mockLobby = { ids: new Set(next), known: true };
      rerender({ ...BASE });
    }
    await advance(HOME_MAT_DEBOUNCE_MS - 1);
    expect(mockHomeMat).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(mockHomeMat).toHaveBeenCalledTimes(2);
  });

  it("runs one more read after a change that lands mid-read", async () => {
    let release: (v: unknown) => void = () => {};
    mockHomeMat.mockImplementationOnce(() => new Promise((r) => (release = r)));
    mount();
    await flush();
    await emitAppState("active");
    expect(mockHomeMat).toHaveBeenCalledTimes(1);
    await act(async () => release(answer(["ana"])));
    await flush();
    expect(mockHomeMat).toHaveBeenCalledTimes(2);
  });

  it("shows only people in the lobby, and follows it without a read", async () => {
    const { result, rerender } = mount();
    await flush();
    mockLobby = { ids: new Set(["ben"]), known: true };
    rerender({ ...BASE });
    expect(ids(result.current.view)).toEqual(["ben"]);
  });
});

describe("failures", () => {
  it("keeps the last good list for 2 minutes, then goes quiet", async () => {
    const { result } = mount();
    await flush();
    mockHomeMat.mockResolvedValue(FAILED);
    await advance(HOME_MAT_REFRESH_MS);
    expect(ids(result.current.view)).toEqual(["ana", "ben"]);
    await advance(HOME_MAT_KEEP_MS - HOME_MAT_REFRESH_MS - 1);
    expect(ids(result.current.view)).toEqual(["ana", "ben"]);
    await advance(1);
    expect(result.current.view).toEqual({ kind: "nobody", reason: "unknown" });
  });

  it("goes quiet at once when the first read fails, and recovers", async () => {
    mockHomeMat.mockResolvedValueOnce(FAILED);
    const { result } = mount();
    await flush();
    expect(result.current.view).toEqual({ kind: "nobody", reason: "unknown" });
    await advance(HOME_MAT_REFRESH_MS);
    expect(ids(result.current.view)).toEqual(["ana", "ben"]);
  });

  it("waits for presence, then stops claiming anything", async () => {
    mockLobby = { ids: new Set(), known: false };
    const { result } = mount();
    await flush();
    expect(result.current.view).toEqual({ kind: "loading" });
    await advance(HOME_MAT_PRESENCE_WAIT_MS);
    expect(result.current.view).toEqual({ kind: "nobody", reason: "unknown" });
  });

  it("holds the last faces across a presence channel loss", async () => {
    const { result, rerender } = mount();
    await flush();
    mockLobby = { ids: new Set(), known: false };
    rerender({ ...BASE });
    expect(ids(result.current.view)).toEqual(["ana", "ben"]);
    await advance(HOME_MAT_KEEP_MS);
    expect(result.current.view).toEqual({ kind: "nobody", reason: "unknown" });
  });
});

describe("account changes", () => {
  it("shows nothing of the previous athlete's after a sign-out and sign-in", async () => {
    const { result, rerender } = mount();
    await flush();
    let release: (v: unknown) => void = () => {};
    mockHomeMat.mockImplementationOnce(() => new Promise((r) => (release = r)));
    await advance(HOME_MAT_REFRESH_MS);
    mockHomeMat.mockResolvedValue(answer(["ben"]));
    rerender({ ...BASE, athleteId: "other" });
    expect(result.current.view).toEqual({ kind: "loading" });
    // The old athlete's late answer is dropped, then the new one is read.
    await act(async () => release(answer(["ana"])));
    await flush();
    expect(ids(result.current.view)).toEqual(["ben"]);
  });

  it("stops everything when the strip goes away", async () => {
    const { unmount } = mount();
    await flush();
    unmount();
    await advance(HOME_MAT_REFRESH_MS * 3);
    expect(mockHomeMat).toHaveBeenCalledTimes(1);
    expect(appStateHandlers).toHaveLength(0);
  });
});

describe("one browse limiter with the Arena", () => {
  it("sends one reading when both read in the same tick", async () => {
    mount();
    renderHook(() =>
      useArenaNearby({ focused: true, isLive: false, locationRequired: true, lobbyKey: "", athleteId: "me" }),
    );
    await flush();
    expect(mockHomeMat).toHaveBeenCalledTimes(1);
    expect(mockNearby).toHaveBeenCalledTimes(1);
    expect(mockBrowse).toHaveBeenCalledTimes(1);
    expect(mockReading).toHaveBeenCalledTimes(1);
  });

  it("does not send again within 30 seconds of the Arena's", async () => {
    const arena = renderHook(() =>
      useArenaNearby({ focused: true, isLive: false, locationRequired: true, lobbyKey: "", athleteId: "me" }),
    );
    await flush();
    arena.unmount();
    await advance(10_000);
    mount();
    await flush();
    expect(mockBrowse).toHaveBeenCalledTimes(1);
    await advance(HOME_MAT_REFRESH_MS);
    expect(mockBrowse).toHaveBeenCalledTimes(2);
  });
});

describe("the location ask", () => {
  beforeEach(() => {
    mockPermission.mockResolvedValue({ granted: false, canAskAgain: true });
    mockHomeMat.mockResolvedValue(answer([], "none"));
  });

  it("asks only from requestNearby, then reads with a browse reading", async () => {
    const { result } = mount();
    await flush();
    expect(result.current.view).toEqual({ kind: "ask", ask: "turn_on" });
    mockRequest.mockImplementation(async () => {
      mockPermission.mockResolvedValue({ granted: true, canAskAgain: true });
      return { granted: true, canAskAgain: true };
    });
    mockHomeMat.mockResolvedValue(answer(["ana"]));
    await act(async () => {
      await result.current.requestNearby();
    });
    await flush();
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockBrowse).toHaveBeenCalledTimes(1);
    expect(ids(result.current.view)).toEqual(["ana"]);
  });

  it("turns into the Settings ask after a permanent refusal", async () => {
    const { result } = mount();
    await flush();
    mockRequest.mockImplementation(async () => {
      mockPermission.mockResolvedValue({ granted: false, canAskAgain: false });
      return { granted: false, canAskAgain: false };
    });
    await act(async () => {
      await result.current.requestNearby();
    });
    expect(result.current.view).toEqual({ kind: "ask", ask: "settings" });
  });

  it("remembers Not now for the athlete", async () => {
    const { result } = mount();
    await flush();
    await act(async () => result.current.dismissAsk());
    expect(result.current.view).toEqual({ kind: "nobody", reason: "known" });
    expect(await AsyncStorage.getItem(askDismissalKey("me"))).not.toBeNull();
    await advance(HOME_MAT_REFRESH_MS);
    expect(result.current.view).toEqual({ kind: "nobody", reason: "known" });
  });

  it("never asks without nearbyAsk", async () => {
    const { result } = mount({ nearbyAsk: false });
    await flush();
    expect(result.current.view).toEqual({ kind: "nobody", reason: "known" });
  });
});
