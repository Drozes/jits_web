/**
 * The `signup_gk` flag (specs/signup-gk section 6.1): which signup a
 * signed-out or pending athlete gets. Resolution order:
 *
 *  1. `EXPO_PUBLIC_SIGNUP_GK` (`SIGNUP_GK_OVERRIDE`, a build or QA override);
 *  2. the remote value from the anon RPC `get_public_flags()`, capped at
 *     2.5 s, fetched at launch and again when Welcome or the resolver mounts;
 *  3. the last remote value cached in AsyncStorage;
 *  4. the compiled default `SIGNUP_GK_DEFAULT` (`false` in the first OTA).
 *
 * A fetch error, a timeout, a missing RPC (old backend) or a reply without the
 * key all fall through to the cache, then the default: fail safe to the old
 * signup. Nothing here throws. The latch (`latch.ts`) is applied on top by the
 * router; a flag that reads off always wins there.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SignupFlagSource } from "@jits/shared/analytics";
import { SIGNUP_GK_DEFAULT, SIGNUP_GK_OVERRIDE } from "@/lib/env";

export const SIGNUP_GK_FLAG_KEY = "signup_gk" as const;
export const SIGNUP_GK_CACHE_KEY = "elorated.signup-gk.flag.v1";
export const SIGNUP_GK_FETCH_TIMEOUT_MS = 2500;

export interface SignupFlagResolution {
  enabled: boolean;
  source: SignupFlagSource;
}

export interface SignupFlagDeps {
  override: boolean | null;
  /** The remote value, or null when unknown (error, missing RPC, missing key). */
  fetchRemote: () => Promise<boolean | null>;
  readCache: () => Promise<boolean | null>;
  writeCache: (enabled: boolean) => Promise<void>;
  compiledDefault: boolean;
  timeoutMs: number;
}

/** Resolves `promise`, or null after `ms`; a rejection is null too. */
async function withTimeout<T>(promise: Promise<T | null>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  try {
    return await Promise.race([promise.catch(() => null), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** The pure resolution, every dependency injected (unit-tested per source). */
export async function resolveSignupFlag(deps: SignupFlagDeps): Promise<SignupFlagResolution> {
  if (deps.override !== null) return { enabled: deps.override, source: "override" };

  const writeCache = async (value: boolean) => {
    try {
      await deps.writeCache(value);
    } catch {
      // A cache write failure never blocks the route.
    }
  };

  let pending: Promise<boolean | null>;
  try {
    pending = deps.fetchRemote().catch(() => null);
  } catch {
    pending = Promise.resolve(null);
  }
  const remote = await withTimeout(pending, deps.timeoutMs);
  if (remote !== null) {
    await writeCache(remote);
    return { enabled: remote, source: "remote" };
  }
  // A reply that lands after the cap still refreshes the cache for next time.
  void pending.then((late) => (late !== null ? writeCache(late) : undefined));

  let cached: boolean | null = null;
  try {
    cached = await deps.readCache();
  } catch {
    cached = null;
  }
  if (cached !== null) return { enabled: cached, source: "cache" };

  return { enabled: deps.compiledDefault, source: "default" };
}

/** Parses the cached record `{ enabled, at }`; anything else is null. */
export function parseCachedFlag(raw: string | null): boolean | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && typeof (parsed as { enabled?: unknown }).enabled === "boolean") {
      return (parsed as { enabled: boolean }).enabled;
    }
  } catch {
    // Corrupt cache reads as no cache.
  }
  return null;
}

async function fetchRemoteDefault(): Promise<boolean | null> {
  // Lazy so importing the resolver (pure logic, unit tests) never builds a client.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { supabase } = require("@/lib/supabase/client") as typeof import("@/lib/supabase/client");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getPublicFlags } = require("@jits/shared/api/onboarding") as typeof import("@jits/shared/api/onboarding");
  const res = await getPublicFlags(supabase);
  if (!res.ok) return null;
  const value = res.data[SIGNUP_GK_FLAG_KEY];
  return typeof value === "boolean" ? value : null;
}

export const defaultSignupFlagDeps: SignupFlagDeps = {
  override: SIGNUP_GK_OVERRIDE,
  fetchRemote: fetchRemoteDefault,
  readCache: async () => parseCachedFlag(await AsyncStorage.getItem(SIGNUP_GK_CACHE_KEY)),
  writeCache: (enabled) =>
    AsyncStorage.setItem(SIGNUP_GK_CACHE_KEY, JSON.stringify({ enabled, at: new Date().toISOString() })),
  compiledDefault: SIGNUP_GK_DEFAULT,
  timeoutMs: SIGNUP_GK_FETCH_TIMEOUT_MS,
};

let last: SignupFlagResolution | null = null;
let inflight: Promise<SignupFlagResolution> | null = null;

/**
 * Fetches and resolves the flag (launch, Welcome mount, resolver mount).
 * Concurrent callers share one fetch; the result is remembered for
 * `getLastSignupFlag()`.
 */
export function refreshSignupFlag(deps: SignupFlagDeps = defaultSignupFlagDeps): Promise<SignupFlagResolution> {
  if (inflight) return inflight;
  inflight = resolveSignupFlag(deps)
    .then((resolution) => {
      last = resolution;
      return resolution;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** The last resolution this run, or null before the first one finishes. */
export function getLastSignupFlag(): SignupFlagResolution | null {
  return last;
}

/** The last resolution, else a fresh one (step guards, Login's Register link). */
export function currentSignupFlag(deps: SignupFlagDeps = defaultSignupFlagDeps): Promise<SignupFlagResolution> {
  return last ? Promise.resolve(last) : refreshSignupFlag(deps);
}

export function __resetSignupFlagForTests(): void {
  last = null;
  inflight = null;
}
