# PostHog product analytics (mobile first)

Status: build-ready spec, PM agent, 2026-12-09. Not yet reviewed by the owner; the open questions in section 15 should be answered before slice C is merged and before the release step.
Platform: `apps/mobile` and `packages/shared`. Web (`apps/web`) is deliberately out of scope for the first ship (section 11). No backend (`jr_be`) change.
Beads: tracking bead `jits-r75.10.1` (child of `jits-r75.10`, the P0 "Instrument the activation funnel end-to-end" bead); slices `jits-r75.10.1.1` (A), `.2` (B1), `.3` (B2), `.4` (C), owner setup `.5`, release `.6`, web backlog `.7`. Full map in section 14.

Code references were verified against the local `jits_web` checkout on 2026-12-09 (HEAD `a0c45bbe`). Line numbers drift; every implementer re-reads the cited code before editing and treats the line numbers as pointers, not contracts.

---

## 1. Problem

ELO RATED has no product analytics. The only telemetry is Sentry (errors, plus a few funnel messages riding on Sentry for upload, playback and timekeeper mode) and four hand-built Supabase RPC logs (`log_highlight_share_event`, `log_invite_event`, `log_location_event`, `log_invite_landing_event`). None of them can answer the questions the FTUE program (`jits-r75`) needs answered:

- What share of people who open signup become an active athlete (the activation rate)?
- Where do new athletes drop between signup, the setup wizard and their first ranked result (the assumed aha moment)?
- How often does going live lead to a challenge, a challenge to a match, and a match to a confirmed result? Where do matches get abandoned?
- Do athletes watch their highlights, open pushes, and share invites?

Real users are on the App Store build today (1.0 and 1.1), so every week without instrumentation is a cohort that can never be measured after the fact.

## 2. Decisions

### 2.1 Owner decisions (given in the brief, 2026-12-09)

1. Vendor: **PostHog Cloud, free plan only.** Billing must stay at $0 (1,000,000 product analytics events a month free).
2. **Session replay OFF.**
3. **No App Tracking Transparency prompt** (no advertising, no cross-app tracking).
4. Data region: **US cloud** (`https://us.i.posthog.com`).
5. The work has its own tracking bead (section 14).

### 2.2 PM decisions taken in this spec

