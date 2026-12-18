# CLAUDE.md, ELO RATED Development Principles

ELO RATED is a BJJ competitor matchmaking and rating app. This file captures the non-obvious, durable rules for working in the repo. Anything derivable by reading the filesystem, `package.json`, `tsconfig`, `CHANGELOG.md`, git log, or beads is intentionally NOT duplicated here.

## Project Overview

npm-workspaces monorepo, two apps + one shared package:

- `apps/web/` (`@jits/web`), Next.js 16 App Router + Tailwind + shadcn/ui.
- `apps/mobile/` (`@jits/mobile`), Expo SDK 54 + Expo Router + NativeWind v4.
- `packages/shared/` (`@jits/shared`), the cross-platform data layer: queries, mutations, error types, constants, pure utilities, generated DB types, and platform-agnostic React hooks.

Both apps consume `@jits/shared` for all Supabase reads, writes, and realtime. The **backend lives in a separate repo: `/Users/msponagle/code/EloRated/jr_be/`** (migrations in `supabase/migrations/`, DB tests in `supabase/tests/`, specs in `specs/`, plus `FRONTEND_INTEGRATION_GUIDE.md`). Read it when you need the schema, RLS policies, or business rules.

**App identity:** bundle `com.elorated.mobile`, URL scheme `elorated://`, domain `elorated.com`, app name ELO RATED.

## Shared Package (`@jits/shared`)

- **Consumed by source, no build step** (`"main": "src/index.ts"`). Both apps `include` `../../packages/shared/src/**/*.ts` in their `tsconfig.json` so type checks cross workspaces.
- Public export map is the source of truth: see `packages/shared/package.json#exports`. Path aliases (`@jits/shared`, `@jits/shared/*`) are in each app's `tsconfig.json`.
- **All shared hooks take the Supabase client as a parameter**; platform behavior is injected via callbacks (`onMatchStarted`, `notify`, `getCurrentRoute`, `onUnreadRefresh`, `buildMessageHref`, `buildLobbyHref`). That parameterization is what lets one implementation run on both web and React Native.

## Code Conventions

- **Files:** kebab-case (`athlete-card.tsx`). **Components/types:** PascalCase (`AthleteCard`, `AthleteInsert`).
- **Component size:** target under 80 lines. Web server data-fetching components may reach 120. Mobile screens orchestrate fetch hooks (in `apps/mobile/lib/<area>/use-*.ts`) and aim for under 200. Split when over.
- **Helper placement:** pure cross-app helpers go in `packages/shared/src/utils/`; web-only (`NEXT_PUBLIC_*`, DOM, `cn()`) in `apps/web/lib/utils.ts`; mobile-only (`expo-*`, RN APIs) in `apps/mobile/lib/<area>/`. Already extracted, do NOT re-create: `getInitials`, `extractGymName`, `formatRelativeDate`, `formatRelativeTime`, `formatTimeUntil`, `buildShareUrl`, `buildShareText`.
- **Legal documents:** the repo-root `TERMS.md`, `PRIVACY_POLICY.md`, `TERMS.fr.md`, `PRIVACY_POLICY.fr.md` are the only source. `npm run legal:sync` bundles them into `packages/shared/src/legal/documents.generated.ts` (title, dates, a content-hash `version`; a test fails while it is stale). Import from `@jits/shared/legal` (deliberately not in the root `@jits/shared` barrel: about 290 KB of text; code that only links to them imports `@jits/shared/legal/paths`). Web renders with `apps/web/components/legal/legal-document.tsx`, mobile with `apps/mobile/components/legal/legal-document.tsx` and the root modal route `app/legal/[doc].tsx`.
- **Props:** group 4+ related fields about one entity into an object prop.
- **Abstraction threshold:** extract only at 2+ usages across files. Beta phase, ship fast, no abstractions or error handling for impossible/single-use states.

## Critical Gotchas

### Supabase FK join return shapes
- **Unaliased** join `athletes!fk_name(col)` returns `T[]`, access with `[0]`.
- **Aliased** join `challenger:athletes!fk(col)` returns `T` directly, no `[0]`.
- **To-one** join (many-to-one, e.g. `gyms!fk_athletes_primary_gym(name)`) returns `T | null`, but generated types may infer `T[]`. Cast through `unknown` and use `extractGymName()`.
- **To-many** (FK points back to the source) returns `T[]`.

### Stats are computed, not stored
The `athletes` table has NO `wins`, `losses`, `win_streak`, or `belt_rank` columns. **`match_participants` RLS (`match_participants_select`, BE `20260218000000`) exposes only the caller's OWN rows** (`athlete_id = auth_athlete_id()`); other athletes' rows are invisible, so never derive stats or opponents from it. Use `getMatchHistory()` (own match-by-match), `getAthleteStatsRpc()` (single athlete, `get_athlete_stats` SECURITY DEFINER), or `getAthletesStatsRpc()` (batch, leaderboard/swipe).

### Athlete columns are trigger-guarded (client status writes silently no-op)
The BE `guard_athlete_columns` trigger (BEFORE UPDATE on `athletes`) **reverts client writes** to `id`, `auth_user_id`, `current_elo`, `highest_elo`, `status`, `created_at`, `role` for the `authenticated`/`anon` roles (`NEW.col := OLD.col`). So a frontend `.update({ status: "active" })` **returns success with no error but changes nothing**, do NOT write these columns from either app. **Activation is owned by `handle_athlete_activation`** (BEFORE UPDATE): it flips `pending -> active` when an `athletes` UPDATE supplies `display_name` + `current_weight` + (`primary_gym_id` OR `free_agent`). To activate, write the profile *fields* and let the trigger do it (this is what `/signup` and `/eua` do). A directly-set `status` is the classic silent-loop bug.

### Key FK constraint names
Hard to discover, easy to get wrong:
```
Athletes -> Gyms:                 gyms!fk_athletes_primary_gym(name)
Match participants -> Athletes:   athletes!fk_participants_athlete(display_name)
Challenges -> Challenger:         athletes!fk_challenges_challenger(display_name)
Sessions -> Gyms:                 gyms!fk_sessions_gym(name, city, latitude, longitude)
Session participants -> Athletes: athletes!fk_session_participants_athlete(display_name, current_elo, current_weight)
```

