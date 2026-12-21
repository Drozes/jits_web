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
  SIGNUP_GK_CACHE_READ_TIMEOUT_MS,
  SIGNUP_GK_FETCH_TIMEOUT_MS,
  __resetSignupFlagForTests,
  currentSignupFlag,
  defaultSignupFlagDeps,
  getLastSignupFlag,
  knownSignedOutHref,
  parseCachedFlag,
  primeSignupFlagCache,
  refreshSignupFlag,
  resolveLaunchSignupFlag,
  resolveSignupFlag,
  signedOutHref,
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

  it("an unknown remote (network error, unexpected reply) falls through to the cache", async () => {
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
    await expect(resolveSignupFlag(live)).resolves.toEqual({ enabled: false, source: "remote" });
  });

  it("RPC missing is definitive: it beats a cached on, and the cache is rewritten off", async () => {
    await AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "x" }));
    mockGetPublicFlags.mockResolvedValue({ ok: false, error: { code: "RPC_MISSING", message: "x" } });
    await expect(resolveSignupFlag(live)).resolves.toEqual({ enabled: false, source: "remote" });
    expect(parseCachedFlag(await AsyncStorage.getItem(SIGNUP_GK_CACHE_KEY))).toBe(false);
  });

  it("a reply without the key is definitive off: it beats a cached on and is cached", async () => {
    await AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "x" }));
    mockGetPublicFlags.mockResolvedValue({ ok: true, data: {} });
    await expect(resolveSignupFlag(live)).resolves.toEqual({ enabled: false, source: "remote" });
    expect(parseCachedFlag(await AsyncStorage.getItem(SIGNUP_GK_CACHE_KEY))).toBe(false);
  });

  it("a non-boolean value for the key reads as off too", async () => {
    mockGetPublicFlags.mockResolvedValue({ ok: true, data: { signup_gk: "true" } });
    await expect(resolveSignupFlag(live)).resolves.toEqual({ enabled: false, source: "remote" });
  });

  it.each([
    ["a network error", { code: "UNKNOWN", message: "Network request failed" }],
    ["an unexpected reply", { code: "UNKNOWN", message: "Unexpected response from the server." }],
    ["a refusal", { code: "NOT_AUTHORIZED", message: "x" }],
  ])("%s is unknown: it falls through to the cache, which is kept", async (_label, error) => {
    await AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "x" }));
    mockGetPublicFlags.mockResolvedValue({ ok: false, error });
    await expect(resolveSignupFlag(live)).resolves.toEqual({ enabled: true, source: "cache" });
    expect(parseCachedFlag(await AsyncStorage.getItem(SIGNUP_GK_CACHE_KEY))).toBe(true);
  });

  it("a rejected call (offline) falls through to the cache", async () => {
    await AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "x" }));
    mockGetPublicFlags.mockRejectedValue(new Error("offline"));
    await expect(resolveSignupFlag(live)).resolves.toEqual({ enabled: true, source: "cache" });
  });
});

