/**
 * The `signup_gk` flag (specs/signup-gk section 6.1): which signup a
 * signed-out or pending athlete gets. Resolution order:
 *
 *  1. `EXPO_PUBLIC_SIGNUP_GK` (`SIGNUP_GK_OVERRIDE`, a build or QA override);
 *  2. the remote value from the anon RPC `get_public_flags()`, capped at
 *     2.5 s, fetched at launch and again when Welcome or the resolver mounts;
 *  3. the last remote value cached in AsyncStorage (a read is capped at
 *     500 ms; cache writes are never awaited);
 *  4. the compiled default `SIGNUP_GK_DEFAULT` (`false` in the first OTA).
 *
 * Definitive server answers fail closed: a missing RPC (an old backend) or a
 * reply without the `signup_gk` key reads as off, and that off is cached. Only
 * an unknown answer (a network error, a timeout, an unexpected reply) falls
 * through to the cache, then the default. Nothing here throws. The latch
 * (`latch.ts`) is applied on top by the router; a flag that reads off always
 * wins there.
 *
 * Launch latency (`resolveLaunchSignupFlag`): when the cache already reads
 * off, a signed-out or pending launch goes to the old flow at once and the
 * remote value is refreshed in the background for next time. The launch waits
 * (up to the cap) only when the cache reads on or is empty.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SignupFlagSource } from "@jits/shared/analytics";
import { SIGNUP_GK_DEFAULT, SIGNUP_GK_OVERRIDE } from "@/lib/env";
import { ONBOARDING_WELCOME_HREF } from "@/lib/invites/launch-route";

export const SIGNUP_GK_FLAG_KEY = "signup_gk" as const;
export const SIGNUP_GK_CACHE_KEY = "elorated.signup-gk.flag.v1";
export const SIGNUP_GK_FETCH_TIMEOUT_MS = 2500;
/**
 * The longest a cache read may take before it counts as no cache. An
 * AsyncStorage read that never settles must not hold the launch or the shared
 * resolution that every caller waits on.
 */
export const SIGNUP_GK_CACHE_READ_TIMEOUT_MS = 500;

export interface SignupFlagResolution {
  enabled: boolean;
  source: SignupFlagSource;
}

