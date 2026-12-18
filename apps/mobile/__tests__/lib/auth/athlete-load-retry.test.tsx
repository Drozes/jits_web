/**
 * A failed cold-start athlete read is NOT "no athlete".
 *
 * `getCurrentAthlete` folds every error into `null`, and `app/index.tsx` sends
 * a signed-in user with a null athlete to /profile-setup. On a flaky cold
 * start that bounced an ACTIVE athlete into the setup wizard, whose submit
 * then took the INSERT path and died on RLS. The provider now reads through
 * `getCurrentAthleteResult`, holds the loading gate while the read fails,
 * retries with backoff, and after a few failures `Index` shows a retry state.
 *
 * Renders the REAL AuthProvider and the REAL Index route.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CAPTURE_HISTORY_KEY } from "@/lib/video/capture-bitrate-history";
import { SIGNUP_LATCH_KEY } from "@/lib/onboarding/latch";
import { loadUploadJob, saveUploadJob } from "@/lib/video/upload-persistence";
import * as React from "react";
import { Text } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";

const mockRead = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({
  getCurrentAthleteResult: (...a: unknown[]) => mockRead(...a),
}));

const mockSignOut = jest.fn<Promise<{ error: unknown }>, []>();
// eslint-disable-next-line no-var
var mockAuthCallback: ((event: string, session: unknown) => void) | null = null;
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    auth: {
      storageKey: "sb-test-auth-token",
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        mockAuthCallback = cb;
        cb("INITIAL_SESSION", { user: { id: "u-1" } });
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      },
      signOut: () => mockSignOut(),
    },
  },
}));

const mockRemoveItem = jest.fn((_key: string) => Promise.resolve());
jest.mock("@/lib/supabase/secure-storage", () => ({
  SecureStoreAdapter: { removeItem: (key: string) => mockRemoveItem(key) },
}));

jest.mock("@/lib/splash/elo-cache", () => ({ setCachedElo: jest.fn(() => Promise.resolve()) }));
// eslint-disable-next-line no-var
var mockArenaOffline = jest.fn(() => Promise.resolve());
const mockResetOverlay = jest.fn();
jest.mock("@/lib/arena/arena-store", () => ({
  takeArenaOfflineBeforeSignOut: () => mockArenaOffline(),
  resetLiveOverlayState: () => mockResetOverlay(),
}));
const mockClearLocations = jest.fn();
const mockLoadLocation = jest.fn((_id: string) => Promise.resolve(null));
jest.mock("@/lib/location/device-location-store", () => ({
  clearAllDeviceLocations: () => mockClearLocations(),
  loadDeviceLocation: (id: string) => mockLoadLocation(id),
}));
const mockResetNearby = jest.fn();
const mockReleasePreps = jest.fn();
jest.mock("@/lib/video/capture-prep", () => ({
  releaseAllCapturePreps: () => mockReleasePreps(),
}));
jest.mock("@/lib/arena/nearby-snapshot", () => ({
  resetLatestNearby: () => mockResetNearby(),
}));
const mockReadPermission = jest.fn(() => Promise.resolve({ granted: true, canAskAgain: true }));
jest.mock("@/lib/location/permission-cache", () => ({
  readLocationPermission: () => mockReadPermission(),
}));
const mockResetLocationFlags = jest.fn();
jest.mock("@/lib/arena/location-flags", () => ({
  resetLocationFlags: () => mockResetLocationFlags(),
}));
const mockResetHighlights = jest.fn();
jest.mock("@/lib/highlight/highlight-store", () => ({
  resetHighlightStore: () => mockResetHighlights(),
}));

const mockClearShareCache = jest.fn(() => Promise.resolve());
jest.mock("@/lib/highlight-share", () => ({
  clearShareCache: () => mockClearShareCache(),
}));

const mockOrder: string[] = [];
const mockResetRouter = jest.fn(() => mockOrder.push("reset-router"));
const mockUnregisterPush = jest.fn(async () => {
  mockOrder.push("unregister-push");
});
jest.mock("@/lib/notifications/handlers", () => ({
  resetNotificationRouterReady: () => mockResetRouter(),
}));
jest.mock("@/lib/notifications/register-push", () => ({
  unregisterPushDeviceOnSignOut: (...a: unknown[]) => mockUnregisterPush(...(a as [])),
}));

jest.mock("expo-router", () => ({
  Redirect: ({ href }: { href: string }) => {
    const R = require("react");
    const RN = require("react-native");
    return R.createElement(RN.Text, { testID: "redirect" }, href);
  },
}));

import {
  ATHLETE_LOAD_FAILURES_BEFORE_RETRY_UI,
  AuthProvider,
  type AuthState,
} from "@/lib/auth/auth-context";
import { useAuth } from "@/lib/auth/hooks";
import Index from "@/app/index";

const ACTIVE = { id: "me-1", auth_user_id: "u-1", display_name: "Me", current_elo: 1200, status: "active" };
const FAIL = { ok: false, error: { code: "UNKNOWN", message: "network" } };
const OK = (data: unknown) => ({ ok: true, data });

// Longer than any backoff step (the cap is 8s).
const PAST_BACKOFF = 10_000;

let refreshAthlete: AuthState["refreshAthlete"] | null = null;
let signOut: AuthState["signOut"] | null = null;
let holdRecovery: AuthState["holdRecovery"] | null = null;
let recoveryInProgress = false;
function Probe() {
  const auth = useAuth();
  refreshAthlete = auth.refreshAthlete;
  signOut = auth.signOut;
  holdRecovery = auth.holdRecovery;
  recoveryInProgress = auth.recoveryInProgress;
  return <Text testID="athlete">{auth.athlete ? auth.athlete.status : "none"}</Text>;
}

function App() {
  return (
    <AuthProvider>
      <Index />
      <Probe />
    </AuthProvider>
  );
}

const flush = () => act(async () => {});
async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  await flush();
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockRead.mockReset();
  mockSignOut.mockReset();
  mockSignOut.mockResolvedValue({ error: null });
  refreshAthlete = null;
  signOut = null;
  holdRecovery = null;
  recoveryInProgress = false;
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("cold-start athlete load", () => {
  it("never redirects an active athlete to /profile-setup when the first reads fail", async () => {
    mockRead.mockResolvedValueOnce(FAIL).mockResolvedValueOnce(FAIL).mockResolvedValue(OK(ACTIVE));
    const r = render(<App />);
    await flush();

    expect(mockRead).toHaveBeenCalledTimes(1);
    expect(r.queryByTestId("redirect")).toBeNull();
    expect(r.getByText("Loading...")).toBeTruthy();

    await advance(PAST_BACKOFF);
    expect(mockRead).toHaveBeenCalledTimes(2);
    expect(r.queryByTestId("redirect")).toBeNull();

    await advance(PAST_BACKOFF);
    expect(mockRead).toHaveBeenCalledTimes(3);
    expect(r.getByTestId("redirect").props.children).toBe("/(app)/(home)");
  });

  it("still sends a user with genuinely no athlete row to /profile-setup", async () => {
    mockRead.mockResolvedValue(OK(null));
    const r = render(<App />);
    await flush();
    expect(r.getByTestId("redirect").props.children).toBe("/profile-setup");
  });

  it("shows a retry state after repeated failures, and Try Again reads immediately", async () => {
    mockRead.mockResolvedValue(FAIL);
    const r = render(<App />);
    await flush();

    for (let i = 1; i < ATHLETE_LOAD_FAILURES_BEFORE_RETRY_UI; i++) {
      expect(r.queryByTestId("athlete-load-retry")).toBeNull();
      await advance(PAST_BACKOFF);
    }
    expect(mockRead).toHaveBeenCalledTimes(ATHLETE_LOAD_FAILURES_BEFORE_RETRY_UI);
    expect(r.getByTestId("athlete-load-retry")).toBeTruthy();
    expect(r.queryByTestId("redirect")).toBeNull();

    mockRead.mockResolvedValue(OK(ACTIVE));
    fireEvent.press(r.getByTestId("athlete-load-retry"));
    await flush();

    expect(mockRead).toHaveBeenCalledTimes(ATHLETE_LOAD_FAILURES_BEFORE_RETRY_UI + 1);
    expect(r.queryByTestId("athlete-load-retry")).toBeNull();
    expect(r.getByTestId("redirect").props.children).toBe("/(app)/(home)");
  });

  it("offers Sign Out from the retry state, which lands on /login", async () => {
    mockRead.mockResolvedValue(FAIL);
    const r = render(<App />);
    await flush();
    for (let i = 1; i < ATHLETE_LOAD_FAILURES_BEFORE_RETRY_UI; i++) await advance(PAST_BACKOFF);

    fireEvent.press(r.getByText("Sign Out"));
    await flush();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(r.getByTestId("redirect").props.children).toBe("/login");
    // A clean sign-out removed the session itself.
    expect(mockRemoveItem).not.toHaveBeenCalled();
  });

  it("a Sign Out that fails offline still lands on /login and clears the stored session", async () => {
    mockRead.mockResolvedValue(FAIL);
    mockSignOut.mockResolvedValueOnce({ error: { message: "Network request failed" } });
    const r = render(<App />);
    await flush();
    for (let i = 1; i < ATHLETE_LOAD_FAILURES_BEFORE_RETRY_UI; i++) await advance(PAST_BACKOFF);
    expect(r.getByTestId("athlete-load-retry")).toBeTruthy();

    fireEvent.press(r.getByText("Sign Out"));
    await flush();

    expect(r.getByTestId("redirect").props.children).toBe("/login");
    expect(r.queryByText("Loading...")).toBeNull();
    expect(mockRemoveItem.mock.calls.map((c) => c[0])).toEqual([
      "sb-test-auth-token",
      "sb-test-auth-token-code-verifier",
      "sb-test-auth-token-user",
    ]);
    // The retry loop stopped with the user gone.
    const reads = mockRead.mock.calls.length;
    await advance(PAST_BACKOFF);
    expect(mockRead.mock.calls.length).toBe(reads);
  });

  it("a Sign Out that throws is treated the same way", async () => {
    mockRead.mockResolvedValue(OK(ACTIVE));
    mockSignOut.mockRejectedValueOnce(new Error("offline"));
    const r = render(<App />);
    await flush();

    await act(async () => {
      await signOut!();
    });
    expect(r.getByTestId("redirect").props.children).toBe("/login");
    expect(mockRemoveItem).toHaveBeenCalledWith("sb-test-auth-token");
  });

  it("clears the stored last location and the instant go-live flags on sign-out (4.1)", async () => {
    mockRead.mockResolvedValue(OK(ACTIVE));
    render(<App />);
    await flush();
    expect(mockClearLocations).not.toHaveBeenCalled();
    await act(async () => {
      await signOut!();
    });
    expect(mockClearLocations).toHaveBeenCalledTimes(1);
    expect(mockResetLocationFlags).toHaveBeenCalledTimes(1);
  });

  it("drops every recovery hold on sign-out, unless the reset screen keeps its own (S8)", async () => {
    mockRead.mockResolvedValue(OK(ACTIVE));
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await flush();
    let release: () => void = () => undefined;
    act(() => {
      release = holdRecovery!();
    });
    expect(recoveryInProgress).toBe(true);

    // The reset screen's own sign-out (another account, a dead session) keeps it.
    await act(async () => {
      await signOut!({ keepRecovery: true });
    });
    expect(recoveryInProgress).toBe(true);

    // Any other sign-out drops it; the old holder's late release changes nothing.
    await act(async () => {
      await signOut!();
    });
    expect(recoveryInProgress).toBe(false);
    act(() => {
      holdRecovery!();
    });
    act(() => release());
    expect(recoveryInProgress).toBe(true);
  });

  it("clears the signup latch on sign-out (specs/signup-gk 6.4), so every sign-out route drops it", async () => {
    mockRead.mockResolvedValue(OK(ACTIVE));
    // No Index here: the launch gate clears the latch on its own, and this
    // pins the sign-out itself.
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await flush();
    await AsyncStorage.setItem(
      SIGNUP_LATCH_KEY,
      JSON.stringify({ flow: "legacy", authUserId: "u-1", at: new Date().toISOString() }),
    );
    await act(async () => {
      await signOut!();
    });
    await flush();
    expect(await AsyncStorage.getItem(SIGNUP_LATCH_KEY)).toBeNull();
  });

  it("forgets the last Arena nearby read on sign-out (jr_be spec 023, review: account switch)", async () => {
    mockRead.mockResolvedValue(OK(ACTIVE));
    render(<App />);
    await flush();
    mockResetNearby.mockClear();
    await act(async () => {
      await signOut!();
    });
    expect(mockResetNearby).toHaveBeenCalled();
  });

  it("S4: an involuntary sign-out (SIGNED_OUT from the auth listener) clears the stored location too", async () => {
    mockRead.mockResolvedValue(OK(ACTIVE));
    render(<App />);
    await flush();
    expect(mockClearLocations).not.toHaveBeenCalled();
    await act(async () => {
      mockAuthCallback?.("SIGNED_OUT", null);
    });
    expect(mockClearLocations).toHaveBeenCalledTimes(1);
    expect(mockResetLocationFlags).toHaveBeenCalledTimes(1);
    // The last Arena nearby read goes too (jr_be spec 023, review: account switch).
    expect(mockResetNearby).toHaveBeenCalled();
  });

  // Dynamic capture bitrate 16.3 E14: the throughput history records where
  // matches happened (coarse cells), so it never outlives the session.
  it("removes the capture throughput history and releases capture preps on sign-out", async () => {
    await AsyncStorage.setItem(CAPTURE_HISTORY_KEY, "[]");
    mockRead.mockResolvedValue(OK(ACTIVE));
    render(<App />);
    await flush();
    mockReleasePreps.mockClear();
    await act(async () => {
      await signOut!();
    });
    await flush();
    expect(mockReleasePreps).toHaveBeenCalled();
    expect(await AsyncStorage.getItem(CAPTURE_HISTORY_KEY)).toBeNull();
  });

  it("strips the face-off cell from pending upload jobs on sign-out, keeping the jobs", async () => {
    const JOB = {
      matchId: "MJ",
      uploaderAthleteId: "A1",
      fileUri: "file:///x.mp4",
      storagePath: "MJ/A1/1.mp4",
      ext: "mp4",
      fileSizeBytes: 10,
      uploadUrl: null,
      bytesUploaded: 0,
      phase: "bytes" as const,
      attempt: 0,
      truncation: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      captureGeoCell: { lat: 43.65, lng: -79.38 },
    };
    await saveUploadJob(JOB as never);
    mockRead.mockResolvedValue(OK(ACTIVE));
    render(<App />);
    await flush();
    await act(async () => {
      await signOut!();
    });
    await flush();
    const job = await loadUploadJob("MJ");
    expect(job).toMatchObject({ matchId: "MJ", phase: "bytes" });
    expect(job?.captureGeoCell).toBeNull();
  });

  it("an involuntary sign-out strips the cell from pending jobs too", async () => {
    await saveUploadJob({
      matchId: "MK",
      uploaderAthleteId: "A1",
      fileUri: "file:///x.mp4",
      storagePath: "MK/A1/1.mp4",
      ext: "mp4",
      fileSizeBytes: 10,
      uploadUrl: null,
      bytesUploaded: 0,
      phase: "bytes",
      attempt: 0,
      truncation: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      captureGeoCell: { lat: 43.65, lng: -79.38 },
    } as never);
    mockRead.mockResolvedValue(OK(ACTIVE));
    render(<App />);
    await flush();
    await act(async () => {
      mockAuthCallback?.("SIGNED_OUT", null);
    });
    await flush();
    expect((await loadUploadJob("MK"))?.captureGeoCell).toBeNull();
  });

  it("an involuntary sign-out removes the capture history and releases preps too", async () => {
    mockRead.mockResolvedValue(OK(ACTIVE));
    render(<App />);
    await flush();
    await AsyncStorage.setItem(CAPTURE_HISTORY_KEY, "[]");
    mockReleasePreps.mockClear();
    await act(async () => {
      mockAuthCallback?.("SIGNED_OUT", null);
    });
    await flush();
    expect(mockReleasePreps).toHaveBeenCalled();
    expect(await AsyncStorage.getItem(CAPTURE_HISTORY_KEY)).toBeNull();
  });

  it("S1: the stored tag is read as soon as the athlete row loads", async () => {
    mockRead.mockResolvedValue(OK(ACTIVE));
    render(<App />);
    await flush();
    expect(mockLoadLocation).toHaveBeenCalledWith(ACTIVE.id);
    // And the permission (read, never asked), for the same first frame (QA E).
    expect(mockReadPermission).toHaveBeenCalled();
  });

  it("clears the downloaded-highlight share cache on sign-out, even when it rejects", async () => {
    mockRead.mockResolvedValue(OK(ACTIVE));
    mockClearShareCache.mockRejectedValueOnce(new Error("fs"));
    const r = render(<App />);
    await flush();
    expect(mockClearShareCache).not.toHaveBeenCalled();

    await act(async () => {
      await signOut!();
    });
    expect(mockClearShareCache).toHaveBeenCalledTimes(1);
    expect(r.getByTestId("redirect").props.children).toBe("/login");
  });

  it("takes arena offline and unregisters push side by side (neither waits for the other)", async () => {
    mockRead.mockResolvedValue(OK(ACTIVE));
    let finishArena: () => void = () => undefined;
    mockArenaOffline.mockImplementationOnce(() => new Promise<void>((r) => (finishArena = r)));
    render(<App />);
    await flush();
    let done = false;
    await act(async () => {
      void signOut!().then(() => {
        done = true;
      });
      await Promise.resolve();
    });
    // The arena write is still pending, yet the push unregister already started.
    expect(mockUnregisterPush).toHaveBeenCalledTimes(1);
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(done).toBe(false);
    await act(async () => finishArena());
    await flush();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it("an involuntary sign-out (SIGNED_OUT from auth) resets routing, the highlight store and the share cache", async () => {
    mockRead.mockResolvedValue(OK(ACTIVE));
    render(<App />);
    await flush();
    mockResetRouter.mockClear();
    mockResetHighlights.mockClear();
    mockClearShareCache.mockClear();
    mockClearShareCache.mockRejectedValueOnce(new Error("fs")); // never surfaces
    await act(async () => {
      mockAuthCallback?.("SIGNED_OUT", null);
    });
    expect(mockResetRouter).toHaveBeenCalledTimes(1);
    expect(mockResetHighlights).toHaveBeenCalledTimes(1);
    expect(mockClearShareCache).toHaveBeenCalledTimes(1);
  });

  it("unregisters this device's push row and resets notification routing BEFORE the session drops", async () => {
    mockRead.mockResolvedValue(OK(ACTIVE));
    mockOrder.length = 0;
    mockSignOut.mockImplementation(async () => {
      mockOrder.push("auth-signout");
      return { error: null };
    });
    render(<App />);
    await flush();
    await act(async () => {
      await signOut!();
    });
    expect(mockUnregisterPush).toHaveBeenCalledTimes(1);
    expect(mockResetRouter).toHaveBeenCalledTimes(1);
    expect(mockOrder).toEqual(["unregister-push", "reset-router", "auth-signout"]);
  });
});

describe("refreshAthlete", () => {
  it("keeps the current athlete when both reads fail, and reports failure", async () => {
    mockRead.mockResolvedValueOnce(OK(ACTIVE)).mockResolvedValue(FAIL);
    const r = render(<App />);
    await flush();
    expect(r.getByTestId("athlete").props.children).toBe("active");

    let ok: boolean | undefined;
    await act(async () => {
      ok = await refreshAthlete!();
    });
    expect(ok).toBe(false);
    expect(mockRead).toHaveBeenCalledTimes(3); // load + read + one retry
    expect(r.getByTestId("athlete").props.children).toBe("active");
    expect(r.getByTestId("redirect").props.children).toBe("/(app)/(home)");
  });

  it("retries once and applies the second read", async () => {
    const PENDING = { ...ACTIVE, status: "pending" };
    mockRead
      .mockResolvedValueOnce(OK(PENDING))
      .mockResolvedValueOnce(FAIL)
      .mockResolvedValueOnce(OK(ACTIVE));
    const r = render(<App />);
    await flush();
    expect(r.getByTestId("redirect").props.children).toBe("/profile-setup");

    let ok: boolean | undefined;
    await act(async () => {
      ok = await refreshAthlete!();
    });
    expect(ok).toBe(true);
    expect(r.getByTestId("athlete").props.children).toBe("active");
  });

  it("applies the caller's verified row when both reads fail (post-activation)", async () => {
    const PENDING = { ...ACTIVE, status: "pending" };
    mockRead.mockResolvedValueOnce(OK(PENDING)).mockResolvedValue(FAIL);
    const r = render(<App />);
    await flush();
    expect(r.getByTestId("athlete").props.children).toBe("pending");

    await act(async () => {
      await refreshAthlete!(ACTIVE as never);
    });
    expect(r.getByTestId("athlete").props.children).toBe("active");
    expect(r.getByTestId("redirect").props.children).toBe("/(app)/(home)");
  });

  it("folds a thrown read into a failure, keeping the athlete", async () => {
    mockRead.mockResolvedValueOnce(OK(ACTIVE)).mockRejectedValue(new Error("socket hang up"));
    const r = render(<App />);
    await flush();

    await act(async () => {
      await refreshAthlete!();
    });
    expect(r.getByTestId("athlete").props.children).toBe("active");
  });
});