### Metro config (regression trap)
`apps/mobile/metro.config.js` relies on Expo SDK 52+ built-in monorepo support. **Do NOT add manual `watchFolders`, `nodeModulesPaths`, or `disableHierarchicalLookup`**, they break resolution of nested transitive dependencies (this regressed Phase 5).

### Weight units: pounds is canonical
`athletes.current_weight` is stored in **pounds (lbs)**. The BE `get_weight_division()` hard-codes IBJJF division boundaries in lbs and the column is commented "in lbs"; `challenges` weights are lbs too. Both apps now capture/store lbs (50-400); web was fixed from a kg-mislabel in `844b16d` (jits-7ry) with NO conversion math at any write site. Pre-fix web-created rows still hold kg-magnitude values and need a one-time backfill (jits-1qj). Do NOT add kg<->lbs conversion when writing `current_weight`.

## Async & Component Boundaries

- **Web (Next.js 16 + `cacheComponents`):** every async data-fetching server component must be wrapped in `<Suspense>`. `export const dynamic` is NOT compatible with `cacheComponents`, do not use it. Pattern: synchronous `page.tsx` wraps an async `Content` component in `<Suspense>`.
- **Web dynamic params:** `params` is a `Promise`. Await it inside the Suspense boundary, never in the page component.
- **Mobile:** screens are client components. Fetch via `useEffect` + a `cancelled` ref inside a hook so unmount during a slow fetch never trips React. Canonical patterns: `apps/mobile/lib/match-flow/use-match-details.ts`, `apps/mobile/lib/session/use-session-for-join.ts`. Params come from `useLocalSearchParams()` (synchronous strings).
- **Web components:** default to server; client components need `"use client"`. Never fetch Supabase data client-side for initial loads, fetch server-side and pass as props. **Mobile:** everything is client (no RSC); shared queries work on both sides.

## Data Access Layer (`@jits/shared/api`)

- Both apps MUST use the typed wrappers, never raw `.from()` / `.rpc()`. The full inventory lives at the source: `packages/shared/src/api/queries.ts`, `mutations.ts`, `chat-queries.ts`, `chat-mutations.ts`. Grep there rather than trusting a list here.
- `ATHLETE_GUARD_SELECT` + `getCurrentAthlete()` are the single source of truth for the athlete guard, shared by web `requireAthlete()` and mobile `<AuthProvider>`.
- **All mutations return `Result<T> = { ok: true, data: T } | { ok: false, error: DomainError }`**, they do not throw. Map raw errors with `mapPostgrestError` / `mapRpcError`. Codes include `MAX_PENDING_CHALLENGES`, `OPPONENT_INACTIVE`, `SESSION_FULL`, `WAIVER_REQUIRED`, `ALREADY_CONFIRMED`, `RLS_VIOLATION`, `UNKNOWN`.

## Backend Business Rules

Not discoverable from frontend code. Full reference: `research/005-backend-reference.md`, `research/007-frontend-backend-integration-brief.md`, and the BE repo's `FRONTEND_INTEGRATION_GUIDE.md`.

- **Activation requires:** `display_name` + `current_weight` + (`primary_gym_id` OR `free_agent`) + `gender` + `date_of_birth`. Setup is a two-step wizard (TOS acceptance -> profile fields).
- **Challenges:** max 3 pending; opponent must be `active`.
- **Starting a match:** `startMatchFromChallenge()` then `startMatch()`, never direct INSERT.
- **Recording results:** `recordMatchResult()` auto-calculates ELO for ranked matches.
- **Weight-aware ELO:** heavier athlete gets +50 phantom ELO per IBJJF division gap. Pass weights to `calculate_elo_stakes`; show `weight_division_gap` when > 0.
- **Draws always cost ELO (Pressure Score):** both athletes lose ELO on a draw, show in amber.
- **Gym manager gating:** session creation is restricted to `gym_managers` via the `is_gym_manager(p_gym_id)` RPC (SECURITY DEFINER). `getGymDetail()` returns `isGymManager: boolean`. Gate "Create Session" and session activate/cancel/end on it (creators also allowed). Initial managers are seeded via service role.

## Realtime & Presence

- **Two-tier presence:** `app:online` (every authenticated active athlete with the app open, drives green dots) vs `lobby:online` (only athletes with `looking_for_casual` OR `looking_for_ranked`, matchmaking, owned by `<ArenaBootstrap />` on both platforms). Same `useOnlineStatus(athleteId)` API on both platforms.
- **Web** uses an external store via `useSyncExternalStore`. **Mobile is AppState-aware:** subscribe on foreground, untrack on background to avoid phantom presence. `app:online` and the lobby ignore iOS `"inactive"` (notification shade, app switcher, system prompts): only `"background"` untracks.
- **Presence rate limit (jits-fa9x):** the server closes a channel after more than 5 presence calls (track/untrack) per 30s (`ClientPresenceRateLimitReached`, then `phx_close`), and realtime-js never rejoins that instance. Every presence owner (`apps/mobile/lib/arena/use-lobby-presence.ts`, `apps/mobile/lib/presence/use-online-presence.ts`, `apps/web/lib/realtime/presence-channel.ts`) treats a CLOSED for a channel that is no longer registered as a loss and rebuilds it on a bounded backoff; CHANNEL_ERROR / TIMED_OUT on a still-registered channel are left to phoenix's own rejoin. Never `teardown()` an already-closed channel (its pending push never settles). Keep presence calls deduped: never re-track an unchanged payload or untrack nothing.
- **Supabase client config:** both use `heartbeatIntervalMs: 15_000`. Web sets `worker: true` (Web Worker, critical for background-tab/PWA). Mobile has no Web Worker and uses an `expo-secure-store` adapter for token persistence.

## Design System