describe("resolveLaunchSignupFlag (launch latency)", () => {
  it("cached off: the old flow at once, and the remote refresh runs in the background", async () => {
    let reply: (v: boolean) => void = () => undefined;
    const d = deps({
      readCache: jest.fn(async () => false),
      fetchRemote: jest.fn(() => new Promise<boolean>((resolve) => (reply = resolve))),
    });
    // Resolves even though the fetch is still hanging.
    await expect(resolveLaunchSignupFlag(d)).resolves.toEqual({ enabled: false, source: "cache" });
    expect(d.fetchRemote).toHaveBeenCalledTimes(1);
    expect(getLastSignupFlag()).toEqual({ enabled: false, source: "cache" });
    expect(d.writes).toEqual([]);
    reply(true);
    await new Promise((r) => setImmediate(r));
    // The late value updates the cache for next time, not this run's flow.
    expect(d.writes).toEqual([true]);
    expect(getLastSignupFlag()).toEqual({ enabled: false, source: "cache" });
  });

  it("cached off with the live deps: the background refresh rewrites the AsyncStorage cache", async () => {
    await AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: false, at: "x" }));
    mockGetPublicFlags.mockResolvedValue({ ok: true, data: { signup_gk: true } });
    const live = { ...defaultSignupFlagDeps, override: null, compiledDefault: false };
    await expect(resolveLaunchSignupFlag(live)).resolves.toEqual({ enabled: false, source: "cache" });
    await waitForCache(true);
  });

  it("cached on: waits for the remote, so a revert to off is seen before routing", async () => {
    const d = deps({ readCache: jest.fn(async () => true), fetchRemote: jest.fn(async () => false) });
    await expect(resolveLaunchSignupFlag(d)).resolves.toEqual({ enabled: false, source: "remote" });
    expect(d.writes).toEqual([false]);
  });

  it("empty cache: waits for the remote", async () => {
    const d = deps({ fetchRemote: jest.fn(async () => true) });
    await expect(resolveLaunchSignupFlag(d)).resolves.toEqual({ enabled: true, source: "remote" });
    expect(getLastSignupFlag()).toEqual({ enabled: true, source: "remote" });
  });

  it("a cache read that throws counts as empty: waits for the remote", async () => {
    const d = deps({ readCache: jest.fn(() => Promise.reject(new Error("disk"))), fetchRemote: jest.fn(async () => true) });
    await expect(resolveLaunchSignupFlag(d)).resolves.toEqual({ enabled: true, source: "remote" });
  });

  it("an override wins over a cached off, without the shortcut", async () => {
    const d = deps({ override: true, readCache: jest.fn(async () => false) });
    await expect(resolveLaunchSignupFlag(d)).resolves.toEqual({ enabled: true, source: "override" });
    expect(d.readCache).not.toHaveBeenCalled();
    expect(d.fetchRemote).not.toHaveBeenCalled();
  });

  describe("with the 2.5 s cap", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("cached on and a hanging fetch: waits the full cap, then uses the cache", async () => {
      const d = deps({
        readCache: jest.fn(async () => true),
        fetchRemote: jest.fn(() => new Promise<boolean>(() => undefined)),
      });
      let settled: unknown = null;
      void resolveLaunchSignupFlag(d).then((r) => (settled = r));
      await jest.advanceTimersByTimeAsync(2499);
      expect(settled).toBeNull();
      await jest.advanceTimersByTimeAsync(1);
      expect(settled).toEqual({ enabled: true, source: "cache" });
    });

    it("repeated cached-off launches share one background fetch (no duplicate get_public_flags)", async () => {
      let reply: (v: boolean) => void = () => undefined;
      const d = deps({
        readCache: jest.fn(async () => false),
        fetchRemote: jest.fn(() => new Promise<boolean>((resolve) => (reply = resolve))),
      });
      await expect(resolveLaunchSignupFlag(d)).resolves.toEqual({ enabled: false, source: "cache" });
      await expect(resolveLaunchSignupFlag(d)).resolves.toEqual({ enabled: false, source: "cache" });
      // A foreground refresh during the background one joins it too.
      const fg = refreshSignupFlag(d);
      expect(d.fetchRemote).toHaveBeenCalledTimes(1);
      reply(true);
      await expect(fg).resolves.toEqual({ enabled: true, source: "remote" });
      expect(d.writes).toEqual([true]);
    });

    it("a late reply from an older background run never overwrites a newer run's cache write", async () => {
      const replies: ((v: boolean) => void)[] = [];
      const d = deps({
        readCache: jest.fn(async () => false),
        fetchRemote: jest.fn(() => new Promise<boolean>((resolve) => replies.push(resolve))),
      });
      await resolveLaunchSignupFlag(d);
      // The first run times out at the cap; its late reply is still pending.
      await jest.advanceTimersByTimeAsync(SIGNUP_GK_FETCH_TIMEOUT_MS);
      await resolveLaunchSignupFlag(d);
      expect(d.fetchRemote).toHaveBeenCalledTimes(2);
      replies[1](true);
      await jest.advanceTimersByTimeAsync(0);
      expect(d.writes).toEqual([true]);
      replies[0](false);
      await jest.advanceTimersByTimeAsync(0);
      expect(d.writes).toEqual([true]);
    });

    it("cached off and a hanging fetch: no wait at all", async () => {
      const d = deps({
        readCache: jest.fn(async () => false),
        fetchRemote: jest.fn(() => new Promise<boolean>(() => undefined)),
      });
      let settled: unknown = null;
      void resolveLaunchSignupFlag(d).then((r) => (settled = r));
      await jest.advanceTimersByTimeAsync(0);
      expect(settled).toEqual({ enabled: false, source: "cache" });
    });
  });
});