export interface SignupFlagDeps {
  override: boolean | null;
  /**
   * The remote value, or null when unknown (network error, unexpected reply).
   * A missing RPC or a reply without the key is a definitive `false`.
   */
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

/** The cached value, or null when absent, failing or slower than the read cap. */
function readCacheBounded(deps: SignupFlagDeps): Promise<boolean | null> {
  let read: Promise<boolean | null>;
  try {
    read = deps.readCache();
  } catch {
    return Promise.resolve(null);
  }
  return withTimeout(read, SIGNUP_GK_CACHE_READ_TIMEOUT_MS);
}

/** The pure resolution, every dependency injected (unit-tested per source). */
export async function resolveSignupFlag(deps: SignupFlagDeps): Promise<SignupFlagResolution> {
  if (deps.override !== null) return { enabled: deps.override, source: "override" };

  // Fire and forget: a write that fails or never settles never blocks the
  // route (nor the shared resolution every caller waits on).
  const writeCache = (value: boolean) => {
    try {
      void deps.writeCache(value).catch(() => undefined);
    } catch {
      // A synchronous throw is ignored too.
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
    writeCache(remote);
    return { enabled: remote, source: "remote" };
  }
  // A reply that lands after the cap still refreshes the cache for next time.
  void pending.then((late) => (late !== null ? writeCache(late) : undefined));

  const cached = await readCacheBounded(deps);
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
  // An old backend without the RPC is a definitive answer: the old signup.
  if (!res.ok) return res.error.code === "RPC_MISSING" ? false : null;
  // The server allowlists the key; a reply without it means the flag is not on.
  const value = res.data[SIGNUP_GK_FLAG_KEY];
  return typeof value === "boolean" ? value : false;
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
/** Monotonic for the module's life (never reset, not even by the test reset). */
let runSeq = 0;

/**
 * One resolution at a time, shared by every caller (foreground refreshes and
 * the launch gate's background refresh), so repeated launches or effect runs
 * never send duplicate `get_public_flags` calls. Each run may write the cache
 * only while it is the newest run: a reply that lands after the cap from an
 * older run can never overwrite a value a newer run wrote.
 */
function sharedResolve(deps: SignupFlagDeps): Promise<SignupFlagResolution> {
  if (inflight) return inflight;
  const seq = ++runSeq;
  const guarded: SignupFlagDeps = {
    ...deps,
    writeCache: (enabled) => (seq === runSeq ? deps.writeCache(enabled) : Promise.resolve()),
  };
  const run = resolveSignupFlag(guarded).finally(() => {
    if (inflight === run) inflight = null;
  });
  inflight = run;
  return run;
}

/**
 * Fetches and resolves the flag (launch, Welcome mount, resolver mount).
 * Concurrent callers share one fetch; the result is remembered for
 * `getLastSignupFlag()`.
 */
export function refreshSignupFlag(deps: SignupFlagDeps = defaultSignupFlagDeps): Promise<SignupFlagResolution> {
  return sharedResolve(deps).then((resolution) => {
    last = resolution;
    return resolution;
  });
}

/**
 * The launch gate's resolution (signed-out and pending launches). An override
 * wins as usual. When the cache already reads off, the old flow is returned at
 * once (source `cache`) and the remote value is refreshed in the background:
 * that refresh only rewrites the cache for the next launch, it never changes
 * this run's remembered resolution, so the session stays on one flow. When the
 * cache reads on or is empty, this waits for `refreshSignupFlag` (up to the
 * cap), so a revert to off is still seen before routing.
 */
export async function resolveLaunchSignupFlag(
  deps: SignupFlagDeps = defaultSignupFlagDeps,
): Promise<SignupFlagResolution> {
  if (deps.override !== null) return refreshSignupFlag(deps);
  const cached = await readCacheBounded(deps);
  if (cached !== false) return refreshSignupFlag(deps);
  const resolution: SignupFlagResolution = { enabled: false, source: "cache" };
  last = resolution;
  // Shared with any other refresh (no duplicate call); never throws, writes the
  // cache on a known remote value and leaves this run's resolution alone.
  void sharedResolve(deps);
  return resolution;
}

/** The last resolution this run, or null before the first one finishes. */
export function getLastSignupFlag(): SignupFlagResolution | null {
  return last;
}

/** The last resolution, else a fresh one (step guards, Login's Register link). */
export function currentSignupFlag(deps: SignupFlagDeps = defaultSignupFlagDeps): Promise<SignupFlagResolution> {
  return last ? Promise.resolve(last) : refreshSignupFlag(deps);
}

/**
 * Where an in-app sign-out lands (Settings sign-out, account deletion, an
 * expired session under `useRequireAthlete`, Forgot password's back with no
 * history): Welcome (`/onboarding/welcome`) only when the new flow is known to
 * be on, else "/login" exactly as before signup G·K (PM4).
 *
 * Never "/" (jits-643p.17): "/" matches both the launch gate (`app/index.tsx`)
 * and the Home tab (`app/(app)/(tabs)/(home)/index.tsx`), and expo-router
 * breaks that tie by the current route's groups, so from any screen inside
 * `(app)` (the tabs, Settings, Delete account) "/" opens the Home tab, not the
 * gate; Home's own guard then replaces to "/" again and the athlete is stuck
 * on an empty Home. Welcome is what the gate would show a signed-out user
 * with the flow on (table 6.2, invite or not), and its own guard re-resolves
 * the flag, so going there directly loses nothing.
 *
 * Known on means the override says true, or (with no override) this run's
 * resolution says true, or (with no resolution this run) the cache says true:
 * the value `primeSignupFlagCache` read at app start once that read has
 * settled, else one cache read within the 500 ms cap. Off, unknown, an empty
 * cache, a slow cache read or an override of false all return "/login", so a
 * pending invite never sends a signed-out athlete to the invite signup and
 * nothing waits on the network.
 */
export type SignedOutHref = typeof ONBOARDING_WELCOME_HREF | "/login";

/**
 * The cache as `primeSignupFlagCache` read it at app start: `undefined` until
 * that read settles (or when it never ran), then the cached value or null
 * (empty, corrupt or failing).
 */
let primedCache: boolean | null | undefined = undefined;
let primeStarted = false;
/** Bumped by each prime and by the test reset, so a stale read never lands. */
let primeSeq = 0;

/**
 * Reads the cached flag once into module state, fire and forget, so an
 * active athlete's sign-out (whose launch never resolves the flag) lands
 * without waiting on storage (`knownSignedOutHref` answers synchronously once
 * it has settled). Called once from the root layout at module load; never
 * awaited, never throws, never fetches. It only fills the gap below the
 * override and this run's resolution, which both still win. Skipped under an
 * override (nothing to read). Later calls are no-ops.
 */
export function primeSignupFlagCache(deps: SignupFlagDeps = defaultSignupFlagDeps): void {
  if (primeStarted || deps.override !== null) return;
  primeStarted = true;
  const seq = ++primeSeq;
  let read: Promise<boolean | null>;
  try {
    read = deps.readCache();
  } catch {
    read = Promise.resolve(null);
  }
  void read
    .catch(() => null)
    .then((value) => {
      if (seq === primeSeq) primedCache = value;
    });
}

/**
 * The answer when it needs no I/O (the override, this run's resolution, or the
 * cache primed at app start), else null.
 */
export function knownSignedOutHref(deps: Pick<SignupFlagDeps, "override"> = defaultSignupFlagDeps): SignedOutHref | null {
  if (deps.override !== null) return deps.override ? ONBOARDING_WELCOME_HREF : "/login";
  if (last) return last.enabled ? ONBOARDING_WELCOME_HREF : "/login";
  if (primedCache !== undefined) return primedCache === true ? ONBOARDING_WELCOME_HREF : "/login";
  return null;
}

/**
 * `knownSignedOutHref`, else (the app-start prime has not settled yet) one
 * cache read capped at 500 ms. Never throws, never fetches.
 */
export async function signedOutHref(deps: SignupFlagDeps = defaultSignupFlagDeps): Promise<SignedOutHref> {
  const known = knownSignedOutHref(deps);
  if (known) return known;
  const cached = await readCacheBounded(deps);
  return cached === true ? ONBOARDING_WELCOME_HREF : "/login";
}

export function __resetSignupFlagForTests(): void {
  last = null;
  inflight = null;
  primedCache = undefined;
  primeStarted = false;
  primeSeq++;
  // runSeq is not reset: a late reply from an earlier run (or an earlier
  // test) can never match a newer run's sequence number.
}