**Main design artifact:** the team's canonical mobile screen set is the Claude Design canvas "ELO RATED Native Screens", https://claude.ai/artifact/PJWm2WeqsG56HS13jHsd5D. Its "Current app" page must mirror the shipped `apps/mobile` code, so update the affected boards whenever a mobile UI change ships. Its proposed pages hold review items and redesigns. Always update it in place, reading `project/canvas.json` first. Full rules are in `~/code/EloRated/CLAUDE.md` section 5. The old `apps/web/public/design/native-screen-inventory.html` and `wireframe.html` are stale; don't use them as a source. Drift is tracked, not synced per commit: a husky post-commit hook tags every commit that touches a drawn screen onto one open `canvas-drift` bead (`design/native-screens/board-map.json` maps boards to source files), and after each mobile release (OTA or TestFlight) `/canvas-sync` redraws only the affected boards and records the synced commit in `design/native-screens/last-sync.json`. See `design/native-screens/README.md`. **Design canvas at session end:** if `node design/native-screens/drift.mjs --to <released sha>` exits 2 after a release, run `/canvas-sync`.

**Design source:** [DESIGN.md](DESIGN.md) is the consolidated brand book, the same text as the live "ELO RATED Design System" artifact (https://claude.ai/artifact/NkvxzxKo3R7acP5j6aRTTe), mirrored file for file in `design/system/project/` (update both together, see `design/system/README.md`). Values come from `apps/mobile/lib/tokens.ts`; code wins.

### Color and token semantics (no decorative color)
- **Signal Red** (`#E63946`, `bg-cta` / `border-cta`): the one primary CTA fill per surface, labelled `text-ink-on-cta` (Void, never white), plus rules that mean "act" (active tab edge, accent rail). Never text and never data. Red TEXT for losses, errors and destructive copy is `text-negative` (or `text-cta`, which resolves to the AA-tuned `--accent-cta-text`).
- **Gain Green** (`text-positive` / `bg-positive` / `border-positive`): rating increases, wins and LIVE only, never generic success (ready, confirmed, uploaded).
- **Draws (the verdict DRAW and every negative draw rating delta, list rows and match detail included since 2026-12-15; a draw gain stays green; a D letter in a list stays neutral), pressure, pending/processing/paused/disputed:** the `attention` (amber) token: `text-attention` / `border-attention` / `border-attention-rule`, or `usePalette().amber` / `useAmber().icon` for color props (amber-500 dark, amber-800 light). Never a Tailwind `amber-*` class.
- **Arena heat only:** `heatOrange` / `heatRed` (`bg-heat-orange`, `bg-heat-red`), fixed in both themes (the legacy `brandOrange` was deleted by WP4).
- **Unwatched reel ring only:** `unseenRing` (`border-unseen-ring`, kit `unseen-ring`), a semantic alias of `ink` with the same value in both themes; never Signal Red (specs/matches-tab, design review 2026-10-06). An alias token still goes through the full new-token path below.
- **Over camera, video or photos:** `ON_MEDIA` (= `onMediaTokens` in `lib/tokens.ts`, also behind the live screen's `BROADCAST`); never a new literal, `bg-black` or `text-white`. On-media text sits only on `ON_MEDIA.badge` or (dark inks) `ON_MEDIA.chip`.
- **New color tokens** go in `lib/tokens.ts` + `tailwind.config.js` + `theme-provider.tsx` AND `design/system/project/tokens.json` + DESIGN.md; `tokens-mirror-drift.test.ts` fails when the kit JSON and `lib/tokens.ts` disagree.
- **Text:** `text-ink` default and ALL data values, `text-ink-2` secondary, `text-ink-3` metadata and mono labels (10px and up). Surfaces: `bg-surface`, `bg-surface-2`, `bg-surface-3` (Plate), `bg-surface-4` (pressed/selected); borders `border-hairline(-faint|-strong)`.
- **Numeric data values:** `text-ink` + `font-mono tabular-nums`. NEVER red for data.
- **Legacy shadcn classes were removed from mobile (WP4):** `text-primary`, `text-success`, `text-muted-foreground`, `bg-background`, `bg-card`, `bg-muted`, `border-border` and friends no longer resolve to a color, and `__tests__/components/legacy-shadcn-guard.test.ts` fails if one is written. Use the ELO classes (`text-ink`, `text-ink-2`, `bg-surface-3`, `border-hairline`, ...). Web keeps shadcn HSL slots in `apps/web/app/globals.css`; its ELO values live in `apps/web/app/design-system/tokens.css`, a mirror of `apps/mobile/lib/tokens.ts` (gated by `tokens-mirror-drift.test.ts`).

### Typography (4 purpose-bound fonts)
Bebas Neue (`font-display`, the wordmark and display numerals 40px and up such as the countdown, all caps) · DM Sans Bold (`font-heading`, headings/labels/buttons, caps labels with `tracking-caps`+) · Inter (`font-body`, prose) · JetBrains Mono (`font-mono`, `font-mono-bold`, ALL numeric data, always tabular-nums, and caps meta labels). 10px minimum text. Mobile rem is 14px (`p-4` = 14px). Weight is shown in **lbs** (`LBS` in mono data strips, `lbs` in prose), never kg.

### Brand hard rules (easy to violate)
- **No drop shadows.** Hierarchy via background-color shifts, not elevation.
- **Sharp corners:** 2px tags/chips (`rounded-xs`), 3px buttons (`rounded-sm`), 4px plates (`rounded-md`, default), 8px max for sheets and modals (`rounded-lg`); only dots are round.
- **One primary (Signal Red) CTA per surface.** A selected state is `bg-surface-4` + `border-hairline-strong` + an `ink` check (`selectionSurface()` / `SelectCheck` in `components/ui/elo-system/selection.tsx`), never a red fill, edge or check. A focused input's edge is `border-ink-2` (never red; red edges are errors). Spinners and pull-to-refresh are `textTertiary`, switches use `switchColors()` (neutral track), icons are ink steps. `__tests__/components/ui/color-semantics-guard.test.ts` allowlists every remaining red and green line with its reason: a new one fails until reviewed.
- **Motion Rule (motion with meaning):** every animation is Reactive (touch), a Moment (one shot on a real state change, never on mount or refetch) or Ambient (a loop only while an ongoing state such as live, loading or waiting on you is true, paused in background), on the UI thread, with a still Reduce Motion state, and listed in the DESIGN.md Motion registry; tokens and the one haptics vocabulary live in `apps/mobile/lib/motion` (never a haptic on a loss or for ambient motion; heat colors only for Arena heat).

## UI Kit Rules

- **Web `apps/web/components/ui/`** is shadcn/ui, **never edit manually** (managed by `npx shadcn@latest add <component>`); customize via Tailwind/`cn()` in consumers. **Exception: `badge.tsx` has a custom `success` variant, preserve it when regenerating.**
- **Mobile `apps/mobile/components/ui/`** are hand-written RN primitives (NativeWind v4 + class-variance-authority); edit directly. Mobile `badge` also has a custom `success` variant.
- A shared **`elo-system/`** brand-primitive set exists under `components/ui/elo-system/` on both web and mobile; keep the two in parity when touching either.
- Components that can't take a `className` (RN `Switch`, gorhom `BottomSheet`) read `useThemedTokens()` for the right runtime token map.
- `MatchCard`: casual matches are retired and every new match is ranked; `MATCH_TYPE.CASUAL` survives in `packages/shared/src/constants.ts` only for legacy rows the server wrote before retirement (jr_be-ahn.1), so never branch UI or copy on it. Mobile `MatchCard` has no `matchType` prop and its subtitle is just the relative date, with no "Ranked" suffix (`apps/mobile/components/match-card.tsx:55-56`); web still accepts an optional `matchType` prop but does not render it.

## Routes

- **`/arena` and `/arena/swipe` are LIVE again on web** (deliberate product decision; they previously carried a top-of-component `redirect("/")`). `/arena` is in the primary nav. Do NOT re-hide them.
- **Still hidden, preserved, do NOT "fix" or wire them up:** `/match/pending`, `/match/lobby/[id]`, `/match/[id]/live`, `/match/[id]/results`, `/athlete/[id]/challenges`, `/messages`, `/messages/[id]`. Note the mechanism differs per route and the old blanket "all redirect to `/`" claim was wrong: `/match/pending`, `/match/lobby/[id]` and `/athlete/[id]/challenges` carry an unconditional `redirect("/")` in their `*-content.tsx`; `/match/[id]/live` and `/match/[id]/results` redirect only for NON-participants; `/messages` and `/messages/[id]` have **no redirect at all** and render fully. There is no `middleware.ts` (Next 16 renamed it: the equivalent is `apps/web/proxy.ts`, which refreshes the Supabase session, holds the public-path allowlist and, while the web app is locked (`NEXT_PUBLIC_WEB_APP_ENABLED` not `"true"`), rewrites `/` to the landing (`/welcome`) and redirects every path outside `LOCKED_ALLOWED_PATHS` to `/`) and no other feature flag gates the hidden routes. Chat is hidden purely by the absence of a nav entry, not by a flag.
- **Web lockdown (2026-10-14):** see `specs/web-landing/spec.md`; the official App Store and Google Play badges (`apps/web/components/app-links/store-badges.tsx`) read `NEXT_PUBLIC_APP_STORE_URL` / `NEXT_PUBLIC_PLAY_STORE_URL` through `apps/web/lib/app-links.ts` and show a non-interactive "Coming soon" badge while each is unset; a badge is never the red CTA (Open in app takes it on the invite page). The landing hero is Thomas's teaser v2 (`specs/web-landing/addendum-teaser-v2.md`): its line reads 'Coming Soon' until `NEXT_PUBLIC_APP_STORE_URL` is set, then 'Get the app'; the proxy matcher skips `.mp4` so `/landing/videos/` serves while locked.
- **`/gyms` and `/gyms/[id]` are hidden from the primary nav but remain live routes**, reachable by direct URL and from the Home and session links that still point at them. Gym *selection* in signup / `/eua` / profile edit is a separate surface and is NOT hidden. Do not add `/gyms` back to `NAV_TABS` without a product decision.
- Active route set is the filesystem under `apps/web/app/` and `apps/mobile/app/`. **Mobile has five tabs: Home, Arena, Film, Rankings, Profile (added 2026-10-06 as Matches, epic jits-a4fw, OTA `be389c6c`; relabelled Film 2026-10-09, the route is still `matches`); web keeps four: Home, Arena, Rankings, Profile.** Mobile's `app/(app)/film-room.tsx` is only a redirect to the Matches tab (delete after two OTAs, jits-766g); recorded matches and the athlete's reels live on the Matches tab, and Profile no longer shows Recent Matches, the highlights row or a Film Room preview. **Mobile is Arena-only (jits-gewv, 2026-09-25): gym sessions, the live session lobby, gym list/detail and the whole gym-manager portal were deleted from `apps/mobile`.** Arena plus online presence is the only matchmaking path. Gym *selection* in profile setup/edit and gym-name display remain. Web still has sessions and gyms, and `@jits/shared` session code stays because web uses it. The match-keyed shared hooks `useSessionMatchSync`, `useSessionMatchTimer` and `cancelSessionMatch` are used by the Arena match flow despite their names; do not delete them.
- **The Arena challenge handshake ships on BOTH platforms** (`apps/web/hooks/use-arena-challenge.ts`, `apps/mobile/lib/arena/use-arena-challenge.ts`): challenge, live prompt, accept, straight into the match wizard. There is deliberately NO inbox. Chat is still unbuilt on mobile and hidden on web.
- **Mobile: live persists app-wide (jits-pplr).** Live state, `lobby:online` presence and the incoming-challenge listener + prompt are mounted ONCE by `<ArenaBootstrap />` in `apps/mobile/app/(app)/_layout.tsx` and read everywhere through `apps/mobile/lib/arena/arena-store.ts`; the Arena screen owns none of them (never mount `useArenaLive` / `useArenaChallenge` / `useLobbyPresence` on a screen, that double-writes and double-prompts). Switching tabs keeps you live; entering a match (any mounted `match/[matchId]`, via `useArenaMatchScreen()`) goes offline and suppresses challenge prompts, and leaving it restores live if you were live going in; backgrounding goes offline and foregrounding restores it (not mid-match); launching with `looking_for_ranked` true resumes live, but only once the app is actually in the foreground (a silent-push background launch must not advertise the athlete); sign-out clears the flag before the session drops. Any gorhom `BottomSheetModal` driven by an effect must only `dismiss()` a sheet it presented and that has not closed itself (see `notification-panel.tsx`), or it sticks in DISMISSING and the next `present()` renders nothing. The incoming-challenge prompt (`components/arena/challenge-prompt-sheet.tsx`) is a centered, non-dismissable RN `Modal` (jits-02vo.3), not a gorhom sheet: backdrop tap and Android back do nothing, and it uses `useModalPresentWatchdog` so a present iOS refuses is retried. **Tab header rule (jits-1ez5):** every tab root (Home, Arena, Film [route `matches`], Rankings, Profile) uses one `BrandHeader` (`components/layout/brand-header.tsx`) in the 56pt bar. Left: the "ELO RATED" wordmark (Dynamic Type capped at 1), a 1px `hairline-strong` rule, then the athlete's `current_elo` (`components/layout/header-elo.tsx`, mono 700 16px `ink`, on the wordmark's baseline, sized from the system text scale up to the chip's 1.3x with OS scaling off, as the chip does), read from the auth context only (it never fetches); the rating is the one button on the left (44pt tall, label "Your rating N") and opens the Your numbers sheet (`components/layout/your-numbers-sheet.tsx`). Right: exactly the status chip (`components/layout/header-status-chip.tsx`, every live/offline/challenge/CONFIRM state, via `TabHeaderActions`) then `NotificationBell`, 8pt apart, nothing else; at least 12pt between the sides. No tab titles in the bar: each tab root keeps an accessibility-only heading (`tab-header-title-<tab>`, the match-loop harness's tab proof). The left side never yields (the wordmark never scales, the rating never hides or truncates); the chip gets the rest of the row, up to its 160pt cap, and runs its own fit. Profile's Share lives in the body. Chip labels start `Live status:` and must never equal `Go live` / `Go offline` (the match-loop harness taps the Arena toggle by those). Pushed screens keep `AppHeader` (centred title, no wordmark or rating; owner decision) with only a non-interactive live dot (`header-live-dot.tsx`) and keep their own right actions. Mobile also reads `getPendingChallengesForAthlete()` at mount, on going live and on foreground (`lib/arena/use-pending-challenge-recovery.ts`), offering only a fresh (10 min) incoming challenge whose challenger is still in the lobby, and restoring its own fresh outgoing one.
- **Mobile Arena concurrency (`lib/arena/use-arena-challenge.ts`):** the challenger enters a match only on `started` (never on `accepted`, the accepter is creating the match then), with a 12s `ACCEPTED_FALLBACK_MS` safety net that starts it itself; entering a match declines every other fresh pending incoming challenge; crossing challenges (A and B challenge each other) tie-break on the lower challenge id as canonical so both land in ONE match. The roster re-reads when a `lobby:online` id is missing from it (`use-roster-lobby-sync.ts`). Web has only partial parity (ignores `accepted`, joins on `started`, but no tie-break, fallback or decline-on-entry: jits-7dqt).
- **Known gap, do not assume it works:** web mounts the handshake app-wide too (`apps/web/components/arena/arena-bootstrap.tsx`), and its `recover()` in `apps/web/hooks/use-arena-challenge.ts` restores the athlete's own fresh outgoing challenge at mount / go-live / tab-visible, but it still never surfaces an already-pending INCOMING one: on web a challenge that arrived while the recipient was not live (or the tab was closed) is invisible to them. On both platforms a pending challenge older than the live-prompt window (`ARENA_CHALLENGE_FRESH_MS`, 10 min) is never surfaced. `challenges.expires_at` still defaults to 7 days against a cap of 3 pending; the frontend mitigates it (jits-celf) by withdrawing the athlete's OWN outgoing pending challenges older than that window on mount / go-live / foreground and on a capped insert (retry once), via `cancelStaleOutgoingChallenges()`. That also withdraws web profile-sheet challenges after 10 minutes (their view/accept pages are hidden anyway). The backend sweep is still a separate bead.

## Mobile Specifics

- **Routing:** file-based under `apps/mobile/app/`. `(app)/` is a Stack; inside it `(tabs)/` is the 5-tab navigator (Home, Arena, Film, Rankings, Profile; the Film tab's route is `matches`); `athlete/[id]`, `match/[matchId]`, `settings` push on top.
- **Theming:** `apps/mobile/tailwind.config.js` declares semantic tokens as CSS vars and sets `darkMode: "class"` (needed for NativeWind's `setColorScheme()`); `<ThemeProvider>` applies `vars()` overrides from `apps/mobile/lib/tokens.ts` on a root View. The theme defaults to Auto (stored `"system"`, follow the phone; stored choices kept, no migration, specs/signup-gk 8): `app/_layout.tsx` restores `elo-rated-theme-preference` at module scope and renders nothing themed until it settles (400 ms cap), so there is no wrong-theme frame; one cached preference (`lib/theme/theme-preference.ts`, `useThemePreference()`) backs the Profile Account row (Auto / Light / Dark, radios) and the Welcome `ThemeSwitch` (`components/ui/elo-system/theme-switch.tsx`); changes go through the root dip (`lib/theme/theme-dip.tsx`, instant cut under Reduce Motion); shared inputs set `keyboardAppearance` from `useKeyboardAppearance()`, and a root `ThemedStatusBar` follows the app theme.
- **Match-flow state machine (7 steps):** `weight, ready, live, end, result, confirm, summary`, driven by `apps/mobile/lib/match-flow/step-router.ts` (the dead `wait` step was deleted in the timekeeper prework; practice keeps its own 8-step header list, `PRACTICE_STEPS` in `apps/mobile/lib/practice/constants.ts`). Steps only move forward, except the reconciler's one initial correction (`summary` back to `confirm` for an athlete who has not confirmed, jits-bmei, `planReconcile` in `lib/match-flow/reconcile.ts`). Roles are derived once per match snapshot by `deriveMatchRoles()` (`lib/match-flow/match-roles.ts`: `MatchRoles`, `MatchCaps`, one `MatchAthleteView` per athlete) and read through `useMatchFlow()` (`lib/match-flow/match-flow-context.tsx`); only `match-roles.ts` reads `requires_timekeeper` or pairs "me" with "the other one" from `participants` (`__tests__/lib/match-flow/timekeeper-mode-guard.test.ts`). Live controls, result entry (`entryPolicy`), the confirm header's recorder, the recorder hint and the orientation controller take policy inputs whose defaults are today's two-athlete flow, `use-faceoff.ts` is split into `use-dual-auto-start`, `use-faceoff-announce`, `use-faceoff-leave`, `use-weight-check-actions` and `weight-check-view` (no policy input yet), and the Arena handshake creates, accepts and starts only through `lib/arena/challenge-api.ts` (timekeeper mode ARCHITECTURE 2.3 and 2.7). The live step mounts the camera overlay, keeps awake, fires haptics, and auto-stops recording on end. Recording is best-effort; permission-denied users still progress.
- **Match exits:** every exit from `match/[matchId]` goes through `exitMatchTo()` (`router.dismissTo`) in `apps/mobile/lib/match-flow/exit-to.ts`. Never `router.replace` out of a match: it stacks a duplicate `(tabs)` navigator (stale screens, duplicate subscriptions). Exits pop back without refocusing, so post-match refreshes key off `useMatchExitCount()` (`lib/arena/arena-store.ts`), not focus alone.
- **Getting back into a match:** Home's "Resume your match" card (`getMyActiveMatch()`, `lib/match-flow/use-my-active-match.ts`) only offers; resuming is the athlete's tap. The only auto-navigation is the accepter rejoin (`rejoinStartedMatch` in `use-arena-challenge.ts`, AsyncStorage record): an accepter whose app died right after accepting is put into the match the challenger started, only within the 10 min window and only if it never entered it. Do not add other auto-navigation into matches.
- **Video:** web records WebM via `MediaRecorder`; mobile records MP4 via `expo-camera`, streamed via `FileSystem.uploadAsync` (BINARY_CONTENT, no base64) to the `match-videos` bucket. The key is built by `buildMatchVideoStoragePath()` in `packages/shared/src/api/mutations.ts` and is `<match_id>/<uploader_athlete_id>/<unix_ts>.<ext>` (no `matches/` prefix). Do not hand-roll it.
- **Deep linking:** scheme `elorated://`; universal links on `elorated.com` (`/athlete/*`). expo-router routes incoming URLs itself; `apps/mobile/app/+native-intent.tsx` (logic in `lib/deep-links/system-path.ts`) only rewrites them first: retired `/session`, `/gyms`, `/gym-manager` paths go to `/` (mobile dropped sessions and gym pages; web still has them), `reset-password` goes to the reset password screen `/reset-password` with its query and hash kept (the recovery tokens; jits-643p.7). Do NOT add a bootstrap that `router.push`es incoming links, it double-navigates. Android App Links (`app.json` `android.intentFilters`, `autoVerify: true`) claim exactly `/c/` and `/athlete` (jits-mafl.1 dropped `/session`, the Android half of jits-d3hb); verification needs the owner to replace `PLACEHOLDER_SHA256_FINGERPRINT` in `apps/web/public/.well-known/assetlinks.json` with the upload and Play App Signing SHA-256 fingerprints, and until then only the `elorated://` scheme opens the app on Android. **Android push** needs a Firebase `google-services.json`: `app.config.js` takes it from the EAS file env var `GOOGLE_SERVICES_JSON` (the way to supply it to EAS builds), else a local `apps/mobile/google-services.json` (gitignored, local builds only, never committed), and a production Android EAS build without either fails on purpose (owner action).
- **Error tracking:** Sentry SDK is wired in code via `apps/mobile/lib/error-tracking/sentry.ts` (guarded on `EXPO_PUBLIC_SENTRY_DSN`) and forwarded from the error boundary. The `app.json` Sentry config plugin still needs a real org/project before the first EAS build.
- **Feature flags:** web has frontend constants (`apps/web/lib/feature-flags.ts`, `getFlag()`) plus a backend `feature_flags` table. Mobile has no general flag layer; it reads individual `feature_flags` rows through hooks: `invites_enabled` (`apps/mobile/lib/invites/use-invites-enabled.ts`, hides every invite entry point when off) and `match_location_required` (`apps/mobile/lib/arena/match-location-flag.ts`; ON: Go Live needs a location tag, invite bookings auto-start when close, and the Arena shows On the mat by proximity plus a collapsed "Online & close" 2 km section; OFF: no location anywhere and invite bookings start from Start match), plus `match_proximity_required` and `live_location_drift_check` (`apps/mobile/lib/arena/location-flags.ts`, a missing row reads off).
- **Instant go-live (jits-jko7, jr_be `20261007100000`, spec `research/019-optimistic-go-live-ux.md`):** going live needs a `go_live` location tag captured within 4 h with accuracy 100 m or better (the server is the authority). A tap on Go Live is instant when a valid tag exists, taken from the location ladder in `apps/mobile/lib/arena/location-ladder.ts` (server tag, then the device-stored tag in SecureStore, then the OS cached fix); only without one does the app take a fresh fix, drawing `FINDING YOU` after 240 ms. One `LiveIntent` in `arena-store` is the source of truth, driven by a serialized reconcile loop and persisted per athlete (AsyncStorage `arena-live-intent.<id>`, `{ live, at, confirmed }`); the last choice wins. While in the foreground a 30 s own-row check corrects any disagreement with the server, and a live session started elsewhere is adopted at most once per server session. Match accept waits on no location unless `match_proximity_required` is on (Arena proximity at match start is off by flag); invites are unchanged. The drift check ("Still on the same mat?") sits behind `live_location_drift_check` (seeded off; ON in prod as of 2026-10-23). Dev-only QA hooks live in `lib/arena/dev-go-live-hooks.ts` and are inert in production. Server replies that only one flag state can produce flip the client flag at once (kill switch). Pre-auth screens cannot read `feature_flags` (RLS needs a session), so signed-out toggles are plain constants in `apps/mobile/lib/env.ts` (for example `APPLE_SIGN_IN_ENABLED`).
- **Known issue (invites dark):** the "Got a challenge code?" link on mobile login and signup (`app/(auth)/login.tsx`, `app/(auth)/signup.tsx`) renders regardless of `invites_enabled`, because those screens cannot read `feature_flags`. Planned fix: an OTA constant gate in `lib/env.ts`.

## Workflow

### Pre-commit quality gates
The Husky `pre-commit` hook runs `typecheck` + `test` across workspaces automatically; do not commit on failure.
- **Always:** `npm run typecheck` (all workspaces) and `npm run test`.
- **Web changes to routes/layouts/auth/multi-file refactors:** also `npm run build:web` and, in `apps/web`, both `npm run test:e2e` (the locked default) and `npm run test:e2e:unlocked` (`NEXT_PUBLIC_WEB_APP_ENABLED=true`; Playwright). Stop any running dev server between the two runs, since Playwright reuses a running server with the env it was started with.
- **Mobile changes to native modules / `app.json` / metro config:** also `cd apps/mobile && npx expo export --platform ios --no-bytecode` (catches metro/resolution errors `tsc` misses).
- **Match-loop harness:** `tools/match-loop/` drives the iOS simulator against a local bot for end-to-end match-flow verification (`npm run match-loop -- --tier core|extended`, local stack only); the runbook is `tools/match-loop/LOOP.md`.

### Type generation
After every backend migration, run `npm run db:types` from the repo root (regenerates `packages/shared/src/types/database.ts` from the local Supabase instance in the BE repo). Both apps pick it up automatically.

### Changelog
Always update `CHANGELOG.md` under `## [Unreleased]`, organized by area with `**Added** / **Changed** / **Fixed** / **Removed**`. Include file paths for new files; be concise but specific.

### Mobile deploy: OTA vs TestFlight
Two ways to ship `apps/mobile`. **Default to OTA when the change is JS/asset-only; escalate to a TestFlight build for anything that changes the native binary or the runtime version.** The `ship-mobile` skill classifies a change and runs the right path; this is the rule it encodes.

- **OTA (EAS Update):** `cd apps/mobile && npx eas update --channel <production|preview|development> --environment <env> -m "..."`. Pushes a new JS bundle to already-installed builds; it lands on the next cold start (`fallbackToCacheTimeout: 0`). Seconds-to-minutes, no Apple round trip. **Only reaches builds that already embed `expo-updates` AND share the published `runtimeVersion`** (policy `appVersion` = `expo.version`). It also only routes if the target channel is mapped to a branch (EAS dashboard / `eas channel`), else the update publishes but no build receives it. The first OTA-capable build was the one that added `expo-updates` (build 19, v0.1.0; build numbers are EAS-remote via `appVersionSource: remote` + `autoIncrement`, so `app.json` `buildNumber` is not authoritative). Installs older than that cannot receive any OTA.
- **TestFlight build:** the `testflight-release` skill (`eas build -p ios --profile production --auto-submit`). A new native binary, required for anything OTA cannot carry. **A FINISHED EAS build is not in TestFlight until it is submitted**: confirm the submission (`eas build:view <id> --json`) before publishing an OTA for its runtime. On 2026-09-26 build 22 (v0.3.0) had never been submitted, so the 0.3.0 OTA reached nobody while testers sat on 0.2.0. A new `expo.version` also needs Beta App Review before external testers see it. **Submission can be blocked by an unsigned Apple agreement:** on 2026-10-01 the first submit of build 25 failed with App Store Connect API `403 FORBIDDEN.REQUIRED_AGREEMENTS_MISSING_OR_EXPIRED`. Only the Account Holder can fix it (App Store Connect, Business, accept the agreement); then resubmit the finished build with `eas submit --platform ios --id <EAS build id>` (no rebuild). **A new entitlement needs the capability on the App ID first:** build 24 failed because the App Store provisioning profile lacked Sign in with Apple.

**Requires a TestFlight build (NOT OTA-eligible):**
- a native dependency in `apps/mobile/package.json` added / removed / version-changed (`expo-*` / `react-native-*` / anything with native code). A pure-JS dep bump is OTA-ok.
- `app.json` / `app.config.js` native config: `plugins`, permissions, entitlements, `scheme`, bundle id, icons, native `splash`, the `ios`/`android` blocks, `updates`, `runtimeVersion`.
- a marketing `expo.version` bump (with `runtimeVersion: appVersion`, bumping the version forks the OTA target, so the new version needs a fresh build before any OTA reaches it).
- Expo SDK upgrade, `metro.config.js`, `babel.config.js`, `eas.json`, a New-Architecture/Hermes change, or a `react-native-reanimated` worklet/babel-plugin change (reads as JS but is native-bound).
- env baked at native build time (credentials, anything non-`EXPO_PUBLIC_`). `EXPO_PUBLIC_*` values are inlined into the JS bundle, so a value change *can* ride an OTA, but `eas update` resolves them from the EAS environment (`--environment <env>`) or the publish shell, NOT from `eas.json`'s `build.<profile>.env`. Pass `--environment` matching the target and confirm the resolved value. (Known trap: `build.production.env` sets `EXPO_PUBLIC_APP_ENV=staging`, so do not assume "production = production"; reconcile before relying on this.)

**OTA-eligible (default):** JS/TS/TSX under `apps/mobile`, `packages/shared`, JS-bundled assets, styles, and copy, with none of the above touched. When unsure whether a dep is native, treat it as TestFlight-required. **Eligibility is bound to the native module set of the build already in the field:** a JS change that calls a native API/method newer than what the installed build embeds will crash at runtime even though no native file changed in the diff, so when the JS leans on a new native capability, build. An OTA can NEVER carry a native change (it silently won't); when in doubt, build.

**In-app update control (jits-5i2w):** `OtaUpdateBootstrap` (`apps/mobile/components/updates/`), mounted once in the root `apps/mobile/app/_layout.tsx`, shows a dismissible "Restart" banner once an OTA has downloaded, or a full-screen blocking Restart modal when it is critical; both are deferred while in an Arena match.
- **Criticality:** `app.config.js` exposes `extra.updateCriticalIndex` from the committed `apps/mobile/update-critical-index.json`. A downloaded update whose index is strictly greater than the running bundle's is critical (monotonic, so a skipped critical update is still enforced by a later one). Bump it with `npm run ota:critical -w @jits/mobile` ONLY for a critical OTA (never for a build) and commit the bump before publishing. Default is non-critical.
- **Notice:** optional modal copy via `UPDATE_NOTICE="..." npx eas update ...`, inline per publish only (never exported). The counter file and these two `extra` keys are OTA-eligible; other `app.config.js` changes are not.
- **Limitation:** the first OTA carrying the handler applies the old way (next cold start); the banner/modal work from the following publish. Field builds embed no index and read it as 0.

### Production state and release history

- Dated release history (mobile releases, OTA group ids, rollback targets, flag snapshots, jr_be prod applies, prod auth settings) lives in `docs/prod-facts.md`. It is history, read on demand, and stale by design.
- Add new release facts to `docs/prod-facts.md`, never to this file.
- Production state comes from live tools, never from docs: `eas update:list --branch production` (then `eas update:view <group> --json` for a group's git commit), `supabase migration list --linked` from jr_be, the `/sync-check` skill (local, where available), and live `feature_flags` reads. Supabase prod project: `rzowigdcdojlovlwwpkx`.
- Production OTAs are published with `--environment production` and `EXPO_PUBLIC_APP_ENV=staging` to match the binary; verify the manifest `extra` against the previous group before releasing.
- EAS `production` environment supplies `EXPO_PUBLIC_SUPABASE_URL` / `_ANON_KEY`; when publishing from a worktree, move local `.env` / `.env.local` aside first.
- Before cutting an OTA, read the newest production group's git commit for that runtime (`eas update:view <group> --json`) and base the OTA on a commit that contains it (`/sync-check` FAILs when an OTA from `main` would drop live code). Older runtimes publish from release branches; for 1.0 those are not `release/1.0.x`.
- No video or gesture OTA without a Release simulator stress run of the iOS simulator stress harness (`tools/qa/stories-stress/`: no crash in 5 minutes, flat memory, zero black post-gesture screenshots), and an owner phone run where possible (rule since the 2026-12-09 Stories viewer incident; details in `docs/prod-facts.md`).
- **Prod DB migrations are applied by hand** from the jr_be linked CLI (`supabase migration list --linked`, `db push --linked --dry-run`, then push): jr_be's Push Migrations workflow never worked (jr_be-35j) and was disabled on 2026-10-23. The owner reset the prod DB password on 2026-10-23, so that workflow's `SUPABASE_DB_PASSWORD` secret is stale; update it before ever re-enabling the workflow. Apply a migration before shipping any frontend that selects its columns.
- A plain `supabase db push --linked` would also push any unreleased migrations: the dry run must list only the intended file, otherwise apply the migration on its own.
- Sign in with Apple: builds up to 25 (0.5.0) lack the entitlement, so no OTA can enable Apple on them. The flag is an emergency kill switch only (`EXPO_PUBLIC_APPLE_SIGN_IN=false` in a bundle hides the button); turning it off while Google is visible on iOS violates guideline 4.8.
- Edge function settings on hosted Supabase come from Vault, not a DB GUC. `video-analyze-chunk` / `video-merge-analysis` need secret `SLICER_SHARED_SECRET`: confirm prod has it before redeploying them or video analysis breaks.
- **Web prod URL is `https://elorated.com`** (live 2026-10-14; `www` redirects to the apex; `https://jitsweb.vercel.app` still serves the same deployment). Vercel team `matthew-sponagles-projects`, project `jits_web`, deploys from `main`. The site is a public landing page while `NEXT_PUBLIC_WEB_APP_ENABLED` is unset (spec `specs/web-landing/spec.md`); to restore the web app, set it to `true` in Vercel Production and redeploy (`NEXT_PUBLIC_*` values are build-time, so any change needs a redeploy).
- **Video uploads:** enabled for every athlete via the auto-allowlist trigger; cap 10 per athlete per rolling 24h (function default, GUC unset; deletes do not refund).

### Pre-launch blockers (status-tracked, verify before acting)
Run `eas init` to replace `app.json` placeholders (`extra.eas.projectId`, `updates.url`, Sentry org/project). Universal-link files live at `apps/web/public/.well-known/` (the AASA has the real Team ID and claims `/c/*` only; `assetlinks.json` still has a placeholder SHA256) and serve on `https://elorated.com/.well-known/` (the domain points at Vercel since 2026-10-14). Apple Developer + Google Play enrollment required. `STORE_LISTING.md` is the source of truth for the launch checklist.

Open ops items, not confirmed done (details in `docs/prod-facts.md`): a Vercel firewall rate-limit rule on `/c/*` and `/api/invite-events` (hard blocker); the web login's Apple button, which still needs the Services ID flow (jits-2cb2); Google client IDs and SMTP, still unverified (jits-wn5g); registering the Supabase auth sender domain with Apple's Private Email Relay (with SPF and DKIM) so Hide My Email users receive password-reset mail; privacy policy and App Store privacy label for the stored go-live location (jr_be-ynw); Vercel env `SUPABASE_SERVICE_ROLE_KEY` and the store URLs, re-verify (jits-b3js.11).


<!-- BEGIN BEADS INTEGRATION v:1 profile:minimal hash:7510c1e2 -->
## Beads Issue Tracker

This project uses **bd (beads)** for issue tracking. Run `bd prime` to see full workflow context and commands.

### Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work
bd close <id>         # Complete work
```

### Rules

- Use `bd` for ALL task tracking — do NOT use TodoWrite, TaskCreate, or markdown TODO lists
- Run `bd prime` for detailed command reference and session close protocol
- Use `bd remember` for persistent knowledge — do NOT use MEMORY.md files

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/SYNC_CONCEPTS.md for details and anti-patterns.

## Session Completion

**When ending a work session**, you MUST complete ALL steps below. Work is NOT complete until `git push` succeeds.

**MANDATORY WORKFLOW:**

1. **File issues for remaining work** - Create issues for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **PUSH TO REMOTE** - This is MANDATORY:
   ```bash
   git pull --rebase
   git push
   git status  # MUST show "up to date with origin"
   ```
5. **Clean up** - Clear stashes, prune remote branches
6. **Verify** - All changes committed AND pushed
7. **Hand off** - Provide context for next session

**CRITICAL RULES:**
- Work is NOT complete until `git push` succeeds
- NEVER stop before pushing - that leaves work stranded locally
- NEVER say "ready to push when you are" - YOU must push
- If push fails, resolve and retry until it succeeds
<!-- END BEADS INTEGRATION -->
