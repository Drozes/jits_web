/**
 * The strip's data hook (spec 028, 5.2): `get_home_mat` on focus, every 60 s
 * while focused and in the foreground, on return to the foreground and
 * (debounced) on lobby changes; no read waits for location; one `browse`
 * reading goes beside it through the limiter the Arena shares, and an
 * accepted one is followed by one more read; a failed read keeps the last
 * list for 2 minutes; nothing of a previous athlete's is ever shown.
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
const mockFlag = jest.fn();
jest.mock("@/lib/arena/match-location-flag", () => ({
  readMatchLocationRequired: () => mockFlag(),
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
  HOME_MAT_EMPTY_HOLD_MS,
  HOME_MAT_GRANT_HOLD_MS,
  HOME_MAT_KEEP_MS,
  HOME_MAT_LOCATE_MS,
  HOME_MAT_PRESENCE_WAIT_MS,
  HOME_MAT_REFRESH_MS,
  HOME_MAT_SERVER_CACHE_MS,
  useHomeMat,
} from "@/lib/home-mat/use-home-mat";
import { __resetAskDismissalForTests, askDismissalKey } from "@/lib/home-mat/ask-dismissal";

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
const OK_FIX = { status: "ok", reading: { lat: 1, lng: 2, accuracyM: 12 } };
const NO_FIX = { status: "unavailable", reason: "timeout" };
const ACCEPTED = { ok: true, data: { ok: true, verdict: "recorded" } };

/** A promise the test settles. */
function deferred<T = unknown>() {
  let resolve: (v: T) => void = () => {};
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}
async function settle<T>(d: { resolve: (v: T) => void }, value: T) {
  await act(async () => d.resolve(value));
  await flush();
}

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
  __resetAskDismissalForTests();
  await AsyncStorage.clear();
  setAppState("active");
  mockLive = false;
  mockFlag.mockResolvedValue(true);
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
  mockReading.mockResolvedValue(OK_FIX);
  mockBrowse.mockResolvedValue(ACCEPTED);
  mockNearby.mockResolvedValue({ ok: true, data: { mode: "no_location", onTheMat: [], close: [] } });
  mockHomeMat.mockResolvedValue(answer(["ana", "ben"]));
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("reads", () => {
  it("reads on focus with one browse reading beside it, and never asks", async () => {
    const order: string[] = [];
    mockBrowse.mockImplementation(async () => {
      order.push("browse");
      return ACCEPTED;
    });
    mockHomeMat.mockImplementation(async () => {
      order.push("read");
      return answer(["ana", "ben"]);
    });
    const { result } = mount();
    expect(result.current.view).toEqual({ kind: "loading" });
    await flush();
    // The read goes first; the accepted reading is followed by one more.
    await advance(HOME_MAT_SERVER_CACHE_MS);
    expect(order).toEqual(["read", "browse", "read"]);
    expect(mockReading).toHaveBeenCalledWith({ ask: false });
    expect(mockRequest).not.toHaveBeenCalled();
    expect(ids(result.current.view)).toEqual(["ana", "ben"]);
  });

  it.each([
    ["live", () => (mockLive = true)],
    ["without permission", () => mockPermission.mockResolvedValue({ granted: false, canAskAgain: true })],
    ["with the location flag off", () => mockFlag.mockResolvedValue(false)],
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
    mockLive = true;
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
    mockLive = true;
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
    mockLive = true;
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
    mockLive = true;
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
    mockLive = true;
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

  it("holds the last faces for only 10 seconds after the presence channel drops", async () => {
    const { result, rerender } = mount();
    await flush();
    mockLobby = { ids: new Set(), known: false };
    rerender({ ...BASE });
    await advance(HOME_MAT_PRESENCE_WAIT_MS - 1);
    expect(ids(result.current.view)).toEqual(["ana", "ben"]);
    await advance(1);
    expect(HOME_MAT_PRESENCE_WAIT_MS).toBe(10_000);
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
    mockLive = true;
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
    await advance(HOME_MAT_SERVER_CACHE_MS);
    // The strip joined the Arena's send, or the other way round, and both heard it was accepted.
    expect(mockHomeMat).toHaveBeenCalledTimes(2);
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
    // Skipped by the limit: nothing new to re-read for.
    expect(mockHomeMat).toHaveBeenCalledTimes(1);
    // The next 60 s read tries again, past the limit by then.
    await advance(HOME_MAT_REFRESH_MS - 1);
    expect(mockBrowse).toHaveBeenCalledTimes(1);
    await advance(1);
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
    mockPermission.mockClear();
    await act(async () => {
      await result.current.requestNearby();
    });
    expect(mockPermission).not.toHaveBeenCalled();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it("does not prompt when nearbyAsk is turned off while the request is starting", async () => {
    const { result, rerender } = mount();
    await flush();
    const permission = deferred();
    mockPermission.mockReturnValueOnce(permission.promise);
    let done: Promise<void> = Promise.resolve();
    act(() => {
      done = result.current.requestNearby();
    });
    rerender({ ...BASE, nearbyAsk: false });
    await settle(permission, { granted: false, canAskAgain: true });
    await act(() => done);
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it("stays dismissed when the write fails", async () => {
    const { result, rerender } = mount();
    await flush();
    jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("disk"));
    await act(async () => result.current.dismissAsk());
    // A fresh visit reads the gate again.
    rerender({ ...BASE, focused: false });
    rerender({ ...BASE });
    await flush();
    expect(result.current.view).toEqual({ kind: "nobody", reason: "known" });
  });
});

describe("a focus reading that got nothing", () => {
  it("is tried again with the next 60 s read after no fix, once", async () => {
    mockReading.mockResolvedValue(NO_FIX);
    mount();
    await flush();
    await advance(HOME_MAT_REFRESH_MS - 1);
    expect(mockReading).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(mockReading).toHaveBeenCalledTimes(2);
    // The retry got nothing too: no third try before the 100 s reading.
    await advance(HOME_MAT_LOCATE_MS - HOME_MAT_REFRESH_MS - 1);
    expect(mockReading).toHaveBeenCalledTimes(2);
  });

  it("is tried again after it was not sent", async () => {
    mockLive = true;
    const { rerender } = mount();
    await flush();
    expect(mockReading).not.toHaveBeenCalled();
    mockLive = false;
    rerender({ ...BASE });
    await advance(HOME_MAT_REFRESH_MS);
    expect(mockReading).toHaveBeenCalledTimes(1);
    expect(mockBrowse).toHaveBeenCalledTimes(1);
  });

  it("is not tried again after the server refused it", async () => {
    mockBrowse.mockResolvedValue({ ok: true, data: { ok: false, code: "accuracy_too_low" } });
    mount();
    await flush();
    await advance(HOME_MAT_REFRESH_MS);
    expect(mockReading).toHaveBeenCalledTimes(1);
  });
});

describe("a gate read that was out when the athlete acted", () => {
  it("does not undo Not now", async () => {
    mockPermission.mockResolvedValue({ granted: false, canAskAgain: true });
    mockHomeMat.mockResolvedValue(answer([], "none"));
    const { result } = mount();
    await flush();
    const permission = deferred();
    mockPermission.mockReturnValueOnce(permission.promise);
    // The poll's read starts: it has already asked the dismissal and got "no".
    await advance(HOME_MAT_REFRESH_MS);
    await act(async () => result.current.dismissAsk());
    await settle(permission, { granted: false, canAskAgain: true });
    expect(result.current.view).toEqual({ kind: "nobody", reason: "known" });
  });
});

describe("location granted from the ask", () => {
  const GRANTED = { granted: true, canAskAgain: true };
  beforeEach(() => {
    mockPermission.mockResolvedValue({ granted: false, canAskAgain: true });
    mockHomeMat.mockResolvedValue(answer([], "none"));
    mockRequest.mockImplementation(async () => {
      mockPermission.mockResolvedValue(GRANTED);
      return GRANTED;
    });
  });

  async function mountAsking() {
    const kinds: string[] = [];
    const hook = renderHook(() => {
      const value = useHomeMat("me", true, true);
      kinds.push(value.view.kind);
      return value;
    });
    await flush();
    expect(hook.result.current.view).toEqual({ kind: "ask", ask: "turn_on" });
    kinds.length = 0;
    return { ...hook, kinds };
  }
  async function grant(result: { current: ReturnType<typeof useHomeMat> }) {
    await act(async () => {
      await result.current.requestNearby();
    });
    await flush();
  }

  it("goes from the ask to a skeleton to the faces, never through nobody", async () => {
    const fix = deferred();
    mockReading.mockReturnValue(fix.promise);
    const { result, kinds } = await mountAsking();
    await grant(result);
    await advance(HOME_MAT_EMPTY_HOLD_MS * 2);
    expect(result.current.view).toEqual({ kind: "loading" });
    mockHomeMat.mockResolvedValue(answer(["ana"]));
    await settle(fix, OK_FIX);
    expect(ids(result.current.view)).toEqual(["ana"]);
    expect(kinds).not.toContain("nobody");
  });

  it("holds through the foreground read the closing prompt causes", async () => {
    mockReading.mockReturnValue(deferred().promise);
    mockRequest.mockImplementation(async () => {
      mockPermission.mockResolvedValue(GRANTED);
      // The system prompt: inactive while it is up, active before the answer lands.
      await emitAppState("inactive");
      await emitAppState("active");
      return GRANTED;
    });
    const { result, kinds } = await mountAsking();
    await grant(result);
    await advance(HOME_MAT_EMPTY_HOLD_MS * 2);
    expect(result.current.view).toEqual({ kind: "loading" });
    expect(kinds).not.toContain("nobody");
  });

  it("holds for a grant made in Settings", async () => {
    mockPermission.mockResolvedValue({ granted: false, canAskAgain: false });
    mockReading.mockReturnValue(deferred().promise);
    const { result } = mount();
    await flush();
    expect(result.current.view).toEqual({ kind: "ask", ask: "settings" });
    mockPermission.mockResolvedValue(GRANTED);
    await emitAppState("background");
    await emitAppState("active");
    expect(result.current.view).toEqual({ kind: "loading" });
  });

  it("says nobody as soon as the reading comes to nothing", async () => {
    const fix = deferred();
    mockReading.mockReturnValue(fix.promise);
    const { result } = await mountAsking();
    await grant(result);
    await settle(fix, NO_FIX);
    expect(result.current.view).toEqual({ kind: "nobody", reason: "known" });
  });

  it("gives up after the longest a fix takes", async () => {
    mockReading.mockReturnValue(deferred().promise);
    const { result } = await mountAsking();
    await grant(result);
    await advance(HOME_MAT_GRANT_HOLD_MS - 1);
    expect(result.current.view).toEqual({ kind: "loading" });
    await advance(1);
    expect(result.current.view).toEqual({ kind: "nobody", reason: "known" });
  });
});

describe("a read that hangs", () => {
  it("does not delay the next athlete, and is dropped when it lands", async () => {
    mockLive = true;
    const hung = deferred();
    mockHomeMat.mockReturnValueOnce(hung.promise);
    const { result, rerender } = mount();
    await flush();
    mockHomeMat.mockResolvedValue(answer(["ben"]));
    rerender({ ...BASE, athleteId: "other" });
    await flush();
    expect(ids(result.current.view)).toEqual(["ben"]);
    await settle(hung, answer(["ana"]));
    expect(ids(result.current.view)).toEqual(["ben"]);
    await advance(HOME_MAT_REFRESH_MS);
    expect(ids(result.current.view)).toEqual(["ben"]);
  });

  it("cannot overwrite a newer read of the same athlete after switching back", async () => {
    mockLive = true;
    const hung = deferred();
    mockHomeMat.mockReturnValueOnce(hung.promise);
    const { result, rerender } = mount();
    await flush();
    rerender({ ...BASE, athleteId: "other" });
    await flush();
    mockHomeMat.mockResolvedValue(answer(["ben"]));
    rerender({ ...BASE });
    await flush();
    await settle(hung, answer(["ana"]));
    expect(ids(result.current.view)).toEqual(["ben"]);
  });
});

describe("the location step beside the read", () => {
  it("shows the first answer while the location fix is still out", async () => {
    mockReading.mockReturnValue(deferred().promise);
    const { result } = mount();
    await flush();
    expect(mockReading).toHaveBeenCalledTimes(1);
    expect(ids(result.current.view)).toEqual(["ana", "ben"]);
  });

  it("follows an accepted reading with exactly one more read, without a second reading", async () => {
    mockHomeMat.mockResolvedValue(answer(["ana"], "none"));
    mount();
    await flush();
    await advance(HOME_MAT_SERVER_CACHE_MS * 2);
    expect(mockHomeMat).toHaveBeenCalledTimes(2);
    expect(mockFlag).toHaveBeenCalledTimes(1);
    expect(mockBrowse).toHaveBeenCalledTimes(1);
  });

  it("waits out the server's cache when the first answer was already nearby", async () => {
    mount();
    await flush();
    await advance(HOME_MAT_SERVER_CACHE_MS - 1);
    expect(mockHomeMat).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(mockHomeMat).toHaveBeenCalledTimes(2);
    await advance(HOME_MAT_SERVER_CACHE_MS * 2);
    expect(mockHomeMat).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["refused", () => mockBrowse.mockResolvedValue({ ok: true, data: { ok: false, code: "accuracy_too_low" } })],
    ["failed", () => mockBrowse.mockResolvedValue(FAILED)],
    ["not taken", () => mockReading.mockResolvedValue(NO_FIX)],
  ])("reads once when the reading is %s", async (_name, arrange) => {
    arrange();
    mount();
    await flush();
    await advance(HOME_MAT_SERVER_CACHE_MS * 2);
    expect(mockHomeMat).toHaveBeenCalledTimes(1);
  });

  it("merges the second read with a queued one", async () => {
    const first = deferred();
    const fix = deferred();
    mockHomeMat.mockReturnValueOnce(first.promise);
    mockReading.mockReturnValue(fix.promise);
    const { rerender } = mount();
    await flush();
    mockLobby = { ids: new Set(["ana"]), known: true };
    rerender({ ...BASE });
    await advance(HOME_MAT_DEBOUNCE_MS);
    await settle(fix, OK_FIX);
    expect(mockHomeMat).toHaveBeenCalledTimes(1);
    await settle(first, answer(["ana", "ben"], "none"));
    await advance(HOME_MAT_SERVER_CACHE_MS * 2);
    expect(mockHomeMat).toHaveBeenCalledTimes(2);
  });

  it("keeps the first list when the second read fails", async () => {
    mockHomeMat.mockResolvedValueOnce(answer(["ana", "ben"], "none")).mockResolvedValue(FAILED);
    const { result } = mount();
    await flush();
    expect(mockHomeMat).toHaveBeenCalledTimes(2);
    expect(ids(result.current.view)).toEqual(["ana", "ben"]);
  });

  it("re-reads after joining a send the Arena had pending", async () => {
    const fix = deferred();
    mockReading.mockReturnValue(fix.promise);
    mockHomeMat.mockResolvedValue(answer(["ana"], "none"));
    renderHook(() =>
      useArenaNearby({ focused: true, isLive: false, locationRequired: true, lobbyKey: "", athleteId: "me" }),
    );
    await flush();
    mount();
    await flush();
    expect(mockHomeMat).toHaveBeenCalledTimes(1);
    await settle(fix, OK_FIX);
    expect(mockReading).toHaveBeenCalledTimes(1);
    expect(mockHomeMat).toHaveBeenCalledTimes(2);
  });
});

describe("an empty first list with a reading out", () => {
  beforeEach(() => mockHomeMat.mockResolvedValue(answer([], "none")));

  it("stays a skeleton for up to 1.5 seconds", async () => {
    mockReading.mockReturnValue(deferred().promise);
    const { result } = mount();
    await flush();
    await advance(HOME_MAT_EMPTY_HOLD_MS - 1);
    expect(result.current.view).toEqual({ kind: "loading" });
    await advance(1);
    expect(HOME_MAT_EMPTY_HOLD_MS).toBe(1_500);
    expect(result.current.view).toEqual({ kind: "nobody", reason: "known" });
  });

  it("says nobody at once when the reading comes to nothing", async () => {
    const fix = deferred();
    mockReading.mockReturnValue(fix.promise);
    const { result } = mount();
    await flush();
    expect(result.current.view).toEqual({ kind: "loading" });
    await settle(fix, NO_FIX);
    expect(result.current.view).toEqual({ kind: "nobody", reason: "known" });
  });

  it("goes from skeleton to faces when the second read finds someone", async () => {
    const fix = deferred();
    mockReading.mockReturnValue(fix.promise);
    mockHomeMat.mockResolvedValueOnce(answer([], "none")).mockResolvedValue(answer(["ana"]));
    const kinds: string[] = [];
    const { result } = renderHook(() => {
      const value = useHomeMat("me", true, true);
      kinds.push(value.view.kind);
      return value;
    });
    await flush();
    await settle(fix, OK_FIX);
    expect(ids(result.current.view)).toEqual(["ana"]);
    expect(kinds).not.toContain("nobody");
  });

  it("does not return to a skeleton on a later empty answer", async () => {
    const { result } = mount();
    await flush();
    await advance(HOME_MAT_EMPTY_HOLD_MS);
    mockReading.mockReturnValue(deferred().promise);
    await emitAppState("background");
    await advance(HOME_MAT_REFRESH_MS);
    await emitAppState("active");
    expect(result.current.view).toEqual({ kind: "nobody", reason: "known" });
  });
});

describe("nothing is located or read off screen", () => {
  const leave: [string, (rerender: (p: Props) => void) => Promise<void> | void][] = [
    ["Home loses focus", (rerender) => rerender({ ...BASE, focused: false })],
    ["the app goes to the background", () => emitAppState("background")],
    ["the app turns inactive", () => emitAppState("inactive")],
    ["the viewer goes live", (rerender) => {
      mockLive = true;
      rerender({ ...BASE });
    }],
  ];

  it.each(leave)("takes no fix when %s while the flag is being read", async (_name, go) => {
    const flag = deferred<boolean>();
    mockFlag.mockReturnValue(flag.promise);
    const { rerender } = mount();
    await flush();
    await go(rerender);
    await settle(flag, true);
    expect(mockReading).not.toHaveBeenCalled();
    expect(mockBrowse).not.toHaveBeenCalled();
  });

  it.each(leave.slice(0, 3))("sends no reading when %s during the fix", async (_name, go) => {
    const fix = deferred();
    mockReading.mockReturnValue(fix.promise);
    const { rerender } = mount();
    await flush();
    await go(rerender);
    await settle(fix, OK_FIX);
    expect(mockBrowse).not.toHaveBeenCalled();
  });

  it.each(leave.slice(0, 3))("sends no read when %s before the request", async (_name, go) => {
    const permission = deferred();
    mockPermission.mockReturnValueOnce(permission.promise);
    const { rerender } = mount();
    await flush();
    await go(rerender);
    await settle(permission, { granted: true, canAskAgain: true });
    expect(mockHomeMat).not.toHaveBeenCalled();
  });
});

describe("battery", () => {
  it("takes a reading on focus, then at most every 100 seconds, not with each poll", async () => {
    mount();
    await flush();
    expect(HOME_MAT_LOCATE_MS).toBe(100_000);
    expect(mockReading).toHaveBeenCalledTimes(1);
    await advance(HOME_MAT_LOCATE_MS - 1);
    expect(mockReading).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(mockReading).toHaveBeenCalledTimes(2);
    await advance(HOME_MAT_LOCATE_MS);
    expect(mockReading).toHaveBeenCalledTimes(3);
  });

  it("takes one on each return to the foreground", async () => {
    mount();
    await flush();
    await emitAppState("background");
    await advance(HOME_MAT_LOCATE_MS * 3);
    expect(mockReading).toHaveBeenCalledTimes(1);
    await emitAppState("active");
    expect(mockReading).toHaveBeenCalledTimes(2);
  });
});

describe("an answer older than 2 minutes", () => {
  async function leaveAndReturn(how: "focus" | "background") {
    const hook = mount();
    await flush();
    if (how === "focus") hook.rerender({ ...BASE, focused: false });
    else await emitAppState("background");
    await advance(HOME_MAT_KEEP_MS);
    const next = deferred();
    mockHomeMat.mockReturnValue(next.promise);
    if (how === "focus") hook.rerender({ ...BASE });
    else await emitAppState("active");
    await flush();
    return { ...hook, next };
  }

  it.each(["focus", "background"] as const)("is a skeleton on return (%s), never faces", async (how) => {
    const { result, next } = await leaveAndReturn(how);
    expect(result.current.view).toEqual({ kind: "loading" });
    await settle(next, FAILED);
    expect(result.current.view).toEqual({ kind: "nobody", reason: "unknown" });
  });

  it("is not said as nobody either", async () => {
    mockHomeMat.mockResolvedValue(answer([]));
    const { result } = await leaveAndReturn("focus");
    expect(result.current.view).toEqual({ kind: "loading" });
  });

  it("is still shown when younger", async () => {
    const hook = mount();
    await flush();
    hook.rerender({ ...BASE, focused: false });
    await advance(HOME_MAT_KEEP_MS - 1);
    mockHomeMat.mockReturnValue(deferred().promise);
    hook.rerender({ ...BASE });
    expect(ids(hook.result.current.view)).toEqual(["ana", "ben"]);
  });
});

describe("presence and the athlete", () => {
  it("does not use the lobby set held for another athlete", async () => {
    const { result, rerender } = mount();
    await flush();
    mockLobby = { ids: new Set(), known: false };
    rerender({ ...BASE, athleteId: "other" });
    await flush();
    expect(result.current.view).toEqual({ kind: "loading" });
    await advance(HOME_MAT_PRESENCE_WAIT_MS);
    expect(result.current.view).toEqual({ kind: "nobody", reason: "unknown" });
  });
});
