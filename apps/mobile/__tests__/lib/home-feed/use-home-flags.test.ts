const mockRpc = jest.fn();
jest.mock("@/lib/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, renderHook } from "@testing-library/react-native";
import { runHighlightStoreResets } from "@/lib/highlight/reset-registry";
import { HOME_FLAGS_WAIT_MS, homeFlagsStorageKey, useHomeFlags } from "@/lib/home-feed/use-home-flags";
import { captureAppState } from "../../support/app-state";

const ON = { data: { feed: true, autoplay: true, nearby_ask: false }, error: null };
const OFF = { data: { feed: false, autoplay: false, nearby_ask: false }, error: null };
const PENDING = () => new Promise(() => {});
const flush = () => act(async () => void (await Promise.resolve()));

async function remember(athleteId: string, feed: boolean) {
  await AsyncStorage.setItem(homeFlagsStorageKey(athleteId), JSON.stringify({ feed, autoplay: false, nearbyAsk: false }));
}

const feedOf = (state: ReturnType<typeof useHomeFlags>) => (state.status === "ready" ? state.flags.feed : "loading");

let app: ReturnType<typeof captureAppState>;

beforeEach(async () => {
  jest.useFakeTimers();
  jest.spyOn(console, "warn").mockImplementation(() => {});
  app = captureAppState();
  mockRpc.mockReset();
  await AsyncStorage.clear();
  act(() => runHighlightStoreResets());
});

afterEach(() => {
  app.restore();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("useHomeFlags", () => {
  it("shows nothing until the first answer, then remembers it", async () => {
    mockRpc.mockResolvedValue(ON);
    const { result } = renderHook(() => useHomeFlags("a1"));
    expect(feedOf(result.current)).toBe("loading");
    await flush();
    await flush();
    expect(feedOf(result.current)).toBe(true);
    expect(JSON.parse((await AsyncStorage.getItem(homeFlagsStorageKey("a1"))) as string)).toEqual({
      feed: true,
      autoplay: true,
      nearbyAsk: false,
    });
    expect(mockRpc).toHaveBeenCalledWith("get_home_flags", undefined);
  });

  it("uses the remembered answer while the read is pending", async () => {
    await remember("a1", true);
    mockRpc.mockImplementation(PENDING);
    const { result } = renderHook(() => useHomeFlags("a1"));
    await flush();
    await flush();
    expect(feedOf(result.current)).toBe(true);
    act(() => void jest.advanceTimersByTime(HOME_FLAGS_WAIT_MS * 3));
    expect(feedOf(result.current)).toBe(true);
  });

  it("lets the server override the remembered answer (flag turned off)", async () => {
    await remember("a1", true);
    mockRpc.mockResolvedValue(OFF);
    const { result } = renderHook(() => useHomeFlags("a1"));
    await flush();
    await flush();
    expect(feedOf(result.current)).toBe(false);
  });

  it("keeps each athlete's answer apart", async () => {
    await remember("a1", true);
    mockRpc.mockImplementation(PENDING);
    const { result } = renderHook(() => useHomeFlags("a2"));
    await flush();
    await flush();
    expect(feedOf(result.current)).toBe("loading");
  });

  it("falls back to today's Home after the short wait and does not swap it under the athlete", async () => {
    let answer: (v: unknown) => void = () => {};
    mockRpc.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const { result } = renderHook(() => useHomeFlags("a1"));
    await flush();
    act(() => void jest.advanceTimersByTime(HOME_FLAGS_WAIT_MS - 1));
    expect(feedOf(result.current)).toBe("loading");
    act(() => void jest.advanceTimersByTime(1));
    expect(feedOf(result.current)).toBe(false);
    await act(async () => answer(ON));
    expect(feedOf(result.current)).toBe(false);
    // The next return to the app applies it.
    mockRpc.mockResolvedValue(ON);
    await act(async () => app.returnToApp());
    expect(feedOf(result.current)).toBe(true);
  });

  it("stays on today's Home, with no skeleton, when a return finds no answer either", async () => {
    mockRpc.mockImplementation(PENDING);
    const { result } = renderHook(() => useHomeFlags("a1"));
    await flush();
    act(() => void jest.advanceTimersByTime(HOME_FLAGS_WAIT_MS));
    await act(async () => app.returnToApp());
    expect(feedOf(result.current)).toBe(false);
  });

  it("is off at once when the read fails with nothing remembered", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    const { result } = renderHook(() => useHomeFlags("a1"));
    await flush();
    await flush();
    expect(feedOf(result.current)).toBe(false);
  });

  it("keeps the remembered answer when the read fails", async () => {
    await remember("a1", true);
    mockRpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    const { result } = renderHook(() => useHomeFlags("a1"));
    await flush();
    await flush();
    expect(feedOf(result.current)).toBe(true);
  });

  it("forgets the session's answer on sign-out", async () => {
    mockRpc.mockResolvedValue(ON);
    const { result } = renderHook(() => useHomeFlags("a1"));
    await flush();
    await flush();
    act(() => runHighlightStoreResets());
    expect(feedOf(result.current)).toBe("loading");
  });
});
