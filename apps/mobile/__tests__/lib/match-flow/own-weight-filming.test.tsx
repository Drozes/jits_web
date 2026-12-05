/**
 * "Film from your phone too": the card's inputs (slice B; CONTRACT.md part 2
 * section 6.5; plan 3.2 row P-TKS-03 "a state table for the card"; 5.4 OFF
 * memory, film card at the cap, funnel event at Ready; TA-10):
 *  - ON by default with permission, current consent, room and under the cap;
 *  - the free-space check runs at face-off open whatever the switch, and the
 *    alert stays when the athlete turns it on anyway;
 *  - at the cap: OFF with no switch (the shipped preflight);
 *  - 3 OFFs in a row on the device start it OFF; ON resets the run;
 *  - Ready freezes it ("YOUR PHONE FILMS THIS MATCH") and logs the card state once;
 *  - RECORDING_OPTIN_KEY is never read or written;
 *  - disabled, it does nothing at all (no preflight, no disk read).
 */
import { act, renderHook } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const mockFreeDisk = jest.fn();
jest.mock("expo-file-system/legacy", () => ({ getFreeDiskStorageAsync: () => mockFreeDisk() }));
const mockPreflight = jest.fn();
jest.mock("@jits/shared/api/match-video-upload", () => ({
  canUploadMatchVideo: (...a: unknown[]) => mockPreflight(...a),
  setMatchRecordingIntent: jest.fn(async () => ({ ok: true, data: undefined })),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
const mockCapture = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({ captureMessage: (...a: unknown[]) => mockCapture(...a) }));

import { useOwnWeightFilming, type OwnWeightFilmingParams } from "@/lib/match-flow/own-weight-filming";
import {
  FILM_CARD_OFF_RUN_KEY,
  __resetFilmCardStoreForTests,
  publishFilmCamera,
  setFilmCardOn,
} from "@/lib/match-flow/own-weight-film-store";
import { RECORDING_OPTIN_KEY } from "@/lib/match-flow/recording-optin";
import { __resetAiConsentForTests } from "@/lib/moderation/ai-consent";
import { FILM_CARD_AT_READY_EVENT } from "@/lib/match-flow/timekeeper-telemetry";

const GB = 1024 * 1024 * 1024;
const params = (o: Partial<OwnWeightFilmingParams> = {}): OwnWeightFilmingParams => ({
  matchId: "M1",
  athleteId: "me",
  enabled: true,
  mode: "two_athlete",
  durationSeconds: 360,
  myReady: false,
  ...o,
});

async function flush() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

async function mount(o: Partial<OwnWeightFilmingParams> = {}, camera: { granted: boolean; canAskAgain: boolean } | null = { granted: true, canAskAgain: true }) {
  const hook = renderHook((p: OwnWeightFilmingParams) => useOwnWeightFilming(p), { initialProps: params(o) });
  if (camera !== undefined) act(() => publishFilmCamera(o.matchId ?? "M1", camera));
  await flush();
  return hook;
}

beforeEach(async () => {
  __resetFilmCardStoreForTests();
  await AsyncStorage.clear();
  jest.clearAllMocks();
  mockFreeDisk.mockResolvedValue(10 * GB);
  mockPreflight.mockResolvedValue({ ok: true, data: { allowed: true, reason: null } });
  __resetAiConsentForTests({ athleteId: "me", consentAt: "2026-10-14T12:00:00Z", known: true });
});

describe("the default rule", () => {
  it("permission and current consent and room and under the cap: ON, recording, no alert", async () => {
    const { result } = await mount();
    expect(result.current).toMatchObject({ state: "on", recording: true, lowSpace: null });
  });

  it("consent missing: OFF, first time (the setup asks once)", async () => {
    __resetAiConsentForTests({ athleteId: "me", consentAt: null, known: true });
    const { result } = await mount();
    expect(result.current).toMatchObject({ state: "off_first_time", recording: false });
  });

  it("camera denied with no re-ask: OFF (camera denied)", async () => {
    const { result } = await mount({}, { granted: false, canAskAgain: false });
    expect(result.current).toMatchObject({ state: "off_camera_denied", recording: false });
  });

  it("another athlete's consent on this phone does not count", async () => {
    __resetAiConsentForTests({ athleteId: "someone-else", consentAt: "2026-10-14T12:00:00Z", known: true });
    const { result } = await mount();
    expect(result.current.state).toBe("off_first_time");
  });
});

describe("free space at face-off open (P-TKS-03 frame 1c)", () => {
  it("low: OFF with the alert, checked although the switch was never on", async () => {
    mockFreeDisk.mockResolvedValue(0.1 * GB);
    const { result } = await mount();
    expect(mockFreeDisk).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe("off_low_space");
    expect(result.current.lowSpace?.gbToFree).toBeGreaterThan(0);
  });

  it("turned on despite low space: ON, the alert stays", async () => {
    mockFreeDisk.mockResolvedValue(0.1 * GB);
    const { result } = await mount();
    act(() => setFilmCardOn("M1", true));
    await flush();
    expect(result.current.state).toBe("on");
    expect(result.current.lowSpace).not.toBeNull();
  });

  it("enough space: no alert, ON", async () => {
    const { result } = await mount();
    expect(result.current.lowSpace).toBeNull();
    expect(result.current.state).toBe("on");
  });
});

describe("the upload cap (B-39, A3)", () => {
  it("at the cap: OFF with the reason, whatever the choice", async () => {
    mockPreflight.mockResolvedValue({ ok: true, data: { allowed: false, reason: "rate_limited" } });
    const { result } = await mount();
    expect(mockPreflight).toHaveBeenCalledWith({ tag: "client" }, "M1");
    expect(result.current.state).toBe("off_cap");
    act(() => setFilmCardOn("M1", true));
    await flush();
    expect(result.current.state).toBe("off_cap");
  });

  it("another refusal (a duplicate) is not the cap (negative)", async () => {
    mockPreflight.mockResolvedValue({ ok: true, data: { allowed: false, reason: "duplicate" } });
    const { result } = await mount();
    expect(result.current.state).toBe("on");
  });
});

describe("Ready, the funnel event and the OFF memory", () => {
  it("Ready freezes ON as the state line and logs the card state once", async () => {
    const { result, rerender } = await mount();
    rerender(params({ myReady: true }));
    await flush();
    expect(result.current.state).toBe("on_locked");
    rerender(params({ myReady: false }));
    await flush();
    rerender(params({ myReady: true }));
    await flush();
    const events = mockCapture.mock.calls.filter((c) => c[0] === FILM_CARD_AT_READY_EVENT);
    expect(events).toHaveLength(1);
    expect(events[0][1]).toMatchObject({ tags: { "tk.mode": "two_athlete", "tk.card_state": "on" }, extra: { match_id: "M1" } });
  });

  it("a cleared ready opens the card again with the same choice (D-12)", async () => {
    const { result, rerender } = await mount();
    act(() => setFilmCardOn("M1", false));
    rerender(params({ myReady: true }));
    await flush();
    expect(result.current.state).toBe("off_choice");
    rerender(params({ myReady: false }));
    await flush();
    expect(result.current.state).toBe("off_choice");
    act(() => setFilmCardOn("M1", true));
    await flush();
    expect(result.current.state).toBe("on");
  });

  it("3 OFFs in a row by choice start the 4th match OFF; turning it ON resets the run", async () => {
    for (const id of ["A", "B", "C"]) {
      const { rerender, unmount } = await mount({ matchId: id });
      act(() => setFilmCardOn(id, false));
      rerender(params({ matchId: id, myReady: true }));
      await flush();
      unmount();
    }
    expect(JSON.parse((await AsyncStorage.getItem(FILM_CARD_OFF_RUN_KEY)) ?? "{}").n).toBe(3);
    const fourth = await mount({ matchId: "D" });
    expect(fourth.result.current.state).toBe("off_run");
    act(() => setFilmCardOn("D", true));
    await flush();
    expect(fourth.result.current.state).toBe("on");
    expect(JSON.parse((await AsyncStorage.getItem(FILM_CARD_OFF_RUN_KEY)) ?? "{}").n).toBe(0);
  });

  it("below 3 OFFs in a row the next match starts ON again; a low-space OFF does not count", async () => {
    for (const id of ["A", "B"]) {
      const { rerender, unmount } = await mount({ matchId: id });
      act(() => setFilmCardOn(id, false));
      rerender(params({ matchId: id, myReady: true }));
      await flush();
      unmount();
    }
    mockFreeDisk.mockResolvedValue(0.1 * GB);
    const low = await mount({ matchId: "C" });
    low.rerender(params({ matchId: "C", myReady: true }));
    await flush();
    low.unmount();
    mockFreeDisk.mockResolvedValue(10 * GB);
    const next = await mount({ matchId: "E" });
    expect(next.result.current.state).toBe("on");
  });

  it("never reads or writes RECORDING_OPTIN_KEY (TA-10)", async () => {
    const get = jest.spyOn(AsyncStorage, "getItem");
    const set = jest.spyOn(AsyncStorage, "setItem");
    const { rerender } = await mount();
    act(() => setFilmCardOn("M1", false));
    rerender(params({ myReady: true }));
    await flush();
    expect(get.mock.calls.some((c) => c[0] === RECORDING_OPTIN_KEY)).toBe(false);
    expect(set.mock.calls.some((c) => c[0] === RECORDING_OPTIN_KEY)).toBe(false);
    expect(await AsyncStorage.getItem(RECORDING_OPTIN_KEY)).toBeNull();
  });
});

describe("disabled (a legacy match, the timekeeper)", () => {
  it("does nothing at all", async () => {
    const { result } = await mount({ enabled: false });
    expect(result.current).toMatchObject({ recording: false, state: "off_choice", lowSpace: null });
    expect(mockPreflight).not.toHaveBeenCalled();
    expect(mockFreeDisk).not.toHaveBeenCalled();
    expect(mockCapture).not.toHaveBeenCalled();
  });
});
