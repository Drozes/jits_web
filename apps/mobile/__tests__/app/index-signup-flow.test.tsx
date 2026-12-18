/**
 * The launch switch (specs/signup-gk 6.1, 6.2): the REAL `app/index.tsx` sends
 * signed-out and pending users to the new signup only while `signup_gk` reads
 * on; off (or an old backend without the RPC) is today's routes exactly, and
 * an active athlete's launch never waits on the flag.
 *
 * Source: apps/mobile/app/index.tsx, lib/onboarding/*
 */
import * as React from "react";
import { render, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PENDING_INVITE_KEY, makePendingInvite } from "@/lib/invites/pending-invite";

// eslint-disable-next-line no-var
var mockAuth: { user: unknown; athlete: unknown; isLoading: boolean } = { user: null, athlete: null, isLoading: false };
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({
    ...mockAuth,
    athleteLoadFailed: false,
    retryAthleteLoad: jest.fn(),
    signOut: jest.fn(),
  }),
}));
jest.mock("expo-router", () => ({
  Redirect: ({ href }: { href: string }) => {
    const { Text: T } = require("react-native");
    return <T testID="redirect">{href}</T>;
  },
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockGetPublicFlags = jest.fn();
jest.mock("@jits/shared/api/onboarding", () => ({
  getPublicFlags: (...a: unknown[]) => mockGetPublicFlags(...a),
}));

import Index from "@/app/index";
import { SIGNUP_LATCH_KEY } from "@/lib/onboarding/latch";
import { __resetSignupFlagForTests } from "@/lib/onboarding/signup-flow-flag";

const flagOn = () => mockGetPublicFlags.mockResolvedValue({ ok: true, data: { signup_gk: true } });
const flagOff = () => mockGetPublicFlags.mockResolvedValue({ ok: true, data: { signup_gk: false } });

async function target(): Promise<string> {
  const r = render(<Index />);
  await waitFor(() => expect(r.getByTestId("redirect")).toBeTruthy());
  return String(r.getByTestId("redirect").props.children);
}

beforeEach(async () => {
  __resetSignupFlagForTests();
  mockGetPublicFlags.mockReset();
  await AsyncStorage.clear();
});

describe("flag on", () => {
  beforeEach(flagOn);

  it("signed out goes to Welcome", async () => {
    mockAuth = { user: null, athlete: null, isLoading: false };
    expect(await target()).toBe("/onboarding/welcome");
  });

  it("signed out with a pending invite goes to Welcome too", async () => {
    await AsyncStorage.setItem(PENDING_INVITE_KEY, JSON.stringify(makePendingInvite({ code: "K7Q4M2" }, "code")));
    mockAuth = { user: null, athlete: null, isLoading: false };
    expect(await target()).toBe("/onboarding/welcome");
  });

  it("a pending athlete goes to the resolver", async () => {
    mockAuth = { user: { id: "u1" }, athlete: { status: "pending" }, isLoading: false };
    expect(await target()).toBe("/onboarding");
  });

  it("a pending athlete mid old-flow signup stays on the old flow (latch)", async () => {
    await AsyncStorage.setItem(
      SIGNUP_LATCH_KEY,
      JSON.stringify({ flow: "legacy", authUserId: "u1", at: new Date().toISOString() }),
    );
    mockAuth = { user: { id: "u1" }, athlete: { status: "pending" }, isLoading: false };
    expect(await target()).toBe("/profile-setup");
  });

  it("an active athlete goes Home without fetching the flag", async () => {
    mockAuth = { user: { id: "u1" }, athlete: { status: "active" }, isLoading: false };
    expect(await target()).toBe("/(app)/(home)");
    expect(mockGetPublicFlags).not.toHaveBeenCalled();
  });
});

describe("flag off: today's routes", () => {
  beforeEach(flagOff);

  it("signed out goes to login", async () => {
    mockAuth = { user: null, athlete: null, isLoading: false };
    expect(await target()).toBe("/login");
  });

  it("a pending athlete goes to profile setup, even with a new-flow latch", async () => {
    await AsyncStorage.setItem(
      SIGNUP_LATCH_KEY,
      JSON.stringify({ flow: "gk", authUserId: "u1", at: new Date().toISOString() }),
    );
    mockAuth = { user: { id: "u1" }, athlete: { status: "pending" }, isLoading: false };
    expect(await target()).toBe("/profile-setup");
  });
});

it("an old backend (RPC missing) fails closed to login with no error", async () => {
  mockGetPublicFlags.mockResolvedValue({ ok: false, error: { code: "RPC_MISSING", message: "missing" } });
  mockAuth = { user: null, athlete: null, isLoading: false };
  expect(await target()).toBe("/login");
});

it("a failed fetch uses the cached flag", async () => {
  mockGetPublicFlags.mockRejectedValue(new Error("offline"));
  await AsyncStorage.setItem("elorated.signup-gk.flag.v1", JSON.stringify({ enabled: true, at: "x" }));
  mockAuth = { user: null, athlete: null, isLoading: false };
  expect(await target()).toBe("/onboarding/welcome");
});

describe("launch latency (cached off routes at once)", () => {
  const CACHE_KEY = "elorated.signup-gk.flag.v1";

  it("signed out with a cached off goes to login without waiting, and refreshes the cache in the background", async () => {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ enabled: false, at: "x" }));
    // The remote now reads on but never answers in time for this launch.
    let reply: (v: unknown) => void = () => undefined;
    mockGetPublicFlags.mockReturnValue(new Promise((resolve) => (reply = resolve)));
    mockAuth = { user: null, athlete: null, isLoading: false };
    expect(await target()).toBe("/login");
    expect(mockGetPublicFlags).toHaveBeenCalledTimes(1);
    reply({ ok: true, data: { signup_gk: true } });
    await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? "{}").enabled).toBe(true));
  });

  it("a pending athlete with a cached off goes to profile setup at once", async () => {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ enabled: false, at: "x" }));
    let reply: (v: unknown) => void = () => undefined;
    mockGetPublicFlags.mockReturnValue(new Promise((resolve) => (reply = resolve)));
    mockAuth = { user: { id: "u1" }, athlete: { status: "pending" }, isLoading: false };
    expect(await target()).toBe("/profile-setup");
    // Settle the background refresh so no timer outlives the test.
    reply({ ok: true, data: { signup_gk: false } });
    await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? "{}").at).not.toBe("x"));
  });

  it("a cached on waits for the remote, so a revert to off is seen before routing", async () => {
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ enabled: true, at: "x" }));
    flagOff();
    mockAuth = { user: null, athlete: null, isLoading: false };
    expect(await target()).toBe("/login");
    expect(JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) ?? "{}").enabled).toBe(false);
  });
});

it("an old backend (RPC missing) overrides a cached on: login, and the cache is rewritten off", async () => {
  await AsyncStorage.setItem("elorated.signup-gk.flag.v1", JSON.stringify({ enabled: true, at: "x" }));
  mockGetPublicFlags.mockResolvedValue({ ok: false, error: { code: "RPC_MISSING", message: "missing" } });
  mockAuth = { user: null, athlete: null, isLoading: false };
  expect(await target()).toBe("/login");
  expect(JSON.parse((await AsyncStorage.getItem("elorated.signup-gk.flag.v1")) ?? "{}").enabled).toBe(false);
});
