import "react-native-url-polyfill/auto";
import { Platform } from "react-native";
import { createClient, processLock } from "@supabase/supabase-js";
import type { Database } from "@jits/shared/types/database";
import { env } from "../env";
import { SecureStoreAdapter } from "./secure-storage";
import { devRpcFetch } from "@/lib/dev/dev-sim-hooks";

/**
 * Supabase client for the React Native app.
 *
 * - Auth tokens persisted via `expo-secure-store` (see `secure-storage.ts`).
 * - `lock: processLock` is REQUIRED on React Native. Without it, auth-js falls
 *   back to a no-op lock (no `navigator.locks` outside a browser), so the
 *   mount-time `getSession()`, the `autoRefreshToken` timer, and the
 *   `INITIAL_SESSION` emission race on the stored session at cold start. That
 *   race intermittently stalls the auth gate and wedges the app on the
 *   "Loading..." screen until a restart. `processLock` serializes them.
 *   NOTE: with a real lock active, never `await` a Supabase call inside an
 *   `onAuthStateChange` callback (it runs while the lock is held -> deadlock);
 *   see `auth-context.tsx`.
 * - `detectSessionInUrl: false` because there's no URL bar; deep-link auth
 *   (e.g. password reset, OAuth) will be handled separately.
 * - Realtime `heartbeatIntervalMs: 15_000` mirrors the web client to prevent
 *   silent disconnects on flaky mobile networks.
 * - `worker` option is intentionally omitted: Web Workers don't exist on
 *   React Native; the realtime client falls back to its default behavior.
 * - `x-elo-platform` (`ios` / `android`) on every request: the backend's
 *   `_request_platform()` reads it into `athlete_live_sessions.platform` and
 *   `athlete_location_events.platform` (live location fixes 4.4). Native
 *   requests have no CORS preflight, so a custom header is safe here; the
 *   server ignores it where it does not read it.
 * - `x-elo-client-caps` on every request: the client capabilities this
 *   bundle declares, a comma-separated list the backend's
 *   `_request_client_caps()` reads (jr_be 024 3.3) to stamp the caller's side
 *   of a challenge or the inviter's invite. It is declared here and nowhere
 *   else (X-09, `timekeeper-mode-guard.test.ts`), and only by a build that
 *   carries the whole UI each token promises: a partial build must never
 *   declare one, or a pair would get a match that build cannot finish. Web
 *   sends no capability.
 */
/**
 * The capabilities, in header order, one quoted token per line (CONTRACT.md
 * part 2 section 3). Removing one line is the whole of that capability's
 * rollback:
 *  - the shipped token, still sent so an older server stamps this phone as it did;
 *  - admission to timekeeper-mode matches (B-25; stored in the new tk2 columns, A-3);
 *  - the own-weight rules of a two-athlete match (D-9). The D-9 rollback deletes this line.
 */
export const CLIENT_CAPABILITIES = [
  "timekeeper_v1",
  "timekeeper_v2",
  "own_weight_v1",
] as const;

export const SUPABASE_CLIENT_HEADERS = {
  "x-elo-platform": Platform.OS,
  "x-elo-client-caps": CLIENT_CAPABILITIES.join(","),
} as const;

export const supabase = createClient<Database>(
  env.supabaseUrl,
  env.supabaseAnonKey,
  {
    auth: {
      storage: SecureStoreAdapter,
      lock: processLock,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    realtime: {
      params: { eventsPerSecond: 10 },
      heartbeatIntervalMs: 15_000,
    },
    // DEV ONLY, a Foundation hook seam: the request interceptor (lib/dev/dev-sim-hooks.ts, X-08); never installed in a release bundle.
    global: { headers: { ...SUPABASE_CLIENT_HEADERS }, ...(__DEV__ ? { fetch: devRpcFetch } : {}) },
  },
);
