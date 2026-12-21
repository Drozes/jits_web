/**
 * useRequireAthlete's signed-out redirect (Profile sign-out, an expired
 * session): Login, exactly as before signup G·K, unless signup_gk is known
 * on, when it is Welcome ("/onboarding/welcome"; never "/", which inside
 * (app) is the Home tab, jits-643p.17); jits-643p.9, spec 6.2. A pending
 * invite never sends an expired session to the invite signup with the flag
 * off, and nothing waits on the network.
 *
 * Source: lib/auth/hooks.ts, lib/onboarding/signup-flow-flag.ts
 */
import { renderHook, waitFor } from "@testing-library/react-native";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace }) }));

const mockGetPublicFlags = jest.fn();
jest.mock("@jits/shared/api/onboarding", () => ({
  getPublicFlags: (...a: unknown[]) => mockGetPublicFlags(...a),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));

let mockUser: { id: string } | null = null;
let mockAthlete: { id: string; status: string } | null = null;
let mockIsLoading = false;
let mockRecovery = false;
jest.mock("@/lib/auth/auth-context", () => {
  const { createContext } = require("react");
  return {
    AuthContext: createContext({
      get user() {
        return mockUser;
      },
      get athlete() {
        return mockAthlete;
      },
      get isLoading() {
        return mockIsLoading;
      },
      get recoveryInProgress() {
        return mockRecovery;
      },
    }),
  };
});

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRequireAthlete } from "@/lib/auth/hooks";
import * as flag from "@/lib/onboarding/signup-flow-flag";
import { PENDING_INVITE_KEY, makePendingInvite } from "@/lib/invites/pending-invite";

const CACHE = (enabled: boolean) => JSON.stringify({ enabled, at: "2026-12-18T00:00:00Z" });

beforeEach(async () => {
  mockReplace.mockClear();
  mockGetPublicFlags.mockReset();
  mockUser = null;
  mockAthlete = null;
  mockIsLoading = false;
  mockRecovery = false;
  flag.__resetSignupFlagForTests();
  await AsyncStorage.clear();
});
afterAll(() => flag.__resetSignupFlagForTests());

describe("signed out (an expired session, Profile sign-out)", () => {
  it("flag off (cached off) with a pending invite in storage: Login, never the invite signup", async () => {
    await AsyncStorage.setItem(PENDING_INVITE_KEY, JSON.stringify(makePendingInvite({ code: "K7Q4M2" }, "code")));
    await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, CACHE(false));
    renderHook(() => useRequireAthlete());
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockGetPublicFlags).not.toHaveBeenCalled();
  });

  it("flag unknown (no resolution this run, empty cache): Login, without a fetch", async () => {
    renderHook(() => useRequireAthlete());
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
    expect(mockGetPublicFlags).not.toHaveBeenCalled();
  });

  it("this run resolved off: Login at once (no cache read needed)", async () => {
    await flag.refreshSignupFlag({ ...flag.defaultSignupFlagDeps, override: null, fetchRemote: async () => false });
    renderHook(() => useRequireAthlete());
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });

  it("flag known on (cache): Welcome", async () => {
    await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, CACHE(true));
    renderHook(() => useRequireAthlete());
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome"));
    expect(mockReplace).not.toHaveBeenCalledWith("/login");
  });

  it("flag known on (this run's resolution): Welcome at once", async () => {
    await flag.refreshSignupFlag({ ...flag.defaultSignupFlagDeps, override: null, fetchRemote: async () => true });
    renderHook(() => useRequireAthlete());
    expect(mockReplace).toHaveBeenCalledWith("/onboarding/welcome");
  });

  // Review S1: an active athlete's launch never resolves the flag; the cache
  // primed at app start answers their sign-out with no storage read.
  it.each([
    [true, "/onboarding/welcome"],
    [false, "/login"],
  ] as const)("primed cache %s at app start: lands at once, with no storage read at sign-out", async (enabled, href) => {
    await AsyncStorage.setItem(flag.SIGNUP_GK_CACHE_KEY, CACHE(enabled));
    flag.primeSignupFlagCache({ ...flag.defaultSignupFlagDeps, override: null });
    await new Promise((r) => setTimeout(r, 0));
    mockUser = { id: "u1" };
    mockAthlete = { id: "a1", status: "active" };
    const h = renderHook(() => useRequireAthlete());
    expect(mockReplace).not.toHaveBeenCalled();
    const spy = jest.spyOn(AsyncStorage, "getItem");
    spy.mockClear(); // the AsyncStorage jest mock keeps earlier calls
    mockUser = null;
    mockAthlete = null;
    h.rerender({});
    expect(mockReplace).toHaveBeenCalledWith(href);
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(spy).not.toHaveBeenCalled();
    expect(mockGetPublicFlags).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("an unmount before the cache read settles navigates nowhere", async () => {
    let release: (v: string | null) => void = () => undefined;
    const spy = jest
      .spyOn(AsyncStorage, "getItem")
      .mockImplementation(() => new Promise<string | null>((r) => (release = r)));
    const h = renderHook(() => useRequireAthlete());
    h.unmount();
    release(CACHE(true));
    await new Promise((r) => setTimeout(r, 0));
    expect(mockReplace).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("a user who comes back before the cache read settles is not redirected", async () => {
    let release: (v: string | null) => void = () => undefined;
    const spy = jest
      .spyOn(AsyncStorage, "getItem")
      .mockImplementation(() => new Promise<string | null>((r) => (release = r)));
    const h = renderHook(() => useRequireAthlete());
    mockUser = { id: "u1" };
    mockAthlete = { id: "a1", status: "active" };
    h.rerender({});
    release(CACHE(false));
    await new Promise((r) => setTimeout(r, 0));
    expect(mockReplace).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("stays put while loading or under a password recovery", async () => {
    mockIsLoading = true;
    renderHook(() => useRequireAthlete());
    mockIsLoading = false;
    mockRecovery = true;
    renderHook(() => useRequireAthlete());
    await new Promise((r) => setTimeout(r, 0));
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe("signed in", () => {
  it("a missing or pending athlete row goes to /profile-setup; an active one stays", () => {
    mockUser = { id: "u1" };
    renderHook(() => useRequireAthlete());
    mockAthlete = { id: "a1", status: "pending" };
    renderHook(() => useRequireAthlete());
    expect(mockReplace.mock.calls).toEqual([["/profile-setup"], ["/profile-setup"]]);
    mockReplace.mockClear();
    mockAthlete = { id: "a1", status: "active" };
    renderHook(() => useRequireAthlete());
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