describe("hanging storage never hangs the shared resolution", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const never = <T,>() => new Promise<T>(() => undefined);

  it("the cache read cap is 500 ms", () => {
    expect(SIGNUP_GK_CACHE_READ_TIMEOUT_MS).toBe(500);
  });

  it("a cache read that never settles after a hanging fetch: the default at the fetch cap plus the read cap", async () => {
    const d = deps({ fetchRemote: jest.fn(() => never<boolean>()), readCache: jest.fn(() => never<boolean>()) });
    let settled: unknown = null;
    void resolveSignupFlag(d).then((r) => (settled = r));
    await jest.advanceTimersByTimeAsync(SIGNUP_GK_FETCH_TIMEOUT_MS + SIGNUP_GK_CACHE_READ_TIMEOUT_MS - 1);
    expect(settled).toBeNull();
    await jest.advanceTimersByTimeAsync(1);
    expect(settled).toEqual({ enabled: false, source: "default" });
  });

  it("launch: a cache read that never settles counts as empty and waits for the remote", async () => {
    const d = deps({ fetchRemote: jest.fn(async () => true), readCache: jest.fn(() => never<boolean>()) });
    let settled: unknown = null;
    void resolveLaunchSignupFlag(d).then((r) => (settled = r));
    await jest.advanceTimersByTimeAsync(SIGNUP_GK_CACHE_READ_TIMEOUT_MS - 1);
    expect(d.fetchRemote).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(settled).toEqual({ enabled: true, source: "remote" });
  });

  it("a cache read that throws synchronously counts as empty", async () => {
    const d = deps({
      fetchRemote: jest.fn(async () => true),
      readCache: jest.fn(() => {
        throw new Error("disk");
      }),
    });
    await expect(resolveLaunchSignupFlag(d)).resolves.toEqual({ enabled: true, source: "remote" });
  });

  it("a cache write that never settles: refresh still resolves and the next refresh fetches again", async () => {
    const d = deps({ fetchRemote: jest.fn(async () => true), writeCache: jest.fn(() => never<void>()) });
    let settled: unknown = null;
    void refreshSignupFlag(d).then((r) => (settled = r));
    await jest.advanceTimersByTimeAsync(0);
    expect(settled).toEqual({ enabled: true, source: "remote" });
    expect(d.writeCache).toHaveBeenCalledWith(true);
    // The in-flight resolution was released: no caller is stuck joining it.
    await refreshSignupFlag(d);
    expect(d.fetchRemote).toHaveBeenCalledTimes(2);
  });

  it("a cache write that throws synchronously never blocks the remote value", async () => {
    const d = deps({
      fetchRemote: jest.fn(async () => false),
      writeCache: jest.fn(() => {
        throw new Error("x");
      }),
    });
    await expect(refreshSignupFlag(d)).resolves.toEqual({ enabled: false, source: "remote" });
  });

  it("a late reply from a run before the test reset can never write (the run sequence is monotonic)", async () => {
    let lateReply: (v: boolean) => void = () => undefined;
    const before = deps({ fetchRemote: jest.fn(() => new Promise<boolean>((resolve) => (lateReply = resolve))) });
    void refreshSignupFlag(before);
    await jest.advanceTimersByTimeAsync(SIGNUP_GK_FETCH_TIMEOUT_MS + SIGNUP_GK_CACHE_READ_TIMEOUT_MS);
    __resetSignupFlagForTests();
    const after = deps({ fetchRemote: jest.fn(() => never<boolean>()) });
    void refreshSignupFlag(after);
    lateReply(true);
    await jest.advanceTimersByTimeAsync(0);
    expect(before.writes).toEqual([]);
    expect(after.writes).toEqual([]);
  });
});