| # | Decision | Why |
|---|---|---|
| PM1 | **Ship by OTA. No TestFlight build.** `posthog-react-native` is pure JS, and every native module it uses is already in the 1.0 and 1.1 binaries (section 3). | Fastest path to measuring the live cohort. A build would cost an App Store review for no benefit. |
| PM2 | **Do not add `expo-localization`** (or any other optional native peer). PostHog then omits `$locale` and `$timezone`, which we do not need. | It is a native module; adding it would force a build and break PM1. |
| PM3 | **One PostHog project for every environment.** The free plan allows exactly one project (posthog.com/pricing, checked 2026-12-09). Every event carries an `app_channel` super property read from `expo-updates` (`Updates.channel`: `production`, `preview`, `development`, or `dev` for a Metro dev session), which is reliable, unlike `EXPO_PUBLIC_APP_ENV`. | `EXPO_PUBLIC_APP_ENV` is `staging` on the production build profile (`eas.json` `build.production.env`, bead `jits-i1n`), and every production OTA has been published with `staging` to match. Tagging events with it would label real users as staging. The EAS channel is baked into the binary by the build profile and cannot drift. |
| PM4 | The PostHog **distinct id is `athletes.id`** (never the Supabase auth user id, never the email). Person properties are limited to `athlete_status`, `platform_role` and `is_bot`, so internal and bot accounts can be filtered. **No email, name, username, date of birth, gender, weight, gym, city, coordinates or Instagram handle ever goes to PostHog**, as an event property or a person property. | Data minimisation. `athletes.id` is what every domain table uses (`match_participants`, videos, invites, push registration), so PostHog data can be joined to Supabase by id when needed. |
| PM5 | Events before the athlete row exists (signup, the first wizard steps) are captured **anonymously** and merged into the athlete on `identify` (PostHog's standard anonymous-to-identified merge). | The activation funnel starts before there is an athlete id. |
| PM6 | **Screen views are captured manually** from `useSegments()` in the root layout, never with `captureScreens` (it does not work with expo-router; the SDK's own typings say so, `posthog-react-native/dist/types.d.ts` `captureScreens` doc). Screen names are the **route template** (for example `/match/[matchId]`), so they never contain ids. | Low cardinality, no ids in screen names, no dependency on navigation internals. |
| PM7 | **Autocapture of touches stays off** (`captureTouches: false`, the SDK default). App lifecycle events stay on (`captureAppLifecycleEvents: true`: Application Installed, Updated, Opened, Backgrounded). | Touch autocapture is high volume and low signal, and it captures `accessibilityLabel` and `children` text by default, which can include athlete names. |
| PM8 | **Minimal duplication of existing telemetry.** Sentry upload/playback/timekeeper messages and the four Supabase RPC logs stay exactly as they are. PostHog gets only the small set of events that must sit in the same funnel as the activation and match ladders: `video_upload_finished` (outcome only), `highlight_viewed`, `invite_shared`, `went_live`. Detailed fields (throughput, bitrate, location accuracy, share channel per step) stay in their existing sinks. | One place to build the core funnels without paying twice for detail that already has a home. |
| PM9 | **PostHog error tracking, feature flags, surveys and session replay are all off** in the SDK config. Remote feature flags are disabled with `disableRemoteFeatureFlags: true`. Remote config still loads once per launch (`disableRemoteConfig` is omitted from the React Native options type and is a deprecated no-op in 5.2); that request is not an event and does not count against the event quota. Sentry remains the only error tool. | Volume, privacy, and the free plan's separate quotas. Flags would add a network call per launch for nothing. |
| PM10 | **Web stays out of the first ship.** The invite landing page already has a first-party funnel (`apps/web/lib/invites/beacon.ts` to `/api/invite-events` to the `log_invite_landing_event` RPC), and the privacy policy promises no third-party tracking pixels on the web (`PRIVACY_POLICY.md:396`). Adding `posthog-js` there would add the first third-party script and a cookie/consent question for a page that is already measured. A backlog bead records the option. | Section 11. |
| PM11 | Analytics is **disabled when no key is configured and in `__DEV__`**, with a local opt-in (`EXPO_PUBLIC_POSTHOG_DEV=1`). Every public function of the analytics module is a safe no-op when disabled and never throws. | Mirrors the Sentry pattern (`apps/mobile/lib/error-tracking/sentry.ts:92-99`) and keeps tests and local runs free of network calls. |
| PM12 | `eas.json` is **not** touched. The key lives in the EAS environments (`eas env`), and `app.config.js` bakes it into `extra` like the Sentry DSN. | An `eas.json` change is build-only under the deploy rules (`jits_web/CLAUDE.md` "Requires a TestFlight build"), and the `extra` route is the proven OTA-safe one (`FACEBOOK_APP_ID`, `apps/mobile/app.config.js:157-160`). |

## 3. OTA or TestFlight: verdict **OTA**

**Verdict: this whole change ships by OTA (EAS Update) on runtime 1.1, and optionally 1.0 by cherry-pick. It does not need a TestFlight build, as long as slice A follows the constraints at the end of this section.**

Evidence:

1. **The SDK has no native code.** `posthog-react-native@5.2.0` (latest on npm, 2026-12-09) ships only `dist/`, `tooling/`, `README.md`, `MIGRATION.md`, `LICENSE`, `package.json`: no `ios/`, no `android/`, no `expo-module.config.json`. Its runtime dependencies are pure JS: `@posthog/core ^1.72.0`, `@posthog/types`, `@babel/runtime`.
2. **Every native touchpoint is an optional peer, loaded by `try { require(...) } catch {}`** (`dist/optional/Optional*.js`). All peers are optional (`peerDependenciesMeta` marks each one `optional: true`). The ones it would use are already in the shipped binary:

   | Optional peer | What PostHog uses it for | In `apps/mobile/package.json` |
   |---|---|---|
   | `expo-file-system` (>= 13) | persistent event queue and ids (new `Paths`/`File` API, so SDK 54's v19 works) | `"expo-file-system": "~19.0.22"` (:41) |
   | `@react-native-async-storage/async-storage` | storage fallback | `"2.2.0"` (:23) |
   | `expo-application` | `$app_version`, `$app_build`, `$app_namespace` | `"~7.0.8"` (:33) |
   | `expo-device` | `$device_name`, `$os_name`, `$os_version`, `$is_emulator` | `"~8.0.10"` (:39) |
   | `expo-updates` | OTA context | `"~29.0.17"` (:57) |
   | `react-native-svg` | surveys UI (disabled) | `"15.15.5"` (:70) |
   | `react-native-safe-area-context` | surveys UI (disabled) | `"~5.6.0"` (:68) |
   | `expo-localization` | `$locale`, `$timezone` | **absent; must stay absent (PM2).** The optional require fails quietly and the two properties are omitted (`dist/native-deps.js`, `getAppProperties`). |

3. **Those modules are in the field binaries.** `apps/mobile/package.json` last changed on 2026-10-01 (`3b714f33`), before the 1.0 builds (27, 28; 2026-10-23) and the 1.1 build (29; 2026-12-09). `git log -- apps/mobile/package.json` confirms it.
4. **Runtime version policy:** `apps/mobile/app.json:11-13` `"runtimeVersion": { "policy": "appVersion" }`, current `expo.version` `1.1` (:5). Nothing in this change touches `expo.version`, `plugins`, `ios`/`android` blocks, `updates`, `metro.config.js`, `babel.config.js` or `eas.json`, so the runtime does not fork.
5. **The config route is OTA-safe.** A new `extra` key in `app.config.js` travels in the update manifest (`manifest.extra.expoClient.extra`) and is read with `Constants.expoConfig.extra`, which is how `FACEBOOK_APP_ID` reached field builds by OTA (`apps/mobile/app.config.js:157-160`: "Config, not native: it reaches a field build by OTA").
6. **Session replay would need a build**, because it requires the native `@posthog/react-native-plugin` / `posthog-react-native-session-replay` package. Replay is off by owner decision, so this is noted only. Do not install either package.

Constraints slice A must respect to keep the verdict true (each is an acceptance criterion):

- Add exactly one dependency, `posthog-react-native`, pinned to an exact version (`"5.2.0"` or the latest 5.x at build time), to `apps/mobile/package.json`. No other dependency is added or changed.
- Prove that the native module set did not change: `cd apps/mobile && npx expo-modules-autolinking resolve --platform ios --json` and `npx react-native config` (the `dependencies` keys) produce identical output before and after the install. Paste both diffs (empty) into the PR.
- No `posthog-react-native/expo` config plugin, no change to `app.json` `plugins`.
- `npx expo export --platform ios --no-bytecode` passes (Metro treats the SDK's `try`/`catch` requires of absent modules as optional dependencies; this command proves it).

Release consequence: the OTA must be published with `--environment production` so that `EXPO_PUBLIC_POSTHOG_KEY` resolves from the EAS environment (`eas update` ignores `eas.json` `build.<profile>.env`, `jits_web/CLAUDE.md:181`), and the publisher confirms the key is in the published manifest's `extra` before announcing it. If the key is missing, the OTA ships with analytics disabled, which is safe but measures nothing.

## 4. Architecture

```
packages/shared/src/analytics/        (shared vocabulary, platform-free, slice A)
  events.ts        event names + typed property map (the catalog in section 7)
  screen-name.ts   normalizeScreenName(segments)  (pure)
  index.ts         re-exports
apps/mobile/lib/analytics/            (mobile client, slice A)
  config.ts        reads key/host/dev opt-in; computes enabled
  client.ts        owns the single PostHog instance; track/trackOnce/screen/identify/reset/flush
  super-properties.ts  app_channel, ota_update_id, runtime_version, app_env_label
  analytics-bootstrap.tsx  <AnalyticsBootstrap/>: identity sync + screen tracking
  index.ts         the public API (section 5); the ONLY import path for call sites
```

`packages/shared` holds only the vocabulary (names and property types) so a future web client uses the same events. It has no dependency on any SDK.

`apps/mobile/app/_layout.tsx` calls `initAnalytics()` at module scope next to `initSentry()` (:57) and mounts `<AnalyticsBootstrap />` inside `<AuthProvider>` next to `<SentryUserBootstrap />` (:149). The bootstrap must be inside the expo-router tree that `useSegments()` can read (the root layout is; `usePathname`/`useSegments` work there per the expo-router screen-tracking guide).

## 5. Public API of the analytics module (exact; slices B1 and B2 build against this)

### 5.1 `@jits/shared/analytics` (new export: `"./analytics": "./src/analytics/index.ts"` in `packages/shared/package.json#exports`; not added to the root barrel)

```ts
// packages/shared/src/analytics/events.ts

/** Property values PostHog receives. Never objects, arrays or free text. */
export type AnalyticsValue = string | number | boolean | null;

export type MatchMode = "self_run" | "timekeeper";
export type MatchViewerRole = "challenger" | "opponent" | "timekeeper";
export type AuthMethod = "email" | "google" | "apple";
export type SetupStep = "tos" | "identity" | "training";

/** Every event the apps may send, with its exact property shape. */
export interface AnalyticsEventMap {
  // Activation ladder
  signup_viewed: { has_invite: boolean };
  signup_submitted: { method: "email"; needs_email_confirmation: boolean; has_invite: boolean };
  signed_in: { method: AuthMethod; surface: "login" | "signup" };
  setup_step_viewed: { step: SetupStep; step_index: number; step_count: number; source: "profile_setup" };
  athlete_activated: { source: "profile_setup" | "invite_setup"; free_agent: boolean };
  push_permission_result: { granted: boolean };
  // Arena
  went_live: { attempt: "tap" };
  go_live_failed: { reason: "error" | "ignored" };
  challenge_sent: { challenge_id: string; close_band: boolean };
  challenge_prompt_shown: { challenge_id: string; queued_count: number };
  challenge_accepted: { challenge_id: string; crossing: boolean };
  challenge_declined: { challenge_id: string; by: "user" | "busy" | "entered_other_match" };
  // Match
  match_started: { match_id: string; mode: MatchMode; role: MatchViewerRole; challenge_id: string | null };
  match_result_recorded: { match_id: string; mode: MatchMode; role: MatchViewerRole; result_type: "submission" | "draw"; queued: boolean };
  match_completed: { match_id: string; mode: MatchMode; role: MatchViewerRole };
  match_disputed: { match_id: string; mode: MatchMode; has_reason: boolean };
  match_abandoned: {
    match_id: string;
    mode: MatchMode;
    role: MatchViewerRole;
    stage: "before_start" | "live" | "after_live";
    reason: string; // a CODE from a closed set, see section 7; never free text
  };
  timekeeper_request_answered: { match_id: string; accepted: boolean };
  // Video
  recording_started: { match_id: string };
  recording_stopped: { match_id: string; duration_s: number; truncated: boolean };
  video_upload_finished: {
    match_id: string;
    outcome: "uploaded" | "failed" | "abandoned";
    error_class: string | null; // UploadErrorClass code or abandon reason code
  };
  // Engagement
  highlight_viewed: { highlight_id: string; own: boolean; source: string };
  notification_opened: { type: string | null; kind: string | null; outcome: "routed" | "dropped_in_match" };
  invite_shared: { invite_kind: "join" | "challenge"; completed: boolean; activity_type: string | null };
}

export type AnalyticsEventName = keyof AnalyticsEventMap;
export type AnalyticsEventProps<E extends AnalyticsEventName> = AnalyticsEventMap[E];

/** Runtime list of names, same order as the map (for tests and a future web client). */
export const ANALYTICS_EVENT_NAMES: readonly AnalyticsEventName[];
```

```ts
// packages/shared/src/analytics/screen-name.ts

/**
 * Turn expo-router segments (route templates, e.g.
 * ["(app)", "match", "[matchId]"]) into a stable screen name.
 * Rules, in order:
 *  1. Drop group segments: anything matching /^\(.*\)$/.
 *  2. Keep dynamic segments verbatim as templates: "[matchId]", "[...rest]".
 *     Any segment that is NOT a template and looks like an id (UUID, or 6+
 *     chars containing a digit run of 4+) is replaced with "[id]" as a guard.
 *  3. Join with "/" and prefix "/".
 *  4. An empty result maps by the last group: "(home)" -> "/home",
 *     otherwise "/" (the root index redirect).
 * Returns null for routes that must not be tracked: "/" (app/index.tsx is a
 * redirect), "/film-room" (redirect), anything starting with "/+".
 */
export function normalizeScreenName(segments: readonly string[]): string | null;
```

### 5.2 `@/lib/analytics` (mobile; the only module call sites import)

```ts
/** Create the PostHog client if enabled. Idempotent. Call once at module scope in app/_layout.tsx. */
export function initAnalytics(): void;

/** True when a client exists (key present, and not __DEV__ unless EXPO_PUBLIC_POSTHOG_DEV=1). */
export function isAnalyticsEnabled(): boolean;

/** Send one event. No-op when disabled. Never throws (catches and drops SDK errors). */
export function track<E extends AnalyticsEventName>(event: E, props: AnalyticsEventProps<E>): void;

/**
 * Send an event at most once per dedupeKey for the life of the JS runtime
 * (in-memory Set; a cold start resets it). Use for per-match events that can be
 * reached on several paths, e.g. trackOnce(`match_completed:${matchId}`, ...).
 */
export function trackOnce<E extends AnalyticsEventName>(dedupeKey: string, event: E, props: AnalyticsEventProps<E>): void;

/** Send a $screen event. No-op when disabled or when name equals the last screen sent. */
export function trackScreen(name: string): void;

/** Identify the signed-in athlete. Safe to call repeatedly; only re-sends when an input changed. */
export function identifyAthlete(input: {
  athleteId: string;
  status: string;            // athletes.status: pending | active | inactive
  platformRole: string | null;
  isBot: boolean;
}): void;

/** Forget the identified athlete (sign-out). Re-registers super properties afterwards. */
export function resetAnalytics(): void;

/** Flush the queue (used by tests and, optionally, before sign-out). Resolves even when disabled. */
export function flushAnalytics(): Promise<void>;

/** Side-effect component: identity sync + screen tracking. Renders null. */
export function AnalyticsBootstrap(): null;

export { normalizeScreenName } from "@jits/shared/analytics";
export type { AnalyticsEventName, AnalyticsEventProps } from "@jits/shared/analytics";

/** Test-only: drop the client and all in-memory state. */
export function __resetAnalyticsForTests(): void;
```

Contract notes that B1 and B2 rely on:

- Call sites import only from `@/lib/analytics`, never from `posthog-react-native`.
- Call sites fire **after** the operation succeeded (after the `Result` is `ok`), never inside a React state updater (an updater can run twice in Strict Mode and on re-render), and never in render.
- `track` and `trackOnce` are synchronous and fire-and-forget. Call sites never `await` them and never branch on them.
- In Jest the module is a no-op without configuration (no key in the test environment), so existing tests need no change. Tests that assert an event mock `@/lib/analytics` locally (`jest.mock("@/lib/analytics", () => ({ track: jest.fn(), trackOnce: jest.fn() }))`).

## 6. Slice A: foundation (SDK, config, identity, screens)

### 6.1 Config and environment

- `apps/mobile/app.config.js` `extra`: add `POSTHOG_KEY: process.env.EXPO_PUBLIC_POSTHOG_KEY || undefined` and `POSTHOG_HOST: process.env.EXPO_PUBLIC_POSTHOG_HOST || undefined`, with a comment in the style of `FACEBOOK_APP_ID` (optional, not in `REQUIRED_ENV`, config not native, reaches field builds by OTA). Do not add them to `REQUIRED_ENV`: a missing key must never fail a build.
- `apps/mobile/lib/env.ts`: extend `OptionalEnvKey` with `"POSTHOG_KEY" | "POSTHOG_HOST"` and add `posthogKey` / `posthogHost` getters using `readOptionalEnv` (extra first, then `process.env.EXPO_PUBLIC_*`).
- `EXPO_PUBLIC_POSTHOG_DEV`: read directly with static member access (`process.env.EXPO_PUBLIC_POSTHOG_DEV`) like `APPLE_SIGN_IN_ENABLED` (`lib/env.ts:98`), so Metro inlines it. It only matters in `__DEV__`.
- `apps/mobile/.env.example`: add the three keys with comments: `EXPO_PUBLIC_POSTHOG_KEY=` (project API key, `phc_...`, public by design), `EXPO_PUBLIC_POSTHOG_HOST=` (default `https://us.i.posthog.com`), `EXPO_PUBLIC_POSTHOG_DEV=` (set `1` to send events from a dev session).
- Enabled rule: `key present (non-blank, not a placeholder such as "your-posthog-key-here") AND (!__DEV__ OR EXPO_PUBLIC_POSTHOG_DEV === "1")`.
- Host default `https://us.i.posthog.com`.

### 6.2 SDK options (exact)

```ts
new PostHog(key, {
  host,
  captureAppLifecycleEvents: true,
  enableSessionReplay: false,
  persistence: "file",
  flushAt: 20,
  flushInterval: 30_000,
  maxBatchSize: 50,
  maxQueueSize: 1000,
  preloadFeatureFlags: false,
  disableRemoteFeatureFlags: true, // remote config still loads once per launch; not an event
  sendFeatureFlagEvent: false,
  disableSurveys: true,
  personProfiles: "identified_only",
  errorTracking: { autocapture: false },
  // disableGeoip left at default (false): PostHog derives country/city from the
  // request IP; the owner enables "Discard client IP data" in project settings.
});
```

Use the imperative client (`new PostHog(...)`), not `<PostHogProvider>`: the provider's autocapture defaults (`captureScreens: true`) are wrong for expo-router, and an imperative module mirrors `sentry.ts`. Verify each option name against the installed SDK's `.d.ts` (they were read from 5.2.0 on 2026-12-09); if an option was renamed, use the new name and note it in the PR.

### 6.3 Super properties

Registered with `posthog.register()` right after construction and again after every `reset()`:

| Property | Value |
|---|---|
| `app_channel` | `Updates.channel` from `expo-updates`, or `"dev"` when null or `__DEV__` |
| `runtime_version` | `Updates.runtimeVersion` or null |
| `ota_update_id` | `Updates.updateId` or null (`"embedded"` when `Updates.isEmbeddedLaunch`) |
| `app_env_label` | `Constants.expoConfig.extra.APP_ENV` (the raw Sentry label; informative only, never used for filtering, because it is `staging` on production builds) |
| `signup_flow` | `"gk"` or `"legacy"`, only once a signup flow was decided for a signed-out or pending person (jits-643p.24). Set by `setSignupFlowProperty` from `decideSignupFlow`, not by `register` at construction; re-registered after every reset while this run still holds a decision. Removed (a persisted value included) when an athlete who is not signing up (not pending, not seen pending this run) is identified, and ignored while that athlete stays identified. Lifetime and the cases that clear it: `specs/signup-gk/spec.md` section 10. |

`lib/updates/app-version.ts:21` already reads `Updates.updateId`; reuse its helper if it fits.

### 6.4 Identity (`AnalyticsBootstrap`)

Read `useAuth()` (`lib/auth/hooks`), like `SentryUserBootstrap` (`lib/error-tracking/sentry-user-bootstrap.tsx`). `athlete` is the `AthleteGuardRow` (`packages/shared/src/api/queries.ts:72-80`); `athlete.id` is `athletes.id`, distinct from `user.id` (the auth uid).

- When `athlete?.id` is set: `identifyAthlete({ athleteId: athlete.id, status: athlete.status, platformRole: athlete.platform_role, isBot: athlete.is_bot })`. Inside, if the client is already identified as a **different** id (`getDistinctId() !== getAnonymousId()` and `getDistinctId() !== athleteId`), call `reset()` first (shared device). Then `identify(athleteId, { athlete_status, platform_role, is_bot })`. Dedupe on the tuple so a re-render or a `refreshAthleteSoft` with the same values sends nothing.
- When `user` is null (signed out, including involuntary sign-out through `auth-context.tsx:153-176`): if the client is identified (`getDistinctId() !== getAnonymousId()`), call `resetAnalytics()`. Do **not** reset when it is already anonymous: resetting on every signed-out cold start would mint a new anonymous id per launch and break the signup funnel.
- When `user` is set but `athlete` is null (signed up, no athlete row yet): do nothing; events stay anonymous until the athlete exists (PM5).
- No change to `lib/auth/auth-context.tsx`. Reset is driven by the auth state, which covers all eight `signOut` callers and the involuntary path at once.

### 6.5 Screen tracking

In `AnalyticsBootstrap`: `const segments = useSegments();` then an effect on the joined segments computes `normalizeScreenName(segments)` and calls `trackScreen(name)` when not null. `trackScreen` dedupes consecutive identical names. No properties are attached to screen events.

Expected names (the full route list is under `apps/mobile/app/`): `/home`, `/arena`, `/matches` (the Film tab; route name kept), `/leaderboard` (Rankings), `/profile`, `/profile/stats`, `/athlete/[id]`, `/match/[matchId]`, `/match/[matchId]/timekeep`, `/match-detail/[matchId]`, `/highlight/[id]`, `/video/[id]`, `/challenge/[challengeId]`, `/practice`, `/friends`, `/invite`, `/invite/claim`, `/invite/join`, `/settings`, `/settings/...`, `/login`, `/signup`, `/forgot-password`, `/invite-code`, `/profile-setup`, `/invite-setup`, `/c/[token]`, `/legal/[doc]`. The implementer confirms on a device or simulator that `useSegments()` reports templates (`[matchId]`) and not values; if a value ever appears, the id guard in `normalizeScreenName` rule 2 catches it and the test table gets that case.

### 6.6 Tests (slice A)

- Global inert mock of `posthog-react-native` in `apps/mobile/jest.setup.js`, next to the Sentry mock (:110-133), so no suite ever loads the real SDK. Wrapper tests declare their own `jest.mock("posthog-react-native", ...)` with a spy class.
- `apps/mobile/__tests__/lib/analytics/client.test.ts`: no key means `isAnalyticsEnabled()` false and `track`, `trackOnce`, `trackScreen`, `identifyAthlete`, `resetAnalytics` do nothing and do not throw; a placeholder key is treated as missing; `__DEV__` true without the opt-in is disabled, with `EXPO_PUBLIC_POSTHOG_DEV=1` enabled; key from `extra` wins over `process.env`; the SDK is constructed once with the exact options of 6.2 (assert `enableSessionReplay: false`, `captureAppLifecycleEvents: true`, `errorTracking.autocapture: false`, `disableSurveys: true`, `preloadFeatureFlags: false`); super properties registered after construction and after reset; `trackOnce` sends once per key; `trackScreen` dedupes consecutive names; an SDK method that throws is swallowed.
- `apps/mobile/__tests__/lib/analytics/identity.test.tsx`: render `AnalyticsBootstrap` with a mocked `useAuth`: anonymous then athlete identifies once with exactly `{ athlete_status, platform_role, is_bot }` (assert no `email`, `display_name`, names, DOB, weight keys); same athlete re-render sends no second identify; status change re-identifies; athlete A to athlete B resets then identifies B; user to null resets once; signed-out cold start with an anonymous client does not reset.
- `packages/shared/src/analytics/__tests__/screen-name.test.ts` (vitest): table test covering groups dropped, `(home)` root to `/home`, dynamic templates kept, a raw UUID segment replaced by `[id]`, `/` and `/film-room` and `+native-intent` return null, nested settings routes.
- `packages/shared/src/analytics/__tests__/events.test.ts`: every name in `ANALYTICS_EVENT_NAMES` matches `/^[a-z]+(_[a-z]+)+$/`, names are unique, and the list matches the map's keys (a type-level check via a `satisfies` helper is fine).
- `apps/mobile/__tests__/app-config.test.ts` (existing) keeps passing; add a case that `POSTHOG_KEY` and `POSTHOG_HOST` pass through and are absent when unset.

### 6.7 Files slice A owns (nobody else edits them)

`packages/shared/src/analytics/**`, `packages/shared/package.json` (exports only), `apps/mobile/lib/analytics/**`, `apps/mobile/app/_layout.tsx`, `apps/mobile/lib/env.ts`, `apps/mobile/app.config.js`, `apps/mobile/.env.example`, `apps/mobile/package.json` and the root `package-lock.json`, `apps/mobile/jest.setup.js`, the new tests above, `apps/mobile/__tests__/app-config.test.ts`, and slice A's CHANGELOG entry.

### 6.8 Acceptance criteria (slice A)

1. `posthog-react-native` is the only dependency added, at an exact version; autolinking output (iOS expo-modules and `react-native config` dependencies) is identical before and after, with both diffs in the PR.
2. No change to `app.json`, `eas.json`, `metro.config.js`, `babel.config.js`; `app.config.js` changes only `extra`.
3. With no key, the app runs exactly as before: no PostHog network traffic, no errors, no warnings beyond one `__DEV__` console note at most.
4. With a key and `EXPO_PUBLIC_POSTHOG_DEV=1` in a dev session, PostHog "Activity / Live events" shows `Application Opened`, `$screen` events named per 6.5, and, after signing in, the person is the `athletes.id` with only the three person properties.
5. Sign-out (Profile, Settings, delete account) resets the identity; the next sign-in as another athlete lands on a different person.
6. The public API matches section 5 exactly (names, signatures, exported types). Any change to it is agreed with B1/B2 before merge and written back into this spec.
7. Quality gate green (section 13).

## 7. Event catalog (first ship)

Lifecycle events come from the SDK (`captureAppLifecycleEvents`); everything else is called explicitly. "Must" means required for the first ship. Every event also carries the super properties of 6.3 and PostHog's automatic `$app_version`, `$app_build`, `$os_name`, `$os_version`, `$device_name`, `$session_id`.

| # | Event | Funnel | Trigger (fire after this point) | Properties | Slice | Ship |
|---|---|---|---|---|---|---|
| L1 | `Application Installed` / `Application Updated` | Lifecycle | SDK automatic (first launch / version change) | SDK | A | Must |
| L2 | `Application Opened` | Lifecycle | SDK automatic (launch and every foreground); carries `from_background` | SDK | A | Must |
| L3 | `Application Backgrounded` | Lifecycle | SDK automatic | SDK | A | Must |
| L4 | `$screen` | Navigation | `AnalyticsBootstrap` segment effect (6.5) | `$screen_name` (route template) | A | Must |
| 1 | `signup_viewed` | Activation | mount effect in `app/(auth)/signup.tsx` (`SignupScreen`, :30; effect at :55-60, call at :59), which waits until auth has settled signed out and the pending invite has loaded, so a render that redirects (the guard at :50) does not count | `has_invite` (pending invite present, `usePendingInvite` at :39) | B1 | Must |
| 2 | `signup_submitted` | Activation | `app/(auth)/signup.tsx` `onSubmit` success path, :80 (after the error return) | `method: "email"`, `needs_email_confirmation`, `has_invite`, `flow` (`"legacy"` here; the new Email screen sends `"gk"`, jits-643p.24) | B1 | Must |
| 3 | `signed_in` | Activation | email: `app/(auth)/login.tsx:58` (before `router.replace("/")`); Google: the shared `components/auth/google-sign-in-button.tsx:47` (development moved Google out of `login.tsx` and added it to signup, jits-r75.5), after success, not on cancel or error, before `router.replace("/")`; Apple: `components/auth/AppleSignInButton.tsx:42` when the result is `signed_in` (`lib/auth/apple.ts:82`) | `method`, `surface` (Apple: `variant === "continue"` means `"signup"`, else `"login"`; Google: the button's required `surface` prop, `"login"` in `login.tsx`, `"signup"` in `signup.tsx`), `flow` (jits-643p.24: `"legacy"` on `signup`, `"gk"` on `welcome`, and on `login` the flow decided this run or null) | B1 | Must |
| 4 | `setup_step_viewed` | Activation | new `useEffect([currentStep])` in `components/profile-setup/setup-wizard.tsx` after `currentIdx` (:106, call at :120); skip when `isEditing`. The steps are still `tos` (only when the TOS is not yet accepted), `identity`, `training` after the gym signup work (jits-6mk1, re-checked 2026-12-11): the city-first location card, the gym search picker and the New gym sheet all live inside the `training` step and send no step view of their own (phase-2 candidates, section 7 phase 2) | `step`, `step_index` (0-based `currentIdx`), `step_count` (`steps.length`, 3 or 2), `source: "profile_setup"` | B1 | Must |
| 5 | `athlete_activated` | Activation (ladder end) | `lib/profile-setup/use-setup-submit.ts` `run`, immediately after the verified-active check (:274, which returns otherwise), before `refreshAthlete`; that check comes after the atomic `set_my_home_gym` call (jits-6mk1.3), so a gym refusal (for example `GYM_EXISTS`) sends nothing. Only when `!isEditing` and the athlete was not already active at submit start. Optional `analyticsSource?: "profile_setup" \| "invite_setup"` arg to `useSetupSubmit` (default `"profile_setup"`); `app/invite-setup.tsx:74` passes `"invite_setup"` (its Save, `useInviteSave`, submits either the inviter's gym or free agent through the same `submit`). Use `trackOnce(\`athlete_activated:${resolvedAthleteId}\`, ...)`. | `source`, `free_agent` (the gym choice was free agent; an existing gym or a New gym draft is `false`) | B1 | Must |
| 6 | `push_permission_result` | Activation | `lib/notifications/push-registration-bootstrap.tsx:50-55`, **only when the OS prompt was actually shown this time**. `lib/notifications/register-push.ts` `ensurePermission` (:119-130) reports a `prompted: boolean` threaded through the result: on iOS, prompted only when the existing status was undetermined; on Android 13 and later (API 33+, runtime `POST_NOTIFICATIONS`), prompted when the existing status was undetermined or denied with `canAskAgain` true; on Android below 13 never prompted (notifications are granted at install, so no event). | `granted` | B1 | Must |
| 7 | `went_live` | Arena | `lib/arena/arena-store.ts` drive loop, `if (r === true)` at :1004, call at :1008, before `settleWaiter` (:1009), only when `intent.explicit` (a tap, not a silent restore) | `attempt: "tap"` | B2 | Must |
| 8 | `go_live_failed` | Arena | `arena-store.ts:1014` (before `setIntent(false,false)` at :1017), only when `intent.explicit` | `reason` (`r === false` gives `"error"`, `"ignored"` gives `"ignored"`) | B2 | Must |
| 9 | `challenge_sent` | Arena | `lib/arena/use-arena-challenge.ts` `sendChallenge`, after `setCapReached(false)` at :1757 | `challenge_id` (`result.data.id`), `close_band` (`!!options?.closeBand`) | B2 | Must |
| 10 | `challenge_prompt_shown` | Arena | `components/arena/challenge-prompt-sheet.tsx` effect at :317-333, next to the `challengeArrived` haptic (:331), which runs once per new `challengeId` (`shownIdRef`) | `challenge_id`, `queued_count` (`moreCount`) | B2 | Must |
| 11 | `challenge_accepted` | Arena | `use-arena-challenge.ts` `accept`, after `acceptedNotEnteredRef.current.add(...)` at :1889 | `challenge_id`, `crossing` | B2 | Must |
| 12 | `challenge_declined` | Arena | user: `use-arena-challenge.ts` `decline` after `settle(...)` at :2083 (`by: "user"`); busy: `declineAsBusy` ok at :927 (`by: "busy"`); on entering a match: `settleOthersAfterEntry`, one event per id in `result.data.declined` (:572) (`by: "entered_other_match"`) | `challenge_id`, `by` | B2 | Must |
| 13 | `match_started` | Match | two-athlete: `lib/match-flow/use-dual-auto-start.ts` success at :257, and the lost-race-but-live branch :246-248; timekeeper mode: `lib/match-flow/use-timekeeper-start.ts:192`; and a step-transition effect in `lib/match-flow/use-wizard-sync.ts` that fires on the first move from a before-start step (`crew`, `weight`, `ready`) to `live` or later, excluding a match that is cancelled (for example a weight-dispute no contest, which moves an athlete straight to the no-contest `summary`), which covers timekeeper-mode athletes (who do not call the start themselves) and reconciler-driven starts. A screen that mounts directly on `live` or later does not fire from that effect (no transition was seen). All paths share `trackOnce(\`match_started:${matchId}\`, ...)` so each device sends one per match per runtime. Mode and role from `useMatchFlow()` roles (`MatchRoles.mode`, `.viewer`; `lib/match-flow/match-roles.ts:101`) or the hook's own inputs. | `match_id`, `mode`, `role`, `challenge_id` (when in scope, else null) | B2 | Must |
| 14 | `match_result_recorded` | Match | `lib/match-flow/use-record-result.ts` after the ok result at :125 (`const queued = ...`) | `match_id`, `mode`, `role`, `result_type` (`outcome`: `"submission"` or `"draw"`, `use-result-form.ts:5`), `queued` | B2 | Must |
| 15 | `match_completed` | Match (aha candidate) | `lib/match-flow/use-wizard-sync.ts`: a new effect on the current step that fires when it becomes `"summary"` (all four `trackSummary` paths, :169/:186/:204/:372, land there). Do NOT fire inside `trackSummary` or any `setStepState` updater. `trackOnce(\`match_completed:${matchId}\`, ...)` | `match_id`, `mode`, `role` | B2 | Must |
| 16 | `match_disputed` | Match | `lib/match-flow/use-dispute-submit.ts` before `onSubmitted()` at :103 | `match_id`, `mode`, `has_reason` (the reason is free text, :71; never send it) | B2 | Must |
| 17 | `match_abandoned` | Match | reconciler exits in `use-wizard-sync.ts`: `exitCancelled` (:215) and `exitNoContest` (:232), branch :343-352 (`voided`, timekeeper `cancelReason`, plain cancel), lost seat :291/:303; self-leave before start `lib/match-flow/use-faceoff-leave.ts:150` (also used by the crew step); timekeeper leave `use-faceoff-leave.ts:163-171` and `use-timekeeper-live-leave.ts:55-60`. `trackOnce(\`match_abandoned:${matchId}\`, ...)` so the first cause wins. | `match_id`, `mode`, `role`, `stage` (from the step at exit: `crew`/`weight`/`ready` give `before_start`, `live` gives `live`, later gives `after_live`), `reason` (closed set: `self_left`, `timekeeper_left`, `voided`, `cancelled`, `lost_seat`, or the server `cancelReason` code from `packages/shared/src/api/queries.ts:490`: `athlete_left`, `no_timekeeper`, `faceoff_timeout`, `timekeeper_offline`, `pause_timeout`, `admin_void`, `weight_dispute`, `no_longer_timekeeper`) | B2 | Must |
| 18 | `timekeeper_request_answered` | Timekeeper | `components/match-flow/crew/use-timekeep-sheet.ts:302` `respondTimekeeperRequest` ok (:304-307) | `match_id` (`res.data.matchId`), `accepted` | B2 | Must |
| 19 | `recording_started` | Video | `lib/video/use-video-recorder.ts` just before `transition("recording")` (call at :542, transition at :543) | `match_id` (the hook's `matchId` arg, :250) | B2 | Must |
| 20 | `recording_stopped` | Video | `use-video-recorder.ts` after the recording resolves, just before `handleUpload(result.uri, timing)` (`noteStopped` at :598, upload at :601), which also covers the no-URI path (:603), and on the OS-ended path right after `markTruncated` (:617-618) | `match_id`, `duration_s` (integer seconds from `timing`), `truncated` (a truncation was marked, for example `markTruncated` at :617) | B2 | Must |
| 21 | `video_upload_finished` | Video | `lib/video/video-upload-manager.ts`: uploaded at :1364 (after `trackUploaded`, :1357); failed at `park()` :1169 only when `disposition === "failed"` (not `"paused"`, which retries); abandoned in `abandonJob` :983 | `match_id`, `outcome`, `error_class` (`klass` for failed, the abandon reason code for abandoned, null for uploaded) | B2 | Must |
| 22 | `highlight_viewed` | Engagement | In the Stories viewer (jits-19w7, which replaced the pager). Own pages (`ViewerPage`, through `components/highlight-viewer/use-reel-page.ts`): `use-viewer-opened.ts:58`, next to `viewer_opened`, for the current page only, once per reel per viewer session (the viewer's `firstOpen` set) and again for a new version that lands while watching. Public feed reels (`PublicReelPage`, picked by `playsFromItem`): `usePublicReelViewed` at `public-reel-page.tsx:45`, once the page is current with a playable render, once per reel per viewer session through the same `firstOpen` set, so landing on a reel again in the same open viewer (tap, swipe or auto-advance) does not count again | `highlight_id`, `own` (`binding.canManage`: false for a reel that is not the athlete's), `source` (the existing viewer `source` code, e.g. `home`, `matches`, `push`; public reels use `"public"`) | B1 | Must |
| 23 | `notification_opened` | Engagement | `lib/notifications/handlers.ts` `handleResponse`: at the two places the tap id is claimed: the drop branch (:540, `outcome: "dropped_in_match"`) and before `navigate` (:558, `outcome: "routed"`). The unlisted gym pushes added with jits-6mk1.5 (`type: "gym"`, held during a match, never dropped) count like any other held tap. Held taps re-enter `handleResponse` later and must count once. Cold-start taps flow through `markNotificationRouterReady` (:670) into the same function. Edge cases: a tap dropped because the athlete signed out is not counted; a held tap later dropped by a match entry counts as `dropped_in_match`; a held tap that turns out to be about the current match (`isAboutCurrentMatch`) counts as `routed`. | `type` (`data.type` or null), `kind` (`data.kind` or null) | B1 | Must |
| 24 | `invite_shared` | Engagement | `lib/invites/share-invite.ts` after `Share.share` resolves (:25-27), next to `logInviteEvent("shared")` (:32-35) | `invite_kind` (`invite.kind`), `completed` (`action === "sharedAction"`), `activity_type` (iOS app identifier or null) | B1 | Must |
| 25 | `video_upload_started` | Video | `lib/video/video-upload-manager.ts` `runJob`, right after `trackRunStart` (added 2026-12-21, jits-oibe.2): once per run, so an automatic resume or Try again counts again | `match_id`, `trigger` (`start` fresh recording, `resume` automatic, `retry` the athlete's Try again) | jits-oibe.2 | Should |
| 26 | `video_upload_stalled` | Video | `lib/video/video-upload-manager.ts` `uploadBytes`, when the stall watchdog aborts an attempt (no progress for `UPLOAD_STALL_TIMEOUT_MS`) (added 2026-12-21, jits-oibe.2) | `match_id`, `attempt` (the byte attempt number in the run) | jits-oibe.2 | Should |

That is 24 explicit events plus the lifecycle and screen events. The Signup G·K events (`signup_flow_resolved`, `onboarding_step_viewed`, `signup_consent_accepted`, `onboarding_step_completed`, `onboarding_step_error`, `push_priming_choice`, `theme_changed`) are catalogued in `specs/signup-gk/spec.md` section 10; `onboarding_step_completed` (`step`, `step_index`) and `onboarding_step_error` (`step`, closed `kind`) were added with jits-643p.24 to show where the new flow loses people between a step view and its save.

Phase 2 (named here so nobody invents different names; do NOT build in the first ship): `went_offline`, `challenge_outgoing_closed` (`endOutgoing`, `use-arena-challenge.ts:910`), `match_result_confirmed` (`use-confirm-result.ts:113`), `timekeeper_requested` (`use-crew-queue.ts:96`), `recording_blocked` (`use-video-recorder.ts:466/470/731`), `highlight_shared` (`use-highlight-share.ts:438/460/593`), `athlete_profile_opened` with a `source` (`fighters-list.tsx:96`, `arena/index.tsx:347`, `friends.tsx:113`, `match-detail/[matchId].tsx:215`), `rankings_filter_changed` (`leaderboard/index.tsx:109/112`), `practice_match_completed` (`practice.tsx:117`), `invite_link_opened` (`app/c/[token].tsx:25`).

Phase 2 candidates from the gym signup work (jits-6mk1, merged from development 2026-12-11; NOT named or built yet, each needs a product decision on name and props first):
- The signup location card (`components/profile-setup/signup-location-card.tsx`, `lib/profile-setup/signup-location/use-signup-location.ts`): shown, use tapped, permission granted or denied, city matched or not. Today these go only to Sentry breadcrumbs (`lib/profile-setup/signup-location/events.ts`, `reportSignupLocationEvent`); a PostHog mirror would carry the same closed event codes and never coordinates.
- The gym search picker (`components/profile-setup/gym-picker.tsx`, `lib/profile-setup/use-gym-search.ts`): searched with no result, picked a listed gym. Never the search text (free text).
- The New gym sheet (`components/profile-setup/new-gym-sheet.tsx`): opened, and the `set_my_home_gym` outcome (`created` or `joined`, from `setMyHomeGym` in `lib/profile-setup/use-setup-submit.ts`), plus refusals by closed code (`GYM_EXISTS`, `TOO_MANY_UNLISTED_GYMS`, name invalid or blocked). Never the gym name or Instagram handle. `athlete_activated` could instead gain a `gym_mode` prop (`existing`, `new`, `free_agent`).
- Invite setup's inviter gym choice (`components/profile-setup/inviter-gym-choice.tsx`, `lib/profile-setup/use-invite-save.ts`): joined the inviter's gym or chose free agent.
- The unlisted gym pushes (jits-6mk1.5): already counted by `notification_opened` as `type: "gym"` with their `kind`; no new event needed unless gym approval funnels are wanted.

Property rules for every event (reviewers enforce):

- Values are `string | number | boolean | null` only.
- Ids allowed: `athletes.id` (only as the distinct id), `match_id`, `challenge_id`, `highlight_id`. No other athlete's id (no opponent id), no invite token or code.
- Never: email, any name or display name, username, Instagram handle, date of birth, gender, weight, gym, city, coordinates or accuracy, free text typed by a user (dispute reason, feedback), push token, Supabase error message text.
- SDK automatic properties follow the same rules. The SDK adds a `url` property to `Application Opened` from `Linking.getInitialURL()`, which can carry auth tokens (password reset, OAuth callbacks), invite tokens and athlete ids. Slice A strips it in a `before_send` hook, and no automatic property may carry a URL path, query or fragment. A unit test asserts that `Application Opened` leaves the client without `url`.

## 8. Funnels the owner can build on day one

1. **Activation:** `signup_viewed` to (`signup_submitted` or `signed_in` with `surface = signup`) to `setup_step_viewed` (step `identity`) to `athlete_activated`, window 7 days. Build onboarding funnels and breakdowns on `setup_step_viewed.step`, never on `step_index` or `step_count`: those shift when the TOS step is skipped for an athlete who already accepted it (`hasAcceptedTos`).
2. **Aha:** `athlete_activated` to first `match_completed`, window 14 days (PostHog funnel "first time" step option).
3. **Arena loop, challenger side:** `went_live` to `challenge_sent` to `match_started` to `match_completed`.
4. **Arena loop, accepter side:** `challenge_prompt_shown` to `challenge_accepted` to `match_started` to `match_completed`.

   The two sides are separate funnels because only the accepter sends `challenge_accepted`; a single funnel with that step would drop every challenger (about half of all participants) at it. `went_live` is sent on explicit taps only, so an athlete the app restores to live (a launch with `looking_for_ranked` true, or a return to the foreground) has no `went_live` in that session. To measure match conversion, start the arena funnels at `challenge_sent` (challenger) and `challenge_prompt_shown` (accepter); use `went_live` only to study the tap itself.
5. **Match health:** `match_started` to `match_completed` vs `match_abandoned` broken down by `mode`, `stage`, `reason`. Exclude `reason = voided` (or report it separately), because a void can follow a completed match (section 8.1). Count on unique `match_id`.
6. **Film:** `recording_started` to `recording_stopped` to `video_upload_finished` (`outcome = uploaded`) to `highlight_viewed` (`own = true`).
7. **Re-engagement:** `notification_opened` by `type`, followed by `match_started` or `highlight_viewed` in the same session.

### 8.1 Known event semantics (read before building insights)

These were confirmed in the independent review of slice B2 and are intended behaviour for the first ship, not bugs:

- **`video_upload_finished` with `outcome = failed`** is sent at most once per match per JS runtime (it uses `trackOnce`) and is not terminal: a failed upload can be retried and later succeed. Compute failure rates on unique `match_id`, and treat a match that has both `failed` and `uploaded` as uploaded. A job dropped because its row was deleted (`dropDeletedJob`) and superseded runs send nothing.
- **`challenge_accepted`** can count an accept that matched no row (the challenge had already been cancelled or had expired); the real answer arrives later as `CHALLENGE_NOT_ACCEPTED` when the match is started. Expect some drop-off from accepted to started that is not real abandonment.
- **`recording_started`** fires at the recording transition, before `recordAsync` has succeeded, and every re-entry into the recorder's `start()` sends another one. Count recordings on unique `match_id`, and compare with `recording_stopped` for successful captures.
- **`match_abandoned` with `reason = voided`** can follow `match_completed` (an admin void or a later void of a finished match). Exclude `voided` from match-health funnels or report it separately.
- **Self-run mode:** an opponent who left shows as `reason = cancelled`. A dedicated `opponent_left` code is a phase-2 candidate.
- **Practice matches** send no recording events.
- **`match_completed`** can be sent again when a finished match is reopened in a new JS runtime (the `trackOnce` set is in memory). Count completions on unique `match_id`.
- **A weight-dispute no contest** sends `match_abandoned` with `reason = weight_dispute` and `stage = before_start` for the athletes too (the reconciler moves them straight from the face-off to the no-contest screen, `summary`), and neither `match_started` nor `match_completed`. The timekeeper sends the same reason through its cancel exit.
- **`match_abandoned` is not sent** when the athlete opens a match that was already cancelled or voided when the screen mounted; it only records exits that happen while the athlete is in the match.
- **`signup_flow` (super-property, jits-643p.24)** describes the signup in progress on this device, not the athlete for life: it is absent on events sent before it shipped, for athletes who signed up on another device, after an existing athlete signs in, and on launches after the one in which the athlete activated, and it is cleared by sign-out. Use it to split the step-by-step signup funnel (step views, completions, errors). **Count signups by flow on `signup_submitted.flow`, not on `signed_in.flow`**: `signed_in.flow` on Login is the flow this run happened to decide (often null or a Welcome decision for an existing athlete), so it describes sign-ins, not signups. For lifelong cohorts use `athlete_activated.source` (`"onboarding"` is the new flow). `onboarding_step_error` on Your game counts every refused Continue tap, so count unique persons for "hit a validation error", not events.

## 9. Free-plan safety

Estimate per active user per day (an active user is one who opens the app that day):

| Source | Typical day | Match day |
|---|---|---|
| Lifecycle (3 opens + 3 backgrounds) | 6 | 10 |
| Screens (about 5 distinct consecutive screens per session) | 15 | 30 |
| Funnel events | 2 | 15 |
| Signup step events (jits-643p.24: at most 3 `onboarding_step_completed` per signup plus rare `onboarding_step_error`; the `signup_flow` super-property adds properties, not events) | about 4 per signup, once | none |
| `$set` from identify (about one per signed-in cold start; the same-id identify path re-sends person properties) | 1 to 3 | 1 to 3 |
| Total | about 25 | about 58 |

Blended assumption: 30 events per active user per day, plus 3 to 10 percent for the `$set` events identify sends on signed-in cold starts, so about 31 to 33. 1,000,000 / 30 days / 33 = about **1,000 daily active users** fit in the free tier. At "a few thousand users" (say 3,000 monthly actives with a typical 25 to 30 percent daily/monthly ratio, so 750 to 900 a day), the estimate is **about 700,000 to 890,000 events a month**: inside the free tier, with roughly 10 to 30 percent headroom. That is a thin margin at the top of the range, so the levers below matter. So:

- **Billing cannot go above $0 by construction** if the organisation stays on the free plan with no card on file (PostHog stops ingesting past the free allowance). If a card is ever added, the owner sets a billing limit of $0 per product in organisation billing settings. This is an owner action (section 12).
- Volume controls in the SDK config: touch autocapture off, screen dedupe, no feature-flag calls, no surveys, no replay, no PostHog error tracking, `flushAt: 20` / `flushInterval: 30s` (fewer requests, same event count).
- Levers if volume is on track to pass about 900,000 for the month (about 450,000 by mid-month) (each is a one-line, OTA-able change in `lib/analytics/config.ts`, which slice A creates with these two constants exported and defaulting to on): `LIFECYCLE_BACKGROUNDED_ENABLED` (drops `Application Backgrounded` in a `before_send`, about 10 percent) and `SCREEN_VIEWS_ENABLED` (stops `$screen`, about half the volume). The owner also sets a usage alert in PostHog if the free plan offers one.
- Dev sessions send nothing unless opted in; preview and development builds send only if the owner sets the key in those EAS environments (recommendation: production only at first).

## 10. Privacy and store disclosures (slice C)

Findings (from `PRIVACY_POLICY.md`, `STORE_LISTING.md`):

- The policy does **not** say crash data is "not linked". It says the opposite, correctly: `PRIVACY_POLICY.md:70` ("These reports are linked to your account (your user ID, email address and username, and your IP address where collected)"). The mismatch is in **`STORE_LISTING.md`**, which declares crash and performance data as **not linked**: iOS table `:66` (Crash data), `:67` (Performance data), and the Play data-safety line `:136` ("collected, not linked to account (Sentry)"). The code links them (`setSentryUser({ id, email, username })` in `lib/error-tracking/sentry-user-bootstrap.tsx:24`), so the store listing is what is wrong.
- The policy names no vendors; §9.1 (`:210-224`) lists providers by role. There is no analytics provider row. `:74` says "We do not use advertising SDKs, advertising identifiers ..., marketing or advertising analytics, or cross-app tracking", which stays true but should explicitly mention first-party product analytics.
- The iOS label has no Usage Data / Product Interaction rows and no Identifiers rows; the Play form has no app-interactions or device-or-other-IDs entries.

Slice C makes these text edits (the implementer drafts; **the owner signs off on every legal text before merge**, and the owner updates App Store Connect and Play Console, which cannot be done from the repo):

1. `PRIVACY_POLICY.md` and `PRIVACY_POLICY.fr.md` (same meaning in French):
   - §3.3 (near `:70-74`): add a "Product usage analytics" item: we record how the app is used (screens opened, features such as going live, challenges, match steps and outcomes, video recording and upload outcomes, highlight views, notification opens, invite shares), with device and app information (model, operating system, app version) and an approximate location (country/city) derived from the IP address, which is then discarded. Linked to the user ID; not linked to email or name; not used for advertising; not sold or shared for cross-context behavioural advertising.
   - §9.1 provider table: add "Product analytics provider" (United States): user ID, app usage events, device and app information, approximate location derived from IP.
   - `:19` summary of US processing: add "analytics".
   - Retention table (near `:93`): add analytics events, kept up to 1 year (the free plan's retention), then deleted. Account deletion handling: see open question Q4.
   - CCPA table `:343`: add "product usage events" to Internet or other electronic activity.
   - `:74`: add one sentence saying we use product analytics, from a service provider acting on our behalf, to understand and improve the app, not for advertising.
   - Bump "Last updated" (`:5`, FR `:5`); keep the effective date unless the owner decides otherwise.
   - Run `npm run legal:sync` and commit `packages/shared/src/legal/documents.generated.ts` (a test fails while it is stale).
2. `STORE_LISTING.md`:
   - iOS App Privacy table: Crash data and Performance data change to **Linked: Yes** (`:66-67`), purpose App Functionality. Add **Product Interaction** (Usage Data): Tracking No, Linked Yes, purpose Analytics. Add **User ID** (Identifiers): Tracking No, Linked Yes, purposes App Functionality and Analytics. Add **Coarse Location** only if the owner keeps GeoIP on (Q3).
   - Play Data safety: `:136` crash logs and diagnostics become linked. Add App activity "App interactions" (collected, purpose Analytics, not shared: a service provider acting for us is not "sharing" under Play's definition) and "Device or other IDs" (the PostHog anonymous id, purpose Analytics).
   - A short dated note at the top of the privacy section saying what changed and why.
3. CHANGELOG entry for slice C.

Order matters: the App Store Connect and Play Console labels and the published policy should be updated **before or on the day** the analytics OTA goes to production.

## 11. Web (decision: not now)

Recommendation: **do not add `posthog-js` to the invite landing page (`apps/web/app/c/[token]/page.tsx`) in this ship.**

- The landing funnel is already measured first-party: `apps/web/lib/invites/beacon.ts` posts to `apps/web/app/api/invite-events/route.ts`, which calls `log_invite_landing_event`; `landing_viewed` is logged server-side by the proxy; steps are in `apps/web/lib/invites/landing-events.ts:5`.
- PostHog cannot join a web visitor to the app install anyway (no shared id survives the App Store hop), so web events would sit in a separate, unjoinable funnel.
- The web app has no third-party scripts today and the policy promises "no ... third-party tracking pixels" (`PRIVACY_POLICY.md:396`); adding one raises a cookie/consent question for little gain.

If the owner wants it later, the backlog bead describes the minimal form: `posthog-js` loaded only on `/c/[token]`, `persistence: "memory"` (no cookies), `autocapture: false`, `capture_pageview: false`, three manual events (`invite_landing_viewed`, `invite_open_app_tapped`, `store_badge_tapped`), the same project and key, `NEXT_PUBLIC_POSTHOG_KEY`, plus a policy edit to `:396`.

## 12. Rollout and owner actions

Owner actions (bead in section 14, assigned to the owner):

1. Create a PostHog Cloud account in the **US region** (`https://us.posthog.com`) and one project named "ELO RATED". Stay on the **free plan**. Do not add a payment card. If a card is ever added, set a billing limit of $0 for every product in Organization settings, Billing.
2. Project settings: turn **on** "Discard client IP data"; leave session replay **off** ("Record user sessions" off); leave surveys off; leave heatmaps/web autocapture off (web is unused). Under "Filter out internal and test users", add filters `app_channel` is not `dev` / `development`, person `is_bot` is not `true`, and (optional) person `platform_role` is not an admin/founder value (Q5).
3. Copy the **Project API key** (`phc_...`; Settings, Project, General). It is a public, write-only key, safe in the app bundle. Do not use a personal API key.
4. Set the EAS environment variables (run in `apps/mobile`):
   - `npx eas env:create --environment production --name EXPO_PUBLIC_POSTHOG_KEY --value phc_... --visibility plaintext`
   - Optional: the same for `--environment preview` if testers on preview builds should be measured (tagged `app_channel = preview`).
   - `EXPO_PUBLIC_POSTHOG_HOST` is optional (the code defaults to `https://us.i.posthog.com`).
   - Do not add the key to `eas.json`.
5. Approve the policy text (slice C) and update the App Store Connect App Privacy answers and the Play Console Data safety form to match `STORE_LISTING.md`.

Release steps (release bead, after A, B1, B2, C are merged and the owner actions are done):

1. Local smoke: a dev build with `EXPO_PUBLIC_POSTHOG_KEY` and `EXPO_PUBLIC_POSTHOG_DEV=1` in `apps/mobile/.env`; walk signup, setup, go live, a match against the local bot (`tools/match-loop/`), a highlight, a push tap; confirm every must-have event in PostHog Live events with `app_channel = dev` and no forbidden property.
2. Publish the OTA with the normal `ship-mobile` flow: `cd apps/mobile && npx eas update --channel production --environment production -m "PostHog analytics"` from `main`, runtime 1.1. Verify the key is present in the published manifest `extra` (`POSTHOG_KEY`). Non-critical (`updateCriticalIndex` unchanged).
3. Runtime 1.0 (optional, Q1): cherry-pick onto a 1.0 base the way the rankings-hide fix shipped (`release/1.0-rank-hide`), and publish for runtime 1.0.
4. After 24 hours: check events per day in PostHog billing usage against section 9, confirm the activation and match funnels render, and save them as a dashboard.
5. Update `CHANGELOG.md` and the production facts in `jits_web/CLAUDE.md` like every OTA. No design canvas change (no UI change).

## 13. Quality gate (every slice; from `jits_web/CLAUDE.md` "Pre-commit quality gates")

From the repo root:

- `npm run typecheck` (all workspaces)
- `npm run test` (all workspaces: mobile jest, shared vitest, web vitest)
- Slice A also: `cd apps/mobile && npx expo export --platform ios --no-bytecode` (a dependency is added), plus the autolinking diffs of section 3.
- Slice C also: `npm run legal:sync` and the legal staleness test (part of `npm run test`).

Nothing is merged on red, and nothing is merged before an independent reviewer (never the implementer) has reviewed the diff. Reviewers for B1/B2 specifically check: every event fires after success only, never in an updater or render; no forbidden property; per-match events use `trackOnce`; no existing telemetry removed or changed.

## 14. Work breakdown and beads

| Bead | Slice | Owner | Depends on | Files (exclusive) |
|---|---|---|---|---|
| `jits-r75.10.1` Tracking bead "Set up PostHog product analytics (mobile + web)" | parent, child of `jits-r75.10` | PM/orchestrator | | |
| `jits-r75.10.1.1` A | Foundation: SDK, config, identity, screens, shared catalog | implementer | | section 6.7 |
| `jits-r75.10.1.2` B1 | Call sites: activation, push, notifications, highlights, invites (events 1-6, 22-24) | implementer | A's API (can be built in parallel against section 5; merges after A) | `app/(auth)/signup.tsx`, `app/(auth)/login.tsx`, `components/auth/AppleSignInButton.tsx`, `components/profile-setup/setup-wizard.tsx`, `lib/profile-setup/use-setup-submit.ts`, `app/invite-setup.tsx`, `lib/notifications/register-push.ts`, `lib/notifications/push-registration-bootstrap.tsx`, `lib/notifications/handlers.ts`, `components/highlight-viewer/use-viewer-opened.ts`, `components/highlight-viewer/public-reel-page.tsx`, `lib/invites/share-invite.ts`, their tests |
| `jits-r75.10.1.3` B2 | Call sites: arena, match, timekeeper, recording, upload (events 7-21) | implementer | same as B1 | `lib/arena/arena-store.ts`, `lib/arena/use-arena-challenge.ts`, `components/arena/challenge-prompt-sheet.tsx`, `lib/match-flow/use-dual-auto-start.ts`, `lib/match-flow/use-timekeeper-start.ts`, `lib/match-flow/use-record-result.ts`, `lib/match-flow/use-wizard-sync.ts`, `lib/match-flow/use-dispute-submit.ts`, `lib/match-flow/use-faceoff-leave.ts`, `lib/match-flow/use-timekeeper-live-leave.ts`, `components/match-flow/crew/use-timekeep-sheet.ts`, `lib/video/use-video-recorder.ts`, `lib/video/video-upload-manager.ts`, their tests |
| `jits-r75.10.1.4` C | Privacy policy (EN/FR), legal sync, store listing | implementer (text), owner (sign-off) | | `PRIVACY_POLICY.md`, `PRIVACY_POLICY.fr.md`, `packages/shared/src/legal/documents.generated.ts`, `STORE_LISTING.md` |
| `jits-r75.10.1.5` Owner setup | PostHog project, key, EAS env, billing, store labels | owner | | |
| `jits-r75.10.1.6` Release | Smoke test, OTA publish, 24 h volume check, dashboard | orchestrator + owner | A, B1, B2, C, owner setup | |
| `jits-r75.10.1.7` Web backlog | `posthog-js` on the invite landing page (deferred, P3) | | | |

In beads, B1 and B2 are recorded as blocked by A: that is merge order, not start order. The three implementer slices run in parallel in separate git worktrees. A merges first; B1 and B2 rebase on A and merge after review. Each slice adds its own CHANGELOG entry under `## [Unreleased]` (B1 and B2 write separate `###` entries so they do not conflict).

Acceptance criteria for B1 and B2:

1. Every event in the slice's rows of section 7 fires exactly once per real occurrence, at the stated point, after success, with exactly the listed properties (unit tests assert the `track`/`trackOnce` call and its props for each event; at least one negative test per event: failure path sends nothing).
2. No forbidden property (section 7 rules); `match_disputed` never carries the reason text.
3. Events that can be reached on several paths use `trackOnce` with the specified key.
4. No behaviour change: existing tests pass unchanged, existing Sentry and RPC telemetry untouched.
5. Imports only from `@/lib/analytics`.
6. Quality gate green.

## 15. Assumptions and open questions

Assumptions:

1. The 1.0 and 1.1 field binaries contain the dependency set of the current `apps/mobile/package.json` (it has not changed since 2026-10-01).
2. `Updates.channel` returns the EAS build profile's channel (`production`, `preview`, `development`) on field builds.
3. The owner is fine with `athletes.id` as the PostHog distinct id (a pseudonymous UUID that is joinable to Supabase).
4. Average active-user volume is about 30 events a day (section 9).
5. `useSegments()` reports route templates, not values (verified in 6.5 on a device before merge).

Open questions for the owner:

- **Q1.** Ship to runtime 1.0 installs too (a cherry-pick OTA), or 1.1 only? Recommendation: 1.1 only unless a meaningful share of users is still on 1.0.
- **Q2.** Measure preview/development builds (set the key in those EAS environments), or production only? Recommendation: production only at first.
- **Q3.** Keep GeoIP (country/city from IP, IP then discarded)? It is useful for the launch-city question but adds "Coarse Location" to the App Store label. Recommendation: keep it, with "Discard client IP data" on.
- **Q4.** Account deletion: PostHog keeps a person's events until the 1-year retention ends unless someone deletes the person. Should account deletion also delete the PostHog person (a manual step from the admin, or a later `jr_be` `delete-account` change calling the PostHog API with a personal API key held server-side)? The policy wording in slice C depends on this; legal sign-off needed.
- **Q5.** Should admin/founder accounts (`platform_role`) be filtered out of insights, and which `platform_role` values mark them?
- **Q6.** The store listing currently understates Sentry (crash data marked not linked). Slice C corrects it; confirm you are fine updating the App Store Connect answers now, independent of analytics.
