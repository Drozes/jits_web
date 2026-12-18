/**
 * `signup_gk` flag resolution (specs/signup-gk 6.1): override, remote (2.5 s
 * cap), AsyncStorage cache, compiled default; every fallthrough fails safe.
 *
 * Source: apps/mobile/lib/onboarding/signup-flow-flag.ts
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

const mockGetPublicFlags = jest.fn();
jest.mock("@jits/shared/api/onboarding", () => ({
  getPublicFlags: (...a: unknown[]) => mockGetPublicFlags(...a),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));

import {
  SIGNUP_GK_CACHE_KEY,
  SIGNUP_GK_FETCH_TIMEOUT_MS,
  __resetSignupFlagForTests,
  currentSignupFlag,
  defaultSignupFlagDeps,
  getLastSignupFlag,
  parseCachedFlag,
  refreshSignupFlag,
  resolveSignupFlag,
  type SignupFlagDeps,
} from "@/lib/onboarding/signup-flow-flag";
import { SIGNUP_GK_DEFAULT } from "@/lib/env";

function deps(over: Partial<SignupFlagDeps> = {}): SignupFlagDeps & { writes: boolean[] } {
  const writes: boolean[] = [];
  return {
    override: null,
    fetchRemote: jest.fn(async () => null),
    readCache: jest.fn(async () => null),
    writeCache: jest.fn(async (v: boolean) => {
      writes.push(v);
    }),
    compiledDefault: false,
    timeoutMs: 2500,
    writes,
    ...over,
  };
}

beforeEach(async () => {
  __resetSignupFlagForTests();
  mockGetPublicFlags.mockReset();
  await AsyncStorage.clear();
});

describe("resolveSignupFlag precedence", () => {
  it("the compiled default is false in the first OTA (spec 6.5)", () => {
    expect(SIGNUP_GK_DEFAULT).toBe(false);
    expect(SIGNUP_GK_FETCH_TIMEOUT_MS).toBe(2500);
  });

  it.each([true, false])("override %s wins without a fetch or cache read", async (value) => {
    const d = deps({ override: value, fetchRemote: jest.fn(async () => !value), readCache: jest.fn(async () => !value) });
    await expect(resolveSignupFlag(d)).resolves.toEqual({ enabled: value, source: "override" });
    expect(d.fetchRemote).not.toHaveBeenCalled();
    expect(d.readCache).not.toHaveBeenCalled();
  });

  it.each([true, false])("remote %s beats the cache and is cached", async (value) => {
    const d = deps({ fetchRemote: jest.fn(async () => value), readCache: jest.fn(async () => !value) });
    await expect(resolveSignupFlag(d)).resolves.toEqual({ enabled: value, source: "remote" });
    expect(d.writes).toEqual([value]);
    expect(d.readCache).not.toHaveBeenCalled();
  });

  it("remote off beats a cached on (the revert reaches the app on the next fetch)", async () => {
    const d = deps({ fetchRemote: jest.fn(async () => false), readCache: jest.fn(async () => true) });
    await expect(resolveSignupFlag(d)).resolves.toEqual({ enabled: false, source: "remote" });
  });

  it("an unknown remote (missing RPC or key) falls through to the cache", async () => {
    const d = deps({ readCache: jest.fn(async () => true) });
    await expect(resolveSignupFlag(d)).resolves.toEqual({ enabled: true, source: "cache" });
    expect(d.writes).toEqual([]);
  });

  it("a rejecting fetch falls through to the cache", async () => {
    const d = deps({
      fetchRemote: jest.fn(() => Promise.reject(new Error("offline"))),
      readCache: jest.fn(async () => true),
    });
    await expect(resolveSignupFlag(d)).resolves.toEqual({ enabled: true, source: "cache" });
  });

  it("a fetch that throws synchronously falls through too", async () => {
    const d = deps({
      fetchRemote: jest.fn(() => {
        throw new Error("boom");
      }),
    });
    await expect(resolveSignupFlag(d)).resolves.toEqual({ enabled: false, source: "default" });
  });

  it("no remote and no cache: the compiled default", async () => {
    await expect(resolveSignupFlag(deps({ compiledDefault: true }))).resolves.toEqual({
      enabled: true,
      source: "default",
    });
    await expect(resolveSignupFlag(deps())).resolves.toEqual({ enabled: false, source: "default" });
  });

  it("a cache read that throws reads as no cache", async () => {
    const d = deps({ readCache: jest.fn(() => Promise.reject(new Error("disk"))) });
    await expect(resolveSignupFlag(d)).resolves.toEqual({ enabled: false, source: "default" });
  });

  it("a cache write failure never blocks the remote value", async () => {
    const d = deps({ fetchRemote: jest.fn(async () => true), writeCache: jest.fn(() => Promise.reject(new Error("x"))) });
    await expect(resolveSignupFlag(d)).resolves.toEqual({ enabled: true, source: "remote" });
  });
});

describe("the 2.5 s cap", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("a hanging fetch times out to the cache, and a late reply still refreshes the cache", async () => {
    let reply: (v: boolean) => void = () => undefined;
    const d = deps({
      fetchRemote: jest.fn(() => new Promise<boolean>((resolve) => (reply = resolve))),
      readCache: jest.fn(async () => true),
    });
    const result = resolveSignupFlag(d);
    await jest.advanceTimersByTimeAsync(2499);
    expect(d.readCache).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toEqual({ enabled: true, source: "cache" });
    reply(false);
    await jest.advanceTimersByTimeAsync(0);
    expect(d.writes).toEqual([false]);
  });

  it("a hanging fetch with no cache times out to the default", async () => {
    const d = deps({ fetchRemote: jest.fn(() => new Promise<boolean>(() => undefined)) });
    const result = resolveSignupFlag(d);
    await jest.advanceTimersByTimeAsync(2500);
    await expect(result).resolves.toEqual({ enabled: false, source: "default" });
  });
});

describe("parseCachedFlag", () => {
  it("reads { enabled } and rejects anything else", () => {
    expect(parseCachedFlag(JSON.stringify({ enabled: true, at: "x" }))).toBe(true);
    expect(parseCachedFlag(JSON.stringify({ enabled: false }))).toBe(false);
    expect(parseCachedFlag(null)).toBeNull();
    expect(parseCachedFlag("not json")).toBeNull();
    expect(parseCachedFlag(JSON.stringify({ enabled: "true" }))).toBeNull();
    expect(parseCachedFlag("true")).toBeNull();
  });
});

describe("default deps (AsyncStorage + get_public_flags)", () => {
  const live = { ...defaultSignupFlagDeps, override: null, compiledDefault: false };

  it("caches the remote value under elorated.signup-gk.flag.v1", async () => {
    mockGetPublicFlags.mockResolvedValue({ ok: true, data: { signup_gk: true } });
    await expect(resolveSignupFlag(live)).resolves.toEqual({ enabled: true, source: "remote" });
    expect(mockGetPublicFlags).toHaveBeenCalledWith({ tag: "client" });
    expect(parseCachedFlag(await AsyncStorage.getItem(SIGNUP_GK_CACHE_KEY))).toBe(true);
  });

  it("an old backend (RPC missing) fails closed to the old flow with no error", async () => {
    mockGetPublicFlags.mockResolvedValue({ ok: false, error: { code: "RPC_MISSING", message: "x" } });
    await expect(resolveSignupFlag(live)).resolves.toEqual({ enabled: false, source: "default" });
  });

  it("a reply without the key falls through to the cache", async () => {
    await AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "x" }));
    mockGetPublicFlags.mockResolvedValue({ ok: true, data: {} });
    await expect(resolveSignupFlag(live)).resolves.toEqual({ enabled: true, source: "cache" });
  });
});

describe("refreshSignupFlag / currentSignupFlag", () => {
  it("concurrent callers share one fetch and the result is remembered", async () => {
    const d = deps({ fetchRemote: jest.fn(async () => true) });
    expect(getLastSignupFlag()).toBeNull();
    const [a, b] = await Promise.all([refreshSignupFlag(d), refreshSignupFlag(d)]);
    expect(a).toEqual({ enabled: true, source: "remote" });
    expect(b).toBe(a);
    expect(d.fetchRemote).toHaveBeenCalledTimes(1);
    expect(getLastSignupFlag()).toEqual(a);
  });

  it("refresh refetches; current reuses the last resolution", async () => {
    const d = deps({ fetchRemote: jest.fn(async () => true) });
    await refreshSignupFlag(d);
    await currentSignupFlag(d);
    expect(d.fetchRemote).toHaveBeenCalledTimes(1);
    await refreshSignupFlag(d);
    expect(d.fetchRemote).toHaveBeenCalledTimes(2);
  });

  it("current resolves when nothing is remembered yet", async () => {
    const d = deps({ fetchRemote: jest.fn(async () => false) });
    await expect(currentSignupFlag(d)).resolves.toEqual({ enabled: false, source: "remote" });
  });
});