async function waitForCache(expected: boolean): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    if (parseCachedFlag(await AsyncStorage.getItem(SIGNUP_GK_CACHE_KEY)) === expected) return;
    await new Promise((r) => setImmediate(r));
  }
  throw new Error(`cache never became ${String(expected)}`);
}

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

// Where an in-app sign-out lands (jits-643p.9, spec 6.2): "/onboarding/welcome" only when the
// new flow is known on, "/login" (today's route) in every other case, and
// never a network call.
describe("signedOutHref / knownSignedOutHref", () => {
  it.each([
    [true, "/onboarding/welcome"],
    [false, "/login"],
  ] as const)("an override of %s decides at once, without a cache read", async (override, href) => {
    const d = deps({ override, readCache: jest.fn(async () => !override) });
    expect(knownSignedOutHref(d)).toBe(href);
    await expect(signedOutHref(d)).resolves.toBe(href);
    expect(d.readCache).not.toHaveBeenCalled();
    expect(d.fetchRemote).not.toHaveBeenCalled();
  });

  it.each([
    [true, "/onboarding/welcome"],
    [false, "/login"],
  ] as const)("this run's resolution (%s) decides at once, whatever the cache says", async (enabled, href) => {
    await refreshSignupFlag(deps({ fetchRemote: jest.fn(async () => enabled) }));
    const d = deps({ readCache: jest.fn(async () => !enabled) });
    expect(knownSignedOutHref(d)).toBe(href);
    await expect(signedOutHref(d)).resolves.toBe(href);
    expect(d.readCache).not.toHaveBeenCalled();
  });

  const cacheCases: [string, () => Promise<boolean | null>, string][] = [
    ["cached on", async () => true, "/onboarding/welcome"],
    ["cached off", async () => false, "/login"],
    ["empty cache", async () => null, "/login"],
    ["a failing cache read", () => Promise.reject(new Error("io")), "/login"],
  ];
  it.each(cacheCases)("no resolution this run, %s", async (_n, readCache, href) => {
    const d = deps({ readCache: jest.fn(readCache) });
    expect(knownSignedOutHref(d)).toBeNull();
    await expect(signedOutHref(d)).resolves.toBe(href);
    expect(d.fetchRemote).not.toHaveBeenCalled();
  });

  it("a cache read that throws synchronously is /login", async () => {
    const d = deps({
      readCache: jest.fn(() => {
        throw new Error("sync");
      }),
    });
    await expect(signedOutHref(d)).resolves.toBe("/login");
  });

  describe("a cache read that never settles", () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it("is /login after the 500 ms read cap", async () => {
      const d = deps({ readCache: jest.fn(() => new Promise<boolean | null>(() => undefined)) });
      let out: string | null = null;
      void signedOutHref(d).then((h) => (out = h));
      await jest.advanceTimersByTimeAsync(SIGNUP_GK_CACHE_READ_TIMEOUT_MS - 1);
      expect(out).toBeNull();
      await jest.advanceTimersByTimeAsync(1);
      expect(out).toBe("/login");
    });
  });

  it("the default deps read the AsyncStorage cache", async () => {
    await AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "2026-12-18T00:00:00Z" }));
    await expect(signedOutHref({ ...defaultSignupFlagDeps, override: null })).resolves.toBe("/onboarding/welcome");
    await AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, "corrupt");
    await expect(signedOutHref({ ...defaultSignupFlagDeps, override: null })).resolves.toBe("/login");
    expect(mockGetPublicFlags).not.toHaveBeenCalled();
  });
});

// The app-start prime (jits-643p.9 review S1): an active athlete's launch never
// resolves the flag, so the root layout reads the cache into memory, fire and
// forget, and a later sign-out lands without a storage read.
describe("primeSignupFlagCache", () => {
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it.each([
    ["cached on", async () => true, "/onboarding/welcome"],
    ["cached off", async () => false, "/login"],
    ["empty cache", async () => null, "/login"],
    ["a failing cache read", () => Promise.reject(new Error("io")), "/login"],
  ] as [string, () => Promise<boolean | null>, string][])(
    "%s: knownSignedOutHref answers synchronously once the read settles",
    async (_n, readCache, href) => {
      const d = deps({ readCache: jest.fn(readCache) });
      expect(primeSignupFlagCache(d)).toBeUndefined();
      expect(knownSignedOutHref(d)).toBeNull();
      await flush();
      expect(knownSignedOutHref(d)).toBe(href);
      await expect(signedOutHref(d)).resolves.toBe(href);
      expect(d.readCache).toHaveBeenCalledTimes(1);
      expect(d.fetchRemote).not.toHaveBeenCalled();
    },
  );

  it("a cache read that throws synchronously primes /login and never throws", async () => {
    const d = deps({
      readCache: jest.fn(() => {
        throw new Error("sync");
      }),
    });
    expect(() => primeSignupFlagCache(d)).not.toThrow();
    await flush();
    expect(knownSignedOutHref(d)).toBe("/login");
  });

  it("never delays: a hanging read returns at once and the bounded read still decides meanwhile", async () => {
    const hanging = deps({ readCache: jest.fn(() => new Promise<boolean | null>(() => undefined)) });
    primeSignupFlagCache(hanging);
    expect(knownSignedOutHref(hanging)).toBeNull();
    await expect(signedOutHref(deps({ readCache: jest.fn(async () => true) }))).resolves.toBe("/onboarding/welcome");
  });

  it("runs once: later calls read nothing", async () => {
    const d = deps({ readCache: jest.fn(async () => true) });
    primeSignupFlagCache(d);
    primeSignupFlagCache(d);
    await flush();
    const later = deps({ readCache: jest.fn(async () => false) });
    primeSignupFlagCache(later);
    await flush();
    expect(d.readCache).toHaveBeenCalledTimes(1);
    expect(later.readCache).not.toHaveBeenCalled();
    expect(knownSignedOutHref(d)).toBe("/onboarding/welcome");
  });

  it("an override skips the read, and still wins over a primed value", async () => {
    const withOverride = deps({ override: false, readCache: jest.fn(async () => true) });
    primeSignupFlagCache(withOverride);
    await flush();
    expect(withOverride.readCache).not.toHaveBeenCalled();
    primeSignupFlagCache(deps({ readCache: jest.fn(async () => true) }));
    await flush();
    expect(knownSignedOutHref(deps())).toBe("/onboarding/welcome");
    expect(knownSignedOutHref(deps({ override: false }))).toBe("/login");
  });

  it.each([
    [true, "/login"],
    [false, "/onboarding/welcome"],
  ] as const)("a primed cache of %s never overrides this run's resolution, before or after it", async (cached, href) => {
    primeSignupFlagCache(deps({ readCache: jest.fn(async () => cached) }));
    await flush();
    await refreshSignupFlag(deps({ fetchRemote: jest.fn(async () => !cached) }));
    expect(knownSignedOutHref(deps())).toBe(href);

    __resetSignupFlagForTests();
    await refreshSignupFlag(deps({ fetchRemote: jest.fn(async () => !cached) }));
    primeSignupFlagCache(deps({ readCache: jest.fn(async () => cached) }));
    await flush();
    expect(knownSignedOutHref(deps())).toBe(href);
  });

  it("a read still in flight at the test reset never lands", async () => {
    let release: (v: boolean | null) => void = () => undefined;
    primeSignupFlagCache(deps({ readCache: jest.fn(() => new Promise<boolean | null>((r) => (release = r))) }));
    __resetSignupFlagForTests();
    release(true);
    await flush();
    expect(knownSignedOutHref(deps())).toBeNull();
  });

  it("the default deps read the AsyncStorage cache", async () => {
    await AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled: true, at: "2026-12-18T00:00:00Z" }));
    primeSignupFlagCache({ ...defaultSignupFlagDeps, override: null });
    await flush();
    expect(knownSignedOutHref({ override: null })).toBe("/onboarding/welcome");
    expect(mockGetPublicFlags).not.toHaveBeenCalled();
  });
});
