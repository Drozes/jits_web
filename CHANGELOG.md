# Changelog

## [Unreleased]

### Mobile: the new Home's feed no longer blinks or jumps (spec `specs/home-feed/spec.md`)

**Fixed** (behind `get_home_flags().feed`; today's Home is unchanged)
- A few screens down the feed, a post on screen could blink out, or the whole list could jump between two places about ten times a second while the scroll stood still. React Native's sticky wrapper made the list file every day heading at the top of the feed, and it works out what to draw, and how tall its spacers are, from those places. The headings now report where they really are (`apps/mobile/components/home/feed/feed-sticky-header.tsx`). It also means a long feed draws only its window again, not every post. Test: `apps/mobile/__tests__/components/home/feed/home-feed-list-cells.test.tsx`.

### Mobile: the new Home on Android (spec `specs/home-feed/spec.md` 5.4)

**Fixed** (behind `get_home_flags().feed`)
- The first posts arriving on Home could throw in view mounting and turn the whole Android app white. The Home list now keeps `removeClippedSubviews` off (jits-c336.1).

**Changed**
- Android shows posters (tap to play) in the Home feed whatever `home_feed_autoplay_enabled` says, until the black video box seen on an emulator is checked on a real phone (jits-c336.2). iOS is unchanged.

### Mobile: the new Home offers the invite in "On the mat now" (spec `specs/home-feed/spec.md` 5.2)

**Changed** (behind `get_home_flags().feed`; today's Home is unchanged)
- The "Got a training partner who isn't on ELO RATED yet? Invite them." card no longer shows at the top of the new Home.
- When nobody is on the mat, the strip's quiet row has an "Invite" button in place of its arrow, opening the same invite screen (`/invite?from=home`); the rest of the row still opens the Arena. It follows the card's rules (invites on; no practice offer, resume or timekeeping card) and the strip's height does not change (`apps/mobile/components/home/mat-strip/strip-states.tsx`).

### Location explain sheet says when we really check (mobile and web)

**Changed**
- "We only check it when you go live." now reads "We only check it while you have the app open.": browsing the Arena and the new Home read location too, never in the background (`packages/shared/src/utils/invite-copy.ts`).

### Mobile: a failed pull to refresh says so (spec `specs/home-feed/spec.md` 5.3)

**Fixed** (all behind `get_home_flags().feed`, before release)
- A pull to refresh that fails with posts on Home now shows one short, announced "Could not refresh" toast that goes away by itself or on the next successful read, while background reads stay quiet (`apps/mobile/lib/home-feed/refresh-notice.ts`).
- A slow failed pull says nothing once you have switched For you / My gym or left Home, the pull spinner stops after 10 seconds, and on your own post an opponent whose profile cannot open is no longer a link (`apps/mobile/components/home/feed/post-info.tsx`).

### Mobile: a looping feed video keeps its one restart (spec `specs/home-feed/spec.md` 5.4)

**Fixed** (behind `get_home_flags().feed`, before release)
- On iOS every loop reports the player as stopped, and the first one spent the post's one restart, so a later real stall got none. A stopped clip is now started again only if it is still stopped 0.5 s later, so a loop costs nothing.
- Known and accepted: a clip about 1 s long may fall back to its poster by design, because its clock can read earlier at every check; real reels run about 8 s.

### Mobile: silent video of the new Home never plays an audio track (spec `specs/home-feed/spec.md` 5.4)

**Fixed** (all behind `get_home_flags().feed`, before release)
- The feed player deselects each clip's audio track (and stays muted), and tells a clip to play only after it has loaded and lost that track, so an unwell system audio service is less likely to leave a clip stuck on its first frame. This also holds for returns, retries, reloads and restarts. A momentary stop that a deselect still causes is not counted as a failure, once.
- A clip waiting on a stalled network is no longer thrown away about 4 s after it started moving while its download is still progressing.

### Mobile: review fixes on the new Home (spec `specs/home-feed/spec.md` 5.3)

**Fixed** (all behind `get_home_flags().feed`, before release)
- A double tap on a post's cover or text opens one viewer, not two.
- A jump to the newest without animation (far down, or Reduce Motion) adds the held posts at once, so a finger landing just after it no longer leaves them held at the top (suspected on Android).
- A post's text row is no longer a focus stop (suspected on Android); the names stay links.
- The "new highlights" button no longer flickers when the list rests where the day heading sticks.

Not fixed: the viewer opening paused once was not reproduced in about 25 tries.

### Mobile: the new Home holds on to fewer decoded covers (spec `specs/home-feed/spec.md`)

- **Fixed:** scrolling the feed no longer keeps every cover decoded in memory. The image memory cache is dropped after every 10 new covers and when the app goes to the background; covers on screen are untouched and come back from disk. Flag off is unchanged. New: `apps/mobile/lib/home-feed/use-image-memory-bound.ts`.

### Mobile: polish on the new Home (spec `specs/home-feed/spec.md` 5.1, 5.3)

- A cut gym name in a day heading no longer leaves a comma floating after a gap: a middle dot parts the name and the count. VoiceOver reads the same sentence as before.
- The "new highlights" button shows only once a day heading is stuck, so it never covers the On the mat strip or the For you / My gym switch, and its text stops growing at 1.3, clear of the NEW mark.
- Pressing it from more than two screens down jumps to the top instead of scrolling there, which showed a blank list for a moment. A finger resting on the list now also stops the scroll, so the list never jumps under it.
- A day heading whose long date does not fit shows the short one from its first paint.
- Tapping a post's text opens the reel, as the cover does. Names still open profiles.

### Mobile: five visual faults on the new Home (spec `specs/home-feed/spec.md` 5.1, 5.2)

**Fixed** (all behind `get_home_flags().feed`, before release)
- Large text: the feed's text stops growing at 1.4x, like the strip's (`apps/mobile/lib/home-feed/layout.ts`). Post titles no longer break inside a name or fill the screen.
- Day heading: a date too long for the line takes the short form ("Wed, Sep 30"), and the gym name is cut short, never the highlight count.
- Day heading and mat strip draw only their bottom rule. `border-hairline` also sets a width on all four sides.
- The two faces on a post sit side by side, so neither initials are covered.
- The "new highlight" button sits just below the stuck day heading, over the post.
- The "Nobody you know or near you is on the mat" row no longer wraps with "mat" alone.

### Mobile: the joined Home's last wiring (spec `specs/home-feed/spec.md`, sections 5 and 6)

**Added**
- `apps/mobile/lib/layout/screen-cover.ts`: a sheet or modal over Home registers itself, so silent video stops beneath the strip's two sheets, the Arena's location, drift and start-blocked modals and the update modals.
- `apps/mobile/__tests__/screens/home-joined.test.tsx`: the strip, the feed and playback rendered together, with only the network and `expo-video` faked.

**Fixed** (all behind `get_home_flags().feed`, before release)
- Playback looks again when the feed list is laid out or its content grows, so a post moved under the middle of the screen with no scroll is picked up.
- A post that used up its player errors while offline plays again when the network returns.
- The strip keeps one height for as long as it is mounted, even when the `nearby_ask` flag's answer changes after the first draw.
- The strip's faces row no longer competes for the iOS status bar tap (`scrollsToTop={false}`).
- A challenge set aside with "Later" no longer keeps silent video stopped (`useHasIncomingPrompt()` in `apps/mobile/lib/arena/arena-store.ts`).
- Silent video never has more than four native players waiting on hung loads, however often the feed or the network comes back.
- The cards above the strip no longer look stuck after scrolling back up: "Not now" and dismiss work, and a card that comes or goes shows while any part of the block is on screen (or, with no card, while the strip is). Crossing back over the block's edge alone still moves nothing.
- A day heading keeps its count while that session's new highlights are still held, and "Highlight removed" places clear on arriving at the top even with nothing new.

### Mobile: the new Home's highlight feed, behind `get_home_flags().feed` (spec `specs/home-feed/spec.md`, sections 5, 5.1, 5.3)

**Added**
- `packages/shared/src/api/home-feed.ts` (export `@jits/shared/api/home-feed`): `getHomeFlags` and `getHomeFeed` for the frozen contract in spec section 4. A missing function reads as flags off; a refused cursor is `INVALID_ARGUMENTS`; neither throws. Tests in `home-feed.test.ts`.
- With the flag on, Home is the header, the timekeeper, resume, photo and practice cards (same rules), the mat strip, a For you / My gym switch and one feed of highlights under sticky day and gym headings (`apps/mobile/components/home/feed/`): 4:5 covers, duration, NEW, Friend and You timed tags, title with tappable names, method and time, the viewer's own rating change, paging, pull to refresh, a skeleton, empty and failed states, and the stories viewer in feed order. No Recent Activity or highlights carousel on this Home.
- `apps/mobile/lib/home-feed/`: the flag hook (last known answer remembered per athlete, 1.5 s wait on a first launch), the per-scope feed store (new posts are held behind a "1 new highlight" button while the reader is not at the top, so the reading position never moves), pure list and copy modules, scroll and viewer hooks.
- Seams for the other two slices, as stubs: `components/home/mat-strip/home-mat-strip.tsx`, `lib/home-feed/autoplay/use-feed-autoplay.ts`, `components/home/feed/feed-silent-video.tsx`.
- Tests: `apps/mobile/__tests__/screens/home-feed.test.tsx`, `apps/mobile/__tests__/lib/home-feed/`.

**Fixed** (review of the feed slice, before release; checklist in `specs/home-feed/POSITION-CHECK.md`)
- The reading position holds without `maintainVisibleContentPosition`, which is removed: nothing above a scrolled reader changes height. New posts are held until the list is at the top (the "1 new highlight" button and the status bar tap add them on arrival, and pull to refresh follows the same rule), a post removed or blocked further down leaves an empty "Highlight removed" place of the same height, a post's text is not rewritten in place, the card block keeps its slot and contents while the reader is past it, day headings are one line, and an unblock while scrolled is held like a new post (`lib/home-feed/use-feed-scroll.ts`, `feed-store.ts`, `components/home/feed/home-top.tsx`).
- A post that only moved down is no longer marked removed, an older post filling the page is not counted as new, loaded posts past the 30 the server re-reads are kept when the head is unchanged, the viewer pages on when the list comes back shorter, and older posts stay reachable after a refused cursor.
- A wrapped second name no longer takes taps meant for the first; VoiceOver reads each post once plus its name links; a cover is only counted as re-signed when the signing worked; error copy reads "Could not load highlights." and "Could not load more.".
- A poll with no news changes nothing and redraws no card; a signal during a read causes one more read; a refused page cursor re-reads and carries on; pages with nothing drawable are read past, then offer a retry; a failed cover is signed once more; "Today" moves on at midnight (`lib/home-feed/use-local-day.ts`).
- Draws are spoken as "X and Y, a draw"; names have 44 pt targets; media chips grow with large text; the viewer no longer reports an error when the list is replaced under it.

**Changed**
- `apps/mobile/app/(app)/(tabs)/(home)/index.tsx` is now a switch: with the flag off it draws today's Home, moved unchanged to `components/home/classic-home.tsx` (its card hooks are in `lib/dashboard/use-home-cards.ts`, its card blocks in `components/dashboard/home-cards.tsx`).
- Small reads other code now needs: `signPublicPosters` is exported, the block store has `getBlockedIds()`, the arena store has `useHasIncomingPrompt()`, the header's numbers sheet publishes its open state (`lib/layout/header-sheet-open.ts`), and an own reel marked seen is broadcast (`lib/highlight/own-seen.ts`).

### Mobile: silent in-feed playback for the Home feed (specs/home-feed 5.4)

**Added**
- `apps/mobile/lib/home-feed/autoplay/`: `useFeedAutoplay({ enabled, active, posts })` (`use-feed-autoplay.ts`) with plain scroll handlers and a ref per media box. One muted, looping player for the whole feed, moved between posts with `replaceAsync`: the post nearest the middle with 60% of its media showing plays once scrolling slows (`pick-post.ts`, `scroll-settle.ts`, `autoplay-engine.ts`, `playback-controller.ts`). It mixes with other apps' audio, does not keep the screen awake, stops on `active` false, background, Reduce Motion, flag off and sign-out, signs through the reel caches (others' reels for 900 s), and never marks a reel seen. The list calls the returned `remeasure` on its layout and content size changes.
- `apps/mobile/components/home/feed/feed-silent-video.tsx`: `<FeedSilentVideo postId />`, drawn over the poster; only the card gaining or losing playback re-renders.
- Dev only: `elorated://settings/feed-autoplay-stress` (`apps/mobile/dev-stress/`, inert in release bundles) and the runner `tools/qa/feed-autoplay-stress/`.
- DESIGN.md and `design/system/project/Motion.md`: the "Feed silent video" motion registry row (owner decision 2026-12-23).

**Fixed (review round 1)**
- A start that hangs is recovered: a player told to play whose clock never moves is retired after 6 s (up to 20 s while its buffer grows) and the post retried on a fresh one; a signature gives up after 10 s. A player that pauses by itself is started again once.
- A failed post is no longer locked until sign-out: after its retry it cools down for 30 s, and a post that played, or a feed that comes back, starts over.
- Android sends one first frame per media item, so a recycled or remounted card now reloads the item instead of playing behind its poster.
- A post that leaves the screen without a scroll is stopped (`remeasure`, plus a check every second while a post is wanted), one card that never answers its measure no longer stops the rest, an idle instance no longer clears another's entry, and a blur pauses in its own commit (layout effect).

**Fixed (review round 2)**
- A video that stops to buffer after showing and does not come back falls back to its poster and is retried, instead of staying on a frozen frame.
- A post that shows and then errors every time now reaches the cooldown: its failures clear only after 5 s of playback or a full loop.
- At most two loads may stay unsettled before the feed stops making new players, until one settles or the feed comes back.
- A look never moves off the playing post before that post's own card has answered its measure; if no card answers, the video stops.

**Known gap**
- Low Power Mode and Data Saver are not detected (neither has a JavaScript signal without a new native module), so the silent video still plays in them.

**Fixed (found while joining the slices)**
- Home "On the mat now" strip (`lib/home-mat/use-home-mat.ts`): "Not now" is no longer undone by a read that was already out; a focus reading that got no fix or was not sent is tried once more with the next 60 s read; granting location from the ask keeps the skeleton until the reading is in (at most 12 s) instead of showing "nobody" first; a hung read no longer delays the next athlete's.
- Feed playback (`lib/home-feed/autoplay/playback-controller.ts`): a load that hangs stops counting against the two-load cap after 60 s (its player is still never released while pending), and a post gets six player errors until the feed comes back, so a file that breaks after playing on does not retry for ever.

### Mobile: staff-only background upload lab (epic jits-oibe, bead jits-oibe.4)

**Added**
- Hidden staff-only screen `apps/mobile/app/(app)/settings/bg-upload-lab.tsx` to prove the dormant `EloBackgroundUpload` native session on a real iPhone, in release bundles so it can ride a production OTA to App Store build 1.1 (29). Gated by `useIsAdmin()` (admin or founder) with a redirect home for everyone else; the entry row "BG UPLOAD LAB" sits in the Settings admin plate (`app/(app)/settings/index.tsx`), which only staff see. Without the native module (Android, older binaries) it shows "Not available on this build" and does nothing. Only native modules already in build 29 are used (expo-file-system, expo-image-picker, backup-exclusion, the background upload module); no new dependency.
- `apps/mobile/lib/video/bg-upload-lab/`: `lab-ids.ts` (fresh `lab-` id per attempt, `isLabUploadId`, lab object key `<match_id>/<athlete_id>/lab-bgupload-<ts>.mp4`), `lab-log.ts` (JSON-lines log under `Documents/bg-upload-lab/`, appended synchronously on every event and AppState change, rotated at 2 MiB, excluded from backup, one id per JS process so relaunches show), `lab-files.ts` (pick a video and copy it into the lab folder, or generate a deterministic 75 MB or 400 MB test file in 1 MiB chunks), `lab-storage.ts` (signed upsert upload URL in `match-videos` for the athlete's own match folder, delete the test objects, attempts kept on disk), `lab-format.ts` (progress rate and formatting) and `use-bg-upload-lab.ts` (the screen's state and actions; it only lists, cancels and acknowledges `lab-` ids).
- `apps/mobile/components/settings/bg-upload-lab/` (`bg-upload-lab-screen.tsx`, `lab-sections.tsx`, `lab-ui.tsx`): file, transport-only start (background PUT, Wi-Fi only toggle), session tasks with live bytes and rate, peeked completions (HTTP status, error, cancel reason, finish time) with acknowledge, AppState timeline, and the log with Share or copy log (text only, through the React Native share sheet; no file, so the share packages stay inside `lib/highlight-share/`) and Clear.
- Tests: `apps/mobile/__tests__/lib/video/bg-upload-lab.test.ts` (id freshness, log append, relaunch read, partial line, rotation, test file determinism, signed URL call shape, delete, attempts, rate) and `apps/mobile/__tests__/screens/bg-upload-lab.test.tsx` (non-staff redirect with nothing mounted, unavailable state, Settings row only for staff), with an in-memory `expo-file-system` stand-in `apps/mobile/__tests__/support/memory-file-system.ts`.

**Fixed (review round 1)**
- Delete test objects no longer races uploads: lab tasks still in flight (listed by the session, no stored completion) are cancelled and skipped, and an attempt is marked deleted only when the server reports its key removed. `removeLabObjects` sends only `<match>/<own athlete id>/lab-bgupload-...` keys (`isOwnLabObjectPath` in `lab-ids.ts`), since storage RLS would let it delete real footage in the athlete's folder. The attempts file is trimmed to 50 by dropping the oldest deleted attempts only (`trimLabAttempts`), and is written outside the React state updater, with a failure logged and shown.
- The disk log thins progress per task (first, every 5% or 10 s, last: `shouldLogProgress` in `lab-format.ts`), and Share or copy log sends every non-progress entry of the current and rotated files plus a 200-entry progress tail, oldest first (`readLabLogForShare`).
- New "Delete local test files" button (refused while a lab upload is in flight), a "Last delete" result line, a double-tap guard on every lab action, `video/quicktime` for `.mov` uploads (`labUploadHeaders`), and the host match is the newest one with a `completed_at`.
- Tests: `apps/mobile/__tests__/lib/video/use-bg-upload-lab.test.tsx` (new, the hook) and additions to the two existing lab test files.

**Changed**
- `apps/mobile/__tests__/lib/video/native-background-upload.test.ts`: the dormancy guard now allows exactly the lab's files and fails if any other file in `lib/video` imports the lab. `isBackgroundUploadSupported()` stays false.
- `apps/mobile/__tests__/modules/highlight-share-guard.test.ts`: `Share.share` now has five calls, the fifth being the lab's text-only log share.
- Comments only in `apps/mobile/lib/video/native-background-upload.ts` and `apps/mobile/lib/video/video-upload-manager.ts`: a future native reconcile must skip `lab-` ids and use peek plus acknowledge, never consume.
### Mobile: required-field errors reach VoiceOver with hints off (epic jits-643p, bead jits-643p.20)

**Fixed**
- Your game's Gender and the Agreement boxes carried their required-field error only in the focused control's `accessibilityHint`, so with VoiceOver "Speak Hints" off nothing was heard. The error is now folded into the label ("Male, Pick one to continue"; "I accept the injury waiver and release (Section 5), Tick both boxes to continue") and the hint reads only "Required", so the error is never said twice. Visible copy is unchanged, and there is still no announcement (the focus move reads the label once per failed tap; an announcement on top would be cut off or repeat it).
- Kit: `SegmentedControl` (`apps/mobile/components/ui/elo-system/segmented-control.tsx`) replaces its `accessibilityHint` prop with `accessibilityError`, folded into every segment's label with a "Required" hint; `ConsentRow` does the same for a missed box (`CONSENT_COPY.requiredHint` and `GAME_COPY.genderRequiredHint` are removed). New `apps/mobile/lib/a11y/error-label.ts` (`labelWithError`, `REQUIRED_HINT`). Only the G·K signup screens use these components; the weight unit control on Your game passes no error and reads as before, and the legacy signup flow does not use them.
- Docs: `specs/signup-gk/spec.md` (row 3), `design/system/project/components/ConsentBlock/README.md`, `tools/qa/signup-gk/RUNBOOK.md` (GA-02b, AX-04). Tests: `onboarding-game`, `onboarding-kit`, `signup-kit`.
### Mobile: no shrink-to-fit text that iOS can collapse, and the AX5 gym and date fixes (epic jits-643p, beads jits-643p.22, jits-643p.23)

**Fixed**
- Swept every `adjustsFontSizeToFit` in `apps/mobile` (jits-643p.22). iOS fits such text again at draw time against its final rounded frame; with a fixed line height a smaller font is never shorter, so a sub-point shortfall can fail every size and draw the text at 4pt (the DOB chip bug, jits-643p.19). The risky shape is a content-sized or unsized width, a fixed line height and one line. Each one found was fixed with a width-aware `maxFontSizeMultiplier` cap and no font-fit, unchanged at the default text size (except a record too long for its cell, which now gets a computed size instead of an iOS shrink):
  - `apps/mobile/components/onboarding/starting-number.tsx` (You're in's 1500): no font-fit; `startingNumberFontScaleCap(width)` caps at 1.3x where four display-96 mono cells fit the column (from about 313pt) and lower on narrower windows, never under 1x.
  - `apps/mobile/components/layout/your-numbers-sheet.tsx` (the record): no font-fit; new `recordFit` caps the record at the largest hundredth (up to 1.3x) that fits its half-row cell, and a record too long for the cell even at 1x is drawn smaller (down to 0.6 of subhead) with OS scaling off and the capped line height.
  - `apps/mobile/app/legal/[doc].tsx` (Terms / Privacy switch, reachable from signup's Agreement step): keeps its shrink, because the French "Confidentialité" needs one below 1x on a 320pt phone, but in the shape iOS can fit: the label spans its pill (`self-stretch text-center`) and sets only its font size (`typeSize("small")`, no fixed line height).
- Signup's Where you train at the largest text sizes (jits-643p.22, AX5 residuals of jits-643p.15): the closed Home gym field caps at 2x (`TRAIN_GYM_MAX_FONT_SCALE` in `apps/mobile/components/onboarding/gym-search-field.tsx`), so "Search gyms" no longer clips inside its 42pt row; the search sheet's header (`apps/mobile/components/ui/search-select.tsx`, every SearchSelect) caps its title and Done at the largest hundredth where both fit one row (`searchSelectHeaderFontScaleCap`, for "Home Gym" 2.37x at 375pt and 1.98x at 320pt) and keeps a 10.5pt gap with a shrinkable title, so HOME GYM never touches DONE.
- The date of birth sheet's label (jits-643p.23) caps at the largest scale where the locale's longest month word plus Done fit the header row (`dobLabelFontScaleCap` in `apps/mobile/components/onboarding/dob-sheet.tsx`: 1.6x from 338pt, 1.5x at 320pt, never under 1x), so "September" never breaks mid-word on a 320pt phone at AX sizes. Done takes the same cap, and `dobLabelMinHeight` reserves two lines at the capped scale.
- Listed, not fixed: the compact before/after pair in `apps/mobile/components/ui/elo-system/elo-tile.tsx` (two uses) has the risky shape, but no screen renders it today (`WeightTile` uses the single-value mode without fit), and a 64px pair genuinely shrinks at 1x, so a cap cannot keep its look; it needs a measured fit.

**Added (tests)**
- `apps/mobile/__tests__/components/ui/font-fit-guard.test.ts` (new): every live `adjustsFontSizeToFit` is allowlisted with its reason (the legal switch and the elo-tile pair), and the fixed files use neither it nor `minimumFontScale`.
- `__tests__/app/onboarding-done.test.tsx`, `__tests__/components/layout/your-numbers-sheet.test.tsx`, `__tests__/components/onboarding/dob-sheet.test.tsx`, `__tests__/components/ui/search-select.test.tsx`, `__tests__/app/onboarding-train.test.tsx` and `__tests__/app/legal-route.test.tsx`: no font-fit props, the caps at 320, 375 and 430pt, a 320pt AX5 render for each fix, and the legal label's fit shape.

### Tools: PostHog business dashboards as code (bead jits-37xe)

**Added**
- `tools/posthog-dashboards/`: five PostHog dashboards defined in code (`lib/definitions.mjs`: 1. Company pulse, 2. Signup and activation, 3. Arena and matches, 4. Film and highlights, 5. Retention and growth; 50 insights, each with a plain-language title and description) and a CLI, `npm run posthog-dashboards` (`index.mjs`). `plan` (default) is read-only and works with no credentials, printing every payload; `apply` creates or updates only items carrying a `Managed in code: <id>` description marker, never duplicates and never deletes; `auth` (owner only, hidden prompt) stores the personal API key and project id in the macOS Keychain (`elo-posthog-personal-key`, `elo-posthog-project-id`) after checking them against PostHog, and `auth --check` verifies them. Env `POSTHOG_PERSONAL_API_KEY` / `POSTHOG_PROJECT_ID` and `--project <id>` also work. Minimal key scopes: dashboard write, insight write, project read.
- Every insight uses the current query format (`InsightVizNode` around Trends, Funnels, Retention, Stickiness or Lifecycle queries, `lib/query.mjs`) and carries one internal-traffic filter (`lib/filters.mjs`: production channel only, no admin or founder accounts, no bots); `--include-internal` builds a separate unfiltered copy of the five dashboards. Match and reel counts use distinct `match_id` / `highlight_id`, voided matches are reported apart from match health, and challenger and accepter funnels are separate (spec 8.1).
- `lib/validate.mjs` and `lib/catalog.mjs` check before every run that each event exists in `AnalyticsEventMap` (parsed from `packages/shared/src/analytics/events.ts`), the SDK lifecycle set, or a short pending list (`onboarding_step_completed`, `onboarding_step_error`), and that every filtered or broken-down property is one that event sends.
- Tests: `tools/posthog-dashboards/tests/` (`npm run posthog-dashboards:test`, `node --test`, a fake PostHog API, no network or real Keychain): payload shapes, the event catalog, the filter on every insight, plan and apply idempotency, hand-added tiles kept, orphans reported not deleted, retries, the CLI, `auth`, and the key never reaching output, argv or URLs.
- Docs: `tools/posthog-dashboards/README.md` (usage, owner setup, safety rules) and `docs/analytics/dashboards-guide.md` (for Mattie and Thomas: per dashboard the question, how a consumer-app business uses it, what good looks like, the decisions it drives and the caveats, with the data start dates 2026-12-18 and 2026-12-21).
- Root `package.json` scripts `posthog-dashboards` and `posthog-dashboards:test`.
- Online `plan` and `apply` print the target project's name and id (`GET /api/projects/:id/`) before reading or writing anything, and stop if PostHog returns another project. The Arena challenger and accepter funnels count only `match_started` / `match_completed` sent as `role` challenger or opponent. `lib/validate.mjs` fails a retention insight whose description does not match its week-by-week (`cumulative: false`) mode. The README documents why the person `is_not` filters keep anonymous (pre-identify) events, checked in PostHog's HogQL source, and the two deliberate stand-ins (no first-ever step option on the aha funnel; a 30-minute window for re-engagement).

### Mobile: signup analytics, flow attribution and step completion (epic jits-643p, bead jits-643p.24)

**Added**
- `signup_flow` PostHog super-property (`"gk"` or `"legacy"`): `apps/mobile/lib/onboarding/signup-flow.ts` registers the final flow (after the latch, so a latched legacy signup with the flag on reads `"legacy"`) through the new `setSignupFlowProperty` / `getSignupFlowProperty` in `apps/mobile/lib/analytics/client.ts`. Ordered on the identity chain; kept through identify of a pending athlete, their activation in the same run and the shared-device reset; cleared by a sign-out reset (a newer decision queued after it survives, and pending athletes are forgotten when the reset is requested, so one identified after it is kept). Identifying an athlete who is not signing up (not pending, not seen pending this run) always removes it from the SDK, a value persisted by an earlier launch included, and decisions are ignored while that athlete stays identified, so a decision that resolved after an existing athlete's identify cannot stick to them. An anonymous sign-out (Agreement before the record) keeps it. Analysts count signups by `signup_submitted.flow`, not `signed_in.flow`. Semantics in `specs/signup-gk/spec.md` section 10.
- `onboarding_step_completed { step, step_index }` and `onboarding_step_error { step, kind }` (`kind`: `validation`, `network`, `server`, `activation`) for About you, Your game and Where you train, typed in `packages/shared/src/analytics/events.ts` (`OnboardingSaveStep`, `OnboardingStepErrorKind`). New file `apps/mobile/lib/onboarding/step-analytics.ts` maps a failure to its kind and sends only the step and kind. `useStepSave` takes an optional step (`app/onboarding/about.tsx`, `app/onboarding/game.tsx`); `lib/onboarding/use-finish-signup.ts` tracks Train.
- `flow` on `signup_submitted` (`"gk"` from the Email screen, `"legacy"` from `app/(auth)/signup.tsx`) and on `signed_in` (`"gk"` on Welcome, `"legacy"` on the old signup screen, the decided flow or null on Login).

**Changed**
- `apps/mobile/lib/onboarding/use-agreement-accept.ts`: `signup_consent_accepted` is sent right after the record RPC succeeds, before the auth refresh and the push hold, and the push hold write is best effort and bounded with `settleWithin`, so a failed storage write no longer shows an error after consent was saved (Train re-arms the hold before activation).
- With the flag off nothing else changes: events gain `signup_flow = "legacy"` and the `flow` props.
- `specs/posthog-analytics/spec.md` (6.3, section 7 rows 2 and 3, 8.1, 9) documents the property, the props and the volume (about 4 events per signup).

**Added (tests)**
- `apps/mobile/__tests__/lib/analytics/client.test.ts`: analytics enabled with a real-looking key, `__DEV__` false and the `staging` label; the super-property lifetime cases, including a decision that resolves after an existing athlete's identify (ignored), a persisted value removed on an active identify, and pending identifies requested between a sign-out reset request and its run (kept). `__tests__/lib/analytics/identity.test.tsx`: the Agreement Sign out resets an identified pending athlete and clears the flow, and keeps an anonymous one. New `__tests__/lib/onboarding/step-analytics.test.ts`; step events in `use-step-save`, `use-finish-signup` and `onboarding-game` tests; consent event order in `onboarding-agreement`; `flow` props in `auth-analytics`, `google-sign-in-button`, `onboarding-welcome` and `onboarding-email`; the super-property in `signup-flow`. `__tests__/support/posthog-mock.ts` gains `unregister`.

### Mobile: say when a typed gym Instagram was not saved (epic jits-643p, bead jits-643p.21)

**Fixed**
- A New gym draft with an Instagram handle that lands on someone else's unlisted gym (`set_my_home_gym` outcome `joined`; since jr_be `20261220100000` a joiner never sets the handle) no longer drops it silently: the You joined toast (GS-23) now reads "You joined {gym}." with "Gym Instagram not saved. Only a gym manager can set it." No line when no handle was typed, or when the athlete created the gym (outcome `created`, the handle is stored).
- A `set_gym_instagram_handle` reply of `applied: false` for a typed handle now shows "Gym Instagram not saved" / "Only a gym manager can set it." (plus "Your gym is tagged as @x." when the gym has one), replacing the old "Gym Instagram already set" and the silent case for a gym with no handle.
- In Edit Profile the same notice folds into "Profile updated successfully" with the description "Gym Instagram not saved. Only a gym manager can set it." (plus the tagged line), so the manager-only line keeps its subject (review should-fix). Copy listed as GS-28 to GS-30 in the gym-signup spec 9.1 and in `specs/signup-gk/spec.md`; the `GymInstagramHandleResult.applied` doc comment in `packages/shared/src/api/mutations.ts` now states the managers-only rule.
- Both flows: Where you train (`lib/onboarding/use-finish-signup.ts`) and the old wizard, invite setup and Edit Profile (`lib/profile-setup/use-setup-submit.ts`; the platform-wide gym rule is the approved PM4 exception, no old screen file edited). New helpers `gymInstagramWriteNotice` and `joinedToast` in `lib/profile-setup/gym-instagram.ts`; copy in `lib/profile-setup/gym-copy.ts` (`instagramNotSaved`, `instagramManagerOnly`, `joinedInstagramNotSaved`).
- Doc comments in `lib/onboarding/use-train-data.ts` and `lib/profile-setup/use-setup-data.ts` describe the managers-only fallback.

**Added (tests)**
- `apps/mobile/__tests__/lib/onboarding/use-train-data.test.tsx` (new): founder and admin count as admins, member does not, managed gyms read, a failed `getManagedGyms` falls back to none and keeps the City suggestions.
- `__tests__/lib/onboarding/use-finish-signup.test.tsx` and `__tests__/lib/profile-setup/use-setup-submit.test.ts`: joined with a typed handle shows the line, joined without one and a created gym do not, `applied: false` with a typed handle shows the notice (with and without a stored handle), Edit Profile joined, a manager clearing a stored handle (`applied: true`) shows no notice.
- `tools/qa/signup-gk/RUNBOOK.md`: TR-04c2 (a second member joins the TR-04c gym with a typed handle).


### Mobile: faster match-video upload recovery (jits-oibe.3)

The byte upload recovers faster from stalls, network switches, expired tokens and offset conflicts, and every recovery timing is now tunable from the backend (`get_upload_settings()`, jr_be-yut8.1) without an OTA. JS only, OTA-eligible; no native, capture, bitrate or chunk-size change (still 6 MiB, one upload at a time). Rollout rule: until the server serves other values, the app runs on exactly today's timings (`TODAY_UPLOAD_SETTINGS`); the faster set is `FAST_RECOVERY_SETTINGS`, turned on by serving it.

**Added**
- `packages/shared/src/api/upload-settings.ts` (export `@jits/shared/api/upload-settings`): `getUploadSettings(supabase)` reads `get_upload_settings()` as raw JSON, `Result<unknown>`, never throws (an untyped `.rpc` until the next `npm run db:types`).
- `apps/mobile/lib/video/upload-settings.ts`: `UploadSettings`, `TODAY_UPLOAD_SETTINGS` (stall 120 s, check 15 s, ack 120 s, 6 hard retries, 120 s backoff cap, parked 120 s doubling to 600 s, 6 transient retries, no network restart, gateway host) and `FAST_RECOVERY_SETTINGS` (stall 45 s, check 5 s, ack 90 s, 6 hard retries, 30 s backoff cap, parked 30 s doubling to 120 s, 20 transient retries, network restart on, gateway host). `parseUploadSettings` clamps every server value into a safe range (a missing or mistyped key keeps today's value; the parked ceiling never sits below its first step). The last good read is persisted (AsyncStorage `video-upload:settings:v1`, 30 days) so an offline launch keeps it; refreshed on manager start and on every foreground (throttled to 5 min after a success, 1 min after a failure, 5 s fetch timeout). Server keys: `stall_timeout_ms`, `stall_check_interval_ms`, `ack_timeout_ms`, `fast_retry_attempts`, `fast_retry_max_delay_ms`, `parked_retry_initial_ms`, `parked_retry_max_ms`, `transient_retry_budget`, `restart_on_network_type_change`, `tus_direct_storage_host`.
- `apps/mobile/lib/video/upload-recovery.ts`: the two-phase stall tracker (`createStallTracker`) and the failure kinds (`classifyByteAttempt`: transient, auth, conflict, hard, fatal).
- `apps/mobile/lib/video/upload-recording.ts`: `onChunkComplete` (server-confirmed bytes) on `uploadFileResumable`, `tusEndpointFor` and the optional direct storage host (`https://<ref>.storage.supabase.co/storage/v1/upload/resumable`, only for a plain `https://<20-char ref>.supabase.co` project URL, behind `tus_direct_storage_host`, default off), and `refreshUploadSession()`.

**Changed**
- `apps/mobile/lib/video/video-upload-manager.ts`: sent bytes (tus `onProgress`) drive the progress bar and stall detection; server-confirmed bytes (`onChunkComplete`) are what is persisted (`bytesUploaded`) and reported in the `touch_match_video_upload` heartbeat. The `onProgress` doc comment no longer calls sent bytes "server-confirmed".
- Two-phase stall watchdog: while a chunk is being sent, `stall_timeout_ms` without a progress event is a stall; once the chunk is fully sent the server gets `ack_timeout_ms` to answer. On a slow link the ack limit is never below twice the measured time per chunk (kept per match across attempts, capped at max(4 x `ack_timeout_ms`, 10 min), forgotten on a network type change); the sending phase has no floor, since a live body keeps raising progress events. A stall that fires while the attempt is still resolving its session aborts it the moment its abort handle registers, and `uploadFileResumable`'s abort now blocks every later tus request (`onBeforeRequest`), so an abort that lands before or between requests can no longer leave tus uploading on its own.
- Separate retry budgets per run: network drops, aborts (stall, network restart), timeouts (408/504) and storage locks (423 or a lock message) spend `transient_retry_budget`; 5xx, 429 and 404/410 spend `fast_retry_attempts`; 403, 413, other 4xx, "Not signed in" and the 2 GB cap stop at once ("Not signed in" while NetInfo reports offline is an expired token that could not refresh: a transient network pause with the "No connection" copy). Backoff counts per class, capped at `fast_retry_max_delay_ms`.
- A 401 refreshes the Supabase session and retries at once; the first in a run is free, each later one costs one hard unit. A 409/412 keeps the tus URL so the next attempt HEADs the server's offset and resumes (it used to drop the URL and restart the whole file); three 409/412 in a row still start a fresh upload. Text is matched only on tus's own summary and the server's response body, never the URL; a 2xx without an `Upload-Offset` ("invalid or missing offset value") is transient and never resets the URL.
- The parked (foreground) retry uses `parked_retry_initial_ms` doubling to `parked_retry_max_ms`.
- Behind `restart_on_network_type_change`: a wifi <-> cellular switch or a reconnect restarts an in-flight attempt after a 2 s debounce, without backoff, unless its bytes moved in the last 4 s or it started after the change (it is already on the new route); runners asleep in their backoff are woken, runners between attempts are not.
- `ack_timeout_ms` is clamped to the server's own range (5 000 to 600 000 ms).
- Upload event log (slice 1B, merged in): `stalled` carries the watchdog phase (`phase`: `sending` or `awaiting_ack`) and its `limit_ms`, with `idle_ms` the measured quiet time; `attempt_failed` keeps the closed-set `error_code` (the upload error class) and adds `attempt_class` (transient, auth, conflict, hard, fatal) and `network_restart: true` when the attempt was aborted for a network change; `progress` offsets are server-confirmed bytes.

### Mobile and shared: upload telemetry (jits-oibe.2, upload reliability slice 1B)

The video upload path now records what happens to each byte attempt and sends it to the backend's `log_upload_events` RPC (jr_be slice 1A), so stalls, network flips and backgrounding can be seen per upload. Telemetry never touches the upload: every hook is synchronous, fire-and-forget and swallows its own errors. JS only, OTA-eligible.

**Added**
- `apps/mobile/lib/video/upload-event-log.ts`: the upload event log. Events `resumed`, `attempt_started`, `progress` (at most one per attempt per 30 s), `stalled`, `attempt_failed` (HTTP status and class code, never a message), `attempt_succeeded`, `parked`, plus `app_state_changed` and `network_changed` while an upload is open. Only for an upload whose `match_videos` row is already reserved (legacy jobs and pre-reservation steps record nothing). Buffered in memory and in AsyncStorage (`upload-events.buffer.v1`, at most 200, oldest dropped), sent in batches of at most 50 at 20 buffered, every 30 s while uploading, on background, foreground, reconnect and sign-in, and only under the athlete who recorded them. No answer, a 5xx or a 429 keeps the batch; a refused session (401 / 42501) keeps it for 3 flushes in all (the token may be mid-refresh); a backend without the RPC keeps it (bounded at 200) and waits 30 minutes; only a validation refusal (4xx such as 22023) drops it. A send times out at 15 s, and a flush still in flight after 30 s is given up on (watchdog) with its batch requeued, so a hung call never stops delivery. Runs are scoped by a token (the runner generation): a superseded runner's late drop, stall or progress never touches or ends the newer recording's run. The 30 s tick also forgets runs whose end was missed and stops once none is open. `uploadTransportChanged()` records `transport_switched` (no callers yet; for slice 4C background transfers). `detail` is always flat (snake_case keys of at most 32 chars, scalar values, strings cut to 128) and the short fields are cut to the server's limits.
- `packages/shared/src/api/match-video-upload.ts`: `logUploadEvents()` and the `UploadEventRecord` type (never throws, settles within `LOG_UPLOAD_EVENTS_TIMEOUT_MS` = 15 s via `.abortSignal()` plus a race; outcome `ok | missing | network | unauthorized | rejected`).
- PostHog `video_upload_started` (`trigger: start | resume | retry`) and `video_upload_stalled` (`attempt`), `packages/shared/src/analytics/events.ts`, spec `specs/posthog-analytics/spec.md` rows 25 and 26.
- Tests: `apps/mobile/__tests__/lib/video/upload-event-log.test.ts`, hook tests in `video-upload-manager.test.ts` and `video-upload-bootstrap.test.tsx`, `logUploadEvents` in `match-video-upload.test.ts`.

**Changed**
- `apps/mobile/lib/video/video-upload-manager.ts`, `upload-telemetry.ts`, `video-upload-bootstrap.tsx`: one-line hooks into the event log, each passing the runner generation as the run token (no change to retry, stall or park behaviour; the stall watchdog's telemetry is skipped for a superseded runner, its abort is not).
### Mobile: signup G·K Welcome layout W10 "One line" (epic jits-643p, bead jits-643p.9)

**Changed**
- `apps/mobile/components/onboarding/welcome-hero.tsx`: Welcome's body is the owner's pick W10 "One line" (2026-12-21, boards P-SU-GKWS-W10-L and -D): the appearance switch alone at the right of the top row, then the Wordmark hero (Bebas 72, `WELCOME_WORDMARK_MAX_FONT_SCALE` = 1), the title 7pt under it and the lead, centred between two flex spacers (14pt minimum each). `WELCOME_COPY.features` keeps the three titles verbatim and drops the sub-lines. With an invite the banner sits under the wordmark and the title 28pt under it.
- `apps/mobile/app/onboarding/welcome.tsx`: the ScrollView content grows to the viewport (`flexGrow: 1`) so the spacers can centre the body; the feature row renders at the top of the pinned bar, before Apple (or Google on Android). It is left out on the invite path (parity with the old body, which dropped its feature rows there; the bar stays short), and past a 1.4x system text scale it moves to the end of the scrolling body, so at accessibility sizes the bar keeps its pre-W10 height on a 667pt iPhone SE.
- Old flow untouched (PM4): Welcome is new-flow only; no `app/(auth)` or profile-setup file changed.
- Review fix: the invite path draws the smaller wordmark (`size="lg"`, Bebas 48, still capped at 1x) and the title 17.5pt under the banner (was 28), so it fits a 667pt iPhone SE at the default text size again (body 360pt against 364.5pt of room; it was 394.5pt and scrolled). The hero root carries `testID="welcome-body"`; the tests now assert the row is in the bar and not the body at 1x and 1.35x, in the body at 2x, and the invite wordmark size; two tests that could never fail are gone. COPY-DECK G-01 and spec section 5 note that W10 drops the feature sub-lines.

**Added**
- `apps/mobile/components/onboarding/welcome-features.tsx`: `WelcomeFeatures`, the quiet row of three (18pt lucide icon in `ink-2` over each title, Inter small, `ink-2`, centred, 14pt apart, static notes, not buttons), `WELCOME_FEATURE_MAX_FONT_SCALE` (1.3x, the header chip's cap), `WELCOME_FEATURES_IN_BAR_MAX_SCALE` (1.4x) and `welcomeFeaturesPlacement()` (`bar`, `body` or `none`). No `adjustsFontSizeToFit` (jits-643p.22).
- Tests: `apps/mobile/__tests__/app/onboarding-welcome.test.tsx` covers the W10 body order and spacers, the hero wordmark size, no sub-lines, the titles inside the pinned bar before the buttons, the reading order, no button roles in the row, the Android order, the caps (wordmark 1x, titles 1.3x, nothing shrinks to fit), the placement thresholds, the row moving into the body at 2x, and no row on the invite path at any text size.
- `specs/signup-gk/spec.md` row W and `tools/qa/signup-gk/RUNBOOK.md` (3.3 key copy, new W-01 to W-04, I-01) describe the layout.

### Mobile: gym Instagram is managers and admins only (epic jits-643p, bead jits-643p.9)

**Changed**
- `apps/mobile/lib/profile-setup/gym-instagram.ts`: only a gym's managers and platform admins set, change or clear an existing gym's Instagram handle (owner decision 2026-12-21: "Let not allow the first-member to set it. Unless that member is adding it as a brandnew gym. After that only managers of the gym or admin/founder on the platform."). For a plain member, `gymInstagramField` shows a stored handle read-only (helper "Already set for your gym. Only a gym manager can change it.") and hides the field when the gym has no handle or its handle is still being read; `planGymInstagramWrite` never returns a write for a non-manager. This reverses the old "a member may fill a blank handle" rule (jr_be-ahn.3); the backend `set_gym_instagram_handle` change ships separately in jr_be.
- Applies to Where you train (`app/onboarding/train.tsx`), the old setup wizard and Edit Profile (`components/profile-setup/setup-wizard.tsx` and `training-step.tsx`, both read the same helper; neither file is edited). The old-wizard behaviour change is an approved exception to PM4, like the jits-643p.18 one: the owner made the rule platform-wide, so the old screens follow it too. With the flag off the only change is that a member no longer gets an editable Gym Instagram field on an existing gym.
- Unchanged: both New gym sheets (`components/profile-setup/new-gym-sheet.tsx`, `components/onboarding/new-gym-sheet-gk.tsx`) keep their Instagram field, so the creator of a brand-new gym still sets its handle through `set_my_home_gym`.
- Web (`apps/web`) has no member-editable gym Instagram field, so nothing changed there.
- Doc comments in `lib/profile-setup/use-setup-submit.ts`, `lib/profile-setup/use-picked-gym-handle.ts` and `packages/shared/src/api/mutations.ts` (`setGymInstagramHandle`) describe the new rule. `specs/signup-gk/spec.md` (row 4, PM4 exception) and `tools/qa/signup-gk/RUNBOOK.md` (TR-04 rewritten, new TR-04b, TR-04c, TR-04d) updated.

**Added (tests)**
- `apps/mobile/__tests__/lib/profile-setup/validation.test.ts`: member with a handle (read-only, no write), member with none or an unknown handle (hidden, no write), a hand-built editable field for a non-manager still writes nothing, manager and admin set, change and clear, a manager of another gym is a member there.
- `apps/mobile/__tests__/app/onboarding-train.test.tsx`: the same cases through the real screen and Finish, plus a member creating a brand-new gym still sends its handle in `set_my_home_gym`.
- `apps/mobile/__tests__/lib/onboarding/use-finish-signup.test.tsx`, `__tests__/lib/profile-setup/use-setup-submit.test.ts`, `__tests__/components/profile-setup/picked-gym-handle.test.tsx` and `setup-steps.test.tsx` (old wizard parity): member cases now assert no field and no write; manager and admin cases cover set, change and clear, including Edit Profile.

### Mobile: signup G·K date of birth chip at callout size (epic jits-643p, bead jits-643p.19)

**Fixed**
- `apps/mobile/components/onboarding/dob-chip.tsx`: on iOS the About you chip drew "Select date" tiny, low and left inside its box. Cause: `adjustsFontSizeToFit` on a content-sized one-line Text. iOS fits the text again at draw time against the final rounded frame, and with callout's fixed 18pt line height a smaller font never gets shorter, so a sub-point shortfall fails every size and the text falls to the 4pt floor, under a baseline offset computed for 14pt. The chip no longer shrinks: it is callout (14pt) mono, centred, with one stable minimum width (`dobChipTextWidth`, 12 mono cells at the system text scale) for "Select date" and any short date. Its Dynamic Type cap drops from 2x to 1.6x (`DOB_CHIP_MAX_FONT_SCALE`), where the chip (185pt) still fits the 201pt value column on a 375pt phone.
- `apps/mobile/components/onboarding/dob-sheet.tsx`: the sheet's date label had the same risk (`adjustsFontSizeToFit` with the headline's fixed line height). It no longer shrinks; at large text it wraps after the month. The 1.6x cap stays.
- Tests: `apps/mobile/__tests__/app/onboarding-about.test.tsx` (chip text has no font-fit props, uses `text-callout` and `text-center`, has a minimum width that follows the text scale and the window, so the placeholder and a short date start from the same box, the 1.6x cap fits a 375pt phone) and `__tests__/components/onboarding/dob-sheet.test.tsx` (label has no font-fit props or line limit).
- Review fixes: the chip's cap and minimum width now follow the window width as well as the text scale (`dobChipFontScaleCap`: 1.6x where there is room, lower on narrow windows such as a 320pt iPhone SE, a mini with Display Zoom or an Android phone at a larger Display size, never under 1x), so the chip never spills left over the 112pt label. The 174pt the row spends beside the chip (`DOB_ROW_CHROME`) is derived from new exported layout constants: `STEP_SIDE_PADDING` (`components/onboarding/step-screen.tsx`) and `INSET_GROUP_EDGE`, `INSET_ROW_SIDE_PADDING`, `INSET_ROW_LABEL_WIDTH` (`components/ui/elo-system/inset-form-group.tsx`, which now applies them as styles in place of `px-4` and `w-32`, same values). The sheet's Done caps at 1.6x (`DOB_DONE_MAX_FONT_SCALE`), so at AX5 on a 375pt phone it no longer squeezes the label until "September" breaks mid-word, and the label holds a two-line minimum height whenever the longest date in the athlete's locale could wrap (`dobLabelMinHeight`), so the header keeps one height while the wheels spin. Tests cover the chip at 320 and 375pt, Done's cap and the label's reserved height; the old equal-width assertion is replaced by expected widths before and after a date.

### Mobile: signup G·K Your game, a missing gender answers the tap (epic jits-643p, bead jits-643p.9)

**Changed**
- `apps/mobile/app/onboarding/game.tsx`: Continue on Your game is never disabled now (owner decision 2026-12-18), only dimmed while the gender is missing, the weight is missing or out of range, or the Instagram handle is invalid. A tap saves nothing, shows every applicable error at once ("Pick one to continue" under Gender in a `GroupErrorLine`, with negative segment edges, and the weight range error), and moves focus to the first invalid control in screen order: Gender (keyboard dismissed, screen reader focus to the first segment, whose hint reads "Required. Pick one to continue"; the line is neither announced on iOS nor a live region on Android, as on Agreement), else Weight, else Instagram. The gender error clears once a gender is picked. An invalid Instagram handle used to disable Continue; it now follows the same pattern (its error already shows while typing; the tap focuses the field).
- `apps/mobile/components/onboarding/weight-field.tsx`: no longer focuses itself on `errorAttempt`; it takes `inputRef` and the screen moves focus to the first invalid field.
- `apps/mobile/components/ui/elo-system/segmented-control.tsx`: optional `accessibilityHint` (read on every segment) and `firstOptionRef` (the first segment, a screen reader focus target).
- `specs/signup-gk/spec.md` row 3 and `tools/qa/signup-gk/RUNBOOK.md` GA-02b and GA-04 describe the new behaviour.

**Added (tests)**
- `apps/mobile/__tests__/app/onboarding-game.test.tsx`: gender missing alone, gender and weight both missing (both errors, focus to gender, then to weight once a gender is picked), the error clearing on a pick, focus and hint on iOS and Android with no iOS announcement and no Android live region, the Instagram tap focusing its field, and no save while invalid. `__tests__/components/ui/elo-system/signup-kit.test.tsx`: the SegmentedControl hint and first-segment ref.

### Mobile: signup G·K New gym sheet with the keyboard up (epic jits-643p, bead jits-643p.9)

**Changed**
- Where you train's New gym sheet is laid out for the keyboard (owner sim QA): the preview cards ("already listed", "Join them?" and at most 3 "Did you mean?" rows, server order) sit right under Gym name, so matches show above the keyboard while typing; "Use {name}" is pinned in the step screens' bar (`PinnedCtaBar`, riding the keyboard on iOS and Android with the Android lift fix) and the rest of the form scrolls, Cancel included; while "Join them?" shows the bar steps aside as before and a keyboard-high spacer keeps the scroll above the keyboard. Return keys: Gym name's Next opens the City search when City is empty (else goes straight to Gym Instagram), a City picked from there moves on to Gym Instagram once the City search is gone, and Gym Instagram's Done dismisses the keyboard; Gym Instagram scrolls into view when it takes focus and again when the keyboard shrinks the form while it has focus. City closed without a pick, or opened again by hand before that move lands, ends the chain; the iOS dismiss fallback timer is cleared once the overlay's onDismiss arrives. "Use this", "Join them" and "Use {name}" dismiss the keyboard. Copy, validation, the city prefill and every rule are unchanged. New: `apps/mobile/components/onboarding/new-gym-sheet-gk.tsx`, `apps/mobile/lib/onboarding/use-new-gym-keyboard-flow.ts`; `components/onboarding/new-gym-pane.tsx` draws it.
- `apps/mobile/lib/profile-setup/use-new-gym-sheet.ts` (new): the New gym sheet's state and rules, moved out of `components/profile-setup/new-gym-sheet.tsx` so both layouts share them; the old setup step's sheet renders exactly as before. `components/profile-setup/instagram-field.tsx` takes optional `inputRef` and `inputProps` (return key, submit, focus, blur); unset keeps today's field.

**Added (tests)**
- `apps/mobile/__tests__/components/onboarding/new-gym-sheet-gk.test.tsx`: card placement and order, the 3-row cap, the pinned bar (and its lift on both platforms), the Join them state, Use this, the return-key chain (City filled or empty, iOS and Android, closed without a pick and a tapped City on both platforms, a manual reopen that ends the chain, the iOS dismiss fallback with fake timers and its clearing on onDismiss) and the scroll into view (on focus, and when the keyboard shrinks the form while Gym Instagram has focus).

### Mobile: signup G·K date of birth sheet, what you see is what you save (epic jits-643p, beads jits-643p.19, jits-643p.16, jits-643p.12)

**Changed**
- `apps/mobile/components/onboarding/dob-sheet.tsx`: the iOS date of birth sheet no longer lags. Above the wheels it shows the date the wheels last reported as large mono text in the phone's locale ("March 14, 1994", `formatDobLong` in `apps/mobile/lib/onboarding/dob.ts`; Dynamic Type capped at `DOB_LABEL_MAX_FONT_SCALE` 1.6, shrinks to fit; VoiceOver reads each new date once, queued). Done is never grey and never waits: it commits exactly the label's date and closes at once, so Done tapped while a wheel still coasts saves what the label showed. Until the wheels report a date, a first open or a clamped under-18 date reads "Select date" and Done saves nothing (the chip's rule is unchanged); a later open shows the held date. The picker is still fed only the date the sheet opened with. Android is unchanged. The owner found the old waits (Done grey at least 0.7 s after the lift plus a 250 to 400 ms quiet window, stretched to 2 s and then 5 s for a stale or still-spinning wheel) laggy on the simulator, and three review rounds of timer guesses still left an off-by-one, because iOS reports only `sender.date` on ValueChanged and JS cannot see a turning wheel.
- New `apps/mobile/lib/onboarding/use-dob-draft.ts` holds the sheet's draft (the opening `value`, the newest report, the label).
- Tests: `__tests__/components/onboarding/dob-sheet.test.tsx` rewritten (label follows each report, Done commits the label's date synchronously with no timer, mid-spin Done saves the label, first open saves nothing, reopen shows the committed date, announcements); `__tests__/app/onboarding-about.test.tsx` replaces the timer cases (a spin then Done never saves an empty value or the cutoff, clamped date, reopen); `formatDobLong` in `__tests__/lib/onboarding/about-profile.test.ts`. Runbook AB-05, AB-05b and AB-05c now check the label against the wheels at rest, Done mid-spin saving the label, and no wait; AB-05d is gone.

**Fixed**
- Review fix (S1) on jits-643p.19: a wheel coming to rest while the sheet slides out no longer changes the label or makes VoiceOver announce a date that was never saved. `useDobDraft` (`apps/mobile/lib/onboarding/use-dob-draft.ts`) ignores reports while the sheet is closing or closed: `markClosing`, called by Done and by every close path in `apps/mobile/components/onboarding/dob-sheet.tsx` (backdrop, Android back, accessibility escape), stops listening at once, and the next open listens again. New `__tests__/components/onboarding/dob-sheet-slide-out.test.tsx` uses a Modal mock that keeps the wheels mounted while hidden, as iOS does. N3: `__tests__/lib/onboarding/about-profile.test.ts` checks that `formatDobLong` and `toYmd` agree on the calendar day for a local-midnight date.

**Removed**
- `apps/mobile/lib/onboarding/use-dob-settle.ts` and `__tests__/lib/onboarding/use-dob-settle.test.ts`: the settle waits, timers, touch counters, the late commit after Done, `DOB_SETTLE_QUIET_MS`, `DOB_SETTLE_MAX_MS`, `DOB_SETTLE_HARD_MS`, `DOB_SETTLE_MIN_SPIN_MS` and `DOB_NOT_SAVED_ANNOUNCEMENT`. The sheet's wheels lose their touch handlers and `pointerEvents` gating, and Done its `busy` state.

### Mobile: signup G·K DOB off-by-one and claim sign-out toast (epic jits-643p, beads jits-643p.19, jits-643p.18)

**Fixed**
- (Superseded before release by the redesign above.) `apps/mobile/lib/onboarding/use-dob-settle.ts`: the date of birth sheet no longer saves the year before the one the wheel rests on after a hard fling with Done tapped mid-spin. iOS can report a fling's rest a row short and the final row a moment later; the commit came one quiet window after the first report and every later report was dropped. A report that arrives after the commit, while the picker is still mounted (the sheet's slide-out included), now commits again through the same `onDone`, so the chip ends on the date the wheels rest on; a close without Done or the next open stops it. `DOB_SETTLE_QUIET_MS` goes from 250 to 400 ms so the final row usually lands before the first commit. Tests in `__tests__/components/onboarding/dob-sheet.test.tsx`, `__tests__/lib/onboarding/use-dob-settle.test.ts` and `__tests__/app/onboarding-about.test.tsx`; runbook AB-05 gains the off-by-one check (jits-643p.19).
- (Superseded before release by the redesign above.) Review fixes on jits-643p.19: a stray touch while the sheet slides out is never saved by the late commit. `apps/mobile/components/onboarding/dob-sheet.tsx` makes the closing wheels inert (`pointerEvents="none"` while `settling` or not `visible`), and `useDobSettle`'s touch start ends the late commit (`committed` cleared), so only a report with no new touch since the commit corrects the chip. Tests: "a touch after Done is not committed" and "the closing sheet's wheels take no touch" in `__tests__/components/onboarding/dob-sheet.test.tsx` (a local Modal mock keeps the content mounted while it slides out), and "a touch after the commit stops the correction" in `__tests__/lib/onboarding/use-dob-settle.test.ts`. Runbook AB-05d: Reduce Motion on, 20 flings each followed at once by Done, the chip must match the wheel every time.
- `apps/mobile/lib/dashboard/use-dashboard-summary.ts`: no "Could not load dashboard" toast after a sign-out. Home stays mounted under the invite claim during "Not you?"; its athlete id goes undefined and the read without a session fails. A read with no athlete id never toasts now (a read started while signed in is already dropped on sign-out), and a later sign-in never replays that error; a signed-in athlete's failed read still toasts. New `__tests__/lib/dashboard/use-dashboard-summary.test.ts` (jits-643p.18). This fix does not depend on `signup_gk`: it is a documented exception to PM4 (new flow only, old paths unchanged), because with the flag off the only change is that the spurious toast after a sign-out no longer appears; every signed-in behaviour of Home is unchanged.

### Mobile: signup G·K sign-out landing and DOB fling fixes (epic jits-643p, beads jits-643p.17, jits-643p.16)

**Fixed**
- In-app sign-out with `signup_gk` on no longer sticks on an empty Home ("Could not load dashboard"). The landing was `"/"`, which expo-router resolves to the Home tab (`app/(app)/(tabs)/(home)/index.tsx`) from inside `(app)` (route sorting prefers the current groups), not the launch gate, and Home's own guard then replaced to `"/"` again. `signedOutHref()` / `knownSignedOutHref()` (`apps/mobile/lib/onboarding/signup-flow-flag.ts`) now return `/onboarding/welcome` when the flag is known on (`/login` otherwise, unchanged); this covers Profile sign-out and an expired session (`useRequireAthlete`), Settings sign-out, both account deletion paths and Forgot password's back. Agreement's Sign out (`components/onboarding/agreement-sign-out.tsx`) never uses `"/"` either. The invite claim's "Not you?" (`app/(app)/invite/claim.tsx`) calls `knownSignedOutHref()` before signing out and avoids `"/"` only when the flag is known on; otherwise it runs the pre-G·K `router.replace("/")` unchanged. New `__tests__/app/signed-out-landing-router.test.tsx` runs every caller on the real router (`renderRouter`) from inside the tabs, with the flag known on and off (jits-643p.17).
- `apps/mobile/lib/onboarding/use-dob-settle.ts`: Done never commits a date the athlete did not see settle. When the 2 s cap fires while a touched wheel has reported nothing since its touch (or the touch count says one still spins), Done keeps waiting for the settle, up to `DOB_SETTLE_HARD_MS` (5 s) after the lift. With nothing reported by then, a first open (the chip has no date, new `hasDate` prop on `DobSheet`) saves nothing and keeps the sheet open with Done enabled again; a later open closes and keeps the held date. Done's `touched` now means the wheels reported a change this open, never a bare touch, so the 18-year cutoff the sheet opens on is never saved as the athlete's pick (jits-643p.16). Tests in `__tests__/components/onboarding/dob-sheet.test.tsx` and `__tests__/app/onboarding-about.test.tsx`; runbook AB-05 and AB-05c and spec 6.2 updated.
- Review fixes on jits-643p.17: the invite claim's "Not you?" (`app/(app)/invite/claim.tsx`) with `signup_gk` off or unknown runs exactly its pre-G·K `router.replace("/")` again, and the landing is left to the existing guards as before; only a known-on flag sends it to Welcome (PM4, review S1). One sign-out from Settings, Delete account or the claim mounts Welcome once: new `apps/mobile/lib/auth/signed-out-landing.ts` (`replaceToSignedOutLanding`, `signedOutLandingMark`) skips a second Welcome replace for the same sign-out (the tab guard's and the screen's), never a Login replace (review N1), and `useOnboardingGuard` (`lib/onboarding/use-onboarding-guard.ts`) does not track `onboarding_step_viewed` again for a step that replaces the same step within `STEP_VIEW_DEDUPE_MS` (2 s). The router test now renders the real claim screen and counts Welcome mounts; new `__tests__/lib/auth/signed-out-landing.test.ts`; spec 6.2 rows, the claim sentence and the rollback paragraph updated (review N2, N3).
- The invite claim's "Not you?" (`app/(app)/invite/claim.tsx`) now decides its landing synchronously before signing out (`knownSignedOutHref()`, as `useRequireAthlete` does): Welcome through the signed-out landing latch only when `signup_gk` is known on, else exactly the pre-G·K `await signOut(); router.replace("/")` with no extra await, so a slow cache read never holds it; where that lands is up to the existing guards, as before signup G·K. Spec 6.2, the claim comment and the router test's wording no longer promise that flag-off "Not you?" ends on `/signup` (the router test's outcome relies on its auth mock notifying synchronously). New claim tests cover a never-primed cache and an unknown flag with a slow cache read.
- Review fixes on jits-643p.16: a stored date of birth past the 18-year cutoff (clamped on open) now opens the sheet as a first open (`components/onboarding/dob-chip.tsx`, review S2). `use-dob-settle.ts` resets its touch count when a wait is abandoned or the hard cap commits, and when a new touch starts more than `DOB_SETTLE_HARD_MS` after the last lift, so a tap that moved nothing no longer makes every later Done wait 5 s (review S3); an abandoned first open announces "Date not saved. Pick your date of birth, then tap Done." to VoiceOver (`DOB_NOT_SAVED_ANNOUNCEMENT`, review N4). New `__tests__/lib/onboarding/use-dob-settle.test.ts`.

### Mobile: signup G·K last QA fixes (epic jits-643p, beads jits-643p.9, jits-643p.13, jits-643p.14, jits-643p.15)

**Added**
- `apps/mobile/components/onboarding/onboarding-title.tsx` (new): `OnboardingTitle`, the one title of every signup screen (Welcome, Email, Agreement, About you, Your game, Where you train, You're in) and Reset password, capped at 2x Dynamic Type (`ONBOARDING_TITLE_MAX_FONT_SCALE`) so headings wrap at word boundaries at the largest text sizes; identical at the default size. `__tests__/components/onboarding/onboarding-title-guard.test.ts` fails if a signup screen writes `text-headline-2xl` outside it (jits-643p.15).
- `apps/mobile/lib/onboarding/signup-flow-flag.ts`: `signedOutHref()` and `knownSignedOutHref()`, where an in-app sign-out lands: `"/"` (the launch gate, Welcome) only when `signup_gk` is known on (the `EXPO_PUBLIC_SIGNUP_GK` override, else this run's resolution, else the cache), `"/login"` in every other case (off, unknown, an empty or slow cache, an override of false); never a network call (jits-643p.9). `primeSignupFlagCache()`, called once from `app/_layout.tsx` at module load, reads the cache into memory fire and forget (never awaited, never delays launch, skipped under an override); once it settles `knownSignedOutHref()` answers from it synchronously, so an active athlete (whose launch never resolves the flag) signs out with no storage read. Before it settles the one cache read capped at 500 ms still decides. The override and this run's resolution always win over the primed value (review S1).
- `apps/mobile/components/ui/search-select.tsx`, `components/profile-setup/city-autocomplete.tsx`: optional `triggerMaxFontSizeMultiplier` (default unchanged, no cap) for the closed field's text.

**Changed**
- `apps/mobile/components/onboarding/starting-number.tsx`: the You're in 1500 never wraps or breaks: one line, capped at 1.3x Dynamic Type, shrinking to fit on narrow phones; its accessibility label is unchanged (jits-643p.14).
- Largest text sizes (jits-643p.15): Welcome's "Already have an account? Sign in" wraps inside a row that grows from 44pt (capped at 2x) instead of running off the screen (`components/onboarding/welcome-actions.tsx`); Agreement's Sign out stays on one line at the step bar's 1.3x cap (`components/onboarding/agreement-sign-out.tsx`); inset row labels cap at 2x (`components/ui/elo-system/inset-form-group.tsx`, `INSET_ROW_LABEL_MAX_FONT_SCALE`); the date of birth chip grows with its text, caps at 2x and shrinks to fit one line (`components/onboarding/dob-chip.tsx`); Where you train's City field caps at 2x so its 42pt row never clips the city (`components/onboarding/train-city-group.tsx`).
- Signing out from inside the app lands on Welcome (through the launch gate, `/`) only when `signup_gk` is known on (owner decision); with it off, unknown or uncached it lands on Login exactly as before (PM4: same route, no Loading frame, never the invite signup with a pending invite): `useRequireAthlete` (Profile sign-out, an expired session; synchronous when the answer needs no I/O, which after the app-start prime settles covers every case including an active athlete; only before that, one bounded cache read, cancelled by an unmount or a returning user), Settings sign-out and account deletion (`app/(app)/settings/index.tsx`, `app/(app)/settings/delete-account.tsx`; the cache read runs alongside the sign-out or delete, so it adds no wait). The old signup files are untouched (jits-643p.9). Tests: `__tests__/hooks/use-require-athlete-landing.test.ts` and `__tests__/screens/settings-sign-out-landing.test.tsx` (new), flag cases in `settings-delete-account.test.tsx` and `signup-flow-flag.test.ts`; `use-require-auth.test.ts`, `settings-delete-account.test.tsx` and `settings-practice-row.test.tsx` assert `/login` again.
- `apps/mobile/lib/onboarding/use-dob-settle.ts`: Done with every touched wheel settled no longer commits at once when the finger lifted under 700 ms ago; it waits for the quiet window once the lift is 700 ms old (any change before then leaves it to the 2 s cap), as the wait path already did (jits-643p.9).
- `apps/mobile/lib/invites/use-invite-attribution.ts`: `onAttributed` and `onSettled` receive the user id the call was made for (invite setup ignores it, unchanged); `lib/onboarding/use-invite-onboarding.ts` drops a reply for a user who is no longer signed in, so a slow attribution for the last account never starts a lookup or ends the wait for the next one (jits-643p.9).
- `tools/qa/signup-gk/RUNBOOK.md`, `specs/signup-gk/spec.md`: TH-06 expects Light or Dark to Auto to always run the dip (the phone cannot be read under an override), with no visible flash on a light phone; RP-07 expects the other signed-in account to stay signed in with "Back to Home" and be signed out only on "Send a new link" (documented decision in spec 5.3: the expired-link error carries no account); E-04 notes the confirmation link opening `localhost` as pre-existing and out of scope; spec 6.2 lists the in-app signed-out routes (`/login` with the flag off, `/` with it known on), how `signedOutHref()` decides (including the app-start prime) and the accepted rollback behaviour (a stale "on" cache after a revert sends at most one sign-out through the launch gate, which refreshes and heals); the About you table is one table again (AB-04 back between AB-03 and AB-05).

**Fixed**
- `apps/mobile/app/(auth)/forgot-password.tsx`: the back chevron works with no history (a cold link, a cleared stack): it replaces to Login, or to the launch gate (Welcome) only when `signup_gk` is known on; computed on mount, Login until then (jits-643p.13, jits-643p.9).
- `apps/mobile/lib/invites/use-invite-attribution.ts`: the wrong-code redirect to `/invite-code` no longer navigates once the hook's user changed or it unmounted while the invite was being cleared (the invite is still cleared); invite setup is otherwise unchanged (review N1, jits-643p.9).
- `apps/mobile/lib/invites/use-invite-attribution.ts`: the wrong-code redirect's hold is keyed by user and released when the redirect is abandoned, so an abandoned redirect never stops the next user's (or the same user's later) `onAttributed` (review N-b, jits-643p.9).
- `apps/mobile/lib/onboarding/use-dob-settle.ts`, `components/onboarding/dob-sheet.tsx`: closing the date of birth sheet (backdrop, Android back, accessibility escape) cancels a pending Done synchronously through the new `cancel()`, so a quiet window or the cap can never commit a date after the close (review N2, jits-643p.9).
- `apps/mobile/__tests__/components/onboarding/onboarding-title-guard.test.ts`: the guard scans subfolders of `app/onboarding` and `components/onboarding` too (review N3, jits-643p.9).

### Mobile: signup G·K S10 QA fixes (epic jits-643p, beads jits-643p.9, jits-643p.12)

**Added**
- `apps/mobile/lib/onboarding/use-dob-settle.ts` (new): the date of birth sheet's settle logic. On iOS, Done tapped while a wheel still spins waits for the wheel to settle (Done greys, `busy`) and commits the settled date (250 ms quiet window, 2 s cap from the finger lift); a touch on the wheels marks the value chosen at once, so the chip is never left empty after the wheel moved (jits-643p.12). Each touch counts as one wheel set turning and each reported change as one wheel at rest, so with two wheels flung together (month, then year) the first settle does not count as settled: Done commits only once every touched wheel has reported (then the quiet window), or at the 2 s cap (jits-643p.9).
- `packages/shared/src/analytics/events.ts`: `SignupFlowSource` (`SignupFlagSource` plus `"latch"`); `signup_flow_resolved` sends `source: "latch"` when the latch kept an old-flow signup on the old flow against the flag (`apps/mobile/lib/onboarding/signup-flow.ts`).
- `apps/mobile/app/onboarding/train.tsx`: "Add your city to finish." under City when a gym or Free agent is chosen and City is empty.
- `tools/qa/signup-gk/RUNBOOK.md`: cases AB-05 (date settle, including a slow drag longer than 2 s then a quick Done, and two wheels flung together), GA-02b (Your game tap), R-03b (Agreement after Back), TR-03b (city fill and hint); section 9a, cleanup before any OTA (move `apps/mobile/.env.local` aside).

**Changed**
- `apps/mobile/app/onboarding/game.tsx`, `components/onboarding/weight-field.tsx`, `components/onboarding/step-screen.tsx`: Continue stays tappable (dimmed) while the weight is missing or out of range, even with the gender missing too; a tap shows the range error and focuses the field (`errorAttempt`). The check still runs on the unrounded lbs value (50 to 400). Once the weight is valid, a missing gender or invalid Instagram disables it. `StepScreen`'s `cta` gains `dimmed`.
- `apps/mobile/app/onboarding/agreement.tsx`, `lib/onboarding/use-agreement-accept.ts`: back on Agreement with an acceptance for the current versions on file, both boxes start ticked and Agree goes on to the resolver without the record RPC, the push hold or a second `signup_consent_accepted`. Swipe back stays blocked.
- `apps/mobile/components/onboarding/train-gym-group.tsx`: a gym chosen while City is empty fills City from the gym's city, for both a listed gym (Search gyms, or a listed match the New gym sheet offers) and an unlisted gym added from the sheet. A City the athlete already typed or picked is never overwritten by a gym's city.
- `apps/mobile/lib/onboarding/use-onboarding-guard.ts`, `lib/onboarding/use-invite-onboarding.ts`: invite attribution starts only after the legal acceptance is recorded (About you, Your game, Where you train or You're in pass their guard; never Welcome, Email or Agreement), still once per flow. `INVITER_GYM_ATTRIBUTION_CAP_MS` now counts from the flow being ready on Where you train; the context exposes `flowReady`. A signed-in user leaving (sign-out, or another account on the same provider) resets `flowReady` during render, so attribution never starts for the next user on the previous user's guard pass; a first sign-in (no user, then one) keeps it.
- `apps/mobile/lib/theme/use-theme.ts`: `setPreference` resolves `true` on a real change and `false` for a no-op; `theme-switch.tsx` and `account-section.tsx` track `theme_changed` only when it changed (a quick repeat tap sends one event).
- `apps/mobile/lib/invites/use-invite-attribution.ts`: the catch comment (the wrapper returns a Result and does not throw).
- `tools/qa/signup-gk/RUNBOOK.md`: the owner phone pass runs before the prod flag goes on, on a build with `EXPO_PUBLIC_SIGNUP_GK=true`; no staging environment exists, so the backend (production with the override on that build only and every throwaway account retired, or the local stack) is an owner decision. The S1 worktree's `config.toml` project id and ports are a local, never-committed setup step. Cross-references to 4.9 and 4.10 fixed; GA-04 expects the shared Instagram rule's copy; I-02, I-04 and I-06 follow the new attribution timing and claim order.
- `specs/signup-gk/spec.md`: section 5 rows 1 to 4, 5.2, 6.5 step 3 and section 10 updated for the above.

**Added (tests)**
- `dob-sheet.test.tsx` (settle cases, two wheels flung together), `onboarding-game.test.tsx` (tap with missing or out-of-range weight, 49.96 lbs), `onboarding-agreement.test.tsx` (after Back), `onboarding-train.test.tsx` (hint, city fill from the sheet, a listed gym fills an empty City, a typed City stays for a listed or an unlisted gym), `onboarding-guard.test.tsx` (Agreement never attributes, About you does), `use-invite-onboarding.test.tsx` (cap counts from flow ready, a user change or sign-out resets `flowReady`), `signup-flow.test.ts` (latch source), `theme-switch.test.tsx` (quick repeat tap).

### Mobile: signup G·K S10 review follow-ups (epic jits-643p, bead jits-643p.9)

**Changed**
- `apps/mobile/components/ui/elo-system/theme-switch.tsx` and `apps/mobile/components/profile/account-section.tsx`: `theme_changed` is tracked once the choice is saved (after `setPreference` resolves), not on the tap. `ThemeSwitch`'s `surface` prop is now required (Welcome passes `welcome`); the ThemeSwitch README, `design/system/project/Components.md` and `DESIGN.md` say so.
- `apps/mobile/lib/onboarding/use-invite-onboarding.ts`: `INVITER_GYM_ATTRIBUTION_CAP_MS` (10 s). Where you train waits at most 10 s, from the first render with the invite loaded and pending, for attribution to start the inviter lookup; past that it shows the standard step. Once the lookup starts, the 3 s wait is unchanged.
- `apps/mobile/lib/invites/use-invite-attribution.ts`: a rejected `recordInviteAttribution` call still fires `onSettled` (so Where you train shows the standard step at once), and is now reported with `captureException` instead of being rethrown as an unhandled rejection.
- `packages/shared/src/api/athlete-profile.ts`: `updateMyAthleteProfile` with no profile fields to write does no UPDATE and reads the guard row back.
- `apps/mobile/lib/onboarding/use-step-save.ts`: the activation fallback uses the resolver's `isPendingStatus`, so a missing or null status counts as pending.
- `apps/mobile/lib/theme/theme-preference.ts`: the `lifting` comment covers the case with no appearance event (the phone already matches the lifted override).
- `specs/signup-gk/spec.md` PM10: Finish re-arms the push hold, so the 4-day cap restarts at Finish.

**Added**
- Tests: `apps/mobile/__tests__/lib/onboarding/settle-within.test.ts` (new), `apps/mobile/__tests__/lib/invites/use-invite-attribution.test.tsx` (new), the attribution cap and rejected-call cases in `use-invite-onboarding.test.tsx`, Dark to Auto on a dark phone and the save-then-track cases in `theme-switch.test.tsx`, the reset password router's S1 failure plus Back case and hold-released assertions on Send a new link, the missing-status activation case in `use-step-save.test.tsx`, and the empty-payload case in `athlete-profile.test.ts`.

### Mobile: signup G·K S9 invite path (epic jits-643p, bead jits-643p.8)

**Added**
- `apps/mobile/lib/onboarding/use-invite-onboarding.ts` (new): `InviteOnboardingProvider`, mounted once on the `/onboarding` stack (`app/onboarding/_layout.tsx`), records the invite attribution with `useInviteAttribution` exactly as `app/invite-setup.tsx` does (once per user and invite for the whole flow, the push hold, the wrong-code return to code entry), starting only once a step passes the guard (`markFlowReady`, called by `useOnboardingGuard`), so a run sent back to the old flow never counts a code twice. With an invite pending it then reads the inviter's gym (`get_my_inviter_gym`). `useTrainInviterGym()` gives Where you train that gym, waiting at most `INVITER_GYM_WAIT_MS` and deciding once.
- `apps/mobile/components/onboarding/invite-banner-plate.tsx` (new): the challenge banner (board GK-L-09 state 1), "Your training partner challenged you. Create your account to accept.", on Welcome (in place of the feature rows), Email, Agreement, About you, Your game and Where you train while an invite is pending (`StepScreen` `invite` prop for About you and Your game).
- `apps/mobile/components/onboarding/invite-gym-group.tsx` (new): Where you train's invite rows (GK-L-09 state 2): "Join {inviter} at {gym}" preselected, "Free agent (no gym)", "Pick a different gym" (opens the standard step with the gym search open and the city filled). The subtitle reads "If you pick a gym, your city comes from it."; there is no City row and no Gym Instagram field on these rows.

**Changed**
- `apps/mobile/lib/onboarding/use-finish-signup.ts`: `cityOptional` option, so the invite rows' free agent finishes with no city (left unset, as the old invite setup did). The gym is still written only by Finish's one `set_my_home_gym` call, so an invitee never has a gym or free agent before Your game.
- `apps/mobile/app/(app)/invite/claim.tsx` and `lib/invites/launch-route.ts` (`claimSetupRoute`): the claim runner's not-active (`setup`) step goes to the new flow while `signup_gk` is on (Welcome signed out, the `/onboarding` resolver signed in, whose guard still applies the latch), and to `/invite-setup` as before while it is off or unresolved. `app/invite-setup.tsx` is untouched (spec PM4): every route a signed-out invitee takes (`/c/<token>`, the challenge code, Login, the launch gate, the claim) reaches Welcome before it, with the flag on.
- `apps/mobile/lib/onboarding/use-invite-onboarding.ts`: Where you train's 3 s wait for the inviter's gym starts only once the lookup has started (a slow attribution on a relaunch straight onto the step no longer eats it); an attribution that ends without starting the lookup (a wrong or throttled code, a failed call) decides the standard step at once. `useInviteAttribution` gains an optional `onSettled` callback for this (no change for the old invite setup, which does not pass it).
- `apps/mobile/components/onboarding/gym-choice-row.tsx`: optional `trailing` glyph and `minHeight` (52, 56 or 62); the invite Free agent row is 56 pt per board GK-L-09 (Join 62, Pick a different gym 52).

### Mobile: signup G·K int review fixes (epic jits-643p)

**Fixed**
- `apps/mobile/app/onboarding/agreement.tsx`: step 1 blocks swipe back (`gestureEnabled: false`) and holds Android back, as You're in does. After an email signup the stack is Welcome then Agreement, so Back showed the stale signed-out Welcome to a signed-in athlete (spec PM15). Sign out stays the way out.
- `apps/mobile/app/onboarding/train.tsx`: Back is `router.dismissTo` Your game, like About you and Your game.
- `apps/mobile/app/(auth)/login.tsx`: `MAX_EMAIL_LENGTH` and `loginEmailPrefill` sit above the LoginScreen JSDoc, so the comment documents LoginScreen again.

### Mobile: signup G·K S5 integration (epic jits-643p)

**Changed**
- `apps/mobile/components/onboarding/onboarding-loading.tsx` (new): `OnboardingLoading` moved out of `onboarding-placeholder.tsx`; the resolver and every step screen import it from here.
- `apps/mobile/app/(auth)/login.tsx`: S5's `email` prefill sits on S8's login, which redirects a signed-in user only through `useSignedInRedirect()`.

**Removed**
- `apps/mobile/components/onboarding/onboarding-placeholder.tsx` and its `OnboardingPlaceholder`: every step screen (S5 to S7) is real now.

### Mobile: signup G·K review follow-ups (epic jits-643p)

**Added**
- `GroupErrorLine` `liveRegion` prop (default true): false drops the Android assertive live region.

**Fixed**
- `InsetFormRow`: `a11y` (`"control"` or `"value"`) is now a required prop and is never inferred. The old `type === Text` check failed on a device (NativeWind's JSX interop wraps Text and every core component), so plain value rows read only the label. New suite `__tests__/components/ui/elo-system/inset-form-row-interop.test.tsx` runs both modes with the interop wrapper active.
- `signup-flow-flag.ts`: the cached-off launch's background refresh shares the one in-flight resolution (no duplicate `get_public_flags` calls on repeated launches or effect runs), and a late reply from an older run can no longer overwrite a newer run's cache write (the run sequence is monotonic, never reset). A cache read that never settles counts as no cache after 500 ms (`SIGNUP_GK_CACHE_READ_TIMEOUT_MS`), and cache writes are fire and forget, so a stuck AsyncStorage never hangs the launch or the shared resolution.
- `ThemeDip`: the swap decides whether the new scheme is predictable before applying it. Choosing Auto from Light or Dark is not: on a device `Appearance.setColorScheme` is async and the OS keeps reporting the old override until the appearance event, so the veil keeps the old theme's `void` and takes the new one when the new theme renders. `theme-preference.ts` treats a lifted override as still in effect until the phone's scheme is noted, so `predictScheme` never reads or caches the OS meanwhile.
- `ConsentBlock`: the error line passes `liveRegion={false}`, so TalkBack does not read "Tick both boxes to continue" on top of the focused box's hint.
- Docs: the no-dip case is Auto to Light or Dark when the phone already shows that appearance; choosing Auto from an override always dips (DESIGN.md and Motion.md rows kept identical, ThemeSwitch card). InsetFormGroup, GroupErrorLine and ConsentBlock cards updated.

### Mobile: signup G·K About you and Your game (epic jits-643p, S6 jits-643p.5; behind the `signup_gk` flag)

**Added**
- `apps/mobile/app/onboarding/about.tsx`: About you, 2 of 4 (boards GK-04, GK-05). First name, Last name and Date of birth in one inset group (names prefill from Google metadata as the old wizard does), "You must be at least 18 to compete." (shared `isAtLeastMinAge`, an under-18 stored date shows it as the error line), the square avatar: a Google signup sees its account photo with "From your Google account", Change photo and Remove; Apple, email, or a Google signup whose photo never arrived get initials that follow the typed name, Add photo and "Optional. Athletes see it in the Arena and on rankings." Continue never waits on the photo. Saves first_name, last_name, display_name (derived as the old wizard does) and date_of_birth. Back goes to Agreement (`router.dismissTo`).
- `apps/mobile/app/onboarding/game.tsx`: Your game, 3 of 4 (board GK-06). Gender (Male / Female segmented, "Used for competition brackets."), Weight with a lbs / kg toggle (owner decision 2026-12-18: storage stays pounds; switching shows the same weight converted, kg entries save their pounds at 0.1; validated 50 to 400 lbs or 22.7 to 181.4 kg, the error shows once the field is left), "Used for weight class matching.", "Instagram (optional)" via the existing field. No autofocus; the display unit is not remembered (lbs each time). Saves gender, current_weight (lbs) and instagram_handle. Back goes to About you.
- `packages/shared/src/api/athlete-profile.ts` (new, export `@jits/shared/api/athlete-profile`): `updateMyAthleteProfile(supabase, athleteId, fields)`, a typed update of the signup profile columns only (never `status`, `primary_gym_id` or `free_agent`) returning the fresh guard row.
- `apps/mobile/lib/onboarding/use-step-save.ts` (new): `useStepSave()`, the generic step save (one write, then `refreshAthlete(row)` so the next step's guard sees it, inline error copy, no double write on a double tap).
- `apps/mobile/lib/onboarding/weight-units.ts`, `about-profile.ts`, `dob.ts` (new): the pure lbs / kg conversion, About you's rules (SSO name prefill, display_name, the photo's source) and the date chip's rules (mirroring the old picker's cutoff and no-default-commit behaviour).
- `apps/mobile/components/onboarding/step-screen.tsx`, `about-fields.tsx`, `dob-chip.tsx`, `dob-sheet.tsx`, `inset-text-input.tsx`, `weight-field.tsx` (new): the counted-step frame (StepBar, scroll, pinned Continue with the save error line), the About you form, the 36 pt date chip in a 44 pt target with its iOS sheet (Android: the system dialog), and the weight field.
- Tests: `__tests__/app/onboarding-about.test.tsx`, `__tests__/app/onboarding-game.test.tsx`, `__tests__/lib/onboarding/use-step-save.test.tsx`, `weight-units.test.ts`, `about-profile.test.ts`, `packages/shared/src/api/athlete-profile.test.ts`; `__tests__/app/onboarding-guard.test.tsx` now mocks the window insets the pinned bar reads.

**Fixed** (independent review of S6)
- `packages/shared/src/api/athlete-profile.ts`: the column allowlist is enforced at runtime (`ATHLETE_PROFILE_COLUMNS`, `pickAthleteProfileFields`): the payload is built from those seven columns only, undefined dropped, so a widened object can never send `primary_gym_id`, `free_agent` or `status`.
- `apps/mobile/lib/onboarding/use-step-save.ts`: if a save activates a pending athlete (the server trigger), it calls `markJustActivated()` before `refreshAthlete`, so the guard shows Done instead of skipping to Home.
- `apps/mobile/lib/onboarding/weight-units.ts`: the 50 to 400 lbs range is checked on the unrounded pounds (49.96 lbs is invalid, as in the old wizard), then rounded to 0.1 for storage; the kg bounds are unchanged (22.7 and 181.4 kg).
- `apps/mobile/components/onboarding/dob-sheet.tsx`: the draft resets during render on each open, so the sheet never shows the previous open's date for a frame (test `__tests__/components/onboarding/dob-sheet.test.tsx`).

### Mobile: signup G·K Where you train, You're in and push priming (S7, jits-643p.6; behind `signup_gk`)

**Added**
- `apps/mobile/app/onboarding/train.tsx`: Where you train, 4 of 4 (GK-07). City comes first (the Use my location row, then the City search with "From your location" when the fix filled it). Home gym follows (Option E): "Search gyms", a radiogroup plate with the picked gym or New gym draft, "Free agent (no gym)" and "Add a gym that isn’t listed" (it opens the New gym sheet in the search overlay). The Gym Instagram field shows for an existing gym. "Finish" sits in `PinnedCtaBar`, so the keyboard never hides it.
- `apps/mobile/lib/onboarding/use-finish-signup.ts`: Finish, as the old wizard's final submit. It writes City and the derived `display_name`, then ONE `set_my_home_gym` (free agent, existing or new), then the Gym Instagram a member typed. It checks activation on a fresh guard read, tracks `athlete_activated { source: "onboarding" }` once, marks the session "just activated" before refreshing the auth athlete, and replaces to You're in. A gym refusal shows its copy; on `GYM_EXISTS` the draft sheet reopens.
- `apps/mobile/app/onboarding/done.tsx` and `components/onboarding/starting-number.tsx`: You're in (GK-08). The screen shows "Your starting number" 1500 at display-96 mono, "You’re in, {first name}.", the body line and `PushPrimingCard`. There is no swipe back and Android back is held. Only an athlete Finish just activated in this session sees it.
- `apps/mobile/lib/onboarding/use-push-priming.ts`: "Turn on notifications" releases the push hold (`releasePushDeferral`, and `PushRegistrationBootstrap` then shows the OS prompt). "Not now" keeps it (the prompt then comes after the first match exit). Both track `push_priming_choice`, clear the "just activated" mark and go Home, or to `/invite/claim` when an invite is pending. Only the first choice counts.
- `apps/mobile/lib/onboarding/use-train-data.ts` (City suggestions, gym manager access), `use-gym-overlay.ts` (the search overlay, the New gym pane and the auto-open after Use my location), `components/onboarding/gym-search-field.tsx`, `gym-choice-row.tsx`, `new-gym-pane.tsx`, `train-gym-group.tsx`, `train-city-group.tsx`.
- Tests: `__tests__/app/onboarding-train.test.tsx`, `__tests__/app/onboarding-done.test.tsx`, `__tests__/lib/onboarding/use-finish-signup.test.tsx`.

**Fixed** (independent review)
- `use-finish-signup.ts` re-arms the push hold (`deferPushUntilFirstMatch`) right before the activating `set_my_home_gym`, so an athlete who accepted the Agreement on another device or more than 4 days ago does not get the OS prompt over You're in, and "Not now" holds. The write is bounded and never blocks Finish.
- `app/onboarding/train.tsx` clears only a home-gym refusal on a new gym choice (`clearGymError`, as the old wizard), never a save or activation error.
- `use-push-priming.ts` races the hold release against a 1.5 s budget and leaves regardless, so a hung AsyncStorage never traps the athlete on You're in (back is off there). New `apps/mobile/lib/onboarding/settle-within.ts` (`settleWithin`, `DEVICE_WRITE_BUDGET_MS`) backs both.

### Mobile: reset password screen (Signup G·K S8, jits-643p.7; not behind the signup flag)

**Added**
- `apps/mobile/app/reset-password.tsx`: the recovery email's link now opens a real screen (board G-10 / GK-10: "Choose a new password", "For {email}", a New password field with a Show toggle, the "At least 8 characters" rule, a pinned "Save password"). It turns the link into a session (implicit hash tokens via `setSession`, which is what our implicit-flow client receives, plus a PKCE `code` and a `token_hash` defensively), saves with `updateUser({ password })`, toasts "Password updated" and hands off to the launch router (Home, or the signup steps for a pending athlete). An expired, used or error link shows "This link has expired or was already used." with "Send a new link" back to Forgot password.
- `apps/mobile/lib/auth/recovery-link.ts` (parses the link from route params, the hash arrives as expo-router's `#` param) and `apps/mobile/lib/auth/use-password-reset.ts` (one sign-in attempt per link, shared across remounts, so a single-use code is never spent twice).
- `apps/mobile/components/auth/password-field.tsx`: the label-above password field with a Show / Hide text toggle, hint and error line.

**Changed**
- `apps/mobile/lib/deep-links/system-path.ts`: `reset-password` links go to `/reset-password` instead of `/login`, with the query and hash kept byte for byte.
- Review fixes. The auth context has a `recoveryInProgress` flag, held while a reset screen is focused (not merely mounted): a screen pushed over it (a deep link, a notification tap) releases it, so the guards work there again. Holds are tokens (new `apps/mobile/lib/auth/recovery-holds.ts`, through `holdRecovery()`), so a second reset screen on the stack never clears the first's, and every sign-out drops them except the reset screen's own (`signOut({ keepRecovery: true })`). The back chevron reads "Back to Home" when signed in. Sign in, Sign up and Forgot password now redirect a signed-in user Home through `apps/mobile/lib/auth/use-signed-in-redirect.ts`, which only fires from the focused screen and never during a recovery. `useRequireAuth` and `useRequireAthlete` also wait while the flag is set. Before this, a link opened over those screens was replaced by Home as soon as it signed the user in.
- A link opened while a different account is signed in now runs the app's full sign-out first (an implicit link's token `sub` is compared; a code or token hash link counts any session as another account).
- Save and Back (once the link has signed the user in) clear the stack before going Home. "Send a new link" signs any session out, then pops back to the Forgot password in history, or opens it fresh on an emptied stack (`apps/mobile/lib/auth/reset-exit.ts`).
- Supabase `same_password` and `weak_password` show friendly copy, and a saved link is forgotten.

### Mobile: signup G·K Welcome, Email and Agreement (S5, jits-643p.4; behind `signup_gk`)

**Added**
- `apps/mobile/app/onboarding/welcome.tsx` (boards GKT-01, GK-L-01; COPY-DECK G-01): the signed-out front door with the flag on. `components/onboarding/welcome-hero.tsx` (wordmark with the `ThemeSwitch` on the same row, title, lead, three feature rows) and `components/onboarding/welcome-actions.tsx` in the `PinnedCtaBar` (24pt floor): Apple's own button (iOS only, behind `APPLE_SIGN_IN_ENABLED`), "Continue with Google" (secondary, Google mark), "Continue with email" (the one red CTA) and the 44pt "Already have an account? Sign in" line to Login. No challenge-code link. `lib/onboarding/use-welcome-sso.ts` reuses `signInWithApple` and the auth context's `signInWithGoogle`; every tap starts a G·K signup attempt (latch), success tracks `signed_in` with surface `welcome` and goes to the resolver, a cancel is silent and an error toasts.
- `apps/mobile/app/onboarding/email.tsx` (PM14, Row C copy in the GK-L-10 field shape): Email and Password with a Show/Hide text toggle (`components/onboarding/email-field.tsx`, theme-following `keyboardAppearance`), "At least 8 characters.", a dimmed-but-tappable Continue that marks and focuses the first invalid field. `lib/onboarding/use-email-signup.ts` calls the same `signUp` as the old Signup: a returned session goes straight to the resolver (no "Account created"); no session shows the confirm-email fallback (`components/onboarding/email-confirm-fallback.tsx`, the old screen's copy); "User already registered" shows an inline `negative` alert with "Sign in instead" (`components/onboarding/email-signup-error.tsx`), which opens Login with the email prefilled. Tracks `signup_submitted` on success.
- `apps/mobile/app/onboarding/agreement.tsx` (GK-02, GK-03; COPY-DECK G-02): step 1 of 4 with no back chevron and a quiet "Sign out" link in the StepBar's leading slot (`components/onboarding/agreement-sign-out.tsx`, PM15), the `ConsentBlock`, and `ConsentVersionLine` above "Agree and continue" in the pinned bar. The CTA is dimmed until both boxes are ticked and answers every unticked tap with the G-03 alert and a focus move. `lib/onboarding/use-agreement-accept.ts` records the acceptance (`recordLegalAcceptance`, the bundle's EN versions, platform, app version, flow `signup_gk`), then sets the push hold (`deferPushUntilFirstMatch`, PM10), tracks `signup_consent_accepted { error_shown }` and goes to the resolver. A refusal fails closed inline with the server's friendly copy (or a connection message for anything unexplained) and the button works again.
- Tests: `__tests__/app/onboarding-welcome.test.tsx`, `onboarding-email.test.tsx`, `onboarding-agreement.test.tsx`, `__tests__/screens/auth/login-prefill.test.tsx`.

**Changed**
- `apps/mobile/app/(auth)/login.tsx`: reads an optional `email` search param to prefill the Email field (used by the new Email screen's "Sign in instead"); without it Login is unchanged.
- `__tests__/app/onboarding-guard.test.tsx`: mocks the safe-area insets, now that the step screens are real.
- `__tests__/components/ui/color-semantics-guard.test.ts`: allowlists `components/onboarding/email-field.tsx` (the invalid field edge and its error line, a negative).

### Mobile: signup G·K S5 review fixes (jits-643p.4; behind `signup_gk`)

**Changed**
- `apps/mobile/lib/onboarding/use-agreement-accept.ts`: always calls `recordLegalAcceptance` directly, whatever the guard found; the client never inserts an athlete row (athletes has no client INSERT policy). `record_legal_acceptance` creates a missing row server-side (jr_be S1 amendment), so a `no_athlete` refusal now means that creation failed and shows its own copy (now terminal, see the section above). When the guard had no row (`useOnboardingGuard` ready state carries `hasAthlete`), a successful record refreshes the auth context's athlete before routing to the resolver (a failed refresh is not fatal). `RPC_MISSING` shows the connection message instead of developer copy (the code is kept for logging). Busy is cleared in a `finally`. Spec 7.2 rule 2 and the `resolve-step.ts` header say the same.
- `apps/mobile/lib/onboarding/use-email-signup.ts`: submit body in try/finally (a throw shows "Something went wrong. Try again." and Continue works again); editing the password clears the error too.
- `apps/mobile/components/onboarding/welcome-actions.tsx`: "Continue with email" pushes Email once: its guard stays set until Welcome blurs (`useFocusEffect` cleanup), so a second tap during the push transition cannot stack Email twice; a failed latch write toasts "Something went wrong. Try again." and frees the button. It is disabled while an SSO runs; Apple's button dims under a spinner while its sign-in runs.
- `apps/mobile/lib/onboarding/use-welcome-sso.ts`: the sign-in body is wrapped in try/catch, so anything that throws (the latch write, an SSO call) toasts the generic "Something went wrong. Try again." (`WELCOME_GENERIC_ERROR`) instead of an unhandled rejection.
- `apps/mobile/app/(auth)/login.tsx`: the `email` prefill is trimmed and capped at 254 characters (`loginEmailPrefill`).
- `design/native-screens/proposals/2026-12-13-signup/COPY-DECK.md`: S5 addendum with the already-registered and agreement-save strings.

### Mobile: signup G·K S5 terminal no_athlete (jits-643p.4; behind `signup_gk`)

**Changed**
- `packages/shared/src/api/onboarding.ts`: the `no_athlete` refusal of `record_legal_acceptance` is now terminal copy, "We couldn’t set up your profile. Sign out and sign in again." (the server creates a missing athletes row itself, so this only means creation failed, for example a deleted or dead session). Agreement shows it inline in the pinned bar with the StepBar's quiet Sign out still visible and working.
- `apps/mobile/components/onboarding/welcome-actions.tsx`: "Continue with email" also catches a throwing `router.push`: the button is freed and the generic toast shows.
- `specs/signup-gk/spec.md` 7.2 rule 2 and 7.3 (the RPC creates a missing athletes row as `handle_new_user` does; return shape `{accepted_at, terms_version, privacy_version, already_recorded, legacy_ack_written}`), section 11 S1 (the athletes self-heal insert is named as the one exception to "no existing object changes"), and the COPY-DECK S5 addendum match.

### Mobile: signup G·K wave 1 integration (epic jits-643p: S2, S3, S4)

**Changed**
- `theme_changed { preference, surface }` is now tracked: the Welcome `ThemeSwitch` sends `surface: "welcome"` (new optional `surface` prop) and the Profile theme row sends `"profile"`, each only on a real change (a tap on the current choice sends nothing).
- `components/ui/elo-system/index.ts` exports the signup kit (`StepBar`, `PinnedCtaBar`, `InsetFormGroup`/`InsetFormRow`, `SegmentedControl`, `GroupErrorLine`) and `ThemeSwitch`; the `components/onboarding/` pieces stay imported by path.
- Docs: the ThemeSwitch card, the Motion registry row "Theme switch" (DESIGN.md and `design/system/project/Motion.md`) and the kit family section now name the Profile row, the about-500ms `void` of a Light or Dark to Auto change on an unchanged phone, the `theme_changed` event and the index exports.

### Mobile: theme follows the phone (Signup G·K S3, jits-643p.2; not behind the signup flag)

**Changed**
- `apps/mobile/app/_layout.tsx`: the module-scope `colorScheme.set("dark")` is gone. The stored `elo-rated-theme-preference` is restored at module scope while the native splash is up, and nothing themed renders until it settles: the choice is applied and NativeWind reports it (on a device NativeWind moves only on the native appearance event, a frame or more after `colorScheme.set`), within a 400 ms cap in all that falls back to Auto, so there is no wrong-theme frame at launch. A failed storage read counts as nothing stored. The default is Auto (`"system"`, follow the phone); a stored `light`, `dark` or `system` is kept as is (no migration). A root `ThemedStatusBar` follows the app theme (light over the dark launch reveal).
- `apps/mobile/lib/theme/theme-preference.ts` (new): one cached preference (restore, store, `useStoredThemePreference`, `useThemeRestored`); a read that misses the 400 ms budget still applies the saved choice when it lands, unless the athlete picked one since. `lib/theme/theme-provider.tsx`'s `requestAnimationFrame` restore is now an idempotent re-sync. `useThemePreference()` now also returns `preference`; a tap on the current choice does nothing.
- `apps/mobile/lib/theme/theme-dip.tsx` (new): theme changes dip through `void` (the old theme's `void` fades in over `duration.instant`, the scheme swaps, the new theme's `void` fades out over `duration.instant`, on the UI thread); an instant cut under Reduce Motion, and no dip when the scheme on screen does not change. A change from Light or Dark to Auto always dips, since the phone's own appearance cannot be read while an override is on (`canPredictScheme`); Auto is otherwise predicted from a fresh `Appearance` read. If the new theme has not rendered, the veil stays covered up to 300 ms after the swap (`THEME_DIP_SWAP_TIMEOUT_MS`) before lifting, so a slow Android re-render never shows the old theme. Motion registry row "Theme switch" (Reactive): the DESIGN.md row lands with the S4 kit mirror.
- `apps/mobile/components/profile/account-section.tsx`: the theme row reads Auto (lucide `Contrast`), Light, Dark in that order, as a `radiogroup` of `radio`s with `checked` state, and reads the preference from the provider, which fixes it showing System while the app was dark.
- `apps/mobile/components/auth/auth-form-field.tsx`, `components/profile-setup/elo-form-field.tsx`, `components/ui/search-select.tsx`: `keyboardAppearance` follows the app theme (`useKeyboardAppearance()`, new `lib/theme/resolved-scheme.ts`, which now also holds `useResolvedColorScheme`, re-exported by `use-theme.ts`, so the many tests that mock `use-theme` keep working), so Light on a dark phone gets a light keyboard.

**Added**
- `apps/mobile/components/ui/elo-system/theme-switch.tsx` (new): `ThemeSwitch`, the compact Auto / Light / Dark icon control of board GKT-04 (44 x 32 pt segments, hitSlop 6, 16 pt icons, `plate-bright` + `ink` + 1 pt `ink-2` edge when selected, radiogroup "Appearance", select haptic). Placed on Welcome by S5.
- Tests: `__tests__/lib/theme/theme-preference.test.ts`, `__tests__/components/ui/theme-switch.test.tsx`, `__tests__/lib/theme/keyboard-and-root-theme.test.tsx`.

### Mobile: new signup (G·K) switch and route shell (specs/signup-gk, S2)

The new signup is built behind the `signup_gk` flag so it can ship dark and be reverted without a release. With the flag off (the default) every route is exactly what it was.

**Added**
- `apps/mobile/lib/onboarding/signup-flow-flag.ts`: the flag resolver. Order: `EXPO_PUBLIC_SIGNUP_GK` override, then the remote `get_public_flags` value (2.5 s cap, cached in AsyncStorage `elorated.signup-gk.flag.v1`), then the cache, then `SIGNUP_GK_DEFAULT` (false). An old backend without the RPC, or a reply without the key, fails closed to the old flow (cached as off); only a network error or timeout falls through to the cache. A launch whose cache already reads off routes to the old flow at once and refreshes the flag in the background.
- `apps/mobile/lib/onboarding/latch.ts`, `signup-flow.ts`: the per-signup latch (`elorated.signup-flow.latch.v1`). Flag off always wins; with the flag on, an athlete who started the old signup finishes it there. Cleared on activation, on every sign-out (`signOut` in `lib/auth/auth-context.tsx`) and on a signed-out launch. Any athlete status other than pending (active, inactive, ...) that reaches an onboarding screen goes Home (or to the invite claim), never to a signup step.
- `apps/mobile/lib/onboarding/resolve-step.ts`: the step resolver (spec 7.2), from server state only, so a killed app or a second device resumes at the right step.
- `apps/mobile/lib/onboarding/routes.ts`: the routing table (spec 6.2) for both flows; `use-signup-flow.ts` (launch gate and Login's Register link), `use-onboarding-guard.ts` (the guard every onboarding screen runs), `session.ts`.
- `apps/mobile/app/onboarding/`: `_layout.tsx`, the `/onboarding` resolver (`index.tsx`) and placeholder screens `welcome`, `email`, `agreement`, `about`, `game`, `train`, `done` (filled by later slices), plus `components/onboarding/onboarding-placeholder.tsx`.
- `packages/shared/src/api/onboarding.ts` (export `@jits/shared/api/onboarding`): `getPublicFlags`, `recordLegalAcceptance`, `getMyLegalAcceptance` wrappers for the jr_be signup-gk RPCs (contract jr_be `feat/signup-gk-s1`), plus `isAcceptanceSatisfied`: Agreement counts as done when the acceptance is current on the server OR matches this bundle's own versions, so an old bundle never loops on Agreement after a legal bump. `apps/mobile/lib/onboarding/legal-versions.ts`: the bundle always records the EN canonical versions (`TERMS_EN.version`, `PRIVACY_EN.version`), whatever language it shows.
- Analytics events `signup_flow_resolved`, `onboarding_step_viewed`, `signup_consent_accepted`, `push_priming_choice`, `theme_changed`; `signed_in.surface` gains `welcome` and `athlete_activated.source` gains `onboarding`.
- `EXPO_PUBLIC_SIGNUP_GK` documented in `apps/mobile/.env.example`.

**Changed**
- `apps/mobile/app/index.tsx`: waits for the flag only for signed-out or pending users (an active athlete's launch never waits) and routes through `launchRoute`.
- `apps/mobile/lib/invites/launch-route.ts`: optional `flow` input; with the new flow a signed-out invitee goes to Welcome and a pending one to `/onboarding` (omitted means today's routes).
- `apps/mobile/app/(auth)/login.tsx`: Register goes to `/signup` or the new Welcome by flag.

### Mobile: signup G·K kit primitives (epic jits-643p, slice S4)

Token-driven building blocks for the new signup flow (spec `specs/signup-gk/spec.md` section 9), drawn in both themes. Nothing renders them yet: the screens come in later slices behind the signup flag.

**Added**
- `apps/mobile/components/ui/elo-system/step-bar.tsx` (new): `StepBar`, the 48pt bar with a 44pt back chevron (or a `leading` slot on step 1), the pip track and a mono "N of 4" counter capped at 1.3x.
- `apps/mobile/components/ui/elo-system/pinned-cta-bar.tsx` (new): `PinnedCtaBar`, the bottom action bar that rides above the keyboard on iOS and Android and clears the home indicator; `apps/mobile/lib/layout/use-keyboard-height.ts` (new): `useKeyboardHeight()` (iOS will-events on the keyboard curve unless Reduce Motion, Android did-events under edge-to-edge).
- `apps/mobile/components/ui/elo-system/inset-form-group.tsx` (new): `InsetFormGroup` and `InsetFormRow`, rows of fields on one plate with an invalid edge.
- `apps/mobile/components/ui/elo-system/segmented-control.tsx` (new): `SegmentedControl`, a full-width radiogroup of two or three options using the kit's selected state.
- `apps/mobile/components/ui/elo-system/group-error-line.tsx` (new): `GroupErrorLine`, one `negative` error line for a group, announced as an alert.
- `apps/mobile/components/onboarding/consent-block.tsx`, `consent-row.tsx`, `consent-waiver.tsx`, `consent-copy.ts` (new): `ConsentBlock`, the injury waiver plate and the two required checkboxes (edge `ink-3`; missed boxes and rows in `negative`, the error line, focus to the first unticked box), plus `ConsentVersionLine` for the pinned bar. The old wizard's `tos-step.tsx` is unchanged.
- `apps/mobile/components/onboarding/push-priming-card.tsx` (new): `PushPrimingCard` and `PUSH_PRIMING_COPY`.
- `apps/mobile/components/onboarding/photo-avatar.tsx` and `google-mark.tsx` (new): `PhotoAvatar`, the 112pt square avatar with initials, a camera mark, the "From your Google account" source line and Change / Remove / Add photo actions.
- Tests: `apps/mobile/__tests__/components/ui/elo-system/signup-kit.test.tsx`, `apps/mobile/__tests__/components/onboarding/onboarding-kit.test.tsx`, `apps/mobile/__tests__/lib/layout/use-keyboard-height.test.tsx` (new). The color guard allowlists the new `negative` lines with their reasons.
- Design system mirror (repo only, not published): nine mobile-only cards in `design/system/project/components/` (StepBar, PinnedCtaBar, InsetFormGroup, SegmentedControl, GroupErrorLine, ConsentBlock, PushPrimingCard, PhotoAvatar, ThemeSwitch), each drawing Void and Paddock side by side; decisions 20 (default theme System) and 21 (required consent checkbox edge `ink-3`); a Theme switch row in the Motion registry; Components.md and `DESIGN.md` updated to match.

**Changed**
- `apps/mobile/components/profile-setup/wizard-progress.tsx`: the pip track is now the exported `WizardPips`, shared by `WizardProgress` (look unchanged) and `StepBar`.
- Review fixes (S4 round 1):
  - `useKeyboardHeight` on Android lifts by the keyboard's top to the physical bottom of the screen (`androidKeyboardLift`: `Dimensions.get("screen").height - endCoordinates.screenY`), re-measured on every DidShow. RN's `endCoordinates.height` leaves out the navigation bar under the keyboard on Android 11+ (48dp on 3-button nav), which left "Continue" behind the keyboard. `PinnedCtaBar` adds no safe-area padding while the keyboard is up.
  - `StepBar`: the counter stays on one line, at least 52pt wide and growing to fit "4 OF 4" at the 1.3x cap; `WizardPips` pips may shrink on a narrow track (320pt phone at a large text size), so the old wizard looks the same.
  - `ConsentBlock` API: `showError: boolean` is replaced by `errorAttempt: number` (0 = no error; add 1 on each failed CTA tap, reset to 0 once both are ticked). Every failed tap moves focus to the first unticked box again, through `apps/mobile/lib/a11y/focus.ts` (new, `focusForAccessibility`: iOS `sendAccessibilityEvent(ref, "focus")`, Android `setAccessibilityFocus(findNodeHandle(ref))`). A missed box's hint is "Required. Tick both boxes to continue" (`CONSENT_COPY.requiredHint`).
  - `GroupErrorLine` stays mounted (empty, no height, without a message) and only its content changes, so Android's live region announces each new message; new `announce` prop (default true) for the iOS announcement, off in `ConsentBlock` where the focus move would cut it off.
  - `InsetFormRow` gets the label to assistive tech: a single control child (an input, a chip button) takes `accessibilityLabel = label` unless it sets its own; a text-only row is one accessible element read as "label, value" (new `a11y` prop, `"control"` or `"value"`, to override the default).
  - `PUSH_PRIMING_COPY.body` uses a curly apostrophe ("we’ll"), as on the board.
  - Docs: the ThemeSwitch card, `Motion.md` and `DESIGN.md` "Theme switch" row now describe S3's `ThemeDip` exactly (old-theme veil in, swap, new-theme veil out, 100ms linear each, a 300ms safety wait, no dip when the scheme does not change, Reduce Motion cut); the ConsentBlock, GroupErrorLine, InsetFormGroup, PinnedCtaBar and StepBar cards follow the changes above.

### Mobile and shared: profiles, faces and friend requests (PFA Tracks 1 to 3: W0, M-1, M-2, M-3)

Athlete profiles get a public reel wall and a friend button (Track 1), faces appear across Home, the viewer, Recent activity and Rankings with a server-picked Rankings layout (Track 2), and friend requests arrive on the Friends screen, the bell, push and the verdict (Track 3). Backend: jr_be PFA migrations (BE-A public reels per athlete, BE-B friend requests, BE-C photo reports and rankings settings); `packages/shared/src/types/database.ts` is regenerated against them. JS only, OTA-eligible. Track 3 is dark until `friend_requests_enabled` is on: every friend request read returns `enabled:false` and the UI hides, and a backend without the RPCs reads the same.

**Added (shared contract, W0)**
- `packages/shared/src/api/friend-requests.ts` (export `@jits/shared/api/friend-requests`, also in the `api` barrel): `getAthleteRelationship`, `getFriendRequests`, `sendFriendRequest` (a mutual request auto-accepts to `friends`), `cancelFriendRequest`, `acceptFriendRequest`, `declineFriendRequest(..., { block })`, keyed by athlete id; parsers for each body (a body that is not the expected shape is `UNKNOWN` "Unexpected response from the server.", never a made-up success), `RELATIONSHIP_OFF` and `FRIEND_REQUESTS_OFF`, and the "Friend requests" push toggle (`getFriendRequestNotificationsEnabled` / `setFriendRequestNotificationsEnabled` on `notification_preferences.enable_friend_requests`; an absent row reads as on). Every wrapper returns `Result<T>` and never throws.
- `packages/shared/src/api/rankings-settings.ts` (export `@jits/shared/api/rankings-settings`): `getRankingsSettings()` reads `{ layout: classic | a | b | c }`; anything unknown, and a backend without the RPC, is `classic`.
- `packages/shared/src/api/errors.ts`: the friend request error codes (`FRIEND_REQUESTS_DISABLED`, `ALREADY_FRIENDS`, `FRIEND_REQUEST_COOLDOWN`, `FRIEND_REQUEST_RATE_LIMITED`, `FRIEND_REQUEST_NOT_FOUND`) and HINT mappings (also `cannot_friend_self`, `friend_request_blocked`, `cannot_block_self`, `not_authenticated`). A block is never disclosed: the blocked party reads `none` with `canRequest:false`, the same neutral state as a decline cooldown.
- `packages/shared/src/api/highlight-share.ts`: `getAthletePublicHighlights(athleteId, { limit, before, beforeId })` (the Home rule per athlete, keyset paged, `enabled:false` when off), and raw `subject` / `opponent` `profilePhotoUrl` on public reel items.
- `packages/shared/src/api/moderation.ts`: report target `profile_photo` (target id is the athlete id).
- `apps/mobile/components/ui/avatar.tsx`: the square `Avatar` (sizes 20 to 112, `F·L` initials, optional ring, live dot and badge). `ReelLaneKey` gains `profile`; `ReelItem` carries the raw subject and opponent photo values.

**Added (profiles, M-1)**
- `apps/mobile/lib/athlete/use-athlete-reels.ts`: the wall's data. Pages of 12 from `getAthletePublicHighlights`, signed posters, a single in-flight `loadMore`, a viewer `loadMore` (reels past the ones the viewer holds first, then pages, `[]` when exhausted, a rejection on a failed read so the pager can retry), a re-read of the loaded window on focus and foreground plus a second one 1.5 s after the viewer was opened so the unseen ring of a watched reel clears on return, the block filter, and a reset on sign-out.
- `apps/mobile/lib/athlete/use-relationship.ts`: the friend button's state from `getAthleteRelationship`, with optimistic Add friend, Cancel request, Accept, Decline and Unfriend (`removeFriend`), one write at a time, a rollback plus a toast of the server's message on failure, and `notifyFriendsChanged` when a friendship starts or ends.
- `apps/mobile/components/athlete/`: `profile-tabs.tsx`, `reel-wall.tsx` and `reel-wall-tile.tsx` (three columns of 9:16 posters, poster images only and no player instances, the unseen ring, `{total} REELS`, the empty state "NO PUBLIC REELS YET" / "Next win, next reel.", a tap that opens the stories viewer on lane `profile` with the zoom from the tile), `relationship-button.tsx` and `relationship-sheet.tsx` (Add friend, disabled with "You can't send a request right now." during a cooldown; Requested with a Cancel request sheet; Accept and Decline; Friends with an Unfriend sheet; hidden for a block), `head-to-head-tab.tsx` and `share-athlete-button.tsx` (moved out of the screen unchanged).
- More menu "Report photo" (only when the athlete has a photo): reports `profile_photo` with the athlete id and thanks with "Thanks. We'll take a look." (`athlete-moderation-sheet.tsx` `photoReportable`, `report-form.tsx` `thanksCopy`, both optional, existing callers unchanged).

**Added (faces and Rankings layouts, M-2)**
- Rankings layouts behind one switch: `apps/mobile/lib/leaderboard/use-rankings-layout.ts` (new) picks the layout from an admin's local override (AsyncStorage `rankings-layout-override:v1`, read only for admins), else the server's `rankings_settings` layout, else classic, holding the skeleton for at most 1.5 s. Layouts in `apps/mobile/components/leaderboard/` (new): `layout-classic.tsx` (today's list, unchanged), `layout-a.tsx` (compact podium, 40px faces, flat delta mark), `layout-b.tsx` (cards with 48px faces and the W-L record), `layout-c.tsx` (tall podium plus dense rows), sharing `rankings-list-shell.tsx` and `rankings-podium.tsx`. `admin-layout-switcher.tsx` (new) is an admin-only Classic / A / B / C / Server chip row on the Fighters tab; it only changes this phone.
- The server Rankings layout is the owner's rollback switch, so a change reaches a running app: `use-rankings-layout.ts` asks `get_rankings_settings` again when the Rankings tab gains focus and when the app returns to the foreground with Rankings focused, at most once a minute (`RANKINGS_LAYOUT_REFRESH_MS`), and applies the answer to the visible list with no skeleton (the 300 ms first-paint gate and its latch are unchanged; a server answer that lands before the stored one paints directly). The stored server layout is per athlete (`rankings-layout-server:v1:<athleteId>`, `rankingsLayoutServerKey`), so the next account on a phone never paints the previous account's layout; the old device-wide key is removed. `useRankingsLayout(athleteId)` now takes the signed-in athlete id.
- An account switch on a mounted Rankings list starts the first-paint gate over: `use-rankings-layout.ts` keeps the 300 ms cap and the paint latch per athlete, so the next athlete holds the skeleton for their own stored layout (up to the cap) instead of painting classic and then swapping.
- Accessibility: Rankings layout B speaks the record in the right number ("1 win, 6 losses", `recordLabel` in `layout-b.tsx`; layouts A and C speak no record). The bell sheet is no longer one "Bottom Sheet" leaf to VoiceOver (`accessible={false}` on the panel's `BottomSheetModal`), and every bell row carries a label of its title and body, so a friend request row reads as a button "{name} wants to be friends, {ELO} ELO · {gym}".
- `apps/mobile/components/profile/add-photo-card.tsx` (new): an "Add a photo" card under the Profile header while the athlete has no photo, opening the photo picker and upload.
- `apps/mobile/components/dashboard/photo-nudge-card.tsx` and `apps/mobile/lib/profile/use-photo-nudge.ts` (new): a one-time Home nudge after a first ranked match while there is still no photo ("Put a face to your rating"); shown or dismissed once per athlete (AsyncStorage `photo-nudge:v1:<athleteId>`), never alongside the practice offer, a resume card or a timekeeping card.
- The Home photo nudge sits above the Highlights rail, as on board SHIP-AV-4-4 (`app/(app)/(tabs)/(home)/index.tsx`).
- Home reel tiles draw the subject's 48px face over the poster (own reels show the athlete's own face; Home only), via `apps/mobile/components/reels/reel-tile-face.ts` (new); the duration chip moves right when a face is drawn. Player and carousel virtualization are unchanged.

**Added (friend requests, M-3)**
- `apps/mobile/lib/friends/use-friend-requests.ts`: one store for the Friends screen, the bell and the settings toggle. Optimistic Accept, Decline (with or without block) and Cancel with rollback on failure; a request that is already gone stays gone and the list is re-read; while a mutation on an athlete is in flight every read drops that athlete's rows, so a refresh cannot bring a removed row back; keyed by athlete (another athlete starts empty).
- `apps/mobile/lib/friends/friend-requests-signal.ts`: a dependency-free "the open requests may have changed" signal, raised by friend pushes, the verdict prompt, the profile's friend button and the store's own successful mutations.
- Friends screen Requests section (`components/friends/requests-section.tsx`, `request-row.tsx`, board SHIP-FR-07): incoming requests with Accept and Decline (a sheet with Decline and Decline and block; a decline is never pushed), then outgoing ones with Requested and Cancel. The decline sheet stays mounted until it reports closed, so declining the last request animates closed normally.
- Bell: a `friend_request` row with a 40px face, and open incoming requests count in the badge (`notification-items.ts`, `notification-item.tsx`, `bell-bootstrap.tsx`); foreground, bell open and pull to refresh re-read them once.
- Pushes `friend_request` and `friend_accepted` (`type: "friend"`) open the other athlete's profile through `profile_href`, refresh the store, and wait for the exit during a live match (`lib/notifications/handlers.ts`).
- Settings, Notifications: a "FRIEND REQUESTS" toggle, hidden while the flag is off.
- Verdict: an inline "Add {first name} as a friend?" row (`components/match-flow/verdict/friend-prompt-row.tsx`, `lib/match-flow/use-friend-prompt.ts`, board SHIP-FR-11), shown only when both athletes confirmed, the match is not in timekeeper mode, the flag is on, the pair is `none` with `canRequest`, and it was never shown for this opponent (AsyncStorage `friend-prompt:v1:<opponentId>`); a dispute filed later hides it.

**Changed**
- `apps/mobile/components/athlete/competitor-header.tsx`: the photo or initials box is the shared `<Avatar size={80}>`.
- `apps/mobile/lib/highlight/reel-lane.ts`: `buildLaneTiles("profile", ...)` returns one ready tile per reel, with no own or processing tiles.
- `apps/mobile/app/(app)/athlete/[id].tsx`: the tabs, the friend button, the scroll-end page load and the photo report wiring.
- The profile is one virtualized scroll: `reel-wall.tsx` renders a `FlatList` (3 columns) with the header, friend button and tabs as its list header and Head to head under it, and pages on end reached with a one-screen threshold, so a wall shorter than the screen pages too. After a failed page the wall waits 3 s before paging again and retries by itself at most twice.
- `reel-wall.tsx`: a blurred wall (the stories viewer it opened on top) whose row handle changes swaps in the new handle while it still owns the `profile` row, so the viewer never loses the row to zoom back into; a blurred wall never takes the row from another owner.
- `use-athlete-reels.ts`: a focus or foreground re-read reads the head (up to 50) and merges it into the wall by id (`mergeHead`): fresh unseen flags and order for the head, the tail and its cursor kept when more is loaded, and a page that lands during the re-read is never dropped.
- Seen rings on the wall clear the moment the viewer marks a reel watched: `use-public-reel-lane.ts` exports `isPublicSeenLocally` and `subscribePublicSeen`, which the wall reads; the re-read stays as a backup.
- `use-relationship.ts`: a read that started before a newer write is dropped (a write counter bumped at each write's start and end), and the relationship is re-read on focus and foreground.
- Incoming friend request: Decline opens a sheet with "Decline" and "Decline and block" (board SHIP-FR-17). Decline and block asks first with the Block athlete confirm, calls `declineFriendRequest(..., { block: true })`, hides the button, re-reads the block store and toasts "You blocked {name}.".
- `ProfileAvatar` and `Avatar32` now draw the square `Avatar` (initials `F·L`).
- The viewer's subject line leads with a 28px face; Recent activity rows show the winner's and loser's 24px faces (new optional `winner_id`, `loser_id`, `winner_photo_url`, `loser_photo_url` on `RecentActivityItem`).
- The profile's friend button and the friend requests store stay in step through the friend requests signal: a successful Add friend, Cancel request, Accept, Decline, Decline and block or Unfriend on a profile raises it (so the bell, its badge and the Friends screen re-read), and an Accept, Decline or Cancel on the Friends screen (or a friend push) makes a mounted profile re-read its button. Each side skips its own raise.
- `getRankingsSettings`, `getAthletePublicHighlights` and the friend request push toggle call the generated, typed RPC and table instead of untyped casts, now that `database.ts` has them.

**Tests**
- Shared: `friend-requests.test.ts`, `rankings-settings.test.ts`, additions to `errors.test.ts`, `highlight-share.test.ts`, `moderation.test.ts`.
- Mobile: `components/ui/avatar.test.tsx`; M-1, M-2 and M-3 suites for the hooks, screens, layouts, bell, pushes and verdict prompt; `lib/athlete/use-relationship.test.tsx` and `lib/friends/use-friend-requests.test.tsx` cover the signal both ways, and `lib/friends/friend-requests-relationship-sync.test.tsx` (new) drives the profile button and the store together.

### Web: /android

**Changed**
- `apps/web/components/android-beta/android-beta-page.tsx` and `play-testing-line.tsx` (new): under the intro, one line for people already on the Google Play closed-test list, "Already on our Google Play testing list? Get it from Google Play instead.", with a plain text link (not a button; Download for Android stays the only CTA) to the Play testing opt-in page (`ANDROID_PLAY_TESTING_URL` in `apps/web/lib/android-beta.ts`), so approved testers install from Google Play instead of sideloading. Test in `apps/web/app/android/page.test.tsx`.

### Web: public Android beta download page (hotfix to main)

Beta testers install the Android app by sideloading an APK while the Google Play listing waits for approval.

**Added**
- `apps/web/app/android/page.tsx` and `apps/web/components/android-beta/` (new): the unlisted (`noindex, nofollow`) page "ELO RATED for Android (beta)" with a Download for Android button, the four install steps (Chrome warning, allow installs from Chrome, Install, Play Protect), a Samsung Auto Blocker callout, an "Already installed?" note, a collapsible "Verify the download" section with the signing certificate SHA-256 fingerprint and a link to the GitHub release checksum, and, for iPhone visitors only, a note linking to the App Store (`APP_STORE_URL` from `apps/web/lib/app-links.ts`).
- `apps/web/app/android/download/route.ts` (new): a `302` with `Cache-Control: no-store` to the APK on the `android-beta` GitHub release (`apps/web/lib/android-beta.ts`; override with `NEXT_PUBLIC_ANDROID_APK_URL`, an https URL, at build time).

**Changed**
- `apps/web/lib/supabase/public-paths.ts`: `/android` (and everything below it) is in `PUBLIC_PATHS` and `LOCKED_ALLOWED_PATHS`, so the page and the download serve signed out whether the web app is locked or not. `/androidx` and similar stay blocked.
- `apps/web/public/.well-known/assetlinks.json`: the `PLACEHOLDER_SHA256_FINGERPRINT` is replaced by the real signing certificate fingerprint (`docs/universal-links-setup.md` updated).

### Mobile: PostHog product analytics, slice A foundation (jits-r75.10.1.1)

OTA-eligible (spec `specs/posthog-analytics/spec.md` section 3): the only dependency added is `posthog-react-native` `5.2.0` (exact pin, pure JS; every optional native peer it uses is already in the 1.0 and 1.1 binaries, and `expo-localization` stays absent). iOS and Android `expo-modules-autolinking resolve` and `react-native-config` output are identical before and after the install. No `app.json`, `eas.json`, `metro.config.js`, `babel.config.js` or config plugin change; `app.config.js` only gains two optional `extra` keys. Analytics is off without `EXPO_PUBLIC_POSTHOG_KEY` (and in dev unless `EXPO_PUBLIC_POSTHOG_DEV=1`), so this ships dark until the key is set in the EAS environment.

**Added**
- `packages/shared/src/analytics/` (export `@jits/shared/analytics`, not in the root barrel): `events.ts` (the typed `AnalyticsEventMap` of the 24 first-ship events, `AnalyticsEventName`, `AnalyticsEventProps`, `AnalyticsValue`, `ANALYTICS_EVENT_NAMES`), `screen-name.ts` (`normalizeScreenName(segments)`: route templates, groups dropped, `(home)` to `/home`, an id-looking segment becomes `[id]`, redirects and `+` routes untracked).
- `apps/mobile/lib/analytics/` (the only import path for call sites): `initAnalytics`, `isAnalyticsEnabled`, `track`, `trackOnce`, `trackScreen`, `identifyAthlete`, `resetAnalytics`, `flushAnalytics`, `AnalyticsBootstrap`, `normalizeScreenName`, `__resetAnalyticsForTests`. Session replay, surveys, feature flags (including the remote `/flags` reload on identify and reset: `disableRemoteFeatureFlags`), PostHog error tracking and touch autocapture are off; lifecycle events on. `before_send` strips every URL-carrying property from every event (`url`, which the SDK sets from `Linking.getInitialURL()` on the cold-start `Application Opened` and can hold a password-reset token, an invite token or an athlete id, plus web-style `$current_url` / `$pathname` / `$referrer` keys and any URL-valued property, in `properties`, `$set` and `$set_once`). Identity work waits at most 5 s for the SDK's storage, and an identify that throws is retried by the next identical call (an identify queued before a reset no longer records itself as sent after the reset, so it cannot suppress that retry). Super properties `app_channel` (EAS channel, `dev` in a dev session), `runtime_version`, `ota_update_id`, `app_env_label`. The distinct id is `athletes.id` with only `athlete_status`, `platform_role` and `is_bot` as person properties; sign-out resets an identified client (never an anonymous one, and never while the session is still restoring), and a different athlete is reset before being identified. Free-plan levers `LIFECYCLE_BACKGROUNDED_ENABLED` and `SCREEN_VIEWS_ENABLED` in `config.ts`.
- `app/_layout.tsx`: `initAnalytics()` beside `initSentry()`, `<AnalyticsBootstrap />` beside `<SentryUserBootstrap />`. `lib/env.ts`: `env.posthogKey` / `env.posthogHost`. `app.config.js` `extra`: `POSTHOG_KEY`, `POSTHOG_HOST`. `.env.example`: the three `EXPO_PUBLIC_POSTHOG_*` keys.

**Tests**
- New: `apps/mobile/__tests__/lib/analytics/client.test.ts`, `apps/mobile/__tests__/lib/analytics/identity.test.tsx`, `packages/shared/src/analytics/__tests__/screen-name.test.ts`, `packages/shared/src/analytics/__tests__/events.test.ts`, helper `apps/mobile/__tests__/support/posthog-mock.ts`; two PostHog cases in `apps/mobile/__tests__/app-config.test.ts`; a global inert `posthog-react-native` mock in `apps/mobile/jest.setup.js`.

### Mobile: PostHog analytics, activation, push, notification, highlight and invite events (slice B1, jits-r75.10.1.2)

JS-only (OTA-eligible), merges after slice A (`@/lib/analytics`). Spec `specs/posthog-analytics/spec.md` section 7, events 1 to 6 and 22 to 24. Existing Sentry and Supabase RPC telemetry unchanged.

**Added**
- `signup_viewed` (`has_invite`) once per signed-out signup view, after the pending invite read, and `signup_submitted` (`method`, `needs_email_confirmation`, `has_invite`) after a successful sign-up (`app/(auth)/signup.tsx`).
- `signed_in` (`method` email, google or apple; `surface` login or signup) after a successful sign-in only, never on cancel or error (`app/(auth)/login.tsx`, `components/auth/AppleSignInButton.tsx`).
- `setup_step_viewed` (`step`, `step_index`, `step_count`, `source`) once per step shown, never in Edit Profile (`components/profile-setup/setup-wizard.tsx`).
- `athlete_activated` (`source`, `free_agent`) via `trackOnce` keyed by the athlete id, right after the verified-active check, only for a first activation (not editing, not already active). `useSetupSubmit` takes an optional `analyticsSource`; invite setup passes `invite_setup` (`lib/profile-setup/use-setup-submit.ts`, `app/invite-setup.tsx`).
- `push_permission_result` (`granted`) only when the OS prompt was actually shown (iOS while undetermined; Android 13+ while it can ask again; never on Android 12 and below, which has no runtime prompt): `registerForPushNotifications` now reports `prompted` on every result (`lib/notifications/register-push.ts`, `lib/notifications/push-registration-bootstrap.tsx`).
- `notification_opened` (`type`, `kind`, `outcome` routed or dropped_in_match) at every point a tap id is claimed (including a held tap whose match the athlete opened, and a held timekeep request dropped because a match was entered), so a held or cold-start tap counts once; taps dropped by sign-out are not counted (`lib/notifications/handlers.ts`).
- `highlight_viewed` (`highlight_id`, `own`, `source`) next to `viewer_opened` for the own viewer, and once per public reel per pager session (visible and playable) with source `public` (`components/highlight-viewer/use-viewer-opened.ts`, new `components/highlight-viewer/use-public-reel-viewed.ts` used by `public-reel-page.tsx`).
- `invite_shared` (`invite_kind`, `completed`, `activity_type`) after the share sheet resolves (`lib/invites/share-invite.ts`).
- Tests: `__tests__/screens/auth/auth-analytics.test.tsx`, `__tests__/components/profile-setup/setup-wizard-analytics.test.tsx`, `__tests__/lib/notifications/register-push-prompted.test.ts`, `__tests__/components/highlight-viewer/highlight-viewed-analytics.test.tsx`, `__tests__/lib/invites/share-invite.test.ts`, plus cases in the setup submit, invite setup, push bootstrap and handlers suites.

### Mobile: PostHog events for Arena, match, timekeeper, recording and upload (jits-r75.10.1.3, slice B2)

**Added**
- Product analytics call sites for events 7 to 21 of `specs/posthog-analytics/spec.md` section 7, all through `@/lib/analytics` (slice A) and fired only after the operation succeeded, never in a state updater or render: `went_live` / `go_live_failed` (explicit taps only, `lib/arena/arena-store.ts` drive loop), `challenge_sent`, `challenge_accepted`, `challenge_declined` (user, busy, entered another match; `lib/arena/use-arena-challenge.ts`), `challenge_prompt_shown` (once per challenge id, `components/arena/challenge-prompt-sheet.tsx`), `match_started` (dual auto-start, lost race to a live match and timekeeper Start as fast paths, plus a wizard step effect when the step leaves the face-off for live or later, so the timer_started path and timekeeper-mode athletes count; a mount straight on live does not), `match_result_recorded`, `match_completed` (an effect on the wizard step becoming `summary`), `match_disputed` (`has_reason` only, from the trimmed reason, never the text), `match_abandoned` (wizard exits, face-off and crew Leave, timekeeper seat and live Leave; closed reason codes; not for a match already cancelled or voided when opened; a weight-dispute no contest, which moves an athlete straight from the face-off to the no-contest summary, sends `match_abandoned` reason `weight_dispute` at `before_start` and neither `match_started` nor `match_completed`), `timekeeper_request_answered`, `recording_started` / `recording_stopped` (real matches only, not practice) and `video_upload_finished` (uploaded; failed but not paused, once per match; abandoned with a closed code: `file_missing`, `expired`, `discarded`).
- `apps/mobile/lib/match-flow/match-analytics.ts`: the per-match helpers (`trackOnce` keyed `match_started:`, `match_completed:`, `match_abandoned:` plus the match id) and `abandonStage`.
- Tests: `__tests__/lib/arena/arena-store-analytics.test.ts`, `__tests__/lib/match-flow/match-analytics-events.test.tsx`, plus analytics cases in the existing challenge, prompt, dual and timekeeper start, wizard sync, timekeep sheet, recorder and upload manager suites.

**Changed**
- `abandonJob` in `lib/video/video-upload-manager.ts` takes a closed abandon code alongside its free-text reason (analytics only; Sentry and console output unchanged).

### Legal and store: product analytics disclosures and crash data linkage (PostHog slice C, jits-r75.10.1.4)

Docs only, no app code. Drafted for owner and legal sign-off before merge (open questions Q3 GeoIP, assumed on; Q4 account deletion deletes the analytics person within 30 days, not yet implemented; sign-off tracked on the bead). Spec `specs/posthog-analytics/spec.md` section 10.

**Changed**
- `PRIVACY_POLICY.md` and `PRIVACY_POLICY.fr.md` (same meaning in French; Last updated December 9, 2026, effective date unchanged): new "Product usage analytics" item in 3.3 (screen views by type, app lifecycle, sign-up and sign-in steps, notification permission and feature events, match, challenge and highlight IDs, account status and role, device and app information, an approximate location (country, province or state, city and postal-code area) derived from IP with the IP discarded, linked to the athlete ID, no email, name, typed text, session recording or advertising), a sentence in 3.3 that analytics is not advertising analytics, a 3.5 summary row, a 6.7 mention, a "product analytics provider" row in 9.1 (United States), the analytics provider in the short version's US processing list, 1-year event retention and the analytics profile kept until account deletion in 11 and 3.5, deletion of the analytics data within 30 days of account deletion in 12, analytics identifiers, events and IP-derived location in the 16.1 table, and the on-device analytics identifier in 17 (web unaffected).
- `packages/shared/src/legal/documents.generated.ts`: regenerated by `npm run legal:sync`.
- `STORE_LISTING.md`: App Store privacy label adds Product Interaction, Other Usage Data, User ID, Device ID and Coarse Location (GeoIP, Q3), all not used for tracking; Play data safety adds App interactions, User IDs, Device or other IDs and Approximate location; dated change note. The stale gym check-in location purposes (iOS precise location row, Android `ACCESS_FINE_LOCATION`, Play precise location) now read same-mat check, nearby athletes and go live.

**Fixed**
- `STORE_LISTING.md`: Crash data and Performance data (iOS) and Crash logs and Diagnostics (Play) were declared not linked to the user, but Sentry reports carry the user ID, email and username (`apps/mobile/lib/error-tracking/sentry-user-bootstrap.tsx`); now declared linked, matching the privacy policy.

### Mobile: Google Play native fixes (16 KB guard, location service, large screens, system UI)

Native config for the first Google Play release. **Needs a native build (Android and iOS binaries); an OTA cannot carry any of it.** iOS behavior is unchanged apart from expo-system-ui joining the binary.

**Fixed**
- 16 KB page size guard (Play requirement for targetSdk 35+): expo-image 3.0.x declares `com.github.bumptech.glide:avif-integration:4.16.0`, whose POM asks for `org.aomedia.avif.android:avif:0.11.1.3c786d2` (a 4 KB aligned `libavif_android.so`). A release assemble on 2026-12-17 showed the app is NOT affected today: expo-image's `penfeizhou glide-plugin:3.0.5` requires `avif:1.1.1.14d8e3c4`, Gradle resolves `0.11.1.3c786d2 -> 1.1.1.14d8e3c4`, and every native library in the APK is 16 KB aligned (llvm-readelf LOAD Align 0x4000, `zipalign -c -P 16` passes). New `apps/mobile/plugins/with-android-avif-16kb.js` (+ `.d.ts`) adds a floor in every Gradle project (root `android/build.gradle`): a request for any avif 0.x is resolved as 1.1.1.14d8e3c4. It is a no-op today and stops the 4 KB library from silently returning if a later expo-image or penfeizhou release drops the 1.1.1 dependency (simulated: without the guard that graph resolves to 0.11.1). Excluding `avif-integration` was rejected: libavif would stay (via penfeizhou) and only Glide's static AVIF decoder would go. The app has no AVIF images anyway (Supabase buckets accept only JPEG, PNG and WebP; no image transformations).
- Location foreground service: new `apps/mobile/plugins/with-android-no-location-service.js` (+ `.d.ts`) removes expo-location's `expo.modules.location.services.LocationTaskService` (`foregroundServiceType="location"`) from the merged manifest with `tools:node="remove"`, so Play does not ask for a foreground service declaration; `app.json` also sets expo-location's `isAndroidForegroundServiceEnabled: false` explicitly (it already defaulted to false), so no `FOREGROUND_SERVICE*` permission is added.
- Android 16 large screens: new `apps/mobile/plugins/with-android-large-screen-opt-out.js` (+ `.d.ts`) adds `<property android:name="android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY" android:value="true"/>` to `<application>`, the documented temporary opt-out that keeps the portrait lock (expo-screen-orientation, landscape only on the live screen) on sw600dp displays under targetSdk 36. It is ignored from targetSdk 37; delete the plugin before that bump.
- Unused Android permissions: `apps/mobile/app.json` blocks `USE_BIOMETRIC` and `USE_FINGERPRINT`. They came from expo-secure-store's `androidx.biometric` dependency, but the app never passes `requireAuthentication`, so SecureStore never needs them; the Play listing no longer shows them.

**Added**
- `expo-system-ui` ~6.0.9 (SDK 54 match) in `apps/mobile/package.json`, auto-applied by prebuild: writes `expo_system_ui_user_interface_style` so `userInterfaceStyle: "automatic"` applies on Android under always-on edge-to-edge. `package-lock.json` changed only by the new package entries.
- Tests: new `apps/mobile/__tests__/plugins/with-android-avif-16kb.test.ts`, `with-android-no-location-service.test.ts`, `with-android-large-screen-opt-out.test.ts` (each change, idempotent on a second run, mod registered, plugin in app.json); `apps/mobile/__tests__/app-json-native.test.ts` asserts the three plugins, `isAndroidForegroundServiceEnabled: false` and the expo-system-ui dependency.

### Mobile: design system conformance fixes (draw deltas, Done, Film tab controls)

Four small fixes that bring the app in line with the ELO RATED Design System (DESIGN.md Color and Open decisions 14 and 18). The draw color follows an owner decision of 2026-12-15: the design system now extends decision 18 to every draw rating delta, including list rows and the match detail result, so a draw's negative delta is amber everywhere while the D outcome letter stays neutral. JS only (OTA-eligible): no native dependency or `app.json` change.

**Fixed**
- Draw deltas in rows and the match detail result: a draw is not a loss, so wherever the app knows the match was a draw, a negative rating delta is now amber (`attention`) instead of loss red; a positive delta stays Gain Green and a zero stays neutral. Non-draw results are unchanged. `apps/mobile/components/match-card.tsx` (Home and Profile stats rows; the delta gained `testID="match-card-delta"`), `apps/mobile/components/matches/match-feed-meta.tsx` (the Matches feed card; the D letter stays neutral), `apps/mobile/components/ui/elo-system/delta-number.tsx` (new optional `draw` prop) through `apps/mobile/components/profile/history-row-action.tsx` (new optional `outcome` prop, passed from `app/(app)/athlete/[id].tsx`) and the admin `components/admin/no-match-video-row.tsx`, and the match detail headline delta in `apps/mobile/components/match-detail/match-verdict.tsx`.
- `apps/mobile/components/ui/search-select.tsx`: the picker's visible "Done" label is `text-ink-2` instead of red text (a header action is ink; red text is for negatives). The font and caps style are unchanged; the label gained the `-done-label` testID suffix. Its accessibility label changed from "Close" to "Done", so the accessible name contains the visible label (WCAG 2.5.3 Label in Name); the `-close` testID is unchanged.
- `apps/mobile/components/film-room/film-room-states.tsx`: the panel's text action (Try again, Show all, Search older matches) is ink (`p.text`) instead of red, keeping its size, weight, caps and hit slop.
- `apps/mobile/components/film-room/filter-chips.tsx`: the result and opponent filter chips take the kit Chip's selected state (plate-bright fill, hairline-strong edge, ink label; unselected plate fill, hairline-strong edge, ink-2 label) instead of the inverted ink fill. The local 36 pt mono chip is kept (the kit Chip is a 10px DM Sans chip with no fixed height); new exported `filterChipColors(palette, on)`. Accessibility state and hit slop are unchanged.
- `apps/mobile/__tests__/components/ui/color-semantics-guard.test.ts`: the red allowlist entries for `search-select.tsx` and `film-room-states.tsx` are gone (neither draws red now).
- Tests: new `apps/mobile/__tests__/components/design-conformance/draw-delta-rows.test.tsx` and `apps/mobile/__tests__/components/film-room/film-room-controls.test.tsx`; a draw delta case in `__tests__/components/matches/match-feed-card.test.tsx`, a Done label and accessible name case in `__tests__/components/ui/search-select.test.tsx`, admin no-match row draw and loss cases in `draw-delta-rows.test.tsx`, and a recent-rows case in `__tests__/screens/athlete-profile.test.tsx` that checks the athlete screen passes the outcome through to `HistoryRowAction`.

### Mobile: upload reminder push, client side (jits-8pyo, backend jr_be-1m4s)

The backend now reminds an athlete whose recorded match video never reached the server. This is the JS-only client half (OTA-eligible: no native dependency, no `app.json` change, no `expo-localization`). It works against an older backend: every new call is best effort and never fails an upload or a registration.

**Added**
- `packages/shared/src/api/match-video-upload.ts`: `markMatchRecordingSaved` (RPC `mark_match_recording_saved(p_match_id, p_duration_ms, p_size_bytes)`; the duration is rounded, or NULL when unknown; the size is floored at 0) and `dismissMatchUploadReminder` (RPC `dismiss_match_upload_reminder(p_match_id)`). Both return a `Result` and never throw.
- `packages/shared/src/api/mutations.ts`: `setPushDeviceTimezone`, a separate UPDATE of `push_subscriptions.timezone` for this athlete's token (kept out of the register upsert so a server without the column refuses only this write).
- `packages/shared/src/types/database.ts`: `push_subscriptions.timezone`, the three `match_recording_intents.recording_saved_*` columns and both RPCs.
- `apps/mobile/lib/notifications/register-push.ts`: after a successful registration the device IANA zone (`Intl`, `deviceTimeZone()`) is written to the push row; skipped when the device reports none, and a failure only logs.
- `apps/mobile/lib/video/video-upload-manager.ts`: the "recording saved" marker is sent once the job is persisted and before the first upload attempt (so a preflight refusal or a crash still leaves the marker), and re-sent on resume until the server takes it. It is never sent for a job that already has a video row, a clip that is gone (`file_missing`) or another athlete's job, and a taken marker is cached for the app session so no extra `match_media_events` rows are written. Discarding a job that never got a video row also dismisses the reminder.
- `apps/mobile/lib/notifications/upload-reminder.ts` (new): the `upload_reminder` push type and the `from=upload_reminder` route param.
- `apps/mobile/lib/notifications/handlers.ts`: `upload_reminder` pushes open `/match-detail/<id>?from=upload_reminder` (falling back to the id when `route` is missing or not a match page) or `/matches` for a reminder about several matches. They are held during a live match and opened on the way out (never dropped), get no banner over a live match, and get no banner when every match they name is already uploading on this phone. `match_ids` is read defensively (a JSON array, a JSON string, a comma list or missing).
- `apps/mobile/lib/video/use-upload-reminder-retry.ts` (new): opened from a reminder, match detail restarts this phone's parked upload once, only for a class a retry can fix (never a terminal class or a clip waiting on AI consent). Wired in `apps/mobile/app/(app)/match-detail/[matchId].tsx`.
- "I didn't film this": when the server waits on the viewer's phone and this phone has no job for the match, the Film status row reads "This phone doesn't have the film for this match." with an "I didn't film this" action that calls the dismiss RPC. New `apps/mobile/lib/video/use-local-job-absent.ts` and `apps/mobile/lib/video/reminder-dismissals.ts`; `film-status.ts` gains the `dismiss` row action; `film-status-row.tsx`, `film-status-plate.tsx` and `use-upload-actions.ts` render and run it; `upload-control.ts` gains `dismissMatchUploadReminder` so UI code never imports the upload manager. Copy in `video-status-copy.ts` (`ROW_HELPER.notOnThisPhone`, `REMINDER_DISMISS_COPY`).
- Tests: `apps/mobile/__tests__/lib/notifications/handlers.test.ts`, new `register-push-timezone.test.ts`, `__tests__/lib/video/video-upload-manager.test.ts`, `film-status.test.ts`, new `use-upload-reminder-retry.test.tsx`, `use-local-job-absent.test.tsx`, `reminder-dismissals.test.tsx`, `__tests__/components/video-status/film-status-plate.test.tsx`; shared `match-video-upload.test.ts` and `push-device.test.ts`.

**Changed (review fixes)**
- A dismiss is never lost: every "I didn't film this" tap and every Discard dismiss is first saved as a pending record (AsyncStorage `elo-video-reminder-dismiss::<athlete>::<match>`, `apps/mobile/lib/video/upload-persistence.ts`, kept 3 days) and resent on the resume sweep (launch, foreground, reconnect) until the server takes it; only this athlete's records are sent. A server-confirmed dismiss is remembered per athlete for 3 days (`elo-video-reminder-dismissed::<athlete>::<match>`, `reminder-dismissals.ts`) and loaded on start; until it loads the action stays hidden.
- After a Discard the row keeps "I didn't film this" while the server still waits on the phone and no dismiss is confirmed. With no local job the row keeps "Open ELO RATED on the phone that recorded to start the upload." and the action asks first ("Stop upload reminders?", `REMINDER_DISMISS_COPY.confirm*`, an `Alert` like Discard).
- The recording-saved marker cache is keyed per athlete and match and cleared on sign-out; a backend without the marker RPC (PGRST202, 42883 or 404, now `RPC_MISSING`) stops resends for the app session; the shared RPC wrappers map those to `RPC_MISSING`.
- `use-local-job-absent.ts` reads storage through the new `probeUploadJob`: a read failure or an unreadable record is unknown, never "no job here".
- `register-push.ts`: the time zone write no longer delays registration. `handlers.ts`: reminder match ids are matched case-insensitively and lowercased.

**Changed (review round 2)**
- Older backend: a dismiss answered "RPC missing" is a quiet success (that backend sends no reminders). The pending record goes, the match is marked dismissed on this phone, the tap shows "Got it. No more reminders for this match." and the row stops offering the action (`video-upload-manager.ts` `sendReminderDismiss`).
- Offline: a tap whose send fails but whose dismiss is saved for the next sweep now says "We'll stop the reminders once you're back online." (neutral toast). "Couldn't save that. Try again." is kept only for a dismiss that could not even be saved. The registry's `dismissReminder` resolves `ReminderDismissResult` (`"done" | "queued" | "failed"`, `upload-control.ts`), and `savePendingReminderDismiss` resolves whether it saved.
- After a Discard here the row action is "Stop reminders" (new `stopReminders` row action), confirmed with "Stop upload reminders?" / "You won't get more reminders to upload this match."; "I didn't film this" and its second-phone warning stay for the no-local-job case (`REMINDER_DISMISS_COPY.stopLabel`, `stopA11y`, `stopConfirmBody`, `queued`).
- A tap before the upload manager has its owner is saved and sent under the viewer's athlete id from the UI (`FilmStatusView.viewerId`, `useUploadActions(matchId, viewerId)`), never dropped; while the owner is another athlete it is only saved, for that athlete's own sweep.
- The "marker RPC missing" answer now expires after 10 minutes (`MARKER_RPC_MISSING_TTL_MS`) instead of lasting the app session.

### Mobile: viewer sheets no longer open behind the reels (jits-fpiv)

**Fixed**
- `apps/mobile/app/(app)/highlight/[id].tsx`: the full-screen reel viewer route now hosts its own `BottomSheetModalProvider` around `ViewerShell`. The route is a native `transparentModal` (since the Stories viewer, Dec 9), so every gorhom sheet opened from it (pre-share, the Instagram handle sheet, Improve this reel, Report) portalled to the root layout's provider underneath the modal: tapping Share opened the sheet behind the reels while the viewer counted a sheet open, paused playback and turned gestures off, so the video looked frozen and the app stuck. Sheets opened inside the viewer now render inside the modal; sheets elsewhere still use the root provider. JS only (OTA-eligible). Test: `apps/mobile/__tests__/app/highlight-route.test.tsx` (the viewer renders inside the route's provider).

### Mobile: stuck reels in the Stories viewer recover, and the visible reel loads first (jits-19w7.5)

In production a reel in the full-screen Stories viewer sometimes showed its poster or first frame and never played, and reopening the viewer often left the same reel stuck. expo-video resolves `replaceAsync` before the new item is on the native player, so the pool's swap stall watch never saw a reel that settled and then never started, and a player error was answered only by re-signing into the same native player (an AVPlayer that has failed stays failed whatever item it is given). All three pooled reels also downloaded in full at once, competing with the one on screen. JS only (OTA-eligible, runtime 1.1): no native dependency or `app.json` change, only APIs expo-video 3.0.16 already ships.

**Fixed**
- `apps/mobile/lib/highlight/reel-player-pool.ts`: a start watch on the visible reel. Once its load has settled and it is meant to play, it has `PLAY_START_TIMEOUT_MS` (6 s) to show a playing frame (longer while `bufferedPosition` still grows, up to `PLAY_START_MAX_WAIT_MS`, 20 s). A stuck reel climbs a bounded ladder: reload the same item, then a fresh native player for the slot, then the page's existing error path (re-sign once, then the cannot-play note with Try again, or the lane's skip). A player error, and a native swap that never settles, go straight to the fresh player step. Each step is taken once per page; a playing frame, a new page or Try again (`resetRecovery`) starts the ladder over, and a load the ladder gave up on is not watched again. Only the visible reel climbs the ladder.
- `apps/mobile/lib/highlight/reel-player-pool.ts`: a player that reported an error is never given another item. Its slot is marked broken: a neighbour's error spends nothing and reaches no page, the neighbour holds any new load, and it gets a fresh player when it becomes the visible reel. The page's re-sign after an error also lands on a fresh player (even when the re-sign returns the same URL); when none is left the page is told `{ final: true }` and shows the cannot-play note with Try again at once instead of re-signing into the broken player (`onPlayerError` in `use-my-highlight.ts` and `use-public-reel-playback.ts`). One error per load acts (a repeated `error` for the same item is only logged), and the page step is reported once per load. Fresh players: `MAX_FRESH_PLAYERS` (4) between playing frames of the visible reel (a playing frame and Try again refill it), at most `MAX_FRESH_PLAYERS_PER_VIEWER` (12) per viewer. A retired player drops its item (after any swap still running on it settles, so it stops downloading an abandoned reel), and a fresh player that was retired is released `RETIRED_RELEASE_DELAY_MS` (2 s) later.
- `apps/mobile/lib/highlight/reel-player-pool.ts`: visible first (`PoolOptions.visibleFirst`). Neighbours load only once the visible reel plays, or `NEIGHBOUR_LOAD_DELAY_MS` (3 s) after a landing, and the visible slot and its neighbours get separate `bufferOptions` (neighbours buffer 2 s ahead), so the swipe to a preloaded reel is still instant. The visible reel keeps the platform's start buffer (iOS automatic; Android expo-video's 1 s default, so its start is not slowed).
- `apps/mobile/lib/highlight/use-reel-player-pool.ts`: passes the player's error message from `statusChange` to the pool, sanitised first (`sanitizeReelError`: a URL keeps only its file, and queries, tokens and host names are removed before any log or Sentry `extra`), creates and binds fresh players with `createVideoPlayer` (listeners and telemetry follow the slot's current player, a retired player's late events are ignored, fresh players are released on unmount), sets the platform buffer options (`REEL_POOL_OPTIONS`) and reports each recovery step to Sentry as `reels.recovered` (tags `reels.step`, `reels.reason`).
- Every player error (with its sanitised message, also for a superseded item or a repeat), stuck start, rejected swap and recovery step is logged with `console.warn("[reel-pool] ...")`, naming the file without the signed URL's query.
- `apps/mobile/components/highlight-viewer/reel-video.tsx`: the face's `VideoView` follows the slot's current player (`useReelPlayer`). `apps/mobile/components/highlight-viewer/page-frame.ts`: Try again also resets the slot's recovery ladder.
- Tests: the stuck reels suite in `apps/mobile/__tests__/lib/highlight/reel-player-pool.test.ts` (start watch and ladder, buffer growth extension, holds, Try again, error message logging and redaction, stale errors, swap stall to a fresh player, mute and buffer on a fresh player, visible-first ordering and buffer options, neighbour errors, a media-services reset, the re-sign on a fresh player, the exhausted budget and the per-viewer cap, repeated errors, retired-player clearing, message sanitising); `single-reel-viewer.test.tsx` now expects a fresh player before the re-sign; new `apps/mobile/__tests__/lib/highlight/use-public-reel-playback.test.tsx` and `apps/mobile/__tests__/lib/highlight/reel-pool-options.test.ts`, and a final-error case in `use-my-highlight.test.tsx`.

**Fixed** (review round 3)
- `apps/mobile/lib/highlight/reel-player-pool.ts`: a rejected native swap (`replaceAsync` throws) counts as a player error: the slot is marked broken (`lastError` `swap_rejected`), the visible reel recovers on a fresh player as after a status error, and the page's re-sign lands on another fresh player, never in the rejected one. A neighbour's rejected swap now only marks its slot broken (it used to call the page's error handler); it gets a fresh player when it becomes the visible reel.
- `apps/mobile/lib/highlight/reel-player-pool.ts`: an error from the slot's own player while its swap is still running marks the slot broken (it was ignored as stale), so a stuck start skips the reload on that player and goes to a fresh one. Errors from a retired player are still ignored, and one error per load still acts.
- `apps/mobile/lib/highlight/reel-player-pool.ts`: the same source offered again for a broken visible reel with no fresh player left tells the page `{ final: true }` (cannot-play note with Try again) instead of doing nothing.
- `apps/mobile/lib/highlight/reel-player-pool.ts`, `use-reel-player-pool.ts`, `apps/mobile/components/highlight-viewer/reel-video.tsx`: installing a fresh player always notifies subscribers at once (the load path did not), and a retired fresh player is released only once no mounted `VideoView` renders it: each reel view binds its player in a layout effect (`useReelViewBinding`, `pool.bindView`), and the release runs `RETIRED_RELEASE_DELAY_MS` (2 s) after the last view moved off, checked again when the timer fires. On unmount, fresh players are released `UNMOUNT_RELEASE_DELAY_MS` (500 ms) after their views are gone. The viewer's own `useVideoPlayer` players are never released by the pool (their hook does it); a retired one only drops its item so it stops downloading.
- Tests: new round 3 cases in `apps/mobile/__tests__/lib/highlight/reel-player-pool.test.ts` (rejected swap on the visible slot and on a neighbour, in-flight errors, the same-source final hand-off, emit order, view bindings), new `apps/mobile/__tests__/lib/highlight/use-reel-player-pool.test.tsx` (the hook with the real `ReelVideo` and the fake expo-video: a retired player is never released while a mounted view still renders it, the originals are never released by the pool, unmount release timing), and `apps/mobile/__tests__/support/fake-expo-video.ts` gained `createVideoPlayer`, `release()` and view-held tracking (`fakeViews.heldAtRelease`).

**Fixed** (round 4, device logs)
- `apps/mobile/lib/highlight/use-reel-player-pool.ts`: on iOS every reel player now has AVPlayer's `automaticallyWaitsToMinimizeStalling` off (`bufferOptions.waitsToMinimizeStalling: false`, visible and neighbours). On the owner's iPhone a visible reel sat with no error in `timeControlStatus` waiting (`AVPlayerWaitingToMinimizeStallsReason`, evaluating buffering rate) while three progressive MP4s downloaded over a 130 ms link: the frozen first frame. A reel now starts as soon as a frame can be decoded and may hitch. expo-video sets the flag on the AVPlayer itself (`VideoPlayer.swift` `bufferOptions.didSet`), so it holds for every item and applies at once; the visible forward buffer stays automatic (0) and neighbours keep their 2 s target. Android is unchanged (`minBufferForPlayback: 1`).
- `apps/mobile/lib/highlight/reel-player-pool.ts`: a stall is a hitch, never a recovery step. When the visible reel's player stops on its own while it is meant to play (with waiting off, AVPlayer can stop when its buffer runs dry), the pool tells it to play again at once on `readyToPlay` and every `STALL_RESUME_MS` (1 s) until it plays; the athlete's pause, a hold, the end of the reel, the background and a neighbour are never resumed. Each stall is logged as `[reel-pool] stall` (up to 5 per load). The start watch still ends at the first playing frame (or playback moving forward), so a reel playing with hitches never climbs the ladder.
- `apps/mobile/lib/highlight/reel-player-pool.ts`: the start watch keeps a download. A reel waiting to start whose buffer still grows is told to play on each extension, and when it is stuck its reload step is skipped if the buffer grew since the last check or already holds the whole reel (the reload would start the same download over, which is what the prod storage logs show: one 11.9 MB reel fetched in full three times in 50 s); it goes to a fresh player instead. A partial download that stopped arriving is still reloaded first. `start_stuck` logs now carry `growing`, `complete` and `playing`.
- `apps/mobile/components/highlight-viewer/use-reel-page.ts`: a reel opened on its own (a deep link or a push, not from a lane) signs through the shared signature cache too (`preferCached: true`), so reopening it within the reuse window loads the same URL instead of signing a new one.
- Not changed, on purpose: expo-video's disk cache (`VideoSource.useCaching`). On iOS it replaces AVFoundation's own loader with expo's resource loader, which would change the network path being debugged, and its cache key is the full signed URL; it needs its own device test. Two slots never hold the same reel (a lane index keeps its slot), so there is no second download of one reel inside a viewer to remove.
- Tests: `apps/mobile/__tests__/lib/highlight/reel-pool-options.test.ts` (iOS waits off on both option sets), `apps/mobile/__tests__/lib/highlight/reel-player-pool.test.ts` (new "start now, hitch if needed" suite: stall resume and its limits, `readyToPlay` resume, release, nudges while the buffer grows, complete and still-growing downloads skip the reload, a stalled partial download still reloads, the swipe writes the buffer options before `play()`, the start watch proven by playback moving forward; the growing-buffer case now expects a fresh player), `apps/mobile/__tests__/components/highlight-viewer/single-reel-viewer.test.tsx` (a reopen signs once; the signature cache is reset per test).

**Fixed** (review round 5)
- `apps/mobile/lib/highlight/reel-player-pool.ts`: only real stalls are nudged. Round 4's 1 s `play()` nudge also restarted playback that iOS paused on purpose (headphones unplugged, a call or audio interruption, Music taking the audio). A stop is now classed by expo-video's status after the stop settles (`STALL_RESUME_MS`): a status that is not `readyToPlay` (`loading`, the buffer ran dry) is a stall and is nudged; a stop while the item stays `readyToPlay` is the OS's pause and is never nudged. The reel stays paused and shows it: the pool sets an `osPaused` intent, reported as `paused` in the slot snapshot and by `isUserPaused()`, which the Stories viewer's Play/Pause accessibility action follows. Play (the accessibility action or the magic tap), a hold released, a swipe, the reel restarting or Try again clears it. Data coming back after a stall (`readyToPlay`) still gives one nudge; a player still stopped after it is then treated as the OS's pause. Logged as `[reel-pool] os_pause`.
- `apps/mobile/lib/highlight/reel-player-pool.ts`, `use-reel-player-pool.ts`: AppState `inactive` (Control Center, Siri, the notification shade, a call banner) is a separate pool flag (`setInactive`). It does not pause the reel, but nothing is nudged, resumed or escalated while it lasts (the start watch's clock waits too); `active` clears it. A reel whose data came back, or that the OS paused, while inactive shows paused once active instead of being restarted.
- `apps/mobile/lib/highlight/reel-player-pool.ts`: nudges are capped at `STALL_NUDGE_MAX` (10) per stall, and a mid-play stall watch hands a stall that makes no progress over to the recovery ladder. When neither `currentTime` nor `bufferedPosition` moves for `STALL_ESCALATE_MS` (15 s) while the visible reel is meant to play and is stalled (not the athlete's or the OS's pause, not inactive, backgrounded, suspended or held), it is reloaded (skipped when the buffer already holds the whole reel), then given a fresh player, then handed to the page (re-sign, then the cannot-play note with Try again), with recovery reason `playback_stall` and a `[reel-pool] stall_stuck` log carrying `complete`. A slow download that still moves resets the clock and never escalates. The mid-play ladder level is kept across playing frames (a reel that keeps stalling ends at Try again); a new page or Try again starts it over. A reload restarts the reel from the top.
- `apps/mobile/lib/highlight/use-my-highlight.ts`, `apps/mobile/components/highlight-viewer/use-reel-page.ts`: `useMyHighlight` now returns `signedAt` (the cached signature's own time when it came from the signature cache) and `signMaxAgeMs` (`REEL_SIGN_REUSE_MS`), and the viewer page passes both to `pool.offer`, which used to stamp the offer as signed now. A URL taken from the cache up to 45 minutes after it was signed is no longer treated as fresh.
- Tests: `apps/mobile/__tests__/lib/highlight/reel-player-pool.test.ts` (the round 4 stall test now expects the nudge cap and a reload after `STALL_ESCALATE_MS`; a new round 5 suite: OS pause at `readyToPlay` gives no nudge and a paused snapshot, resuming it by Play and by a hold, a late `loading` turning it into a stall, data back then still stopped, inactive gives no pause, nudge or escalation and data back while inactive shows paused, the start watch waits while inactive, the cap, a slow but progressing download and slowly creeping playback never escalate, the full mid-play ladder, a complete buffer skipping the reload, Try again restarting the ladder, holds, sheets and the background stopping the watch), `apps/mobile/__tests__/lib/highlight/use-reel-player-pool.test.tsx` (AppState `inactive`, `background` and `active` wiring), `apps/mobile/__tests__/lib/highlight/use-my-highlight.test.tsx` (`signedAt` and `signMaxAgeMs`, a cache hit keeps the original time), new `apps/mobile/__tests__/components/highlight-viewer/use-reel-page-offer.test.tsx` (the offer carries them).

**Added** (round 6, play / pause; owner request 2026-12-11)
- `apps/mobile/components/highlight-viewer/stories/stories-paused-glyph.tsx` (new): a centred play glyph (64 pt `ON_MEDIA.badge` ground, `ON_MEDIA.text` Play icon, 4 pt corners, static, no motion) over the visible reel while it is paused, by the athlete or by the OS (round 5's OS pause now has a visible state). Not during a hold (the hold hides the chrome and is its own pause), not over a message, a failed player or C-V10. Part of the chrome (it leaves with the shell's zoom and dismiss), takes no touches and is hidden from a screen reader (the Play button and the layer's Play action carry "Play").
- `apps/mobile/components/highlight-viewer/reel-play-pause-button.tsx` (new), `viewer-header.tsx`: a 44 pt play / pause button left of mute in the Stories top row (same size and `ON_MEDIA.scrim` style as mute, label "Play" or "Pause" from `VIEWER_COPY`), only when the page passes `playback`. It toggles the athlete's pause (it also ends an OS pause), fades with the chrome during a hold, and its touch never reaches the tap zones (the gesture layer sits behind the face). Auto-advance stays blocked while paused; playing a reel that ended while paused moves on.
- `apps/mobile/components/highlight-viewer/stories/use-stories-viewer.ts`: a tap anywhere on a paused reel (no hold, no screen reader) plays it instead of moving; playing reels keep the tap zones (right next, left previous). With a screen reader the taps are unchanged. The model exposes `held` and `togglePlayback`; `stories-face.tsx` and `stories-viewer.tsx` wire the glyph and the button.
- Tests: a "play / pause (jits-19w7.5 round 6)" suite in `apps/mobile/__tests__/components/highlight-viewer/stories-viewer.test.tsx` (no glyph while playing, OS pause shows the glyph and Play and a tap plays without moving, the button pauses and plays, an ended reel moves on when played, the button ends an OS pause, a hold hides the glyph and the button with the chrome, a hold never plays a user pause, the glyph is display only on the badge, a swipe ends the pause, the screen reader path); the top row test now expects play / pause, mute, Close; four pool test titles in `reel-player-pool.test.ts` now say "reads paused (the viewer draws its play glyph)".

**Fixed** (review round 7, play / pause)
- `apps/mobile/components/highlight-viewer/stories/use-stories-viewer.ts`, `stories-viewer.tsx`: a reel that ended and holds on its last frame (single-reel mode, a screen reader, a lane waiting for its next page) showed Pause and Play did nothing. The model now follows the visible reel's end (`ended`, from the pool's `hasEnded`): the button reads Play, and Play starts the reel again from 0 (`pool.restart`) when playing it did not move to another reel; a lane page that arrives afterwards then lands at the replayed reel's end, not mid-replay. A lane reel ending still auto-advances as before.
- `apps/mobile/components/highlight-viewer/stories/stories-face.tsx`: the play / pause button shows only while the reel's own video is on the page (a source, no message, no failed player, not C-V10), the play glyph's rule. Each face reports this to the viewer (`onPlayable`), and a tap plays a paused reel only on such a page; elsewhere a tap moves as before, so a pause on a page with no video can no longer swallow the next tap.
- `apps/mobile/components/highlight-viewer/stories/use-stories-viewer.ts`: a next page that arrives while the athlete has paused the reel no longer lands; playing the reel runs the waiting move.
- Tests: a "round 7" block in the play / pause suite of `apps/mobile/__tests__/components/highlight-viewer/stories-viewer.test.tsx` (single-reel end reads Play and Play restarts, lane end still auto-advances, a screen reader lane end restarts, Play on an ended reel waiting for its page restarts and the page lands at its end, no button and a tap that moves on C-V10, no button on a single-reel message page, a page arriving while paused waits for Play).

**Fixed** (review round 8, screen reader on an ended reel)
- `apps/mobile/components/highlight-viewer/stories/use-stories-viewer.ts`, `stories-gesture-layer.tsx`: with a screen reader, the Play / Pause accessibility action and the magic tap on an ended reel read "Pause" and only toggled the pool's pause, which never plays an ended reel, so the reel stayed still. They now run the same toggle as the top row button (`togglePlayback`): a paused or ended reel plays (`play`, which runs the waiting move and restarts an ended reel that stays), a playing reel pauses. The action reads Play while the reel is paused or ended. This also lands a waiting next page when a screen reader user plays an OS-paused reel.
- Tests: a "round 8" block in the play / pause suite of `apps/mobile/__tests__/components/highlight-viewer/stories-viewer.test.tsx` (single-reel end: the action reads Play, the Play action and the magic tap restart it; lane end with a screen reader: holds, reads Play, the Play action and the magic tap restart it; a playing reel's Pause action and the magic tap still pause; an OS-paused reel holding a waiting landing lands on the Play action).

**Fixed** (round 9, Release simulator stress run)
- `apps/mobile/lib/highlight/reel-player-pool.ts`: with visible first, a reel landed on whose load the closed gate had held (a double flick, or a swipe before the previous reel played) now loads the moment it becomes the visible page. `setActive` never re-points a slot whose index is unchanged, so the held load waited for the `NEIGHBOUR_LOAD_DELAY_MS` gate timer and the poster sat for 3.1 to 3.7 s (4 of 214 forward gestures in the stress run).
- Tests: two round 9 cases in the visible first suite of `apps/mobile/__tests__/lib/highlight/reel-player-pool.test.ts` (landing on a held neighbour before the reel plays, and the double flick N to N+1 to N+2), both failing without the fix.

### Mobile: Android config for Google Play (jits-mafl.1, PR #99)

Native change: ships in the first Android build and the next iOS TestFlight build (dependency, plugin and `app.json` edits), never as an OTA alone. The `platform: "android"` invite value needs jr_be migration `20261015100000` (jr_be-ehe) on prod before an Android build talks to prod.

**Added**
- `apps/mobile/lib/invites/platform.ts`: `invitePlatform()` attributes invite calls to `android` on Android (`ios` otherwise); sent by `use-claim-runner.ts` (claim and join accept) and `use-invite-attribution.ts` (`record_invite_attribution`, which sent none before).
- `apps/mobile/plugins/with-write-storage-max-sdk.js`: caps `WRITE_EXTERNAL_STORAGE` at API 32 (`tools:replace`), the only API levels where saving a reel needs it.
- `apps/mobile/assets/notification-icon.png`: white-on-transparent Android status bar icon, wired through the `expo-notifications` plugin.
- `app.config.js`: `android.googleServicesFile` from the EAS file env var `GOOGLE_SERVICES_JSON`, else a local gitignored `apps/mobile/google-services.json`; a production Android EAS build with neither fails on purpose.
- CI bundles the mobile app for Android too (`.github/workflows/ci.yml`).

**Changed**
- `packages/shared/src/api/invites.ts`: `InvitePlatform` gains `"android"`; `platform` is required on invitee calls.
- `apps/mobile/app.json`: App Links claim exactly `/c/` and `/athlete` (`/session` dropped, Android half of jits-d3hb); `blockedPermissions` removes the photo, video, audio, external storage read, media location and overlay permissions Play would flag; `expo-media-library` asks for no granular permissions; `expo-secure-store` no longer writes Android backup rules (`configureAndroidBackup: false`).
- `apps/mobile/plugins/with-android-backup-rules.js`: excludes the `SecureStore` shared preferences from cloud backup, device transfer and full backup, so a restored device never reads values its Keystore key cannot decrypt.
- `apps/mobile/lib/notifications/register-push.ts`: `ensureAndroidChannel` is exported and called once at startup from `app/_layout.tsx`; Android emulators may register; a failed token fetch reports `token_failed`.

**Fixed**
- `apps/mobile/lib/supabase/secure-storage.ts`: a SecureStore value that cannot be decrypted on Android (restored backup, lost Keystore key) is purged and reads as signed out instead of wedging the auth gate.
- `apps/mobile/modules/instagram-reels/android/src/main/java/expo/modules/instagramreels/InstagramReelsModule.kt`: a nested block comment that broke the Android Kotlin build.

**Removed**
- `expo-video-thumbnails` (no imports). `expo-image-picker` stays (profile photos, system photo picker on Android, no storage permission) and `expo-av` stays while the dev-only audio cue spike imports it (jits-n2im.31).

### Mobile: Android UX fixes (jits-mafl.2, jits-mafl.2.1, jits-3dc2)

JavaScript only (OTA-eligible); it only matters once an Android build exists. Rebased onto development (PR #100). Cancelling Google sign-in (M10) was already silent on development (`lib/auth/auth-context.tsx`, `google-sign-in-result.test.tsx`), so this section carries no Google change. The status bar over media fix (jits-mafl.2.2) edits `app/_layout.tsx` and lands separately.

**Added**
- `components/ui/use-sheet-back-handler.ts` (`useSheetBackHandler`): while a gorhom sheet this component presented is open, the Android hardware back closes it once (further presses during the close are swallowed, an 800 ms watchdog recovers a close that never reports) and never reaches the screen behind; swallowed while the sheet is busy. Used by `Sheet` / `SheetContent`, `FormSheet`, the notification panel, the pre-share sheet, the drift prompt (back = swipe down: dismissed, still live) and Your numbers; guard tests keep every `BottomSheet` / `BottomSheetModal` on it with `onChange` and `onDismiss` wired.
- `lib/permissions/permission-request.ts` (`trackPermissionRequest`, `permissionRequestInFlight`, `permissionDialogBackgroundGuard`): the system permission prompt counter. Location, the recorder's camera and microphone (`lib/video/use-video-recorder.ts`), the face-off camera card (`lib/video/capture-permissions.ts`), the timekeeper's post-accept asks (`components/match-flow/crew/use-post-accept-permissions.ts`) and the write-only Photos ask (`lib/highlight-share/save-photos.ts`) are all tracked.
- `lib/invites/claim-back-guard.ts`: the claim screen (`app/(app)/invite/claim.tsx`) consumes the Android back while the claim is checking, locating, claiming or saving the date of birth.
- `lib/layout/android-keyboard-height.ts` (`useAndroidKeyboardHeight`).
- `PRECISE_LOCATION_TITLE_ANDROID` / `PRECISE_LOCATION_COPY_ANDROID` (`packages/shared/src/utils/invite-copy.ts`): the Android path to "Use precise location", shown by the Go Live precise sheet on Android; iOS copy unchanged.
- Tests: `__tests__/lib/permissions/prompt-sites-tracked.test.ts`, `__tests__/components/highlight-viewer/viewer-improve-sheet-back.test.tsx` and the jits-3dc2 cases in `__tests__/lib/match-flow/use-timekeeper-presence.test.ts`.

**Fixed**
- Android approximate location can be upgraded: `readLocationOnce` (`lib/invites/location.ts`) asks once for precise location when only approximate is granted and the OS can still ask, only for the Go Live flow (`upgrade: true`). At most one system prompt per call; a hung dialog reads with the approximate grant.
- Android permission dialogs no longer take a live athlete offline (jits-3dc2): the AppState "background" a runtime permission dialog emits is ignored while a request is in flight by `use-arena-live`, `use-online-presence`, `arena-store`, `use-live-drift-check`, `upload-background-notice` and now the seated timekeeper's beat (`lib/match-flow/use-timekeeper-presence.ts`: no background beat, so the athletes do not see AWAY while the timekeeper answers the camera prompt). Android only; a request stops counting after 30 s; Home pressed with the dialog up replays each owner's background branch 1 s after the dialog settles.
- A sheet closed by Android back while it is still presenting closes cleanly instead of sticking (jits-mafl.2.1).
- Keyboard under Android edge-to-edge: Profile setup, Feedback and Delete account use `KeyboardAvoidingView` behavior `height` on Android; `SearchSelect` pads its results list by the Android keyboard height. A guard test keeps every `KeyboardAvoidingView` on an Android behavior.

**Removed**
- `components/highlight-viewer/use-sheet-back.ts` and its use in the reel viewer's report and improve sheets: it registered a second back handler around `FormSheet` that closed by state, bypassing the sheet's own handler. `FormSheet` owns the back now; `useHighlightRating` drops `closeSheet` and `ContentReportSheet` drops `onBusyChange`, which only that wrapper used.

### Shared, Web, Mobile: minimum age raised to 18

The owner decided on 2026-12-11 that the minimum age is 18, matching TERMS.md 3.1 and PRIVACY_POLICY.md section 19 (both unchanged). Every client age gate and every piece of age copy now reads one shared constant, `MIN_AGE = 18`. JS only (OTA-eligible); no native or backend change. The server's invite claim (`claim_challenge_invite`) still refuses only under 16, so until a jr_be follow-up raises it the client is the stricter check. No forced sign-out or data migration for existing 16 and 17 year old accounts (owner decision pending). Mobile Edit Profile grandfathers them: an existing (non-pending) athlete's stored date of birth, left unchanged, passes the identity step with no under-age error, so they can still edit their name, gender, weight, Instagram and gym; only a new or changed date of birth is checked against 18. New users (setup, pending accounts, invite setup, the claim date of birth step) keep the strict 18 gate.

**Added**
- `packages/shared/src/utils/age.ts`: `MIN_AGE`, `checkDateOfBirth` and `utcTodayYmd` (moved from `invite-copy.ts`, exported from `@jits/shared/utils` as before), and `minAgeCutoffYmd`, the latest accepted date of birth on the UTC date (29 February becomes the 28th when the cutoff year has no 29th). A 29 February birthday turns 18 on 1 March in a non-leap year, a day stricter than Postgres `date + interval`, so the client never accepts a date the server refuses.
- `packages/shared/src/utils/age.test.ts`: 17 years 364 days refused, exactly 18 accepted, 16 and 17 refused, leap-day birthdays and the cutoff helper.

**Changed**
- `packages/shared/src/utils/invite-copy.ts`: `UNDERAGE_COPY` and `DOB_REQUIRED_COPY` say 18, built from `MIN_AGE`.
- `apps/web/lib/profile-setup/signup-form-validation.ts`: `isAtLeast16` renamed `isAtLeastMinAge` (18); new `MIN_AGE_COPY` ("You must be at least 18 years old."). Used by `/signup` and `apps/web/components/auth/eua-form.tsx`.
- `apps/web/lib/invites/outcome-copy.ts`: the underage outcome title reads "18 and over".
- `apps/mobile/lib/profile-setup/validation.ts`: `isAtLeast16` renamed `isAtLeastMinAge` (18). New `isDateOfBirthAccepted(dateOfBirth, storedDob)`: an unchanged `storedDob` passes, anything else must be 18 or older. `isIdentityComplete` takes an optional `storedDob` and uses it, so in Edit Profile a birthdate changed to another under-18 date is refused while the unchanged stored one is grandfathered.
- `apps/mobile/components/profile-setup/setup-wizard.tsx` and `identity-step.tsx`: the wizard passes the athlete's saved date of birth as `storedDob` only when editing (an existing, non-pending athlete); the identity step forwards it to the gate and the picker.
- `apps/mobile/components/profile-setup/date-of-birth-picker.tsx`: the picker's latest selectable date is the 18th birthday on the UTC date (`minAgeCutoffYmd`, no longer rolling 29 February over to 1 March); helper and error read "You must be at least 18 to compete." (`MIN_AGE_PICKER_COPY`). New optional `storedDob`: the unchanged stored date shows no under-age error. The maximum date stays the 18 cutoff even in Edit Profile, so no different under-18 date can be picked; a stored date later than the cutoff opens the picker clamped to the cutoff (never handing the native picker a value past its maximum), and that clamped opening date is not committed unless the athlete moves off it (iOS Done without moving, or Android OK on the cutoff, keeps the stored date).
- `apps/mobile/app/invite-setup.tsx`: uses `isAtLeastMinAge` and the shared `UNDERAGE_COPY` instead of a local 16 copy.
- `STORE_LISTING.md`: Google Play target audience 18 and over; iOS notes the 18 minimum and flags the App Store Connect age rating for owner review.
- Tests updated to the 18 boundary on shared, web and mobile, with 17 year old and leap-day cases, plus Edit Profile grandfathering: an unchanged stored under-18 date passes with no error, a change to another under-18 date is refused, a change to 18+ is accepted, new-user setup under 18 is still refused, and the picker's clamped opening date is not committed.

### Web /gyms: list only gyms with members or sessions (jits-jtqh)

`loadGymsWithSessions` (behind `getGymsWithSessions` and `getGymsWithSessionsResult`, used by web `/gyms`) read every active gym, which PostgREST caps at 1,000 rows and production will exceed (about 8,700 seeded gyms), silently cutting the list off alphabetically. Data layer only; the return shape is unchanged and no page code changed. Mobile does not call these functions.

**Changed**
- `packages/shared/src/api/queries.ts`: the candidate gyms are the union of `get_gym_member_counts` rows and active/scheduled session gym ids; only those are read, by id (`in("id", ...)`, `status = 'active'`), in parallel chunks of the new exported `GYM_LIST_ID_CHUNK` (100). A gym with no members and no sessions is no longer in the list (it is found through gym search). Unlisted, merged and inactive gyms stay out through the status filter. A failed `get_gym_member_counts` read is now fatal for `getGymsWithSessionsResult` (it used to degrade counts to 0), because the counts now decide which gyms are listed; the legacy `getGymsWithSessions` still returns whatever it built.
- `packages/shared/src/api/queries.test.ts`: directory composition tests (empty, members only, sessions only, both, status filter, chunking with merge and sort, one failed chunk) and the existing tests updated to the new candidate rule.

**Fixed** (review follow-up)
- `packages/shared/src/api/queries.ts`: gyms with a `gym_managers` row are candidates too, so the manager of a gym with no members and no sessions keeps the link from `/gyms` to `/gyms/<id>/manage` (web has no gym search; the finder only filters this list by city, so the earlier "found through gym search" note was wrong). `gym_managers` is readable by every authenticated user and `/gyms` runs behind `requireAthlete()`, so every managed gym is listed for everyone. A failed managers read is fatal for `getGymsWithSessionsResult`.
- `packages/shared/src/api/queries.ts`: sessions add a gym to the candidates only when live (`active`, ending in the future) or upcoming (`scheduled`, starting in the future), the same test the counts use (new `gymListSessionState`), so stale sessions no longer list empty gyms.
- `packages/shared/src/api/queries.ts`: `getGymsWithSessionsResult` skips the chunked gyms reads when the sessions, member-count or managers read already failed; the legacy `getGymsWithSessions` still reads them and returns what it built.
- Known limit, documented in code and filed as jits-f4ll: `get_gym_member_counts` returns a table, so it and the sessions and managers reads are each capped at PostgREST's 1,000 rows.
- `packages/shared/src/api/queries.test.ts`: managed gym listed, stale sessions not listed, and no gyms read after a failed sessions, member-count or managers read (legacy still reads).

### Mobile: no client-side fetch of every active gym (jits-jtqh)

PostgREST caps a response at 1,000 rows and production will hold about 8,700 seeded gyms, so no mobile code path reads the whole active gym list any more. JS only (OTA-eligible, runtime 1.1, ships with Option E); no backend change.

**Added**
- `packages/shared/src/api/gyms.ts`: `getGymInstagramHandle(supabase, gymId)`, a single-row `gyms.instagram_handle` read by id (null on no handle, no row, an error or a throw).
- `apps/mobile/lib/profile-setup/use-picked-gym-handle.ts`: reads the stored handle of a gym whose source carried none (the inviter's gym from `get_my_inviter_gym`, marked `SelectedGym.handleUnknown`; or Edit Profile's `primary_gym_id` when the current gym read failed), and the wizard shows it as a pick with a handle would (read-only for a member; a manager who already typed keeps the typed value). Search rows and the current gym read carry the handle, so their null means none and is never read. A found handle is kept for the wizard's life; a null (none or a failed read) is not, so the next pick of that gym reads again. A read for a gym picked before the current one, or finishing after unmount, is dropped.
- Tests: `apps/mobile/__tests__/components/profile-setup/picked-gym-handle.test.tsx`, `apps/mobile/__tests__/components/admin/member-gym-owner-section.test.tsx`, and `getGymInstagramHandle` cases in `packages/shared/src/api/gyms.test.ts`.

**Changed**
- `apps/mobile/lib/profile-setup/use-setup-data.ts`: the active gym list query and `SetupBootstrap.gyms` are gone. City suggestions come from `gym_city_suggestions` first; when the RPC errors, is missing (an older backend) or returns no rows, the City field offers a static list of eight major North American metros instead (`FALLBACK_CITY_SUGGESTIONS`, labels copied verbatim from `NA_CITIES`, a test keeps them in step). It never falls back to a gym list read, and typing searches the offline city list as before.
- `apps/mobile/lib/profile-setup/gym-instagram.ts`: `gymInstagramField(gymId, gym, access)` takes the selected gym (its own stored handle) instead of a gym list; `SetupWizard` lost its `gyms` prop.
- `apps/mobile/components/admin/member-gym-owner-section.tsx`: the Admin > Members gym-owner picker searches listed gyms on the server (`useListedGymSearch`, `search_gyms` with listed-only, 2+ letters) instead of filtering a full list; gyms the member owns are still left out. `useAdminMembers` no longer loads gyms.

**Fixed**
- A gym manager who picked the inviter's gym in setup saw a blank gym Instagram field, and submitting it cleared the gym's stored handle; the field now shows the stored handle.

**Removed**
- `packages/shared/src/api/queries.ts`: `getAllGyms` and its `GymOption` type (no other caller, web included), with `packages/shared/src/api/get-all-gyms.test.ts`.

### Shared city list: every label is "City, Region, Country" (jr_be-3252)

jr_be's `parse_city_label` (the `search_gyms` city tier and the gym seed loader) only accepts labels with exactly three ", " parts, so an athlete who picked "Washington, D.C., DC, USA" got no city tier in gym search. JS only (OTA-eligible).

**Fixed**
- `packages/shared/scripts/generate-na-cities.mjs`: keeps only the part of a raw city name before its first comma, then `packages/shared/src/geo/na-cities.ts` was regenerated. Four labels changed: "Washington, D.C., DC, USA" is now "Washington, DC, USA" (which also lets the curated "Washington, DC" metro boost apply), "New Century, KS, KS, USA" is "New Century, KS, USA", "Stambaugh, Iron River, MI, USA" is "Stambaugh, MI, USA" and "Boquerón, Cabo Rojo, PR, USA" became "Boquerón, PR, USA".
- `packages/shared/scripts/generate-na-cities.mjs`: labels that differ only by accents or case keep one entry (the one from a raw name with no comma qualifier, else the first seen), so the cut "Boquerón, PR, USA" is dropped and the existing "Boqueron, PR, USA" stays; `geo.test.ts` asserts no accent or case duplicates.
- `apps/mobile/lib/profile-setup/signup-location/match-city.ts`: the DC geocoder alias now maps "Washington D.C." to the new "Washington" label.
- `packages/shared/src/geo/geo.test.ts`: asserts every `NA_CITIES` label has exactly three parts and that "washington" and "dc" find Washington, DC first.

### Mobile profile setup: City suggestions by gym count (jits-n1f3)

Before the athlete types, the City field suggested up to 30 distinct gym cities in alphabetical order, built from a full client-side fetch of every active gym (which PostgREST caps at 1000 rows once gyms are seeded). JS only (OTA-eligible). Needs the jr_be `gym_city_suggestions(p_limit)` RPC; without it a static list of major metros is shown.

**Added**
- `packages/shared/src/api/gyms.ts`: `getGymCitySuggestions(supabase, limit = 20)` calls `gym_city_suggestions` and returns `{city_label, city, region, country, gym_count}` rows in server order. Not in the generated `database.ts` yet, so it goes through `pendingRpc`; switch to the typed call after `npm run db:types`.

**Changed**
- `apps/mobile/lib/profile-setup/use-setup-data.ts`: `cities` now comes from `buildCitySuggestions`: the RPC's `city_label` values ("Toronto, ON, Canada", busiest first), the same string a typed search result commits, so `search_gyms` tiers "In your city" either way. An RPC error (older backend), a throw or an empty list falls back to a static list of eight major North American metros (Toronto, Vancouver, Montréal, Calgary, New York City, Los Angeles, Chicago, Houston; `NA_CITIES` labels), never to a gym list read (the active gym list read is gone, jits-jtqh).

### Mobile Profile and Edit Profile: NOT LISTED YET tag, info line, gym push links (jits-6mk1.5)

Spec `specs/gym-signup-private-gyms/spec.md` 5.3, 8.8 and 10 J5; board P-GS-E2 frame 2 (the spec's `NOT LISTED YET` wins over the board's `ONLY YOU`). JS only (OTA-eligible). Needs jr_be B5 (`20261211100400_unlisted_gym_pushes`) for the pushes. The admin unlisted-gym alert link (`/settings/admin/unlisted-gyms`) opens the Admin > Unlisted gyms screen, which J7 (jits-6mk1.7) adds: J5 and J7 ship in the same OTA. Builds without this change ignore that `admin_href`, so a tap only opens the app (spec PM10).

**Added**
- `apps/mobile/components/profile/profile-meta-line.tsx`: the own Profile's meta line. While the gym is `unlisted`, the gym name carries the `NOT LISTED YET` tag (GS-5) and one info line follows (GS-22, `Teammates can join it when they search. Our team adds it to the public list.`); both go once the gym is `active`. The gym row reads as one element to screen readers (`{gym}, not listed yet, {weight}, {gender}`) and the info icon is hidden from them. Other athletes' profiles are unchanged (plain name, spec 5.3).
- `apps/mobile/lib/profile/profile-gym.ts`: `readProfileGym` reads the gym's name and status and follows a merged entry to its target (`gymDisplayName`); the merged row's own name is kept only when the target cannot be read.

**Changed**
- `apps/mobile/lib/profile/use-profile-data.ts` reads the gym through `readProfileGym`; `ProfileHeader` takes `gymStatus`.
- Edit Profile: `readCurrentGym` (`apps/mobile/lib/profile-setup/use-setup-data.ts`) reads a merged current gym as its target, and the wizard seeds `gymId` from it, so the field names and saves the gym the athlete is really on. Only an `unlisted` current gym shows the tag and GS-22 (an `inactive` one no longer does), matching Profile. An unlisted current gym already showed with its tag and GS-22 (jits-6mk1.3); now covered by tests.
- `apps/mobile/lib/notifications/handlers.ts`: `admin_href` `/settings/admin/unlisted-gyms` is accepted (exact match, next to the timekeeper reviews href) for `admin_unlisted_gym_created` and `admin_unlisted_gym_three`; `gym_published`, `gym_merged` and `gym_detached` open through `profile_href`. Every `data.type` `gym` push and both admin links are held during a match and open after the exit.

### Mobile admin: Unlisted gyms queue (jits-6mk1.7)

Admin queue for the gyms athletes typed at signup (spec `specs/gym-signup-private-gyms/spec.md` 5.5, 9.2 AQ-1 to AQ-13, 10 J7; board P-GS-E3). Needs jr_be B6 (`admin_*` unlisted-gym RPCs, `20261211100500`) on the backend first. OTA-eligible (JS only).

**Added**
- `apps/mobile/app/(app)/settings/admin/unlisted-gyms.tsx`: the queue (`{g} groups · {n} athletes`, intro, group rows with the athlete count, AQ-4 line, `OWNER OR COACH` tag and amber `Likely match`), empty and loading states, and Recent merges (last 20) with Undo behind `Undo this merge?`. After an undo that kept the claimant's manager grant on the target (`claimant_manager_kept`), it offers `Remove {name} as manager?` (`removeGymManager`). Re-reads on focus.
- `apps/mobile/app/(app)/settings/admin/unlisted-gyms/[gymId].tsx`: group detail with entry ticks (all on), athletes per entry with Detach (AQ-13 confirm and toast), the `Keep this entry` survivor radio, `Public name` / strict `City` / `Instagram` prefilled from the busiest entry, and `Publish as new gym` (AQ-9 confirm with `Make {claimant} a manager`, sent atomically as `grantManager`), `Merge into existing gym` (listed-only search, AQ-10 confirm with the push preview) and `Rename only`. A publish refused with `gym_exists` opens the merge confirm on that listed gym. The confirms are panes in place of the form, not stacked Modals.
- `apps/mobile/lib/admin/`: `unlisted-gyms-copy.ts`, `unlisted-gym-selection.ts` (ticks, survivor, claimant, prefill), `use-unlisted-gym-queue.ts`, `use-unlisted-gym-group.ts`, `use-listed-gym-search.ts`; every write has a ref double-tap guard and an AQ-12 toast.
- `apps/mobile/components/admin/`: `unlisted-gym-group-row.tsx`, `gym-merge-row.tsx`, `unlisted-gym-entry-card.tsx`, `unlisted-gym-group-form.tsx`, `unlisted-gym-publish-pane.tsx`, `unlisted-gym-merge-pane.tsx`, `likely-match-line.tsx`.

**Changed**
- `apps/mobile/app/(app)/settings/admin.tsx`: `UNLISTED GYMS` is the top hub entry.
- `packages/shared/src/api/gyms.ts`: `adminUndoGymMerge` also returns `cleared_staff_claim_athlete_id` and `claimant_manager_kept` (B6 review round 1).
- Review round 1: after `gym_exists` the merge search starts from the typed name and the confirm, push preview and toast switch to the listed gym's stored name; the survivor and claimant follow the server order (`created_at`, then `gym_id`) and only count a claimant still on their entry; a requested manager grant that did not happen (`manager_granted` false) is toasted; a group handled elsewhere (`gym_not_found` / `gym_not_unlisted`) toasts and returns to the queue, and other failed re-reads show Retry above the group; group detail lifts the form above the keyboard; `The entry becomes a redirect.` for one entry, no push sentence on publish when no athlete gets one; AQ-14 remove-manager copy; `Couldn't search gyms.` with Retry in the merge search; `Keep this entry` is a round radio; ticks lock during a write; the queue spinner shows on the first load only.

### Mobile invite setup: Join {inviter} at {gym}, plus signup polish (jits-6mk1.4)

Spec `specs/gym-signup-private-gyms/spec.md` 5.2, 8.4, 9.1 and 10 J4; owner decisions of 2026-12-10. JS only (OTA-eligible). Needs jr_be B4 (`get_my_inviter_gym`, `set_my_home_gym('existing')` accepting the active inviter's unlisted gym).

**Added**
- `apps/mobile/components/profile-setup/inviter-gym-choice.tsx`: invite setup's Home Gym choice above Get Started: `Join {first name} at {gym}` (GS-24, `{City, Region}` line, `NOT LISTED YET` when unlisted), selected by default, or `Free agent (no gym)`; radio rows with the one selected treatment.
- `apps/mobile/lib/profile-setup/use-invite-home-gym.ts`: `get_my_inviter_gym` once attribution is recorded (straight away with no pending invite on the device); any error settles as no gym. Save tapped during the lookup waits up to 3 s (`INVITER_GYM_WAIT_MS`) with the button busy: a gym that arrives is shown first and announced to screen readers, and nothing is saved; no answer saves free agent.
- After `Use my location` fills City, the Home Gym picker opens on `In your city` (board L1 phone 3), only once any City search Modal has fully dismissed (iOS `onDismiss`, `CITY_DISMISS_FALLBACK_MS` 1 s fallback), only while City holds the prefilled label and no gym is picked, never after the silent already-granted prefill, and never after Back. Opened this way the search is not focused (no keyboard over the city rows); a manual open focuses it.
- `SearchSelect` and `CityAutocomplete` take an optional `onDismiss` (the RN Modal's, iOS only). `SearchSelect` and `GymPicker` take `autoFocusSearch` (default true). `IdentityStep` takes an optional `beforeContinue` slot, `continueLabel` and `continueBusy`.
- `apps/mobile/lib/invites/use-invite-attribution.ts`, `apps/mobile/lib/profile-setup/use-invite-save.ts`, `apps/mobile/lib/profile-setup/invite-setup-values.ts`: invite setup's attribution and wrong-code redirect, Save, and starting values, split out of the screen (no behaviour change).

**Changed**
- `apps/mobile/app/invite-setup.tsx`: saves the chosen gym through `set_my_home_gym` instead of forcing free agent; no inviter gym or an error keeps today's free agent with neutral save copy. The final button reads `Get Started`.
- `packages/shared/src/gyms/title-case.ts`: words with a capital after the first letter are kept as typed (`McDonald`, `CrossFit`, `iSport`, `McDONALD`); everything else is re-cased, including the keyboard's single leading capital (`Atos Bjj` to `Atos BJJ`, `Gracie Barra Of Toronto` to `Gracie Barra of Toronto`); `St`, `Mt` and `Ft` read as words, not acronyms (`Mt Royal`); a letter after a single-letter elision apostrophe is capitalised (`O'Neil's`, `D'Arce`), possessives stay lower (`Joe's`).
- `apps/mobile/lib/profile-setup/gym-copy.ts`: the Join card drops the count with 0 active athletes (`Ronin BJJ · not listed yet. Join them?`); the empty-city hint and gym save failure are now copy deck GS-26 and GS-27. `SHOW_INVITER_GYM_ROW` stays on (owner decision).

**Fixed**
- `use-new-gym-preview.ts`: a timed-out preview also drops the last shown cards, so stale cards never return while the next preview is pending.
- `SearchSelect`: the hint an opening starts with is announced once and is no longer also a live region (TalkBack read it twice); a hint that arrives later stays a polite live region.
- New gym sheet: GS-12 `We tidy capitals for you` shows only when the capitals were actually changed.
- Date of birth: one tap opens the picker while a text field has the keyboard up (the keyboard is dismissed first; the sheet is presented once it has hidden, 400 ms fallback); a second tap while it hides opens it only once.
- Invite setup: the no-pending gym lookup never runs once a wrong or throttled code redirect has started.
- `use-setup-submit.ts`: `hasGymField` is in the submit callback's dependencies, so the error copy follows a gym choice that appears after mount.

### Mobile signup location card: prefill City from device location (jits-6mk1.10)

Spec `specs/gym-signup-private-gyms/spec.md`, Addendum: location at signup; boards P-GS-L1 and P-GS-L2. JS only (OTA-eligible), but on iOS the card shows only on build 30 and later, the first binary whose location purpose string covers signup (jits-6mk1.11); builds 29 and older keep the type-your-city flow.

**Added**
- `apps/mobile/components/profile-setup/signup-location-card.tsx`: the card at the top of "Where you train", above City: `Find your city and gyms near you`, `We use your location once to fill in your city. You can change it.`, `Use my location` (the step's one red button; Get Started is drawn neutral while the card shows) and `Type my city`.
- `apps/mobile/lib/profile-setup/signup-location/use-signup-location.ts`: one check when the step first shows in a first-time setup with an empty City. Permission already granted: no card, one silent fix prefills City on a match. Askable: the card; `Use my location` asks once (`readLocationOnce`, 30 s prompt and 10 s fix budgets), reverse geocodes on the device (`reverseGeocodeAsync`, 10 s) and prefills the matched label, tagged `From your location`. Don't Allow, timeout, error, no match and `Type my city` all open the City search focused with the neutral hint `No problem. Type your city.` Not askable or location services off: no card. Never re-asks during the signup, never links to Settings; a city typed meanwhile is never overwritten. The fix is not stored or sent.
- `apps/mobile/lib/profile-setup/signup-location/match-city.ts`: geocode to `na-cities` label (region names and codes, ISO or named country, accent and Saint/St. folding, New York to New York City); no fuzzy guesses.
- `apps/mobile/lib/profile-setup/signup-location/build-gate.ts`: `SIGNUP_LOCATION_MIN_IOS_BUILD = 30`, read from the native build number (`expo-application`), which no OTA can change. Android is not gated (no purpose string); dev builds always show the card.
- `apps/mobile/lib/profile-setup/signup-location/events.ts`: the nine `signup_location` events as Sentry breadcrumbs only; the backend `log_location_event` has no such event (follow-up), so nothing is sent there.
- Review round 1: answering the card (either button) sets the AsyncStorage flag `signup_location_asked`, so the card never shows again on the device (Android 11+ keeps `canAskAgain` true after a denial); a late outcome after Back never opens the City search, and leaving the step closes it and drops the hint; the whole Use my location attempt is capped at 45 s (`REQUEST_LOCATION_TIMEOUT_MS`); the hint is announced to VoiceOver (queued) when the card opens the search; only the card title is a header. City matching: `Washington` in DC finds `Washington, D.C., DC, USA`, and ISO `PR` (Puerto Rico) maps to USA, region PR.
- `SearchSelect` takes an optional neutral `hint` (`-hint`, ink-2, polite live region) above the results; `CityAutocomplete` passes `open`, `onOpenChange` and `hint` through; `TrainingStep` takes `cityAssist`.

### iOS location purpose string covers signup (jits-6mk1.11)

Native change: needs a TestFlight build (an OTA cannot carry it). Version and runtime stay 1.1; the next production build is 30 (EAS-remote `autoIncrement`, last was 29), and the signup location card (jits-6mk1.10) shows only from that build.

**Changed**
- `apps/mobile/app.json`: `expo-location` `locationWhenInUsePermission` (iOS `NSLocationWhenInUseUsageDescription`) is now "ELO RATED uses your location to fill in your city and show gyms near you when you sign up, and when you go live or challenge someone so your match starts on the same mat." (spec `specs/gym-signup-private-gyms/spec.md`, Addendum: location at signup). Pinned by `apps/mobile/__tests__/app-json-native.test.ts`.
- No `NSLocationTemporaryUsageDescriptionDictionary` (precise-location purpose string): expo-location 19 exposes no temporary full accuracy request, so the key would never be read; reduced precision is accepted for a city.

### Mobile setup step: city first, gym search picker, New gym sheet, atomic submit (jits-6mk1.3)

"Where You Train" for the unlisted-gyms signup (spec `specs/gym-signup-private-gyms/spec.md` 5.1, 9.1 and 10 J3; boards P-GS-E1 to E4). Fixes the "No matches." dead end of jits-avvg. Needs jr_be B3 and B4 (`search_gyms`, `preview_new_gym`, `set_my_home_gym`, `get_my_inviter_gym`, `log_gym_city_unsupported`) on the backend first. OTA-eligible (JS only).

**Added**
- `apps/mobile/components/profile-setup/gym-picker.tsx`: the Home Gym picker on `search_gyms` (server order, never re-sorted): sections `In your city · {City, Region}`, `Nearby`, `Other cities`, a city line on every row, `NOT LISTED YET` on unlisted rows; pinned in every state (zero results, loading, error) `Use "{typed}" as a new gym` (2+ characters), the inviter's gym as `Join {first name} at {gym}` (setup only, from `get_my_inviter_gym`), and `Free agent (no gym)`.
- `apps/mobile/components/profile-setup/new-gym-sheet.tsx` and `new-gym-preview-cards.tsx`: the New gym sheet: title-cased name (`titleCaseGymName`), strict list city prefilled from the step's city only when it is a list label (Required), optional gym Instagram, `I own or coach here`, and the `preview_new_gym` cards in spec order (listed exact with `Use this` and the primary disabled, `Join them?` / `Edit name`, `Did you mean?`, blocked copy under the name). Nothing is written in the sheet; the draft is stored on the step. An unsupported city shows GS-14 and is logged once per sheet session with `log_gym_city_unsupported`.
- `apps/mobile/components/profile-setup/home-gym-status.tsx`: the field's GS-21 value, GS-1 / GS-2 / GS-22 helper and `NOT LISTED YET` tag.
- `apps/mobile/lib/profile-setup/gym-copy.ts` (copy deck GS-1 to GS-24), `use-gym-search.ts` (loading at once, 200 ms debounce, 1-character queries browse the city), `use-new-gym-preview.ts`, `use-inviter-gym.ts`.
- `EloField` and `InstagramField` take an optional caps `tag` ("Required", "Optional"); an `EloField` error is announced (`accessibilityRole="alert"`, polite live region).
- `apps/mobile/components/ui/search-select.tsx`: an optional `pane` (`{ content, onBack }`) drawn inside the open overlay in place of the search, so a second screen never needs its own Modal; Android back calls `onBack`. A `SearchSelectOption` may set `selected` (the inviter's pinned row shows its check).

**Changed**
- `apps/mobile/components/profile-setup/training-step.tsx`: City is the first field; Home Gym is disabled with `Pick your city first.` until City has a value; picking a gym no longer fills City; Gym Instagram follows Home Gym and is hidden for a new gym (its handle is in the sheet). A `header` slot above City is reserved for the signup location card (jits-6mk1.10).
- `apps/mobile/lib/profile-setup/use-setup-submit.ts`: the athletes write no longer carries `primary_gym_id` / `free_agent`; the gym is set by ONE `set_my_home_gym` call (free agent, existing, or new) after it, then the gym Instagram (picked gyms only), waiver and activation check as before. A refusal stays on the step with the spec 9.4 copy (profile saved); `gym_exists` reopens the sheet on its listed gym; a `joined` outcome toasts `You joined {name}.`; a retry after a refusal updates the row an earlier attempt inserted; a second tap while a submit runs is ignored. Invite setup's forced free agent now also goes through `set_my_home_gym('free_agent')`.
- The New gym sheet is the gym picker's second pane (review B1): opening it and Cancel back to the search never dismiss or present a Modal, so iOS cannot refuse the handoff and leave the Home Gym field dead. `Use {name}` (and `Join them`) stay disabled until the preview for the current name and city arrives; a FAILED preview does not block (the server checks again on submit), and a preview with no reply within 8 s (`NEW_GYM_PREVIEW_TIMEOUT_MS`) counts as failed, with a late reply ignored; the last cards stay visible while the next preview is pending. The waiver acknowledgement is recorded before `set_my_home_gym`; a gym refusal shown above the step clears once the gym choice changes; invite setup (no gym field) shows `Couldn't save. Try again.` for a missing backend or sign-in failure. The inviter row sits behind `SHOW_INVITER_GYM_ROW` in `training-step.tsx` (pending owner decision).
- `apps/mobile/lib/profile-setup/use-setup-data.ts`: reads the athlete's current gym whatever its status (an unlisted gym shows with its tag in Edit Profile); the active gym list now only feeds the City suggestions.
- `isTrainingComplete`: a New gym needs its draft; the hidden gym handle is not checked for it.

**Fixed**
- `packages/shared`: J1 review nits: the URL rule's TLD lookahead is `[\p{L}\p{Nd}\p{Nl}_]` (², ① and ¼ are not word characters to PostgreSQL `\y`), and `gen-gym-parity.mjs` writes its U+2028 input escaped.

### Shared: unlisted gyms API, normalizer, ranking and status helpers (jits-6mk1.1)

Shared layer for the unlisted-gyms signup (spec `specs/gym-signup-private-gyms/spec.md`, 10 J1; backend epic jr_be-8csw). No screen uses it yet (J3 to J7). OTA-eligible (JS only).

**Added**
- `packages/shared/src/gyms/` (export `@jits/shared/gyms`): `normalize.ts` (a line-for-line port of the jr_be SQL normalizer: `normalizeGymName`, `gymCoreKey`, `gymCoreStrip`, `gymCityKey`, `foldGymText`, `parseCityLabel`, `buildGymCityLabel`, `formatGymCityLabel`, `gymRefCity`, `isGymNameSane`, `newGymEntryProblem`, `GYM_NORMALIZER_VERSION`), `trigram.ts` (a port of pg_trgm `similarity` / `word_similarity`, float4-exact), `rank.ts` (`rankGyms` mirrors `search_gyms` tiers and order, `rankDidYouMean` mirrors `preview_new_gym.did_you_mean`), `title-case.ts` (`titleCaseGymName`, spec 8.4), `status.ts` (`GymStatus`, `isListedGym`, `isUnlistedGym`, `isMergedGym`, `resolveGymId`, `resolveMergedGym`, `gymDisplayName`, `formatGymOptionLabel`, `canPickGym`).
- `packages/shared/src/gyms/normalize-cases.json`: the spec 6.3 fixture, the same 11 rows as jr_be pgTAP 189.
- `packages/shared/src/gyms/__fixtures__/parity-cases.json` + `packages/shared/scripts/gen-gym-parity.mjs`: outputs captured by running the jr_be SQL (migrations `20261211100000`, `20261211100200`, and B4's `20261211100300` redefinitions of `_gym_clean_name`, `_gym_new_entry_problem` and `preview_new_gym`) on a scratch PostgreSQL 15; `gyms.test.ts` asserts the TypeScript port equals them (73 names incl. Unicode spaces, labels, name rules incl. padded and over-2000-character input, pg_trgm pairs, 260 `search_gyms` orders, 14 previews). `cleanGymName` mirrors B4's `_gym_clean_name` (PostgreSQL's `\s` class, which keeps no-break spaces).
- `packages/shared/src/api/gyms.ts` (export `@jits/shared/api/gyms`): `searchGyms`, `previewNewGym`, `setMyHomeGym`, `getMyInviterGym`, `logGymCityUnsupported`, `adminListUnlistedGymGroups`, `adminGetUnlistedGymGroup`, `adminPublishGym`, `adminMergeGyms`, `adminRenameUnlistedGym`, `adminListGymMerges`, `adminUndoGymMerge`, `adminDetachAthlete`, all `Result`-returning, with `mapGymRpcError` (spec 9.4; `gym_exists` carries `existingGymId`; `gym_changed_retry` is `GYM_CHANGED_RETRY`, retryable, and `setMyHomeGym` repeats once on it) and `mapAdminGymError` (every admin refusal but `gym_exists` is `ADMIN_GYM_ACTION_FAILED` with its hint). The B4 and B6 wrappers are typed to the jr_be contracts at B4 `84b3aa3` and B6 `7aa8212` (still in review) and isolated as PENDING; `adminPublishGym` takes `grantManager`.
- `DomainErrorCode`: `GYM_NAME_INVALID`, `GYM_NAME_BLOCKED`, `CITY_REQUIRED`, `GYM_EXISTS`, `TOO_MANY_UNLISTED_GYMS`, `GYM_NOT_SELECTABLE`, `INVALID_INSTAGRAM_HANDLE`, `ADMIN_GYM_ACTION_FAILED`, `GYM_CHANGED_RETRY`.

**Changed**
- `packages/shared/src/types/database.ts`: hand-edited to the jr_be-8csw migrations (B1, B2, B3, B5, B7): new `gyms` columns and foreign keys, `gym_merge_log`, `gym_name_blocklist`, `gym_city_requests`, `social_notifications.gym_id`, and the new functions. Regenerate with `npm run db:types` once B1 to B7 are on a local stack.
- `getAllGyms` (admin gym-owner picker) lists only `status = 'active'` gyms and returns `status`.
- `createGym` still inserts exactly `{name, city}` (an `Omit`-based payload type satisfies the new `Insert` type; the trigger fills the keys, and a backend without them would reject unknown columns).
- Mobile `useProfileData` selects the gym's `status` and returns `gymStatus`; `GymJoin` gains an optional `status`.

### Mobile UI kit: SearchSelect pinned rows, sections and async; strict city picker (jits-6mk1.2)

Kit only, for the unlisted-gyms signup (spec `specs/gym-signup-private-gyms/spec.md`, 10 J2); nothing is wired into a screen yet (that is jits-6mk1.3). Every new prop is opt-in, so existing pickers render and behave as before. OTA-eligible (JS only).

**Added**
- `apps/mobile/components/ui/search-select.tsx`: `pinnedOptions` (a list or a function of the trimmed query) drawn after the results in every state (empty query, results, zero results, loading, error; testIDs `-pinned-<value>`); option `section` (a mono caps header above each run of a section, `-section-<name>`), `subtitle` (second line), `tag` (a `MetaTag`) and `leading`; an async source: `options` (shown verbatim, no local filter) with `onQueryChange` (trimmed, deduped, "" on open), `loading` (a `textTertiary` spinner, `-loading`, stale rows kept) and `errorText` (replaces the rows and the empty hint, `-error`; pinned rows stay).
- `apps/mobile/components/profile-setup/city-autocomplete.tsx`: `strict` (list labels from `@jits/shared/geo` only: no free text, no `Use "..."` row, Done never commits, non-list suggestions hidden), `onNoMatch(query)` (once per distinct unmatched query of 2+ characters, against the loaded list), `noMatchesText` and `testID`.
- `apps/mobile/components/ui/native-select.tsx`: `pinnedOptions` passthrough; options accept the new fields.
- `apps/mobile/lib/profile-setup/load-city-dataset.ts`: the lazy city-list import, split out so tests can mock it.
- `SearchSelect` controlled open: `open` / `onOpenChange` (both modes report open and close requests) and `initialQuery` (the query an opening starts on, reported through `onQueryChange`), so a parent can close the picker for a sheet and reopen it with the typed query kept (spec 5.1 step 4).

**Changed** (independent review)
- `SearchSelect` rows without a subtitle are at least 44 px tall (`min-h-[44px]`; `min-h-11` was 38.5 px at rem 14). This also applies to every existing picker.
- `SearchSelect` reports the opening query exactly once per opening, even when it equals the last report (reopen to retry, Cancel back to the same query): a trigger open reports in the same event as the open, so a parent that derives rows from the query never renders one frame of the previous query's rows on reopen, and a parent-driven open reports from the open-edge effect.
- `SearchSelect` keys rows by index, so a section that recurs out of order or a value in two sections never clashes; the error copy is a polite live region.
- `CityAutocomplete` scans the list once per query (rows and the no-match check share it), builds the label set only in strict mode, and in strict mode shows the spinner instead of the no-match copy while the list is still loading.
- Tests: `apps/mobile/__tests__/components/ui/search-select.test.tsx`, `apps/mobile/__tests__/components/profile-setup/city-autocomplete.test.tsx`.

### Profile photos on (mobile + web) and Google on Register

Owner-approved 2026-12-09. JS-only on mobile (OTA-eligible for runtimes 1.0 and 1.1: `expo-image-picker` has been linked since build 19; no `app.json`, plugin or dependency change). No backend change is needed for uploads: the `athlete-photos` bucket and its own-folder storage RLS (jr_be `20260215125414_profile_photos.sql`) already allow the write, and `profile_photo_url` is client-writable.

**Added**
- `packages/shared/src/utils/profile-photo.ts`: the one resolver for `athletes.profile_photo_url` (`resolveProfilePhotoUrl`: storage key to public URL, SSO URL passed through, and a trailing `=s96-c` on a Google account-avatar path (`/a/`, `/a-/`) asked for at `=s256-c`; no other Google URL is changed), plus `buildProfilePhotoPath`, `versionedProfilePhotoPath` (`?v=<ms>` cache-bust), `profilePhotoStorageKey`, `toProfilePhotoMimeType` and the bucket limits.
- `packages/shared/src/api/profile-photo.ts` (`@jits/shared/api/profile-photo`): `uploadProfilePhoto` (upsert to `{athleteId}/profile.{ext}`, then writes the `?v=` versioned key to the row, then removes an old key with another extension) and `removeProfilePhoto` (nulls the column, then deletes the uploaded object; an SSO URL is just cleared). Never throws; zero updated rows count as a failure.
- Mobile: tap the avatar on the Profile tab to change the photo (choose from library, or remove when there is one), and a photo block (Change photo / Remove) at the top of Edit Profile. `apps/mobile/lib/profile/use-profile-photo-upload.ts` (pick with a square crop, JPEG quality 0.4, a pick over 5 MB refused before it is read, upload, re-read the auth athlete; permission-denied alert with Open Settings, error toasts, busy state), `apps/mobile/lib/profile/profile-photo-pick.ts`, `apps/mobile/components/profile/profile-avatar.tsx` (80 pt plate, camera mark, busy overlay), `apps/mobile/components/profile/profile-photo-editor.tsx`.
- Mobile Register (jits-r75.5): Apple, then "Continue with Google", above the email form ("Or sign up with email"). `apps/mobile/components/auth/google-sign-in-button.tsx` is the one Google button for login and signup; a new Google account lands in profile setup through `/`.

**Changed**
- Web `/profile/edit` shows the photo upload again (`apps/web/components/profile/profile-photo-upload.tsx`, restyled to the ELO plate: 4 px radius, mono initials, no gradient or shadow; uploads through the shared helper). Web `getProfilePhotoUrl` and mobile `athletePhotoSource` / `buildPhotoUrl` delegate to the shared resolver.
- Mobile Friends list and the timekeeper pre-pick list show a person's real photo first, then the cartoon `avatar_url` (`FriendCard.profile_photo_url`, `TimekeeperCandidateCard.profilePhotoUrl`). Needs jr_be `20261212100200_profile_photo_in_cards` (branch `feat/sso-profile-photo`) for the field; an older backend without the key falls back to `avatar_url`.
- Web notification toasts and the session lobby participant card resolve the photo through `getProfilePhotoUrl` instead of using the raw column value (a storage key was rendered as a broken relative URL).

**Fixed**
- Mobile Google sign-in: `@react-native-google-signin` v16 resolves a cancel as `{ type: "cancelled" }` instead of throwing; it is now a silent cancel on Login and Register (it toasted "Google did not return an ID token."). The native module is loaded through `apps/mobile/lib/auth/google-module.ts` (a test seam). Test: `__tests__/lib/auth/google-sign-in-result.test.tsx`.

**Not done (follow-ups)**
- No 512 px resize: that needs `expo-image-manipulator` (native, TestFlight, jits-j5na). Avatars are served at the uploaded size because Supabase image transformations could not be confirmed on the prod project.
- The iOS photo library purpose string still says it is for saving highlights; the library picker needs no permission, but the wording changes with the next TestFlight build.

### Mobile: Stories viewer, runtime 1.1 production OTA (jits-19w7)

Release branch `release/1.1-stories-viewer`: `release/1.1-store-gate` `70e1ff31` (the commit of production OTA group `116aee95`, App Store version gate) merged with `feat/stories-viewer` `a0badc26`, so the OTA carries everything already live on runtime 1.1 plus the Flat Stories viewer (core jits-19w7.1, shell and transitions jits-19w7.2, integration jits-19w7.3; the three sections below). `feat/stories-viewer` is based on `development` `018feb77`, whose app and package code is identical to `70e1ff31` (the store gate reached `development` through PR #132); the other `development` commits it brings along are tooling, docs, design map and beads only (`tools/trello-sync/`, `CHANGELOG.md`, `CLAUDE.md`, `design/native-screens/`, `.beads/`, root `package.json` scripts, `.gitignore`), none of which enter the bundle. JS-only, OTA-eligible: no dependency, lockfile, `app.json`, `app.config.js`, babel, metro, `eas.json` or plugin change; `runtimeVersion` policy `appVersion`, `expo.version` 1.1; the Android `surfaceType="textureView"` prop is already used by the live angle player. Non-critical (`update-critical-index.json` unchanged at 1). Backend: other athletes' reels are marked watched with `mark_public_highlight_seen` and read `unseen` from `get_public_highlights` (jr_be-iirf, migration `20261210100300_public_highlight_seen`, not yet on jr_be `main`); the client is fail-safe without it (no ring on public reels, a missing function is swallowed), so public rings appear only once that migration is applied on prod.

### Mobile: Stories viewer crash and black-screen fixes (jits-19w7.3)

OTA-eligible (JS only: no native dependency, no `app.json`, babel, metro or eas change). Fixes the causes found after the Stories viewer OTA was rolled back (the app was killed after about 2 minutes of flicking on an iPhone, and the incoming reel showed black during cube swipes).

**Fixed**
- Crash found in the simulator stress run (uncaught `NSException` from `-[CALayer setPosition:]` in VisionKit's `VKCActionInfoView`, the iOS video frame analysis overlay laying out under the cube's 3D transform): every reel `VideoView` (`reel-video.tsx`, the match detail `highlight-player.tsx`) sets `allowsVideoFrameAnalysis={false}` from its first render, alongside `nativeControls` and picture in picture off. The cube math can no longer emit a non-finite transform (a width of 0, a NaN turn or index, a non-finite release velocity) and no face is ever exactly edge-on (`CUBE_MAX_DEG` 89, `finiteOr` in `stories-math.ts`).
- Crash, native race (C1): each pooled player runs at most one `replaceAsync` at a time (`apps/mobile/lib/highlight/reel-player-pool.ts`). A slot keeps the latest source it wants and issues only that one when the running swap settles; a superseded result is dropped and never re-issued (the stale-settle reload is gone). expo-video's iOS source loader is not thread-safe.
- Crash, memory churn (C2): the three cube faces are keyed by pool slot and live for the viewer's whole life (a spare face is parked, not unmounted), and each face draws its stage (`ViewerFrame`) at one tree position for every reel and page state, so its one `VideoView` is created once instead of about twice per landing. Pages hand the stage what to show through `PageFrame` (`binding.frame`).
- Crash, memory (C3): poster warming (`warmReelPoster`) decodes at no more than the screen's pixels (`posterLoadOptions`) and releases the `ImageRef` at once.
- Crash, defence (C4): the gesture callbacks, the expo-video listeners and the page retry timer run through `guardReels` (new `apps/mobile/lib/highlight/reel-guard.ts`): a throw is reported to Sentry with the `reels.guard` tag and the viewer carries on instead of reaching `RCTFatal`. `captureException` takes optional tags.
- Black screen at the end of the lane (B1): dragging toward next with no next face rubber-bands like the first reel toward previous (25% of the travel, at most 18% of the width); the release is judged on the finger's travel and still springs back and applies the end-of-list rule (`cubeDragProgress`, new `cubeDragTravel` in `stories-math.ts`). Spec S6 and S7 amended.
- Black screen on a fast second flick (B2): the pool assigns slots in a layout effect; the poster is always the bottom layer of a face (no opaque box) and is drawn from a held, screen-sized `ImageRef` (`useReelPosterRef` in `reel-poster.tsx`) that is released when the face moves on or closes.
- Black screen when swiping back (B3): a rewind resets the cover; the poster stays up until a frame after the seek is up (the view's first frame, or playback past the seek point, since iOS fires no new `onFirstFrameRender` for the same item). A re-sign of the same render covers until its own first frame.
- Poster dropping early (B4): the cover rule uses a drawn frame only, never `readyToPlay` or `playingChange`.
- Review follow-ups: a face whose reel cannot play keeps its stage's Try again out of touch and screen reader focus under the cannot-play badge (C-V10, `stories-stage` wrapper in `stories-face.tsx`); a covered video with no poster is not shown, so a face never shows the reel its player held before (`reel-video.tsx`); a new item pauses the old one at once and the after-seek frame proof is two forward time updates while the slot is meant to play; a swap still running when the pool is released is issued again when it is re-armed; a held poster ref is never reused after its cache key changes; parked cube faces get unique test ids.
- Black faces during cube turns (simulator stress run: the whole screen black, video, poster and chrome, for 0.5 to 1.1 s on most turns, on the shipped build too). The cause was the view tree, not the video: a view with a 3D transform that is a direct child of the viewer container loses everything behind that container's z = 0 plane, and mid-turn both faces are behind it. The faces now sit in one non-collapsable, full-screen, touch-through wrapper (`stories-faces` in `apps/mobile/components/highlight-viewer/stories/stories-viewer.tsx`), with the same transform, perspective and pivot; live video keeps playing through a turn. An earlier mitigation that hid every face's video during turns (`cube-turn.tsx`) was removed. A face that is not the visible page also keeps its poster until it has played as the visible page (a paused, never played layer can draw black).
- Second review round: a released poster `ImageRef` is never handed back to an image (A, then B, then back to A loads A afresh); a first frame counts only once the player reported loading that item (`sourceLoad` with its URL), so a superseded item's late frame never drops the poster; a re-sign of the playing reel keeps it playing with its frame up and resumes where it was; a swap still running after 5 s is reported (`reels.swap_stalled`) and the visible page's stuck swap goes to its error path at 8 s and once more 8 s later (the native call is never cancelled or overlapped); the swap settle always re-applies playback; a spring back toward a side with no face starts at rest (`springBackVelocity`); more callbacks are guarded (the first frame, the dismiss pan, the zoom completions, Android back, the app state listener, the swap settle). `guardReels` reports each callback once per viewer session (`beginReelsGuardSession`), logs to the console in development, and its events carry only the athlete id and no screenshot (`isReelsGuardEvent`, `beforeScreenshot` in `lib/error-tracking/sentry.ts`). Posters decode at no more than 2x the screen's points (`POSTER_MAX_SCALE` in `lib/highlight/reel-prefetch.ts`), about half the memory of a full 1080x1920 decode per face on a 3x phone.
- Third review round: a re-sign of a reel whose first load never finished (the stall path re-signs the visible page) is loaded as a new item, so the slot's previous item never plays under the poster, never adds watched time and the new URL starts at 0 (`load()` in `apps/mobile/lib/highlight/reel-player-pool.ts`); a first frame that reaches JS before its `sourceLoad` is kept and applied when the matching `sourceLoad` arrives; the stall timer callback is guarded (`player.swap_stall`); `reels.swap_stalled` is reported only for the visible page, once per viewer session; a swap that stays stuck keeps handing the visible page to its error path every 8 s (the page re-signs once, then shows cannot play and the viewer skips), including a page landed on while its preload is still stuck.

### Mobile: Stories viewer integration (jits-19w7.3, specs/matches-tab 8.9)

OTA-eligible (no native dependency, no `app.json`, babel, metro or eas change). Joins the viewer core (jits-19w7.1) and the shell (jits-19w7.2).

**Changed**
- One watched rule: the viewer applies `countsAsWatched` and `REEL_WATCHED_MS` from `apps/mobile/lib/highlight/reel-seen.ts` (the slice 1 duplicates `STORIES_WATCHED_MS` and `isWatched` left `stories-math.ts`). `countsAsWatched` follows the amended S32: the tapped reel counts once its first frame shows (new `firstFrameShown` input), not at open.
- The shell's watched tracker (`createWatchedTracker`) marks each reel once per render, not once per reel: a regeneration that lands while the viewer is open is marked at its new version (8.9 amended).
- The highlight route mounts only `ViewerShell`; the share guard (`__tests__/modules/highlight-share-guard.test.ts`) now allows the route that one file of the viewer directory.

**Fixed** (final review)
- Opening a reel from a Home or Film row no longer clears its ring at the tap (`components/reels/lane-carousels.tsx`): a reel the athlete never saw keeps it (S32, 8.9), and the watched path clears it. `HomeHighlightsCarousel` loses its `markSeenLocally` prop and `useHomeHighlights` its `markSeenLocally`.
- Single-reel mode holds the watched report until the page has reported its render, so another athlete's reel (the public fallback) whose first frame arrives first never goes down the own path.
- The shell's watched mapping is the exported `watchedReelOf` (`use-viewer-shell.ts`), which the viewer test harnesses call instead of a copy. New test: single mode with a public fallback marks with `mark_public_highlight_seen` only; the timekeeper first-look test plays a first frame.

**Removed**
- The interim adapters in `apps/mobile/components/highlight-viewer/viewer-screen.tsx` (`ViewerScreen`, `ReelPager`, their own-only `markOwnWatched`). Their behaviour suite moved to `apps/mobile/__tests__/components/highlight-viewer/single-reel-viewer.test.tsx` (and `viewer-arrival-bar.test.tsx`), which mount the stories viewer with the shell's props and the shell's watched path.
- Unused `lerp` (`viewer-transition-math.ts`) and `StoriesDirection` (`stories-math.ts`).

### Mobile: Flat Stories viewer core (jits-19w7.1, specs/matches-tab section 8)

OTA-eligible (no native dependency, no `app.json` change). The full-screen reel viewer becomes horizontal Stories: tap zones, press and hold, a 3D cube swipe, segmented progress bars and auto-advance. The shell (zoom open and close, swipe-down dismiss, seen marking, route) is jits-19w7.2, merged with it in jits-19w7.3 (section below).

**Added**
- `apps/mobile/components/highlight-viewer/stories/`: `stories-viewer.tsx` (`StoriesViewer`, standalone over `StoriesViewerProps`), `stories-viewer-types.ts` (the slice 1 / slice 2 interface, byte-identical to spec 20.5), `use-stories-viewer.ts` (lane, landings, end-of-list rule with page retries after 2 s and 5 s, page-ahead at 5 remaining, preload of the next two reels with posters warmed, auto-advance on `playToEnd`, watched rule, error skip, landing telemetry), `use-stories-gestures.ts` (tap, 220 ms hold, cube pan on the UI thread raced against the shell's `dismissGesture`), `stories-cube.tsx`, `stories-face.tsx`, `stories-progress-bars.tsx` (10-segment window, current fifth from the left), `stories-gesture-layer.tsx` (the gesture layer behind the faces and the screen reader's one adjustable element with C-V11 to C-V15), `stories-chrome.tsx` (chrome fade on hold and on the shell's `chromeHidden`, 150 ms, instant under Reduce Motion), `stories-cannot-play.tsx` (C-V10 on-media badge, a polite live region), `stories-a11y.ts`, `stories-telemetry.ts` (`reels.viewer_error_skip` Sentry funnel event).
- `apps/mobile/lib/highlight/stories-math.ts` (tap zones, axis lock, cube drag, release and face transforms, segment window, end-of-list decision, retry delays, watched rule), `apps/mobile/lib/highlight/poster-cache-key.ts` (one poster cache key for tile and viewer), `apps/mobile/lib/motion/stories-motion.ts` (cube springs, `CHROME_FADE_MS`), `apps/mobile/components/highlight-viewer/use-page-status.ts`.
- `useHighlightProgress` (`packages/shared/src/hooks/use-highlight-progress.ts`) takes `{ live, seed }`: a neighbour page reads nothing and subscribes to nothing until it is current, starting from the prefetched progress.
- Player pool: players no longer loop; `playToEnd` holds the last frame and tells the viewer; `setHeld`, `restart`, cumulative played seconds; Android uses `surfaceType="textureView"`.
- Tests: `__tests__/components/highlight-viewer/stories-viewer.test.tsx`, `__tests__/lib/highlight/stories-math.test.ts`, stories cases in `reel-player-pool.test.ts`, `use-highlight-progress.test.ts` and `use-my-highlight.test.tsx`.

**Changed**
- Top row: mute then Close, right-aligned at the top right; the left side is empty. `viewer_opened` and `viewer_swiped` carry `layout: "stories"` and the landing `method` (`open`, `tap`, `swipe`, `auto`).
- `viewer_opened` no longer marks the reel seen: the viewer emits `onReelWatched` (the tapped reel once its first frame shows, any reel after 1 s of playback or at its end, never a reel that failed) and the shell marks it.
- The viewer lays out from `useWindowDimensions` on its first render (no blank first frame); page-ahead threshold `REEL_LOAD_MORE_THRESHOLD` is 5.

**Removed**
- The vertical pager (`reel-pager.tsx`, `reel-pager-page.tsx`, `use-reel-pager.ts`), the 2 pt bottom progress bar (`reel-progress-bar.tsx`), the tap-to-pause glyph, the swipe hint C-V1 (`swipe-hint.tsx`, `lib/highlight/swipe-hint.ts`, `lib/highlight/use-swipe-hint.ts`; `reels:swipe-hint:v1` is no longer read or written), the caught-up caption C-V2 and `reel-top-line.tsx`, with their tests.

**Fixed (review round 1)**
- Cube: a committed turn keeps the cube busy until React lands on the target (index, edges and busy synced in a layout effect), the commit passes the absolute target index, a pan that began while busy is ignored to its end, and a refused landing puts the current face back. No rubber band toward next: a release past the threshold on the last loaded reel follows the end-of-list rule.
- Watched rule amended (spec 8.9, S32): the tapped reel counts once its first frame shows, not at open, so a failed reel keeps its ring; the version marked is the render on screen (`ReelPoolController.loadedVersion`, `hasShownFrame`).
- One close: after the first close request every later close, tap, auto-advance and skip is ignored. A landing waiting on the next page, or a reel that ended, while held, dragged, suspended or under a sheet runs on release.
- `reels.viewer_error_skip` tags are `reels.lane`, `reels.kind`, `reels.reason`.
- Accessibility: on iOS the custom actions are named with the copy (Next reel, Previous reel, Pause or Play, Close); Android keeps increment and decrement. Off-screen cube faces and the page under the C-V10 badge are hidden from screen readers and take no touches; the chrome takes no touches while the shell hides it.
- A neighbour page plays its prefetched slot on the cut even before its own progress read (`useReelLoaded`).
- Android back closes an open viewer sheet (pre-share, Instagram handle, report) before the viewer: `apps/mobile/components/highlight-viewer/use-sheet-back.ts`.
- Android back also closes the viewer's Improve this reel sheet (not while a submit runs): `useHighlightRating` gains `closeSheet`; match detail is unchanged. Test: `apps/mobile/__tests__/lib/highlight/use-highlight-rating.test.tsx`.
- Re-review: the tapped reel counts as watched only once it has played and drawn a frame (a frame decoded while the shell holds it during the zoom open does not count); the page's stage (`ViewerFrame`) stays mounted at one position from loading to playing, so the pooled video never remounts when progress lands (`ViewerFrame` gains `blank`); a cube turn cut short by another landing ends the drag; Android back is ignored (still consumed) while a report is sending (`ContentReportSheet` gains an optional `onBusyChange`).

### Mobile: Stories viewer transitions, row and seen state (jits-19w7.2, specs/matches-tab 8.1, 8.4, 8.9, 8.10)

**Added**
- The highlight viewer route is a transparent modal with no native animation and no native swipe-back (`app/(app)/_layout.tsx`); the route mounts `ViewerShell` (`components/highlight-viewer/transition/viewer-shell.tsx`, `use-viewer-shell.ts`), which zooms the card out of the tapped tile, runs the interactive swipe-down dismiss (`use-dismiss-gesture.ts`, passed to the viewer as `dismissGesture`), and on every close (button, swipe down, end of list, Android back, accessibility escape) scrolls the opening row to the reel current at close and flies the card into that tile, or fades it out (scale 0.92, 200 ms) when there is no tile. The shell drives the viewer's new `chromeHidden` prop: true for the whole open and from the dismiss commit or close start, false once the open settles (spec amendment 082d9420). Reduce Motion turns the zoom into 200 ms fades and the dismiss into a vertical-only drag.
- Transition geometry and constants in `lib/highlight/viewer-transition-math.ts`, springs and durations in `lib/motion/viewer-transition-motion.ts`.
- `lib/highlight/reel-row-registry.ts` and `components/reels/use-reel-row.ts`: each reel row registers per lane, measures the tapped tile (`measureInWindow`) for the open, hides the lifted tile, and follows the reel current at close. Carousel snapping is unchanged.
- One watched path for every reel, `lib/highlight/reel-seen.ts`: own reels through `mark_highlight_seen` and the own lanes' local seen set, other athletes' reels through the new `markPublicHighlightSeen` (`packages/shared/src/api/highlight-share.ts`, `mark_public_highlight_seen`, jr_be-iirf) and a public lanes' local seen set (`markPublicSeenLocally`, cleared on sign-out). A missing function or HINT `highlight_not_found` is swallowed, so the client is safe before or after the backend ships.
- `reels.viewer_closed` Sentry funnel event once per viewer session (`components/highlight-viewer/transition/viewer-closed-telemetry.ts`).
- The `StoriesViewer` interface file `components/highlight-viewer/stories/stories-viewer-types.ts` (spec 20.5).
- DESIGN.md Motion registry (and `design/system/project/Motion.md`): reel cube turn, reel chrome fade, reel zoom open / close, reel swipe-down dismiss.

**Changed**
- Public reels read `unseen` from `get_public_highlights` (a missing key reads as false); `publicReelItem` no longer hard-codes `unseen: false` (reverses jr_be spec 025 O7, owner decision 2026-12-09). Home's order is unchanged.
- The session store keeps the tapped tile's `originRect`; `openReelFromLane` and the carousels pass it through.
- `useMarkHighlightSeen` goes through the shared watched path (it also clears the lanes' ring at once).

**Fixed** (independent review of slice 2)
- `reels.viewer_closed` no longer carries the email, username or name: `reels.` joined `TELEMETRY_TAG_PREFIXES` in `lib/error-tracking/sentry.ts`. Its extras are now `reels_viewed`, `reels_watched` (was `reels_completed`), `public_viewed` and `max_index`; `error_skips` was dropped (each skip is its own `reels.viewer_error_skip`).
- Closing the viewer is final: a drag callback or a late pan end after a close started (Android back mid-drag, an end-of-list close as a drag starts) can no longer spring the card back over the close, leave the screen unpopped or log the close twice; the dismiss pan reads the closing flag on the UI thread and never commits on a cancelled pan.
- The viewer no longer refetches every lane and the bell per watched reel: public marks never re-read, and own marks re-read once when the viewer is gone (`createWatchedTracker().flush()`).
- A quick second tap on a reel tile can no longer stack a second viewer (the guard holds until the viewer closed, at least 500 ms, `OPEN_GUARD_MS`).
- Android back while a sheet is open is consumed and does nothing (no viewer close, and no instant pop of the modal by React Navigation); a viewer sheet that should close on back registers its own handler.

### Tooling: Trello <-> beads sync (`tools/trello-sync/`)

Dev tooling only; no app, backend or OTA impact. A plain-Node CLI that keeps the team's Trello planning board ("ELO RATED LANNING", `1WBeyrpN`) and the two beads databases (jits_web, jr_be) in step. Everything is a dry run unless `--apply` is passed; Trello-to-beads changes (links, new beads, status changes) run only for explicitly approved proposal ids.

**Added**
- `tools/trello-sync/trello-sync.mjs`: commands `plan` / `status` (change plan: beads-to-Trello updates, LINK/CREATE/IGNORE proposals with ranked bead candidates, overlap warnings, drift), `plan --json`, `apply --plan --approve <ids|all-updates>`, `link`, `unlink`, `setup-board`. Writes are printed and appended to `tools/trello-sync/sync-log.jsonl` (gitignored, as is `.plan.json`).
- `tools/trello-sync/lib/`: `trello.mjs` (REST client, credentials in the Authorization header only, 429/5xx backoff, card paging), `beads.mjs` (injectable `bd` runner, reads use `--readonly`), `plan.mjs`, `apply.mjs`, `block.mjs` (the tool-owned "Engineering (synced from beads)" section of a card description), `similarity.mjs`, `setup.mjs`, `report.mjs`, `config.mjs`.
- `tools/trello-sync/config.json` (board id, beads repo paths, list roles, label routing; no secrets) and `tools/trello-sync/README.md`.
- `tools/trello-sync/tests/` (`node --test`, mock fetch and mock `bd`, board fixture of the real 21 cards) and root scripts `npm run trello-sync` and `npm run trello-sync:test`.
- Bug label (owner decision 2026-12-09): `config.json` declares "Bug" (yellow) with the new label field `beadType: "bug"`. An unlinked card carrying it gets a CREATE proposal of type `bug` in any list (status, priority and labels still follow the list role); a linked card with any bug bead gets the label through update `label:<card>:bug` (add-only, never removed, unlinked cards never get it). Labels are matched by trimmed, case-insensitive name, so the board's unnamed yellow label is never mistaken for it, and with duplicate names plan and apply both use the first. Tests: `tools/trello-sync/tests/type-label.test.mjs`.

**Fixed** (independent review of the first cut)
- Credentials are trimmed and must be alphanumeric; network errors drop the underlying message and HTTP error text is scrubbed, so a stray newline in a token can no longer surface it in an error.
- A create whose follow-up status call fails is still recorded, reported as "created but status not set", and leaves its card untouched; one failing item no longer aborts the rest (exit 1 when any fails).
- Approved create/link/status/move ids are skipped when their substance changed since the saved plan; description writes re-read the live description first and respect Trello's 16384-character limit.
- POSTs are not retried on 5xx (no duplicate lists or labels); a duplicate label add counts as success; `members` dropped from the board read.
- Drift: only closed (and blocked, with a Blocked list) beads move cards; a card a person put in Ideas, Done, Blocked or a working list becomes a `status:` proposal. `hooked`/`pinned` map to in progress/open, unknown statuses warn. Closed beads are never the recommended link for a card outside Done. CRLF descriptions are handled.
- Re-review: a `Placed by sync: <list>` line in the synced section records where the tool moved a card; a card still in that list follows its beads back when they are reopened or unblocked (`reopenRole`, default Current Sprint) instead of the plan proposing to undo the bead change. Status proposals with no placement record are not recommended and carry a note. Cards whose only strong matches are closed beads are recommended IGNORE ("looks shipped"); the CREATE repo reason no longer cites closed beads; an edited card description requires re-approving its create.
- Second re-review: the placement line now records the Trello move action id (`Placed by sync: <list> (move <actionId>)`), and a card counts as tool-placed only while its latest `updateCard:idList` action is still that one (fetched only for linked cards whose marker names their current list), so a person moving a card out of Done/Blocked and back is no longer silently reverted by `all-updates`. A placement line that stops holding is replaced by `Placed by sync: none (a person has moved this card since)` through a `block:` update. Pulling a card back into Done/Blocked after a person took it out is called out in drift ("card moved out of ... by a person; beads still ...; moving back"). Sprint and bug cards whose only strong match is closed are REVIEW ("may already be shipped") instead of IGNORE.
- Third re-review: the move action id is written only when the newest list move is provably the tool's (an `updateCard` into the target list, not older than the PUT, by the token's `/members/me` member); otherwise, or when the read fails, the move still succeeds and the line reads `(move unknown)`. Unknown placements are never rewritten as a person's move and their status proposals are not recommended. The latest-move read includes `moveCardToBoard`, and a failed read during a plan is a `move-read-failed` warning instead of aborting the run.
- Fourth re-review: a move and its placement line are one `PUT /cards/{id}` (`idList` + `desc`, line `(move unknown)`), followed by a second write that fills in the verified action id; when the section cannot be built the card still moves and later plans treat the placement as unknown. A card outside its marker's list counts as a person's move only when its latest list move was not made by the token's member. README covers cross-repo cards (second bead by hand) and that unknown placements need a person to move the card.

**Changed**
- `tools/trello-sync/config.json`: the owner-approved board structure. `setup-board` now creates Blocked and Done; labels Mobile (blue) and Web (sky) route to jits_web, Backend (purple) to jr_be, Marketing (pink), Launch blocker (red) and Needs decision (orange) add the bead labels `marketing`, `launch-blocker`, `needs-decision`; the tool-managed "Linked to beads" label is black.

**Added**
- `trello-sync auth` (`tools/trello-sync/lib/auth.mjs`): interactive setup that prints where to create the API key, reads the key and token with hidden input, opens Trello's authorize page (key only in the URL), validates with `GET /members/me` via the Authorization header, prints only the username, and stores both in the macOS Keychain with `security -i` (stdin, `-U`) plus a read-back check. Refuses without a TTY; `--check` validates the stored credentials. Tests: `tools/trello-sync/tests/auth.test.mjs`. Final-review nits: the printed fallback URL carries a `key=<paste your API key>` placeholder; no argv fallback for Keychain writes (an unconfirmed write fails and a half-done save is removed); runtime Keychain reads look up account `elo` first, then the service alone.

### Mobile: App Store version gate (force store update)

JS-only, OTA-eligible on runtime 1.0 and runtime 1.1 (published 2026-12-09 from `release/1.0-store-gate` on the 1.0 OTA base and `release/1.1-store-gate` on the 1.1 OTA base): it uses only RN core (`AppState`, `Linking`, `Platform`), `expo-application`, `expo-constants` and `@react-native-async-storage/async-storage`, all compiled into the 1.0 binary. No dependency, `app.json` or native config change. Needs the jr_be `public.app_version_policy` table (anon and authenticated read); without it the read fails and the gate fails open (nothing shows).

**Added**
- `packages/shared/src/api/app-version-policy.ts` (export `@jits/shared/api/app-version-policy`): `getAppVersionPolicy(client, platform)` reads `min_supported_version`, `recommended_version` and `message` for one platform; no row is `{ ok: true, data: null }`, never throws. Untyped table read until `npm run db:types` runs against the migration.
- `apps/mobile/lib/updates/store-version-policy.ts`: pure `compareVersions` (numeric dotted, 1.10 > 1.9, 1.1 == 1.1.0, garbage is unknown), `normalizeStoreVersionPolicy`, `decideStoreGate` (required below min, recommended below recommended unless that version was dismissed, else none; fails open on any unknown) and `decideUpdateSurface` (one surface at a time: store required, then the OTA critical modal, then store recommended, then the OTA banner; nothing behind the splash or while an Arena match screen is mounted).
- `apps/mobile/lib/updates/use-store-version-gate.ts`: reads the policy on mount and on every background to active (throttled to 5 min except while required, so a lowered min unblocks on the next foreground; a failed read, or one that has not settled in 10 s, does not count), keeps the last good policy, is iOS only for now (no Play listing wired, so an `android` row gates nothing) and off in dev and Expo Go, and persists Later in AsyncStorage (`store-version-gate.dismissed-recommended`). Update opens `itms-apps://apps.apple.com/app/id6774629438`, falling back to `https://apps.apple.com/app/id6774629438`.
- `apps/mobile/components/updates/store-update-required-modal.tsx` ("Update required", full-screen, not dismissible, one Update button; the server `message` replaces the body) and `store-update-recommended-modal.tsx` ("New version available", Update and Later), in the critical OTA modal's shell with the present watchdog.

**Changed**
- `apps/mobile/components/updates/ota-update-bootstrap.tsx` hosts both the OTA prompts and the store gate and renders at most one of them, so modals never stack; it stays mounted in the root layout outside `AuthProvider`, so signed-out and login screens are covered.

### Mobile: film save with Photos access denied (owner demo 2026-12-09)

**Fixed**
- With Photos add access denied (iOS asks no more), Save to Photos no longer stops at the Settings toast: the film still downloads, then opens the system share sheet on the file ("Save Video" needs no app permission, or AirDrop), the cached file is deleted when the sheet closes on iOS, and a toast "Save straight to Photos next time" opens Settings on a tap. Both entry points (the film player and match detail's angle rows); the granted path is unchanged (`lib/highlight-share/film-save.ts`, `components/match-detail/film-save-button.tsx`).
### Mobile: hide athletes from rankings (jits-022u)

JS-only (OTA-eligible on runtime 1.1 from `development`, and on runtime 1.0 as a cherry-pick onto a 1.0 base such as `6dce0d25`), no native, `app.json` / `app.config.js` or dependency change. Needs the jr_be `get_leaderboard`, `admin_set_ranking_hidden` and `admin_list_ranking_hidden` migration for the hiding to take effect; until it is on prod the Rankings tab falls back to the old direct select and the admin tool says the backend is outdated. First use: the App Store review accounts.

**Added**
- `packages/shared/src/api/rankings.ts` (export `@jits/shared/api/rankings`): `getLeaderboard()` (the `get_leaderboard` RPC, server `rank` kept as is, with a PGRST202 / 42883 fallback to the old direct `athletes` select ranked by position; remove the fallback once the migration has shipped), `adminListRankingHidden()` and `adminSetRankingHidden()` (`RPC_MISSING` on an older backend, `NOT_ADMIN` for a non-admin). Untyped RPC calls until `npm run db:types` runs against the migration.
- `apps/mobile/lib/admin/use-ranking-hidden.ts` and `apps/mobile/components/admin/ranking-visibility.tsx`: Admin > Members gets a RANKINGS plate for the selected member (Hide from rankings / Show in rankings) and a HIDDEN FROM RANKINGS list (avatar, name, ELO, Unhide). Every change is confirmed with an Alert first, like the role and gym-owner sections. The controls are busy from the confirm until the save finishes, a refresh keeps the list on screen, and only the curated NOT_ADMIN / ATHLETE_NOT_FOUND messages are shown (anything else gets generic copy).

**Changed**
- `apps/mobile/lib/leaderboard/use-leaderboard-data.ts`: the Rankings tab reads `getLeaderboard()` and uses the server rank instead of the row position, so a hidden athlete leaves no gap for others and a blocked athlete still keeps the server numbers. Gyms aggregation, the stats batch, caching and the client block filter are unchanged.
- `apps/mobile/app/(app)/settings/admin/members.tsx`: mounts the two new sections.

**Tests**
- New: `packages/shared/src/api/rankings.test.ts`, `apps/mobile/__tests__/components/admin/ranking-visibility.test.tsx`. Rewritten: `apps/mobile/__tests__/lib/leaderboard/use-leaderboard-data.test.tsx` (server rank, fallback path, no fallback on other errors).

### Mobile: save match film to Photos from match detail (owner request 2026-12-09)

**Added**
- Match detail's Film status plate has a Save to Photos control beside each playable angle's Watch, for an athlete of the match (the timekeeper's plate has none); the same save, states and kill switch as the film player (`FilmSaveButton` `variant="plate"`, a `rowAction` on `FilmStatusPlate` and `FilmStatusRow`; the verdict and the timekeeper's film are unchanged).

**Changed**
- AI insight that shows only because the viewer is an admin or founder carries an "ADMIN" tag (mono caps, the tier badge's outline, never red or amber): the AI BREAKDOWN heading beside the tier, the KEY MOMENTS heading, and the web analysis viewer's tabs (`apps/mobile/components/match-detail/admin-tag.tsx`). Athletes' view is unchanged.

### Mobile: save match film to Photos (owner request 2026-12-09)

**Added**
- The film player (`app/(app)/video/[id].tsx`) has a Save to Photos control on its top bar for an athlete of the match (the timekeeper and anyone else do not see it): the angle on screen at full quality (`normalized_path ?? storage_path`, signed for participants only), with a percentage while it downloads, "Saved to Photos", "We couldn't save the video. Try again." or the Photos permission line; leaving the player cancels it (`components/match-detail/film-save-button.tsx`, `lib/highlight-share/film-save.ts`, a cancellable `downloadFilm` in `lib/highlight-share/download.ts`). OTA only: expo-media-library and its `savePhotosPermission` string are in the 1.0 binary. Kill switch: `FILM_DOWNLOAD_ENABLED` (an OTA).

### Mobile: timekeeper mode, simplified (Foundation)

Contract `tks-handoff/CONTRACT.md` part 2 (frozen 2026-12-05). The Foundation layer the slices build on; the screens are the slices' (A to E) and their lines join this section as they land. Needs the jr_be timekeeper mode, simplified migrations before any release (the wrapper types are hand-written until the generated types replace them). Every timekeeper-mode string is a deck id; the shipped words stay until the F-final cleanup.

**Added**
- `packages/shared/src/api/timekeeper.ts`: the simplified RPC wrappers (ready with the opponent's weight seen, own-weight re-weigh, the weight flag and its answer and decision, the timekeeper queue and pre-picks, standby, swap, search extension and cancel, seat release, pause at, the client tick, candidate sections, search, stats), the new state shape (`TimekeeperMatchStateFull`, `parseTimekeeperMatchState`, `fullTimekeeperState`), 31 error codes, and the hand-written RPC types in one marked block.
- `apps/mobile/lib/supabase/client.ts`: `CLIENT_CAPABILITIES` (`timekeeper_v1`, `timekeeper_v2`, `own_weight_v1`), sent as `x-elo-client-caps`; the D-9 rollback removes one line.
- `apps/mobile/lib/dev/dev-sim-hooks.ts`, `dev-control-protocol.ts`, `dev-control-channel.ts`: the dev-only simulated camera and request interceptor (lifted from the simulator spike), armed by the iOS user default `devSim` or the realtime topic `dev-sim:<athleteId>`; inert in a release bundle (`__tests__/lib/dev/dev-sim-hooks-inert.test.ts`).
- `apps/mobile/lib/match-flow/timekeeper-telemetry.ts`: the three client events of plan section 13 under the `tk.` tag prefix (scrubbed to the athlete id).
- `apps/mobile/lib/match-flow/timekeeper-copy-tks.ts`: the 343 generated `TKS-*` copy ids, from `design/native-screens/proposals/2026-11-30-timekeeper-simplified/COPY-DECK.json` by `tools/gen-copy-ids.mjs`; conformance checks `__tests__/lib/match-flow/copy-deck-conformance.test.ts` and `__tests__/design/board-copy-walk.test.ts`.
- `apps/mobile/components/match-flow/faceoff/vs-plate.tsx` (VsPlate, VsPlateSeatFooter, formatLbs; the red side rule only on an athlete's own phone), `faceoff-top-bar.tsx` (the top bar, Leave and Android back, moved unchanged), `countdown-chip.tsx` (every countdown on the server clock).
- `apps/mobile/lib/match-flow/timekeeper-actions.ts`: `releaseSeatForReason` (camera or recording consent refused before the start; `use_leave` once the match has started).
- `apps/mobile/lib/video/capture-permissions.ts`: one camera and microphone permission source for the post-accept step and the camera card, simulated-camera aware in dev builds only.
- Pull to refresh on the timekeeper finder: the match wizard's ScrollView carries a RefreshControl on the crew step (`components/match-flow/crew/crew-refresh.ts`).
- Copy deck: 25 more NOSRC ids (`TKS-N18` to `TKS-N42`: the finder and asked-person lines slice A needed, Home's Go live label, the Timed matches label, the Admin > Repeat flaggers strings) and `SHIPPED_COPY.cancel`, `SHIPPED_COPY.byFinish`.
- Stubs with frozen props for the slices: `faceoff/own-weight-faceoff.tsx`, `own-weight-edit-sheet.tsx` (props in `own-weight-edit-sheet.props.ts`), `weight-dispute-no-contest.tsx`, `lib/match-flow/own-weight-filming.ts`, `lib/moderation/use-filming-setup.ts`, `components/highlight-viewer/verdict-share-block.tsx`.

**Changed**
- `apps/mobile/lib/match-flow/match-roles.ts`: `caps.weightRules` (own-weight rules for timekeeper mode and a two-athlete `own_weight_only` match), the own-weight two-athlete caps, and no athlete confirm in timekeeper mode (D-8).
- Routing (`step-router.ts`, `reconcile.ts`, `step-transitions.ts`): a seated timekeeper-mode athlete is on one merged face-off (`ready`), a two-athlete own-weight match starts on `ready`, a weight-dispute cancel takes an athlete to the NO CONTEST screen and exits the timekeeper with its toast. A legacy match routes exactly as before.
- `apps/mobile/lib/match-flow/use-timekeeper-state.ts`: also runs for an own-weight two-athlete match (2 s on the face-off, 1 s on live until the countdown length is known), listens to the queue and flag tables, feeds the server clock estimate, and asks the server to apply every deadline it shows once passed (`tick_timekeeper_match`; a deadline still shown after its tick is ticked again, at most three times). A timekeeper who loses the seat is told why (`get_my_timekeeping_match`).
- `answerWeightFlag` sends the flagger's weight as seen (PM-TKS-56).
- `TK-W2`'s description: "No timekeeper joined in time. Nothing counts for either of you." (PM-TKS-9).
- TK-D9's chip counts down on the server clock instead of the device clock.
- The Matches tab and Film Room helpers say "Turn on filming at the face-off" (the legacy face-off row keeps "Record from my phone").
- `apps/mobile/lib/video/use-video-recorder.ts`: reports `cameraReady` and `micPermission` (the timekeeper's heartbeat and the film card read them).
- DESIGN.md Motion registry (and `design/system/project/Motion.md`): "The tap" is the submission winner's only, in every match; "Countdown slam" counts the server's 3 or 10 s in a two-athlete own-weight match; new "Thanks rise" on the timekeeper's done heading.

**Fixed**
- A recording that produced no file no longer leaves its upload entry pending ("preparing upload" forever under the result step).
- A timekeeper whose seat was released for a refused camera or refused consent stays on the reasoned exit (P-TKS-05 frame 5) until Back to Home, instead of a toast that closed it (`components/match-flow/faceoff/seat-ended-exit.tsx`, rendered by the wizard).
- A failed pre-start Leave of the seat says "Couldn't leave" with "Check your connection and try again."
- A slow network no longer closes the camera or consent exit (frame 5) with the one-line toast: the lost seat's reason is awaited up to 6 s, and a failed read is asked once more (`apps/mobile/lib/match-flow/use-timekeeper-state.ts`; PM-TKS-75 W2).

**Changed** (copy conformance, PM-TKS-88 and PM-TKS-89)
- The copy deck follows PM-TKS-88 (`design/native-screens/proposals/2026-11-30-timekeeper-simplified/COPY-DECK.json`, regenerated `apps/mobile/lib/match-flow/timekeeper-copy-tks.ts`): TKS-N45 to TKS-N48, accessibility labels rendered from their placeholder templates.
- The timekeeper's Leave before the start says the athletes "stay ready while we find someone else" (TKS-N13); during a weight hold the line under Start is TKS-211; the timekeeper live HUD drops "YOU RUN THE CLOCK" (TK-L1 retired).
- A timekeeper-mode dispute that meets an edit says TKS-N48; the own-weight athlete with the seat ready reads TKS-N47; own-weight press failures say "Couldn't save that" (TKS-N43); "Decline?" (TKS-N18); the nameless released standby notice (TKS-N22); pick tags from another gym (TKS-N24, TKS-N25).
- Spoken labels: Home's notice Go live (TKS-N28), the finder deadline chip (TKS-N46), the asked person's countdown (TKS-A023), the Profile TIMED row (TKS-N29); the plate's marks and the face-off top bar's Leave read the deck (same words).
- Own-weight two-athlete face-off: after the opponent's edit clears my ready, Ready and "tap Ready again" show at once, even while an earlier start call is in flight (PM-TKS-89).

**Changed** (visual conformance, PM-TKS-91: nothing appears or disappears above a primary)
- Timekeeper face-off: the reason above Start keeps a two-line slot and the consent fallback (now under the camera, above the rows) keeps its slot once shown, so Start never moves when it turns red; "YOU ALWAYS RECORD" sits beside the preview (`components/match-flow/faceoff/timekeeper-record-lock.tsx`); the hold line under Start is an accessible element.
- Own-weight face-off: the status line, Ready, Edit and the swap are pinned under the scroll (`OwnWeightFaceoffActions` in `own-weight-faceoff.tsx`), so the film preview, the "No one is recording this match" alert and the opponent's UPDATED line never move Ready; amber panels draw the 3 pt left rule, kickers are mono caps, the flagged athlete's wait panel and the RE-WEIGHED row follow P-TKS-04.
- The finder's picks footer is pinned under the scroll (`CrewPinnedFooter`); the timekeep sheet keeps its consent frame while open and draws the stacked matchup; the timekeeper's Record is bottom-anchored.
- Polish (VISUAL-CONFORMANCE Round 2): the reason slot above Start holds the tallest reason it can show for the two names at the phone's text size (`components/match-flow/faceoff/tallest-line-slot.tsx`), so a long name or a large Dynamic Type size no longer moves Start; the timekeeper's framing hint comes before "YOU ALWAYS RECORD" in a slot held from the first frame; a two-athlete own-weight dock reserves one row under Ready (no swap without a timekeeper), 56 pt shorter; the reason above Start and the challenge-sent title are accessible Views carrying their testIDs.

**Fixed** (robustness, REVIEW-HOLISTIC-MOBILE, PM-TKS-93; own-weight and timekeeper paths only, the legacy two-athlete face-off unchanged)
- A hung request can no longer trap an athlete on the own-weight face-off: the auto-start's `start_match` and lost-race read (`lib/match-flow/use-dual-auto-start.ts`) and the cancel and the timekeeper's seat leave (`lib/match-flow/use-faceoff-leave.ts`) end at `SEND_CEILING_MS`, so Leave and Android back work again, with the shipped title, "Check your connection and try again." and a re-read; a lost cancel lets the failed start run wait its longest backoff so Leave stays free (MAJOR-1).
- After a stale refusal, Ready waits only until any newer state lands (the wizard's poll or the bounded re-read), never for good (`lib/match-flow/use-own-weight-faceoff.ts`, MAJOR-2); the face-off orders its two state sources by the server clock at the read (MINOR-1).
- The own-weight auto-start's toasts use the deck's words through `lib/match-flow/press-copy.ts`, never the server's text (MINOR-6); the finder's weight edit maps refusals as the face-off does: Match on hold for a flag, close and re-read when the match moved on, "Check your connection" only for no reply or an unknown refusal (`components/match-flow/faceoff/own-weight-edit-sheet.tsx`, MINOR-4).
- The timekeeper standby banner keeps updating after a read that never answers: the standby read is bounded, the next trigger reads again, and a late reply is dropped (`lib/match-flow/use-timekeeper-standby.ts`; the shared `withinCeiling` helper in `lib/match-flow/send-timing.ts` also replaces the copy in `lib/arena/use-pre-picks.ts`) (MINOR-2).
- The timekeeper's edit window (Edit result on the done screen, the timekeeping slot and Home's timekeeper card) is judged on the server clock estimate, not the phone's clock (MINOR-3).
- "Ask" with two timekeeper picks no longer drops the second when the first is refused: a refusal about one person goes on to the next pick, a busy pick shows the deck's busy words (TK-P8 or TK-P9), a pick refused as unavailable or a competitor says "{name} can't be asked for this match." (TKS-N49, title only, PM-TKS-97), every refused pick is unticked, and a refusal about the match still stops the press (`components/match-flow/crew/use-crew-queue.ts`, MINOR-5).
- In timekeeper mode the countdown's numerals and GO run on the server clock estimate, the clock of the live match clock (`components/match-flow/countdown/countdown.tsx`, `live-stage.tsx`, NOTE-1).
- The own-weight film card's switch shows the athlete's choice in the same render it is made, so React Native no longer snaps the native switch back and the first press back ON after OFF is no longer lost (`components/match-flow/faceoff/own-weight-film-card.tsx`, INVESTIGATE-FILM-SWITCH section 5); the opponent's UPDATED block is one accessible element labelled with its line (`own-weight-updated`).
- The finder's "Film your matches too" offer renders the "Before you film" sheet its setup waits on, so "Set up filming" no longer spins for good and a first-time athlete's consent is asked (harness TS-31); the setup's consent write is bounded by `SEND_CEILING_MS` and the OS camera and microphone prompts by 60 s (`components/match-flow/crew/filming-setup-card.tsx`, `lib/moderation/use-filming-setup.ts`).
- The sent-challenge screen always has a way back: its top bar shows even with no matching challenge, and with nothing under it leaving goes to the Arena tab (`components/arena/challenge-sent-screen.tsx`, NOTE-2).

**Removed** (the F-final cleanup, PM-TKS-37)
- The shipped merged ready of a timekeeper-mode athlete, unused since the own-weight face-off: `apps/mobile/lib/match-flow/use-merged-ready.ts`, `components/match-flow/faceoff/merged-ready.tsx`, `timekeeper-row.tsx`, the weight-check view's timekeeper derivations, `readyPolicy` "server_merged", `weightVerdicts` "both_athletes" and the `tk_weight_check_required` reads (R-B9). The legacy face-off is unchanged.
- The confirm step's timekeeper branch, dead since D-8: `apps/mobile/lib/match-flow/use-result-edit-notice.ts` (TK-RC3), the recorder header and the timekeeper arms of `use-confirm-result.ts` (D-11). The two-athlete confirm is unchanged.
- 26 retired or replaced shipped copy ids no code used (`timekeeper-copy.ts`); the ids the harness still reads and the ones a screen still renders stay.
- `getTimekeeperCandidates` and the `cancelTimekeeperRequest` stub (`packages/shared/src/api/timekeeper.ts`), `components/match-flow/crew/timekeep-matchup.tsx`, and the timekeeper face-off's unused `ratedWeights`.
- Home's second `get_my_timekeeping_match` read: the released notice takes the ended seat from the open-match store's read (`lib/match-flow/timekeeping-match-store.ts`, `useMyEndedSeat`).
- PM-TKS-90: the retired deck items TKS-N15 and TKS-N45 (no generated id); the `requestMatchTimekeeper` and `checkAthleteWeightAsTimekeeper` stubs; the face-off header's dead timekeeper branch (`Faceoff.timekeeper`); the copy ids TK-AR1, TK-AR2, TK-P17, TK-F2 and TK-F3, which the harness now reads from its own frozen copy.

### Mobile: timekeeper mode, simplified (slices)

Lines the slices asked for; each lands with its slice's merge.

**Changed**
- Timekeeper mode: Who's timing? asks a queue of up to 3 one at a time (RECENT, HERE NOW, FRIENDS, search from 3 letters, Ask again, Keep looking +5:00, seat-failure banner) (`apps/mobile/components/match-flow/crew/`).
- The asked person's sheet shows who asked, the match length and consent inline with Accept and film; Decline confirms only within 2 s.
- The timekeeper-mode challenge prompt shows no rating and the pre-pick line; the pre-pick list sits under the sent challenge.
- Home shows the standby banner, the timekeeper request banner and the released or seat-ended notice.
- The reel lane helper reads "Turn on filming at the face-off."
- The timekeeper-mode athlete verdict (P-TKS-07 frames 4 to 6, `components/match-flow/verdict/verdict-timekeeper-mode.tsx`); the payoff plays on first view in timekeeper mode (X-07); the tap marks are the submission winner's only, in every match (X-10).
- Timekeeper face-off: no weights, READY or NOT READY rows, the reason names the athlete, START WITHIN 10 MIN then the no-contest chip from 3:00, camera denied ends the seat at once with a reasoned exit; timekeeper live screen: top band with the clock counting up, PAUSE under the thumb, pause stamped at the tap and synced within 5 s or rolled back, the TIME moment; the live clock reads the server clock in timekeeper mode; the countdown length comes from the server for own-weight two-athlete matches.
- An own-weight two-athlete match starts from the server's ready rows; the legacy face-off is unchanged.
- The timekeeper's face-off opens with the post-accept camera and microphone step, once per seat, while a permission is still missing; a camera refused in the step releases the seat once and shows the reasoned exit, with Start off behind it (`components/match-flow/faceoff/faceoff-timekeeper.tsx`).
- Own-weight two-athlete face-off: while Leave's "Cancel match?" alert is open, a retrying start waits, so Cancel Match always cancels; Keep Waiting lets it go on (`lib/match-flow/use-dual-auto-start.ts`, `use-faceoff-leave.ts`, `use-faceoff.ts`).
- The race strip (Start won over this phone's weight change) shows on the live screen of a timekeeper-mode athlete and of an own-weight two-athlete match, never on the timekeeper's phone or in a legacy match (`components/match-flow/steps/live-step.tsx`, `lib/match-flow/match-flow-context.tsx` `useMatchFlowOptional`).

**Added**
- Post-accept camera and microphone step for timekeepers (`components/match-flow/crew/post-accept-permissions.tsx`).
- The own-weight face-off (`components/match-flow/faceoff/own-weight-*.tsx`, `weight-flag-sheet.tsx`, `weight-flag-panels.tsx`), its rules and hook (`lib/match-flow/own-weight-rules.ts`, `own-weight-copy.ts`, `use-own-weight-faceoff.ts`, `own-weight-film-store.ts`, `own-weight-race.ts`): one "Ready at {w} lbs", "Not my weight? Edit" with the edit cap, the opponent's stated weight with the gap strip and the trace tag, the weight flag with one re-weigh and the flagger's 2:00 decision (and the no-answer card in a two-athlete match), the UPDATED state with a haptic, the "Film from your phone too" card (ON by default, checked for space and the upload cap at face-off open, OFF after 3 OFFs in a row on the device), the weight-dispute NO CONTEST screen.
- Profile "Timed N matches" (`components/profile/timed-matches-row.tsx`, `lib/profile/use-timed-matches.ts`).
- Admin > Repeat flaggers (`app/(app)/settings/admin/flaggers.tsx`, `components/admin/repeat-flaggers.tsx`, `lib/admin/use-repeat-flaggers.ts`).
- Held by slice D until it commits: the timekeeper's result form (`result-form-tk.tsx`, `result-finish-sheet.tsx`) and done screen (`timekeeper-done-upload.tsx`).

**Removed**
- `apps/mobile/lib/match-flow/use-timekeeper-checks.ts` (the timekeeper's weight verdicts).

**Fixed**
- The header chip no longer says CONFIRM for a timekeeper-mode match (`components/layout/use-confirm-owed.ts`).
- The sent challenge screen (`/challenge/<id>`) clears the status bar and the home indicator; "< ARENA" no longer sits under the clock (`components/arena/challenge-sent-screen.tsx`).
- Dev builds only: the simulator's RPC fault matches the RPC name exactly, so arming `pause_match` never drops `pause_match_at` (`lib/dev/dev-sim-hooks.ts`).
### Mobile: version 1.1 native build (runtime fork to 1.1)

Needs a TestFlight build (not OTA-eligible): the marketing version moves from 1.0 to 1.1 to match App Store Connect, where 1.0 is live and 1.1 is in Prepare for Submission. `runtimeVersion` policy is `appVersion`, so this forks the OTA runtime: OTAs published from this code target runtime 1.1 only and reach nobody until the 1.1 build is installed, and 1.0 installs keep receiving only OTAs published for runtime 1.0 (from a branch still on `expo.version` 1.0). No JS, UI or dependency change.

**Changed**
- `apps/mobile/app.json`: `expo.version` 1.0 to 1.1. `ios.buildNumber` and `android.versionCode` are untouched (EAS manages build numbers remotely).
- `apps/mobile/__tests__/app-json-native.test.ts`: the version pin expects 1.1.

### Mobile: native background upload module, dormant (jits-n2im.9 groundwork)

Native code, so it needs a build (it rides the 1.1 binary) and cannot ship by OTA. No behaviour change: nothing calls it, `isBackgroundUploadSupported()` still returns `false`, and there is no `app.json`, `package.json`, Info.plist, entitlement or `UIBackgroundModes` change. iOS only; the module does not exist on Android. Compiled for the iOS simulator (Debug) and for a device (Release, arm64), NOT verified on a physical device. It is in the binary so the JS on top of it can be finished, device-tested and switched on later by OTA.

**Added**
- `apps/mobile/modules/elo-background-upload/` (local Expo module, Swift, autolinked from `modules/`): one background `URLSession` with the fixed identifier `<bundle id>.bgupload` (`com.elorated.mobile.bgupload`), created lazily (nothing runs at a normal launch). `startUpload(id, fileUri, url, options)` (file-based task, https only, PUT by default, duplicate ids refused), `getUploads()` (re-attach to in-flight tasks after a relaunch), `cancelUpload(id)`, `consumeFinishedUploads()`, the non-destructive pair `peekFinishedUploads()` and `acknowledgeFinishedUploads(ids)`, and the events `onUploadProgress` (at most 2 per second per task) and `onUploadComplete`. Finished tasks are stored in `UserDefaults` (`com.elorated.bgupload.finishedUploads.v1`, the 50 most recent) so an outcome is not lost when JS is not running. A completion carries `errorDomain` and `cancelReason` (iOS's `NSURLErrorBackgroundTaskCancelledReasonKey`), so JS can tell a user force-quit (retry) from its own cancel. `startUpload` options take `allowsCellularAccess`, `allowsExpensiveNetworkAccess` and `allowsConstrainedNetworkAccess` (all default true) per upload; there is no per-upload resource timeout, because a background session only has the session-level one (iOS default, 7 days). The file is re-checked immediately before the task is created, and the task is created through the Objective-C shim `ios/EloBackgroundUploadTaskFactory.{h,m}`, so an `NSException` from `URLSession` becomes `ERR_BG_UPLOAD_START_FAILED` instead of a crash. This closes the gap in the background upload spike: `expo-file-system` names its background session with a random UUID per launch and cannot re-attach.
- `EloBackgroundUploadAppDelegateSubscriber` handles `handleEventsForBackgroundURLSession` for its own identifier only and passes every other session straight through, so it coexists with `expo-file-system`'s handler; the reasoning, with source references, is in the module's `README.md`.
- `apps/mobile/lib/video/native-background-upload.ts`: the typed wrapper (`requireOptionalNativeModule`, so it reads as unavailable on the 1.0 binary, on Android, in Expo Go and in Jest). No call site.

**Tests**
- New: `apps/mobile/__tests__/lib/video/native-background-upload.test.ts` (module absent, Android, module present with a mocked native module, and a dormancy guard that fails if app code imports the wrapper or `isBackgroundUploadSupported()` stops returning `false`).

### Mobile: dynamic capture bitrate (jits-n2im.33.1)

JS-only (OTA-eligible on runtime 1.0), no backend change, no UI or copy change. Spec `specs/dynamic-capture-bitrate/spec.md`. Before each match recording the app picks the recording bitrate from the network at the face-off and this phone's recent upload throughput, within fixed per-platform levels that never go below the floor, and freezes it with the capture quality so it never changes mid-recording. Device verification is `jits-n2im.33.2`.

**Added**
- `apps/mobile/lib/video/capture-bitrate.ts`: the pure picker `pickCaptureBitrate` and the owner's level table (720p: iOS HEVC 3.0 / 2.5 Mbps, floor 2.0; Android and the iOS `avc1` fallback H.264 4.0 / 3.0, floor 3.0. 1080p: HEVC 4.5 / 4.0, floor 3.5; H.264 6.0 / 5.0, floor 5.0). Normal when the median of at least 2 recent samples on the same network class is 8 Mbps or more (or Wi-Fi/ethernet with no history), weak otherwise, on cellular 2G/3G, offline, unreachable, unknown network or a relaunch re-entry.
- `apps/mobile/lib/video/capture-bitrate-history.ts`: the last 5 upload throughput samples (14 days, AsyncStorage `elo-capture-throughput::v1`, self-healing, serialised writes); a sample needs 8 MiB and 5 s of foreground time.
- `apps/mobile/lib/video/capture-codecs.ts`: the iOS recordable-codec list (`CameraView.getAvailableVideoCodecsAsync`, 2 s timeout, cached per OS version in `elo-capture-codecs::v1`, a late answer still cached); never called on Android.
- `apps/mobile/lib/video/capture-bitrate-bootstrap.tsx`: mounted once in `app/(app)/_layout.tsx`; primes the codec cache and the persisted kill switch at app start, then reads the switch once.
- `apps/mobile/lib/video/use-capture-bitrate.ts`: the viewfinder hook (reads NetInfo, the history, the codec list and the kill switch once per face-off; frozen at the lock with the quality).
- Kill switch `match_capture_bitrate_off` (inverted: a missing row or `false` keeps the feature on; `select admin_set_feature_flag('match_capture_bitrate_off', true);` restores today's recording at the next face-off, no migration). The read is bounded to 1.5 s and the last answer is persisted (`elo-capture-bitrate-off::v1`, primed and refreshed at app start), so a relaunch re-entry honours it too.
- Android hold: once the camera is up, Android never changes `videoBitrate` on its own (a prop change recreates the CameraX camera and can race `recordAsync`); a decision that lands after the mount records as today, and only a quality change (which recreates the camera anyway) replaces it. iOS still applies a late decision up to the lock.

**Changed**
- `components/match-flow/match-recorder-surface.tsx`, `camera-overlay.tsx`: the `CameraView` gets `videoBitrate` from the frozen decision, and the decision is reported to the recorder with the quality and lens.
- `lib/video/use-video-recorder.ts`: passes `codec` to `recordAsync` only when the decision has one (iOS); if iOS rejects the codec, retries once at once without codec or bitrate (reason `codec_rejected`), so no clip is lost to it; one `video.capture` breadcrumb per decision used.
- `lib/video/upload-persistence.ts`, `video-upload-manager.ts`, `upload-telemetry.ts`: the decision rides on the upload job (`captureBitrate`, malformed values read as null, the job is kept) to the "Match video uploaded" event (`captureBitrateBps`, `captureCodec`, `captureLevel`, `captureLadder`, `captureReason`, `captureNetwork`, `captureHistoryMedianMbps`, tag `video.capture.level`), which also appends the run's throughput sample to the history.

**Tests**
- New: `__tests__/lib/video/capture-bitrate.test.ts`, `capture-bitrate-history.test.ts`, `capture-codecs.test.ts`, `use-capture-bitrate.test.ts`, `upload-telemetry-capture.test.ts`, `capture-bitrate-bootstrap.test.tsx`; `__tests__/app/highlight-route.test.tsx` mocks the new bootstrap like the other app bootstraps. Extended: `use-video-recorder.test.ts` (codec option, rejection retry), `match-recorder-surface.test.tsx` (freeze through the recording, re-entry, kill switch, Android), `camera-overlay.test.tsx`, `upload-persistence.test.ts`, `video-upload-manager.test.ts`.

### Mobile: capture bitrate phase 2, location-aware history and background network probe (jits-n2im.33.7)

JS-only (OTA-eligible on runtime 1.0: `expo-location` and RN networking are already in the binary), no UI, copy, token or permission change. Spec `specs/dynamic-capture-bitrate/spec.md` section 16. The capture bitrate picker now accounts for where the match happens, and with no evidence for this place it measures the uplink with one short upload test in the background before the match. The match never waits on it. Needs the jr_be `net-probe` Edge Function (`jr_be-1qz.28`, jr_be `specs/024-net-probe`) for the probe; until it is deployed the first probe gets a 404 and the app stops probing for the rest of the process. Device verification rows P1 to P10 on `jits-n2im.33.2`.

**Added**
- `apps/mobile/lib/video/capture-location.ts`: the face-off's coarse cell (lat/lng rounded to 0.01 degree, about 1 km), from the OS cached fix under an already granted permission (30 min, 1,000 m) or the device location store (go_live tag, then the last accepted reading); never asks for permission, bounded to 1 s, never throws. The precise reading never leaves the module.
- `apps/mobile/lib/video/net-probe.ts`: one XHR POST of 4 MiB of filler to `net-probe`, measured from upload progress after a 1 s ramp (window of at least 1 s and 256 KiB; a fast 200 uses the whole request), capped at 10 s; a 404 latches "absent" for the process; any other failure is not retried.
- `apps/mobile/lib/video/capture-prep.ts`: the per-match capture prep (inputs and the probe, keyed by match id): at most one probe per match per process and one at a time, never while a match video upload runs (skipped, or aborted when one starts), stopped at the lock, released on unmount, expired after 5 minutes unclaimed. A successful probe is stored as a history sample (`source: "probe"`) whether or not it was applied.
- `apps/mobile/lib/video/capture-inputs.ts`: the face-off input readers (moved from `use-capture-bitrate.ts`, which re-exports them) plus the probe kill switch read and the location read.
- Inverted kill switch `match_capture_probe_off` (missing row or `false` = probe allowed; `select admin_set_feature_flag('match_capture_probe_off', true);` stops probing, location-aware history stays on). `match_capture_bitrate_off` still turns everything off.

**Changed**
- `lib/video/capture-bitrate.ts`: history samples carry the coarse cell and a source; with a known place only same-class samples within 1,600 m count (fewer than 2: the first-time rule, never other places' history); with no location, phase 1 class-level history. A probe that lands before the Android hold or the iOS lock decides the level (`probe_normal` at 8 Mbps or more, else `probe_weak`), after the cases that force weak or unmanaged. New helpers `coarseGeoCell`, `geoCellDistanceM`, `isSameArea`, `captureProbeNeeded`.
- `lib/video/capture-bitrate-history.ts`: the history cap rises from 5 to 20 samples; phase 1 samples load with no cell as uploads; a malformed cell reads as null and the sample is kept. New `clearThroughputHistory()`.
- `lib/video/use-capture-bitrate.ts`: reads the prep synchronously (a prep the timekeeper sheet started is used on the camera's first render), stops the probe at the lock, releases it on unmount; takes `prepKey` (the match id).
- `components/match-flow/match-recorder-surface.tsx`, `match-flow-wizard.tsx`: `matchId` pass-through to the hook (no rendered change). `components/match-flow/crew/use-timekeep-sheet.ts`: the timekeeper's prep starts while the request sheet is shown, is released on Decline, a closed or lapsed request and an unmount without handoff, and is kept on Accept (the bitrate half of jits-n2im.33.6).
- `lib/video/upload-persistence.ts`, `video-upload-manager.ts`, `use-video-recorder.ts`, `upload-telemetry.ts`: the face-off cell rides on the upload job (`captureGeoCell`, device-only) so the upload's sample is stored with it only when the upload ran on the decision's network class. The uploaded event and the recording-start breadcrumb gain `captureLocationKnown`, `captureHistoryMatchedLocation`, `captureProbeOutcome`, `captureProbeMbps` (tag `video.capture.probe`); a `net probe` breadcrumb per finished probe. No coordinate or cell is ever sent to the server, Sentry or logs.
- `lib/auth/auth-context.tsx`, `app/(app)/settings/delete-account.tsx`: sign-out (deliberate or involuntary) and account deletion remove the throughput history (`elo-capture-throughput::v1`, which now records coarse match places) and release every capture prep.

**Review fixes (spec 16.15)**
- A probe never starts while the app is already in the background (outcome `cancelled`, nothing sent).
- A probe is aborted when the app goes to the background, and a result that settles more than 2 s past the 10 s cap (iOS suspended JS) is discarded, so a suspended probe can no longer be stored as a slow sample.
- `lib/video/capture-codecs.ts`: the iOS codec query runs only with the camera permission already granted (`Camera.getCameraPermissionsAsync`, never prompts); without a grant it returns null and caches nothing. This keeps the timekeeper sheet's prep from ever raising the camera prompt.
- The probe's age is measured when the decision is made (probes landing more than a minute after the inputs are applied again); new outcomes `stale` and `ignored`.
- The coarse cell accepts approximate fixes up to 3,000 m (was 1,000 m).
- Sign-out and account deletion also strip the face-off cell from every pending upload job (`stripCaptureGeoCells`, the jobs are kept), and a sample measured before a sign-out is never written after it (history generation counter).
- A handed-off timekeeper prep whose viewfinder stays inactive for 2 s stops its probe.
- The 4 MiB probe body is no longer kept in memory between probes.

**Data use**: at most one probe per match per phone, about 4.3 MB; on cellular it runs at every face-off where allowed.

**Tests**
- New: `__tests__/lib/video/net-probe.test.ts`, `capture-prep.test.ts`, `capture-location.test.ts`, `use-capture-bitrate-probe.test.ts`, `capture-codecs-permission.test.ts`; `capture-codecs.test.ts` extended with the camera permission gate. Extended: `capture-bitrate.test.ts` (location matching, probe precedence, `captureProbeNeeded`, the floor property loop with location and probe inputs), `capture-bitrate-history.test.ts`, `upload-persistence.test.ts`, `upload-telemetry-capture.test.ts` (no coordinate in any telemetry call), `video-upload-manager.test.ts`, `use-video-recorder.test.ts`, `use-capture-bitrate.test.ts`, `match-recorder-surface.test.tsx`, `timekeep-sheet.test.tsx`, `athlete-load-retry.test.tsx`, `settings-delete-account.test.tsx`.

## OTA "Home feed winner reels + timekeeper first look" (runtime 1.1), 2026-12-09

Production OTA group `15b1a097-ca74-4c78-83ee-e69ca0ec1b5d` (iOS `01a25bee-3b31-78a0-8357-1b1eb53872c8`, Android `01a25bee-3b31-76ed-b929-e5256823f38c`), branch and channel `production`, runtime 1.1, from jits_web `main` `d4b9fb10` (release PR #125 of development `a5339f9c`, feature PR #124). JS-only, non-critical (`updateCriticalIndex` unchanged), published with `EXPO_PUBLIC_APP_ENV=staging` to match the binary; manifest verified. Rollback target: the previous 1.1 group `58bf0d5b-0757-4b36-ada0-99630c9ecec1`. Shipped after the jr_be prod apply of 2026-12-09 (migrations `20261210100000_home_highlights_feed` and `20261210100100_timekeeper_first_look_push`, `push` edge function version 12; jr_be PRs #68 and #69). The prod flag `public_highlights_enabled` was turned on 2026-12-09 at about 17:52 UTC (admin_audit row); an app that is already open picks up the flip after a cold start. Beads jits-kpyo.1 to .5.

### Mobile: Home feed, winner reels for everyone, source badges, timekeeper first look (home feed contract 2026-12-09)

JS-only (OTA-eligible on runtime 1.1), no native, `app.json` / `app.config.js` or dependency change. Ships dark: it needs the jr_be `get_public_highlights` / `get_public_highlight_detail` migration and the fail-closed `public_highlights_enabled` flag. With the RPC missing, `enabled = false`, or `get_highlight_flags` not sending `public_enabled`, Home is exactly today's own carousel. Ported from the never-merged `feat/public-winner-highlights` branch, without its multi-angle player server flag, its `WIN` chip or its one-reel-per-match dedupe.

**Added**
- `packages/shared/src/api/highlight-share.ts`: `getPublicHighlights(client, { limit, before, beforeId, circle })` (`p_circle` `all` | `close` | `others`, a missing RPC reads as the disabled empty result), `getPublicHighlightDetail(client, id)` (a missing RPC reads as not found), `toPublicHighlightItem` (a malformed item drops only itself), `PublicHighlightItem.relation` (`friend` | `timed_by_you` | `other`; unknown or missing reads as `other`), and `HighlightFlags.publicEnabled` (`public_enabled`, false when absent). `packages/shared/src/types/database.ts` is regenerated (`npm run db:types`) against the jr_be Home feed migrations. The parser treats `source_video_ids`, `scope` and `audio_mode` as optional. Spec: jr_be `specs/025-public-winner-highlights/spec.md` section 14.
- `apps/mobile/lib/highlight/use-public-reel-lane.ts`: one paged slice of the public feed per hook (`usePublicReelLane(athleteId, "close" | "others")`, `fetchPublicPage`), fail closed on the flags (no RPC call), posters signed in one batch for 900 s and re-signed past 12 minutes, the block filter on the subject AND the opponent, silent failures, the server kill switch, cleared on sign-out.
- `apps/mobile/components/highlight-viewer/public-reel-page.tsx`, `apps/mobile/lib/highlight/use-public-reel-playback.ts`, `apps/mobile/lib/highlight/use-public-highlight-fallback.ts`, `apps/mobile/components/highlight-viewer/viewer-subject-line.tsx`, `apps/mobile/components/highlight-viewer/reel-top-line.tsx`: another athlete's reel plays from its lane item (or, opened by link or push, from `get_public_highlight_detail` after the own read answers not found), signed for 900 s, with Report as the only action: no share, save, improve, seen marking or own-funnel telemetry. A failed sign reads the public detail once: not found shows the not-found state (no Try again loop), anything else the cannot-play state. The meta shows the subject's name with its source tag.
- `apps/mobile/lib/notifications/handlers.ts`: the `timekeeper_reel_ready` push (`data = { type, id, route: '/highlight/<id>?source=push' }`) opens the viewer like `highlight_ready`, is held during a match and shows no foreground banner while in one. It is not in the in-app bell.

**Changed**
- Home's one Highlights carousel (`apps/mobile/lib/highlight/use-home-highlights.ts`, `homeFeedOrder` in `apps/mobile/lib/highlight/reel-lane.ts`) reads `get_highlight_flags` once and merges own reels with the public feed read as two slices: building tiles, own unseen (the stable unseen group: a watched reel never moves), then close reels (friend and timed by you) newest first, then everything else (other athletes' winner reels and own seen reels) newest first. Until the close slice has answered, Home is the own lane as is; everything after the close tier then waits until the close slice has answered with no more pages, so nothing flashes in and vanishes. See all depends on own reels only (more own pages, or more than 10 own reels), since it opens the own-only Film tab. De-duplicated by reel only, so a timekeeper keeps both athletes' reels of a match they timed. The swipe viewer pages all three sources in the same order (`laneLoadMore` in `apps/mobile/components/reels/open-reel.ts`); a failed public read never holds up own paging.
- Source chips (`apps/mobile/components/reels/reel-tile-copy.ts`, `reel-tile-ready.tsx`): `FRIEND`, `YOU TIMED` (VoiceOver ", from a match you timed"), no chip on anyone else's reel, and `YOU` on own tiles only when the visible Home row also shows another athlete's reel (never on the Matches tab). The first-highlight celebration counts own reels only. Tile taps on another athlete's reel are not logged to the own-only funnel.

**Tests**
- New: `apps/mobile/__tests__/lib/highlight/use-public-reel-lane.test.tsx`. Extended: `packages/shared/src/api/highlight-share.test.ts` (relation, `p_circle`, missing RPC), `reel-lane.test.ts` (D6 tiers, both timed reels survive, YOU chip), `lane-carousels.test.tsx` (three-source paging), `reel-tile(-copy)` tests, `reel-types.test.ts`, `dashboard.test.tsx` (mixed sources, chips, blocks, public disabled or missing unchanged), `reel-pager.test.tsx` and `viewer-screen.test.tsx` (non-own pages via the public detail, the timekeeper push), `handlers.test.ts` (`timekeeper_reel_ready`).

## OTA "Timekeeper mode" (runtime 1.0), 2026-10-23

Production OTA group `be8bbb9d-28db-47c2-ba06-905cb264077b` (iOS `01a16b85-df00-7d7e-8b82-e906e673dc71`, Android `01a16b85-df00-75ed-a919-4054cc05f9bd`), branch and channel `production`, from jits_web `main` `95ea4841` (release PR #110 of development `c52ce7e6`, feature PR #109). The first OTA on runtime 1.0: it reaches TestFlight builds 27 and 28 (1.0 build 28 is waiting for App Store review), and no 0.5.0 install. JS-only, non-critical (`updateCriticalIndex` unchanged), published with `EXPO_PUBLIC_APP_ENV=staging` to match the binary. Rollback target: the embedded bundle (`eas update:roll-back-to-embedded --branch production --runtime-version 1.0 --platform all`). Shipped after the jr_be prod apply of 2026-10-23 (Rating V9 with 288 rated matches replayed, Arena ranges, and the timekeeper batch `20261021090000` to `20261021101010`; 22 migration versions in all; `push` edge function version 8). Prod flags at publish: `timekeeper_role = false` (turned on only after the App Store approves 1.0), `timekeeper_weight_check = true`, `match_capture_1080p = false`. Every section below shipped in this group; the Sign in with Apple and version 1.0 change (jits-8s9v) is native and ships in the 1.0 binary, not the OTA.

### Shared: match detail no longer crashes with the same video open twice (jits-i5ih)

JS-only (OTA-eligible), no backend change. Production is exposed too (the same code is on `main`); it ships with the timekeeper release (owner, 2026-10-20).

**Fixed**
- `packages/shared/src/hooks/use-video-progress.ts`: the realtime topic is now unique per subscription (`video_progress:<videoId>:<seq>`, a module counter like `use-match-video-status.ts`). realtime-js 2.105.4 `RealtimeClient.channel(topic)` hands back the channel already registered under a topic, so a second mount on the same video (mobile match detail pushed twice: the match, then an athlete, then the same match again) added `postgres_changes` callbacks to a subscribed channel and threw "cannot add `postgres_changes` callbacks for realtime:video_progress:<id> after `subscribe()`" into the root error boundary (found by match-loop extended E17). Each cleanup now removes only its own channel, so unmounting one screen no longer silences the other's progress updates. Web's analysis viewer uses the same hook and gets the same fix.
- `packages/shared/src/api/location.ts` (`subscribeToChallengeStatus`, `challenge-status:<id>:<seq>`) and `packages/shared/src/api/invites.ts` (`subscribeToInvite`, `invite:<id>:<seq>`): the same per-call topic suffix. Not crashing today, but the mobile invite screen (`lib/invites/use-challenge-invite.ts`) and the Arena's bookings (`lib/invites/use-bookings.ts`) can watch the same booking, and they only never overlapped because the bookings subscribe while the Arena tab is focused and native-stack unmounts a popped screen as the tab refocuses. Every other `postgres_changes` or presence channel in `packages/shared`, `apps/mobile` and `apps/web` was audited and either already has a per-mount suffix or has one owner at a time (audit on jits-i5ih).

**Tests**
- `packages/shared/src/hooks/use-video-progress.test.ts`: three channel-ownership cases run the real `RealtimeClient` against an in-process fake Realtime server (protocol vsn 1.0.0): two mounts on one video each own a joined channel and unmounting one leaves the other subscribed and refreshing; a mount switching onto a video another mount watches, and back, never touches that mount's channel; a single mount moving v1, v2, v1 removes each previous channel. The first two fail on the previous code with the E17 error; the third is a cleanup guard. Topics are compared without their suffix and checked to be distinct, so any per-subscription suffix (a counter or a random mount id) passes.
- `packages/shared/src/api/row-watch-channels.test.ts` (new): for `subscribeToChallengeStatus` and `subscribeToInvite`, a second watcher of the same row subscribes on its own topic, and stopping one watcher removes only its own channel (real `RealtimeClient` over a socket that never connects). All four fail on the previous code with the same "cannot add `postgres_changes` callbacks" error.

### Match-loop harness: extended green on the V9 stack (jits-c3vd)

Harness only (`tools/match-loop/`), no app or backend change. The flag-OFF guard for the timekeeper build is now the core and extended tiers run with no reruns (run `2026-10-20T10-53-59-063Z`, extended 20/20; core 7/7 twice).

**Added**
- Strict press oracles that expect exactly one press, so a dropped tap that a retry used to hide now fails: `ui:weight-check-one-press` (face-off weight check Confirm, `blueConfirmsWeights`), `ui:end-one-hold` (`blueEnds`) and `ui:back-to-arena-one-tap` (`exitToArena`).
- DB oracles: `db:weight-checks-confirmed` (Blue's face-off weight check of the opponent is `confirmed`, new `db.weightChecksBy` in `oracle/db.ts`), `db:participant-delta-consistent` (every participant row has `elo_before`, `elo_after` and `elo_delta` written, and `elo_delta = elo_after - elo_before`) and `db:draw-symmetric` (a draw between equals moves both athletes by the same written delta; Rating V9 moves neither).

**Fixed**
- E4: the pause toggle is read through one poller that keeps the last label as evidence.
- E14: Blue taps Go live without waiting for `Go offline` (the recovered challenge prompt is a modal that hides the Arena from idb), then asserts Blue is live in the DB, the declined challenge settles as `declined`, and Blue is still live after answering.
- E17: the Film tab relabel (`openFromFilm`), backing out of a scrolled match detail under the athlete page, a per-entry `ui:no-app-error-<entry>` oracle with a relaunch so later entry points still report (the athlete entry exposed the app crash fixed in jits-i5ih), and live-state oracles skipped rather than passed after a relaunch.
- `LOOP.md` documents the strict presses, the new oracles and the drift fixes.

### Match flow: Timekeeper mode (TK 1.0), Waves 2 and 3 and the follow-up round (epic jits-o47s)

A third person (the timekeeper) runs the clock, films the match and records the result; the two athletes confirm it. Everything is behind the `timekeeper_role` feature flag (fail-closed `useTimekeeperEnabled`); with it off the two-athlete flow is unchanged, pinned by the flag-OFF renderer golden. JS-only on runtime 1.0. **Release order:** the jr_be timekeeper backend (through `20261021101010`, plus the V9 and Arena ranges migrations it carries) is applied on prod first, then the OTA on runtime 1.0; `timekeeper_role` is turned on only after App Store approves the 1.0 build. The M9 capture fields need jr_be BE-I `20261021100900` on prod before any build or OTA that carries them.

**Added**
- M1 foundation: timekeeper rows in `match-roles`, the crew and timekeeper-done steps in the step router and reconciler, `apps/mobile/lib/match-flow/` `step-transitions.ts`, `step-seams.ts`, `use-timekeeper-state.ts`, `timekeeper-copy.ts`, `no-contest-exit.ts`, `use-crew-leave.ts`; the shared wrappers `packages/shared/src/api/timekeeper.ts`; `TIMEKEEPER_BUSY` and `ATHLETE_IN_TIMEKEEPER_MATCH` domain errors; the match route moves to `app/(app)/match/[matchId]/index.tsx` beside the new `timekeep.tsx`.
- M2 picker and asked person: the crew step's timekeeper picker (friends and nearby, search, one open request with its deadline chip, the attention line after a decline, lapse or drop-out) in `apps/mobile/components/match-flow/crew/`, the asked person's timekeep sheet at `/match/<id>/timekeep`, and an app-wide incoming request listener (`lib/match-flow/use-incoming-timekeeper-requests.ts`, `timekeep-sheet-store.ts`) mounted once in `ArenaBootstrap` that holds the challenge prompt while a sheet is open.
- M3 face-off: `components/match-flow/faceoff/` `faceoff-timekeeper.tsx`, `timekeeper-row.tsx`, `faceoff-athlete-row.tsx`, `merged-ready.tsx`, `timeout-chip.tsx`; the timekeeper start in the server's blocker order (`lib/match-flow/use-timekeeper-start.ts`, `use-timekeeper-checks.ts`, `use-merged-ready.ts`); `start_match` retries are bounded in both modes with one toast.
- M4 live: end through `end_match_clock` (a broadcast only re-reads), the seated timekeeper's 15 s presence heartbeat and offline banner, the reason-specific no-contest exits (`lib/match-flow/` `use-timekeeper-presence.ts`, `use-live-receive-policy.ts`, `use-live-end-hold.ts`, `use-live-auto-end.ts`, `use-timekeeper-live-leave.ts`, `timekeeper-actions.ts`, `clock-runner-name.ts`; `components/match-flow/live/timekeeper-live-plates.tsx`, `timekeeper-offline-banner.tsx`).
- M5 result, done, edit and confirm: timekeeper result entry with the scrollable submission list, the timekeeper's done screen, the result edit entry (`components/match-flow/steps/result-edit-entry.tsx`) and the athletes' edit notice; `confirmMatchResult` takes an optional `expectedEditCount` and returns `RESULT_CHANGED` on a stale count (`lib/match-flow/` `use-confirm-result.ts`, `use-result-form.ts`, `use-result-edit-notice.ts`, `result-confirm-inputs.ts`, `confirm-copy.ts`).
- M5UX honest pending: no timekeeper-mode press claims success before the server answers; a 20 s send ceiling (`lib/match-flow/send-timing.ts`), replies sorted into changed, moved on and failed, the shipped "Check your connection and try again." on failure (`lib/match-flow/press-copy.ts`, `use-dispute-submit.ts`).
- M6 Arena and Home: `useTimekeeperEnabled`, the timekeeping match slot (`lib/match-flow/timekeeping-match-store.ts`), Home's `components/dashboard/timekeeping-resume-card.tsx` (in `home-resume-cards.tsx`), the TIMEKEEPING header chip state and the Arena go-live lock while on duty (`lib/arena/use-arena-timekeeper.ts`); busy refusals cancel the accepted challenge with the busy toast.
- M8: every mobile Supabase request sends `x-elo-client-caps: timekeeper_v1` (`lib/supabase/client.ts`) so the backend can mark each side as timekeeper-capable; `lib/match-flow/use-match-exit-guard.ts` lets a timekeeper-mode no contest leave a guarded match screen (`exitMatchTo` takes `pastGuard`; two-athlete exits never pass it).
- M9 capture policy (both modes): portrait recording by default, the timekeeper on the ultrawide lens when the device has one, 720p or 1080p behind `match_capture_1080p`, and the reservation sends `capture_quality` and `capture_lens` (`lib/match-flow/capture-policy.ts`, `lib/video/capture-copy.ts`, `select-capture-lens.ts`, `use-capture-quality.ts`).
- M10 admin: Admin > Timekeeper reviews (`app/(app)/settings/admin/timekeeper-reviews.tsx`, `components/admin/timekeeper-review-row.tsx`, `timekeeper-record-form.tsx`, `lib/admin/use-admin-timekeeper-reviews.ts`, `timekeeper-reviews-copy.ts`): record or void a match that needs review.
- Face-off consent gate (jits-o47s.46): a seated timekeeper without timekeeper consent no longer waits forever; the face-off opens the timekeeper sheet itself, and Not now leaves an Allow and film button (`components/match-flow/faceoff/timekeeper-consent-gate.tsx`).
- M7 match-loop harness (`tools/match-loop/`): a bot timekeeper (the simulator is never the timekeeper), the friendship fixture and a fourth account, scenarios T0 to T18 with DB oracles (`scenarios/timekeeper/`, `bot/timekeeper.ts`, `fixtures/timekeeper.ts`, `oracle/tk-db.ts`, `sim/timekeeper-screens.ts`, `sim/capture-screens.ts`), a run lock (`lib/run-lock.ts`) and `lib/results.ts`; `--tk-flag-on` and the `timekeeper` tier; `LOOP.md` updated.

**Changed**
- Rating stakes are gone from the challenge sheet, mat board and face-off in both modes (decision O1; `useViewerStakes` and `StakesStrip` removed); the face-off division line comes from the two rated weights (`lib/match-flow/weight-division.ts`) and its notes are points-free. Confirm shows no rating in either mode.
- Face-off readiness (jits-o47s.45): in timekeeper mode the two dashed ready plates (they read as buttons) are replaced by a status line on each side of the VS plate, an amber dot and NOT READY while pending, an ink check and READY when done, with Dynamic Type capped (`components/match-flow/faceoff/faceoff-top.tsx`). Two-athlete matches are unchanged.
- Before you film (jits-o47s.46): the timekeeper's sheet has its own plain-language body (`AI_CONSENT_COPY.timekeeperBody` in `lib/moderation/moderation-copy.ts`): filming duty first, then the purposes; no copy names an AI vendor. Each text has its own consent version (athlete `2026-10-23`, timekeeper `tk-2026-10-23`) stored together in the one server column; `composeConsentVersion` and `hasConsentedToText` in `packages/shared/src/api/moderation.ts` build and read it, agreeing on one sheet keeps a current consent to the other, and `giveAiConsent` composes from a fresh server read so another device's consent is never dropped. Athlete gates need the athlete version, timekeeper gates the timekeeper version; uploads go on under either. No migration.
- Legal (jits-o47s.46; `TERMS.md`, `TERMS.fr.md`, `PRIVACY_POLICY.md`, `PRIVACY_POLICY.fr.md`, regenerated with `npm run legal:sync`): Terms 8.1 says the timekeeper runs the clock, films the match and records the result (and may correct it for a short time) before the athletes confirm; Terms 12.2 says a match with a timekeeper is always filmed; the Privacy Policy adds result verification, dispute review and fraud detection to the uses of match video; every service provider is described by category and no third party is named (the App Store, Google Play and the Instagram handle field stay). Last updated October 23, 2026; effective dates unchanged.
- Polish (PM31): the face-off weight-check notice sits under the verdict buttons and keeps its slot once shown, so Confirm and "Doesn't look right" never move (Android scroll clamp, `faceoff-weight-check.tsx`); a raw refusal on challenge send, accept or start toasts the shipped title over the shipped guidance instead of Postgres text (`lib/arena/challenge-api.ts`, `use-arena-challenge.ts`).

**Fixed**
- The timekeeper's done screen stops polling `get_match_details` and `get_timekeeper_match_state` once nothing can change (voided, or completed with both athletes confirmed); a disputed match or an owed confirmation keeps polling, and realtime and the foreground re-read still fire (jits-o47s.44).
- After a timekeeper edit, the athlete's verdict reads the edited result (jits-o47s.34).

**Tests**
- Unit and component suites for every module above, the renderer golden re-captured only where sanctioned (M5 confirm, M6 stakes), `__tests__/support/rendered-above.ts`, `__tests__/lib/moderation/consent-copy-guard.test.ts`, the legal no-third-party-names guard in `packages/shared/src/legal/documents.test.ts`, and `tools/match-loop/tests/timekeeper.test.ts`.
- Gate at `fc0c0abb`: typecheck clean, mobile 8051, web 906, shared 1424, `expo export` iOS ok; match-loop core 7, extended 20, core `--tk-flag-on` 7, timekeeper 20, all green.

### Mobile: Arena ranges, challenge Online & close with server-driven bands (jits-suv4, PR #102)

Client half of jr_be spec 023 (pointer `specs/arena-ranges/spec.md`). JS-only and inert against a server without the new keys (today's labels, order, header radius and no ROLL on close rows). Arrives on `feat/timekeeper-mode` as a local merge of PR #102.

**Added**
- `apps/mobile/lib/arena/nearby-snapshot.ts`: the app-wide nearby snapshot, tagged with the athlete it was read for and cleared on sign-out.
- The incoming prompt shows a neutral "Maybe a different mat" plate when the challenger is in the viewer's own recent close list (decided once per challenge, at most 3 lines); the waiting strip adds "Possibly on a different mat · < 3 km".

**Changed**
- `packages/shared`: `parseArenaNearby` keeps any `under_<N>m` / `under_<N>km` close band and reads `band_max_m`, `can_challenge` and top-level `ranges`; `formatBandLabel` / `formatBandSpoken` replace the fixed band maps.
- Online & close orders by distance, then friends, then name; the header radius comes from `ranges.close_radius_m` (else 2 km); ROLL on a close row only when `can_challenge` is true; the header chip reads LIVE · N NEARBY when nobody else is on the mat but some are close.

### Match flow (timekeeper prework): Wave 1 refactor, flag OFF unchanged (jits-o47s.11, .12, .13)

Refactor only, on `feat/timekeeper-mode` (timekeeper mode spec, PLAN Wave 1: PR1 to PR3). With the timekeeper flag off, today's two-athlete match flow and practice behave and look exactly as before; nothing reads a timekeeper value yet. The only label that changed is the dev-only step marker ("Step 2 of 8, Weights" is now "Step 1 of 7, Weights"), which release builds hide. No backend or shared API change.

**Removed**
- PR1: the unreachable `wait` step. `components/match-flow/steps/wait-step.tsx` is deleted and `wait` left `MatchStep`, `MATCH_STEPS` and the step renderer (jits-tj5n.2). Practice keeps its own 8-step header list (`PRACTICE_STEPS`, `PRACTICE_STEP_LABELS`, `practiceStepFor` in `apps/mobile/lib/practice/constants.ts`), so its "STEP N / 8" header is unchanged.

**Changed**
- PR2: mode and roles are derived once per match snapshot. New `apps/mobile/lib/match-flow/match-roles.ts` (`deriveMatchRoles`, `MatchRoles`, `MatchCaps`, one `MatchAthleteView` per athlete; only the self-run rows are derived, the timekeeper values are typed for M1) and `apps/mobile/lib/match-flow/match-flow-context.tsx` (`MatchFlowProvider`, `useMatchFlow`), plus `lib/match-flow/short-name.ts`, `compute-own-outcome.ts` and `use-wizard-weights.ts` pulled out of the wizard. The wizard, step renderer, face-off, fight UI, live, result, confirm and verdict steps, practice live, `reconcile.ts`, `live-view-state.ts`, `use-wizard-sync.ts` and the match-loop bot read that one athlete shape.
- PR3: policy seams whose defaults are today's flow. `use-faceoff.ts` is split into `lib/match-flow/use-dual-auto-start.ts`, `use-faceoff-announce.ts`, `use-faceoff-leave.ts`, `use-weight-check-actions.ts` and the pure `weight-check-view.ts` (the `Faceoff` context is unchanged); `LiveStep`, `LiveStage`, `Countdown` and `LiveBroadcast` take `controls` ("full" or "none"), `controlsStrip`, `endedByName` and the countdown `caption`; `ResultStep` takes `entryPolicy` (claim by default, sole, wait) and `submissionLayout`; the confirm header takes `recorderName`; the recorder surface takes the ready `hintId`; `MatchOrientationController` takes `recordingOrientation` (default "free"; `lockLandscape` added to `lib/orientation.ts`). The Arena handshake creates, accepts and starts only through the new `apps/mobile/lib/arena/challenge-api.ts`. The countdown caption is now one text child (same text, style and accessibility label).
- Stale comments and docs: match detail says `get_match_details` admits the timekeeper (jits-d9j1); the step router documents the reconciler's one backward move (summary back to confirm, jits-bmei); CLAUDE.md describes the 7-step state machine and the roles module.

**Tests**
- New: `__tests__/lib/match-flow/` `match-roles`, `match-flow-context`, `compute-own-outcome`, `use-wizard-weights`, `weight-check-view` and `timekeeper-mode-guard` (source scan: only `match-roles.ts` reads `requires_timekeeper` or pairs the participants); `__tests__/lib/arena/challenge-api.test.ts`; `__tests__/components/match-flow/` `faceoff-start-race`, `live-step-seams`, `live-stage-seams`, `live/live-broadcast-controls`, `result-entry-policy`, `wizard-offline-result` and `confirm-step-recorder`; the shared wrapper `__tests__/support/match-flow-wrapper.tsx`.
- Flag-OFF golden: `__tests__/components/match-flow/renderer-golden.test.tsx` and its snapshot render every step with `requires_timekeeper` missing, `false`, and with every timekeeper key at its flag-OFF value, for a challenge-free and a challenge-backed match (rated weights, gap line, stakes strip with and without stakes, weight-check plate and panel, ready weight hold), plus the countdown and the confirm and verdict screens for a win, a loss and a draw. The baseline was captured from a clean worktree of `f88a9920`; only the dev marker index and the countdown caption's text children are normalized.
- Match-loop harness (`tools/match-loop/`): follows the 7-step list (bot protocol, sim labels, label contract; fixes the two failing `match-loop:test` cases, jits-c3vd part 1). On the Rating V9 local stack stakes are informational (`calculate_elo_stakes` returns NULL, so the stakes oracles are skipped and the rating move is checked from the database); Blue answers the face-off weight-check plate and the bot confirms its own check (`check_opponent_weight`); `LOOP.md` documents both. Core C1 to C6B passed 7 of 7 at `8ae02d71` (run `2026-10-19T21-25-23-767Z`).

### Mobile: Rating V9 (Glicko-2) client (epic jits-76le, slice D jits-76le.1)

The app moves with the backend from K 32 Elo to Thomas V9 (Glicko-2: everyone starts at 1500, RD aging, a continuous weight ratio, weighted zero-sum draws, win and loss floors of 1, rematch weights). JS-only (OTA-eligible): no native dependency, no `app.json` / `app.config.js` change, no version or `runtimeVersion` bump. **The OTA must ship only AFTER the jr_be V9 migrations (`20261013100000` to `20261013100300`, epic jr_be-o8m) are applied on prod.** On a database without them, the stakes strips hide (a failed `get_rating_stakes` read), but the Rankings tab FAILS to load: PostgREST answers 400 to the `rated_match_count` filter on a column that does not exist yet. Contract: jr_be `specs/019-glicko-v9-ratings/spec.md` section 7.

On `feat/timekeeper-mode` this arrives as a local merge of PR #81 (`origin/feat/rating-v9-client` at `58266275`) before timekeeper Wave 2, in Wave 1's structure: the face-off reads the opponent's id from `MatchRoles` (no new participant pairing), and the Wave 1 suites mock `getRatingStakes`. The flag-OFF golden (`renderer-golden.test.tsx`) re-captured exactly four entries, for the two V9 copy lines (face-off weight-gap note, verdict weight-class line); the stakes strip and every colour are unchanged there. Stakes and Elo hints stay in this merge; decision O1 removes them in Wave 2.

**Added**
- `packages/shared/src/api/queries.ts`: `getRatingStakes(supabase, opponentId, matchId?)`, the viewer's stakes from `get_rating_stakes(p_opponent_id, p_match_id)`; null (and a `console.error`) on any error.
- `packages/shared/src/types/composites.ts`: `RatingStakes` / `RatingStakesSide`, the RPC's response (spec 5.2).
- `packages/shared/src/types/database.ts`: regenerated (`supabase gen types typescript --local`) from the local stack running jr_be V9 (`20261013100000` to `20261013100300`) plus jr_be #37, #38 and #40 and the timekeeper Wave 1 backend (through `20261021100900`): the V9 `athletes` columns (`rating`, `rating_rd`, `rating_volatility`, `rating_last_rated_at`, `rated_match_count`), the V9 `match_participants` snapshot columns, `rating_system`, `get_rating_stakes` and the V9 RPCs, plus the timekeeper Wave 1 objects (`matches.requires_timekeeper` and the other timekeeper match columns, the `*_tk_capable` challenge and invite columns, `match_videos.capture_lens` / `capture_quality`, the `match_timekeeper_*` and `match_ready` tables, `server_settings`, `get_timekeeper_match_state`, `is_timekeeper_mode_enabled`) and the other backend objects the file had not picked up. Types only; no client reads a timekeeper value yet.
- Tests: `apps/mobile/__tests__/lib/match-flow/use-viewer-stakes.test.tsx`, `apps/mobile/__tests__/lib/leaderboard/use-leaderboard-data.test.tsx`, `apps/mobile/__tests__/support/rating-stakes.ts` (fixture whose `challenger_*` aliases differ from `win` / `draw` / `loss`, so a consumer still reading the aliases fails), plus positive / negative / zero draw and null / error cases in the face-off, Arena, challenge prompt, verdict, Your numbers and StakesStrip suites.

**Changed**
- `apps/mobile/lib/match-flow/use-viewer-stakes.ts`: `useViewerStakes(enabled, opponentId, matchId?, myElo?, oppElo?, extraKey?)` reads `get_rating_stakes`; the key is `opponentId|matchId|myElo|oppElo|extraKey` (ratings kept so the preview is read again after either changes). Every call site passes both weights as `extraKey` (`weightsStakesKey`), so a face-off reweigh (`reweigh_for_match` writes new challenge weights), a new challenge at another weight, or a closest-match weight change drops the old stakes at once and reads again. Still null while loading, when disabled, on a null response, on an error, and on the render where the key changes.
- Stakes call sites read `win` / `draw` / `loss`: the face-off weigh-in (`faceoff-body.tsx`, the opponent's id and the match id, so the server prices the match on its challenge weights; new `FaceoffParticipant` type, `Pick<MatchAthleteView, "athleteId" | "displayName" | "currentElo">`, fed from the viewer's `MatchRoles`), the Arena closest-match card (`mat-board.tsx`, the athlete's id) and the incoming challenge prompt (`challenge-prompt-sheet.tsx`, the challenger's id; its Later / reopen cache key is exactly the hook's key, weights included).
- Draw deltas are coloured by their sign (an underdog's draw GAINS under V9): positive in the gain colour, negative amber, zero neutral ink. `fight-ui.tsx` (`drawDeltaColor`, used by `StakesStrip`), the verdict `DeltaChip` (`rating-moment.tsx`) and Your numbers (`deltaTone` in `lib/rating/your-numbers.ts`).
- Rankings (`lib/leaderboard/use-leaderboard-data.ts`) list only athletes with at least one rated match (`rated_match_count > 0`).
- Copy (spec 7.3), Help "How ELO Works": "Everyone starts at 1500. No belt seeding. A new rating moves fast and settles as you play, and loosens again after a long break. Weight is part of the odds: the heavier athlete is expected to do better, so they win fewer points and lose more." / "A win is by submission only. Tap or don't. Anything else is a draw. A draw between equals changes nothing; otherwise the favourite gives up a few points to the underdog." / "Every win gains at least 1 point and every loss costs at least 1. Rematches with the same partner count for less from the third meeting in 30 days. Your number is your number." Result form draw: "In a draw the favourite gives up a few points to the underdog." Verdict weight note: "N weight class(es) apart. The heavier athlete was favoured, so they win fewer points." Face-off weight note: "The heavier athlete is favoured, so they win fewer points."
- `__tests__/components/ui/color-semantics-guard.test.ts`: `fight-ui.tsx` allows a second Gain Green line (the positive draw).
- `apps/mobile/lib/leaderboard/use-rank-climb.ts`: the last-seen rank prefix is now `rankings:last-seen-rank:v2:`. The cutover replays every rating and Rankings now lists only athletes who have played, so a pre-V9 rank is not comparable: the first visit after the OTA sets a fresh baseline instead of a false Signal Red "you climbed" flare.
- `apps/mobile/lib/splash/elo-cache.ts`: the splash reveal's cached rating key is now `elo-rated:last-elo:v9`, so the first launch after the OTA never rolls to a pre-V9 (1000-scale) value.

**Deprecated**
- `getEloStakes` / `EloStakes`: `calculate_elo_stakes` returns NULL under V9. Kept for the web app and the match-loop harness (follow-ups jits-76le.3 and jits-76le.4).

### Web: hero store badges wait for launch

- The landing hero no longer shows the store badges while the App Store URL is unset (owner, 2026-10-18): before launch the footer carries the Coming soon badges, so the hero shows only the red "Coming Soon" line and the lockup gets the badge block's height back (`data-badges="off"` sets `--badges-h: 0px`). Once `NEXT_PUBLIC_APP_STORE_URL` is set and the site redeployed, the hero line reads "Get the app" and the linked badges return under it automatically.

### Web: landing intro and HOW IT WORKS hidden

- The landing at elorated.com now shows only the teaser hero and the footer (owner, 2026-10-18). `LandingIntro` (What's your number?, body line, data strip) and `LandingSteps` (HOW IT WORKS) are no longer rendered by `landing-page.tsx`; both components are kept so they can return. The footer keeps the store badges and the Terms, Privacy and Support links.

### Web: teaser v2 landing hero (jits-2hju)

The public landing at elorated.com (`/welcome`, served at `/` while the web app is locked) gets Thomas's teaser v2 hero. Spec: `specs/web-landing/addendum-teaser-v2.md`. No backend, shared or mobile change; title, description, OpenGraph and Twitter metadata are unchanged.

**Changed**
- The landing hero is replaced by Thomas's teaser v2: his crown lockups copied verbatim as data (`apps/web/components/landing/lockups/`, pinned by SHA-256 fingerprints in `lockups.test.ts`): the 137 x 31 horizontal lockup in the header, the B3 block lockup on portrait screens and the one-line lockup from 4:5, each in Thomas's device-pixel drawing tiers (`lockup-tier.ts`, `lockup-tier-sync.tsx`); the dimmed greyscale sparring video behind a Void overlay; static viewfinder corners; a one-time CSS intro (WE ARE, ELO RATED, the crown, ARE YOU?, then the red line) that never plays under reduced motion, where the end state renders on the first frame; the red line "Coming Soon" (`--accent-cta-text`), which reads "Get the app" once `NEXT_PUBLIC_APP_STORE_URL` is set (build-time, `hero-copy.ts`); the store badges (`size="sm"`) directly under it; and a bottom-right SAMPLE ticker (weight class and one athlete's outcome, for example `175.5 LBS · WIN ▲14`; no names and no belts; draws labelled DRAW in the neutral tone) that starts after 4 s, pauses while the tab is hidden and is not shown under reduced motion. The endless corner pulse and letter shimmer were dropped.
- The tagline, body line and data strip moved below the hero into `LandingIntro`; HOW IT WORKS and the footer are unchanged.
- Videos under `/landing/videos/` (`sparring-01-v1-720.mp4` 2.6 MB for screens under 1024 px, `sparring-01-v1-1080.mp4` 6.1 MB, poster `sparring-01-v1-poster.jpg`), versioned names with a one-year immutable `Cache-Control` (`next.config.ts`). The video starts by script only when motion is allowed and the visitor has not asked to save data (`preload="none"`, no `autoplay` attribute), so a reduced-motion visitor downloads no video.
- The proxy matcher skips `.mp4` (`apps/web/proxy.ts`), so the videos serve while the web app is locked (they were redirected to `/`).

**Tests**
- New: `proxy.test.ts`, `next-config.test.ts`, `components/landing/` `hero-copy`, `lockups/lockups`, `lockup-tier`, `lockup-tier-sync`, `ticker-samples`, `hero-ticker`, `hero-video`; `landing-page.test.tsx` and `lib/supabase/public-paths.test.ts` updated; `e2e/landing-lock.spec.ts` adds the video, range request, intro end state, reduced motion, ticker, icons, console and a seven-viewport layout matrix.

### Mobile: report and block, consent before AI processing, chat leftovers removed (jits-rog5.11, App Review 1.2 and 5.1.2(i))

JavaScript only (ships as an OTA to runtime 1.0). Needs jr_be `20261014300000_report_block_consent` (jr_be-m2s) on prod BEFORE the OTA: `block_athlete`, `unblock_athlete`, `get_my_blocked_athletes`, `get_my_block_ids`, `report_content`, `record_ai_processing_consent` and `athletes.ai_processing_consent_at` / `ai_processing_consent_version`. The consent columns are read by their own query, never through the athlete guard select, so sign-in cannot break on an older backend; the moderation calls fail soft without the migration.

**Added**
- Report and block on another athlete's profile (`app/(app)/athlete/[id].tsx`): a More button beside Share opens one sheet with Report athlete and Block athlete (Unblock when I blocked them). Block asks first ("Block {name}? They won't be able to challenge you, and you won't see each other in the Arena or your lists. You can unblock in Settings."), then toasts "You blocked {name}." A profile in a block either way (a deep link too) shows a blocked state instead of the stats, compare and match history: Unblock when I blocked them, "You can't see this athlete's profile." when they blocked me. Never on your own profile. The profile waits for the first block read (ok or not) so a deep link never flashes a blocked athlete's stats, and has no Share while blocked. `components/moderation/athlete-moderation-sheet.tsx`, `components/moderation/blocked-athlete-state.tsx`.
- Report on content: a flag in the match player's top bar for an angle another athlete recorded (`app/(app)/video/[id].tsx`, target `match_video`), and a Report rail button on a reel that is not yours in the reel viewer (`components/highlight-viewer/viewer-report.tsx`, target `highlight`; the open sheet pauses the reel and suspends paging). Never on your own video or reel (the server refuses those with `cannot_report_self`).
- The report form (`components/moderation/report-form.tsx`, `components/moderation/content-report-sheet.tsx`): five reasons (Inappropriate content, Harassment or bullying, Impersonation, Spam, Something else), optional details up to 1000 characters, Submit; thanks toast "Thanks. We review every report within 24 hours."; refusals keep the sheet with friendly copy per HINT (`lib/moderation/moderation-copy.ts`).
- `components/ui/form-sheet.tsx` (`FormSheet`): the state-driven gorhom sheet the highlight feedback form used, shared now with the report and block sheets (`highlight-feedback-sheet.tsx` re-exports it). The moderation sheets mount on first open only.
- Block store (`lib/moderation/block-store.ts`), loaded once per session and on foreground by `lib/moderation/moderation-bootstrap.tsx` (mounted in `app/(app)/_layout.tsx`) and re-read after every block and unblock: `get_my_block_ids` (either direction) filters Rankings, the Arena roster (On the mat and Online and close), incoming challenge prompts (realtime and recovery offers), the friends list and reel lanes (a reel whose subject is in a block, `lib/highlight/use-reel-lane.ts`; today's lanes only hold your own reels); `get_my_blocked_athletes` drives Unblock. `withoutBlocked()` is the one filter.
- Settings, Blocked athletes (`app/(app)/settings/blocked.tsx`): my blocks, newest first, with the date and Unblock per row, an empty state and a retry.
- Consent before AI processing (`lib/moderation/ai-consent.ts`, `lib/moderation/use-ai-consent-gate.ts`, `components/moderation/ai-consent-sheet.tsx`): turning on "Record from my phone" at the face-off without consent opens "Before you film" (a centered blocking prompt: Gemini for key moments and highlights, OpenAI for the avatar from stills, stored on our servers, a link to the Privacy Policy section 4). "Allow and film" calls `record_ai_processing_consent()` and only then turns recording on; "Not now" leaves it off and toasts "No film this time. Your match still counts." Recording (`useEffectiveRecordingOptIn`, the face-off, the wizard and the server recording intent) only counts with consent, so a toggle remembered ON from before reads OFF until the athlete allows. Consent is cached per athlete in AsyncStorage (`ai-consent.<id>`, `{ at, version }`) so a consented athlete never sees the prompt flash; a successful server read always wins (a consent cleared on the server after an email withdrawal stops recording on the device and clears the cache), except over a consent recorded on this device while that read was in flight. Only consent to the current text version (`AI_PROCESSING_CONSENT_VERSION`, `2026-10-14`) counts, so a later text change asks again. The prompt names what is shared (Privacy Policy 4.2 and 9.1): the video with display name, rating and weight division to Google Gemini, stills to OpenAI for the avatar (or the video to Google Gemini if OpenAI is unavailable).
- Uploads wait for consent: a clip queued before this release is never launched without the athlete's own consent (`hasAiConsentFor(owner)`, checked by every sweep, so the retry timer, foreground and reconnect resumes and an account switch are covered). Once this athlete's consent is known (never during the cold-start read), the sweep surfaces it as paused with the new upload class `needs_consent`: its own label "Needs your OK" (strip, upload card, Film row, Film Room badge "NEEDS YOUR OK", compact line "Your angle: needs your OK"), helper "Allow AI processing to upload this clip.", the attention (waiting) tone, Try again everywhere and Discard on the upload card; the screen reader hears "Needs your OK. Allow AI processing to upload this clip." A failure that already waits for the athlete (too large, not allowed, save failed) keeps its own state and Discard. A clip waiting for consent never expires; its 7 day retention counts from the later of its creation and the consent (`retryMatchVideoUpload` returns `needs_consent`). The recorder gate is owner-scoped too (`useEffectiveRecordingOptIn(athleteId)`, the recording intent). Signing out with such a clip warns that it finishes once you allow AI processing; Try again asks "Before you upload" (Not now, Read the Privacy Policy, Delete clip through the usual Discard confirm, Allow and upload) in `lib/video/use-upload-actions.ts`, and `lib/video/video-upload-bootstrap.tsx` resumes parked clips the moment consent is known or given.
- Settings, AI processing (`app/(app)/settings/ai-processing.tsx`) and its row in Settings showing "Given {date}" or "Not given", with the same explanation and how to withdraw (email, Privacy Policy section 7).
- `@jits/shared/api/moderation` (`packages/shared/src/api/moderation.ts`): typed wrappers for the six RPCs plus the consent read; `REPORT_REASONS`, `REPORT_DETAILS_MAX`, `AI_PROCESSING_CONSENT_VERSION`. Generated types for the migration added to `packages/shared/src/types/database.ts`.
- HINT `blocked`: a refused challenge says "You can't challenge this athlete." (`packages/shared/src/api/errors.ts`, code `BLOCKED`); an invite claim answered `blocked` (or a raise with that hint) says "You can't accept this challenge." and a join invite "You can't add this athlete as a friend." (`packages/shared/src/utils/invite-copy.ts`, `apps/mobile/lib/invites/use-claim-runner.ts`).
- Tests: `__tests__/lib/moderation/block-store.test.ts`, `__tests__/lib/moderation/ai-consent.test.tsx`, `__tests__/components/moderation/report-and-block.test.tsx`, `__tests__/screens/settings-moderation.test.tsx`, plus cases in `athlete-profile`, `settings-practice-row`, `faceoff`, `video-playback`, `reel-pager`, `settings-delete-account` and `packages/shared/src/api/moderation.test.ts`, `invite-codes.test.ts`.

**Changed**
- Help & Support (`app/(app)/settings/help.tsx`): the support address is `info@elorated.com` (the one elorated.com/support publishes; it said `support@elorated.com`), with how to report (Report on a profile or video, or email) and block in the app.

**Removed**
- The CHAT MESSAGES notification toggle (`app/(app)/settings/notifications.tsx`); the backend `enable_chat` preference is untouched.
- "the messages and chat photos you sent" from the delete account explanation (`app/(app)/settings/delete-account.tsx`): the app has no chat.

### Web: official App Store and Google Play badges, "Coming soon" until the listings are live (jits-77yf)

Builds on the landing and lockdown work below and replaces its text App Store CTA. Neither store listing is public yet, so both badges show a non-interactive "Coming soon" state (the official artwork at full opacity, never dimmed or recoloured, with a "Coming soon" label) until `NEXT_PUBLIC_APP_STORE_URL` / `NEXT_PUBLIC_PLAY_STORE_URL` are set in Vercel and the site is redeployed (`NEXT_PUBLIC_*` values are inlined at build time). Then they link to the stores with no code change. Owner decision: official badge artwork replaces the spec's styled text button (`specs/web-landing/spec.md` D4, P4), and a badge is never the red CTA, so the spec's P3 swap rule now always gives the red fill to Open in app.

**Added**
- `apps/web/lib/app-links.ts`, the one store config module: `APP_STORE_URL` and `PLAY_STORE_URL` (`string | null`; only an https URL on `apps.apple.com` / `play.google.com` with no credentials and no non-default port counts, and an App Store URL naming another app id than `6774629438` is rejected so the badge and the Smart App Banner never disagree), `APP_STORE_ID`, `ANDROID_PACKAGE`, `parseStoreUrl()`, `parseAppStoreUrl()`, `smartAppBanner()`. Tests `apps/web/lib/app-links.test.ts`.
- `apps/web/public/badges/app-store-badge-en-us.svg` (Apple's official "Download on the App Store" black badge, US English, from Apple's marketing tools) and `apps/web/public/badges/google-play-badge-en-us.png` (Google's official "Get it on Google Play" badge, US English, from Google Play's badge page), both unmodified.
- `apps/web/components/app-links/store-badges.tsx`: `StoreBadges` (sizes `md` 48px and `sm` 40px, Apple's on-screen minimum; Google's built-in padding is cropped so both visible badges match in height; wraps on narrow screens with Apple's quarter-height clear space; optional caps heading; `onBadgeClick` hook). A live badge is a new-tab link named "Download ELO RATED on the App Store" / "Get ELO RATED on Google Play"; a badge without a listing is a `role="group"` (`aria-disabled`) named "App Store: coming soon" / "Google Play: coming soon", never a link. Tests `apps/web/components/app-links/store-badges.test.tsx`.
- Placements: the landing hero ("Get the app", `md`, the download moment) and the landing footer (`sm`) in `apps/web/components/landing/`; a footer on the (legal) layout (`apps/web/app/(legal)/layout.tsx`, `sm`), which also covers `/support`; and, visible only when the web app is unlocked, `/login` and `/signup` (below the form and SSO buttons), a centered block above the profile link in the desktop sidebar (`SidebarAppBadges` in `apps/web/components/layout/sidebar-footer.tsx`, rendered by `apps/web/app/(app)/layout.tsx` outside the athlete Suspense so it never shifts the profile row) and a "Get the app" plate on Settings.
- Apple Smart App Banner: `itunes` metadata in `apps/web/app/layout.tsx`, only once `NEXT_PUBLIC_APP_STORE_URL` is set; `/c/[token]` adds `app-argument` with the invite URL on the public origin (`https://elorated.com`). No Android equivalent (deprecated). Tests `apps/web/app/layout.test.ts`, `apps/web/app/c/[token]/page.test.ts`.
- `apps/web/e2e/store-badges.ts`: a shared, store-aware badge assertion for the smoke, invite and landing-lock specs; `playwright.config.ts` passes `NEXT_PUBLIC_PLAY_STORE_URL` through too.

**Changed**
- Invite landing `/c/[token]` (`apps/web/components/invites/`): `InviteStoreBadges` ("Get the app", both stores) replaces the App Store CTA in every state, and `AppFirstLinks` (Open in app as the red CTA, then the badges) replaces `StoreFirstLinks`. An App Store tap still logs `app_store_tapped`; a Google Play tap logs nothing, because jr_be's `log_invite_landing_event` accepts only its fixed step list (a `play_store_tapped` step needs a backend migration).
- Invite outcomes (`apps/web/components/invites/invite-actions.tsx`): Open in app is the red CTA after a success (match ready, booked, now friends) and for the locked hand-offs ("Finish in the app", "Accept in the app"). A dead-end error (expired, taken, withdrawn, own link, link turned off, ...) has no red CTA, with Open in app secondary, and the under-16 outcome shows neither Open in app nor the store badges. Tests `invite-actions.test.tsx`, `invite-landing.test.tsx`, `app-links.test.tsx`; e2e `invite-landing.spec.ts`, `landing-lock.spec.ts`, `smoke.spec.ts`.
- `apps/web/.env.example` documents both store keys with the expected URLs.

**Removed**
- `apps/web/lib/app-store.ts` (`appStoreUrl()`, `isAppStoreLive()`) and `apps/web/components/app-store/app-store-cta.tsx` with their tests, folded into `lib/app-links.ts` and `StoreBadges` (labels "Get it on the App Store" / "Coming soon to the App Store" retired).

### Web: landing page at elorated.com, web app lockdown flag, /support, invite CTAs and domain fixes (epic jits-6si3)

`elorated.com` serves the Vercel project `jits_web` since 2026-10-14. The website is now one public landing page that sends people to the mobile app, and the live web app is locked behind `NEXT_PUBLIC_WEB_APP_ENABLED` (unset means locked; the exact string `"true"` restores today's web app; it is build-time, so a change needs a redeploy). Spec: `specs/web-landing/spec.md`. Mobile: the `WEB_APP_URL` change in `packages/shared` reaches installed apps only through a later production OTA (JS-only, runtime 0.5.0); until then, mobile share links keep pointing at `jitsweb.vercel.app`, which serves the same deployment.

**Added**
- Landing page: `apps/web/app/welcome/page.tsx` (internal route; only ever served at `/`) and `apps/web/components/landing/` (hero with `apps/web/public/landing/hero.jpg`, how it works, footer with Terms, Privacy, Support and the French legal links).
- `/support` (`apps/web/app/(legal)/support/page.tsx`), the App Store Support URL: contact `info@elorated.com`, how to delete an account, report a problem, legal links.
- `apps/web/app/robots.ts` (never disallows `/c/`, so invite link previews keep working).
- `apps/web/lib/web-app-lock.ts` (`isWebAppEnabled()`, `LANDING_INTERNAL_PATH`).
- App Store CTA helper and component (superseded by the store badges entry above, which removed them).

**Changed**
- Proxy lock gate (`apps/web/lib/supabase/proxy.ts`, `apps/web/lib/supabase/public-paths.ts`): while locked, `/` rewrites to the landing for everyone (no Supabase call), and every path outside `LOCKED_ALLOWED_PATHS` / `LOCKED_ALLOWED_FILES` (legal pages, `/support`, `/c/<token>`, `/.well-known/`, invite telemetry, password reset and auth plumbing, root files) redirects to `/`. `/welcome` always redirects to `/`. `/support` is public in both states.
- Invite landing CTAs when locked (`apps/web/components/invites/`, `apps/web/app/c/[token]/actions.ts`): no links to `/signup`, `/eua` or `/login`; the App Store CTA and "Open in app" instead, and accept actions return "Finish in the app" / "Accept in the app" outcomes instead of redirecting into blocked routes. "Open in app" takes the red primary styling while the App Store URL is unset.
- `/forgot-password` hides its Login link and `/error` reads "Back to ELO RATED" (to `/`) while locked.
- Root metadata (`apps/web/app/layout.tsx`): `metadataBase` uses `publicSiteOrigin()`; description "BJJ matches, filmed and rated."
- `WEB_APP_URL` (`packages/shared/src/constants.ts`) and `DEFAULT_PUBLIC_ORIGIN` (`apps/web/lib/invites/site-origin.ts`) are `https://elorated.com`; host tests updated, and the two invite link parsing tests keep a labelled legacy-host (`jitsweb.vercel.app`) case.
- Legal documents' host facts (`TERMS.md`, `PRIVACY_POLICY.md`, `TERMS.fr.md`, `PRIVACY_POLICY.fr.md`): `jitsweb.vercel.app` references now name `https://elorated.com`; no other wording or date changes. `packages/shared/src/legal/documents.generated.ts` regenerated with `npm run legal:sync` (new content versions for all four documents).
- `CLAUDE.md` production facts: web prod URL is `https://elorated.com`, the lockdown flag and how to restore the web app, Supabase Auth Site URL and redirect allow-list as of 2026-10-14.

**Removed**
- `APP_STORE_URL` (`apps/web/lib/invites/constants.ts`) and its App Store search fallback; every store link goes through `apps/web/lib/app-links.ts` (see the store badges entry above).

### Mobile 1.0: Sign in with Apple on, version 1.0, permission purpose strings (jits-8s9v)

The first App Store binary offers Google sign-in, so App Review guideline 4.8 needs Sign in with Apple. Native change: needs a TestFlight build (an OTA cannot add the entitlement), and the Supabase prod Apple provider must be on first.

**Changed**
- `apps/mobile/app.json`: `expo.version` is `1.0` (equal to the App Store Connect version; `runtimeVersion` policy `appVersion`). After this merges, `main` and `development` publish OTAs for runtime 1.0 only, which no device has until the 1.0 build installs; any further 0.5.0 OTA must be published from a 0.5.x branch cut before this change (for example `release/0.5.x` at `cc771d9c`). `ios.usesAppleSignIn: true` and the `expo-apple-authentication` plugin are back, so the build carries `com.apple.developer.applesignin`; the strip plugin `apps/mobile/plugins/with-no-apple-signin.js` is deleted.
- Purpose strings (guideline 5.1.1), identical in every source that writes them so plugin order cannot change the result: camera "ELO RATED uses your camera to record your matches." (build 25 shipped the image picker's profile picture text), microphone "ELO RATED uses your microphone so your match recordings include audio.", location when in use "ELO RATED uses your location when you go live or challenge someone, so nearby athletes can find you and your match can start on the same mat.", photo library "ELO RATED uses your photo library to save your match highlights." and add-only "ELO RATED saves your match highlights to your photo library.". `expo-location` no longer writes the Always keys (set to `false`) and background location stays off; `expo-secure-store` no longer declares Face ID (`faceIDPermission: false`, the app uses no biometrics).
- `apps/mobile/lib/env.ts`: `APPLE_SIGN_IN_DEFAULT = true`. `EXPO_PUBLIC_APPLE_SIGN_IN` is now a two-way bundle override (`false` / `0` hides, `true` / `1` shows; `parseBooleanOverride` replaces `parseBooleanFlag`), kept only as an emergency kill switch: hiding Apple while Google is visible on iOS violates guideline 4.8.
- Login: the Apple button sits above "Continue with Google", and `AppleSignInButton` uses the app button height (`BUTTON_HEIGHT`, 56) instead of 52, so Apple is never less prominent than Google. Signup shows Apple under Continue (it has no Google button).
- Tests: `apps/mobile/__tests__/app-json-native.test.ts` pins the entitlement, version, plugin options and purpose strings; `apps/mobile/__tests__/screens/auth/apple-sign-in-gate.test.tsx` covers the default-on button, the kill switch, the override parser and Apple before Google on login.

### Legal: one shared source for the Terms and Privacy Policy on web and native; French /terms/fr and /privacy/fr

The new legal texts use constructs the tiny legal Markdown reader did not support, and Quebec requires French versions.

**Added**
- `apps/web/app/(legal)/terms/fr/page.tsx`, `apps/web/app/(legal)/privacy/fr/page.tsx`: public French pages rendering the repo-root `TERMS.fr.md` and `PRIVACY_POLICY.fr.md` (`lang="fr"` on the article), listed in `apps/web/lib/supabase/public-paths.ts`. Each legal page has a language switch link ("Français" on the English page, "English" on the French page), and all four pages carry `alternates` metadata (canonical plus `en` / `fr`), resolved against `publicSiteOrigin()` by a `metadataBase` in `apps/web/app/(legal)/layout.tsx` (never the per-deployment VERCEL_URL; test `apps/web/app/(legal)/layout.test.ts`).
- `apps/web/components/legal/legal-nav.tsx`: the (legal) header nav follows the page's language ("Conditions" / "Confidentialité" linking to the French pages on /terms/fr and /privacy/fr).

**Changed**
- The legal Markdown reader (now `packages/shared/src/legal/markdown.ts`, see below) reads ordered lists (`1. `, with continuation lines; "5.1 **Title.**" stays a paragraph, and only an item numbered 1 interrupts a paragraph, as in CommonMark), GitHub-style pipe tables (header, separator, body rows; a missing separator or one whose cell count differs from the header's degrades to a paragraph) and `*italic*`; new `blockSpans` helper.
- `apps/web/components/legal/legal-document.tsx`: renders `<ol>` lists, tables in their own `overflow-x-auto` box (no horizontal page scroll on phones; a 36rem minimum width so columns stay readable; small text, bold header row; a focusable region named from its header cells, "Table: Provider, What they do for us, ..." or "Tableau: ...", with a focus-visible ring) and italics; takes `lang` and an optional `alternate` language link.
- The legal sync script bundles the French files too, and the legal tests (now `packages/shared/src/legal/documents.test.ts` and `markdown.test.ts`) check all four files: sync, titles, ordered lists, tables, italics, numbered clauses, and a guard that no bundled document leaves unsupported Markdown (any `*`, table rows, `\|`) as text. `apps/web/app/(legal)/layout.tsx` uses the new nav (tests: `apps/web/components/legal/legal-nav.test.tsx`); `apps/web/components/legal/legal-document.test.tsx` follows the final English texts (it pinned old headings) and covers the French table region.

**Shared legal documents (jits-rog5.8)**

The repo-root `TERMS.md`, `PRIVACY_POLICY.md`, `TERMS.fr.md` and `PRIVACY_POLICY.fr.md` stay the single source; web and native now render the same parsed blocks from `@jits/shared/legal`, and the placeholder `TOS_TEXT` is gone. Mobile is JS-only (OTA-eligible).

**Added**
- `packages/shared/src/legal/` (`@jits/shared/legal`, a new `./legal` export; deliberately not re-exported from the root `@jits/shared` barrel, the four documents are about 290 KB of text): `documents.generated.ts` (one constant per document, `TERMS_EN`, `TERMS_FR`, `PRIVACY_EN`, `PRIVACY_FR`, each with `markdown`, `title`, `effectiveDate`, `lastUpdated` and `version`, the first 12 hex characters of the SHA-256 of the text, for recording what was accepted in jits-rog5.2), `types.ts`, `index.ts` (`LEGAL_DOCUMENTS` and re-exports), and `paths.ts` (`@jits/shared/legal/paths`: `LEGAL_WEB_PATHS`, `isLegalDocId()`, `isLegalLang()`, with no document text, for code that only links to the documents). Line endings are normalised to LF before hashing, and a new root `.gitattributes` keeps `*.md` and the generated module LF.
- `apps/mobile/components/legal/terms-key-points.tsx`: the waiver notice (the Terms' key points in a short scroll box, Section 5 waiver first), shared by profile setup and invite setup.
- Mobile loads Inter Regular Italic (`Inter_400Regular_Italic` from the already-installed `@expo-google-fonts/inter`, via `useFonts` in `app/_layout.tsx`; a JS asset, OTA-safe) as `font-body-italic`, because iOS does not slant a custom font; legal italics use it. The design system kit's font list does not include it yet.
- `packages/shared/scripts/sync-legal-docs.mjs` and `npm run legal:sync` (root and `@jits/shared`): bundles the four files and reads the dates from both label styles and both languages; `--check` exits 1 when the module is stale.
- `apps/mobile/components/legal/legal-document.tsx`: native renderer of the same blocks (headings as accessibility headers, bullets, ordered lists from their own start, quotes, tables in a sideways `ScrollView` at a fixed 168pt column width and named "Table: ..." / "Tableau: ...", bold, italic, an amber mono TBD marker, French text read with a French voice). `LegalDocumentList` virtualizes a whole document with a `FlatList` over its blocks (about 200 per document), so opening the 12k-word Terms never freezes a frame; `LegalBlocks` draws a short excerpt in place.
- `apps/mobile/app/legal/[doc].tsx`: the Terms or the Privacy Policy as a modal on the ROOT stack (registered in `app/_layout.tsx`, outside `(app)`, so it opens signed out and over profile setup), with the document title, an EN / FR toggle (English by default; French first for Quebec is jits-rog5.3) and a close button. `apps/mobile/lib/legal/legal-copy.ts`: `legalHref()`, the short titles and the agreement label. `apps/mobile/components/legal/legal-links.tsx`: "Read the full Terms of Service" / "Read the Privacy Policy" links into the modal.
- Settings: a plate with TERMS OF SERVICE and PRIVACY POLICY rows opening the modal (the App Store wants the privacy policy reachable in the app).
- Tests: `packages/shared/src/legal/documents.test.ts` (staleness per file and of the whole generated module via `--check`, titles, dates, versions stable and distinct, web paths, the Key points excerpt for EN and FR with the waiver bullet first, the stray-markup and TBD guards for all four files) and `markdown.test.ts` (the parser tests moved from web, plus `firstSection`, `tableLabel`); mobile `__tests__/components/legal/legal-document.test.tsx`, `__tests__/app/legal-route.test.tsx`, `__tests__/components/profile-setup/tos-step.test.tsx`, legal cases in `__tests__/screens/invite/invite-setup.test.tsx` and `__tests__/screens/settings-practice-row.test.tsx`; web `apps/web/components/auth/eua-form.test.tsx`.

**Changed**
- Mobile profile setup Terms step (`components/profile-setup/tos-step.tsx`): shows the Terms' own "Key points (please read)" section (parsed from `TERMS_EN`, waiver bullet at the top of the box) instead of the placeholder text, with links to the full Terms and the Privacy Policy. The single unticked checkbox now reads "I agree to the Terms of Service, including the Assumption of Risk, Waiver and Release of Liability in Section 5, and I have read the Privacy Policy." Two checkboxes and server-side version recording stay with jits-rog5.2.
- Mobile invite setup (`app/invite-setup.tsx`): the "Read terms" toggle over the placeholder text is replaced by the same waiver notice as profile setup (key points inline, Section 5 first), the same links and the same unticked checkbox and label (owner decision).
- Mobile setup wizard (`components/profile-setup/setup-wizard.tsx`): the Terms step header reads "Terms of Service" (was "End User Agreement"; test `__tests__/components/profile-setup/setup-wizard-labels.test.tsx`).
- Help copy: web `/settings/help` links the Privacy Policy (`/privacy`) instead of citing one "linked in the End User Agreement"; mobile Help says the Privacy Policy is in Settings (`__tests__/screens/settings-help.test.tsx` updated).
- Web `/eua` (`components/auth/eua-form.tsx`, `app/(auth)/eua/page.tsx`): the same Key points excerpt, rendered on the server with the new `LegalExcerpt` and passed in (the document stays out of the client bundle), links to `/terms` and `/privacy` in a new tab above the checkbox, and the same checkbox label as plain text (no links inside the label); the header reads "Terms of Service".
- Web legal pages and `components/legal/legal-document.tsx` read from `@jits/shared/legal`; `tableLabel` moved to the shared parser.
- `design/native-screens/build-board-map.py`, `board-map.json`, `README.md`: the shared legal files replace `tos-content.ts` in the drawn-copy allowlist.

**Removed**
- `packages/shared/src/utils/tos-content.ts` (`TOS_TEXT`), `apps/web/lib/legal/` (`markdown.ts`, `documents.generated.ts`, `documents.test.ts`, now in shared) and `apps/web/scripts/sync-legal-docs.mjs` (now `npm run legal:sync`).

**Legal navigation (jits-rog5.10)**

Both documents are fully navigable on native, and the shared parser gives the web pages the same section anchors and links. Mobile is JS-only (OTA-eligible).

**Added**
- `packages/shared/src/legal/references.ts` (exported from `@jits/shared/legal`): `sectionKey` / `sectionIndex` (numbered H2s "5.", Privacy H3s "4.6", Terms clause paragraphs "24.3"), `sectionAnchor` ("section-24-3"), `documentOutline(blocks)` (`[{ index, text, level, section }]` for every H2 and H3), `linkReferences` and `parseLegalDocument(doc, markdown)`. A new inline span kind `{ kind: "ref", text, style, target: { doc, section? } }` marks, outside headings only: "Section 5", "Sections 22 and 23", "section 4.6", "SECTION 5", "article 24.3", "articles 5, 22 et 23" (each number that is a section of the same document; a number that is not, such as "section 61 of the Family Law Act" or "article 1477 du Code civil", stays text, and a run followed by "of the" / "du" / "de la" is never linked), and the other document by its exact title ("Privacy Policy" / "Politique de confidentialité" in the Terms, "Terms of Service" / "Conditions d'utilisation" in the Privacy Policy). Tests: `references.test.ts` on all four documents (outline matches the H2/H3 count and block indices, EN and FR number the same sections, linking never changes the text or touches headings, every target resolves, statutes are never linked, the key points' "SECTION 5" / "ARTICLE 5" link to Section 5).
- Mobile legal modal (`app/legal/[doc].tsx`): a two-row header that fits 320pt (row 1: title, Contents / Sommaire, Close; row 2: a Terms | Privacy switch with radio semantics, French labels "Conditions" / "Confidentialité", and EN | FR); both switches act in place and keep the other choice. Contents opens a panel over the text inside the modal (not a gorhom sheet: its portal sits in the root layout, under the native modal) listing the H2 sections; a tap jumps there with `scrollToIndex`, and a jump to a row not yet measured scrolls near it by the average row height and retries, at most 5 times. `?section=5` opens it at a section. References are tappable (`accessibilityRole="link"`): a section jumps, the other document switches.
- `legalHref(doc, lang?, section?)` (`apps/mobile/lib/legal/legal-copy.ts`), plus the switch, Contents and Close labels. The key points on profile setup and invite setup link their references into the modal, so the waiver bullet's "SECTION 5" opens the Terms at Section 5.
- Web: numbered headings and clauses carry stable ids (`/terms#section-5`, `/terms#section-24-3`); references render as links (`#section-N` on the same page, `/privacy` or `/terms` in the page's language for the other document); the /eua excerpt opens them in a new tab (`/terms#section-5`). `LegalDocument` takes a `doc` prop to turn them on. E2E smoke: `/terms#section-5` lands on Section 5.

- The Terms' own "Contents" list links each item to its section (web `#section-N`, native jump), only when every item matches its section's heading.
- `apps/mobile/components/legal/contents-panel.tsx`: the Contents panel, a modal view for screen readers (`accessibilityViewIsModal`; the text behind it gets `importantForAccessibility="no-hide-descendants"`), with a header that takes accessibility focus when it opens. Android back closes the panel, not the modal. It leaves out the Terms' own in-text "Contents" heading.
- `apps/mobile/lib/legal/use-list-jump.ts`: the jump with its bounded retry, now cancelled by a newer jump, a document or language switch and unmount, and ignoring a failure for any other row.

**Changed**
- `apps/mobile/components/legal/legal-document.tsx`: renders reference spans (tappable with `onRef`, plain text without), and `LegalDocumentList` forwards its FlatList ref.
- The modal header's first row has a minimum (not fixed) height of 52pt, and its labels are capped at 1.3x Dynamic Type like the header status chip (`Chip` gained an optional `maxFontSizeMultiplier`).
- A document's title inside a clause's own bold heading ("1.6 **Privacy Policy and feature rules.**") is not linked.
- `PRIVACY_POLICY.md`: "(see 16.3)" reads "(see section 16.3)" in the US sensitive information row, matching the French and linking like it (owner-approved wording fix; the English Privacy Policy version hash changes).

## OTA "Reel viewer Instagram handle" (runtime 0.5.0), 2026-10-14

Production OTA group `9836f765-29f9-4fa0-8592-bc92db02e549` (iOS `01a13d1b-5124-7651-be64-9de64e66ffbc`, Android `01a13d1b-5124-7208-b591-64f178780975`), published from the new branch `release/0.5.x` at `8dc39ed8`. That branch was cut from `56c0ef2c` (the base of OTA 88d790c9) and carries cherry-picks of `f68e7963` and `0c762444` from feature PR #94; it exists because, since the 1.0 change (jits-8s9v), `development` and `main` publish OTAs for runtime 1.0 only. JS-only, non-critical (`updateCriticalIndex` unchanged). Gate on `release/0.5.x`: typecheck clean, mobile 6175 passed (1 skipped), web 678, shared 1203, `expo export` iOS ok. Consumes the jr_be specs 021 and 022 (reels name the recorded submission, for example `WIN BY REAR NAKED CHOKE`, and carry `@elorated`; every prod reel was re-rendered 2026-10-15). Device QA (the universal link opening the Instagram app) was not run on hardware. Rollback target: "Highlight viewer drops the title" group `88d790c9-b611-4bef-a1d9-e15ca49ef2ba`.

### Mobile: reel viewer shows the subject's Instagram handle (jits-uq3j, PR #94)

Owner decision 2026-10-14: the full-screen reel viewer drops its secondary action (Open match for a participant, View profile otherwise). Under the mono date and duration line it now shows the reel subject's Instagram handle as a small tappable `@handle` (`font-body text-small`, `ON_MEDIA.text`) that opens `https://www.instagram.com/<handle>/` with `Linking.openURL` (failures are ignored); nothing renders when the subject has no handle. JS-only (OTA-eligible).

**Added**
- `packages/shared/src/utils/instagram-handle.ts`: `instagramProfileUrl(handle)`, the shared profile URL builder, with tests in `instagram-handle.test.ts`.
- `apps/mobile/components/highlight-viewer/viewer-meta.tsx`: the `@handle` link under the date line (accessibility role `link`, label and hint from `VIEWER_COPY`), with a hit slop that reaches the 44 pt target (`0c762444`).

**Changed**
- `packages/shared/src/api/queries.ts`: `instagram_handle` joins `ATHLETE_GUARD_SELECT` and `AthleteGuardRow`, so the signed-in athlete's handle is in the auth context.
- `apps/mobile/lib/highlight/reel-meta.ts`, `reel-types.ts`, `use-reel-lane.ts`, `apps/mobile/components/highlight-viewer/viewer-ready.tsx`, `reel-binding.ts`: own lane items and the single-reel viewer take the viewer's live handle at render (`pageMeta`); `ReelItem` gains an optional `subjectInstagramHandle` for the reserved non-own lanes.
- Tests: `apps/mobile/__tests__/components/highlight-viewer/reel-pager.test.tsx`, `viewer-actions.test.tsx`, `viewer-screen.test.tsx`, `apps/mobile/__tests__/lib/highlight/reel-meta.test.ts`, `reel-types.test.ts` and the reel fixtures.

**Removed**
- `reelSecondaryAction`, `secondaryHref`, `metaFromItem` / `metaFromDetail`, `VIEWER_COPY.openMatch` / `viewProfile`, `viewerIsParticipant`, `subjectAthleteId`, and the `viewer-open-match` / `viewer-view-profile` testIDs.

## OTA "Highlight viewer drops the title" (runtime 0.5.0), 2026-10-14

Production OTA group `88d790c9-b611-4bef-a1d9-e15ca49ef2ba` (iOS `01a13ac9-32c0-7296-aad3-8a9d4ac5bf91`, Android `01a13ac9-32c0-7c36-93d4-c4b4040c4348`) from jits_web `main` `56c0ef2c` (release PR #83 of development `9323a2d4`, feature PR #82), published from a clean worktree so local `.env` files could not leak in. JS-only, non-critical (`updateCriticalIndex` unchanged). Needs the jr_be spec 020 backend, live on prod since 2026-10-14T00:59:56Z (reels now carry the name only, the result on the frame, the centred watermark and the 4 s endcard; every existing prod reel was re-rendered; `multi_angle_highlights_enabled` turned on). Rollback target: "ELO in the header" group `bcbc74ea-3164-4bd6-b030-655193b3d5bc`.

### Mobile: highlight viewer drops the title (spec 020)

Spec 020 section D (owner decision 2026-10-13): the full-screen reel viewer no longer draws a title line (`vs {opp}` on your own reel, the subject's name on someone else's); the mono date and duration line and Open match / View profile stay. The play / pause VoiceOver label now names whose reel it is. JS-only (OTA-eligible).

**Changed**
- `apps/mobile/components/highlight-viewer/viewer-meta.tsx`: the `viewer-title` Text is removed.
- `apps/mobile/lib/highlight/reel-meta.ts`: `ReelMetaInfo.title` and the `vs()` helper are removed from `metaFromItem`, `metaFromDetail` and `pageMeta`.
- `apps/mobile/components/highlight-viewer/viewer-ready.tsx`, `viewer-frame.tsx`, `reel-video.tsx`, `reel-binding.ts`: `ViewerReady` passes the reel's subject (own, or the lane item's `opponentName` for a reel that is not yours) through `ViewerFrame` into `ReelVideo`.
- `apps/mobile/lib/highlight/highlight-copy.ts`: new `reelPlayerLabel(durationS, subject)` and `ReelSubject`; `playerLabel` is unchanged (match detail's player keeps it).
- `apps/mobile/lib/highlight/reel-types.ts`: the `opponentName` doc now says it also feeds the viewer's VoiceOver label.
- Tests: `apps/mobile/__tests__/lib/highlight/highlight-copy.test.ts` (new: `reelPlayerLabel` own, named, blank and missing names), `apps/mobile/__tests__/lib/highlight/reel-meta.test.ts`, `apps/mobile/__tests__/components/highlight-viewer/viewer-actions.test.tsx`, `apps/mobile/__tests__/components/highlight-viewer/reel-pager.test.tsx` (no title line for own and not-own pages; own, named and nameless not-own labels).

**Fixed**
- `apps/mobile/components/highlight-viewer/reel-video.tsx`: VoiceOver read "Your highlight reel, N seconds" on someone else's reel; it now reads "{Name}'s highlight reel, N seconds" ("Highlight reel, N seconds" when the name is missing).

## OTA "ELO in the header" (runtime 0.5.0), 2026-10-09

Production OTA group `bcbc74ea-3164-4bd6-b030-655193b3d5bc` (iOS `01a1225b-9979-7309-bbf5-1b91bdc33dc2`, Android `01a1225b-9979-7073-9f74-868479146baa`) from jits_web `main` `cb06ce8a` (release PR #79 of #78). JS-only, non-critical. Heading added 2026-10-14; the release was recorded in CLAUDE.md by PR #80.

### Mobile: Elo in the header, wordmark + rating on every tab root (epic jits-1ez5)

Owner-approved option F "Wordmark + ELO" from the Elo in the Header review. Every tab root (Home, Arena, Matches, Rankings, Profile) shows the "ELO RATED" wordmark with the athlete's rating beside it; tapping the rating opens Your numbers. Owner decisions: the rating's Dynamic Type cap is the chip's 1.3x (not the proposed 1.15x); pushed screens keep `AppHeader`; no streak anywhere. JS-only (OTA-eligible).

**Added**
- `apps/mobile/components/layout/header-elo.tsx`: `HeaderElo`, after the wordmark: a 1px `hairline-strong` rule, then `current_elo` in mono 700 16px `ink` on the wordmark's baseline (Dynamic Type capped at 1.3x, never truncated). Reads the auth context only (first frame, no fetch). The rating is one button in a 44pt tall row, label "Your rating N", hint "Opens your numbers" (jits-1ez5.1).
- `apps/mobile/components/layout/your-numbers-sheet.tsx`: the Your numbers sheet (gorhom, shared sheet chrome, mounted only while open): the rating at 44px with the last match's delta, a sparkline of the last 20 matches' `rating_after` with the peak as a dashed line, global rank "#37 of 412" with "Top 9%" (rounded up), the record (`formatRecord`, kept on one line), peak (`highest_elo`) and this month (summed from the rating history with `sumEloThisMonth`, the helper `useProfileData` now shares; "Unavailable" when the history read fails, never a made-up 0); a draw's last-match delta is amber; the content scrolls under a height capped below the top safe area, and the fixed-shape values cap at 1.3x; "Unranked" and "Your first match sets your rank." when `stats.total_matches` is 0; skeleton cells while the summary loads and an inline Try again when it fails; "View full stats" pushes `/(app)/profile/stats` (jits-1ez5.2).
- `apps/mobile/lib/dashboard/use-dashboard-summary.ts`: `useDashboardSummary`, Home's dashboard read moved to a shared hook on the one `dashboard:<athleteId>` cache entry, so Home and the sheet share it (`quiet` skips Home's toast).
- `apps/mobile/lib/rating/header-elo.ts`: the header rating's constants (`HEADER_ELO_MAX_FONT_SCALE` = `CHIP_MAX_FONT_SCALE`, `HEADER_DELTA_HOLD_MS` 4000), the delta width budget, the transition and its `useHeaderEloMoment` hook, and `noteRatingWatched` (the verdict marks the rating it showed).
- `apps/mobile/lib/rating/your-numbers.ts`: the sheet's derived values (`topPercent`, `rankCell`, `recordCell`, `peakNote`, `lastMatchDelta`, `monthStartLabel`, `sparkPoints`).
- `packages/shared/src/api/queries.ts`: `getEloHistoryResult`, `get_elo_history` as a `Result`, so Your numbers tells a failed read ("Unavailable") from an empty history (an athlete with only legacy casual matches: "Your next match starts your rating line.", This month 0).
- `apps/mobile/lib/profile/elo-this-month.ts`: `sumEloThisMonth`, the "this month" sum shared by `useProfileData` and Your numbers.
- `apps/mobile/lib/navigation/use-screen-focused.ts`: `useScreenFocused`, moved out of `header-status-chip.tsx` (now used by the chip and the header rating).
- Post-match moment "Header ELO roll" (jits-1ez5.4, registered in the DESIGN.md and `design/system/project/Motion.md` Motion registry): when `current_elo` changes on the focused tab root, the rating rolls once (`RollingNumber`) and a `DeltaChip` (▲ +14 / ▼ −11) holds beside it about 4s, then fades; skipped when it would not fit beside the chip; a rating already watched on the verdict does not roll again (the slot is consumed once); a negative delta is amber only for the change a draw verdict started from (its `elo_before`), once; each change has an in-memory epoch, so the same from -> to later rolls again; the rating sizes itself from the system text scale up to 1.3x (OS scaling off); one VoiceOver announcement ("Your rating N, up D"); the sheet closes when its tab loses focus; no haptic. Reduce Motion: the landed value at once, the delta shown then removed in place.
- Tests: `apps/mobile/__tests__/lib/rating/header-elo.test.tsx` (width budget at 375 and 390pt, transition, play-once roll, delta fit and hold, Reduce Motion), `apps/mobile/__tests__/lib/rating/your-numbers.test.ts` (top %, Unranked, record, this month, sparkline), `apps/mobile/__tests__/components/layout/your-numbers-sheet.test.tsx`.

**Changed**
- `apps/mobile/components/layout/brand-header.tsx`: `BrandHeader({ title, onArena })` is the one tab-root header: wordmark, rule, rating left; `TabHeaderActions` (moved here) right. The tab title is no longer drawn; each tab root keeps an accessibility-only heading (`tab-header-title-<tab>`, the match-loop harness's tab proof). The wordmark is no longer a VoiceOver stop.
- `apps/mobile/app/(app)/(tabs)/arena/index.tsx`, `matches/index.tsx`, `profile/index.tsx`, `leaderboard/index.tsx`, `(home)/index.tsx`: all five tab roots use `<BrandHeader title="..." />`. Arena, Matches and Profile lose the drawn ARENA / MATCHES / PROFILE titles. The bar's side padding is 16pt or the side safe area (`Math.max(16, insets.left/right)`), as TabHeader had; Home and Rankings move from `px-4` (14px) to it.
- `apps/mobile/components/layout/header-status-chip.tsx`: optional `onSpareWidth` reports the width the chip leaves unused (for the post-match delta).
- `apps/mobile/components/ui/elo-system/rolling-number.tsx`: optional `maxFontScale` (default 2x) for the rolling digits. `delta-chip.tsx`: optional `maxFontSizeMultiplier`.
- `apps/mobile/components/match-flow/verdict/verdict-step.tsx`: records the stamped post-match rating as watched (so the header does not roll it a second time after the exit) and the outcome of every non-disputed verdict (so the header colors a draw amber).
- `CLAUDE.md` "Tab header rule", `DESIGN.md` and `design/system/project/` (`components/AppHeader/README.md`, `Layout.md`, `Components.md`, `Accessibility.md`, `Motion.md`, `Typography.md`, `tokens.json`): the new header rule, the 1.3x rating cap and the Motion registry row.
- `tools/match-loop/sim/match-detail.ts`: comment only; `tab-header-title-matches` is still the Matches tab proof.
- `apps/mobile/__tests__/lib/invites/pending-invite.test.ts`: pins the clock in "keeps the first touch" (it read the real date and started failing once the 2026-10-01 fixture expired).

**Removed**
- `apps/mobile/components/layout/tab-header.tsx` (`TabHeader`): every tab root uses `BrandHeader`.
- Home (`apps/mobile/app/(app)/(tabs)/(home)/index.tsx`, jits-1ez5.3): the "Welcome back" / "Welcome" MetaTag, the display name and the `EloTile` hero, with their imports. Home is now: header, Resume (when a match is open), Highlights, the practice offer or invite card, Recent Activity.
## OTA "Film tab label + feed cards open match detail" (runtime 0.5.0), 2026-10-09

Production OTA group `91e6cddd-18e2-487e-8f27-92df29c532d1` (iOS `01a12233-56e5-717a-bc73-2b4267ec9224`, Android `01a12233-56e5-7067-b167-bddde6f8ef89`) from jits_web `main` `38924821` (merge of development `1b80e4da`, pushed directly without a PR at the owner's request), published from a clean worktree so local `.env` files could not leak in. JS-only, non-critical (`updateCriticalIndex` 1, unchanged). Rollback target: `f4144216-2bf7-49a2-b858-983a128c96b7`. No backend dependency.

### Mobile: the Matches tab is labelled Film; feed cards open match detail first

Owner request 2026-10-09. JS-only (OTA-eligible). The route stays `matches`, so deep links, the Film Room redirect and testIDs are unchanged.

**Changed**
- `apps/mobile/app/(app)/(tabs)/_layout.tsx`, `apps/mobile/app/(app)/(tabs)/matches/index.tsx`: the tab bar label and the tab header read `Film` instead of `Matches`.
- `apps/mobile/app/(app)/settings/help.tsx`: the footage paragraph points to "the Film tab". `apps/mobile/components/reels/reel-tile-copy.ts`: the reel "See all" accessibility label is "See all, open Film".
- `apps/mobile/components/matches/match-feed-card.tsx`, `match-feed-media.tsx`, `match-list-layout.tsx`: tapping a card's media now opens match detail (the result page) instead of playing the video; the `onPlay` path is removed. Playable cards keep the play glyph and duration as a "has film" cue, and the media's accessibility label reads "Open match vs ...".

**Fixed**
- `apps/mobile/__tests__/lib/invites/pending-invite.test.ts`: "keeps the first touch" pins the clock inside the 7-day token TTL; it went red once 2026-10-08 passed.

## OTA "Breakdown heading without AI" (runtime 0.5.0), 2026-10-07

Production OTA group `f4144216-2bf7-49a2-b858-983a128c96b7` (iOS `01a1187d-8aa5-7bdc-a728-5966b18461cd`, Android `01a1187d-8aa5-79f1-81cb-2f4eac46e086`) from jits_web `main` `815b27d8` (release PR #74 from #73; development merge `06cdac78`). JS-only, non-critical. Rollback target: `be389c6c-e64e-4493-ac33-e54ca9fcf905`. Shipped alongside the jr_be 2026-10-07 release (main `46ca8aa`, specs 017 and 018: AI wording hidden on the API for non-admins behind `ai_labels_public` (off), no burned-in move chip on new reels, recorded-result outro); the client does not depend on it. Pending (owner-gated): re-render of existing reels (jr_be-du1.12) and the App Store copy rewrite (jr_be spec 017 B4).

### Mobile and web: breakdown heading without "AI", tier badge admin-only (jits-xfvd.21)

AI move wording stays hidden from non-admins until label accuracy reaches about 95% (owner decision 2026-10-07; jr_be spec `specs/017-ai-label-removal/spec.md` section B, backend counterpart jr_be-du1.10). Admins and founders (`useShowAnalysisLabels` / `canSeeAnalysisLabels`) see exactly what they saw before. JS-only (OTA-eligible).

**Changed**
- `apps/mobile/components/match-detail/ai-breakdown.tsx`: the plate heading reads `BREAKDOWN` (accessibility label "Breakdown") for non-admins in every phase, and the `STANDARD` / `PREMIUM` tier badge renders only for admins, who keep `AI BREAKDOWN` / "AI breakdown". New exported constants `BREAKDOWN_HEADING`, `BREAKDOWN_HEADING_ADMIN`, `BREAKDOWN_A11Y`, `BREAKDOWN_A11Y_ADMIN`. `testID="ai-breakdown"`, the file and `AiBreakdown` keep their names; `NoMatchBreakdown` and the `ANALYZING n/m` status words are unchanged.
- `apps/web/components/domain/video-analysis-viewer.tsx`: `ChunkStrip` takes `showLabels` and prints `requested_tier` to admins only; everyone else sees the chunk count alone.

**Added**
- `apps/mobile/__tests__/components/match-detail/ai-breakdown.test.tsx`: non-admin heading, accessibility label, no `AI` word and no tier word in every phase; admin heading and badge for both tiers. `apps/mobile/__tests__/screens/match-detail.test.tsx` and `apps/web/components/domain/video-analysis-viewer.test.tsx` gain admin and non-admin cases.

## OTA "Matches tab + Home Highlights carousel" (runtime 0.5.0), 2026-10-06

Production OTA group `be389c6c-e64e-4493-ac33-e54ca9fcf905` (iOS `01a11354-77c2-7af0-a023-c9b1ff3f7aff`, Android `01a11354-77c2-77fe-8a61-5c8e9d06e16e`) from jits_web `main` `db429e41` (merge "Merge development into main: Matches tab + Home Highlights carousel (jits-a4fw)", development at `16887d59`). JS-only, non-critical. Rollback target: `21ac992e-6b21-4784-82f4-9d05bc522667`. Needs jr_be `20261008200000` to `20261008200300` (B1 to B5), applied to prod 2026-10-06. Device QA on real hardware was not run before release (owner authorized); it is tracked as a post-release bead. Known follow-ups: jits-766g (delete the Film Room redirect after two OTAs), jits-fjt0 (tab_opened redirect telemetry), jits-a4fw.12 (non-own reel read path), jits-lp6t (flaky tests), jits-a4fw.11 (canvas sync).

### Mobile: Matches tab + Home Highlights carousel (epic jits-a4fw)

Spec `specs/matches-tab/spec.md` (round 2, owner decisions 2026-10-06); boards P-MT-01 to P-MT-16 in `design/native-screens/proposals/2026-10-06-matches-tab/`. A fifth tab, Matches (Home, Arena, Matches, Rankings, Profile; lucide `Film` icon, no badge), replaces the pushed Film Room: the athlete's "Your highlights" reel carousel, the result and opponent filters and a full-width match feed, with first-class zero, low-data, in-flight and milestone states. Home's `NewHighlightCard` becomes ONE Highlights carousel (never a "Your reels" lane), every reel plays in a full-screen swipe viewer, and Profile drops its match history.

**Release requirements**
- **Backend first:** jr_be migrations `20261008200000` to `20261008200300` (branch `feat/matches-tab-backend`: B1 highlights cursor and in-flight reels, B3 `is_primary` in the library, B4 the `matches_reel_tapped` / `viewer_swiped` funnel steps, B5 the `matches` invite entry point) must be applied to prod before this ships (applied by hand 2026-10-06, before the OTA). The client degrades gracefully without B1 to B4, but **B5 (jr_be-gpz) is required**: without it `create_invite` raises `invalid_entry_point` for the Matches zero state's Challenge a friend.
- **JS-only OTA on runtime 0.5.0** (build 25): no native dependency, no `app.json` / `app.config` change. OTAs from `main` reach 0.5.0 installs only.
- After the OTA: `/canvas-sync` redraws the affected "Current app" boards (spec section 19).

**Added**
- Foundation (jits-a4fw.1):
  - `packages/shared/src/api/highlight-share.ts`: `getMyHighlights` takes `beforeId` (sent as `p_before_id` only when set, retried once without it on a backend that lacks it) and returns `nextBefore`, `nextBeforeId` (verbatim), `inFlight: InFlightReel[]` and `inFlightSupported` (jr_be-405, jr_be-cl1); `toInFlightReel`.
  - `packages/shared/src/api/film-room.ts`: library videos carry `is_primary` (false when absent; jr_be-pdf).
  - `HIGHLIGHT_SHARE_STEPS` gains `matches_reel_tapped` and `viewer_swiped` (jr_be-62n); `HIGHLIGHT_SHARE_SOURCES` and the viewer's `parseHighlightSource` gain `matches`.
  - `apps/mobile/lib/highlight/use-reel-lane.ts` (`useReelLane`, `fetchReelPage`) and `apps/mobile/lib/highlight/reel-lane.ts` (`ReelTileModel`, `buildLaneTiles`, cursor, ordering, ghost and Matches fallback rules); `apps/mobile/lib/highlight/swipe-hint.ts` (`reels:swipe-hint:v1`).
  - `apps/mobile/lib/film-room/card-media.ts` (`pickCardMedia`, `cropFor`) and `formatDuration` in `lib/film-room/format.ts`.
  - `apps/mobile/lib/milestones/milestone-store.ts`: `milestones:v1:<athleteId>`, `decideMilestone`, `claimMilestone`.
  - Token `unseen-ring` (alias of `ink`) in `lib/tokens.ts`, `tailwind.config.js`, `theme-provider.tsx`, `design/system/project/tokens.json`, Color.md and DESIGN.md; motion token `moment.reelRingPulse` (600 ms).
- Matches tab shell (jits-a4fw.3):
  - `apps/mobile/app/(app)/(tabs)/matches/index.tsx` and `_layout.tsx`: the Matches tab, third in the bar. `TabHeader` "Matches" (Live Chip and bell), the record strip, the result chips and opponent picker, month headers and the paged match list moved from the Film Room unchanged (`useMatchLibrary`, `useFilmRoomPhases`, the seen store, upload-settled and refocus refetches), pull to refresh, skeleton, error, filter-empty and load-more retry. The pull spinner follows only the athlete's own pull (`usePullToRefresh`), never background revalidates. A pull that fails while a page is cached keeps the list and toasts "Couldn't refresh your matches" (C-E2, `apps/mobile/lib/matches/use-matches-refresh.ts`); background revalidate failures stay quiet.
  - `apps/mobile/components/matches/match-list-layout.tsx` (`MatchListLayout`, `RenderMatch`, `MatchRenderContext`, `FEED_LAYOUT`) and `matches-list-header.tsx` (`MatchesListHeader` with a `carousel` slot): the seams the feed card and the reel carousel drop into (jits-a4fw.4).
  - `MATCHES_TAB_HREF` in `apps/mobile/lib/film-room/href.ts`; `refreshError` on `useMatchLibrary`; `buildRows(items, perRow)` takes 1 or 2 per row.
  - Deep links: `resolveSystemPath` rewrites `/film-room` (and `/(app)/film-room`) to `/matches` before navigation; `matches` is a tab root for `openHref`.
- Matches feed card, zero and low-data states (jits-a4fw.4, jits-a4fw.9):
  - `apps/mobile/components/matches/match-feed-card.tsx` (`MatchFeedCard`), with `match-feed-media.tsx`, `match-feed-meta.tsx`, `feed-poster.tsx` and `match-feed-skeleton.tsx`: the full-width feed card. A 16:9 media area shows the poster chosen by `pickCardMedia` under the crop rule (landscape `cover`; portrait pillarboxed, `contain` over a blurred `cover` with a 40% void scrim; unknown size applies the rule after expo-image `onLoad`), else the two-athlete fallback art; one status badge top left by the deck priority (`deriveCardStatus`, `statusBadgeLabel`, this phone's `Uploading {pct}%`); the `m:ss` duration chip and the play glyph only when the selected video is playable; Try again on a retryable upload. The meta row shows a 24 pt avatar, `vs {opp}`, the W/L/D letter, the shipped `deltaLabel` (draw and zero neutral, `Pending` on a disputed match with no delta), `shortDate`, FIRST MATCH / FIRST WIN tags and DISPUTED, with a decorative chevron (no target, hidden from accessibility). The media plays the selected video (`video/[id]`) when playable, else opens match detail; the meta row (`film-card-<matchId>`, the match-loop harness target) always opens match detail; both mark the match seen. Three-card skeleton while the first page loads.
  - Zero matches (`components/matches/matches-zero-state.tsx`): a ghost match card (C-Z1, or C-Z2b with clips off), the progress line (clips on), the red "Find a match in the Arena" CTA to the Arena tab, one secondary action (C-Z7 "Challenge a friend" to `/invite?from=matches` while `invites_enabled` is on, else C-Z5 "Try a practice match" when `shouldOfferPracticeMatch`, else nothing; an empty slot of the same height while the flag is unknown) and the recording helper (C-Z6, or C-L6 with clips off). The record strip and chips are hidden.
  - Low data (`components/matches/next-match-ghost-card.tsx`): with 1 to 3 matches, all loaded and no filter, a "Your next match goes here" ghost card with "Find a match" follows the last card. The oldest match carries FIRST MATCH and the oldest win FIRST WIN once the full history is loaded. A card with no video rows and nothing on its way (no status, or the server's final no film such as nobody recorded) says "No film for this one" (C-L7) with no NO FILM badge; only the first such card adds the recording helper (C-L6), and none while the carousel shows it (`laneShowsRecordingHelper`). One predicate, `drawsNoFilmCaption`, drives the caption, the badge and the helper card. The feed list mounts a small window (`apps/mobile/lib/matches/feed-list-tuning.ts`).
  - `useInvitesFlagState()` in `apps/mobile/lib/invites/use-invites-enabled.ts`: `{ enabled, known, state }` over the same cache as `useInvitesEnabled`.
  - `apps/mobile/lib/matches/feed-states.ts` (first tags, helper card, zero and low-data rules), `use-zero-secondary-action.ts`, and `telemetry.ts` (`matches.empty_cta` Sentry funnel event with `surface`, `state`, `cta` tags).
- Reel carousel and Home Highlights carousel (jits-a4fw.2, jits-a4fw.6):
  - `apps/mobile/components/reels/`: `ReelCarousel` (`reel-carousel.tsx`; props `title`, `laneKey`, `tiles`, `onOpenReel(items, startIndex, lane)`, `onEndReached`, `onCtaPress`, `testID`), a horizontal snapping `FlatList` with list semantics that renders nothing with no tiles; `ReelTile` (`reel-tile.tsx`, memoised) with `reel-tile-ready.tsx` (poster, duration chip, unseen ring in `border-unseen-ring` with a 2 px gap, FRIEND / NEARBY / ELO RATED source chip on non-own items), `reel-tile-building.tsx` (scrim, shimmer sweep, C-B1 / C-B2 with the step bar and C-B5, the C-B3 countdown on the server clock, C-B4), `reel-tile-placeholders.tsx` (ghost, CTA, See all, skeleton) and `reel-tile-frame.tsx` (Home 104 x 185, Matches 96 x 171); `reel-tile-copy.ts` (section 11 strings, a11y labels C-M12 / C-B6, `serverRemainingMs`); `use-server-countdown.ts`; `use-reel-moments.ts` (building-to-ready reveal with one pulse and one success haptic while focused, Home's once-per-session first-unseen pulse, Reduce Motion); `reel-motion.ts`; `lane-carousels.tsx` (`HomeHighlightsCarousel`, and `MatchesReelCarousel` with `matchesLaneTiles` for the Matches tab's `carousel` slot); `open-reel.ts` (`openReelFromLane`, the one viewer seam: opens the full-screen swipe viewer via `openReelViewer` with `laneLoadMore`, which hands over loaded reels past the tiles and then pages from the lane cursor; the single-reel route only when the viewer declines). `ReelTile` memo compares tile content, so an unchanged refetch redraws no tile; posters use `cacheKey` = storage path so a re-sign does not re-download.
  - `apps/mobile/lib/highlight/use-home-highlights.ts`: Home's carousel hook over `useReelLane(athleteId, "home")`, where future friend, nearby and Elo sources merge into the same tiles.
  - `haptics.reelRevealed` (success notification) in `apps/mobile/lib/motion/haptics.ts`; DESIGN.md Haptics table and the Motion registry rows "Reel reveal" and "Reel building shimmer".
  - Telemetry: `home_card_tapped` now carries `surface: "carousel"`, `position` (index among the ready tiles, the pager index), `unseen`, `reel_source`; `matches_reel_tapped` from the Matches carousel. See all navigates to the Matches tab with `?entry=see_all`.
  - `BuildingReel.receivedAt` (set by `useReelLane` when the read lands, kept for a cached read): the C-B3 countdown baseline. The building tile's a11y label stays static while the countdown ticks (`Waiting for another angle`); its shimmer pauses while the tab is blurred.
- Full-screen shorts-style reel viewer and swipe pager (jits-a4fw.5, spec section 8):
  - Entry API `openReelViewer({ items, startIndex, lane, loadMore? })` and the in-memory lane session store in `apps/mobile/lib/highlight/reel-viewer-session.ts`; the route `app/(app)/highlight/[id].tsx` opens the pager for `?lane=home|matches&session=<token>` and the single full-screen reel otherwise (push, bell, match detail, summary, cold start).
  - `apps/mobile/components/highlight-viewer/reel-pager.tsx` (+ `reel-pager-page.tsx`, `use-reel-pager.ts`): paging FlatList (one page per fling, 3-page window, `getItemLayout`, `initialScrollIndex`), active page from momentum end with an 80% viewability backup, prefetch of `i + 1` and `i + 2` (signed URL, progress reads cached 90 s, skipped when already loaded; posters load in the mounted neighbour page under their `highlight-poster:<path>` key, and the lane's poster stays up through the first frame), pagination near the end with no duplicates, a spinner page that pauses the last reel and no retry loop after a failed read, C-V2 at the end of a loaded lane from scroll offsets on iOS (the bounce) and Android (a drag that begins and ends clamped on the last reel), sheets suspend paging and pause; viewability is ignored during a gesture so each landing logs once.
  - Pool of exactly three expo-video players (`apps/mobile/lib/highlight/reel-player-pool.ts`, `use-reel-player-pool.ts`): slots by `index mod 3`, one slot re-pointed per swipe, playback driven by a per-slot intent (never `player.playing`, which is false while buffering), only the visible page plays and only while the app is active, the screen focused, no sheet open and the mute preference read; neighbours paused at 0 behind their poster, tap to pause, legacy non-9:16 assets `contain` over a blurred poster.
  - Signed-URL cache shared by prefetch and the page (`apps/mobile/lib/highlight/reel-prefetch.ts`; `useMyHighlight(..., { preferCached })`), page math (`reel-pager-math.ts`), page meta (`reel-meta.ts`), mute persisted under `reels:muted:v1` and the swipe hint flag `reels:swipe-hint:v1` (`reel-prefs.ts`, `use-swipe-hint.ts`).
  - Page chrome: react-native-svg scrims (`reel-scrims.tsx`: 120 pt top, 400 pt bottom, 96 pt right edge behind the rail), right rail (`reel-rail-button.tsx`, short labels Share / Save / Improve / Settings with full a11y labels; Settings appears when the Photos permission was refused), Close top left and mute toggle top right only (`reel-mute-button.tsx`), bottom meta with Open match or View profile (`viewer-meta.tsx`), 2 pt progress bar (`reel-progress-bar.tsx`), swipe hint C-V1 (`swipe-hint.tsx`, Motion registry row "Swipe hint").
  - Sign-out clears the viewer's signed URLs and lane sessions through the one reset list: `apps/mobile/lib/highlight/reset-registry.ts` (dependency-free) holds it, `highlight-store.ts` re-exports `onHighlightStoreReset` and runs it from `resetHighlightStore`, and the reel lanes (`use-reel-lane.ts`) register there too.
  - Not-yours rule (`canManageReel`): a reel that is not the athlete's shows no rail and no sheets and is not marked seen.
  - Telemetry: `viewer_opened` once per reel per session with `layout: "fullscreen"` and `swiped`; `viewer_swiped` per landing with `direction`, `index`, `prefetched`, `first_frame_ms`.
- Matches carousel integration (jits-a4fw.9):
  - The Matches screen owns `useReelLane(athleteId, "matches", { fallbackInFlight })` (building tiles from the newest library phases when the backend sends no `in_flight`) and mounts `MatchesReelCarousel` in `MatchesListHeader`'s `carousel` slot in the zero, low-data and full states (hidden with no tiles: clips off, or a failed read with nothing cached). Pull to refresh re-reads the library and the lane together. While the library's first page is loading the carousel keeps its skeletons (`LaneMatchCount` `"loading"`) instead of flashing the wrong ghost copy.
  - The Matches tab refetches the profile stats (record strip, first match / first win) with the library on refocus, on match exit and on pull to refresh, since the tab stays mounted through a match. It reads them quietly: `useProfileData(athleteId, gymId, { quiet: true })` skips the "Could not load profile" toast, so an offline refocus or match exit toasts nothing on Matches and never races the C-E2 pull toast; the Profile tab keeps its toast.
  - C-L6 dedupe: `laneShowsRecordingHelper(tiles)` in `apps/mobile/lib/highlight/reel-lane.ts`; the card helper is suppressed while the carousel shows C-L6 (no reels yet, or a short shelf with its C-L5 ghost).
  - Clips come from the lane read (fail-closed: false until it succeeds and after a failed read) instead of `useHighlightFlags`; the zero state waits for that read, so a cold load never flashes the clips-off copy.
  - `matches.empty_cta` from the carousel CTA tiles on Home (`surface: "home"`, `state` `zero` for C-HZ1, `no_reels` for C-L2, `cta: "arena"`) and Matches (`onCtaPress`, same tags).
  - `matches.tab_opened` Sentry breadcrumb on every focus of the Matches tab with `entry` `see_all` or `tab` (`apps/mobile/lib/matches/use-tab-opened.ts`, `logTabOpened` in `lib/matches/telemetry.ts`); Home's `entry=see_all` param is consumed and cleared so a later tab-bar open counts as `tab`. The Film Room redirect does not tag itself `redirect` (it keeps a param-free `dismissTo`).
- Milestones (jits-a4fw.9, spec 10.6, board P-MT-15):
  - `useMilestoneCelebration(surface, athleteId, data)` (`apps/mobile/lib/milestones/use-milestone-celebration.ts`): `loadMilestones`, `decideMilestone`, then `claimMilestone` before anything shows. Matches celebrates first match / first win on the card (a first match that is also the first win shows only First win and marks both; both permanent tags stay) and the first highlight on its carousel; Home the first highlight; whichever surface opens first wins, never both. Never while the surface is blurred, during an active Arena match, under the incoming challenge prompt or the live menu, or under the host's own cover (`blocked`: the Matches opponent picker); it waits for the next clear focus. At most one celebration per focus. A card milestone is decided only with no result or opponent filter applied, so a claimed celebration is always on a visible card. An unreadable store stays fail-closed. Logs `matches.milestone_shown` with the milestone tag.
  - `apps/mobile/components/milestones/`: `MilestoneBanner` (one-line status plate C-C1 to C-C3 with a 3 pt rule, gain green for a first win and ink otherwise; 4 s, tap to dismiss, fades over `duration.fast`, in place under Reduce Motion; announced once on iOS through `announceForAccessibility`, a polite live region on Android), `MilestoneBurst` (14 sharp rectangles in the verdict confetti colours, ink steps only for a first match that was a loss, ends within 1.2 s, nothing under Reduce Motion) and `MilestoneMoment` (banner above, burst over the celebrated card or carousel, same tree with or without a celebration; every feed card is wrapped, so the celebrated card never remounts).
  - Motion tokens `moment.milestoneBurstFall` (900), `milestoneBurstStagger` (180), `milestoneBurstFadeDelay` (600), `milestoneBurstFade` (300); `haptics.milestone` (success; never on a loss, kept under Reduce Motion; shares a 500 ms guard with `reelRevealed`, so a first reel landing on screen buzzes once); DESIGN.md and `design/system/project/Motion.md` Haptics and registry rows "Milestone burst" and "Milestone banner".
- Invites: `INVITE_ENTRY_POINTS` and `parseInviteEntryPoint` in `packages/shared/src/api/invites.ts` (`InviteEntryPoint` now derives from it) gain `matches`, so `/invite?from=matches` stores `entry_point = 'matches'` (needs B5, above). Defensive: `useChallengeInvite` retries a create once without an entry point when the backend answers `invalid_entry_point`, so Challenge a friend still works if the backend lags.
- `TabHeader` titles carry `testID` `tab-header-title-<tab>`.

**Changed**
- `apps/mobile/app/(app)/film-room.tsx` now sends the athlete to the Matches tab on focus: `router.dismissTo` when the stack can dismiss (never a `<Redirect>`, which would mount a second tab bar), else `router.replace`. Its Stack.Screen stays. Delete both after two OTA releases (jits-766g).
- Tab bar labels are capped at 1.15x Dynamic Type so all five stay on one line.
- Match-loop harness (E17): `openFromMatches(matchId)` (Matches tab, pull to refresh, `film-card-<matchId>`) replaces `openFromProfile` and `openFromPastVideos`; `Matches` joins the tab labels.
- The match page's back fallback (`components/match-detail/match-hero.tsx`) goes to the Matches tab.
- Help, footage answer: "Your recorded matches are in the Matches tab, where you can watch them back." (C-H1).
- Profile: pull to refresh and refocus re-read the profile only; the cold-load skeleton drops its Recent Matches rows.
- The Matches tab draws `MatchFeedCard` rows (`FEED_LAYOUT`) instead of the two-up 3:4 poster grid.
- Home (`apps/mobile/app/(app)/(tabs)/(home)/index.tsx`): `ResumeMatchCard` (when present), then the Highlights carousel, then the greeting, Elo tile, practice offer, invite card and recent activity. Pull to refresh also refetches the carousel. Clips off or a failed read hides it quietly; zero matches shows the C-HZ1 CTA tile and the C-Z2 ghost; matches without reels show the C-L2 CTA tile and the C-L5 ghost with C-L6; three skeleton tiles while the first read is in flight. Tapping a reel opens the swipe viewer at that reel (`source=home`). The first-unseen pulse fires once per session in total.
- `ViewerScreen` is the single-reel host of the same full-screen page (`viewer-page.tsx`, `viewer-ready.tsx`); the full-screen reel autoplays with sound unless muted last time.
- Match-loop harness: `TAB_PROOF.Matches` proves the tab by `tab-header-title-matches` (present in every Matches state) instead of the `film-filter-all` chip, which a zero-match account never draws.
- Spec: section 15, PM6 and AC 9.1 now say runtime 0.5.0 (they said 0.4.0).

**Fixed**
- Matches pull to refresh: a pull that starts while a background revalidate is in flight now still toasts C-E2 on failure and never stays pending (`apps/mobile/lib/matches/use-matches-refresh.ts`).
- `__tests__/screens/matches.test.tsx` waits for the first page deterministically (load-flaky about 1 in 10, jits-rvgx).
- `useReelLane`: a good first read now clears `loadMoreError`, so paging resumes after a failed page; the Matches carousel keeps calling `loadMore` near the end after a failure.

**Removed**
- `FILM_ROOM_HREF` (`apps/mobile/lib/film-room/href.ts`).
- Profile's Recent Matches list, highlights row and Film Room preview, with `components/profile/film-room-preview.tsx`, `highlights-row.tsx`, `highlight-tile.tsx` and their tests. `history-row-action.tsx` stays (athlete profile uses it).
- `apps/mobile/components/dashboard/new-highlight-card.tsx`, `apps/mobile/lib/highlight/use-new-highlight.ts` and their tests; the card's `DISCOVERY_COPY` strings (`homeMetaTag`, `homeTitle`, `watch`, `dismiss`). `home_card_dismissed` has no emitter now (the carousel has no dismiss).
- Film Room dead code (jits-a4fw.8): `components/film-room/poster-card.tsx` (`PosterCard`, `compactBadgeLabel`), `library-poster.tsx` (`LibraryPoster`), `FilmRoomSkeleton` (`film-room-states.tsx`), `cardLine` (`lib/film-room/format.ts`), `lib/highlight/use-my-highlights.ts` and `lib/film-room/use-match-uploads.ts`, with their tests. The `app/(app)/film-room.tsx` redirect and its Stack.Screen stay until jits-766g (delete after two OTA releases).

## OTA "Keep-watching angle switch" (runtime 0.5.0), 2026-10-06

Production OTA group `21ac992e-6b21-4784-82f4-9d05bc522667` from jits_web `main` `90fe9d4f` (release PR #71: #70, #69). JS-only, non-critical. Rollback target: `7e1d3be8-905e-47f4-bb13-9b05fa41ce51`. Every prod angle pair is currently unsynced (no video has a sync offset yet), so switches run as approximate keep-watching switches (the 80 ms dip at the landing).

### Match player: keep-watching angle switch, phase 1.5 (jits-xfvd.19)

Owner feedback after phase 1: "When I switch, the video still stalls for a second." Now angle 1 keeps playing, with its audio, until angle 2 is ready and in step; then a crossfade. JS-only on mobile (OTA on runtime 0.5.0: a second `useVideoPlayer`, `VideoView` `surfaceType` at mount, `muted`, `volume`, `bufferOptions`, `replaceAsync(null)` and `expo-device` are all in build 25). Contract: `research/2026-10-multi-angle-playback/07-keep-watching-contract.md`. No video bytes before the tap (no preload on cellular). Rollback: `KEEP_WATCHING_ENABLED = false` in `apps/mobile/lib/match-detail/keep-watching.ts` restores phase 1 exactly.

**Added**
- `apps/mobile/lib/match-detail/keep-watching.ts`: the pure planner (constants, network class, the incoming target t0 with coverage, start decision, chase step, equal-power ramp gains, the retry re-sign rule, the Android decoder check). `apps/mobile/lib/match-detail/switch-lead-store.ts`: per network class EWMAs of ready and start latency (the adaptive lead) and the decoder latch. Neither imports the single player, so the multi-angle player (jits-xfvd.3) can reuse them.
- `useVideoPlayback` (`apps/mobile/lib/match-detail/use-video-playback.ts`): two slot players for the screen's life (`players`, `frontSlot`, `onSlotFirstFrame`). A tap on a ready front loads the target muted in the other slot while the front keeps playing, chases it into step hidden (within 2 frames for 2 samples, or lands by a cap with the leftover offset), and lands with an equal-power 240 ms audio ramp: the front, activeId, source and clock move to the new slot in one update; the old slot is released 300 ms later. Paused switches land on the post-seek frame. Pause, play, speed, seek and the front ending retarget the incoming player. Abandons (sign failure, a load error after one silent retry, an Android decoder error with a latch, an 8 s / 12 s timeout, background, navigation, unmount, a front error) leave angle 1 playing and always unlock; failures show the phase-1 tag. An angle pair with no sync offsets keeps watching as an approximate switch (it lands once the new angle starts at the carried time, with the 80 ms dip). The rest (no offsets passed, warm-only Android tier, kill switch, latch, front not ready, a quality swap) runs the shipped in-place switch.
- `apps/mobile/components/film-room/angle-view-stack.tsx`: `AngleViewStack`, one `VideoView` per slot (Android TextureViews on both), each an opaque black box. The outgoing angle's view stays on top at the landing and fades out over `duration.fast` on the brand ease-out (Angle crossfade), dips for an approximate angle (Angle dip) or cuts under Reduce Motion; the poster never shows during a keep-watching switch.
- Telemetry (`apps/mobile/lib/video/playback-telemetry.ts`, `use-playback-telemetry.ts`): switch mode `keep_watching`; keep-watching count, median lead and landed-late, p95 sync error at landing, retargets, fallbacks and abandons (first 4 reasons each), lock-ignored taps, silent load retries. The telemetry follows the front player across the role swap.

**Changed**
- The angle LOCK (owner, 2026-10-06), both modes: from the tap until the switch settles or is abandoned, the tapped chip is busy + selected and every other chip is disabled and dimmed to `opacity-disabled` 0.5; their taps only count in telemetry (no haptic, no switch). The engine also ignores `switchAngle` while a switch is in flight. No haptic at the landing or at an abandon.
- `AngleSwitcher` (`apps/mobile/components/film-room/angle-switcher.tsx`): `locked` and `onIgnoredTap`; locked chips hold still on the same element (`PressableScale` gains `still`: no press scale or Reduce Motion dip, the press still fires), so screen-reader focus is kept.
- Match player screen (`apps/mobile/app/(app)/video/[id].tsx`): renders `AngleViewStack`; always passes both angles' offsets to `switchAngle` (null when unsynced: no prod video has an offset yet, so an unsynced pair keeps watching as an approximate switch); in keep-watching the clock, seek bar, key moments and route flip at the crossfade (the route with the landed time), and the phase-1 chrome snapshot applies to in-place switches only. `SwitchOverlay` holds its still for in-place switches only.
- DESIGN.md Motion registry and its mirror `design/system/project/Motion.md`: Angle crossfade, Angle dip, new Audio crossfade, Held frame, Syncing pill, Angle segment press and Press scale rows.

### Video: film chip contrast over bright frames (jits-3liz)

**Fixed**
- `apps/mobile/components/film-room/film-chip.ts`: the unselected film chip (key moment stepper chip and arrows, the player's angle switcher over film) now sits on `ON_MEDIA.badge` (0.88 black) instead of `ON_MEDIA.tag` (0.45 black), so its `ON_MEDIA.white` label holds WCAG AA over a pure white frame (about 16.5:1, was about 3.4:1). Owner approved 2026-10-06. The selected (inverted) chip and the `ON_MEDIA.strong` edge are unchanged. No new token: `badge` is already the on-media text ground in the contrast rule.
- `apps/mobile/components/film-room/angle-switcher.tsx`: the unselected Best angle tag is outlined in `ON_MEDIA.strong` (1 px, on its own `ON_MEDIA.badge` ground) so it stays distinct on the now-badge chip; selected, it keeps the chip's ink outline (`bdebf7fa`).
- Tests: new `apps/mobile/__tests__/components/film-room/film-chip-contrast.test.tsx` asserts 4.5:1 over a white frame for the rendered stepper and switcher chips; `angle-switcher.test.tsx` updated for the new ground.

## OTA "AI move labels hidden" (runtime 0.5.0), 2026-10-06

Production OTA group `7e1d3be8-905e-47f4-bb13-9b05fa41ce51` from jits_web `main` `a054b5a5` (release PR #66: #65). JS-only, non-critical. Rollback target: `ff7e974d-d271-4eca-a76a-1cb594723d91`. Server-side reel labels remain until jr_be-du1.10.

### Video: AI move labels hidden; key moment stepper (jits-xfvd.18)

Owner decisions 2026-10-06: AI analysis labels (move, position and technique names) are internal for now. The player and the highlight reels show none to anyone, admins included; the analysis surfaces (match detail AI BREAKDOWN, key moment labels, technique tags, web analysis viewer) show them to platform admins only. Key moments stay as timestamps. JS-only (OTA on runtime 0.5.0).

**Added**
- `apps/mobile/components/film-room/moment-stepper.tsx`: `MomentStepper`, `[prev] [00:38 | 2/5] [next]` in the film chip style. The middle chip shows the moment at or before the playhead (the first one's time before it), is lit while the playhead is on it, and replays it on tap; prev and next jump to the adjacent moments and are dimmed and disabled at the ends. 44 pt targets; labels "Previous key moment, 00:06", "Next key moment, 02:05", "Key moment 2 of 5, 00:38".
- The analysis label gate: `canSeeAnalysisLabels(platformRole)` (admin or founder), `keyMomentDisplayLabel` and `keyMomentStepAt` in `packages/shared/src/utils/key-moments.ts` (display-time only; `buildKeyMoments` is unchanged); `useShowAnalysisLabels()` on mobile (`apps/mobile/lib/video/use-show-analysis-labels.ts`, from the auth context) and web (`apps/web/lib/video/use-show-analysis-labels.ts`, reads the athlete via `getCurrentAthlete`, false until it loads and on any failure).

**Changed**
- Match player (single and multi-angle): the key moment chip row is replaced by `MomentStepper` (times only), and the moment caption is removed for everyone. The seek-bar dots and the "N KEY MOMENTS" counter are unchanged.
- Match detail for non-admins: key moment rows show the time and the FINISH marker only (the finish exists only for a recorded submission result), one row per second, technique tags are hidden, and the AI BREAKDOWN reads "Analysis complete." instead of the model summary. A finish named by the user-recorded submission keeps that name for everyone ("Play from 03:57, Rear-naked choke"); a finish that fell back to an AI scoring moment stays time only. Admins see today's labels.
- The stepper steps over distinct stops (`keyMomentsBySecond`): moments in the same displayed second, or less than 1 s apart, are one stop (earliest time, a finish wins), so prev never sticks on a repeated time and the n/N count covers every stop (review M1 and re-review).
- Web `VideoAnalysisViewer`: non-admins get "Analysis complete." and the key moment times instead of the Summary, Timeline, Techniques and Tips tabs (the tips name moves too). The no-match state is unchanged.
- Highlight share caption: a win reads "Took the win against X." and never names the technique, which is the highlight planner's AI guess (jr_be `_highlight_match_facts`), not the recorded submission.

**Removed**
- `MomentChips` and `MomentCaption` (`components/film-room/player-controls.tsx`); the highlight card's "What changed" note (model prose that can name moves) and `whatChanged` in `lib/highlight/highlight-copy.ts`.

## OTA "Angle switch phase 1" (runtime 0.5.0), 2026-10-06

Production OTA group `ff7e974d-d271-4eca-a76a-1cb594723d91` from jits_web `main` `bed21406` (release PR #64: #63, #62). JS-only, non-critical. Rollback target: `aaa9bb67-bdee-4269-ae29-d26eb024ba29`. Known follow-ups: device capture (jits-xfvd.14), film chip contrast (jits-3liz), multi-angle test flake (jits-eimg).

### Match player: angle switch phase 1 (jits-xfvd.16, jits-tn2h)

JS-only on mobile (OTA on runtime 0.5.0; no native module, no dependency change: `expo-image`, Reanimated and `expo-haptics` are already linked). Contract: `research/2026-10-multi-angle-playback/06-angle-switch-phase1-contract.md`; design: canvas page "Proposed (Oct 6 angle switch)". No video bytes are preloaded (pre-sign only, as before).

**Added**
- `useVideoPlayback` exposes `switchState` (pending, landing, idle; held still; failure and restore) and `switchAngle(id, t, { approximate })`. An angle switch now seeks and plays when the swap settles, lands within 0.25 s of the target (or on the first frame after the seek when paused), captures a native still of the outgoing frame before the swap, and on a failed sign, replace or player error returns to the angle it left at the tap moment.
- `apps/mobile/components/film-room/switch-overlay.tsx`: the held still over the player while the next angle loads; it crossfades out over 240 ms on an exact landing, dips through black (`moment.angleDip`, 80 ms each way) on an approximate one, and cuts under Reduce Motion.
- `apps/mobile/components/film-room/syncing-pill.tsx`: "SYNCING ANGLE" / "SWITCHING ANGLE" for a switch not landed after 200 ms, up at least 400 ms, with a 2 px sync bar on the UI thread (static under Reduce Motion, paused in background), hidden from screen readers.
- `apps/mobile/lib/film-room/use-angle-analyses.ts`: every playable angle's breakdown is read up front, so the player's chrome swaps in one render at landing.
- `apps/mobile/components/film-room/film-chip.ts`: the outlined chip over film shared by the key moment stepper and the player's angle switcher.
- Copy (`lib/video/video-status-copy.ts`): `Syncing angle`, `Switching angle`, `Could not load {label}. Tap it to try again.`, and the landing announcement. Motion token `moment.angleDip` and five Motion registry rows (DESIGN.md and `design/system/project/Motion.md`).
- Playback telemetry: `switchHeldStillCount`, `switchPillShownCount`, `switchFailedCount`, `switchSupersededCount`; `switchLatencyMs` now means tap to landing.

**Changed**
- The player's angle switcher draws the key moment chips (separate outlined chips, the selected one inverted) in a sideways-scrolling row; the match page keeps its segments. Segments press to 0.97 (`PressableScale`), buzz `select` on a new angle only, and the switching segment is selected and busy for screen readers.
- While a switch is pending, the caption, seek bar, clock, moment count and chips stay on the outgoing angle as it was at the tap; one announcement at landing, none at the tap. The approximate note shows after an approximate landing, once the Syncing pill is gone, in the one slot at `insets.top + 112` it shares with the pill and the failure tag.

**Fixed**
- No black frame or frame 0 of the next angle on a switch: the outgoing frame is held until the new one is at the target.
- The Best angle tag on an unselected angle sits on its own `ON_MEDIA.badge` ground and holds 4.5:1 over a bright frame (jits-tn2h; it was about 3.3:1).

## OTA "Adaptive playback quality" (runtime 0.5.0), 2026-10-06

Production OTA group `aaa9bb67-bdee-4269-ae29-d26eb024ba29` from jits_web `main` `335a2335` (release PR #59: #58, #57, #53). JS-only, non-critical. Rollback target: `cc8974cd-0d94-450c-ad70-a53817cda20d`. Needs jr_be `20261008100400_playback_client_settings.sql`, applied to prod 2026-10-06 (the client falls back to built-in defaults if the RPC is unavailable). The multi-angle player ships inert behind a dev-only flag. Known follow-ups: on-device check of adaptive switching (spec 8.2 item 11), jits-xfvd.13 (multi-angle held frame on device), jits-p08f (db:types regen), jits-qcuw (recorder test flake).

### Match player: adaptive playback quality (jits-xfvd.12)

JS-only on mobile (OTA on runtime 0.5.0; no native module, no dependency change, no `app.json` change: NetInfo and AsyncStorage are already linked). Needs the jr_be `20261008100400` migration (`get_playback_settings`, applied to prod) for server-tuned settings; without it the client uses its compiled-in defaults. Spec: `research/2026-10-multi-angle-playback/05-adaptive-quality-spec.md`.

**Added**
- Video settings: a PLAYBACK QUALITY choice, Auto (adaptive), High (always the 720p copy) or Data saver (always the 360p copy), saved per phone on tap (`apps/mobile/app/(app)/settings/video.tsx`, store `apps/mobile/lib/video/quality/preference.ts`, key `video-playback:quality`). Radio rows use the design-system selection surface and check; no Signal Red.
- `packages/shared/src/utils/playback-quality.ts`: the settings contract (`BUILTIN_PLAYBACK_SETTINGS`, pinned to `__fixtures__/playback-settings-defaults.json`, byte-identical to jr_be `docs/fixtures/playback-settings-defaults.json`), `parsePlaybackSettings` (server merge, per-field fallback, cross-field rules), `networkKey`, the history entry rules, `selectStartRendition` and `pickPlaybackPath`.
- `packages/shared/src/utils/playback-quality-controller.ts`: the in-session controller (step down on one stall of 1 s or two stalls within 30 s; step up after 30 s smooth on Wi-Fi, ethernet, 4G or 5G, 90 s after a step-down; relapse lock; at most 4 switches, the last kept for a step-down; never while paused, seeking, in slow motion or mid-swap). Its level is the rendition actually served, so a match missing a copy only moves between copies that exist, and an original-only angle makes no quality decision.
- `packages/shared/src/api/playback-settings.ts` (`getPlaybackSettings`, export `@jits/shared/api/playback-settings`).
- `apps/mobile/lib/video/quality/`: `settings-store.ts` (server, then a cache under 30 days, then builtin; background refresh hourly), `history-store.ts` (per-network history, key `video-playback:history:v1`, 8 entries per key), `network-store.ts` (latest NetInfo state, 300 ms start cap), `use-quality-session.ts` (the one start selection and controller both players use).
- Playback telemetry: quality preference, settings version and source, adaptive flag, network key, expensive flag, start target, reason, served start and final rendition, fallback, playback profile, quality switches (count, split, first 8, latency), watch time per rendition, stalls before and after the first step-down, relapse lock, cap, player startup; tags `video.playback.rendition`, `rendition_final`, `start_reason`, `quality_pref`, `stepdown`, `network_key`, `stalled`, `startup_bucket`, `rebuffer_bucket`.

**Changed**
- `getMatchVideoPlaybackResult` takes `{ rendition, expiresInSeconds }` (a number still means the expiry; the default 720 keeps today's choice, so the web callers are unchanged), selects `playback_360_path` and `playback_profile`, follows the fallback chain (360: 360p copy, 720p copy, original; 720: 720p copy, original, 360p copy) and returns `target`, `servedRendition`, `available` and `playbackProfile`. Generated types gain the rendition columns, `client_settings`, `get_playback_settings` and `admin_set_client_setting`.
- The single player's angle switch is now `swapSource`, the one in-place swap used for angle and quality switches (exact position, held frame, play intent and speed kept, landed after the resume seek); signed URLs are cached per angle and rendition; angle switches keep the session's rendition.
- The multi-angle player signs every slot at the session's rendition and reloads them in place on a quality decision (the visible one behind a held frame).
- A quality switch is never counted as an angle switch, and its reload is stall-exempt.

**Fixed**
- The `video.playback.mode` tag is sent only for the match player, not for highlight reels (#53 review N1); a test pins the multi-angle dev flag OFF when `EXPO_PUBLIC_MULTI_ANGLE_PLAYER` is unset (N2).
- Review round 1:
  - A quality swap whose sign fails no longer fails playback: the previous file goes back in at the exact position behind the held frame (play intent and speed kept), and the controller is told the swap failed so later decisions still happen (H1). An angle switch while a quality sign is pending also releases it (H2); `QualityController.angleChanged` clears an outstanding decision defensively.
  - `switchFailed` restores the level (and the next sign's target) to the rendition still served (M1); `switchIssued` closes the controller's open stall; a landed quality swap clears the stall log.
  - Pausing or seeking during a long stall can no longer trigger a step-down: both players refresh the controller's conditions before telemetry closes the stall (M3).
  - Multi-angle (dev flag): a failed quality re-sign keeps each slot on its old file instead of marking it dead (M2).
  - Telemetry: a continuation reports `startFallback: null`, carries `qualitySteppedDown` from earlier in the screen session (the `stepdown` tag follows it), and every event has the `video.playback.resumed` tag.
  - Review round 2: an angle switch drops a pending quality swap before reading the rendition, so the new angle signs at the level still served, and a superseded decision leaves the controller's target equal to what the new angle serves (no later silent step-up); a quality restore whose URL expired re-signs behind the held frame; a new start selection resets the telemetry flags carried into continuations.
  - Stores: history lists are cut to 20 on read; the settings read times out after 5 s and a failed read retries after 60 s; a hung AsyncStorage costs only the first start the 300 ms wait; the signer's `available` treats an empty path as absent, like the path choice.

### Arena live switch: a stale declined web session (jits-smgb)

JS-only on mobile (OTA-eligible on runtime 0.5.0, build 25). No backend change.

**Fixed**
- `useArenaLive` (`apps/mobile/lib/arena/use-arena-live.ts`) forgets a declined live session started elsewhere once this phone's own go-live write lands: the server's `true` is then the athlete's choice made here, not the session it declined. Before, the stale decline survived, so the own-row check could skip adopting a later web session and every go-offline wrote an extra defensive `false`. Found by the live-intent property test (seeds 627669244, 205739258, 492049162), which failed deterministically on those seeds in CI.
- Regression tests: a pinned-seed case in `apps/mobile/__tests__/lib/arena/live-intent-property.test.ts` and a deterministic case in `apps/mobile/__tests__/lib/arena/use-arena-live.test.ts`.

### Match player: multi-angle player v1 prototype (dev flag, OFF by default)

JS-only on mobile (OTA-safe on runtime 0.5.0, build 25): expo-video 3.0.16 APIs build 25 links (`replaceAsync`, `currentTime`, `playbackRate`, `muted`, `generateThumbnailsAsync`, `surfaceType`), `expo-image` for the held frame and `expo-device` for the Android tier, all linked in build 25. On only in a development build started with `EXPO_PUBLIC_MULTI_ANGLE_PLAYER=1` (`apps/mobile/lib/video/multi-angle/flag.ts`); every release bundle keeps the single player. Test plan: `docs/spikes/2026-10-multi-angle-player.md`. Design notes (not published): `design/native-screens/proposals/2026-10-05-multi-angle-player/README.md`.

**Added**
- `apps/mobile/lib/video/multi-angle/`: `use-multi-angle-playback.ts` (one player per playable angle, at most three fixed slots, stacked views), `roles.ts` (Best angle as master clock and audio bed, visible plus one hot standby, the rest warm; switch modes swap / seek / dip), `sync-controller.ts` (drift correction: one-frame deadband, proportional `playbackRate` nudge clamped to 5%, exact re-seek past 250 ms visible / 120 ms hidden, 750 ms settle, median-of-three smoothing, residual percentiles), `trust.ts` (audio-synced only with `sync_source = 'audio'` and a confidence; anything else, including missing keys, is clock-only), `device-tier.ts` (at most two playing decoders on Android; conservative warm-only heuristic plus the `ANDROID_FORCE_WARM_ONLY` constant), `moment-angles.ts` (clearest angle per key moment, keys pending in jr_be), `copy.ts`.
- `apps/mobile/components/film-room/multi-angle/`: `angle-stack.tsx` (stacked views, TextureView on Android, held frame, dip, horizontal swipe with accessibility actions), `angle-bar.tsx` (angle control in the thumb zone, angle-count chip, Approx. sync tag), `angles-sheet.tsx` (every angle including pending and failed, COPY-DECK v2.2 row strings), `frame-step.tsx`, `multi-angle-player-body.tsx`.
- Playback telemetry: `switchSwapCount` / `switchSeekCount` / `switchDipCount`, `syncResidualP50Ms` / `syncResidualP95Ms` / `syncSamples`, `decoderCapEvents` / `decoderCapReasons`, `playerMode`, `deviceTier`, and the `video.playback.mode` tag.
- Sync trust reads `sync_offset_ms`, `sync_source` and `sync_confidence` from the match rows (mapped by `getMatchDetailView` since the angle-switch fix); there is no separate offsets read.

## Earlier 0.5.0 OTAs: "Video status + angle switch" `cc8974cd` (2026-10-05), "Video wave 2" `5df069d4`, "Video upload UX" `31f5007e`

### Match player: angle switch in place (multi-angle P0)

JS-only on mobile (OTA-eligible on runtime 0.5.0, build 25): uses only expo-video 3.0.16 APIs build 25 already links (`replaceAsync`, `currentTime`, `pause`, `playbackRate`, `onFirstFrameRender`). No backend change. Research: `research/2026-10-multi-angle-playback/`.

**Fixed**
- An angle switch no longer remounts the player screen (`apps/mobile/app/(app)/video/[id].tsx` keyed `PlayerBody` on the route id): the same expo-video player swaps the other angle's URL in, so there is no new player, no new telemetry session, and no reset of speed or play/pause.
- The switch carries the position in fractional seconds read from the player at the tap (`currentTimeNow`), through `translateAngleTime`, instead of `Math.floor` of a value up to 250 ms stale; a paused athlete lands paused, a playing one keeps playing at the same speed.
- The outgoing frame is held while the new angle loads (no flash of the new angle's start-of-match poster).
- Playback telemetry logs a timekeeper's angle as `timekeeper`, not `opponent`; `angleCount` can be 3.

**Changed**
- `useVideoPlayback` (`apps/mobile/lib/match-detail/use-video-playback.ts`) owns the active angle (`activeId`, `switchAngle`), pre-signs every playable angle when the screen learns them (`presign`; a URL older than 45 min is re-signed at the switch), and exposes `currentTimeNow`.
- One playback telemetry session per screen across switches, with `switchCount`, `switchLatencyMs` (median, tap to the new angle's first frame) and `switchLatencyMaxMs` (`apps/mobile/lib/video/playback-telemetry.ts`).
- The route params follow the angle on screen (`setParams`, `t` with millisecond precision) without driving it.
- Sync offsets come with the match: `getMatchDetailView` maps `sync_offset_ms`, `sync_source` and `sync_confidence` from `get_match_details` (jr_be `20261005100400`), and the separate `getVideoSyncOffsets` table read is removed. A switch is exact only when both ends are the primary or audio matched (`angleSyncExact` in `packages/shared/src/utils/key-moments.ts`); a clock or manual offset still translates the time but shows "Angles aren't synced; position is approximate". The `translateAngleTime` doc now states the jr_be contract.
- `packages/shared/src/utils/__fixtures__/angle-sync-contract.json`: the cross-repo sync fixture, byte-identical to jr_be `workers/video-slicer/test/fixtures/angle-sync-contract.json`, asserted against `translateAngleTime` (jr_be-1qz.11 acceptance 3).
- `playbackAngleOf` moved to `apps/mobile/lib/video/playback-angle.ts`.

**Fixed (independent review, `REVIEW-angle-switch.md`)**
- B1: a switch to an angle whose URL is still being signed unloads the outgoing item at once, so its late time updates, a play or pause tap, or its errors can no longer move the resume point or play the old file; a second switch in that window starts from the first one's target.
- M2: a switch counts as landed (latency, first frame) only once its resume seek lands, never on the new item's frame 0. Paused (no time updates), a first frame drawn after the resume seek was issued lands it (r2-m1).
- m1: the resume seek is clamped to a shorter angle's end. m2/m3: an outside navigation reusing the screen starts at its own `?t=` with its own telemetry entry and note, and the route's own `setParams` echo (even a stale A, B, A) never reloads.

### Match video status UX: Film status plate, upload strip, Best angle, video push landing (jits-n2im.25, .2, .15, .13)

JS-only on mobile (OTA-eligible on runtime 0.5.0, build 25): no native dependency, no `app.json` / `app.config.js` / `eas.json` / metro / babel change; uses only `AccessibilityInfo`, `AppState` and supabase-js realtime, all in build 25. **Needs the jr_be wave B migrations `20261006100000` to `20261006100200` (live in prod, 2026-10-05).** The fusion fields (section 12) are NULL in prod (`multi_angle_highlights_enabled = false`), and the client never claims a multi-angle highlight without them. Copy: COPY-DECK v2.3 (sections 13 and 14 added).

**Added**
- `@jits/shared/api/match-video-status` (`packages/shared/src/api/match-video-status.ts`): `getMatchVideoStatus` (a `Result`, never an empty status on error) and `parseMatchVideoStatus`.
- `useMatchVideoStatus(supabase, matchId, { subscribeForeground })` (`packages/shared/src/hooks/use-match-video-status.ts`): the RPC plus the `match_media_events` realtime (400 ms debounce, re-read on every join), foreground re-read, latest-response-wins with an `event_seq` guard, the server clock offset from `server_now`, and timed re-reads at the wait deadline (then a short poll while "Any second now"), the grace and film windows, and 130 s after a read with an uploading angle.
- `apps/mobile/lib/video/video-status-copy.ts` (every status string, one module) and `lib/video/film-status.ts` (`deriveFilmStatus`: phase, rows, countdown, ready ids, Best angle; the local job wins only for "Your angle"); `lib/video/use-film-status.ts` (the hook plus screen-reader announcements on phase and row changes and at 5 min, 1 min and 0).
- `components/video-status/film-status-plate.tsx` + `film-status-row.tsx`: the canonical Film status plate (match detail) and the verdict's Film block (same component), with 44 px Try again / Discard, the Timekeeper and Best angle tags, and the harness `match-video-watch-<id>` rows for ready angles.
- `components/video-status/upload-strip.tsx`, `lib/video/upload-strip.ts`, `lib/video/upload-strip-visibility.ts`: the app-wide upload strip above the tab bar and above the safe area on pushed screens (jits-n2im.2), hidden on the countdown and live and on the same match's verdict and match detail; "Match video uploaded" for 4 s.
- `components/match-flow/match-upload-line.tsx`: the compact line under End, Result and Confirm.
- `components/match-detail/timekeeper-film.tsx`: the timekeeper's match page (the plate alone; `get_match_details` refuses them).
- `lib/film-room/use-film-room-phases.ts`: the Film Room and Profile preview badges read the server phase for the newest matches (Waiting {mm:ss}, Building highlight, Uploading, No film).
- Best angle (jits-n2im.15): the tag on the primary's row and on its angle switcher chip (player and match page), only with 2+ ready angles and an elected primary.

**Changed**
- Match detail: the plate sits under the result and replaces the upload card, FILM rows and no-video plate; only ready angles play (hero, rows, switcher hidden under two ready). The wave 2 rows stay as the fallback when the status read fails.
- Verdict: the Film block replaces the upload card, the angle rows and the highlight note (the card stays only for "Finishing recording", a camera failure and a short clip); `Watch film` needs a ready angle; the hero caption follows the status (`NO VIDEO YET` in the grace window).
- Notifications (jits-n2im.13): `film_ready`, `no_film` and `timekeeper_film_ready` open `/match-detail/<id>` (from `data.id` when the route is missing), are held during a live match and opened on the way out, with no banner over the match.
- `packages/shared/src/types/database.ts` regenerated (additive) against a local stack at jr_be head `20261006200400`.

**Changed (coordinator review, 2026-10-05)**
- Playback is never gated on analysis: an angle plays as soon as the playback query can open its bytes (`Analyzing` while the pipeline runs, `Analysis failed · may still play` on a pipeline failure with the file, `Not used` only when there is no file); deck rule 4 reads playable, applied to the hero, rows, switcher and verdict CTA (COPY-DECK 14 item 6).
- The upload strip is hidden on the match video player and the highlight viewer; on pushed screens it pads the bottom safe area once (`StackStripFrame` gives the Stack a 0 bottom inset).
- Status components split smaller (`film-status-bits`, `film-row-info`, `film-status-header`, `upload-strip-slots`, `lib/video/use-upload-strip.ts`); `toneColor` moved to `film-status-bits` (film-angles re-exports it).
- `design/native-screens/build-board-map.py` keeps the strip off every board's walk and maps the Film status view model and copy to boards 29, 31 and 32; `board-map.json` regenerated.

**Fixed (independent review `REVIEW-status-ux.md`, COPY-DECK v2.4)**
- M1: once the viewer's own reel is final it beats the match-level "Building" on the plate, verdict and Film Room card (`CardPhase.ownReel`).
- M2: film in and analysing reads `Analyzing` / "Your film is in. Analyzing now."; the Film Room card falls through to the shipped `ANALYZING n/m` once bytes have landed.
- M3: the Film Room phase reads share one cache between the Film Room and the Profile preview (`lib/film-room/use-film-room-phases.ts`), run only while focused and in the foreground, re-read only moving matches with a 30 s to 5 min backoff, stop past the film window, and keep each card's phase object between ticks.
- Minors: a terminal local job no longer overrides the server phase; a Discarded clip keeps this phone's own copy (`wasDiscardedHere` in `match-upload-store.ts`); disputed results promise no highlight; the short-clip notice is back on match detail; "Still can't upload" is announced again; full-window sheets read the real bottom inset (`lib/layout/window-insets.ts`); the practice countdown and live hide the strip; the timekeeper landing shows the skeleton, not an error flash; no extra `get_match_details` read on open; the switcher's Best angle comes from the plate's view on match detail; a stable clock when idle; nits (label case, state hints, foreground on inactive, line-keyed announcements, the timekeeper title fallback in the copy module).
- Round 2: a failed Film Room status read backs off (30 s to 5 min from the last attempt) and stops after 5 failures until the next focus, pull or library re-read (it used to retry at once, forever); "Your film is in. Analyzing now." only when the analysing angle is the viewer's own and nothing of theirs is still coming, else "Film is coming in. Analyzing what's here so far.", with an `Analyzing` / `Processing` tag that matches the rows and the timekeeper on its own copy (COPY-DECK v2.5); the Discard marker is persisted per athlete and match (`lib/video/discard-markers.ts`, 7-day expiry); a disputed match never reads "Building your highlight".

### Match video OTA wave 2: reserve before bytes, preflight, recording intent, live angles, primary angle (jits-n2im.11, .5 preflight, .14, .12, .15)

JS-only on mobile (OTA-eligible on runtime 0.5.0, build 25): no native dependency, no `app.json` / `app.config.js` / `eas.json` / metro / babel change, and no native API beyond what build 25 already links (tus over the existing `expo-file-system/legacy` reader, supabase-js realtime over the existing WebSocket). **Needs the jr_be wave A migrations `20261005100000` to `20261005100700` (live in prod, 2026-10-05).** Contract: jr_be `specs/013-chunked-video-pipeline/INTEGRATION.md` section 10.

**Added**
- `@jits/shared/api/match-video-upload` (`packages/shared/src/api/match-video-upload.ts`): `reserveMatchVideoUpload` (INSERT at `uploading` with the final key, `upload_bytes_total`, `upload_transport: 'tus'`, `record_started_at`, `record_duration_ms`; on 23505 a re-path PATCH that takes the athlete's row over), `touchMatchVideoUpload`, `finalizeMatchVideoUpload` (PATCH to `ready` filtered on id and `storage_path`: landed / abandoned / moved / missing), `abandonMatchVideoUpload`, `canUploadMatchVideo`, `setMatchRecordingIntent`.
- `useMatchVideosRealtime(supabase, matchId, onChange)` (`packages/shared/src/hooks/use-match-videos-realtime.ts`): match-level `match_videos` INSERT/UPDATE subscription, debounced, refetching on a rejoin; exported for the Film status UX (jits-n2im.25).
- Shared helpers `defaultMatchAngle`, `angleLabel`, `angleTag`, `uploadPercent` (`packages/shared/src/utils/match-video.ts`); `getMatchDetailView` videos carry `is_primary`, `recording_type`, `upload_bytes_confirmed`, `upload_bytes_total`, `upload_in_flight`, `failure_code`.
- Recording intent at face-off (jits-n2im.14): `apps/mobile/lib/match-flow/recording-intent.ts`, mounted by `useFaceoff`; declares the toggle on entering the face-off, on every change and on ready; latest value wins, one retry, never blocks ready.
- The other athlete's (and the timekeeper's) angle on the verdict (`components/match-flow/verdict/verdict-angle-rows.tsx`) and on the match page FILM rows: `Uploading` + `{pct}%`, `Paused` with the deck's no-blame helper, `Processing`, `Ready to watch`, `Didn't upload` (by `failure_code`), from `apps/mobile/lib/video/angle-status.ts`.

**Changed**
- Upload manager (jits-n2im.11): new recordings run preflight, reserve, tus bytes with a heartbeat (at most every 30 s and once on pause), then the land PATCH. The reserved id is persisted before the first byte; a kill and relaunch resumes the same row (no second reservation), a row found already landed skips the bytes, 42501 `invalid_storage_path` re-keys once, an abandoned row is re-keyed, and Discard / a vanished clip / the 7-day expiry call `abandon_match_video_upload` (a landed object is deleted only when the row really gave up on it). Persisted jobs gain `protocol`, `videoId`, `recordStartedAt`, `recordDurationMs`; wave 1 jobs finish the old way, and phases stay `bytes` / `row` so an OTA rollback never drops a wave 2 job.
- Preflight (jits-n2im.5): `can_upload_match_video` runs before the reservation; its reasons map to the wave 1 copy classes (no new failure strings). Gates now refuse before any byte is sent.
- The verdict's poster poll is gone: realtime re-reads the match (`lib/match-flow/use-verdict-data.ts`); the poster comes from the primary angle. The match page re-reads in place on realtime (no pull spinner).
- The primary angle is the default on the match page (jits-n2im.15); labels `Your angle` / `{Initial. Last}'s angle` with a `Timekeeper` tag (`components/film-room/angle-switcher.tsx`); timekeeper angles sort last; the FILM header counts the angles.
- `packages/shared/src/types/database.ts` regenerated against a local stack with jr_be `origin/development` migrations.

**Fixed (independent review, `REVIEW-wave2.md`)**
- R2-M1 (round 2): the reservation takeover PATCH is guarded on the status (and `failure_code = upload_abandoned`) it read as well as the key, so a row the landing trigger flips to `ready` mid-reservation matches nothing; the retry re-reads it and defers, and nothing is deleted. R2-m1: a retried pending abandon first checks the row still points at the saved key, and drops the record otherwise.
- B1, a re-record never destroys the earlier video: when the athlete already has a row with bytes for the match (preflight `duplicate` with a status other than `uploading`, or the shared reservation answering `deferred`), the job runs in the wave 1 order (bytes first, then the INSERT at `ready` whose 23505 fallback replaces the row only after the new bytes landed) and is persisted as protocol 1. `reserveMatchVideoUpload` now reads the existing row on 23505 and re-paths it only when it is `uploading`, abandoned, or already at our key, guarded on the key it read; anything else is `outcome: "deferred"` and untouched.
- M1, a superseded run never deletes an object a live row may reference: a protocol 2 runner that lost its slot (bytes complete after the trigger flip, or a landed PATCH) and a protocol 1 runner whose row write landed leave the object; the newer job deletes the older key only after its own reservation moved the row off it (`previousStoragePath`).
- Unanswered abandons (Discard, expiry, missing clip) are persisted and retried on the next resume sweep; a late answer still cleans up. A row the storage trigger already made `ready` stays live (the RPC answers `abandoned: false`).
- A `deleted` row is never revived: the land PATCH and the same-key reservation report it and the job is dropped.
- Angle rows: "Your angle" follows this phone's job state (Paused, Didn't upload) while the row has no bytes; another athlete's pipeline failure is grey `Not used` / `This clip couldn't be processed.` (deck 2c), never red; non-playable FILM rows are labelled `{label}, {tag}, {helper}` for screen readers; the FILM count skips abandoned rows; a nameless timekeeper reads "the timekeeper".
- Only playable angles are offered by the angle switcher (match page and player) and count as playable in the Film Room card and `getMyMatchVideos`. **Behaviour change:** a pipeline-failed angle (whose original may still play) is no longer switchable in the player or on the match page; it shows as `Not used` (deck 2c) and its FILM row still offers Watch.
- The verdict re-reads every 60 s while realtime has not joined; the realtime debounce is 2 s; recording intents are keyed by athlete and match.

- Local-stack integration suite `packages/shared/src/__integration__/video-wave2.int.test.ts` (`npm run test:integration -w @jits/shared`, see its README): two signed-in athletes against a local stack at jr_be `origin/development`; covers the opponent seeing the reservation over realtime within 2 s, both intent rows, the B1 re-record keeping the old video, the M1 takeover refused after the server flip, and a kill after the last byte giving one ready row and exactly one slicer dispatch. Excluded from `npm test`.

**Rollback note (OTA to the wave 1 bundle, review minor 10).** Wave 1 finishes a wave 2 job through the INSERT, 23505 and same-key UPDATE to `ready`, which is correct in the normal case. Two edge cases need a 7-day stall under the rolled-back bundle: (a) if the reserved row was abandoned (by the reaper), wave 1's same-key `ready` is silently reverted and wave 1 reports success and releases the clip; (b) wave 1's own 7-day expiry in phase `row` deletes the object even when the trigger already made the row `ready`. Pending-abandon records written by wave 2 are ignored by wave 1 (the server reaper covers them).

### Match video playback on expo-video, playback telemetry (jits-n2im.19, .21, .10)

JS-only on mobile (OTA-eligible on runtime 0.5.0): no native dependency, no `app.json` / `app.config.js` / `eas.json` change. `expo-video` 3.0.16 is already linked in build 25 (the reels use it) and every API called exists in that version. `expo-av` stays installed (removing a native package needs the next TestFlight build); nothing imports it any more. Shared gains one additive field.

**Changed**
- Full-screen match player on expo-video (jits-n2im.19): `apps/mobile/lib/match-detail/use-video-playback.ts` owns ONE `useVideoPlayer` per screen and swaps each signed URL in with `replaceAsync` (no remount on a re-sign), sequenced so only the latest swap counts and a superseded swap that settles late reloads the latest URL. It keeps the silent re-sign on a player error (or a rejected swap) with the resume seek on `readyToPlay`, the two-re-sign cap and progress-clears-streak rule, `?t=` starts, key-moment and ±10 s seeks (a seek holds the clock until a time update lands near it, so it never flashes back), play/pause, speed (applied only on the way into `play()`, since setting the rate on iOS starts AVPlayer), and the end state (Play at the end restarts from 0). `app/(app)/video/[id].tsx` renders `VideoView` with no native controls and no PiP, with the signed poster as an overlay until the item's first frame (`onFirstFrameRender`, or playback moving as the fallback). The iOS silent switch no longer needs `Audio.setAudioModeAsync`: expo-video always runs the audio session in the `.playback` category. The angle switch still carries the time through `translateAngleTime`, so it syncs as soon as `sync_offset_ms` is written.
- Practice clip on the practice summary also moved to expo-video (`PracticeClipPlayer` in `components/practice/practice-summary.tsx`).
- `getMatchVideoPlaybackResult` (`packages/shared/src/api/queries.ts`) returns `sourceKind: "normalized" | "original"`.
- The upload path comment in `apps/mobile/lib/video/upload-recording.ts` now says what iOS really records: HEVC 720p, about 4.7 Mbps (jits-n2im.10; decision in the bead: keep HEVC 720p, revisit 1080p with upload telemetry).

**Added**
- Playback telemetry (jits-n2im.21): `apps/mobile/lib/video/playback-telemetry.ts` (pure `PlaybackSession` aggregator and `reportPlaybackSession`) and `apps/mobile/lib/video/use-playback-telemetry.ts` (feeds it from the player's own events, AppState and NetInfo). Exactly one Sentry event, "Video playback session", per viewing session (screen close, or app backgrounded; a continuation after foreground reports only if something happened), on the match player and the reel player (a reel only once it was played). Tags: surface, source kind (original, normalized, highlight), network type, outcome. Extra: sign time, time to first frame, startup abandoned, watch time and minutes, stall count, stall time, longest stall, rebuffer ratio, seeks, re-signs, errors (URLs scrubbed), completion, duration, furthest position, angle. Fields documented in jr_be-1qz.19 (the HLS/ABR decision input).
- Review fixes (REVIEW-playback.md): a seek's stall exemption is bounded (cleared by playback progress, playing, readyToPlay, or 1.5 s), so a seek that never buffers no longer hides the next real stall (M1); every match-player open with a play intent reports, including one closed or failed while signing, with a new `signOutcome` field and `sign_failed` / `unavailable` outcomes (M2); a reel's re-signed swap is an expected load (m1); `playing` implies intent and a blur pause clears it (m2); `timeToFirstFrameMs` is null on a resumed session (m3); a superseded swap's reload seeks back (m4); a seek during a silent re-sign is where it resumes (m5); a settled item still not ready after 3 s is played anyway, the resume seek landing on the later readyToPlay (m6); playback and upload telemetry events carry only the athlete id (a `beforeSend` scrub in `lib/error-tracking/sentry.ts` keyed on the `video.playback.` / `video.upload.` tags, exception events untouched) (m7). `film-room` and `match-detail` screen suites get 30 s test and 5 s waitFor ceilings (they timed out only under machine load). The expo-av check scans all of `app/`, `components/` and `lib/`.
- Test infra: `apps/mobile/jest.setup.js` gains an inert `@sentry/react-native` stand-in (the SDK ships ESM Jest cannot parse; suites that assert on Sentry still mock it themselves).
- Tests: `apps/mobile/__tests__/lib/video/playback-telemetry.test.ts`, `__tests__/lib/video/use-playback-telemetry.test.tsx`, `__tests__/lib/match-detail/use-video-playback.test.tsx` (load, error and re-sign, swap edges, seek hold, rate, end, no expo-av import), and `__tests__/screens/video-playback.test.tsx` rewritten for expo-video.

### Match video upload UX, OTA wave 1 (jits-n2im.1, .3, .4, .5 copy part, .6, .7; jits-5tj9.2, jits-5tj9.5)

JS-only on mobile (OTA-eligible on runtime 0.5.0): no native dependency, no `app.json` / `app.config.js` / `eas.json` change. Uses only modules already in build 25: `expo-keep-awake`, `expo-notifications` (local scheduling, no permission prompt), `expo-file-system/legacy` (`getFreeDiskStorageAsync`), NetInfo, the Sentry RN SDK. No backend change. The `can_upload_match_video` preflight half of jits-n2im.5 waits for jr_be-1qz.2 (TODO in `apps/mobile/lib/video/upload-errors.ts`); the app-wide upload indicator (jits-n2im.2) waits for design, with its store selector ready (`getActiveMatchUploads` / `useActiveMatchUploads` in `match-upload-store.ts`).

**Added**
- Keep-awake while any upload runs (jits-n2im.1): `apps/mobile/lib/video/upload-keep-awake.ts` holds its own `match-upload` tag from the upload manager's live runners, app-wide and independent of the wizard's `match-live` lock, released when every upload settles.
- Backgrounding notice (jits-n2im.1): `apps/mobile/lib/video/upload-background-notice.ts` posts one local notification per backgrounding while an upload is running ("Your match film isn't uploaded yet" / "Open ELO RATED to finish uploading it."), withdrawn on settle or return. Skipped once `isBackgroundUploadSupported()` (`lib/video/upload-capabilities.ts`, false until the background-upload build) is true. "Keep ELO RATED open until your film uploads." on the upload card while uploading.
- Retry and Discard (jits-n2im.3, .5): `retryMatchVideoUpload` / `discardMatchVideoUpload` in `video-upload-manager.ts`, reached from UI through the light `lib/video/upload-control.ts` facade (the manager registers into it, so screens and the auth context never import tus or the Supabase client), wired on the verdict card, the match page (`components/match-detail/match-upload-card.tsx`) and the Film Room grid card (RETRY badge), via `lib/video/use-upload-actions.ts`.
- Foreground retry timer (jits-n2im.3): a paused job re-runs after 2 min while the app stays in the foreground, doubling to 10 min, cancelled on settle and on background (daily-limit pauses are left to foreground and reconnect).
- Friendly error mapper (jits-n2im.5): `apps/mobile/lib/video/upload-errors.ts` classifies tus and `match_videos` failures (offline, server, auth, not allowed, too large, daily limit, uploads off, not in cohort, re-slice limit, file missing, save failed) into copy with no raw server text; the raw cause goes to telemetry and the job's `lastError` only. Copy never promises "saved on this device" without the 7-day limit.
- Telemetry (jits-n2im.7): `apps/mobile/lib/video/upload-telemetry.ts`, Sentry breadcrumbs per start, resume, retry, failed attempt (attempt, offset, status, HTTP class, class, raw) and park; exactly one event per run outcome: "Match video uploaded" (duration, bytes, throughput, failed attempts, backgrounded count and time, network type, time since recording end), "Match video upload failed", first daily-limit rejection per job; abandon keeps its one exception with class and age. `addBreadcrumb` / `captureMessage` in `lib/error-tracking/sentry.ts`.
- Sign-out guard and per-athlete scope (jits-n2im.6): `lib/video/sign-out-guard.ts` asks "Film still uploading" before signing out with a running, paused or failed upload (Settings and the Profile Account row); sign-out stops every runner, clears the store and scopes resumes to nobody (`stopMatchVideoUploadsForSignOut`); the bootstrap scopes resumes to the signed-in athlete (`setUploadOwner`), so another athlete's job never runs and the same athlete's resumes on sign-in.
- Cellular and storage (jits-n2im.6): the uploading card shows "On cellular · 600 MB" on cellular (cellular stays on by default, owner decision); the face-off warns before recording when free space is under about 1 MB/s x match length x 1.2 (`lib/video/recording-space.ts`).
- iOS VoiceOver announcements (jits-5tj9.2): `lib/video/use-upload-announcements.ts` announces each status change and the 25/50/75% milestones on iOS, where `accessibilityLiveRegion` does nothing.

**Changed**
- Paused vs failed (jits-n2im.3): the upload store gains `paused` (retries on its own, attention amber, "Retry now") distinct from `error` (failed, waits for the athlete, "Retry upload", or "Discard recording" when a retry cannot help). A permanent 4xx (403, 413), uploads off, not in cohort and the re-slice limit no longer auto-retry for 7 days; the job is kept and marked `needsUser`, and a relaunch shows it as failed. Persisted jobs gain `errorClass` and `needsUser` (old records read as paused).
- `video_reslice_limit` is a terminal gate (jits-gxok), with the other gates' copy now in `upload-errors.ts`.
- The poster poll on the verdict backs off from 20 s to 2 min and runs for 30 min instead of stopping after 2 min (jits-n2im.4 item 7).
- Test infra: `apps/mobile/jest.setup.js` gains a default NetInfo mock (online, wifi), since the upload card now reads the connection type.

**Fixed**
- Contradictory video states (jits-n2im.4): the match page no longer shows "No video was recorded" while this phone is uploading, paused or failed (`lib/match-detail/film-section.ts`); it re-reads the match the moment the upload lands (`useRefetchOnUploadSettled`); the verdict treats a paused or retryable failed upload as film still coming (Watch film, never "NO FILM"); Film Room cards show UPLOAD PAUSED / UPLOAD FAILED / PROCESSING; a disabled Watch film says "Film uploading 42%" or "Finishing recording…", and the match hero says PROCESSING where the play button would be; "STILL ARRIVES AFTER UPLOAD" is replaced by "PROCESSING FILM" once the bytes are in (`lib/video/upload-copy.ts`).
- A failed upload of a truncated clip now also says the clip is short (jits-5tj9.5).
- Two concurrent resume sweeps no longer double-abandon an expired job (jits-jm9r): the expiry is claimed before the first await.
- Stale bootstrap comments (runtime version, DSN) corrected.
- Review fixes (REVIEW-m-upload.md): copy aligned to the status copy deck v2.2 (`design/native-screens/proposals/2026-10-04-video-status/COPY-DECK.md`): `Try again` (44 px, label `Try again: upload match video`) replaces Retry everywhere; tags `Uploading match video` / `Upload paused` / `Didn't upload` / `Finishing recording`; deck section 8 helpers (`No connection right now. It picks up where it left off.`, `Our server didn't answer. Trying again shortly.`, `The upload didn't finish.`, `The clip isn't on this phone anymore.`, `This match can't take a video anymore.`, `This clip is too big to upload (2 GB max).`, a failed Try again says `Still can't upload. Check your connection.`); low storage reads `Not enough space on this phone to record. Free up {n} GB.`; red only when Try again can work, terminal failures grey with a quiet `Discard recording` (deck section 12, added); `Processing` is no longer a Film Room badge and an upload failure reads `DIDN'T UPLOAD` (Profile tile too, never `FAILED`). The verdict CTA is an always-enabled `Open match` until an angle can play, then `Watch film` (deck rule 4, replacing the disabled `Film uploading 42%`). The Film Room card's Try again is a 44 pt button plus an `accessibilityAction` on the card. Announcements: state changes only (no percent milestones), only from the focused screen, both platforms, no live regions; the uploading card is a progressbar. Manager: a run that loses its slot while parking writes nothing to the store; Discard is refused while a run is live; pending-at-sign-out counts only the owner's resumable jobs; Try again reports why it could not start; the bootstrap stops uploads when the athlete changes or the session ends without `signOut()`; the daily-limit event is once per job per process; telemetry raw text is scrubbed of URLs and response bodies; a stale backgrounding notice is withdrawn on launch and return. Follow-ups: jits-n2im.29 (delete account drops local clips), jits-n2im.30 (watch expired-token 4xx).
- Tests: `apps/mobile/__tests__/lib/video/upload-errors.test.ts`, `upload-state-table.test.ts` (local x server state table across surfaces), `upload-keep-awake-and-notice.test.ts`, `recording-space.test.ts`, `sign-out-guard.test.ts`, `__tests__/components/match-flow/upload-progress-banner.test.tsx`, plus additions to the upload manager, store, bootstrap, card status, poster card, verdict, match detail and upload visibility suites.

## OTA "Instant go-live" (runtime 0.5.0), 2026-10-05

Production OTA group `610a78e7-4d8c-4559-824d-4d0c505ea029` from jits_web `bfdba87` (release merge to `main` `074513c`). JS-only. Rollback target: "Video wave 2" `5df069d4`. The later group `cc8974cd` re-publishes it unchanged alongside the video work. Needs jr_be `20261007100000_instant_go_live.sql` (the `20261004100000` file named below, renamed before release), applied to prod 2026-10-05. Prod flags at release: `match_location_required` and `invites_enabled` on, `match_proximity_required` and `live_location_drift_check` off. Known follow-ups: jits-d2pm ("Live on another device" chip state), jits-emul (sign-out hardening), jits-zk3a (real-device record and sign out mid-upload), jits-c3vd (match-loop harness drift), jits-69o0 (misleading challenge error), the iOS precise-location permission string (needs a TestFlight build), jr_be-86i (live status expiring with the 4 h tag).

### Instant go-live: location ladder, device location store, optimistic chip, proximity flag, drift check (jits-jko7.1 to .4)

Built to jr_be `specs/016-invites/addendum-optimistic-go-live.md` (section 4) and the UX spec `research/019-optimistic-go-live-ux.md` (which wins on UX and copy; orchestrator rulings C1 to C7). JS-only on mobile (OTA-eligible: no dependency, no `app.json` / `app.config.js` change; `expo-secure-store`, `expo-location` and `@react-native-community/netinfo` are already in the binary). Safe before the jr_be migration `20261004100000_instant_go_live.sql`: a `PGRST202` for `p_captured_at` flips the app to the old fresh-reading flow and keeps the 60 s refresh for that backend.

**Added**
- `apps/mobile/lib/arena/location-ladder.ts`: the location ladder for a tapped go-live (server tag, device tag, OS cache, fresh fix) and for restores (silent, no prompt, no write when no rung lands), the optimistic chip with RECONNECTING / OFFLINE · RETRY recovery (5 s confirm, 15 s window, backoff), the one silent background refresh after a cached rung, `go_live_attempt` with `source`.
- `apps/mobile/lib/location/device-location-store.ts`: the last server-accepted location per athlete in SecureStore (go_live, browse, arena; the server's `captured_at`), deleted at 4 h, cleared on sign-out, athlete switch and account deletion.
- `apps/mobile/lib/location/presence-capability.ts`: tells a current backend from a legacy one (`captured_at` in the go_live answer, `PGRST202` for `p_captured_at`).
- `apps/mobile/lib/network/connectivity.ts`: a synchronous "known offline" for the tap (no optimistic flip without a connection).
- `apps/mobile/lib/arena/location-flags.ts`: `match_proximity_required` and `live_location_drift_check` flag stores (missing rows read off).
- `apps/mobile/lib/arena/use-live-drift-check.ts` and `apps/mobile/components/arena/drift-prompt-sheet.tsx`: the drift check and "Still on the same mat?" bottom sheet, behind `live_location_drift_check` (OFF).
- `apps/mobile/lib/arena/go-live-announce.ts`: VoiceOver announcements (You're live, Finding your location, Reconnecting, You're offline).
- `packages/shared/src/constants/go-live.ts`: tag windows, drift constants, `isGoLiveTagValid`, `haversineM`, `isDrifted`.
- Header chip `◌ FINDING YOU` state; the "Location needed to go live" hint after a location failure; the server-ended toast (C6) and the restore fix-failed toast (C3).

**Changed**
- Go Live with `match_location_required` ON no longer waits on GPS when a tag exists: the chip turns green on the tap with a valid stored tag or OS cached fix and the server confirms in the background; nothing pending is drawn for the first 240 ms; GOING LIVE only for a network wait.
- Restores (foreground, after a match, cold start) draw LIVE from the first frame with a valid tag, FINDING YOU without one; a restore with no landing rung makes no live write (D12) and shows one toast.
- The Arena accept path takes no location reading unless `match_proximity_required` is also ON; a proximity refusal marks that flag ON and takes the reading once more; the challenger's waiting reading runs only with both flags ON.
- `reportGoLivePresence` takes an optional capture time (`p_captured_at`); `logLocationEvent` sends `p_source` and retries without it on an older backend; `InviteRpcError` keeps the PostgREST `code`.
- Copy (C7, `packages/shared/src/utils/invite-copy.ts`): the explain, denied and Precise Location bodies drop the match-start claims (web shows the same strings).
- The Arena tab icon's go-live haptic and blade clash fire once per tapped attempt (never on a restore or after RECONNECTING); DESIGN.md Motion registry updated.

**Removed**
- The 60 s go-live reading refresh while live (`useGoLiveReadingRefresh`); it remains only as `useLegacyGoLiveReadingRefresh` against a backend without the migration.

**Fixed (review round 1)**
- The 15 s recovery window restarts after any sheet, system dialog or fix, and an in-flight report or write is always awaited: a slow answer can no longer leave the tag stored without the live write, or say "failed" and then turn LIVE.
- Only the athlete's own go-offline cancels a restore; a background or match parks it, a failure while away keeps the resume intent, and a cold-start restore that does not land always clears the stale `looking_for_ranked = true`.
- The device store keeps the go-live tag apart from browse / arena readings (memory only), so browse reports neither overwrite the tag nor write the keychain; readings are stored only for the athlete the request was made for; involuntary sign-outs clear it too; it is read as soon as the athlete row loads.
- Restores never draw a provisional LIVE or a GOING LIVE flash (hold instead), and the flag read is bounded at 3 s.
- No RECONNECTING flicker on foreground (2 s grace, never over a restore); the server-ended check runs every 30 s; toasts sit below the header (`components/ui/toast.tsx`).
- Drift logs `retagged` only once the server took the new tag; the challenger's fallback start retries with a reading like the accepter.
- Dev-only QA hooks (`apps/mobile/lib/arena/dev-go-live-hooks.ts`, dev menu "Go live: ..." items and `__goLiveDev`), inert in production; documented in `research/019-optimistic-go-live-ux.md` appendix A.

**Fixed (review round 2)**
- Restores are single-flight; a run owns its switch lock (`beginRestoreRun`), and a parked run that finds the app back in front carries on once.
- Go offline during a go-live in flight (optimistic chip, RECONNECTING, a restore drawn live, the Arena OFFLINE segment) cancels it quietly; the server always ends offline.
- A tapped go-live abandoned by the background ends quietly (GO LIVE, no toast, logged dismissed) and is never resumed.
- Taps during the 2 s cooldown are queued (last choice wins) with immediate feedback.
- OFFLINE · RETRY shows at 15 s while a write is still in flight; a late success still lands LIVE; the failure toast only follows an actual failure.
- A restore's first frame is FINDING YOU when the store is read, there is no tag and permission is believed granted (permission read at athlete load, `lib/location/permission-cache.ts`); LIVE at once on a cold start with the flag known off.
- On the Arena, toasts sit below the control bar (`useToastBelowScreenBar`).
- The drift prompt's Go offline goes through the same path and is logged only when it happened.
- UX spec appendix B records the settled behaviour.

**Fixed (review round 3)**
- One source of truth for the athlete's live intent (`arena-store`): every tap sets it at once and is drawn at once; one serialized loop drives the server toward the latest choice; the cooldown only paces live writes and never drops, delays or disables a choice. Replaces the round 2 cooldown queue.
- The live hook refuses any live write while the intent is offline or after sign-out has started; resumes (foreground, after a match, cold start) are derived from the last choice, which is persisted per athlete (`lib/arena/live-intent-persist.ts`) so a relaunch after choosing offline clears a stale `true` instead of restoring.
- Sign-out, the background (for an unlanded tapped go-live) and match entry drop pending live choices and cancel work in flight; sign-out clears every overlay (no stale OFFLINE · RETRY).
- RECONNECTING draws LIVE pending on the Arena bar with OFFLINE tappable; after a cancel the athlete can choose again at once; RETRY is tappable at 15 s; a cancelled write that lands never flashes LIVE.
- A parked restore with an aged tag and permission granted is drawn FINDING YOU while away (no GO LIVE frame on return).
- `report_match_presence` calls are aborted after 15 s (`PRESENCE_REPORT_TIMEOUT_MS`); the live write is never aborted.
- Seeded randomized test of the intent model (`live-intent-property.test.ts`, 3,000 sequences by default).

**Fixed (review round 4)**
- A failed clear no longer leaves the athlete advertised: while the server may still say live, every offline intent writes `false` again; failed clears keep retrying with backoff in the foreground; sign-out always sends an immediate `false` within its 4 s bound.
- Cold start over a stale `true` after an offline choice is drawn GO LIVE from the first frame and cleared; an offline choice whose clear landed means a newer session (web) and is adopted. The persisted choice is now `{ live, at, confirmed }`.
- The 30 s own-row check runs in the foreground whatever is drawn and corrects any disagreement with the server.
- An overtaken go-live attempt never draws OFFLINE · RETRY; the chip and the Arena bar share one pending rule; a double tap on the chip within 300 ms never opens the live menu.
- The cold start waits at most 1 s for the stored choice; deleting the account forgets it.
- The randomized test models committed-after-kill writes, lost answers, location refusals, server-ended sessions, web go-lives and the own-row check, and runs a random seed base plus the 777,000 regression range.

**Fixed (review round 5)**
- The own-row check follows a session started elsewhere at most once per server session, and only when it can without asking (valid tag, permission granted, or the flag off); otherwise, or after a failed attempt, that session is declined until the server reads offline or the athlete chooses again (no 30 s retry loop, at most one toast).
- Sign-out waits for both its immediate `false` and the serialized clear (inside the 4 s bound).
- The header chip and the Arena bar read live and pending from one store snapshot (`useLiveSurface`).

**Fixed (review round 6)**
- A go-live write whose earlier attempt had no answer (it may have committed) and whose retry was refused for location now still counts as possibly live, so the offline after it writes `false`.
- An explicit OFFLINE on the phone while it declines a session started elsewhere writes `false` and does not make the phone follow it; only a server offline read or an explicit LIVE ends the decline.
- The chip reads its overlay from the same snapshot as the Arena bar, so restores and follows draw FINDING YOU and LIVE pending together.
- The randomized test tracks where each server `true` came from, and runs a second regression range (31,337,000).

## OTA "Live location fixes" (runtime 0.5.0), 2026-10-04

Production OTA group `6f3b958a-dfa8-4b46-83da-58c072654d01` from `main` `3144bd4`. JS-only. Needs jr_be `20261002100000_live_sessions_fixes.sql` and `20261002100100_location_events.sql`, applied to prod 2026-10-04.

### Live location fixes: Allow Once rejoin, GOING LIVE feedback, Precise Location copy, platform header, attempt logging (jits-3i0n.1 to .6)

Built to jr_be `specs/016-invites/addendum-live-location-fixes.md` section 4. JS-only on mobile (OTA-eligible: no native dependency, no `app.json` / `app.config.js` change; `expo-location`, `expo-application` and `expo-updates` are already in build 25). Item 3b (the Swift accuracy module and `NSLocationTemporaryUsageDescriptionDictionary`) is NOT in this slice and needs a TestFlight build.

**Cross-repo dependency:** attempt and face-off logging call `log_location_event` (jr_be migration `20261002100100_location_events.sql`) through a cast until `npm run db:types` runs against a stack with it. Before that migration is applied the call fails quietly (`rpc_missing`) and nothing in the UI changes, but do not ship to prod before it is applied there (prod migrations are applied by hand). The server-side expiry the header chip now reflects is `20261002100000_live_sessions_fixes.sql`.

**Fixed**
- iOS "Allow Once" rejoin (1a): a permission that is not granted but can still be asked (iOS reports a lapsed Allow Once grant as `undetermined` with `canAskAgain`) gets the explain sheet and then the system prompt, never the "Location is off, open Settings" sheet. The denied sheet is shown only when `canAskAgain` is false, and gains Retry, which re-reads the permission and continues (or explains again when it became re-askable). (`apps/mobile/lib/arena/go-live-location.ts`, `apps/mobile/components/arena/go-live-location-sheet.tsx`)
- Restores (1b): a foreground restore, cold start with the server saying live, or post-match resume whose silent reading finds permission gone makes no live write; a non-blocking toast "Location is off for ELO RATED. Tap to go live again." runs the full Go Live flow on tap. The system dialog never opens without a tap. Other reading failures behave as before. The arrival path that parks or skips a re-assert now really clears the stale `looking_for_ranked` (it was a no-op). (`arena-bootstrap.tsx`, `use-arena-live.ts`, `go-live-feedback.ts`)
- The challenger's one-time location ask resets on every real return from the background and on any permission status change (1c), never on the return from the system prompt itself. (`use-challenger-arena-reading.ts`)
- The 60 s live refresh (1d) shows the same CTA once per failure streak when permission is gone, and a tick that did not report reads the athlete's own `looking_for_ranked`; when the server has expired the session the app goes offline too (chip shows GO LIVE, presence untracked, no flag write). New `getMyLookingForRanked` in `packages/shared/src/api/location.ts`.
- No hangs (1e): the system permission prompt is bounded at 30 s (outcome `timeout`), and the app going to the background mid Go Live cancels the flow and closes the sheet. (`apps/mobile/lib/invites/location.ts`)
- Precise Location off (3a, OTA part only): an iOS reading of 1000 m or worse, or Android approximate-only permission, shows "Turn on Precise Location for ELO RATED" with Open Settings and Retry instead of "Try near a window" in a loop; the reading is not reported.

**Changed**
- Go Live feedback (2): the header chip's GOING LIVE state draws a pulsing ring (`PendingDot`, same 1400 ms rhythm as the LIVE pulse, still under Reduce Motion) and the Arena bar's LIVE segment pulses, from the tap until the flow resolves. (`components/ui/elo-system/live-pill.tsx`, `components/layout/header-status-chip.tsx`, `components/arena/mat-board.tsx`)
- Faster first fix (2): Go Live and the face-off use a last known position under 60 s old at 100 m or better, else `Accuracy.Balanced`, then `Accuracy.High` only when Balanced is worse than 100 m, inside the same 10 s budget. Invite readings are unchanged (`readLocationOnce({ ask, fast: true })`).
- Platform header (4): mobile sends `x-elo-platform: ios|android` on every Supabase request; web sends `x-elo-platform: web` on PostgREST (`/rest/v1/`) requests only, through a custom fetch (`apps/web/lib/supabase/platform-fetch.ts`), because the hosted `delete-account` edge function's CORS allowlist does not include the header and a global header would break web account deletion.

**Added**
- `logLocationEvent` (`packages/shared/src/api/location.ts`, calls `log_location_event`, Result, never throws) and `apps/mobile/lib/arena/location-telemetry.ts`: one `go_live_attempt` per athlete-initiated Go Live flow (a tap or the CTA, flag on only) with the final outcome (`ok`, `location_required`, `permission_denied`, `dismissed`, `timeout`, `unavailable`, `accuracy_too_low`, `implausible_movement`, `error`), `app_version` and `occurred_at`; fire and forget. Silent restores and refreshes are not logged.
- Face-off re-poll (6): entering the face-off takes one reading only when permission is already granted (never asks, no UI) and logs `match_start` for the match, whatever the flag value; never awaited by `start_match`, the ready step or the weight step (`apps/mobile/lib/match-flow/use-faceoff-location-log.ts`).
- Review fixes: Android's runtime permission dialog (which reads as "background" then "active") no longer aborts a Go Live or re-arms the challenger's ask (a "permission request in flight" flag in `lib/invites/location.ts`); the live write waits up to 1.5 s for the app to be active again; a background mid-reading resolves the flow at once instead of waiting on the fix; a Go Live never closes the challenger's `arena` explain (sheets close only for their own purpose, and a closed wait is always answered); a fix is never started once the 10 s budget is spent; the Precise Location copy also covers a Precise-on phone with a poor fix; web matches the PostgREST prefix of the project URL exactly. End-to-end test: `apps/mobile/__tests__/lib/arena/go-live-end-to-end.test.tsx`.
- Tests: `apps/mobile/__tests__/lib/arena/live-location-fixes.test.tsx`, `__tests__/lib/invites/read-location-once.test.ts`, `__tests__/lib/match-flow/faceoff-location-log.test.ts`, `__tests__/lib/arena/location-telemetry.test.ts`, `__tests__/components/arena/going-live-feedback.test.tsx`, `__tests__/lib/supabase/client-platform-header.test.ts`, `packages/shared/src/api/location-events.test.ts`, `apps/web/lib/supabase/platform-fetch.test.ts`, plus additions to the use-arena-live, challenger reading, face-off and header chip suites.

## OTA "Design system conformance" (runtime 0.5.0), 2026-10-02

Production OTA group `c54b2861-51a0-44ce-9362-1a9c2377c1b0` from `main` `f0b8d11` (PRs #37 CI fix, #38 design kit, #39 conformance, #40 promotion). JS-only. Brings `apps/mobile` in line with the ELO RATED Design System (https://claude.ai/artifact/NkvxzxKo3R7acP5j6aRTTe, mirrored in `design/system/project/`, kit version `1790970770-1f18`). Design canvas synced to version `1790970841-9c7a` (54 boards). Adding Flare animations, timings and haptics are unchanged.

### Mobile: design system conformance (jits-3eeg)

**Added**
- `apps/mobile/components/ui/elo-system/button.tsx`: one brand `Button` on `PressableScale` (primary, secondary, ghost, destructive outline, glass; disabled 0.5, busy, Dynamic Type safe), replacing the auth, practice, viewer and hand-rolled CTAs.
- `apps/mobile/lib/typography.ts`, `components/ui/elo-system/mono.tsx`, `label.tsx`: the type scale (text and display steps, tracking steps, `typeStep` / `typeSize`), tabular numbers everywhere, tracked caps labels, a 10px floor.
- `components/ui/elo-system/selection.tsx`: one selected state (plate-bright fill, strong hairline, ink check).
- `lib/motion/use-modal-animation.ts`, shared sheet chrome in `components/ui/sheet.tsx`: 8px sheet corners, brand titles, one `on-media-scrim`, Reduce-Motion-aware modals.
- Tokens: `attention` (amber), heat (`heatOrange`, `heatRed`) and one `onMediaTokens` source; labels on every input and switch.
- Guard tests: color semantics, one Button, legacy shadcn, modal chrome, typography ratchet, kit `tokens.json` drift.

**Changed**
- Signal Red only on CTAs and negatives, Gain Green only on gains, wins and live; neutral spinners, Switch and input focus edge; amber draw headlines.
- Hold-to-end fill and time-up drain on the UI thread; splash odometer via `RollingNumber`; skeleton bars visible at rest.
- Offline banner, update banner and critical update modal restyled on ELO tokens.

**Removed**
- The legacy shadcn primitives (card, input, label, avatar, separator, tabs, select, button, online-indicator) and the legacy color tokens.

### CI
- **Fixed** the Test job hang (jits-psyv): a fake-timer handle passed to Node 22's real `clearImmediate` stalled jest; test-only guard in `apps/mobile/jest.setup.js`, `TZ` set in `jest.config.js`, `timeout-minutes: 20` on every job.

## OTA "Adding Flare" (runtime 0.5.0), 2026-10-01

Production OTA group `e74e62b0-ae9a-4f90-a46d-dd755adbf19c` from `main` `02157d3` (PRs #33, #34). Design canvas synced to version `1790908046-09bc` (boards 13, 14, 15, 23, 27, 29, 57, 59).

### Mobile: Adding Flare, the Motion Rule and motion with meaning (jits-pddd)

JS-only, OTA-eligible for runtime 0.5.0 (build 25) installs only; earlier runtimes never receive it. No new native dependency (Reanimated, react-native-svg and expo-haptics are already linked). The Motion Rule in `DESIGN.md` ("Motion") replaces the old minimal-motion rule: every animation is Reactive (touch), a Moment (once, on a real state change) or Ambient (only while a live, loading or waiting-on-you state is true, paused in background), runs on the UI thread, has a still Reduce Motion state and is listed in the registry. Never a haptic on a loss or for ambient motion. Web is unchanged (the ELO odometer and delta chip have a web parity follow-up).

**Added**
- Foundation: `apps/mobile/lib/motion/` (`tokens.ts` durations, tempo, easings, springs and press scale; `haptics.ts`, the one haptics vocabulary, with `matchHaptics` kept as an alias; `use-app-active.ts`; `use-first-load-entering.ts`; `index.ts` barrel).
- Arena tab icon (`apps/mobile/components/layout/arena-tab-icon.tsx`): ember rise while live; countable embers (one per pending challenge, 1 to 3) in place of the count pill, which returns above 3; blade clash with a spark on going live (`goLive` haptic) and on a new challenge (silent; the prompt already buzzes). Tab select bounce on all four tabs with the `select` haptic.
- Buttons: `apps/mobile/components/ui/pressable-scale.tsx` (press scale, 0.85 opacity dip under Reduce Motion) on every `Button`, every `FightButton`, the Arena Challenge CTAs and every Arena Go live control (the header status chip's Go live is unchanged); `apps/mobile/components/ui/steel-sheen.tsx` on the incoming-challenge Accept and the match-flow Confirm result; the accept sweep on Accept (fill, glint, "Accepted", `accept` haptic; the accept call is never delayed).
- ELO and results: `RollingNumber` odometer (`apps/mobile/components/ui/elo-system/rolling-number.tsx`, 600 ms, only changed digits roll) replaces the count-up tick in `EloTile` and the verdict celebration; `DeltaChip` (`delta-chip.tsx`) with sign and arrow; play-once per result (`play-once.ts`, persisted, 5 minute freshness); "the tap" on a submission win (three tick marks and `tapTick` haptics, winner only; still and silent for the loser); `ratingGain` haptic on a gain only.
- Arena screen: `apps/mobile/components/arena/afterglow-edge.tsx` (incoming challenge edge cools over 2 s, keyed on `created_at`), `apps/mobile/components/arena/on-air-strip.tsx` (ON AIR tally and heartbeat trace), one shared tempo clock (`apps/mobile/lib/arena/arena-tempo.ts`) set by how many athletes are live in the lobby.
- Rankings and Profile: first-load list stagger (Rankings, Profile recent matches, Arena roster); rank-up swap flare (`apps/mobile/lib/leaderboard/use-rank-climb.ts`, `apps/mobile/components/leaderboard/rank-flare.tsx`), once per climb.
- Countdown slam on the face-off countdown (numerals drop from 1.6x, a Signal Red bar drains to a red GO, `countdownTick` / `countdownGo`); total length and match start unchanged.

**Changed**
- Skeletons: one module-level shimmer clock (translateX band) replaces the opacity breath.
- LIVE pulse: Arena and header live dots share the tempo clock; the match LIVE pill and the "Sent" pill keep the fixed 1400 ms pace.
- Haptics: the challenge prompt's arrival buzz is `challengeArrived` (once per challenge id); the Challenge tap and Confirm result use `press`. The only direct `expo-haptics` calls left are the offline-queued result and the launch splash.
- `DESIGN.md` Motion section and the `CLAUDE.md` brand one-liner describe the Motion Rule, the haptics vocabulary and the animation registry.

## 0.5.0 (build 25), 2026-10-01

Release "Invites + Friends", shipped DARK. iOS version and runtime 0.5.0, EAS build 25 (`0e1331ed-17c1-4b50-bac9-3d9556437071`) on TestFlight; web deployed to Vercel from `main` (`41d79a4`). Needs the jr_be migrations `20261001100000` to `20261001300700` (applied on prod) and the `push` and `delete-account` edge functions (deployed). Prod flags `invites_enabled` and `match_location_required` are both off. A new runtime: OTAs for 0.4.0 never reach 0.5.0 installs and vice versa.

**Release notes**
- Build 24 failed (the App Store provisioning profile lacked the Sign in with Apple capability). Build 25 ships without the Apple entitlement: `ios.usesAppleSignIn` and the `expo-apple-authentication` plugin entry are removed from `app.json`, `apps/mobile/plugins/with-no-apple-signin.js` strips the entitlement Expo's default plugins add for the installed package, and the button is hidden by `APPLE_SIGN_IN_ENABLED = false` (`apps/mobile/lib/env.ts`). Re-enabling needs a native build (jits-22mp).
- Also in this release without a separate entry below: web `/c/<token>` invite landing with OG card, `?next=` and attribution plumbing, free-agent invite signup, and the AASA file served from `apps/web/public/.well-known` (jits-b3js.1 to .3); a single Share button (WhatsApp and SMS shortcuts dropped); no user-visible "ranked" copy anywhere (every match is ranked); a missing date of birth is asked for instead of showing underage, with the age rule on the UTC date on web and mobile; invite actions pinned at the bottom of the Arena; Just Rolled removed from the Arena; the practice card only for athletes who never played; web `match_location_required` on Go Live and Arena accept.
- Known issue: the "Got a challenge code?" link on mobile login and signup renders regardless of `invites_enabled` (pre-auth screens cannot read `feature_flags`); fix planned as an OTA constant gate.

### Mobile: Sign in with Apple hidden behind `APPLE_SIGN_IN_ENABLED` (default off)

Build 25 ships without the Apple entitlement (see the release notes above), so enabling Sign in with Apple needs a native build, not only an OTA (jits-22mp).

**Changed**
- The Apple button on mobile login and signup renders only when `APPLE_SIGN_IN_ENABLED` (`apps/mobile/lib/env.ts`) is true. It defaults to false because the Supabase prod Apple provider is not configured yet (jits-2cb2); `EXPO_PUBLIC_APPLE_SIGN_IN=true` at bundle time also enables it. A plain constant, not a `feature_flags` row, because the auth screens render before sign-in. Web's Apple button is unchanged. Test: `apps/mobile/__tests__/screens/auth/apple-sign-in-gate.test.tsx`.

### Location flag and Arena nearby: review fixes (mobile, web, shared)

JS-only on both apps (OTA-eligible on mobile). No backend change: every fix reads replies jr_be already sends.

**Fixed**
- Kill switch reaches running clients (mobile): any reply only a flag-off server gives (`start_blocked_reason: 'start_available'` from a booking or invite reading or a claim, `get_arena_nearby` mode `flag_off`) turns the client flag off at once, and any other nearby mode turns it on; the Arena also re-reads the flag each time it gains focus. A server signal wins over a flag read already in flight. The Booked strip no longer says "Tap Start..." with no Start button.
- Kill switch on web: `useMatchLocationRequired` re-reads on Arena navigation (and tab visibility, as before), takes `mark(on)` from server replies (a proximity refusal marks it on) and lets a mark win over a read in flight.
- Header chip (mobile, rule D2): in nearby mode its `· N` is the Arena's nearby On the mat count (`publishNearbyOnMatCount`), not every live lobby athlete. Fallback modes unchanged.
- Web accept: a blocked accepter whose challenge goes `started` joins that match (idempotent `start_match_from_challenge`) instead of having its prompt cleared, and Cancel on a blocked prompt that was started meanwhile joins it too. A failed accept-time reading no longer stops the start; it is shown only when the server answers `proximity_required` with the viewer's side in DETAIL.
- Mobile: no second modal; the incoming prompt is held while the start-blocked sheet is up. The start-blocked title matches the reason ("Location needed", "Waiting for ALEX", "Not on the same mat"; shared `arenaProximityTitle`).
- Web location layer uses `@jits/shared/api/location` (`getMatchLocationRequired`, `reportGoLivePresence`, `reportArenaPresence`) and the shared copy; Go Live denied now shows the shared Go Live denied copy plus the web-only browser-settings line.
- Web Go Live: a server `location_required` on a write the client thought flag-off re-runs the location gate (explain or a reading) instead of jumping to "denied"; background refreshes and the send-time arena reading need permission `granted` (Safari's `unknown` could prompt); a post-match restore that shows a location prompt no longer also toasts "You're offline"; navigating away drops a stale prompt.
- Mobile cold start: `useMatchLocationFlag()` exposes `known`; Start match and the location variants of the Booked strip and the invite booked state stay hidden until it is known, and the bookings hook runs neither readings nor Start match realtime meanwhile.
- Mobile: a Go Live waiting on the location sheet answers "cancel" when the live owner unmounts and on sign-out, so the live switch cannot stay locked; the waiting challenger's arena explain closes when its challenge stops waiting.

### Mobile: Arena "On the mat" by proximity and "Online & close" (2 km), plus location-flag follow-ups (jr_be 016 addendum)

Built to `specs/016-invites/contract-arena-nearby.md` sections 1 and 3 (jr_be). JS-only, OTA-eligible (no native change; `expo-location` is already linked). Web Arena is unchanged (follow-up bead).

**Cross-repo dependency:** jr_be `20261001300600_arena_nearby` (`get_arena_nearby()`, the `browse` presence context) and the follow-up that makes `report_match_presence` answer only `{ ok:true, verdict:'recorded' }` for `go_live` / `browse` / `arena`, refuses `implausible_movement` readings, adds `booking_closed` as a start-blocked reason and puts `challenger` | `opponent` | `both` in the `proximity_required` DETAIL. `get_arena_nearby` is called through a cast until `npm run db:types` runs against a stack with it. Without the RPC the Arena keeps today's list.

**Added**
- `packages/shared/src/api/location.ts`: `getArenaNearby` (Result; `flag_off` / `no_location` / `nearby`, a `not_active` refusal is an error), `parseArenaNearby`, `reportBrowsePresence`, band labels (`< 500 m`, `< 1 km`, `< 2 km`), spoken forms and order.
- Shared copy: `arenaProximityCopy` (DETAIL to "Can't confirm your location. Try again." for my side, "Waiting for ALEX's location." for the other, the same-mat copy otherwise), `IMPLAUSIBLE_MOVEMENT_COPY`, `booking_closed` in `StartBlockedReason` (closed-booking copy).
- `apps/mobile/lib/arena/use-arena-nearby.ts`: reads `get_arena_nearby` on focus, every 60 s while focused, on foreground and (debounced 1.5 s) on lobby, live or flag changes; a non-live viewer with the flag on and permission already granted sends a `browse` reading first (never a prompt, at most one per 30 s). Any non-`nearby` answer or failure is today's list.
- `apps/mobile/components/arena/online-close-section.tsx`: "Online & close · N", collapsed by default, expanded state remembered for the app session, hidden at zero, an accessible button ("Online and close, N athletes", expanded state). Rows show their band and a neutral "Not on your mat" hint instead of ROLL; friends badged and first within a band.
- `apps/mobile/lib/arena/use-challenger-arena-reading.ts`: with the flag on, the waiting challenger (pending or accepted outgoing challenge, foreground, not in a match) reports an `arena` reading at once, on every foreground and every 60 s; without permission it explains once per session (Go Live explain copy) then asks.

**Changed**
- Arena (nearby mode): On the mat is only the athletes on my mat, labelled "On the mat · near you" (friends-first label kept); the Closest Match card and the control bar counts come from those rows only. Fallback modes are unchanged.
- An accept (or Retry) refused by `proximity_required` words the reason from the DETAIL; `proximity_failed` keeps the same-mat copy.
- Go Live: an `implausible_movement` refusal shows "Can't pin your location. Try again." with a Retry the athlete taps (never retried automatically). The Booked strip shows the same copy; a `booking_closed` start-blocked reason closes the booking like the `booking_closed` code. Browse and arena refusals are logged and never retried before the next tick.
- Nothing reads a verdict or distance from `report_match_presence` for `go_live` / `browse` / `arena`.

### Mobile: `match_location_required` flag, Go Live location, Start match (jr_be 016 addendum)

Built to `specs/016-invites/contract-location-flag.md` (jr_be). JS-only on mobile (`expo-location` is already linked; the permission string comes from the native slice), so OTA-eligible once the native build that carries the location string is in the field.

**Cross-repo dependency:** jr_be migrations for the addendum (flag `match_location_required` seeded off, `go_live` / `arena` presence contexts, `start_invite_booking`, the Go Live trigger and the `start_match_from_challenge` proximity gate). `start_invite_booking` is called through a cast until `npm run db:types` runs against a stack with those migrations.

**Added**
- `packages/shared/src/api/location.ts`: `getMatchLocationRequired` (Result; a failed read is an error, the apps treat it as off), `reportGoLivePresence` (`go_live`, no scope), `reportArenaPresence` (`arena`, challenge-scoped), `startInviteBooking`, `subscribeToChallengeStatus`. `packages/shared/src/api/invite-rpc.ts` holds the shared Result-style RPC caller and presence parser (moved out of `invites.ts`, which re-exports the types). Exported as `@jits/shared/api/location` and `@jits/shared/api/invite-rpc`.
- Shared error map: HINTs `location_required`, `proximity_required`, `proximity_failed` map to `LOCATION_REQUIRED`, `PROXIMITY_REQUIRED`, `PROXIMITY_FAILED`.
- Shared copy (`invite-copy.ts`): `start_available` in `StartBlockedReason` (`START_AVAILABLE_COPY`, `START_AVAILABLE_STRIP_COPY`), Go Live location copy, `arenaProximityMessage`, `startBookingErrorView` (every `start_invite_booking` code, short strip line plus full copy, worded for the athlete's side of the booking).
- `apps/mobile/lib/arena/match-location-flag.ts` (`useMatchLocationRequired`, read once per foreground, reset on sign-out), `apps/mobile/lib/arena/go-live-location.ts` (explain, permission, fresh reading reported as `go_live`, then live; denied with Open Settings; accuracy and no-fix Retry; the server's `location_required` HINT with Retry; 60 s refresh while live), `apps/mobile/lib/arena/arena-presence.ts`, `apps/mobile/components/arena/go-live-location-sheet.tsx`, `apps/mobile/components/arena/start-blocked-sheet.tsx`.

**Changed**
- Flag ON: `<ArenaBootstrap />` runs the location step before every Go Live tap and a silent reading before every automatic restore (`useArenaLive` `beforeAutoLive`; a `location_required` refusal is not retried and is exposed as `lastGoLiveRefusal()`), and refreshes the `go_live` reading every 60 s while live in the foreground and not in a match. An Arena accept reports an `arena` reading before `start_match_from_challenge`, and so does the challenger's fallback start; `proximity_required` / `proximity_failed` show "You need to be on the same mat as ALEX to start." with Retry and Cancel challenge, never a generic error, and the challenge stays accepted (never withdrawn) until one of them answers.
- Flag OFF: Go Live and Arena are unchanged. The claim reads no location; the Booked strip and the inviter's booked state show Start match (outline / secondary, red stays GO LIVE) calling `start_invite_booking`, route to `/match/<id>`, map every code, and follow the other athlete's Start match through the challenge row's realtime `started`.
- A server refusal that proves the flag is on (`location_required`, a proximity HINT) flips the client flag at once.

### Invites and friends: integration (jr_be `feat/invites`, jits-b3js)

Merges the web (`feat/invites-web`), mobile (`feat/invites-mobile`) and native (`feat/invites-native`) slices. Ships as a **TestFlight build** (the native slice adds native modules and entitlements, version 0.5.0), with the web deploy after the jr_be `20261001*` migrations are applied on prod (flag `invites_enabled` off).

**Cross-repo dependency:** jr_be `feat/invites`, migrations `20261001100000` to `20261001100400`, `20261001200000` to `20261001200200` and `20261001300000` (weekly invite cap still makes friends), plus `20261001300100` (privacy fixes: a failed proximity check shows its distance only in 500 m buckets, and a removed friend is not re-made when the removed athlete re-accepts an old personal link), plus the `delete-account` edge function.

**Changed**
- `packages/shared/src/types/database.ts` regenerated against the local stack with every `20261001*` migration (invites, friendships, presence, social notifications, account deletion; `athletes.auth_user_id` is now nullable for deleted athletes). The invite and friends wrappers check RPC names against it, and the `invites` and `notification_preferences` reads use typed queries instead of local casts.
- `database.ts` regenerated for jr_be `20261001300100`: adds the server-only `athlete_friendship_removals` table and `_coarse_distance_m`. No client code reads either; a removed pair re-accepting an old link still gets `already_friends`, by design (no removal leak).
- Weekly invite cap copy is the contract 7 text on both clients ("You're now friends, so challenge them from the Arena."): the backend now makes the friendship before returning `inviter_weekly_cap` (jits-b3js.17).
- Mobile Arena friend badges no longer listen to `athlete_friendships` realtime (the table left the publication, jr_be A3). `useFriendIds` re-reads on focus, on foreground and on `notifyFriendsChanged()`, which the claim runner and the Friends remove action call; a failed read keeps the last known set.
- Web join accept sends `p_gateway: "landing_web"` and `p_platform: "web"` so attribution is recorded correctly.
- Owner walkthrough fixes (2026-10-01). Arena: the Booked strip sits on the challenge strips' shell at their size and shows short strip copy that fits at 375pt ("Location off. Needed to start.", "No location signal. Try again.", "Can't pin your location. Try near a window.", "Starts when you're both on the mat.", "<name> is mid-match. We'll hold your spot.", "Finish your match first."; `invite-copy.ts` `*_STRIP_COPY` and `bookedStripMessage`), with the full contract copy as the status line's accessibilityLabel; a location fix always wins over the busy line. Just Rolled is removed from the Arena (owner): `JustRolled`, `JUST_ROLLED_TICK_MS`, `formatJustRolled`, `formatAge`, `methodLabel` and `useArenaRoster().recentActivity` are deleted; the backend `recent_activity` payload is untouched and Home still reads its own. `MAX_SCALE` is exported once from `components/arena/strip-primitives.tsx`. Home: "Try a practice match" shows only to an athlete who has never done a match or a practice match: `useHasEverPlayed` counts competitor participations in matches that started (`in_progress`, `completed`, `disputed`, `voided`; a match left `pending` at a blocked or abandoned face-off, or `cancelled`, does not count) and re-reads on every match exit, so the card does not come back after a first match.
- Shared error map: HINT `invite_booking_use_presence` maps to `INVITE_BOOKING_USE_PRESENCE` ("This match starts when you're both on the mat. Open your booking to check in.").

### Mobile: invites and friends (jr_be spec 016, jits-b3js.4 to .8)

Adds the pure-JS `qrcode-generator` dependency (drawn on the existing `react-native-svg`); no native module, `app.json`, plugin, metro or babel change in this slice, so the JS is OTA-eligible on its own. The native slice (`feat/invites-native`) adds `expo-clipboard`, Sign in with Apple and the location permission string, which need a TestFlight build.

**Cross-repo dependency (jr_be `20261001*` migrations, jr_be-77s):** every new screen calls the invite, friends and presence RPCs and reads `invites_enabled` from `feature_flags`. Apply the migrations (flag off) before this OTA. With the flag off every entry point stays hidden; claims of already-issued invites, friends and bookings still work. `database.ts` is regenerated in the integration branch (see the integration entry above).

**Added**
- `packages/shared/src/api/invites.ts` (create, refresh, revoke, personal invite, attribution, accept join, claim, presence, bookings, stats, telemetry, flag read, invite-row realtime) and `packages/shared/src/api/friends.ts` (list, remove, friend ids, friends-first sort, `enable_friends` preference). All return results and never throw; RAISE hints come back on `error.hint`.
- `packages/shared/src/utils/invite-codes.ts` (code normaliser identical to the server, `XXX-XXX` display, link and code extraction from pasted text), `invite-share.ts` (exact share templates; the WhatsApp and SMS shortcuts were later dropped for a single Share button) and `invite-copy.ts` (every contract section 7 message).
- Routes: `app/c/[token].tsx` (stores the token, signed out or in), `app/invite-setup.tsx` (one-screen setup: waiver, names, gender, DOB 16+, weight; free agent; city deferred; attribution first), `app/(auth)/invite-code.tsx` ("Got a challenge code?", wrong-code and throttle countdown), `app/(app)/invite/index.tsx` (QR, big monospace code, Share, live waiting, code refresh, withdraw, presence every 60 s), `app/(app)/invite/join.tsx` (personal QR and link, friends-joined count), `app/(app)/invite/claim.tsx` (location, claim, face-off or booking, every error state, "Signed in as ... Not you?"), `app/(app)/friends.tsx`.
- `apps/mobile/lib/invites/*`: pre-auth AsyncStorage persistence (`elorated.invite.pending.v1`, buffered `token_captured` events), launch routing, claim decisions, location reading, share logging, bookings with presence, friend ids, flag hook, QR matrix.
- Entry points behind `invites_enabled`: Arena invite actions (pinned footer at the bottom of the Arena), Profile (invite row and Friends row), post-match verdict, Home fallback card. Arena friend badges and friends-first sort, Booked strip, `?athlete=<id>` puts that friend on top. Settings > Notifications: "Friends on the mat".
- Push routing: `match_href` > `profile_href` > `arena_href`, each validated.

**Changed**
- `app/index.tsx` consumes a pending invite before the Home / setup redirects (signup first when signed out). Signup shows the invitee banner and drops confirm-password on the invite path; signup and login link to "Got a challenge code?".
- Push permission for an invitee waits for the first match exit. A deliberate sign-out (Settings, Profile) clears a pending invite.

### Native + account: Sign in with Apple, paste button, location copy, account deletion (invites 016, jits-b3js.9, jits-b3js.10)

**TestFlight build required (NOT OTA-eligible):** new native dependencies (`expo-apple-authentication`, `expo-clipboard`, `expo-crypto`), `app.json` plugin and permission-string changes (the `com.apple.developer.applesignin` entitlement added here was removed again for build 25), and a marketing version bump to **0.5.0**. With `runtimeVersion: appVersion`, 0.5.0 is a new OTA runtime: OTAs published for 0.4.0 never reach it and vice versa.

**Cross-repo dependency (jr_be-0hx, branch `feat/account-deletion`):** Delete account calls the `delete-account` edge function, which needs migration `20261001200000_account_deletion` applied and the function deployed on prod before this ships. Sign in with Apple needs the Apple provider enabled on Supabase prod (currently off, jits-2cb2) with `com.elorated.mobile` in its client IDs.

**Added**
- Sign in with Apple on mobile login and signup: `apps/mobile/lib/auth/apple.ts` (SHA-256 hashed nonce to Apple, raw nonce to `signInWithIdToken({ provider: "apple" })`, first-authorization name saved to `given_name` / `family_name` / `full_name` user metadata for setup prefill) and `apps/mobile/components/auth/AppleSignInButton.tsx` (Apple's own button, black on light, white on dark, renders nothing where unavailable).
- `apps/mobile/components/invite/PasteInviteButton.tsx`: the iOS 16+ system paste control (no paste prompt), forwards pasted text to the caller; the share guard test allows this one read-only file to import `expo-clipboard`.
- In-app account deletion (App Store guideline 5.1.1(v)): mobile `app/(app)/settings/delete-account.tsx` and web `apps/web/app/(app)/settings/delete-account/`, two steps (read and Continue, then type DELETE), linked from the Settings account plate on both platforms; `apps/mobile/lib/account/delete-account.ts` and the web `delete-account-api.ts` map the edge function result.
- Tests: `__tests__/lib/auth/apple.test.ts`, `__tests__/components/paste-invite-button.test.tsx`, `__tests__/lib/account/delete-account.test.ts`, `__tests__/screens/settings-delete-account.test.tsx`, `__tests__/app-json-native.test.ts`, web `delete-account-form.test.tsx`.

**Changed**
- Location permission copy: "ELO RATED uses your location to confirm you and your opponent are on the same mat before a match starts." (was nearby gyms and session check-ins).
- `expo-clipboard` is now in the binary, so the highlight share "copy caption" path (`lib/highlight-share/clipboard.ts`, still behind `highlight_share_enabled`) finds its native module from this build on.

## Earlier (unversioned, before 0.5.0; shipped through build 23 and its OTAs)

### Mobile: profile setup, weight on step 2, athlete and gym Instagram (Sept 30 design review, jits-02vo.5)

JS-only, OTA-eligible (no native dependency, `app.json`, plugin, metro, babel or `eas.json` change).

**Cross-repo dependency (jr_be-ahn.2, jr_be-ahn.3):** the setup screen now selects `athletes.instagram_handle` and `gyms.instagram_handle` and calls `set_gym_instagram_handle`. **Rollout order: apply jr_be `20260930165000_athletes_instagram_handle` and `20260930170002_gyms_instagram_handle` to prod BEFORE this OTA**, or the setup / Edit Profile read fails with "Couldn't load your profile" (every athlete entering setup or editing their profile is blocked).

**Added**
- `packages/shared/src/utils/instagram-handle.ts`: `normalizeInstagramHandle` / `isValidInstagramHandle` / `isValidInstagramInput` (client mirror of the server's normalize-then-CHECK rule; blank is valid) and `formatInstagramHandle`, with tests.
- `setGymInstagramHandle` in `packages/shared/src/api/mutations.ts` (returns `{ gymId, instagramHandle, applied }`; gym-specific messages for the `not_found` / `not_authorized` / `invalid_instagram_handle` / `not_authenticated` hints), tested in `packages/shared/src/api/gym-instagram.test.ts`.
- `apps/mobile/components/profile-setup/instagram-field.tsx` (optional handle input with inline error, optional read-only) and `apps/mobile/lib/profile-setup/gym-instagram.ts` (`gymInstagramField`: hidden for free agents, read-only for a non-manager when the gym already has a handle; `planGymInstagramWrite`: which RPC call, if any, the submit makes).
- Tests: `apps/mobile/__tests__/lib/profile-setup/validation.test.ts`, `apps/mobile/__tests__/components/profile-setup/setup-steps.test.tsx`; `use-setup-submit.test.ts` covers save ordering and `applied=false`.
- `packages/shared/src/types/database.ts`: `athletes.instagram_handle`, `gyms.instagram_handle`, and the `normalize_instagram_handle` / `is_valid_instagram_handle` / `set_gym_instagram_handle` functions (hand-merged: the regenerated file from the local stack lacked several existing objects).

**Changed**
- "Who Are You" (boards P-Setup-Who) is First Name, Last Name, Gender, Date of Birth, Weight (lbs) (moved from step 3, same 50-400 check and helper), then an optional Instagram ("@yourhandle", "Optional. Shown on your profile."). Continue now also needs a valid weight and a well-formed or blank handle.
- "Where You Train" (P-Setup-Where) is Home Gym, an optional Gym Instagram ("@gymhandle", "Optional. Tag your gym on shared highlights."; hidden for free agents; read-only when the gym already has a handle and the athlete neither manages it nor is an admin), then City. Picking a gym prefills its stored handle.
- Submit saves the athlete row (including `primary_gym_id`, `current_weight` and the normalized `instagram_handle`) first, then calls `set_gym_instagram_handle` only if the gym handle changed, because a member may only fill their own primary gym's blank handle. A failed or `applied: false` gym call does not block the saved profile; it is reported in the final toast. Edit Profile uses the same steps and saves the same fields. `useSetupData` also loads the athlete's managed gyms and platform role.

### Mobile: P-Home, record in the Elo tile (Sept 30 design review, jits-02vo.1)

JS-only, OTA-eligible (no native dependency, `app.json`, plugin, metro, babel or `eas.json` change). No backend change: the record reads the wins / losses / draws Home already loads from `getDashboardSummary`.

**Added**
- `apps/mobile/lib/athlete/record.ts`: `formatRecord` ("14W · 6L · 1D") and `recordA11yLabel` ("Record: 14 wins, 6 losses, 1 draw"), with `apps/mobile/__tests__/lib/athlete/record.test.ts`.
- `EloTile` (`apps/mobile/components/ui/elo-system/elo-tile.tsx`): `label` is now optional (other tiles keep theirs), and single-value tiles gain an optional `meta` / `metaLabel` mono meta line under the number (14px, tabular, ink-2 to match the board's #9CA3AF) plus `reserveMeta`, a blank placeholder of the same height, hidden from accessibility, that holds the line's slot until `meta` is known.

**Changed**
- Home's hero Elo tile drops the "Current ELO Rating" label and carries the W·L·D record as its meta line. The rating still paints on the first frame; the record joins when the summary lands, into the reserved slot, so the tile does not grow and push the cards below it (no guessed 0-0-0 while loading).
- The Recent Activity empty state keeps its muted "Find a match in the Arena →" link: it is not the removed nudge card, and Recent Activity is outside this slice (triage rows 25-26).

**Removed**
- The separate Record section on Home: `apps/mobile/components/dashboard/stat-overview.tsx` (no other importers).
- The Arena nudge card ("Find a match" offline, "You're live" live) on Home: `apps/mobile/components/dashboard/arena-nudge-card.tsx` (no other importers). The Arena tab is the way to a match.

### Mobile: Mat Board Arena, challenge sheet, single bell and tab badges (spec `specs/arena-live-chip/spec.md`, jits-dq85)

JS-only, OTA-eligible (no native dependency, `app.json`, plugin, metro, babel or `eas.json` change).

**Cross-repo dependency (jr_be `feat/arena-push-routes`):** the jr_be `push` edge function puts the Arena link on a new key, `data.arena_href`, on challenge pushes (`/arena?challenge=<id>` for a received challenge, `/arena` for accepted / declined / cancelled), silences the "Challenge Cancelled" push for a pending challenge cancelled 9 or more minutes after it was sent (the timed lapse withdrawal this OTA adds, plus any late cancel), and drops the late expiry pushes (decision Q2: the `Deno.cron` "Challenge Expiring Soon" push is removed and "Challenge Expired" is suppressed for challenges). `lib/notifications/handlers.ts` reads `data.arena_href` (Arena hrefs only) when `data.route` is absent. **Rollout order: none required.** Older builds ignore `arena_href`, so their challenge-push tap keeps doing nothing (it never stacks a second Arena). Deploy the jr_be `push` function no later than this OTA if possible: until it is live, each timed lapse withdrawal sends the recipient a misleading "cancelled the challenge" push.

**Shared type change (call out in the PR):** `@jits/shared` `NotificationItem` drops `route` and gains `challengeId` / `matchId` (see Changed). Web never read `route` and its service worker ignores `data.route`, so web is unaffected at runtime, but any branch that reads `item.route` stops typechecking after merge.

**Reviewer guide (suggested order):** 1. store and challenge hook (`lib/arena/arena-store.ts`, `use-arena-challenge.ts`, `incoming-challenges.ts`, `use-pending-challenge-recovery.ts`, `use-lobby-presence.ts`); 2. bell (`lib/notifications/*`, `components/notifications/*`); 3. chip (`lib/arena/header-chip-model.ts`, `components/layout/*`); 4. challenge sheet (`components/arena/challenge-prompt-sheet.tsx`); 5. Mat Board (`lib/arena/mat-board.ts`, `components/arena/mat-board.tsx`, `app/(app)/(tabs)/arena/index.tsx`); 6. deep link and tab roots (`lib/arena/use-challenge-deep-link.ts`, `lib/deep-links/tab-root-route.ts`, `lib/notifications/handlers.ts`). Unrelated riders: the practice clock budget and video resume margin test timings, and the Dynamic Type caps in fight-ui.

**Added**
- Mat Board Arena (spec 6, jits-dq85.15): `apps/mobile/components/arena/mat-board.tsx` (sticky 56pt control bar with a segmented `OFFLINE | ● LIVE` switch and `N ON MAT · M IN BAND` / `CONNECTING`; one challenge strip: incoming with OPEN, waiting with `Cancel challenge`, the push offer, and RESULT TO CONFIRM; Closest Match card with the surface's single Signal Red CTA; On The Mat rows sorted by `|ΔELO|` with ROLL / `SENT m:ss` / Rematch tag; Just Rolled text ticker from `get_arena_data.recent_activity` (removed by the owner 2026-10-01, see the invites integration entry); collapsed Off The Mat with no challenge action, F13) and its pure rules in `apps/mobile/lib/arena/mat-board.ts` (`chooseStrip`, `closestCta`, `pickClosest`, `sortByEloGap`, `formatMatCounts`, `formatJustRolled` (since removed), `arenaTabBadge`, `countdownA11yLabel`). Harness labels `Go live`, `Go offline`, `Challenge <name>`, `Cancel challenge`, `Waiting for <name>` are unchanged.
- Challenge push deep link (AC-A8, jits-dq85.11): `apps/mobile/lib/arena/use-challenge-deep-link.ts` reads `?challenge=<id>` on the Arena, clears it on that route, reopens a tucked prompt for it, asks recovery to offer a fresh one first (`requestPendingChallengeResync({ prefer })`), or offers going live while offline; a stale, unknown or dismissed id shows nothing.
- `apps/mobile/lib/deep-links/tab-root-route.ts`: `openHref`, `isTabRootHref` and `AppStackTopTracker` (mounted in `app/(app)/_layout.tsx`). Tab-root hrefs are navigated to in place (or `dismissTo` from a pushed screen) instead of pushed, so a notification or bell tap never mounts a second Arena or tab bar.
- Single app-wide bell (jits-dq85.7, .8): `apps/mobile/components/notifications/bell-bootstrap.tsx` owns the only pending-challenges channel, feed and panel; `apps/mobile/lib/notifications/bell-store.ts` is the store every header bell reads. The badge counts only fresh incoming challenges (10-minute window) plus unseen reels; older pending challenges are listed under Missed and never counted. Fresh challenge rows open `/arena?challenge=<id>`, Missed rows `/arena` (AC-H15).
- Tab bar badges (jits-dq85.9, .16): `EloTabBar` renders a static red count (99+ cap), green dot or hollow ring through a `badges` prop, spoken as the tab's accessibility value; `apps/mobile/components/ui/count-pill.tsx`; `apps/mobile/lib/arena/use-arena-tab-badge.ts` drives the Arena tab (red count for fresh incoming challenges, the larger of the Arena store's count and the bell's fresh count so the two always agree; green dot while live; ring offline with a result to confirm).
- `apps/mobile/lib/arena/fresh-countdown.ts`: the one countdown formatter (`formatCountdown`, `spokenCountdown`, rounding up) and ticker (`useFreshCountdown`, aligned to the countdown's own second boundary, with an `active` flag for unfocused tabs), shared by the chip, the prompt sheet and the Mat Board, so surfaces showing the same challenge read the same `m:ss`.
- `apps/mobile/lib/arena/incoming-challenges.ts` (fresh deadlines on a server-clock-corrected clock), `apps/mobile/lib/arena/go-live-feedback.ts` (go-live / go-offline taps never swallow a failure), `apps/mobile/lib/arena/open-match-to-confirm.ts` (chip CONFIRM and the Arena's ConfirmStrip both `navigate`, so a double tap never stacks two match screens).
- `apps/mobile/lib/match-flow/active-match-store.ts`: the open match as an app-wide store owned by `ArenaBootstrap` (`useMatchToConfirm` for CONFIRM); Home's `useMyActiveMatch` reads it.
- `apps/mobile/lib/supabase/supervise-channel.ts`: `superviseChannel`, the shared rebuild-after-server-close supervisor for the challenge channels and the open-match store, with a `keepRetrying` option: a live athlete's incoming-challenge channel keeps rebuilding every 30s instead of waiting for a foreground that a kept-awake phone never gets.
- `packages/shared/src/utils/challenge-freshness.ts`: `isFreshChallenge`, the one freshness rule for web and mobile (web's `apps/web/lib/arena/challenge-freshness.ts` re-exports it).
- Tests: `__tests__/components/arena/countdown-parity.test.tsx`, `mat-board-labels.test.tsx`, `__tests__/screens/arena.test.tsx` Mat Board cases, `__tests__/lib/arena/{mat-board,fresh-countdown,incoming-challenges,use-arena-tab-badge,use-challenge-deep-link,open-match-to-confirm}.test.ts`, `__tests__/lib/deep-links/tab-root-route.test.tsx`, `__tests__/lib/match-flow/active-match-store.test.tsx`, `__tests__/lib/notifications/notification-items.test.ts`, `__tests__/lib/supabase/supervise-channel.test.ts`, `packages/shared/src/utils/challenge-freshness.test.ts`, `packages/shared/src/api/notification-history.test.ts`; match-loop `tools/match-loop/tests/{label-contract,prompt-guard,idb-query}.test.ts`.

**Changed**
- Incoming challenge sheet (spec 5, jits-dq85.14; `components/arena/challenge-prompt-sheet.tsx`): an `m:ss LEFT` countdown to the 10-minute mark, a 56pt outline Decline (1/3) beside a Signal Red Accept (2/3), a 600ms input guard after it settles, a Later text button that tucks the challenge into the header chip without writing anything (offered only while a focused header chip can bring it back; otherwise, and on pushed screens, a tucked challenge comes straight back up), and `+N more` when several fresh challenges wait.
- Arena store and challenge hook (jits-dq85.1 to .6, .10; `lib/arena/arena-store.ts`, `use-arena-challenge.ts`, `use-lobby-presence.ts`, `use-pending-challenge-recovery.ts`): every fresh pending incoming challenge is tracked with `createdAt` / `expiresAt`; `incomingCount`, `incomingTucked`, `tuckIncoming` / `reopenIncoming`; the prompt auto-clears without a decline at the 10-minute mark, when the challenge leaves pending or when the challenger leaves the lobby; the lobby keeps `current_elo` per presence for `useOnMatCount` / `useInBandCount`; the live switch guard ignores taps while saving and for 2s after; a challenge is never sent to an athlete not in `lobby:online` (F13).
- Decision Q3: a MANUAL go-offline drops a challenge tucked away with Later from the chip without sending a decline; being taken offline by backgrounding keeps it.
- Notification handlers (`lib/notifications/handlers.ts`): a tap whose route is a tab root opens it with `openHref` (never pushed). During a match every tab-root tap is DROPPED, whatever its type (a challenge push's Arena link included); only highlight taps are held until the match exits.
- `@jits/shared` `NotificationItem` drops `route` (it carried the retired `/session/<id>` path, jits-r01i) and gains `challengeId` / `matchId`; each platform maps them to its own screens. `createChallenge` / `getChallengeStatus` return `created_at`; `usePendingChallenges` keeps the list newest first across realtime INSERTs.
- The Arena's bottom padding no longer adds the shared 96pt tab bar allowance (scoped to the Arena).

- Review fix pass (2026-09-28): `superviseChannel` returns a teardown with `resume()`, and going live restarts an incoming-challenge or open-match channel that gave up while offline (a kept-awake live phone never gets the foreground that used to restart it; the open-match channel also keeps rebuilding while live). The bell and the Arena tab badge leave out a challenge dismissed on this device by a manual go-offline (Q3), listing it under Missed with a plain `/arena` route, and judge freshness on the same server-clock-corrected clock as the Arena. The bell host's unregister also clears the fresh incoming count. After a lobby channel loss the Arena keeps the last known On The Mat split and reads `Reconnecting to the mat` instead of `Nobody else on the mat`. A live-flag write failure toasts in the neutral (ink-3) tone, never Signal Red (spec 3), from every path. Home's Arena card drops its LIVE pill (the header chip's dot is the one pulse). My own unanswered challenge's waiting strip (`Cancel challenge`) stays under a tucked incoming strip. The unused `useLobbyElos` is deleted. New spec 14.1 readings and a section 11 follow-up (practice walkthrough on the Mat Board).
- Second review fix pass (2026-09-28): merged `origin/development`; the rewritten challenge sheet's Decline, Accept and Later use `StatePressable` (upstream f3ebe20: a function `style` on a raw `Pressable` renders bare text on device). Recovery and the challenge deep link wait for a known lobby: during a lobby outage the ids from before it are not used to raise a prompt or show the go-live offer. A failed go-offline flag clear is retried in the background (once after 15s, again on the next foreground; a go-live cancels it) and the toast now reads "You're offline here, but we couldn't update your status. We'll retry."; the header popover uses the shared `goOfflineWithFeedback`. During a match only a challenge tap (`/arena?challenge=<id>`) is held; a plain `/arena` status push is dropped so it cannot override the exit destination (`heldHighlight` renamed `heldTap`). Pushed screens' `HeaderLiveDot` is a static dot (the chip's dot stays the only pulse). `formatMatCounts` reads `CONNECTING` when either count is unknown. `arenaActions.goOfflineUnguarded` removed. Layering: the chip's pure model moved to `lib/arena/header-chip-model.ts`, `TabBadge` and `formatBadgeCount` to `lib/navigation/tab-badge.ts`, `useClockTick` to `lib/arena/fresh-countdown.ts`. Spec 14.1 gains the ConfirmStrip suffix, static dot, failed-clear and status-tap readings.

- Third review fix pass (2026-09-28): the Arena tab red count and the Arena now agree (spec 14, "Arena tab red count", PM decision taken to the option that keeps AC-T1): a fresh challenge whose challenger is off the mat shows as a neutral, actionless `AwayStrip` (`<NAME> WANTS TO ROLL · m:ss · +N`, "Not on the mat"), live or offline; offline, other fresh on-mat challenges add to the leading strip's `+N`; a bell-seeded offer never outranks a prompt in hand. The bell's freshness uses the Arena's rule (min(created + 10 min, expires_at), exclusive). The challenger's timed lapse waits 30s more while no server clock sample is known (cold relaunch). A failed manual go-offline asks recovery to read again. `useInBandCount` is null while the viewer's rating is unknown. On the Arena tab the WAITING chip has no action and no "Open Arena" suffix; the ConfirmStrip's Confirm carries a hint that tells it apart from the chip's. The test-only `confirmCopyFor` export is removed. Challenge pushes' Arena link is read from `data.arena_href`.

**Removed**
- From the Arena: `GoLivePlate` prose, `WaitingPlate`, the explainer paragraphs, the static LIVE pill in the Arena header and `RematchHint` prose; `EmptyLobbyPlate`, `NobodyOnlineNote` and `RematchHint` are deleted from `components/arena/arena-plates.tsx` (practice keeps `GoLivePlate` and its plates on purpose).
- The per-header pending-challenge channels (one app-wide channel now).

### Mobile: header status chip on the four tab roots (jits-dq85.12, jits-dq85.13)

JS-only, OTA-eligible.

**Added**
- `apps/mobile/components/layout/header-status-chip.tsx`: `HeaderStatusChip`, the tab-root chip (spec 4.2, 4.3). A pure `describeHeaderChip()` model covers every state: `○ GO LIVE · 12` (one tap goes live), `◌ GOING LIVE` (disabled), `● LIVE · 12` / `● LIVE · JUST YOU` (green, the existing 1400ms pulse, 10% green fill; opens the popover), `● WAITING · ALEX · 8:12` (opens the Arena), `! ALEX · 8:41` for a challenge tucked away with Later and `! 3 WANT TO ROLL` (red border; reopen the sheet), `◌ RECONNECTING` and `○ OFFLINE · RETRY` (never red), and the additive `▪ CONFIRM` segment on the base states (its own button opens the match; it never changes live state). Countdowns tick once a second (text only); the name is the only part that truncates; `maxFontSizeMultiplier` 1.3; a 28pt frame drawn inside a 44pt-tall touch row (no reliance on hitSlop); the whole chip, CONFIRM included, stays within 160pt (CONFIRM shortens to its `▪` marker when the full word would not fit); the countdown clock only ticks while a countdown is drawn on the focused tab; the popover closes whenever the chip leaves the live base state. `BrandHeader`'s wordmark no longer scales with Dynamic Type, so it cannot squeeze the chip. Labels start `Live status:` and never equal the Arena toggle's `Go live` / `Go offline`; the CONFIRM segment is `Confirm result`. testIDs `header-status-chip`, `header-status-chip-confirm`; the chip reports `live` / `offline` as its accessibility value.
- `apps/mobile/components/layout/live-menu-popover.tsx`: the live chip's popover (spec 4.4) with `Open Arena`, `Go offline` (guarded, manual, so a tucked challenge is dropped without a decline) and "Leaving the app takes you offline. Your screen stays on while you're live." Radius 4, no shadow, dismissed by an outside tap.
- `apps/mobile/components/layout/tab-header.tsx`: `TabHeader` (Arena, Profile: caps title at the left) and `TabHeaderActions` (chip then bell), shared with `BrandHeader` (Home, Rankings).
- `apps/mobile/components/layout/header-live-dot.tsx`: `HeaderLiveDot`, the pushed screens' small non-interactive live dot (decision Q1).
- `LiveDot` exported from `components/ui/elo-system/live-pill.tsx`: the single LIVE pulse, now shared by the pill, the chip and the dot.
- `arena-store`: `publishArenaSelfId` / `useArenaSelfId`, published by `<ArenaBootstrap />`, so the chip leaves self out of the lobby count without the auth Provider.
- Tests: `__tests__/components/layout/header-status-chip.test.tsx`, `__tests__/components/layout/headers.test.tsx`; self id cases in `arena-store.test.ts` and `arena-bootstrap.test.tsx`; match-loop `idb-query.test.ts` value matching.

**Changed**
- Arena and Profile use `TabHeader` (title moved to the left); the bell is no longer passed as `rightAction`. `AppHeader` loses its `liveSignal` prop and shows `HeaderLiveDot` instead of a tappable LIVE pill.
- match-loop harness: live detection reads the chip's accessibility value (`{ id: "header-status-chip", value: "live" }`) or the pushed screens' `header-live-dot`; `Query` gains `value`.

**Removed**
- `apps/mobile/components/layout/live-header-signal.tsx` and its test.

### Mobile: build and OTA version stamp (jits-hm43)

OTA-eligible for runtime 0.4.0: the new `expo-application` dep (~7.0.8) is already linked into build 23 (EXApplication 7.0.8 via `expo-notifications`, see `ios/Podfile.lock`).

**Added**
- A small mono stamp ("v0.4.0 (23) · OTA 9287a1e5", or "· Embedded" when running the bundle shipped with the build) under the "ELO RATED Beta" footer on Profile and at the bottom of the login screen. New `apps/mobile/lib/updates/app-version.ts`, `apps/mobile/components/layout/app-version-label.tsx`.

### Video analysis: "no match detected" outcome (jr_be-0qf)

JS-only, OTA-eligible. Needs jr_be migration `20260929012000_no_match_detected.sql` (and the matching edge functions) on the target backend to produce `match_detected = false`; against an older backend every new key reads as unknown (`null`) and nothing changes on screen.

**Added**
- `packages/shared/src/utils/match-detection.ts`: `toMatchDetected` (only a JSON boolean counts; anything else is `null` = unknown), `toNoMatchReason` (trimmed, capped at 500, only for an explicit `false`), `isNoMatch`, and the shared `NO_MATCH_COPY` used by web and mobile.
- Highlight progress: `HighlightPhase` gains `no_match` (previously an unknown phase that degraded to `unavailable`); `HighlightProgress` gains `matchDetected` and `noMatchReason`. `packages/shared/src/api/highlights.ts`.
- Error hint `highlight_no_match` maps to `HIGHLIGHT_NO_MATCH` ("No match was detected in this video, so there's no highlight reel."), including in the mobile highlight error copy. The UI never offers clip or regenerate for a no-match video; this is the safety net. `packages/shared/src/api/errors.ts`, `apps/mobile/lib/highlight/highlight-copy.ts`.
- `getVideoAnalysis` returns `match_detected`, `no_match_reason` and `recommendations` (plain text, from `suggestion` or `text`). For an explicit no-match it always returns empty positions, scoring moments and technique tags. `packages/shared/src/api/film-room.ts`.
- `useVideoProgress` data carries `match_detected` and `no_match_reason` (the table fallback, used only against a backend without the RPC, reports `null`). `packages/shared/src/hooks/use-video-progress.ts`.
- Mobile "Your highlight" card: a neutral `no_match` note ("No match was detected in this video, so there's no highlight reel.") with no buttons, shown even while the kill switch is off. `disabled` and `unavailable` still render nothing, and nothing is signed or marked seen. The highlight viewer shows the same copy for `no_match`. `apps/mobile/components/match-detail/highlight/highlight-card.tsx`, `apps/mobile/components/highlight-viewer/viewer-progress-state.tsx`.
- Film Room match page: when the analysis says no match, AI BREAKDOWN shows "We didn't see a match in this video" with the model's reason (plain text, with a fallback sentence when there is none) and any filming tips, in place of the summary and tier. Key moments and technique tags are hidden. Neutral colours in both themes and no retry. New `apps/mobile/components/match-detail/no-match-breakdown.tsx`; `apps/mobile/components/match-detail/ai-breakdown.tsx`, `apps/mobile/lib/match-detail/use-match-film.ts`.
- Player (`apps/mobile/app/(app)/video/[id].tsx`): for a no-match video a "No match detected in this video" note replaces the moment caption, and there are no key-moment markers or chips (the film still plays).
- Web `VideoAnalysisViewer` (session match recorded step): the same no-match state replaces the Summary, Timeline, Techniques and Tips tabs. The Tips tab now also reads the merged analysis's `suggestion` field (it only read `text` before, so merged tips rendered blank): a non-empty string `suggestion` wins, then `text`; non-string, blank and malformed tips are dropped. `apps/web/components/domain/video-analysis-viewer.tsx`.
- Admin > No-match videos (mobile, read-only): recent videos whose analysis found no match, with the attached match's type, status and result, the uploader, each competitor's outcome and ELO change, and the reason. It is a review aid for spotting fabricated results and changes nothing. It reads the append-only verdict history (jr_be 405e1d4), so a re-upload cannot hide an earlier verdict: a "Re-uploaded since" (or "Video deleted since") chip when `superseded`; the video's verdict now ("now: match found" / "now: no match" / "now: unknown" from `current_match_detected`) whenever the video still exists and was re-uploaded or its current verdict is not this no-match; "N of M verdicts: no match" from `no_match_count` / `verdict_count`; and rows whose `video_id` or `uploaded_by` is null (keyed by the BIGINT `verdict_id`). Every history field is optional, so an older backend renders the plain row. The raw rows are typed by the generated `Returns` columns, so a backend rename fails the typecheck. A backend without the RPC shows "This needs the latest backend." instead of PostgREST's text (new `RPC_MISSING` domain code), and an unknown error shows a generic retry line, never the raw message. Shared `adminListNoMatchVideos` in `packages/shared/src/api/queries.ts`; new `apps/mobile/app/(app)/settings/admin/no-match.tsx`, `apps/mobile/components/admin/no-match-video-row.tsx`, `apps/mobile/lib/admin/use-admin-no-match-videos.ts`; link in `apps/mobile/app/(app)/settings/admin.tsx`.

**Changed**
- `packages/shared/src/types/database.ts` regenerated from a local stack with every jr_be migration through `20260929012000` as committed in jr_be `405e1d4` (adds `match_videos.match_detected`, `video_analyses` / `video_chunk_analyses` `match_detected` + `no_match_reason`, the `match_video_match_verdicts` history table, `admin_list_no_match_videos` with its verdict-history columns, and the orphan-sweep and `app_setting` objects that had not been picked up yet). The `mark_practice_match` hand fix (`practice_match_completed_at: string | null`) is kept.

**Unchanged (by design)**
- The post-match "Your highlight is being made" note (`SummaryHighlightNote`) is shown before the video is analysed, so the verdict is not known yet. A no-match video then shows the `no_match` note on its card.
- The Film Room library grid: `get_my_match_library` does not carry the verdict, so posters show no no-match badge.

### Mobile: match-flow buttons lost their fill and border on device

JS-only, OTA-eligible.

**Fixed**
- Every `Pressable` whose `style` was a function of the pressed state rendered with NO style on device: NativeWind v4's css-interop wraps RN `Pressable` and merges `style` as inline rules, and a function is spread into an empty object, so the fill, border, height and padding were all dropped (light and dark theme alike). Visible in production (OTA from `26b7aaf`) as a bare-text RECORD RESULT on the result step and bare-text WATCH FILM / BACK TO ARENA / REMATCH / SHARE on the verdict. Affected: `FightButton` (every match-flow button: face-off, confirm, result, waiting, verdict), the result step's winner cards, the face-off cancel, the live screen's HUD tag / Pause / no-video buttons, and the Arena challenge prompt's accept and decline. Introduced with `FightButton` in `86d5acd` (match-flow redesign) the live broadcast buttons in `35d87d0` and the challenge prompt buttons in `46e3e8c`. Jest never saw it because css-interop skips registering its component wrappers when `NODE_ENV` is `test`.
- New `apps/mobile/components/ui/state-pressable.tsx` (`StatePressable`) tracks the pressed state itself and hands `Pressable` a resolved style; the seven call sites use it. Regression suite `apps/mobile/__tests__/components/ui/state-pressable-interop.test.tsx` registers the interop wrappers, renders under the real `ThemeProvider` in the light theme, asserts the resolved host styles, and fails on any new raw `<Pressable style={(...) => ...}>`.

### Mobile: no highlight note on a disputed verdict

JS-only, OTA-eligible.

**Changed**
- The verdict step no longer shows the post-match "Your highlight is being made" note when the result is disputed, whether the match was already disputed on arrival or the opponent disputes while the verdict is on screen. It reuses the step's existing `disputed` value (`matchStatus === "disputed"` or a live `match_disputed` from the opponent); no new fetching or state. `apps/mobile/components/match-flow/verdict/verdict-step.tsx`.

### Mobile: in-app OTA update control (jits-5i2w)

JS-only, OTA-eligible for runtime 0.4.0 (build 23 and later; OTAs from `main` now target 0.4.0 only).

**Added**
- Once an OTA update has downloaded, a soft dismissible banner ("App updated. Restart for the latest experience.") offers a Restart; a critical update instead shows a full-screen blocking Restart modal (optional per-publish notice copy). Both are deferred while in an Arena match, and the banner steps aside while the Arena challenge prompt sheet is up; a throttled update check also runs on foreground. The modal re-presents itself until iOS confirms it is on screen (a Modal presented while another view controller is up is otherwise silently dropped) and shows restart failures inline. New `apps/mobile/lib/updates/update-policy.ts`, `apps/mobile/lib/updates/use-ota-update.ts`, `apps/mobile/lib/updates/use-modal-present-watchdog.ts`, `apps/mobile/components/updates/update-banner.tsx`, `apps/mobile/components/updates/critical-update-modal.tsx`, `apps/mobile/components/updates/ota-update-bootstrap.tsx`.
- Criticality counter `apps/mobile/update-critical-index.json` (a downloaded update with a strictly greater index than the running bundle is critical) and its bump script `apps/mobile/scripts/bump-update-critical-index.js` (`npm run ota:critical -w @jits/mobile`).

**Changed**
- The restart banner is now a high-contrast inverted bar ("UPDATE READY" label, larger copy, solid RESTART, 44pt dismiss target) after production feedback that it got lost; header row in `apps/mobile/components/updates/update-banner-header.tsx` (jits-5i2w.6).
- `apps/mobile/app.config.js`: adds only `extra.updateCriticalIndex` (from the counter file) and `extra.updateNotice` (from env `UPDATE_NOTICE`); no native field changes.
- `apps/mobile/app/_layout.tsx`: mounts `OtaUpdateBootstrap` once at the root so signed-out users also get critical updates.
- `ship-mobile` / `testflight-release` skills: `ship-mobile` asks whether an OTA is critical (default no), bumps and commits the counter before publishing only when it is, and supports an inline `UPDATE_NOTICE`; `testflight-release` never bumps the counter or sets `UPDATE_NOTICE` for builds.

### Highlight Reels: integrated with the match-flow redesign and Film Room

JS-only, OTA-eligible.

**Changed**
- The post-match highlight note (`components/match-flow/steps/summary-highlight-note.tsx`) moved from the retired `SummaryStep` into the verdict (`components/match-flow/verdict/verdict-step.tsx`), under the upload card; it still shows only when THIS phone's clip landed or is still uploading (or the recorder is stopping) and `highlight_clips_enabled` is on. Its tests moved to `__tests__/components/match-flow/verdict-step.test.tsx`.
- Match page: the "Your highlight" cards now sit inside the Film Room match page, under the film angles (Watch rows) and above the opponent row; pull-to-refresh still re-reads the match and the highlight cards.
- Profile: the Highlights row sits between Recent Matches and the Film Room preview (which replaced Past Match Videos); pull-to-refresh and refocus reload the profile, the Film Room preview and the highlights.
- The highlight viewer pins itself dark with `ForceDarkTheme` (as the match video player does) and sets a light status bar, so it stays correct in the light app theme.
- The viewer's two sheets (pre-share `components/highlight-viewer/pre-share-sheet.tsx`, Improve `components/match-detail/highlight/highlight-feedback-sheet.tsx`) re-enter the scheme they were opened under: gorhom portals sheet content to the root provider, outside the viewer's `ForceDarkTheme`, so the content fell back to the light theme on a forced-dark sheet background. New `apps/mobile/lib/theme/use-sheet-scheme-scope.tsx` wraps the portalled content in `ForceDarkTheme` (new `fill={false}`, content-sized) only when the opener is forced dark; on match detail the sheet still follows the app theme.

**Fixed**
- A highlight push tap held during a match is dropped (not pushed) when the match exits to the verdict's Rematch auto-send (`?rematch=<id>&send=1`): pushing the viewer blurred the Arena, whose blur cleared the rematch pin and silently cancelled the send. The reel stays reachable from the bell, the Home card and the notification list. `exitMatchTo` now records its target (`takeRecentMatchExitHref`, read once, 5 s window) for `lib/notifications/handlers.ts`.
- `packages/shared/src/types/database.ts` regenerated from a local stack with every jr_be migration through `20260929000000` (the match-flow `20260927*` set and the highlight `20260928*` / `20260929*` set); `mark_practice_match`'s nullable `practice_match_completed_at` hand correction is kept.
- `MATCH_VIDEO_BUCKET` is defined once in `packages/shared/src/api/poster-signing.ts` and re-exported from `queries.ts`.

### Highlight Reels: simulator fixes on the player (iOS 26.3 run)

JS-only, OTA-eligible (no native change: the fixes drive existing expo-video 3.0.16 props and events).

**Fixed**
- Fullscreen trap (blocker): the inline player runs with `nativeControls={false}`, and expo-video 3.0.16 maps that straight onto the AVPlayerViewController that goes fullscreen (`showsPlaybackControls`), so fullscreen had no Done button and no way out. New `apps/mobile/lib/highlight/use-fullscreen-controls.ts`: the fullscreen button turns `nativeControls` on, waits for that commit (one animation frame), then calls `enterFullscreen()`; `onFullscreenEnter` also forces the controls on (any other path into fullscreen) and `onFullscreenExit` / a failed enter turns them off again. The viewer, which has no fullscreen button, passes `fullscreenOptions.enable = false`.
- Black frame at rest: a paused, never-played AVPlayer reaches `readyToPlay` without rendering a frame, and the poster was removed on `readyToPlay`. The poster now hides on `onFirstFrameRender` for the settled current version, or on `readyToPlay` only once playback of that version has started (`playingChange`). The poster moved to `components/match-detail/highlight/highlight-poster.tsx`.
- The viewer follows the reel's progress instead of a one-shot detail read: it renders through the shared progress hook (realtime + 15 s polling while the reel is moving, re-read on focus and foreground), shows a calm state while there is no live version ("Your reel is being made. It will play here as soon as it's ready.", replaced, failed, none, paused; `components/highlight-viewer/viewer-progress-state.tsx`), and swaps a new live version into the same player when it lands. Seen / `viewer_opened` fire only for a version actually on screen.
- Viewer states: `unavailable` reads "No highlight for this video." (the "replaced" copy is only for `invalidated`); a failed first progress read shows "We couldn't play this reel right now." with Try again (refresh) instead of an endless skeleton (`useMyHighlight` now exposes `progressError`); a live version that goes away or changes closes the pre-share sheet and resets the share flow, so it cannot pop back open and the next Share starts for the new version.
- The poster stays over the player at rest until playback of that version has actually started (and a frame is up), in the card and the viewer: `onFirstFrameRender` alone no longer lifts it while paused.
- Hardening: if `onFullscreenEnter` has not arrived 1500 ms after `enterFullscreen()` (iOS resolves it before presenting; a silently refused presentation would leave AVKit chrome on the inline card), the controls go back off. The player seeds its ready state from `player.status` when it subscribes, so a `readyToPlay` that fired first is not missed. `jest.setup.js` resets the fake VideoView's test hooks between tests.
- The failed card's "Try again" is a secondary (outline) button, so match detail keeps one Signal Red CTA (the match video's Watch).
- Numbers inside labels ("Regenerate (N left)", "Making version N…", "all N versions") render in mono tabular-nums spans (`components/match-detail/highlight/mono-numbers.tsx`).

### Highlight Reels phase 2: integration review fixes (jits-s6mi.3/.4/.12/.13/.14)

JS-only, still tier-1 OTA-eligible (no dependency, `app.json`, plugin, metro, babel or `eas.json` change; the synchronous `getLastNotificationResponse` is in the installed expo-notifications 0.32.17).

**Fixed (share path)**
- `apps/mobile/__tests__/modules/highlight-share-guard.test.ts`: the guard now catches share-package specifiers in any quote or form (static, `require`, `import()`, subpaths such as `expo-media-library/next`), spaced `shareAsync (` calls, the `instagram://`, `instagram-reels://`, `instagram-stories://` schemes and direct native-module names (`ExpoSharing`, `ExpoMediaLibrary`, `ExpoClipboard`, `InstagramReels`) outside `lib/highlight-share/`; the viewer files may not re-export the share module and only the route may import `components/highlight-viewer/` (the screen). Negative fixtures prove each bypass is caught.
- `useHighlightShare` exposes `activePath`, the effective path (`share_sheet` after a duration reroute, a Reels fall-through or the athlete's fallback; a server duration of 0 counts as unknown). The viewer derives the Share / Open Instagram labels and the iOS caption rule from it, and shows the caption once the flow is done, so the caption is no longer lost on a fallback.
- `handoff()` and `saveToPhotos()` re-ask `prepare_highlight_share` before using a cached file (the kill switch holds on every action) and fetch a newer live version first. `highlight_not_ready` / `highlight_not_found` are non-retryable with accurate copy (`SHARE_COPY.notReady` / `notFound`; `SaveOutcome` `not_ready`).
- `lib/highlight-share/download.ts`: progress-aware timeout (30 s without new bytes, 180 s cap) instead of a flat 60 s; the abandoned download promise is caught after a cancel; a cached file older than 23 h is re-downloaded (the sweep deletes at 24 h); a caller that joined an in-flight download is marked `joined`.
- Telemetry: a joined download does not re-log `download_ok` / `download_failed`; `share_tapped` carries `retry: true` on a Try again in the same sheet session; the press-and-hold `caption_copied` is logged at most once per session. Home card, dismiss and Profile tile events carry the device keys through `apps/mobile/lib/highlight/highlight-event.ts` (shared with the share module's `track`).
- `packages/shared/src/utils/highlight-caption.ts` (`sanitiseCaptionText`): names and technique lose leading `@` / `#`, URL-like tokens, control, bidi and zero-width characters; whitespace is collapsed; the ellipsis cut never splits a surrogate pair.
- The match-detail "Open reel" link and its seen marking follow `useHighlightFlags().clipsEnabled` (fail closed when the phase-2 RPCs are missing).
- iOS Reels: `handing_off` falls back to `done` after 8 s if the app never left the foreground; the "already back" branch is tested. The download progress bar is an accessible `progressbar`.

**Fixed (discovery)**
- A highlight push tapped during a live match is held while any match screen is mounted and routed when the athlete leaves (`isInArenaMatch` / `subscribeArenaMatch` in `lib/arena/arena-store.ts`); the foreground banner for `highlight_ready` is suppressed while in a match. Cold start with the accepter rejoin already in the match waits for the exit too.
- Sign-out resets notification routing (`resetNotificationRouterReady`, dropping any held tap) and deletes this device's push registration while the session can still write it (`removePushDeviceByToken` in `@jits/shared/api/mutations`, `unregisterPushDeviceOnSignOut`, bounded to 2 s), so the previous athlete's pushes no longer reach the next account on a shared device.
- `apps/mobile/lib/highlight/highlight-store.ts`: the four bells and the Home card share one deduped, 2 s-throttled `get_my_highlights` read per query; a reel marked seen (viewer, match detail) or dismissed re-reads the bell and the Home card at once; Home's pull-to-refresh refreshes the bell; foreground refetches ignore iOS `inactive` -> `active`. The Home card re-signs a poster older than 50 minutes.
- The viewer shows a calm "Highlights are paused right now." with no playback when `detail.clipsEnabled` is false. This is a deliberate, narrow extension of spec 015 section 16.14 assumption 4 (an already-open viewer and the match-detail card keep playing existing reels while clips are off): only a viewer OPENED while clips are off is paused, because it is reached from discovery surfaces that clips-off hides; an already-open viewer and the match-detail card still play.
- The cold-start read uses the synchronous `getLastNotificationResponse` / `clearLastNotificationResponse` when available.

**Fixed (final review round)**
- Share guard: `showShareActionSheetWithOptions` and `StorageAccessFramework` are forbidden outside `lib/highlight-share/`; every `Share.share` url must come from `buildShareUrl` (inline or a variable assigned from it), and `share` may not be destructured, indexed or aliased off `Share`. Fixtures for each.
- Last follow-up: the guard forbids renaming React Native's `Share` (`Share as X`, `= RN.Share`, destructuring it from a namespace) and requires every `Share.share(...)` argument to be an object literal without a spread; an involuntary sign-out also clears the downloaded-reel cache; captions drop only explicit links (a scheme or `www.`) and turn the dots of any other domain-looking word into spaces ("Ana.Souza" -> "Ana Souza", "evil.com" -> "evil com").
- Caption sanitising judges each token by its core: surrounding quotes, brackets and sentence punctuation are split off first ("evil.com.", "(evil.com)", "onlyfans.com,", "\"@handle\""); any 2+ letter TLD and full-width dots ("evil。com") read as links. "Arm triangle" and "J. Reyes" are untouched.
- Download: the 30 s stall timer starts with the first progress callback; before one fires only the 180 s cap applies.
- Bell: a sequence guard so only the newest highlight read writes. Sign-out takes the arena offline and unregisters push concurrently before resetting routing; an involuntary sign-out (auth `SIGNED_OUT`) also resets notification routing and the highlight store; a push registration that started before a sign-out no longer stores its token after it (sign-out generation). Held highlight taps flush on the next tick after the match exit, so a match mounted in the same tick re-holds them.

### Mobile: highlight share module + replacement guard (jits-s6mi.3, Highlight Reels phase 2 F5)

JS-only, OTA-eligible (tier 1): uses only native modules already in builds 22 and 23 (an OTA of this branch targets runtime 0.4.0, so only build 23 and later receive it): InstagramReels, ExpoSharing, ExpoMediaLibrary, legacy expo-file-system. No dependency, `app.json`, plugin, metro, babel or `eas.json` change; `expo-clipboard` is NOT added (its native module is probed directly, so the same JS lights up the Copy button on the tier-2 build).

**Added**
- `apps/mobile/lib/highlight-share/` (the ONLY app code that may touch the Reels module, expo-sharing, expo-media-library or a clipboard module): `capabilities.ts` (`getShareCapabilities()`: reels = module + App ID + iOS `canOpenURL("instagram-reels://share")`, share sheet, Photos, clipboard, plus `reelsModule` / `instagramDetected` for diagnostics), `native-modules.ts` (every native package required lazily behind `requireOptionalNativeModule`, so a binary without it degrades instead of throwing), `download.ts` (`downloadReel` to `cacheDirectory/highlight-share/<fileName>` via a `.part` file, reuse of a complete cached file, 60 s timeout, non-2xx/timeout/throw delete the partial file, one in-flight download per file; `sweepShareCache` (> 24 h) and `clearShareCache`; nothing is deleted right after a handoff), `reels.ts` (3-60 s window, handoff), `share-sheet.ts`, `save-photos.ts` (write-only permission), `clipboard.ts`, `share-copy.ts` (spec 16.6.3 copy), `telemetry.ts` (`track`, adds platform / OS / app / runtime version), `use-highlight-share.ts` and `index.ts`.
- `useHighlightShare({ highlightId, shareEnabled, durationS, captionContext, source })`: with `shareEnabled` false every action is a no-op (no native call, no network, no telemetry); `start()` always calls `prepare_highlight_share` first (kill switch -> `failed` / `disabled`, no download) then signs for 300 s and downloads; the spec 16.6.1 Reels failure table (fall through, message + share-sheet fallback, Try again, delete + re-download + retry once); iOS Reels moves to `returned` (and logs `returned_from_instagram` with `elapsed_ms`) when the app is active again after a background trip; Save to Photos independent of the share path; every share-flow step logged fire-and-forget with `source`. The hook shows no toasts: `handoff` returns `{ ok, path, oversize }`, `saveToPhotos` a `SaveOutcome`, `copyCaption` a boolean, and `ShareError` carries `code` and `retryable` for the UI.
- Admin > Feature flags: a "Highlight share diagnostics" row (Reels module, App ID, Instagram, Share sheet, Photos, Clipboard).
- Tests: `apps/mobile/__tests__/lib/highlight-share/` (`use-highlight-share.test.ts` incl. the behavioural gate, `capabilities.test.ts`, `download.test.ts`), `apps/mobile/__tests__/screens/admin-flags-diagnostics.test.tsx`, and a sign-out case in `__tests__/lib/auth/athlete-load-retry.test.tsx`.

**Changed**
- Sign-out (`apps/mobile/lib/auth/auth-context.tsx`) clears the share cache (fire and forget).
- `apps/mobile/__tests__/modules/instagram-reels-contract.test.ts`: its first block ("no outbound footage affordance is reachable") is replaced by the new `apps/mobile/__tests__/modules/highlight-share-guard.test.ts` (single allowed importer, who may import the share module and which names, no native re-export from its barrel, `Share.share` unchanged, vacuity guards). The module's own-surface checks ("ships no UI", "not re-exported from any barrel") and every native-contract suite stay.
- `apps/mobile/modules/instagram-reels/index.ts` docblock names `lib/highlight-share/` as its only caller and the flag as the gate (no code change).

### Mobile: Facebook App ID plumbing (jits-r71z, Highlight Reels phase 2 F9)

Config only, OTA-eligible: `extra` is carried in the update manifest; no plugin, dependency or native change.

**Added**
- `EXPO_PUBLIC_FACEBOOK_APP_ID` -> `apps/mobile/app.config.js` `extra.FACEBOOK_APP_ID` -> `env.facebookAppId: string | null` in `apps/mobile/lib/env.ts` (extra first, then `process.env`, trimmed, blank is null). Optional: NOT in `REQUIRED_ENV`, so a build without it neither throws nor warns; without it the Reels path is not offered and sharing uses the system share sheet. Documented in `apps/mobile/.env.example` (pointer to `docs/meta-app-setup.md`). Tests in `apps/mobile/__tests__/lib/env.test.ts` (extra, env fallback, absent/blank, `app.config.js` with the variable unset and on an EAS build).

### Shared: Highlight Reels phase 2 share-funnel layer (jits-s6mi.12)

Coded against jr_be spec 015 section 16.3 / 16.5. The six RPCs are called through the generated `database.ts` (regenerated with B9 applied); the JSONB return shapes are narrowed by `Raw*` types in `highlight-share.ts`.

**Added**
- `@jits/shared/api/highlight-share` (new `packages/shared/src/api/highlight-share.ts`, also in the `./api` barrel): `getHighlightFlags`, `getMyHighlights`, `getHighlightDetail`, `markHighlightSeen`, `prepareHighlightShare` (the server-side kill-switch check), `signHighlightDownload` (`match-videos`, 300 s, 404 -> `VIDEO_FILE_MISSING`) and `logHighlightShareEvent` (fire-and-forget, never rejects), with the `HighlightFlags` / `MyHighlightItem` / `MyHighlights` / `HighlightCaptionContext` / `HighlightDetail` / `HighlightShareSource` types. All return `Result<T>`; `getHighlightFlags` fails closed.
- `MyHighlightItem.origin` (`auto` | `regen` | `retry` | null, from the additive `origin` key of each `get_my_highlights` item; unknown or missing -> null) and `readyOriginOf`.
- `packages/shared/src/types/database.ts` regenerated with jr_be B9 applied (the six share-funnel RPCs and the two ledger/event tables).
- `buildHighlightCaption` / `buildCollabTip` (new `packages/shared/src/utils/highlight-caption.ts`): the spec 16.5 caption template (display names only, no handles or URLs, <= 400 characters).
- `HIGHLIGHT_SHARE_STEPS`, `HIGHLIGHT_SHARE_SOURCES`, `HIGHLIGHT_DOWNLOAD_URL_TTL_S` and the event-detail key documentation in `packages/shared/src/constants/highlights.ts`.
- Error codes `HIGHLIGHT_SHARE_DISABLED` ("Sharing is turned off right now.") and `HIGHLIGHT_EVENT_REJECTED` (never shown) for hints `highlight_share_disabled`, `highlight_bad_event`, `highlight_event_limit`.

### Mobile: full-screen highlight viewer + pre-share sheet, Profile Highlights row (jits-s6mi.4, jits-s6mi.14, Highlight Reels Alpha phase 2 F6 + F8)

JS-only, tier-1 OTA-eligible (no dependency, `app.json`, plugin, metro, babel or `eas.json` change). Built on the F4 wrappers and the F5 `useHighlightShare` hook (spec 015 sections 16.5 and 16.6.1).

**Added**
- Route `apps/mobile/app/(app)/highlight/[id].tsx` (`?source=push|bell|home|profile|match_detail|summary`, unknown -> `match_detail`), registered as a header-less `Stack.Screen` after `video/[id]` in `app/(app)/_layout.tsx`.
- Viewer (`apps/mobile/components/highlight-viewer/`: `viewer-screen.tsx`, `viewer-ready.tsx`, `viewer-header.tsx`, `viewer-frame.tsx`, `viewer-meta.tsx`, `viewer-actions.tsx`, `viewer-button.tsx`, `viewer-states.tsx`, `viewer-improve-sheet.tsx`, `viewer-copy.ts`, `use-viewer-opened.ts`, `use-viewer-share.ts`): a dark 9:16 video surface in both themes playing the LIVE version through the phase-1 `useMyHighlight` + `HighlightPlayer` (same on-demand re-signing; a new version swaps in place), mono "{n}s · Version {v}", the regenerating banner, Close (back, or Home with no back stack). The one Signal Red CTA is "Share to Instagram" (Reels path) / "Share reel" (share sheet), with outline "Save to Photos" (spinner + "Saving…", inline Settings copy on a denied permission) and "Improve this reel" (the phase-1 feedback sheet, disabled while regenerating). Share and Save are absent when `share_enabled` is false or the build lacks the path. States: poster-frame loading, "That highlight no longer exists." + Back, no live version ("Your match video was replaced…"), clips paused, a generic error with Try again, cannot-play with Try again. On open it marks the version seen and logs `viewer_opened` (+ `notification_opened` for `source=push`) once per version, and sweeps the share cache once.
- Pre-share sheet (`pre-share-sheet.tsx`, `share-sheet-body.tsx`, `caption-card.tsx`, `collab-tip.tsx`, `share-progress.tsx`, `share-returned.tsx`, `share-failed.tsx`): opening calls `start()` (the hook logs `share_tapped` and every other share step; the viewer logs only `viewer_opened`, `notification_opened` and `improve_tapped` via `track`); "Preparing your reel… {pct}%" with a determinate bar, the suggested caption (selectable; "Copy caption" when the clipboard module exists, else the press-and-hold helper) or, on iOS Reels, the Allow Paste note instead; the collaborator tip; one red "Open Instagram" / "Share" disabled until the download is ready; the iOS "Back from Instagram?" state (red "Copy caption", "Open Instagram again", "Done"); failures with the hook's copy, "Try again" only when the error is `retryable` and "Use the share sheet" when it `canFallBack`; a long press on the caption calls `copyCaption()` (press-and-hold). The viewer owns every toast: "Caption copied", the Reels oversize advisory (`REELS_OVERSIZE_WARNING`, re-exported by `lib/highlight-share`) and the Save to Photos outcome ("Saved to Photos", save failed, share disabled; permission denied is inline). Share copy comes from `SHARE_COPY`; `viewer-copy.ts` keeps only the four viewer-only strings. Closing resets the flow.
- Profile "Highlights" row (`apps/mobile/components/profile/highlights-row.tsx`, `highlight-tile.tsx`) between Recent Matches and Past Match Videos: up to 10 own reels as 96 pt 9:16 poster tiles (NEW tag while unseen, mono duration), edge-to-edge horizontal scroll with a 16 pt gutter, tap -> viewer with `source=profile` + `profile_row_tapped`; hidden when empty or clips are off; reloads with the profile's pull-to-refresh / refocus.
- Hooks in `apps/mobile/lib/highlight/`: `use-highlight-detail.ts`, `use-my-highlights.ts` (posters signed best effort, fail-closed flag); `parseHighlightSource` joins `highlightHref` in `discovery.ts`. The viewer marks seen through `use-mark-highlight-seen.ts` (shared with the match-detail card). The Profile row logs `profile_row_tapped` through `logHighlightShareEvent`.

**Changed**
- `HighlightPlayer` takes optional `frameStyle` and `showFullscreenButton` (defaults unchanged); `lib/theme/theme-provider.tsx` exports `darkVarsStyle`; `@jits/shared` export map gains `./api/highlight-share` (identical to F4's entry).

### Mobile: Highlight Reels discovery surfaces (jits-s6mi.13, phase 2 F7)

JS-only, OTA-eligible (no dependency, `app.json`, plugin, metro, babel or `eas.json` change). Built on the F4 wrappers (jr_be spec 015 section 16.5). Every surface follows `highlight_clips_enabled` and navigates to the viewer route `/highlight/<id>?source=...` (F6).

**Added**
- Home "Your new highlight" card after the Resume card: the latest unseen ready reel (small 9:16 poster, "vs {opponent} · {n}s" with the duration in mono, secondary "Watch", dismiss). No Signal Red CTA. Poster/Watch open the viewer with `source=home` and log `home_card_tapped`; dismiss marks the version seen and logs `home_card_dismissed`. Re-read on focus, foreground, match exit and pull to refresh. New `apps/mobile/components/dashboard/new-highlight-card.tsx`, `apps/mobile/lib/highlight/use-new-highlight.ts`.
- Bell: ready-reel rows ("Your new version is ready" only when the live version's ledger `origin` is `regen`, else "Your highlight is ready"; `MyHighlightItem.origin`, unknown -> null, Clapperboard icon, unread dot) merged newest first from `getMyHighlights({ limit: 10 })` (only reels with a ready notification). Only these rows are tappable (close the panel, open the viewer with `source=bell`); the badge is pending challenges + unseen reels. The row type is mobile-only (`apps/mobile/lib/notifications/notification-items.ts`); the shared `NotificationItemType` and web are untouched.
- Push taps: a `highlight_ready` push opens `/highlight/<id>?source=push` (built from `data.id` when `route` is absent). A tap that launched the app is read once with `getLastNotificationResponseAsync()` after Home mounts; taps are routed at most once per notification identifier and held until Home is up, so a cold start never navigates twice or under the auth redirect (`apps/mobile/lib/notifications/handlers.ts`).
- Match-flow summary note "Your highlight is being made, we'll let you know." when a video was recorded (or is uploading) and clips are on; fail-closed flag read (`apps/mobile/components/match-flow/steps/summary-highlight-note.tsx`, `apps/mobile/lib/highlight/use-highlight-flags.ts`).
- Match-detail ready card: an "Open reel" text link to the viewer (`source=match_detail`) and `markHighlightSeen` once per live version (`apps/mobile/components/match-detail/highlight/highlight-open-reel-link.tsx`, `apps/mobile/lib/highlight/use-mark-highlight-seen.ts`).
- Discovery copy and the viewer href in `apps/mobile/lib/highlight/discovery.ts`; tests prove `/highlight/<id>` passes `resolveSystemPath` unchanged.

### Web: public Terms and Privacy pages (jits-s6mi.7, phase 2 F10)

**Added**
- `/terms` and `/privacy` (`apps/web/app/(legal)/`), static server pages rendering the repo-root `TERMS.md` and `PRIVACY_POLICY.md`, both public (signed-out visitors, store reviewers, Meta's Live-mode check). The Markdown is bundled into `apps/web/lib/legal/documents.generated.ts` by `apps/web/scripts/sync-legal-docs.mjs` (a test fails while it is stale) and rendered by a small reader (`apps/web/lib/legal/markdown.ts`, `apps/web/components/legal/legal-document.tsx`). The four owner placeholders stay visibly marked as amber "TBD"; nothing was filled in, so Meta Live mode should not be requested until the owner supplies them.

**Changed**
- The proxy's public-path list moved to `apps/web/lib/supabase/public-paths.ts` (with tests) and gained `/terms` and `/privacy`.

### Mobile: "Your highlight" card, player and feedback sheet (jits-s6mi.10, Highlight Reels Alpha)

JS-only, OTA-eligible for runtime 0.4.0 (build 23 and later; expo-video is already embedded; no dependency, `app.json`, plugin, metro, babel or `eas.json` change). Needs jr_be B1 + B6 deployed to show anything: until `get_highlight_progress` answers, the card renders nothing.

**Added**
- Match detail shows the athlete's OWN highlight reel for each match video, after the video section (`apps/mobile/components/match-detail/highlight/`: `highlight-section.tsx`, `highlight-card.tsx`, `highlight-states.tsx`, `highlight-progress-steps.tsx`, `highlight-reel.tsx`, `highlight-reel-notes.tsx`, `highlight-player.tsx`, `highlight-frame.ts`, `highlight-feedback-row.tsx`, `highlight-thumbs.tsx`, `highlight-feedback-sheet.tsx`, `highlight-feedback-form.tsx`, `highlight-feedback-text.tsx`, `highlight-form-actions.tsx`, `highlight-regenerate-button.tsx`, `highlight-sheet-background.tsx`, `highlight-fullscreen-button.tsx`). Every phase from jr_be spec 015 section 10: waiting, generating (two honest steps), ready (9:16 expo-video player, muted, looping, tap to play, poster until the first frame, native fullscreen, AirPlay and PiP off), regenerating (the current version keeps playing), failed (one red "Try again" while renders remain; a failed plan with no reel says "We couldn't find highlights in this video."), none, invalidated; disabled / unavailable render nothing. No share, save or export affordance anywhere.
- Feedback: thumbs up stores a rating at once (optimistic, reverted on error); thumbs down opens "Improve your reel" preset to -1 and stores the -1 alone if the sheet is closed without a stored submit. A Regenerate that hits the 90 s client timeout closes the sheet with "Still working on it. Check back in a minute." and re-reads progress (the render may already be armed). The sheet's submit runs in the card, so its toast / refresh / error survives the sheet closing, and the sheet cannot be swiped or backdrop-closed while it runs; the sheet's thumbs can be cleared, and a rating-only send that repeats the stored rating is not offered. The sheet has the six chips, 280-character free text with a mono counter, the one red "Regenerate (n left)" (disabled with helper at 0 left, hidden with helper when regeneration is unavailable) and "Just send feedback".
- Orchestration hooks in `apps/mobile/lib/highlight/`: `use-my-highlight.ts` (shared progress hook + signing of the live render, renewed on demand only (player error, pull-to-refresh, return from background when older than 50 min) and swapped into the same player with `replaceAsync` (sequenced: stale or post-unmount swaps are ignored, a stale swap finishing last re-loads the latest URL), keeping position, play state and fullscreen; the poster also hides on `readyToPlay` for the current version, a "can't play" note instead of a dead player; pull-to-refresh on match detail and a return from background re-read progress and re-sign when needed; poster cached by its storage key), `use-highlight-player.ts`, `use-highlight-rating.ts`, `use-highlight-feedback-form.ts`, `use-highlight-retry.ts`, `regenerate-mode.ts`, and all copy in `highlight-copy.ts`.
- `apps/mobile/jest.setup.js`: a global `expo-video` stand-in (its JS entry cannot load under Jest).

### Shared: Highlight Reels Alpha client layer (jits-s6mi.9)

Coded against jr_be spec 015 section 9; the backend (B1 `jr_be-15c.11`) lands in parallel.

**Added**
- `@jits/shared/api/highlights` (new `packages/shared/src/api/highlights.ts`): `getHighlightProgress`, `signHighlightPlayback` (live render + poster in `match-videos`, 3600 s, poster best effort, 404 -> `VIDEO_FILE_MISSING`), `submitHighlightFeedback`, `regenerateHighlight` (edge function `highlight-regenerate` via `supabase.functions.invoke` with a 90 s timeout, error bodies mapped by hint, non-JSON -> `UNKNOWN`, abort/timeout or any no-response fetch failure -> `HIGHLIGHT_REGEN_TIMEOUT`), `retryHighlightRender`, `toHighlightProgress`, and the `HighlightPhase` / `HighlightProgress` / `HighlightPlaybackUrls` types. All return `Result<T>`.
- `useHighlightProgress(supabase, matchVideoId)` (new `packages/shared/src/hooks/use-highlight-progress.ts`): one realtime channel per hook instance (per-mount topic suffix) on `video_highlights` + `match_videos`, opened only after a read returns a phase other than disabled/unavailable, 200 ms debounced refetch, 15 s polling only while the reel is still moving, responses gated by id and by request sequence.
- `HIGHLIGHT_FEEDBACK_CHIPS` and `HIGHLIGHT_FREE_TEXT_MAX` (new `packages/shared/src/constants/highlights.ts`, also `@jits/shared/constants`).
- `domainErrorFromHint(hint, message)` and the highlight `DomainErrorCode`s / hint rows in `packages/shared/src/api/errors.ts` (one table for RPC and edge-function errors; hint lookup is now own-property only). `highlight_feedback_limit` maps to its own `HIGHLIGHT_FEEDBACK_LIMIT` (a 409 rate cap), `highlight_regen_expired` (409, AI answer after the 150 s window) to `HIGHLIGHT_REGEN_EXPIRED` ("That took too long. Try again."), and any hint-less 401 from the functions gateway maps to `ATHLETE_NOT_FOUND` (signed out).
- `packages/shared/src/types/database.ts` regenerated (`db:types`) from a local stack with jr_be `development` + B1 (`feat/hl-db-contract` @ c216ae8) applied: adds `video_highlight_plans`, `video_highlight_feedback`, the new `video_highlights` columns and the highlight RPCs, plus a few pre-existing functions the committed file lacked. The highlight wrappers call the generated RPCs directly and narrow the JSONB text fields (`phase`, `status`, `plan_status`, `identity_side`) to unions at the boundary; `submit_highlight_feedback` omits a null rating / blank text so the SQL defaults apply. `HighlightProgress.identitySide` carries B1's additive `identity_side` key. `highlight_source_not_ready` (e.g. `retry_highlight_render` on a deleted source video) maps to its own `HIGHLIGHT_SOURCE_NOT_READY`.

**Changed**
- `packages/shared/src/api/queries.ts`: `MATCH_VIDEO_BUCKET`, `signPosterKey` and the new `isStorageObjectMissing` are exported for reuse; `getMatchVideoPlaybackResult` uses the latter (same behaviour).

### Mobile: the match-flow redesign follows the app theme

JS-only, OTA-eligible (no native, `app.json` or dependency change; `expo-status-bar` is already in the build). Layouts, copy, motion, testIDs and accessibility labels are unchanged.

**Changed**
- The accept sheet, face-off (weigh-in and ready panels), result form and waiting screen, confirm and dispute, verdict (page, rating block, actions, the no-still fallback plate), the Film Room library, the Profile Film Room preview and the match page now follow the user's light or dark theme instead of forcing a dark palette. Colors passed as props come from `usePalette()` (`apps/mobile/lib/theme/palette.ts`), which maps the active scheme's semantic tokens (page `bgPrimary`, plate `bgElevated`, panel `bgElevatedHover`, ink tiers, AA red text, gain green) plus per-scheme amber and translucent fills.
- Stays dark on purpose: the countdown over the camera, the live screen (untouched), the video player and its controls. Chrome drawn over camera, video or a photo scrim (the verdict's and match page's opening-still chips, the poster card's scrim text and badges, the light athlete chip) uses the fixed `ON_MEDIA` colors in both themes. The opening-still scrims fade into the themed page, solid under the verdict text that overlaps the photo.
- Status bar: `ThemedStatusBar` (`apps/mobile/lib/theme/themed-status-bar.tsx`) follows the app scheme (not the system one) on the match and Film Room screens. The countdown and the video player turn it light; the verdict (with a still) and the match page keep it light over the hero's dark top scrim and hand it back to the theme once the hero scrolls away (the wizard's ScrollView reports its offset through `components/match-flow/wizard-scroll.tsx`).
- Poster cards with no still drop the black scrim and set the opponent, rating line, date and W/L/D tag in the theme's ink on the themed plate; over a still they keep the scrim and on-media colors. The uploading label over a dimmed still is an amber badge.
- The face-off athlete chip and the result's winner chip are themed plates on the page; only the countdown (over the camera) keeps the fixed light chip.
- `useAmber` returns the palette's amber (amber-800 on light), so the app has one amber per theme; the EloTile draw border follows.
- Badge fills over film are `rgba(0,0,0,0.88)` so every on-media ink, red included, holds 4.5:1 over a white frame or the light plate.
- Contrast on the light theme: amber text is amber-800 `#92400E` (5.4:1 on the `#DEE2E9` plate; amber-600 was 2.4:1); red and green text use the light tokens `#AC2B34` / `#116A33`. The CTA label stays `textOnAccent` on Signal Red, as elsewhere.

**Removed**
- `FIGHT` (fixed match-flow colors in `fight-tokens.ts`), `lib/film-room/film-palette.ts` (`FILM`) and `components/film-room/film-surface.tsx` (`FilmSurface`). `ForceDarkTheme` is kept only for the video player, where the themed state panel draws over the video; the match route no longer wraps the wizard in it.

### Mobile + shared: Film Room (match flow redesign, slice F2)

JS-only, OTA-eligible: no native dependency, `app.json` or config change (expo-av, expo-image, react-native-svg and PanResponder are all already in the build). Needs the jr_be `feat/match-flow-redesign` migrations for the full experience (`get_my_match_library`, the additive `get_match_details` fields); against an older backend the library falls back to `get_match_history` plus the `match_videos` read (completed matches only) and the new detail fields read as null.

**Added**
- Film Room library screen `apps/mobile/app/(app)/film-room.tsx`, reached from Profile: FILM ROOM header, record strip (matches, W/L/D, rating), All / Wins / Losses / Draws chips and an opponent picker sheet, month groups, a 2-column 3:4 poster grid (opening still or both-athletes plate, W/L/D tag, opponent, rating change and finish time, date), status badges (UPLOADING n% from this phone's upload store, ANALYZING n/m, NEW, BREAKDOWN READY, FAILED) and a 2 ANGLES badge, pagination through `next_before`, skeleton, empty, filtered-empty and error states. Follows the app theme (see "the match-flow redesign follows the app theme").
- Components under `apps/mobile/components/film-room/` (poster card, opening still + fallback plate, athlete tile, scrim, status badge, filter chips, opponent picker, states, angle switcher, seek bar, player controls, back button) and logic under `apps/mobile/lib/film-room/` (library paging hook, upload tracking, card status, rows/filters, formatting, per-device "seen" store for NEW, video analysis hook, hrefs).
- Shared: `getMyMatchLibrary` and `getVideoAnalysis` (`packages/shared/src/api/film-room.ts`, export `@jits/shared/api/film-room`), batch poster signing `signPosterKeys` (one `createSignedUrls` call per page, `packages/shared/src/api/poster-signing.ts`), key moment helpers `buildKeyMoments` / `captionAt` / `formatClock` (`packages/shared/src/utils/key-moments.ts`), and database types for `get_my_match_library` and `match_videos.thumbnail_width/height`.

**Changed**
- Profile: "Past Match Videos" is replaced by a Film Room entry row plus a row of the newest filmed matches (`components/profile/film-room-preview.tsx`). The preview tiles keep the harness contract (`past-video-row-<matchId>`, "Open match video vs <name>").
- Match page (`app/(app)/match-detail/[matchId].tsx`): hero opening still with play, RANKED tag and clock (fallback plate with upload progress), YOU WON / YOU LOST / DRAW with the ▲/▼ rating change, how it ended, AI BREAKDOWN of the selected angle (live ANALYZING n/m while chunks run, re-read as soon as the merge lands), KEY MOMENTS timeline and rows (tap opens the player at that second), technique tags, an angle switcher when both athletes recorded, and a FILM row per recording that keeps `match-video-watch-<id>` and the "Watch ..." labels.
- Player (`app/(app)/video/[id].tsx`): custom controls replace the native ones: seek bar with a marker per key moment, moment chips, caption for the current moment, ±10 s, play/pause, speed (1x, 0.5x, 0.25x, 2x), `?t=<seconds>` start, and an in-place angle switcher that carries the current time. The `video-player-state` marker and error panels are unchanged.
- `getMatchDetailView` returns the B4 fields (`winner_id`, `submission_type_code`, `submission_name`, `finish_time_seconds`, `dispute_locks_at`, `confirmations`, and per video `normalized_path`, `error_message`, `title`, `thumbnail_width/height`, `requested_tier`, `analysis_tier`), null-normalized, and signs posters in one batch call. `getMatchVideoPlaybackResult` also returns `matchId` and `durationSeconds`.

**Review round 1**
- Library paging uses the backend's keyset cursor (`next_before` plus `next_before_id`, both passed back verbatim as `p_before` / `p_before_id`); the fallback pages on the same (completed_at, match_id) key, so matches sharing a completed_at are never skipped. A revalidate that moves the first page's boundary drops the later pages instead of leaving a gap.
- Key moments stay on the video clock: the finish is the analysed moment or technique tag naming the submission (else the last scoring moment), never `finish_time_seconds` (match clock). Angle switches translate time by `sync_offset_ms` when both recordings have one, else show "Angles aren't synced; position is approximate".
- Upload progress re-renders only the uploading poster; badges stack in one column (short labels on the Profile tiles); DISPUTED badge on posters; posters cached by storage key; muted VOIDED / CANCELLED chip and no rating change on the match page; 44 pt targets on the seek bar, moment chips, angle segments and filter chips (result chips are tabs); the oldest loaded month omits its count while more pages exist.

**Removed**
- `components/profile/past-match-videos.tsx`, `useMyMatchVideos`, and the old match detail cards (`match-result-header`, `match-meta-row`, `match-status-badge`, `match-video-card`, `match-video-section`, `match-video-status`, `watch-button`).

### Mobile: match-flow redesign, iteration 1 (face-off, countdown, claim-first result, confirm, verdict)

JS-only, OTA-eligible (no native, `app.json` or dependency change; `expo-image`, `react-native-reanimated` and `react-native-svg` are already in the build). Pairs with jr_be `feat/match-flow-redesign` (B2 recorder auto-confirm, B3 24 h dispute window, B4 `get_match_details` fields, B6 `get_match_rank_change`); every one of those degrades gracefully on an older backend. The match flow follows the app theme apart from the camera screens (shared pieces in `apps/mobile/components/match-flow/fight/fight-ui.tsx`; see "the match-flow redesign follows the app theme"). The live screen is unchanged apart from wiring.

**Added**
- Face-off, the first match step (weight + ready merged, two phases on one match channel): top bar with Leave (accessibility label "Cancel match"; confirms, then cancels for both, also on Android back), the phase and the RANKED / CASUAL tag; the fight card (initials, VS, ELO and this match's weights), the weight gap and division line, the stakes strip. Weights, gap and stakes come from the CHALLENGE's stamped weights (`getMatchChallengeWeights`, `apps/mobile/lib/match-flow/use-match-weights.ts`), which is what `record_match_result` rates on; the pencil edits the PROFILE weight for future matches only (`updateAthleteWeight`), says so, and changes neither this match's stakes nor its weigh-in; per-athlete status (weighed in, ready) over new broadcasts; on the ready phase the compressed athlete chip, the camera framing panel and "Record from my phone" with the opponent's choice and a "No one is recording this match" warning. `apps/mobile/components/match-flow/faceoff/`, `apps/mobile/lib/match-flow/use-faceoff.ts`.
- Recording opt-in per athlete (decision 5): OFF on first use, remembered per device (AsyncStorage), `apps/mobile/lib/match-flow/recording-optin.ts`. Off means no capture session on ready or live and the live screen's no-video plate in a new "NOT RECORDING" state.
- 3-2-1-GRAPPLE countdown over the camera, timed from the server `started_at` so both phones reach GO together (never longer than 3 s on one phone); one heavy haptic per numeral; the live step, and so the recorder, mounts at GO and the match clock starts at GO (`started_at` + 3 s). Reduce Motion shows the numerals without motion. `apps/mobile/components/match-flow/countdown/`.
- Claim-first result entry: the first tap on a winner tile or Draw claims the form (`result_claimed`, repeated every 5 s); the other phone shows "<name> is recording the result" with "Leave and confirm later"; a claim silent for 20 s unlocks the form; a simultaneous claim resolves to the earlier one on both phones; a claim still alive with no result after 60 s can be taken over by the waiting athlete ("Record it myself", the takeover names the claim it replaces). Winner = two big tiles plus Draw, eight one-tap finishes plus "Search all submissions", finish time prefilled from the clock. `apps/mobile/components/match-flow/steps/result-form.tsx`, `result-waiting.tsx`, `apps/mobile/lib/match-flow/use-result-claim.ts`.
- Verdict (replaces the summary): win celebration (confetti once, the verdict slams in, the rating ticks, the rank strip "#23 -> #19 · PASSED J. SILVA" from B6), calm loss with Rematch as the red CTA; Watch film (the match page) and Back to Arena, plus Rematch and Share (the native share sheet with one link to `https://jitsweb.vercel.app/matches/<id>`, `WEB_APP_URL` in `packages/shared/src/constants.ts`, because elorated.com is not live, jits-x1t2; the web match page is participant-gated, so a public match page is a follow-up); a recorder's verdict listens for match_disputed and re-reads the match every 15 s (up to 10 min) while the opponent has not confirmed, and turns into the calm DISPUTED verdict; the opening still (slicer poster) as the hero with a "STILL ARRIVES AFTER UPLOAD" fallback; this phone's upload as a card. `apps/mobile/components/match-flow/verdict/`, `apps/mobile/lib/match-flow/use-verdict-data.ts`.
- Accept sheet: RANKED tag, "<name> is live in the Arena", and the viewer's Win / Draw / Loss stakes (`calculate_elo_stakes`).
- `@jits/shared`: `getMatchRankChange` (`packages/shared/src/api/match-rank-change.ts`), `updateAthleteWeight` (`packages/shared/src/api/athlete-weight.ts`), the `dispute_window_closed` / `not_authorized` hints, `RecordResultResponse.recorder_confirmed`, a `match` share type (`/matches/<id>`), broadcast events `weighed_in` `{athlete_id, weight}`, `recording_optin` `{athlete_id, recording}`, `result_claimed` `{athlete_id, claimed_at}`, and an `enabled` flag on `useSessionMatchSync`.

**Changed**
- The recorder skips confirm when the server auto-confirmed it (B2) and broadcasts `result_confirmed` for itself; an older backend still sends it to confirm.
- Confirm (the opponent's view): who won and how, your rating move, both athletes' status, Dispute as a full-size secondary button, "Locks automatically in N h" from `dispute_locks_at`, and a dispute refused with `dispute_window_closed` closes the form.
- Upload status is a card on the verdict instead of a banner over every post-live step.
- The visible "STEP N / 8" header is gone; a 1 px marker keeps the harness's `match-step-<step>` / "Step N of 8, <Label>" (now on live too). The app header shows only while the match loads; weight and ready no longer swipe back.
- Rematch on the verdict lands in the Arena with `?rematch=<id>&send=1`, and the Arena sends the challenge (its own send path) the moment the opponent is back in the lobby, takes the rematcher live if the match exit did not, and toasts "Rematch sent to <name>" (`useRematchAutoSend` in `apps/mobile/lib/arena/use-rematch-pin.ts`). Sending straight from the verdict failed: the opponent is usually still on their own verdict, and an app in a match declines every incoming challenge as busy.
- Match-loop harness: result entry without the Submission toggle, the recorder landing on the verdict, `▼ −9` deltas, validators for the new events, the ready repeat drift guard pointed at the face-off.

**Deferred**
- Stakes on the Arena roster's Challenge rows: one `calculate_elo_stakes` call per row is too many; needs a batch stakes RPC. The accept sheet and the face-off show them.
- A public (non-participant) web match page for shared links.

**Removed**
- `ReadyStep`, `WeightStep` (the practice match keeps `WeightTile`), `SummaryStep` and the wizard-level `MatchRecorderStatus`.

**Integration with the Film Room (F2)**
- The verdict's opening still is cached under the poster's storage key (`thumbnail_key`) in the Film Room's `film-still-` namespace, so "Watch film" opens the match page with the still already cached.

### Mobile: landscape live screen (Widescreen Sideline), rotate at ready, lock at live

Requires a TestFlight build; NOT OTA-eligible. Ships in `expo.version` 0.4.0 (runtime 0.4.0). Native changes: `app.json` `expo.orientation` `"portrait"` to `"default"`, and the new `expo-screen-orientation` dependency (~9.0.9) with its config plugin (`initialOrientation: "PORTRAIT_UP"`). No OTA of this change may target the `0.3.0` runtime (installed 0.3.0 binaries lack the module; the wrapper degrades them to portrait-only without crashing). No backend, upload metadata or recorder option change: orientation lives in the clip itself (1280 x 720 landscape or 720 x 1280 portrait).

**Added**
- Orientation policy for the Arena match wizard and practice: the ready check follows the phone (portrait, landscape left, landscape right); going live locks the interface to whatever orientation it is in, so the clip records in it; the lock holds through the whole live step and while the clip is still stopping; every other step, every other screen and unmount are portrait. `apps/mobile/components/match-flow/match-orientation-controller.tsx` (rendered before the step renderer so the lock lands before recording starts).
- `apps/mobile/lib/orientation.ts`: the crash-safe `expo-screen-orientation` wrapper (`allowRotation`, `lockToCurrent`, `lockPortrait`), a no-op without the native module; a rejected lock is logged once and never thrown. A later call supersedes a `lockToCurrent` still reading the current side, so a stale landscape lock can never land after the portrait one.
- `apps/mobile/lib/orientation-bootstrap.tsx`: the root layout locks portrait once at launch. Needed on Android, where the plugin's portrait launch mask does not apply and `"default"` would otherwise leave non-match screens free to rotate; a no-op on iOS.
- Landscape live layout, same components reflowed (`apps/mobile/components/match-flow/live/live-landscape-layout.tsx`): HUD top-left, lower-third docked bottom-left at 320 wide (96 high slab, 80 px digits), Pause (112 x 112) and Hold to end (112 x 180, fill grows bottom to top) as tiles in a right rail, left and right scrims. Every live state (recording, paused, final 10 s, hold, time up, camera starting, no video, opponent ended) has a landscape rendering; the no-video plate sits in the free region between the lower-third and the rail. The HUD sits at `insets.top + 16`, clearing the status bar on iPad (unchanged on iPhone, where landscape hides it). Practice gets the same screen with the PRACTICE tag and EXIT pill in the HUD row.
- Ready check hint under the preview: "Turn your phone sideways for a wide shot. It locks when the match starts." (only with a granted preview).

**Changed**
- `fitRecordedFrame` is orientation-aware: 16:9, full height and centered in a landscape window; portrait output unchanged. New `readyPreviewWidth`: the landscape ready preview card is 16:9 at `min(content width, 0.6 x window height x 16 / 9)`, centered.
- Landscape safe area: the wizard and practice scroll content and `AppHeader` use `max(16, inset)` side padding (unchanged in portrait).

### Mobile: full-screen broadcast live step, finish-time prefill, submission picker

JS-only, OTA-eligible (no native, `app.json` or dependency change).

**Changed**
- Live step, Arena match and practice: a full-screen portrait broadcast lower-third drawn over the camera frame. A HUD at the top (a REC tally that shows "REC mm:ss" only while the recorder is actually recording, otherwise CAMERA STARTING, SAVING VIDEO or NO VIDEO; the RANKED / CASUAL / PRACTICE tag; the practice EXIT pill), then a state strip (paused, final 10 seconds with one segment per second, time up with a drain bar, hold in progress, camera starting), the you-vs-opponent athlete bar with rating and weight, the clock slab (LIVE / PAUSED / TIME / FINAL) and Pause plus the red end button. Ending now takes a deliberate 1.2 s hold (releasing early cancels; screen readers get an "End match" action). When the opponent ends the match, a MATCH OVER plate with the frozen final clock shows for 1.5 s before the END step, and no control, recording start, warning haptic or late pause result acts during it. Screen readers hear the state before the clock ("Paused, 4 minutes 12 seconds remaining", "Time up, ...", "Final clock, ...") and a spelled-out tally ("Camera starting, not recording yet", "No video, camera unavailable").
- Result step, Arena match and practice: the finish time is prefilled from the match clock at the end moment (pause-aware, clamped to 1 s to the match length; still editable and required, with a "From match clock" hint until edited). A cold start or re-entry into the result step has no reading and stays empty. `isFinishTimeValid` rejects 0, which `record_match_result` refuses.
- Result step, Arena match and practice: the submission chip grid is replaced by one select field that opens the shared full-screen `SearchSelect` overlay. Search ignores case, punctuation, spacing and diacritics, matches codes and initials (for example "rnc"), keeps Other Submission offered under no match, and still submits the submission type code.
- `SearchSelect` (`apps/mobile/components/ui/search-select.tsx`): optional testID-derived ids, a trigger accessible name of "<field>, <selection or placeholder>", a clear button, and configurable no-match copy and options. Existing callers are unchanged.

**Added**
- `apps/mobile/components/match-flow/live/`: `live-broadcast.tsx` (the shared screen), `athlete-bar.tsx`, `clock-slab.tsx`, `state-strip.tsx`, `rec-tally.tsx`, `hud-tag.tsx`, `pause-button.tsx`, `hold-to-end-button.tsx`, `no-video-plate.tsx`, `opponent-ended-plate.tsx`, `scrims.tsx`, `broadcast-tokens.ts` (fixed colors and sizes, theme-independent because they sit over video).
- `apps/mobile/lib/match-flow/live-view-state.ts`: `deriveLiveView` (everything the live screen shows, derived from the clock, recorder and permission state), `HOLD_TO_END_MS`, `OPPONENT_ENDED_INTERSTITIAL_MS`, `spokenDuration`, `formatAthleteMeta`, `toLiveAthlete`.
- `apps/mobile/lib/match-flow/use-recording-elapsed.ts`: the REC tally's elapsed seconds.
- `apps/mobile/lib/video/recorded-frame.ts`: `fitRecordedFrame`, which sizes the camera preview to fit the screen at the 9:16 aspect the camera records, so what the athlete sees is exactly what is recorded (`camera-overlay.tsx`).
- `LivePill` (`apps/mobile/components/ui/elo-system/live-pill.tsx`): the pulsing LIVE dot and label, with `onDark` for a fixed green on the dark broadcast chrome.
- `apps/mobile/lib/match-flow/clamp-finish-seconds.ts`, `apps/mobile/lib/match-flow/use-finish-time-field.ts` (shared by match and practice), `apps/mobile/lib/match-flow/filter-submissions.ts`.

**Removed**
- `apps/mobile/components/match-flow/steps/timer-display.tsx` and `apps/mobile/components/match-flow/steps/live-controls.tsx` (replaced by the live broadcast components).

### Mobile: practice match onboarding (jits-82by, jr_be spec 014)

JS-only, OTA-eligible, but ship only AFTER the jr_be `practice_match_onboarding` migration is live in prod: `ATHLETE_GUARD_SELECT` now reads two new athlete columns and every athlete load fails without them (web `requireAthlete()` shares the constant, so the next web deploy must follow the migration too).

**Added**
- `/practice` (`apps/mobile/app/(app)/practice.tsx`): a client-side walk through one Arena match (go live, challenge, accept, weights, ready, 30s clock, result, confirm, summary) against a scripted "Practice Partner" bot. Reuses the real presentational leaves (`GoLivePlate`, `CompetitorRow`, `WaitingPlate`, `WizardStepHeader`, `WeightTile`, `ReadyPanel`, the live broadcast screen, `EndStep`, result fields, `ResultBanner`, `ConfirmPanel`) with a local reducer and bot timers (`apps/mobile/lib/practice/use-practice-match.ts`, `apps/mobile/lib/practice/constants.ts`, `apps/mobile/components/practice/`). A PRACTICE tag and a coach line on every phase; no rating numbers, share, rematch or dispute. Writes no challenge, match, result, confirmation or video; the only network write is `markPracticeMatch`. Mounts `useArenaMatchScreen()` so no real challenge prompt lands over it.
- One recorded clip per run, played back locally (muted by default) on the summary and deleted when the athlete leaves or taps Practice again. Never uploaded.
- Home: a one-time "Try a practice match" card (`apps/mobile/components/dashboard/practice-offer-card.tsx`) for an athlete who has not answered the offer, is not a bot, has no match in flight and no completed matches. (Superseded 2026-10-01 by the owner: only an athlete who has never done a match or a practice match, counting any match that started; see the invites integration entry.) It holds Home's red CTA while shown (the Arena card steps down). Not now marks the offer skipped.
- Settings: a PRACTICE MATCH row, always visible, to replay it.

**Changed**
- `useVideoRecorder` takes an optional `{ upload?: boolean }` (default true) and `MatchRecorderProvider` an optional `upload` prop. With `upload: false` the clip is exposed as `localUri` and nothing is uploaded or written to the match-upload store; a clip that settles after unmount is deleted. Default behavior unchanged.
- `discardLocalClip(uri)` in `apps/mobile/lib/video/recording-file.ts`.
- Exported `WizardStepHeader` and `STEP_LABELS` (`match-flow-wizard.tsx`) and `WeightTile` (`weight-step.tsx`) for reuse.

### Shared
**Added**
- `practice_match_offered_at` and `practice_match_completed_at` in `ATHLETE_GUARD_SELECT` / `AthleteGuardRow` and the generated types (hand-added with the `mark_practice_match` RPC; regenerate with `npm run db:types` once the migration is local).
- `markPracticeMatch(supabase, "offered" | "skipped" | "completed")` in `@jits/shared/api/mutations`: fire and forget, never through the mutation queue.

### Docs
**Changed**
- `CLAUDE.md`: corrected the `match_participants` RLS note (own rows readable), added the presence rate-limit / channel-rebuild rules, mobile match exits (`exitMatchTo`, `useMatchExitCount`), Arena concurrency rules, Resume/rejoin scope, the narrowed web pending-challenge gap, and the `tools/match-loop` harness.

### Mobile: Resume your match (jits-r9a, partial)

JS-only, OTA-eligible for runtime 0.3.0.

**Added**
- Home offers "Resume your match" when the app was killed or restarted mid-match: a compact card shows an open sessionless match the athlete takes part in (in progress within 60 min, or pending within 10 min) with the opponent's name; Resume pushes the same `/match/<id>` route the Arena uses. Never navigates on its own; a pending match the athlete left during this app run (cleared on sign-out) is not offered back; an in-progress one stays resumable. While it shows, Resume holds Home's one red CTA and the Arena card's button drops to the outline style. New `apps/mobile/components/dashboard/resume-match-card.tsx`, `apps/mobile/lib/match-flow/use-my-active-match.ts`; `useArenaMatchScreen(matchId)` + `getLeftMatchIds()` in `apps/mobile/lib/arena/arena-store.ts`.

### Shared
**Added**
- `getMyActiveMatch(supabase, athleteId, now?, excludeMatchIds?)` (plain RLS: `matches_select_participant` + own-row `match_participants_select`; opponent name via `get_match_details`), `MATCH_RESUME_WINDOW_MS`, and `isUuid()` in `@jits/shared/utils`.

### Web: release-review cross-platform fixes

**Fixed**
- Arena: a challenger who reloads gets the waiting bar and accept listener back (own newest fresh pending outgoing restored on mount / go-live / leaving a match / tab visible), and a fresh "started" challenge of theirs is joined even when it is no longer on the bar (`apps/web/hooks/use-arena-challenge.ts`, new `apps/web/lib/arena/challenge-freshness.ts`).
- Arena: entering a match declines the athlete's other fresh pending incoming challenges and tells each challenger; the matched peer's crossing challenge is withdrawn quietly (mobile parity).
- Match wizard: the fighter live step re-reads the match on tab visible and every 10s, re-applying missed pause/resume, moving on once the result is recorded, and leaving a cancelled/voided match.
- Match wizard: result recording reconciles with the DB once on mount; the confirm step says "<name> disputed the result. An admin will review it." and a failed dispute stays on the step with an error.
- Athlete profile: only a challenge younger than the Arena freshness window counts as pending; `getPendingChallengeBetween` returns `createdAt`, newest first.

### Mobile: release-review match-flow fixes

JS-only, OTA-eligible for runtime 0.3.0.

**Fixed**
- Match wizard: the camera-denied card no longer offers "Open Settings" (iOS kills the app when a camera/mic privacy switch changes, stranding the athlete mid-match); it says the match runs unrecorded and to change the setting after the match.
- Match summary: "View match details" is always shown below Watch / Uploading, so both athletes' recordings are reachable.
- Live step: tapping Pause on a match the opponent already paused takes the paused state from the DB instead of "Couldn't pause".
- Profile: Past Match Videos refetches once when a match's upload lands (`useRefetchOnUploadSettled`).

### Mobile: release-review Arena fixes

JS-only, OTA-eligible for runtime 0.3.0.

**Fixed**
- The Arena "Pending" tag no longer sticks after a challenge ends without a match: the Arena quietly re-reads the roster when an outgoing or incoming challenge clears, skipped when it became a match. `apps/mobile/app/(app)/(tabs)/arena/index.tsx`
- Live resume runs once, at arrival: `useArenaLive` captures `looking_for_ranked` at mount, so the post-match athlete re-read no longer triggers an extra flag write and lobby track, or forces an athlete who tapped offline back live. `apps/mobile/lib/arena/use-arena-live.ts`
- Background roster re-reads (rematch pin, stale-challenge sweep) are quiet (no pull spinner, no error plate over a good roster).

### Mobile: Arena concurrency follow-ups (jits-6ziw)

JS-only, OTA-eligible for runtime 0.3.0.

**Fixed**
- An accepter whose app died or lost the network right after accepting gets back into the match the challenger's 12s fallback started alone: via the `started` UPDATE, or on launch (once in the foreground), foreground or realtime re-subscribe for the one accepted challenge persisted on-device (AsyncStorage, within 10 minutes) when the new shared `getStartedChallengesToJoin` confirms it started, its match is still pending and the challenger started it. A match the athlete entered and left is never rejoined; no rejoin over an open prompt.
- A late challenge from the athlete I am entering, or already in, a match with is withdrawn quietly instead of "declined".
- A failed fallback start re-reads once after 2s and joins if started; if still accepted the 12s fallback is re-armed once.
- The challenger sees "Couldn't start the match with {name}." when the accepter withdraws an accepted challenge.

### Mobile: Arena challenge concurrency for a full room (jits-njyd)

JS-only, OTA-eligible for runtime 0.3.0.

**Fixed**
- Entering a match declines every other fresh pending challenge you received and tells each challenger; a challenge that arrives while you are entering or in a match is declined the same way instead of being ignored.
- A prompt that clears, or any incoming-channel re-subscribe, re-reads pending so a queued challenger is offered; a skip caused by a busy surface stays eligible (`offerIncoming` returns `raised` / `retry` / `final`).
- Accepting while your own challenge is out withdraws it first, or joins its match if it already started.
- Crossing challenges resolve to one match through a lower-id-canonical tie-break, and a client never pushes two match screens.
- The waiting plate re-reads its row on foreground, on (re)subscribe and on match exit, and joins on `started`; if the row sits at `accepted` for 12s the challenger starts the match itself.
- An accept whose match start fails retries once, then withdraws the accepted row so the challenger's plate clears (or joins if the start actually landed).
- The incoming and outgoing Arena realtime channels are rebuilt after a server close with bounded backoff.
- New typed wrappers: `declineOtherPendingChallenges` (`packages/shared/src/api/mutations.ts`) and `getChallengeStatus` (`packages/shared/src/api/queries.ts`).

### Tooling: match-loop scenarios for Arena concurrency (E18, E19, E20)

**Added**
- `tools/match-loop/scenarios/extended/e18-crossing-challenges.ts` (E18): Blue and Red challenge each other (Red's insert right after Blue's tap), then both accept at once; the bot runs the app's lower-challenge-id tie-break, so either branch can run (the trace notes which). Oracles: `db:exactly-one-match`, `db:red-in-the-db-match`, `db:match-is-blue-vs-red`, `db:match-challenge-started`, `db:other-challenge-withdrawn` (cancelled or declined), `ui:no-prompt-in-match`, `ui:no-waiting-plate-in-match`, `ui:no-error-toast`, `ui:no-info-toast`, plus the shared cancel-from-ready oracles below; `env:crossing-insert-gap-ms` is informational.
- `tools/match-loop/scenarios/extended/e19-many-on-one.ts` (E19): Red and Green both challenge Blue; Blue accepts the prompt on screen (which one is read from the DB). Oracles: the accepted challenger lands in the one match, `db:other-challenge-declined`, `bot:other-challenger-received-declined` (the broadcast), `bot:other-challenger-plate-clears`, `ui:no-second-prompt-mid-match` (sampled in the background from the Accept tap until 3 s into the weight step; a prompt that reappears after the accepted one closed fails it), `ui:no-error-toast`, `ui:no-info-toast`, `ui:no-prompt-after-match`.
- `tools/match-loop/scenarios/extended/e20-accepted-stuck.ts` (E20): Red accepts Blue's challenge but never starts it. Oracles: `app:holds-while-accepted` (5 s in: row still `accepted`, plate up, no wizard), `app:fallback-start-timing` (Blue's app starts it between `ACCEPTED_FALLBACK_MS` - 1 s and + 4 s after the accept), Blue on the weight step, `bot:red-sees-started-update`, `db:one-match-red-joined`, no toasts.
- `tools/match-loop/scenarios/flows.ts`: `blueCancelsFromReady` (bot on the weight step, Blue confirms weights and cancels from ready; `protocol:blue-in-the-same-match` proves Blue's app is in the bot's match id via Blue's `match_cancelled` on that match topic, then `bot:learns-cancel`, `db:match-cancelled`), `checkToasts`, `settledChallenge`, `promptShownWithin`, `matchesFor`.
- `tools/match-loop/oracle/ui.ts`: `ToastWatch` samples the screen in the background and collects BrandToast testIDs (`toast-error|info|success`); `toastsIn` / `mergeToasts` are pure.
- `tools/match-loop/bot/opponent.ts`: `acceptLikeApp` (the app's `accept()`: crossing tie-break via `crossingPlan`, `resolveOwnOutgoing`, one start retry, withdraw on a failed start), `acceptWithoutStart`, `waitIncomingStatus`, `joinStarted`, and the app's post-entry settle (withdraw my stranded outgoing challenge, decline other fresh pending ones with the `declined` broadcast, withdraw a crossing peer's quietly; awaitable as `lastSettle`).
- `tools/match-loop/tests/arena-concurrency.test.ts` (added to `npm run match-loop:test`): drift guards against `use-arena-challenge.ts` (`ACCEPTED_FALLBACK_MS`, `LIVE_CHALLENGE_STATUSES`, the tie-break expression, the broadcast event names), the tie-break property (exactly one side of a crossing pair accepts canonically), `waitOutgoingOutcome` against a stubbed client, and the toast parser.
- Review follow-up: the no-toast oracles can no longer pass vacuously. `toastPositiveControl` (flows.ts) runs once per run in the first of E18 to E20: Blue challenges Red, Red declines, and `ui:toast-visible` must capture the info toast "Demo Red declined.". `ui:no-error-toast` / `ui:no-info-toast` are hard only after that control passed in the same run, informational otherwise (`toastOracleMode`), and skipped with zero screen samples. E18 and E19 re-count after the accepted-fallback window (`db:still-one-match-after-fallback-window`, accept + 14 s). E19's mid-match check is a background `PromptSampler` (`secondPromptSeen`). E20 pauses the toast watch while the fallback timing is measured and records `fallback_start_observed_ms` in the trace. `waitOutgoingOutcome`'s safety net fires at most once: a failed re-read is traced (`accepted_fallback_read_failed`) and never re-armed, mirroring `recheckOutgoing`. `LOOP.md` extended-tier runtime estimate updated.

**Changed**
- `tools/match-loop/bot/opponent.ts` `waitOutgoingOutcome` mirrors the current app: it no longer starts the match on an `accepted` UPDATE (the jits-njyd race); it waits for the broadcast or `started`, and starts it itself only when the row is still `accepted` `ACCEPTED_FALLBACK_MS` (12 s, now in `APP_TIMING`) later (`via: "accepted_fallback"`). Entering a match drops the bot's plate and runs the settle above. This also applies to the existing scenarios that use it (C2, C4 and every `blueAccepts`).

### Web: Arena and session match-flow fixes (demo bug hunt)

**Fixed**
- Profile Challenge now goes through the Arena handshake (`arenaActions.sendChallenge`): the challenger gets the waiting bar and drops into the match when a live opponent accepts. The sheet no longer takes a weight (the Arena sends the profile weight; the wizard verifies it), is disabled until the Arena is ready, and says "<name> isn't in the Arena right now." for an opponent who is not live. A pending challenge links to `/arena` instead of the hidden `/athlete/[id]/challenges`.
- Arena: a refused challenge no longer always claims "You have 3 challenges out"; it says "<name> just left the Arena." when they are no longer live (port of mobile's `explainRefusedInsert`).
- Match result: a submission requires a finish time between 0:01 and the match length; "(optional)" removed, readable backend messages, and a time entered for a different winner is dropped. New `apps/web/lib/match-flow/match-state.ts`.
- Ready check: losing the `start_match` race re-reads the match and advances; `timer_started` is honoured while the start call is in flight; the DB is polled (paused during our own start call) so a cancel during weight verify is not lost; unmount-safe under React Strict Mode.
- Cancelled or voided matches leave the wizard with a toast instead of restarting at weight verify. New `app/(app)/session/[id]/match/[matchId]/match-exit-redirect.tsx`.
- Result recording re-reads the match on a failed record or tab refocus and moves on if already recorded.
- No more "Challenge Accepted!"/"Declined" toasts on web (the Arena owns them; the accepted toast linked to the hidden `/match/lobby`).
- Auth callback and confirm routes accept only a single-slash same-origin `next` (open-redirect fix). New `apps/web/lib/auth/safe-next-path.ts`.

### Shared
**Added**
- `getCurrentAthleteResult()` (Result-returning athlete-guard read that distinguishes a failed read from "no row"; `getCurrentAthlete` unchanged).
**Changed**
- `useGlobalNotifications`: `challengeOutcomeToasts` option (default true); no `/match/lobby` fallback href. Clearer `missing_fields` / `invalid_finish_time` messages.

### Mobile: first-run robustness

JS-only, OTA-eligible for runtime 0.3.0.

**Added**
- Keep the screen awake while live in the Arena (not in a match), so auto-lock no longer silently drops a live athlete from the lobby (`lib/arena/arena-bootstrap.tsx`, tag `arena-live`).
**Changed**
- `refreshAthlete(fallback?)` retries once and applies a caller-verified row when both reads fail; setup submit passes the verified active row.
- Push registration is skipped only for pending athletes (no prompt on the TOS step, jits-r75.1).
**Fixed**
- A flaky cold-start athlete read no longer redirects an active athlete to /profile-setup: `AuthProvider` retries with backoff and `app/index.tsx` shows Try Again / Sign Out after 3 failures.
- Profile setup shows Try Again on a failed athlete read (was an endless spinner or an RLS-refused INSERT).
- Sign Out always lands on /login; an offline sign-out also removes the persisted session from SecureStore.
- Home greets a zero-match athlete with "Welcome" instead of "Welcome back".
**Removed**
- The disabled "coming soon" Challenge button on another athlete's profile (jits-qwn5).

### Mobile: match record, upload and watch hardening

JS-only, OTA-eligible for runtime 0.3.0.

**Fixed**
- Match wizard: the screen stays awake on the ready step (camera preview) as well as live, so a propped phone no longer auto-locks and records nothing (`components/match-flow/match-flow-wizard.tsx`).
- Live step no longer starts recording when re-entered with the clock already at 00:00 (it uploaded a 1-2s clip and used up the match's video row).
- A failed re-fetch of an already-loaded match no longer replaces the wizard (e.g. the summary) with "Match unavailable"; only a first load errors (`lib/match-flow/use-match-details.ts`).
- The recorder no longer holds "error" for an upload that is parked to resume later, so a later success shows as uploaded.
- Match video playback has sound with the iOS silent switch on (`app/(app)/video/[id].tsx`).
- Camera permission is re-checked on return to the foreground, and the denied card offers "Open Settings".
- Video upload gate errors (daily limit, uploads disabled, not in cohort) show clear copy and park after one try instead of retrying 5 times; removed the doubled "saving the record failed" prefix.
- Result step: "Draws cost both athletes rating." only for ranked matches; casual draws say there is no rating change.
- Tests: `__tests__/lib/match-flow/use-match-details.test.ts`, `__tests__/components/match-flow/camera-overlay.test.tsx`.

### Mobile: Arena roster stays live; green dot steadier (jits-hlm1.4)

JS-only, OTA-eligible for runtime 0.3.0.

**Fixed**
- Arena roster: athletes who go live after the Arena loaded now appear without a manual pull. New `apps/mobile/lib/arena/use-roster-lobby-sync.ts` quietly re-reads the roster when a `lobby:online` id is missing from it (1s after the first change, later changes coalesce; 3s minimum gap; one read in flight; each missing id tried once until the roster changes or they leave; a failed own read retried after the gap up to 3 times), re-reads once when the viewer goes live, and schedules nothing while the Arena is not focused. `useArenaRoster` exposes `isFetching`, `refreshQuietly` and `lastReadOk`; a failed quiet read keeps a good roster without the error plate; a thrown roster read is treated as failed instead of hanging.
- Online presence: `app:online` no longer untracks on iOS `inactive` (notification shade, Control Center, system prompts), only on `background`, saving presence calls against the 5 per 30s channel limit and stopping the green dot blinking.

### Web: presence parity with mobile (jits-ifvw) and Arena cancel

**Fixed**
- Presence: `app:online` and `lobby:online` no longer die silently when Realtime closes the channel (presence rate limit). They rebuild it on a bounded backoff (1s/5s/15s/30s, then on tab visible or going live) and re-track; a remount waits for the previous removal; lobby track/untrack is deduped and coalesced; presence calls are bounded to 12s. New `apps/web/lib/realtime/presence-channel.ts` (shared helpers) and `apps/web/lib/realtime/fake-realtime-client.ts` (test double).
- Arena: cancelling an outgoing challenge the opponent already started (0 rows changed) now joins that match instead of clearing the waiting bar and broadcasting "cancelled"; the withdrawal on accepting another challenge broadcasts only when a row changed (mirrors mobile).
- Arena: regression test for going offline mid-lookup on the challenge INSERT prompt gate (jits-dwq1; already gated).

### Mobile: presence channels survive a server close (jits-fa9x)

JS-only, OTA-eligible for runtime 0.3.0.

**Fixed**
- Realtime closes a channel that exceeds its presence rate limit (5 calls / 30s) and realtime-js never rejoins it, which left a live athlete invisible in `lobby:online` for the rest of the app process. `apps/mobile/lib/arena/use-lobby-presence.ts` and `apps/mobile/lib/presence/use-online-presence.ts` now rebuild a closed channel on a bounded backoff (1s, 5s, 15s, 30s, then next foreground) and re-track the current payload, without tearing down the already-closed instance. Every lobby track/untrack is bounded (released at once when its channel is lost, 12s hard limit, one 2s re-sync when unconfirmed); lobby presence skips unchanged calls and coalesces rapid toggles; `apps/mobile/lib/arena/use-arena-live.ts` waits at most 12s on joining the lobby so a hung presence call can no longer freeze the live toggle or the go-offline on match entry. `app:online` no longer adopts a still-leaving channel on remount. New test `apps/mobile/__tests__/lib/presence/use-online-presence.test.ts`.

### Mobile: match exits and post-match refresh (jits-tlk3)

JS-only, OTA-eligible for runtime 0.3.0.

**Fixed**
- Leaving a match (Back to Arena, Done, Rematch, the wizard error exit, a cancelled ready check) no longer stacks a second tab navigator under the app: every exit goes through `exitMatchTo` (new `apps/mobile/lib/match-flow/exit-to.ts`, `router.dismissTo`), which pops back to the existing tabs (and any athlete profile the match was entered from) instead of replacing the match with a new copy.
- Because the tabs now stay mounted under a match, leaving one refreshes what it changed: the arena store counts match exits (`useMatchExitCount`), the Arena roster re-reads on it and computes ELO gaps against the current rating, the signed-in athlete is re-read with a soft refresh that never clears it on a failed read (`refreshAthleteSoft`), and Home and Profile refetch past their 30s refocus throttle. The Arena's rematch param is cleared when the tab loses focus so rematching the same opponent twice pins them again.

### Match-loop harness: non-vacuous lobby presence oracle and realtime log (jits-fa9x)

**Added**
- `presence:blue-in-lobby-before-match` (`checkBlueInLobbyBeforeMatch` in `tools/match-loop/scenarios/flows.ts`): Red's lobby observer must see Blue in `lobby:online` right after Red goes live, before the challenge, in C1, C2, C3, C5 and C6. `checkOfflineInMatch` now throws a HarnessError when it was not recorded, so `presence:blue-left-lobby-in-match` can no longer pass vacuously. Existing oracle ids and expected values are unchanged.
- `tools/match-loop/oracle/realtime.ts`: each scenario writes the local `supabase_realtime_*` container's `RateLimit|error` log lines (case-insensitive) since its start to `realtime.log` (JWTs, Supabase keys, `password`/`secret`/`jwt_secret`/`api_key` assignments and URL `user:pass@` masked; a failed write records a skip) and records the informational oracle `env:realtime-no-rate-limit` (always ok) listing any `ClientPresenceRateLimitReached` lines in result.json.
- `tools/match-loop/tests/presence-oracles.test.ts` (added to `npm run match-loop:test`).

**Changed**
- `tools/match-loop/LOOP.md`: known harness facts on the realtime presence rate limit (5 per 30s per channel), back-to-back presence-churning scenarios tripping it, and never raising the local limit.

### Mobile: no live challenge prompt while offline (jits-sfry)

**Fixed**
- The realtime INSERT listener in `apps/mobile/lib/arena/use-arena-challenge.ts` raised the incoming prompt even when the athlete was offline (a challenge that raced their going offline, or harness scenario E14's simulated insert). It now raises it only while live (checked before and after the challenger lookup), matching `use-pending-challenge-recovery.ts`, which offers the same challenge when the athlete goes live. `useArenaChallenge` takes a new optional `isLive` (defaults to true); `lib/arena/arena-bootstrap.tsx` passes `live.isLive`.

### Mobile: UX polish batch A (match summary and pre-match)

JS-only, OTA-eligible for runtime 0.3.0.

**Changed**
- Match summary: the after rating ticks up or down over 480ms (ease-out, once) with a light haptic on landing; reduce motion shows the final value immediately, VoiceOver reads the final rating, and a mid-tick change jumps to the new value (jits-0b37). `apps/mobile/components/ui/elo-system/elo-tile.tsx`
- Match summary: new secondary "Rematch <name>" button returns to the Arena with `?rematch=<opponent id>` (hidden for disputed matches); Back to Arena stays the one primary CTA, Watch/Share/Rematch are outline buttons and Done is a quiet text link (jits-00fr, summary half).
- Weight step: ranked matches show an "At stake" Win / Draw / Loss row from `calculate_elo_stakes` (hidden while loading or on failure); the weight-class gap note comes only from the backend and is neutral with an amber icon (jits-48a6).
- Ready and Live steps name the opponent ("Ranked · vs <name>") (jits-plt6).

**Fixed**
- Match summary: before/after ratings no longer overflow at 4-digit ratings (jits-v6ri); a draw's verdict and rating loss are amber, the new-rating tile border follows the outcome, and the disputed note is plainer (jits-9cgj).
- Live timer: the clock stays ink at 00:00; PAUSED and a new TIME caption are amber (jits-4zp.2).
- Tests added: `__tests__/components/ui/elo-tile.test.tsx`, `__tests__/components/match-flow/summary-step.test.tsx`, `weight-step.test.tsx`, `timer-display.test.tsx`.

### Mobile: UX polish batches B, C, D (demo-ux-polish audit)

JS-only, OTA-eligible for runtime 0.3.0.

**Changed**
- Match flow, confirm step (jits-g2zv): plain-English subtitle ("Your rating is already updated. Confirm if this is right, or dispute it and an admin will review."; casual: "Confirm if this is right, or dispute it."); the viewer's pending panel reads "Your call" instead of a spinner, the opponent's reads "Confirming..."; the wait line names the opponent. Panel testIDs are `confirm-panel-you-<state>` / `confirm-panel-opponent-<state>`.
- Match flow, dispute form (jits-sdh3): explains that an admin reviews every dispute and ratings stay as recorded until then; placeholder "What went wrong? (optional)"; warning glyph amber instead of red.
- Toasts (jits-4zp.4): `components/ui/toast.tsx` renders a branded card (surface-3, hairline border, 4px radius, no shadow; ink / Signal Red / ink-3 rule for success / error / info) and announces each toast to VoiceOver. `toast.*` API unchanged.
- Haptics (jits-4zp.7): Warning buzz when an incoming challenge prompt appears; Success buzz when a result is recorded (light impact when only queued offline); light impact on confirm and on Challenge; error buzz on record / confirm / dispute failures.
- `components/match-detail/use-amber.ts`: `useAmber()` also returns an `icon` hex for lucide icons.
- Arena copy no longer contradicts itself (jits-v203): "You're offline" / "Looking for a match" plate titles; live-aware empty Online now note; clearer Open to challenges subtitle.
- Home's Arena card is live-aware (jits-sq3a): "You're live" with a LIVE pill while live, reading the arena store only (`components/dashboard/arena-nudge-card.tsx`).
- Match detail: tapping a video's poster plays it (touch target only, hidden from VoiceOver; Watch stays the single accessible action); the match clock reads as a round length ("10 MIN ROUND") (jits-32ah).

**Added**
- Arena rematch handoff (jits-00fr, Arena half): `/arena?rematch=<athlete id>` pins that opponent to the top of Online now with a "Rematch" tag when they are in the lobby, or shows "<Name> isn't back in the Arena yet. Their Challenge button appears here the moment they are."; the param is cleared on read (route-scoped); the pin ends once a challenge to them is actually sent or on leaving the tab. Never auto-challenges. New `apps/mobile/lib/arena/use-rematch-pin.ts`.

**Fixed**
- Match flow, result step (jits-feq5): a draw shows on a neutral plate with an amber handshake instead of a red loss plate. End step: neutral plate and ink check; "Up next: record the result" replaces the misleading "Recording result..." and its spinner.
- Data colours (jits-4zp.8): Home feed finishing method is ink mono (not green); the Profile / competitor rank caption is ink mono tabular-nums (not Signal Red).
- Tests added: `__tests__/components/match-flow/confirm-step-clarity.test.tsx`, `result-end-dispute-copy.test.tsx`, `__tests__/components/ui/toast.test.tsx`, `__tests__/lib/match-flow/record-result-haptics.test.tsx`, `__tests__/lib/match-detail/round-length.test.ts`, `__tests__/components/dashboard/activity-feed-item.test.tsx`, `__tests__/components/profile/rank-caption.test.tsx`.

### Shared/Mobile: live timer works when entered into an already-paused match

JS-only, OTA-eligible for runtime 0.3.0 (no native dependency, `app.json` or config change).

**Fixed**
- `packages/shared/src/hooks/use-session-match-timer.ts`: `running` was seeded as `!!startedAt && !pausedAt`, so a live step mounted into an in-progress match that was paused (cold start, re-entry, reload) started with `running=false`, and nothing ever set it back (`resumed` only clears `pausedAt`). `paused` (`running && !!pausedAt`) then read false: the toggle offered PAUSE on a paused match (tapping it errored), the clock stayed frozen after a resume because no interval ran, and mobile's auto-end at 00:00 (which requires `running`) never fired. `running` now means "started and not ended", independent of pause (`!!startedAt`); `paused` still carries the pause. The test that pinned `running=false` for a paused mount was rewritten to assert the corrected state, and new cases cover resume-then-tick, resume-then-reach-zero and pause-again after a paused mount (`use-session-match-timer.test.ts`).
- `apps/mobile/components/match-flow/steps/live-step.tsx`: the 10 s time-warning haptic now also requires an unpaused clock, so re-entering a match paused inside its last 10 s does not buzz until it resumes. Tests: `apps/mobile/__tests__/components/match-flow/live-step-auto-end.test.tsx` ("LiveStep mounted into a paused match": RESUME shown, resume tap ticks and auto-ends once, opponent resume broadcast auto-ends once, 00:00 held while paused).
- Web session live steps (`fighter-live-step.tsx`, `timekeeper-live-step.tsx`) are unchanged but benefit: a reload into a paused session match now shows Paused / Resume and ticks after resume. Note that web auto-end does not check `paused`, so a web step mounted into a match paused at exactly 00:00 now ends it on mount (matching what an already-mounted web step does at 00:00), where before it froze.

### Mobile: timed match auto-ends at 00:00 again (jits-2y8i)

JS-only, OTA-eligible for runtime 0.3.0 (no native dependency, `app.json` or config change).

**Fixed**
- `apps/mobile/components/match-flow/steps/live-step.tsx`: a timed match never auto-ended at 00:00. The auto-end effect listed `handleEnd` in its deps, and `handleEnd` is a new function every render while the timer keeps re-rendering every second at zero, so the first tick inside `AUTO_END_DELAY_MS` cancelled the armed timeout and a one-shot guard stopped it re-arming: the match sat LIVE at 00:00 and `match_ended` was never sent. The effect now reads `handleEnd` through a ref and keys only on whether an auto-end is due (zero, running, not paused, no pause/resume in flight, not already ended). A pause at 00:00 holds the auto-end and resuming re-arms it; the opponent's `match_ended`, a manual END MATCH and unmount can never double-fire it. Test: `apps/mobile/__tests__/components/match-flow/live-step-auto-end.test.tsx` (real match timer under fake timers, forced re-renders inside the delay).

### Web: match detail page + inline video viewer (jits-5tj9.9, jits-8t0m)

**Added**
- `/matches/[id]` (`apps/web/app/(app)/matches/[id]/`): `page.tsx` (sync, Suspense + skeleton), `match-detail-content.tsx` (async server read via `getMatchDetailView`, `notFound()` on `MATCH_NOT_FOUND`, inline "You can't view this match" / "Couldn't load this match" panels, per-video server-side signing via `getMatchVideoPlaybackResult` for every non-processing video, per request and never cached across users), `match-result-header.tsx` (WIN / LOSS / DRAW / NO RESULT verdict, ranked ELO delta with before and after (hidden when the delta is unknown) or "Casual, unrated", amber DISPUTED or muted VOIDED / CANCELLED chip, opponent row with a circular avatar linking to `/athlete/<id>`, meta row with a mono date), `match-video-card.tsx` (client: poster or placeholder, angle label, Watch mounts an inline `<video controls playsInline preload="metadata">` and calls `play()` so iOS Safari needs no second tap; a playback error re-signs silently and resumes at the same position, the budget is refunded only after 2s of real progress past the resume point and capped at 2 silent re-signs per mount, otherwise "Couldn't play this video" with Try again; processing, file missing and unavailable states; only the first watchable card gets the Signal Red Watch), `match-video-card-parts.tsx` (poster, panels, actions), `match-video-state.ts` (phase rules shared by server and card), `match-detail-states.tsx`, `not-found.tsx` ("Match not found" / "It may have been cancelled or removed." / Back). Tests colocated (`*.test.ts(x)`).
- `apps/web/e2e/smoke.spec.ts`: unauthenticated `/matches/<uuid>` redirects to `/login`.

**Changed**
- Match history rows link to `/matches/<id>`: Profile Recent Matches and athlete Head-to-Head (`app/(app)/profile/profile-history-list.tsx`), Stats history (`app/(app)/profile/stats/match-history-list.tsx`) and Home "Me" scope (`components/domain/recent-activity-section.tsx`). "All" scope rows stay unlinked. Each row's accessible name is "Open match vs <name>, <outcome>[, <signed delta> when ranked]" via `apps/web/lib/match-row-label.ts`; `MatchCard` takes an optional `ariaLabel`. Tests added for each.

**Fixed**
- `apps/web/components/domain/video-analysis-viewer.tsx` (jits-8t0m): signs through `getMatchVideoSignedUrlResult` (normalized_path ?? storage_path) instead of reading `match_videos.storage_path` directly, so a WebM upload plays its normalized MP4. Test: `components/domain/video-analysis-viewer.test.tsx`.

### Tooling: match-loop scenario E17, match video history (jits-5tj9.10)

LOCAL stack only; no app code, no service role.

**Added**
- `tools/match-loop/scenarios/extended/e17-match-video-history.ts` (registered in `scenarios/index.ts`, extended tier): a C1-style decisive match, then one seeded recording per athlete; the match detail is opened from Home ("Me" scope), Profile Recent Matches, Demo Red's head-to-head, Stats history and Past Match Videos, each checked to be THIS match (marker "Match detail vs Demo Red" plus both seeded `match-video-watch-<videoId>` buttons, labelled "Watch your recording" / "Watch Demo Red's recording"); Watch on Red's recording must reach "Video state: loaded" with no player error panel; Blue stays live throughout. Oracles `db:video-rows`, `db:video-objects`, `ui:detail-from-{home,profile,athlete,stats,past-videos}`, `ui:video-cards-labelled`, `ui:player-loaded`, `ui:no-error-panel`, `db:blue-still-live-after-history`, `ui:live-pill-after-history`, `harness:seeded-videos-removed`. Home and Profile are pulled to refresh first (tab refocus refetch is throttled to 30 s).
- `tools/match-loop/lib/video-seed.ts`: `seedMatchVideo` signs in as the uploader with the publishable key (bot key guard + local-API check), uploads the fixture to `<matchId>/<athleteId>/<unix_ms>.mp4` via `buildMatchVideoStoragePath` and writes the row with `upsertMatchVideo`; `removeSeededVideo` deletes the row and the object as the same uploader and signs out with LOCAL scope (a global sign-out as Blue would kill the simulator's session).
- `tools/match-loop/sim/match-detail.ts`: page objects for the history entry points, the detail marker, Watch buttons and the player state marker. Every tap target is scrolled into the band between the header and the tab bar first (a row under the tab bar taps a tab), tabs are proven by a tab-only element, the Home "Me" scope is proven by its "View all" link, and the athlete entry is reached independently (Stats, detail, opponent row).
- E17 upload-cap hygiene: the backend caps uploads at 10 per athlete per rolling 24h from the append-only `public.video_upload_events` ledger (a row DELETE does not refund), so E17 deletes its own ledger rows through the local psql at cleanup, checks the remaining budget before seeding, and maps a P0001 `upload_rate_limited` refusal to an `env_error` with the reason. `removeSeededVideo` verifies the row delete returned exactly one row. Documented in `tools/match-loop/LOOP.md` (known harness facts).
- `tools/match-loop/fixtures/video/sample-3s.mp4`: 3 s, 34 KB, H.264 Constrained Baseline + AAC, faststart (ffmpeg command in `lib/video-seed.ts`).
- `tools/match-loop/tests/video-seed.test.ts` (added to `npm run match-loop:test`).

**Changed**
- `tools/match-loop/config.ts`: `assertBotKey` is exported (unchanged logic) so the seed client applies the same key guard.

### Mobile: match detail screen + player hardening (jits-5tj9.7)

JS-only, OTA-eligible for runtime 0.3.0 (expo-av and expo-image are already in the build; no native dependency, `app.json` or config change).

**Added**
- `apps/mobile/app/(app)/match-detail/[matchId].tsx`: pushed "Match" screen for any past match (registered in `apps/mobile/app/(app)/_layout.tsx`). Result plate (WIN / LOSS / DRAW / NO RESULT, signed ELO delta in mono: green only for a gain, red for a loss, amber for a draw; `before → after`; "Casual, unrated" for casual), amber DISPUTED badge and muted VOIDED / CANCELLED chips, date + RANKED/CASUAL + length + how it ended, an opponent row that opens their profile, and one card per recording labelled by angle ("Your recording" / "<Name>'s recording") with poster or placeholder. Only the first watchable card gets the red Watch; processing videos show an amber UPLOADING / PROCESSING chip and a disabled button; failed-status videos keep Watch with a note. Loading skeleton, no-video plate, and not-a-participant / not-found / error-with-retry panels. Pull-to-refresh and a refetch on regaining focus keep the loaded match on screen. It is a plain pushed screen: it never calls `useArenaMatchScreen`, so opening it leaves live state alone. Amber (draw, DISPUTED, processing chip) is amber-600 on light and amber-500 on dark for contrast; the opponent avatar is circular. Posters are cached by video id so a refetch's fresh signed URL does not flash. testIDs: `match-detail-screen` (a 1x1 accessible harness marker, label "Match detail vs <name>", "Match detail" before load), `match-video-card-<id>`, `match-video-watch-<id>` (each Watch button), `match-detail-loading|no-video|not-participant|not-found|error`.
- `apps/mobile/lib/match-detail/use-match-detail.ts` (`useMatchDetail`), `apps/mobile/lib/match-detail/use-video-playback.ts` (`useVideoPlayback`), `apps/mobile/components/match-detail/` (`match-result-header`, `match-status-badge`, `match-meta-row`, `opponent-link-row`, `match-video-section`, `match-video-card`, `match-video-status`, `watch-button`, `match-detail-states`, `video-state-panel`, `harness-marker`, `use-amber`).
- Tests: `apps/mobile/__tests__/screens/match-detail.test.tsx`, `apps/mobile/__tests__/lib/match-detail/use-match-detail.test.tsx`.

**Changed**
- `apps/mobile/app/(app)/video/[id].tsx`: reads through `getMatchVideoPlaybackResult` (normalized MP4 preferred, signed poster passed to expo-av). Distinct panels for no row ("Video unavailable", Back), still uploading ("Still uploading", Try again, no player mounted), storage miss ("Video file not found", Back) and any other failure ("Couldn't play this video", Try again). A player error re-signs silently, remounts on the new URL and seeks back to the last position. Bounded: a second error before playback has moved 3s past the resume point shows the retry panel, at most 2 silent re-signs happen per screen (only Retry resets that), and errors while a sign is in flight are ignored. A route with no id shows "Video unavailable". New `video-player-state` accessible 1x1 harness marker with label "Video state: loading|loaded|error|absent|processing|missing" for the match-loop harness; new testIDs `video-processing`, `video-file-missing` (existing `video-load-failed`, `video-unavailable` kept). Tests: `apps/mobile/__tests__/screens/video-playback.test.tsx`.

### Mobile: every match history row opens match detail; Past Match Videos overhaul (jits-5tj9.8)

JS-only, OTA-eligible (no native dependency or config change). Pushes `/(app)/match-detail/<matchId>`, the screen S2 (jits-5tj9.7) adds; ship both together.

**Added**
- `apps/mobile/lib/match-detail/href.ts`: `matchDetailHref(matchId)`, the one builder of the match detail route.
- `apps/mobile/lib/profile/use-my-match-videos.ts`: `useMyMatchVideos(athleteId)` on `getMyMatchVideos` (limit 100, cached, `ok: false` becomes the hook's `error`).
- `apps/mobile/lib/cache/use-refocus-refetch.ts`: `useRefetchOnRefocus` (refetch when a tab regains focus, skipping the first focus and throttled to once per 30s per screen, `REFOCUS_REFETCH_MIN_MS`, so tab switches and back navigation do not re-run the reads or re-toast an offline error; pull-to-refresh stays unthrottled) and `usePullToRefresh` (the pull spinner shows only for a pull, not for a silent focus refetch).
- "View match details" text link on the match wizard summary step when there is no video id and none is uploading (a reopened completed or disputed match), pushing the detail screen (`components/match-flow/steps/summary-step.tsx`, new `matchId` prop passed from `match-step-renderer.tsx`).
- `ParticipantRow` (`components/ui/elo-system/participant-row.tsx`) takes an optional `testID`.
- `apps/mobile/components/profile/history-row-action.tsx`: `HistoryRowAction` (ranked ELO delta + chevron), shared by the Profile Recent Matches and athlete head-to-head rows.

**Changed**
- Home Recent Activity ("Me" scope), Profile Recent Matches, Stats full history and the athlete page head-to-head rows all open the match detail screen, with accessibility labels "Open match vs <name>" and a trailing chevron. The "Match details coming soon" toast is gone. "All" scope rows stay non-pressable (they can be other athletes' matches). Home "Me" rows now show Ranked/Casual next to the date.
- `components/match-card.tsx`: optional `accessibilityLabel` (defaults to "Open match vs <opponent>" when pressable) and a chevron when pressable.
- `components/profile/past-match-videos.tsx`: one row per match (both uploaders grouped, "2 videos"), includes disputed matches and failed-status videos, no 10-video cap, subtitle flags "Disputed" / "Processing", first 5 with a "Show all (N)" / "Show fewer" toggle, rows open the match detail screen (label "Open match video vs <name>", testID `past-video-row-<matchId>`). A failed load shows a "Couldn't load your videos. Tap to retry." row instead of hiding, and it stays up through the retry until a load succeeds (`useMyMatchVideos` keeps the last error). An empty list shows "No match videos yet. Record your next match to watch it here." (testID `past-videos-empty`, product decision overriding spec 5.1); only cold-loading renders nothing.
- Home and Profile refetch when their tab regains focus; Profile's pull-to-refresh and focus refetch reload the videos list too.

**Removed**
- `apps/mobile/lib/profile/use-athlete-videos.ts` (its only consumer moved to `useMyMatchVideos`).

Tests: `__tests__/lib/match-detail/href.test.ts`, `__tests__/components/profile/past-match-videos.test.tsx`, `__tests__/lib/profile/use-my-match-videos.test.tsx`, `__tests__/lib/cache/use-refocus-refetch.test.tsx`, `__tests__/screens/match-history-rows.test.tsx` (new); `dashboard.test.tsx`, `profile.test.tsx`, `recent-activity-section.test.tsx`, `upload-status-visibility.test.tsx` (updated).

### Shared: match detail + video playback data layer (jits-5tj9.6)

**Added**
- `packages/shared/src/api/queries.ts`, new "Match detail view (history + playback)" section (all `Result`-shaped, never throw):
  - `getMatchDetailView(supabase, matchId, viewerAthleteId)`: `get_match_details` including its `videos` (failed kept, deleted never present), split into `me` / `opponent`, viewer's video first, per-video `playability`, `angle_label`, and a best-effort signed `poster_url` (thumbnail keys are storage keys, `http` values pass through, signing failure is `null`). A non-UUID id returns `MATCH_NOT_FOUND` without a round trip; a viewer with no participant row (timekeeper) gets `NOT_PARTICIPANT`.
  - `getMatchVideoPlaybackResult(supabase, videoId, expiresInSeconds = 3600)`: signed `normalized_path ?? storage_path` plus poster, status and playability; a malformed id, no row, a `deleted` row or no path is `ok: true, null`; a storage "Object not found" (404 when a status code is present, never "Bucket not found") is `VIDEO_FILE_MISSING`.
  - `getMyMatchVideos(supabase, athleteId, { limit })`: every non-deleted video in the caller's matches (both uploaders, failed and disputed included) grouped one item per match, newest first, enriched from `get_match_history` and, for matches missing from it, up to 20 `get_match_details` calls; no video is ever dropped (when exactly `limit` rows return, the oldest group may be undercounted, documented in the JSDoc).
- `packages/shared/src/utils/match-video.ts`: `videoPlayability`, `videoAngleLabel`, `sortMatchVideosForViewer`, `formatVideoDuration` (exported from `@jits/shared/utils`).
- `packages/shared/src/api/errors.ts`: `MATCH_NOT_FOUND` and `VIDEO_FILE_MISSING` codes; hint `match_not_found` maps to `MATCH_NOT_FOUND`.
- Tests: `packages/shared/src/api/match-detail-view.test.ts`, `packages/shared/src/utils/match-video.test.ts`, `errors.test.ts`. Existing `getMatchDetails`, `getMatchVideoSignedUrl`, `getMatchVideoSignedUrlResult` and `getAthleteVideos` are unchanged.

### Web: session match confirm-step parity with mobile

**Fixed**
- `apps/web/app/(app)/session/[id]/match/[matchId]/steps/match-summary-step.tsx`: after confirming, a secondary "Continue without waiting" link appears after 20s (`LEAVE_AFTER_MS`, same timing and copy as mobile) so an opponent who leaves cannot hold the athlete on the step; it moves on to the match-recorded screen, like mobile's move to its summary.
- Same file: a failed `confirmMatchResult` now re-reads the match + confirmations from the DB before erroring. The UI stays in its confirmed state while it checks (no flash back to Confirm/Dispute). A disputed (or both-confirmed) match advances, an own confirmation that did land shows the waiting state and re-broadcasts `result_confirmed`, and only an unexplained failure toasts the error, now with a "Retry" action (dismissed when the step advances or unmounts) and restarts the 20s leave clock on the next confirm.
- Same file: the ranked copy said "ELO will update on confirmation", but ELO is applied when the result is recorded. It now matches mobile: "Ranked. ELO already applied. Disputes are reviewed by an admin." Tests: `apps/web/.../steps/match-summary-step.test.tsx`.

### Mobile: match-flow review nits (follow-up to match sync reliability)

JS-only, OTA-eligible for runtime 0.3.0 (no native dependency, `app.json` or config change).

**Fixed**
- Mobile: an opponent's cancel during the ready check could toast "Match cancelled" and navigate twice (the ready step exited on its own, then the reconciler read `status=cancelled` and exited again). `ReadyStep` now leaves through the wizard's single `exitCancelled` path (passed as `onCancelledRemotely`, like the weight step), which marks the wizard exiting so the reconciler stays quiet.
- Mobile: a `voided` match (an admin voiding a disputed result, ELO reverted) was unhandled. `lib/match-flow/reconcile.ts` now exits it like a cancelled match, from every step with a "Match voided" toast; an athlete already on the summary (whose verdict and rating change are no longer true) is taken out on the next re-sync (a `matches` row UPDATE or returning to the foreground; the summary step does not poll or hold a channel); `voided` ranks as terminal so a stale read cannot un-void it. `lib/match-flow/step-router.ts` mounts a voided match on the summary (its only action is the exit), never on the weight step.
- Mobile: the live step's DB pause re-sync could apply a read that straddled a pause or resume already applied on the device (own tap or the opponent's broadcast), re-pausing a running timer (or restarting a paused one) until the next poll, up to 10 s. New `apps/mobile/lib/match-flow/use-pause-resync.ts` records every applied pause/resume and ignores a DB read older than one of them (`total_paused_duration` orders reads against resumes). An equal-total disagreement (which may instead be a real resume that added 0 s, for a pause under 0.5 s, whose broadcast was lost) is held back only within 3 s of the last applied change, and the hook re-evaluates every reconciler snapshot (new `subscribeSnapshot` on the match sync context, fired even for an identical read), so the timer can never stick paused or running.
- Mobile: tapping Resume on a match the opponent had already resumed (broadcast missed) got `MATCH_NOT_PAUSED` and only a "Couldn't resume" toast, leaving the timer paused. `use-live-controls.ts` now re-reads the match and applies the running state.

**Tests**
- `exit-navigation.test.tsx` and `upload-status-visibility.test.tsx` now mock `getMatchConfirmations` (the reconciler read it through an unmocked export and swallowed the throw); each asserts the mount-time reads hit the mocks. New `__tests__/lib/match-flow/use-pause-resync.test.tsx` and `__tests__/lib/match-flow/use-live-controls.test.ts`; ready-cancel-once and voided cases in `wizard-reconcile.test.tsx`, `reconcile.test.ts` and `step-router.test.ts`.

### Tooling: match-loop bot speaks the Team A match protocol (P0.4)

**Added**
- `tools/match-loop/tests/protocol.test.ts`: pins the bot to the app protocol (the app's `SEND_GRACE_MS`, `READY_REPEAT_MS` and confirm delay read from source, every session-match event validated and bound, `match_disputed`, repeated `ready_signal`, and the confirm-step decision table: a `completed` row alone never finishes confirm). Run by `npm run match-loop:test`.
- The bot now runs an app-equivalent DB reconciler (`MatchSide.reconcile`): re-reads `getMatchDetails` + `getMatchConfirmations` on every step change, every step channel SUBSCRIBED, every `match-row:<id>` UPDATE (whole match) and a poll from the app's own `pollIntervalFor`; snapshots are interpreted with the app's `targetFor` (imported from `apps/mobile/lib/match-flow/reconcile.ts`). Traced as `reconcile`.

**Changed**
- `tools/match-loop/bot/match-side.ts`: the weight step mounts a channel and leaves on `match_cancelled`; ready repeats `ready_signal` every 3s until the opponent's arrives and also goes live / exits from a DB snapshot; `timer_started`, `match_cancelled`, `match_ended`, `result_submitted` and the new `match_disputed` sends are awaited (bounded by `SEND_GRACE_MS`) before the step changes, like the app; `dispute()` broadcasts `match_disputed`; the new `waitConfirmDone()` (replaces `waitOpponentConfirmed`) leaves confirm only on the opponent's `match_disputed`, both confirmations (broadcast, 1.5s later, or DB rows) or a `disputed` row, never on `completed`; `waitDisputeSignal()` is broadcast-only. The old `match-complete:` completion listener is gone.
- `tools/match-loop/bot/protocol.ts`: re-exports `settleWithin`, `targetFor`, `pollIntervalFor`, `MATCH_STEPS` from the app; `APP_TIMING` constants.
- Scenarios: `bothConfirm` asserts the bot's confirm outcome and that Blue's `result_confirmed` reached the spy; C6 expects Blue's `match_disputed` (spy payload, Red's confirm channel, Red leaves confirm on it) and is no longer an expected failure; E3B expects the weight channel to receive the cancel (no longer an expected failure); E6 expects Blue on confirm after foregrounding (no longer an expected failure); E7 expects the relaunch to land on confirm and both to confirm; E8 lets the bot finish confirm from the DB after the outage.
- `tools/match-loop/run.ts`: the protocol oracle no longer waves through unknown event names containing "disput" (`match_disputed` is validated now).
- Review follow-up: the cancelled `ReadyOutcome` carries `via` (`broadcast` / `weight_channel` / `reconciler`); C5 hard-asserts `protocol:blue-sent-match_cancelled` on the spy (via recorded as informational), so the DB reconciler cannot mask a lost cancel broadcast; `bothConfirm` hard-asserts that the bot's confirm channel received Blue's `result_confirmed` (`MatchSide.confirmReceivedOnChannel()`; informational in E7 and E8); new core scenario `tools/match-loop/scenarios/core/c6b-red-disputes.ts` (C6B: Red broadcasts `match_disputed` BEFORE the dispute RPC, a deliberate harness-only reorder via `MatchSide.disputeBroadcastOnly()` + `disputeRpcAfterBroadcast()`, so the row is still `completed` and unconfirmed and Blue's DB reconciler cannot move Blue; Blue must reach the summary within 3s, then the RPC and the DB oracles; the summary verdict is informational); a test that loading the bot pulls in no React / React Native / Expo module.

### Mobile/Web: Arena reliability (jits-1o4l, jits-celf, jits-yiwx, jits-ef2a)

JS-only, OTA-eligible for runtime 0.3.0 (no native dependency, `app.json` or config change). Web ships with it from main.

**Fixed**
- Mobile: an expired outgoing challenge left the "Waiting for <name>" plate stuck until a relaunch (jits-1o4l). `apps/mobile/lib/arena/use-arena-challenge.ts` now treats every status that cannot become a match (`declined`, `cancelled`, `expired`, anything unknown) as terminal on the challenger side, toasts "Your challenge to <name> expired." for an expiry, and also clears the plate on its own at `expires_at` (timer plus a re-check on every return to the foreground). Cancel on the plate always resolves: a cancel that changed no row (the challenge was already over) clears the plate, or joins the match if the opponent had just started it; an `RLS_VIOLATION`, or a failed cancel of a locally expired challenge, clears it too; only a plain network failure on a live challenge keeps it.
- Mobile + web: stale pending challenges no longer hold the 3-pending cap for 7 days (jits-celf, frontend mitigation; the backend sweep is a separate bead). The athlete's OWN outgoing pending challenges older than the 10-minute Arena freshness window are withdrawn on bootstrap mount, on going live and on return to the foreground (mobile via `use-pending-challenge-recovery.ts`, web via `apps/web/hooks/use-arena-challenge.ts` on mount, on going live / leaving a match and on tab `visibilitychange`). The challenge on the athlete's own waiting plate is never swept. A `MAX_PENDING_CHALLENGES` insert withdraws stale ones and retries exactly once; if still refused, mobile shows the cap plate (new copy: "Unanswered challenges clear automatically after 10 minutes, so try again shortly.") and web toasts the same explanation. The roster is re-read after a sweep that withdrew something.
- Mobile live-state nits (jits-yiwx): `use-arena-live.ts` seeds its committed state from `initialRanked`, so a stale `looking_for_ranked = true` is actually cleared on a cold launch straight into a match and on a silent-push background launch (it previously stayed true all match, challengeable from web); a prompt that is up when a match starts by another route (deep link) is dropped instead of held, and recovery re-reads after the match and re-offers it only if still fresh with its challenger in the lobby; recovery marks a challenge offered only once the prompt was really raised (`offerIncoming` now resolves a boolean). Documented: watching the match video from the summary step keeps the athlete offline until they leave the match screen.
- Mobile a11y (jits-ef2a): the challenge prompt exposed only "Bottom Sheet" to VoiceOver/idb, so Accept/Decline were unreachable. `apps/mobile/components/arena/challenge-prompt-sheet.tsx` sets `accessible={false}` on the `BottomSheetModal` (gorhom made its content container an accessible leaf labelled "Bottom Sheet") and swaps the stock background (an accessible "adjustable" element) for a purely visual one (top corners 8px, the brand modal cap, was gorhom's 15px). The `challenge-prompt` container keeps its testID and is `accessibilityViewIsModal`; "Accept challenge" / "Decline challenge" are individually reachable buttons.

**Added**
- `@jits/shared/constants`: `ARENA_CHALLENGE_FRESH_MS` (10 minutes); mobile's `PENDING_PROMPT_MAX_AGE_MS` now aliases it.
- `@jits/shared/api/mutations`: `isStaleOutgoingChallenge()` and `cancelStaleOutgoingChallenges()` (own rows only, pending-guarded so an accept landing in between is never cancelled, skips a `keepChallengeId`). Tests: `packages/shared/src/api/arena-challenges.test.ts`.
- `apps/mobile/lib/arena/arena-store.ts`: `notifyStaleChallengesCancelled()` (roster refresh after a sweep).

**Changed**
- `cancelChallenge()` returns `Result<{ cancelled: boolean }>` (whether a row changed) and takes `{ onlyIfPending }`; `createChallenge()` also returns `expiresAt`. Existing callers only read `ok`.

### Mobile: match sync reliability (jits-wfpo, jits-bh2v, jits-vh7m, jits-bmei, jits-mzfu)

The match wizard advanced only on per-step `session-match:<id>` broadcasts (`postgres_changes` on `matches` never fire: the table is not in the realtime publication), so any missed broadcast stranded an athlete. The DB is now the backstop. JS-only (no native, `app.json`, dependency or metro/babel change), so OTA-eligible for runtime 0.3.0.

**Added**
- `apps/mobile/lib/match-flow/reconcile.ts`: pure mapping from a DB snapshot (status + confirmations) to a wizard action. `cancelled` exits like `match_cancelled`, `in_progress` goes live, `completed` goes to confirm until both `match_confirmations` rows exist (then summary; `completed` is set at record time, so it never means "confirmed"), `disputed` goes to summary. Forward-only, with one initial summary -> confirm correction for an athlete who never confirmed.
- `apps/mobile/lib/match-flow/use-match-reconciler.ts`: re-reads `getMatchDetails` + confirmations on step change / mount, app foreground, every step-channel SUBSCRIBED (join and rejoin), a `matches` row UPDATE (dormant until the backend publishes the table), and a poll only on waiting steps (ready, result, confirm every 4s; live every 10s; paused in the background). One fetch in flight, one trailing fetch, stale reads dropped.
- `apps/mobile/lib/match-flow/use-wizard-sync.ts`: the wizard's step state (now monotonic) plus reconciler wiring; stops the recorder before leaving live, rebuilds the confirm verdict from the stamped outcome when `result_submitted` was missed, refreshes on summary.
- `apps/mobile/lib/match-flow/match-sync-context.tsx`: `useStepMatchSync` (per-step channel that reports its status to the reconciler), `SEND_GRACE_MS`.
- `@jits/shared`: `getMatchConfirmations()` query; `SESSION_MATCH_EVENTS.MATCH_DISPUTED` (`match_disputed {athlete_id}`) with `onMatchDisputed` / `broadcastMatchDisputed`; `useSessionMatchSync` `onStatus` param; `settleWithin()`. Additive; web unaffected.
- Confirm step: after confirming, "Continue without waiting" appears after 20s so an opponent who leaves cannot hold this athlete on the step (result and ELO are already final at record time).
- Summary step: a disputed match explains that an admin will review it.

**Fixed**
- URGENT (live since the backend published `matches` to realtime, jr_be 20260925120100): the confirm step skipped straight to the summary without anyone confirming, and disputing became impossible, because `use-match-completion.ts` treated a `matches` UPDATE to `completed` (and a `completed` status at mount) as "both confirmed", while `record_match_result` sets `completed` at RECORD time. Mobile now advances only on `disputed` or a `match_confirmations` row from both athletes; the row UPDATE only triggers a re-read. Web parity in `apps/web/app/(app)/session/[id]/match/[matchId]/steps/match-summary-step.tsx` (`isConfirmStepDone`; re-reads match + confirmations on mount, on every row UPDATE and every 5s while waiting on the opponent). Tests: `apps/mobile/__tests__/components/match-flow/wizard-reconcile.test.tsx`, `apps/web/.../steps/match-summary-step.test.tsx`.
- Dispute never reached the other athlete (jits-wfpo): the disputer now broadcasts `match_disputed` (awaited) and the other side moves to the summary with a toast; the confirm poll catches a missed one. Web's session summary step sends and handles it too.
- Cancel during the opponent's weight step was lost (jits-bh2v): the weight step now listens for `match_cancelled`, and the reconciler exits on `cancelled` at the next step mount.
- Backgrounded athlete stranded after the opponent recorded (jits-vh7m): foreground re-sync moves them on (live or result -> confirm).
- Missed `result_confirmed` after a realtime reconnect (jits-bmei): the rejoin and the confirm poll read `match_confirmations` and advance to summary.
- `result_submitted` lost when the step unmounted right after sending (jits-mzfu): the session-match channel now uses broadcast acks and result, `match_ended`, `timer_started`, `match_cancelled` and dispute sends are awaited (bounded by `SEND_GRACE_MS`) before the step unmounts.
- Two ready athletes could wait on each other forever when a `ready_signal` was sent before the other's ready step joined: a ready athlete now repeats it every 3s until the opponent's arrives.
- The live step applies a newer pause state from a re-sync.

**Removed**
- `apps/mobile/lib/match-flow/use-match-completion.ts`: its `completed` trigger skips confirmation now that `matches` is published (the status flips at record time); superseded by the reconciler.

**Tests**
- New: `apps/mobile/__tests__/lib/match-flow/reconcile.test.ts`, `use-match-reconciler.test.ts`, `awaited-sends.test.tsx`, `apps/mobile/__tests__/components/match-flow/wizard-reconcile.test.tsx`, `apps/web/.../steps/match-summary-step.test.tsx`; shared additions in `session-match-channel.test.ts`, `use-session-match-sync.test.ts`, `queries.test.ts`.
- `upload-survives-remount.test.tsx` now drives the summary through the reconciler's row listener (with both confirmations) instead of the deleted hook, and gives its first cold live render a 5s budget (it measured ~1s on a cold jest cache under a full parallel run).

### Mobile: v0.3.0 TestFlight release

**Changed**
- `apps/mobile/app.json` `expo.version` 0.2.0 -> 0.3.0. This build carries native changes since build 21 (Instagram Reels module + config plugins), so the version bump forks `runtimeVersion` (policy `appVersion`) and later OTA updates target only 0.3.0 binaries, never build 21's older native module set. Ships the Arena-only app (jits-gewv), notification bell fix (jits-iddq) and app-wide live + LIVE/bell headers (jits-pplr) against hosted Supabase.

### Tooling: mobile match-flow verification harness (match-loop)

An end-to-end harness that drives the real iOS simulator app as Demo Blue (via idb) against a headless Demo Red / Demo Green opponent bot speaking the app's own realtime protocol, then checks the database, the UI, the bot trace and the Metro log. LOCAL stack only. The app-side changes are JS-only (testIDs, one copy line), so OTA-eligible.

**Added**
- `tools/match-loop/` (not a workspace; own `tsconfig.json`): `config.ts` (hard local-only guards: API `127.0.0.1:54321`, a fixed local DB target with PG* env vars stripped, every Expo dotenv file pointed at the local stack, publishable bot key, `supabase_realtime_*` container), `bot/` (opponent + per-step match side with strict/lenient channel fidelity and human/fast timing, spy socket, JSONL trace), `sim/` (idb + simctl drivers, page objects), `oracle/` (DB, UI, Metro log), `fixtures/reset.ts`, `preflight.ts` (incl. a runtime check that the simulator app is on the local realtime), `scenarios/` (core C1-C6, extended E1-E16 + E3B; E13 documented as not implemented), `run.ts` (`result.json`, fingerprints, `known` via beads, history), `LOOP.md` (unattended loop runbook), `local.config.example.json`.
- Root `package.json`: devDependency `tsx`; scripts `match-loop`, `match-loop:typecheck` and `match-loop:test` (guard tests in `tools/match-loop/tests/guards.test.ts`: `assertSafe`, `psqlEnv`, `activeEnvValue`, redaction).
- The runtime "simulator app is on the local stack" proof (`tools/match-loop/bot/app-on-local.ts`) runs in preflight and at the start of every scenario.
- `packages/shared/src/hooks/session-match-channel.ts`: the in-match realtime protocol extracted framework-free (`createSessionMatchChannel`, `SESSION_MATCH_EVENTS`, `sessionMatchTopic`). `useSessionMatchSync` now wraps it with unchanged behaviour (web unaffected); `send` returns realtime-js's status for non-React callers. Test: `session-match-channel.test.ts`.
- Mobile testIDs (JS-only): wizard step marker `match-step-<step>` with accessibility label "Step N of 8, <Label>" (the duplicate visual step name is hidden from VoiceOver), `weight-confirm`, `ready-button`, `ready-panel-you|opponent` (with "Opponent, ready" labels), `live-pause-toggle`, `live-end`, `result-outcome-*`, `result-winner-<id>`, `result-submission-<code>`, `result-finish-time`, `result-record`, `confirm-result`, `confirm-dispute`, `confirm-verdict`, `dispute-reason|submit|back`, `summary-verdict|elo-delta|exit|done`, `wizard-error-exit`, `login-email|password|submit`, `arena-waiting-plate`, `challenge-prompt`.
- A third LOCAL-only test account, `demo-green@elorated.dev` (active, 170 lbs, ELO 1000, seed password), created with jr_be's seeding engine; used for mid-match challenge and 3-cap scenarios. Not present in any hosted environment.

**Changed**
- Confirm step copy (`apps/mobile/components/match-flow/steps/confirm-step-panels.tsx`): "Ranked. ELO updates on confirmation." was wrong (ELO is applied when the result is recorded); now "Ranked. ELO already applied. Disputes are reviewed by an admin."
- `.gitignore`: ignores `tools/match-loop/.runs/`, `tools/match-loop/local.config.json`, and every `.env*` file or backup at any depth except `*.example` templates.

### Mobile: notification bell opens again

**Fixed**
- The notification bell did nothing when tapped. `apps/mobile/components/notifications/notification-panel.tsx` called gorhom's `dismiss()` on a sheet that was not showing (on first render, and again after a backdrop tap / pan-down had already closed it), which leaves `BottomSheetModal` stuck in DISMISSING so every later `present()` tore straight down. It now only dismisses a sheet it presented that has not closed itself, and sets `enableDynamicSizing={false}` so the fixed 65% list is not sized to a sliver. Regression test: `apps/mobile/__tests__/components/notifications/notification-panel.test.tsx`.

### Mobile: stay live across the app, with a LIVE signal in the header (jits-pplr)

Being live in the Arena now persists across Home, Arena, Rankings and Profile, the header shows it on every screen, and incoming challenges reach a live athlete wherever they are. Mobile only; JS-only, so OTA-eligible (no `app.json`, native, dependency or metro/babel change).

**Added**
- `apps/mobile/lib/arena/arena-bootstrap.tsx`: `<ArenaBootstrap />`, mounted once beside the Stack in `app/(app)/_layout.tsx` for an active athlete (keyed by athlete id). The single owner of `useArenaLive`, `useLobbyPresence`, `useArenaChallenge`, pending-challenge recovery and the `ChallengePromptSheet`.
- `apps/mobile/lib/arena/arena-store.ts`: module-level external store (`useArenaState`, `useIsArenaLive`), stable `arenaActions` delegating to the registered owner, the roster-correction hand-off, and `takeArenaOfflineBeforeSignOut()`.
- `apps/mobile/lib/arena/use-pending-challenge-recovery.ts`: reads `getPendingChallengesForAthlete()` at mount, on going live and on return from the background; offers the newest incoming challenge that is unexpired, at most 10 minutes old and whose challenger is in `lobby:online` (only while live, never over an open prompt, each once), and restores the athlete's own fresh outgoing challenge so the accept broadcast still lands.
- `apps/mobile/components/layout/live-header-signal.tsx`: `LivePill` shown only while live; taps through to the Arena (static on the Arena itself).
- `apps/mobile/components/layout/brand-header.tsx`: the Home / Rankings wordmark header (wordmark left; LIVE signal then notification bell right), replacing two inline copies.
- `useArenaChallenge` gains `offerIncoming` / `restoreOutgoing` and remembers answered or withdrawn challenges so a stale read cannot re-raise one.
- Tests: `__tests__/lib/arena/arena-store.test.ts`, `arena-bootstrap.test.tsx`, `use-pending-challenge-recovery.test.ts`, `__tests__/components/layout/live-header-signal.test.tsx`, `__tests__/screens/profile.test.tsx`; new lifecycle and recovery cases in `use-arena-live.test.ts` and `use-arena-challenge.test.ts`.

**Changed**
- Live lifecycle: switching tabs no longer takes the athlete offline. Entering a match takes them offline (flag and presence) and leaving the match screen by any exit restores live if they were live going in; no challenge prompt is raised or offered while a match screen is mounted (`useArenaMatchScreen()` counter in `arena-store.ts`, closes jits-u12o). Backgrounding still clears both signals; foregrounding restores live wherever the athlete lands if the background is what took them down, except mid-match, where the intent waits for the match to end; a failed restore says so in a toast. Launch with `looking_for_ranked` true resumes live, but only in the foreground: a background cold launch (silent push) parks the intent until the first "active". Sign-out clears `looking_for_ranked` before `supabase.auth.signOut()` (bounded at 4s); unmounting the owner still clears.
- Match screen and profile-setup headers show the LIVE signal as static (not a link), so tapping it cannot pop a match and strand the opponent.
- `use-lobby-presence.ts`: after the stale-channel backoff gives up, setup re-runs on the next foreground instead of leaving the lobby dead for the session.
- Pending-challenge recovery re-checks freshness at offer time; the realtime INSERT re-checks for an existing prompt (and a match) after its challenger lookup.
- `AppHeader` renders the LIVE signal in its right slot (new `liveSignal` prop, `"static"` on the Arena); its side slots now share the leftover width equally so the title stays centred and the pill never shifts it.
- The Arena screen reads live and challenge state from the store and no longer mounts presence, the live writer, the challenge listener or the prompt itself.
- Tab headers: on Home, Arena, Rankings and Profile the right side is exactly the LIVE signal (while live) then the notification bell. Home and Rankings drop the header avatar (it was not tappable; the Profile tab covers it) and Rankings gains the bell. Profile's header Share icon moves into the body as a secondary "Share profile" button under the profile header, opening the same share sheet. Pushed screens keep their right actions.
- Help & Support: dropped the "keep the Arena open while you're live" caveat; describes staying live across the app and the header LIVE pill.

**Fixed**
- The first incoming challenge after every launch was invisible: `ChallengePromptSheet` called `dismiss()` on a never-presented gorhom modal on mount, leaving it stuck in DISMISSING so the next `present()` rendered nothing (it could also minimise an open notification panel). It now only dismisses a sheet it presented that has not closed itself, and sizes to its content (`enableDynamicSizing`, no percentage snap point). Regression test: `__tests__/components/arena/challenge-prompt-sheet.test.tsx`.

**Removed**
- `apps/mobile/lib/arena/use-arena-tab-focus.ts` and its test (no remaining caller).

### Mobile: Arena-only matchmaking; gym sessions, gym pages and the gym-manager portal removed (jits-gewv)

Product decision 2026-09-25: on mobile the Arena (go live, send and receive live challenges) is the only way to get a match. Mobile only; `apps/web`, `packages/shared` (web uses every session symbol) and the backend are untouched. JS-only, so OTA-eligible: no `app.json`, native, dependency or metro/babel change (native cleanup such as the now-unused `expo-location` permission is jits-d3hb).

**Removed**
- Routes: `apps/mobile/app/(app)/session/` (join wizard, live lobby, session match screen), `app/(app)/gyms/` (gym list and detail), `app/(app)/gym-manager/` (hub, sessions, roster, stats, stats-by-elo, ladder, athlete detail), and their `Stack.Screen` registrations in `app/(app)/_layout.tsx`.
- Session and gym-only code: `lib/session/`, `lib/gym-manager/`, `lib/location/use-location.ts` (no remaining importer), `components/session/`, `components/session-card.tsx`, `components/gym-manager/`, `components/gyms/`, `components/dashboard/active-session-card.tsx`, `components/dashboard/session-discovery-section.tsx`, plus their tests.
- Home no longer reads `getActiveSession`, `getGymDetailResult` or `getGymsWithSessionsResult`; its only read is `getDashboardSummary`.
- Admin Metrics drops the SESSIONS / Upcoming group (`app/(app)/settings/admin/metrics.tsx`).

**Added**
- `apps/mobile/components/dashboard/arena-nudge-card.tsx`: Home's "Find a match" card, the one Signal Red CTA on Home, pushing to the Arena tab (`ARENA_HREF`). Replaces the active-session card and session discovery.
- `apps/mobile/lib/deep-links/retired-routes.ts`: `isRetiredRoute()` recognises `/session`, `/gyms` and `/gym-manager` paths with or without a leading slash or `(group)` segments, plus `HOME_HREF`.
- `apps/mobile/app/+native-intent.tsx` and `apps/mobile/lib/deep-links/system-path.ts`: expo-router's `redirectSystemPath` hook, run on the launch URL and every URL received while running, before routing. Retired session/gym links (custom scheme or `elorated.com`) become `/`, `reset-password` becomes `/login` with its query and hash carried over unchanged, and every other URL (athlete links, `elorated://login`, the dev-client launcher URL) is returned untouched for expo-router to route.
- Tests: `__tests__/lib/deep-links/system-path.test.ts`, `__tests__/lib/notifications/handlers.test.ts`, `__tests__/components/dashboard/recent-activity-section.test.tsx`; Home Arena-nudge and no-session-reads cases in `__tests__/screens/dashboard.test.tsx`.

**Changed**
- Deep links: `session/*`, `gyms/*` and `gym-manager/*` now land Home with nothing behind it, because they are rewritten in `+native-intent` before expo-router navigates, so its Unmatched Route screen never enters the stack. Push taps (`lib/notifications/handlers.ts`) whose payload `route` points into a removed family also go Home.
- Recent Activity empty states point at the Arena ("Find a match in the Arena", "Go live in the Arena to get started"); the prop is renamed `onPressFindSession` to `onPressFindMatch` and defaults to the Arena.
- `MatchFlowWizard`'s default exit label is now "Back to Arena" (`ARENA_EXIT_LABEL`) instead of "Back to Lobby".
- Help & Support "Getting Started" describes the Arena flow instead of joining a gym session with geofence and waiver, and says to keep the Arena open while live (pending challenges are not fetched at mount).
- Home paints the ELO tile and the Arena card on the first frame; only the summary-driven sections wait behind the skeleton. The Recent Activity "Find a match" link is muted (`text-ink-2`) so the Arena card is Home's one Signal Red affordance.
- Profile setup City helper no longer promises "find local sessions and gyms".

**Removed (deep linking)**
- `apps/mobile/lib/deep-links/handler.ts` and its `<DeepLinkBootstrap />` mount in `app/_layout.tsx`. expo-router 6 already consumes incoming URLs itself (custom scheme and universal), so the bootstrap's `router.push` duplicated it: a universal `https://elorated.com/athlete/<id>` link could push the athlete screen twice. (Its own custom-scheme parsing never matched `elorated://athlete/<id>`, so those links were routed once, by expo-router, and users saw no bug there.) `elorated://reset-password` now reaches `/login` via `+native-intent` instead of an unmatched route (the old parser never matched it either); the recovery code is still not consumed (deferred).

**A native module that can hand a clip to Instagram Reels, built and deliberately left unreachable (jits-s6mi.1, jits-s6mi.2).**

Meta's documented "Sharing to Reels" integration: the app writes a local video to the iOS pasteboard and opens `instagram-reels://share`, or fires an Android `com.instagram.share.ADD_TO_REEL` intent at a FileProvider URI. `react-native-share` cannot do this (its targets are `INSTAGRAM` and `INSTAGRAM_STORIES` only) and no Expo module wraps it, so both halves are hand-written.

**NOTHING IN THE APP CALLS IT, AND THAT IS THE POINT.** The share entry point is a separate slice (jits-s6mi.4) gated on the `highlight_share_enabled` feature flag, which must stay false while the consent decision `jr_be-17f` is open. That gate covers the Reels handoff, the generic system share sheet AND save-to-camera-roll, because all three hand the other athlete's likeness to a destination outside the two match participants; they are the same disclosure and none of them may ship as an unflagged convenience. These two slices add the capability and no route to it, and a test suite polices all three routes rather than only this module.

**NATIVE CHANGE: this needs a TestFlight build, not an OTA.** It adds a local native module, an `app.json` plugin entry, an Info.plist key and an AndroidManifest element. An OTA can carry none of it and will silently ship without it. The JS half is written so an OTA landing on an existing 0.2.0 binary degrades to a named "unavailable" failure instead of crashing.

**Added**
- `apps/mobile/modules/instagram-reels/`: a local Expo module exposing `shareToReels({ videoUri, appId, stickerImageUri? })`, which resolves a discriminated result and never throws. iOS writes Meta's three documented pasteboard keys (`com.instagram.sharedSticker.backgroundVideo`, `...stickerImage`, `...appID`) with a five-minute expiry plus `localOnly`, and opens `instagram-reels://share`; note that on the Reels path the App ID travels on the PASTEBOARD, not as the `source_application` URL parameter the Stories path uses, and passing it the Stories way is a silent no-op. Android follows Meta's single-media sample exactly: `setDataAndType(uri, "image/* video/*")`, the same URI in `Intent.EXTRA_STREAM`, the `com.instagram.platform.extra.APPLICATION_ID` extra, the documented `interactive_asset_uri` sticker extra, and a per-URI `grantUriPermission()` on top of `FLAG_GRANT_READ_URI_PERMISSION`. The clip is served from the module's own `ReelsFileProvider` rather than another package's.
- `apps/mobile/plugins/with-instagram-reels.js`: adds `instagram-reels` and `instagram` to `LSApplicationQueriesSchemes` and declares `com.instagram.android` in the Android `<queries>` element. Both are additive and idempotent: other plugins write the same plist array (`@react-native-google-signin`) and libraries merge their own `<queries>` blocks in (`expo-file-system`, `expo-sharing`, `expo-image-picker`), so replacing either would break something unrelated.
- Tests: `__tests__/modules/instagram-reels.test.ts` (34, the JS boundary), `__tests__/modules/instagram-reels-contract.test.ts` (33, the unreachability guard plus the cross-language string contracts no compiler checks), `__tests__/plugins/with-instagram-reels.test.ts` (14). Mobile 872 -> 953, web 90 and shared 246 unchanged, all green.

**Why each design decision, where it is not obvious**
- **Meta's duration window lives in TypeScript and travels to native on every call.** Three copies of "3 to 60 seconds" in a Swift file, a Kotlin file and a TypeScript file is three chances for one platform to enforce a different window and for nobody to notice until a user hits it. Duration is read from the file itself on the native side, not trusted from the caller, because the caller's idea of the length comes from the render request and the clip is what Instagram measures.
- **The duration window is enforced; the 50 MB ceiling is ADVISORY, and conflating them was a bug.** Meta states 3-60s as a requirement and "under 50 MB" as a recommendation. Refusing on both makes them mutually inconsistent at 1080p: a 60s clip at 8 Mbps is roughly 60 MB and at 7 Mbps roughly 52 MB, so a clip sitting legally inside the duration requirement was refused with copy blaming its length when the real cause was bitrate. Size now comes back as `oversize` plus a `byteCount` on an otherwise successful result, and `ERR_REELS_VIDEO_TOO_LARGE` is gone from all three languages. The render pipeline needs a bitrate ceiling to keep a 60s clip under 50 MB; that is a requirement on the render slice, not something this module can fix by refusing.
- **Failure is always named, never silent, and that now includes the optional half of the payload.** The documented failure mode of this entire mechanism is a no-op: Instagram opens to an empty composer, or does not open, with no error anywhere. Both native halves reject with one of seven explicit `ERR_REELS_*` codes (passed, not inferred from a class name, because Swift and Kotlin infer by different rules), which the JS wrapper maps to a stable failure value plus user-facing copy; the raw native text travels separately in `detail`, for logs, so a user is never shown an error code. A sticker that could not be read is reported through `stickerApplied: false` rather than quietly vanishing.
- **`shareToReels` genuinely cannot throw.** The two pre-flight checks used to sit outside the `try`, which was the only hole: `appId` reaches this module from config, which is `string | undefined` at its source, so `options.appId.trim()` on an undefined value was a live `TypeError` in the one function whose whole contract is not throwing. A share button that throws is a crash, not a message.
- **`requireOptionalNativeModule`, not `requireNativeModule`.** `expo.version` is 0.2.0 with a `runtimeVersion` policy of `appVersion`, so every already-installed 0.2.0 binary accepts the same OTA as the TestFlight build that first carries this module. Same reasoning and the same call as `modules/backup-exclusion`.
- **The Android intent follows Meta's SINGLE-MEDIA sample, not the multiple-media one.** Meta publishes two and they are not interchangeable: the single-media form is `setDataAndType(uri, "image/* video/*")` and only `ADD_TO_REEL_MULTIPLE` uses a bare `setType`. Taking the wrong one deviates twice at once, moving the URI out of `intent.data` and narrowing the MIME string. `setPackage` makes the intent explicit at package level but it is still matched against Instagram's intent filters, so both feed resolution, and a failure to match throws `ActivityNotFoundException`, which this module reports as "Instagram is not installed" on a phone where it plainly is.
- **The Android URI grant is explicit and per-URI.** `FLAG_GRANT_READ_URI_PERMISSION` covers an intent's `data` URI and its `ClipData`. It does NOT cover `EXTRA_STREAM`, which Android migrates into `ClipData` only for `ACTION_SEND` / `ACTION_SEND_MULTIPLE`, nor the sticker extra. So `grantUriPermission()` is called for the clip and for the sticker. It is wrapped in `runCatching` so a grant at an absent package cannot pre-empt `startActivity`'s `ActivityNotFoundException` with a generic "handoff failed", which would report "Instagram is missing" as an unexplained error. An earlier revision attached the clip as `ClipData` to make the flag reach `EXTRA_STREAM`; with the documented `setDataAndType` form the flag attaches to the data URI directly, so that workaround is gone (it also advertised the clip as `text/uri-list`).
- **The Android failure detail names the exception class and the MIME string.** Four different causes reach `ERR_REELS_INSTAGRAM_UNAVAILABLE` (absent, too old, invisible to `<queries>`, or an intent that did not match the filter) and the code alone cannot tell them apart, which would leave a device tester guessing. The `"image/* video/*"` string is kept verbatim on purpose: it is not interchangeable with a bare `"video/*"`, because `IntentFilter.findMimeType` splits on the first `/` so one tests as `image` and the other as `video`. What settles it is that Meta publishes BOTH strings against this same action on the same page (combined in the single-media sample, `"video/*"` in the sticker example), so Instagram's filter has to accept both for Meta's own samples to work.
- **The iOS share does not gate on `canOpenURL`.** `canOpenURL` answers only for schemes in `LSApplicationQueriesSchemes`, so gating on it would make the config plugin load-bearing for the share and turn a dropped plist entry into "Instagram is not installed" on devices where it plainly is. `open`'s completion handler answers the same question and needs no declaration. The plist entry still matters, for the pre-flight availability check in jits-s6mi.3. On **Android** the `<queries>` declaration IS load-bearing for the share, because an explicit intent at a package the app cannot see throws `ActivityNotFoundException`.
- **The user's clipboard is restored, not destroyed, and the insurance is only bought when it is needed.** The handoff IS a pasteboard write; there is no way to hand the composer a video without replacing `UIPasteboard.general`. The previous contents are snapshotted and put back when iOS REFUSES to open the URL, so someone without Instagram no longer pays for our failed handoff with whatever they had copied. The snapshot is gated on `canOpenURL` returning false, because reading `items` is itself the cross-app read iOS 16 can prompt for: snapshotting unconditionally would make the user risk a paste prompt on the SUCCESS path to insure the failure path, with a real chance of two prompts back to back (ours to read, then Instagram's to read what we wrote). `canOpenURL` is metadata, prompts for nothing, and needs only the plist entry this plugin already ships. It decides ONLY whether to snapshot; `open`'s completion handler remains the sole authority for the result, so a dropped plist entry still cannot break the share, it just costs one wasted snapshot.
- **`localOnly` is set on the pasteboard items.** Without it a video OF THE OTHER ATHLETE syncs to the user's other Apple devices over Universal Clipboard, which is squarely the out-of-scope disclosure class the consent gate exists to decide. The option is consumed by the pasteboard server and is not visible to the reading app, so it cannot change what Instagram sees.
- **`UIApplication.open`'s completion handler is raced against a 10s timeout, and the race has THREE outcomes, not two.** The handler is not guaranteed to arrive; the reported case is the app being suspended mid-transition. Without the timeout the Task never finishes, the Promise never settles and the JS `await` hangs forever, which is strictly worse than any named failure because the caller's spinner never resolves and no copy is ever shown. A one-shot latch guards the continuation, since resuming one twice is a hard crash. `opened` / `refused` / `timedOut` are kept apart because two of them mean opposite things to a user: `refused` is iOS saying it did not open the URL, which on this scheme means Instagram is not there, while `timedOut` is our own timer and says nothing about Instagram at all. And a timeout restores NOTHING, because the likeliest cause is a merely DELAYED handler, in which case iOS has already switched to Instagram and putting the old clipboard back would pull the payload out from under a handoff that is about to succeed. The five-minute expiry is what cleans up instead.
- **The podspec declares iOS only.** `backup-exclusion`'s podspec also claims tvOS; this one must not, because the entire mechanism is `UIPasteboard` plus `UIApplication.open` and `UIPasteboard` does not exist there.

**Corrections to claims an earlier revision of this module made**
- **Meta DOES document an Android sticker extra.** The Kotlin docblock and this changelog previously stated that no equivalent to the iOS `stickerImage` pasteboard key was documented for Android and that inventing one would be a guess. Meta's Android Sharing-to-Reels page carries an "Example with Sticker" block using `intent.putExtra("interactive_asset_uri", stickerAssetUri)` on that exact action. The extra is now implemented on both platforms. A comment asserting a vendor does not support something is worse than a missing feature, because it stops the next person re-checking.
- **Meta's single-media sample uses `setDataAndType`, not `setType`.** The previous comment claimed "Meta's own sample sets only the type", which was the `ADD_TO_REEL_MULTIPLE` sample read onto the single-media path. See the intent note above.

**Verified, and not verified**
- Verified on a dev box: `expo-modules-autolinking search` discovers the module for both `apple` and `android` with the right Swift class, Kotlin FQN and podspec name; a real `expo config --type introspect` run shows `LSApplicationQueriesSchemes: ["instagram-reels", "instagram"]` and a `<queries>` block carrying `com.instagram.android` APPENDED beside the browsable-intent query Expo already generates; typecheck, the full suite and `build:web` are green; `apps/web` lint holds at its 3 pre-existing errors.
- **The unreachability claim has independent evidence beyond the source guard.** `npx expo export --platform ios --no-bytecode` emits a bundle whose content hash has not moved across three rounds of substantial edits to this module's JS half (`entry-91a00d1bb5aa120017504433dca57595.js`, 7.13 MB). Metro is excluding the module entirely, which is a stronger statement than "no file imports it" because it is made by the bundler rather than by a regex.
- NOT verified, and not verifiable without a physical device: that Instagram reads the pasteboard item, that the composer opens with the clip in it, that `grantUriPermission` makes the FileProvider URI readable to Instagram, that Instagram's intent filter matches the documented MIME string, that the Swift and Kotlin compile at all (no gate here builds native code, and `expo export` does not touch it), and how often iOS 16's cross-app pasteboard prompt appears, including whether the new clipboard snapshot makes users meet it more rather than less often. The JS tests prove the wrapper's contract and degradation; they prove nothing about the handoff. On-device verification is jits-s6mi.6, and it additionally needs a registered Facebook App ID in Live mode (jits-s6mi.8), without which this path cannot work at all.
- **There is no App ID plumbing yet.** `shareToReels` takes `appId` as a required argument and nothing in `apps/mobile` or `packages/shared` supplies one. That is not a gap in these slices; it is unfiled work.

**Parked match recordings no longer ride into iCloud or break Android's backup (jits-vjbq).**

`retainRecording` moves an unfinished upload's clip into `<document>/match-uploads/` so it survives a process kill. That directory is `<app>/Documents/` on iOS, which iCloud backs up by default, and `context.filesDir` on Android, which Auto Backup includes and caps at 25 MB per app. A 300-600 MB clip parked overnight therefore consumed a user's 5 GB free iCloud tier, brushed the iOS Data Storage Guidelines (2.5.2) that App Review enforces, and on Android made the backup of the entire app fail for as long as it sat there, silently taking preferences and device-to-device transfer with it.

**NATIVE CHANGE: this needs a TestFlight build, not an OTA.** It adds a local native module and an `app.json` plugin entry. The JS half is written so an OTA landing on an older build degrades instead of crashing (see below), but the exclusion itself cannot ship over the air.

**Added**
- `apps/mobile/modules/backup-exclusion/`: a local Expo module exposing `excludeFromBackup(uri)` and `isExcludedFromBackup(uri)`. iOS sets `NSURLIsExcludedFromBackupKey` through `setResourceValue`, which is a per-URL resource value written at runtime, so no config plugin can do it and `expo-file-system@19.0.22` exposes nothing for it (verified: no backup-related symbol in its iOS or Android sources). Synchronous `Function`s rather than `AsyncFunction`s, because the caller is synchronous and a floating promise in the retention path is exactly the kind of surprise that path must not grow. The Android half is a deliberate no-op that returns `false` honestly, because Android has no per-file equivalent.
- `apps/mobile/plugins/with-android-backup-rules.js`: emits `res/xml/elo_data_extraction_rules.xml` (API 31+, covering cloud backup AND device-to-device transfer separately) and `res/xml/elo_backup_rules.xml` (API 23-30), and points `android:dataExtractionRules` / `android:fullBackupContent` at them. Both files are written because shipping only one leaves half the install base unprotected. `android:allowBackup` is deliberately left `true`: switching it off would also discard the preferences and auth material the user does want preserved.
- Tests: `__tests__/modules/backup-exclusion.test.ts` (7), `__tests__/plugins/with-android-backup-rules.test.ts` (11), plus 6 in `recording-file.test.ts`. The plugin test runs the plugin's own prebuild mod against a temp project root and asserts the emitted XML byte for byte.

**Changed**
- `apps/mobile/lib/video/recording-file.ts`: `retainRecording` now asks for the exclusion on the directory AND on the retained clip. The directory call is unconditional rather than only on the create branch, because the flag is a per-inode attribute: a directory can exist because an earlier call created it and then failed to set the flag, or because a device migration restored it. The per-file call is belt and braces, since Apple's QA1719 says excluding a directory excludes its contents but that is the one claim here that cannot be checked without a device. Both are best-effort: a refusal or a throw is logged and retention proceeds, because an un-excluded clip that uploads beats an excluded one that does not.

**Observability**
- `apps/mobile/lib/video/video-upload-bootstrap.tsx` reports a `video.backup_exclusion` Sentry tag once per launch, ungated on auth, plus a log line (the release Sentry DSN is still a pre-launch blocker, so a device console is the only place this is visible today). It exists because the exclusion is NATIVE and JS ships over the air while native code does not: `expo.version` is 0.2.0 with a `runtimeVersion` policy of `appVersion`, so the TestFlight build that adds the module and every already-installed 0.2.0 binary share a runtime version and accept the same OTA. Without this, the installs where the exclusion is silently inert are indistinguishable from the ones where it works, with 300-600 MB clips quietly going to iCloud.
- The tag is three-valued (`active` / `missing` / `not-applicable`), not a boolean, because `isBackupExclusionSupported` is false for two unrelated reasons: on Android that is CORRECT (exclusion is declarative), while on iOS it means clips are being backed up. Collapsing them would bury every real case under the whole Android install base.

**Verified, and not verified**
- Verified on a dev box: the module is discovered by `expo-modules-autolinking` for both apple and android with the right pod, swift module and Kotlin class names; Expo's config pipeline resolves the plugin from `app.json` and registers both its manifest and dangerous mods; the dangerous mod writes both XML files to the exact path prebuild uses; `npx expo export --platform ios` bundles the JS half; the whole suite is green.
- NOT verified, and not verifiable without a device or TestFlight build: that iOS actually writes `NSURLIsExcludedFromBackupKey`, and that Android honours the rules. The JS tests prove the exclusion is REQUESTED and that a failure cannot break retention; they cannot prove the native flag was set, because the native module is absent under Jest. `isExcludedFromBackup()` exists precisely so this can be confirmed on a real build.

**Match video uploads survive a dropped connection: resumable (tus) transfer, on-disk job records, jittered backoff, real progress, and a failed database write that no longer deletes the bytes.**

The product is moving to recording EVERY match at up to 10 minutes, so a clip is 300-600 MB and a single subway ride used to lose it permanently. Mobile had no network resilience at all: one non-resumable `FileSystem.uploadAsync` POST, two immediate attempts with zero delay between them, nothing on disk, and an indeterminate spinner. Web had no retries whatsoever and advanced the wizard past a failed upload.

**Added**
- `packages/shared/src/utils/backoff.ts`: `backoffDelayMs(attempt, {baseMs, maxMs, random})`, exponential backoff with EQUAL jitter. Equal and not full jitter because full jitter can return ~0 ms, which turns the first retry of a dead link into an immediate re-attempt, the behaviour being replaced. Shared because both apps now retry uploads.
- `packages/shared/src/utils/upload-retry.ts`: `classifyUploadError()` / `statusOfUploadError()`, the retry policy for a tus failure, shared by both apps. 404/410 (the server dropped an unfinished upload, which Supabase does after roughly 24 h) and 409 discard the upload URL and create a new one against the SAME object key; 401 is retried because every attempt resolves a fresh token; 403 and 413 are terminal.
- `apps/mobile/lib/video/tus-rn-shims.ts`: React Native shims for tus-js-client. `ExpoFileSource` reads 6 MiB windows on demand through expo-file-system's `FileHandle` (`offset` + `readBytes`), so a 600 MB clip costs 6 MB of heap per request; tus's own RN fallback pulls the WHOLE file into a Blob first. Every chunk is tagged with a `size` property because tus reads `value?.size` and rejects the upload on the last chunk when the total does not match. `AsyncStorageUrlStorage` replaces `WebStorageUrlStorage`, which silently degrades to a no-op on RN because there is no `localStorage`.
- `apps/mobile/lib/video/upload-persistence.ts`: AsyncStorage-backed record of an unfinished upload (file URI, object key, tus upload URL, byte offset, attempt count, phase), one key per match so concurrent writers cannot clobber each other, with per-match write serialisation making each read-modify-write atomic. `phase: "bytes" | "row"` so a job that finished uploading never re-uploads to retry one INSERT.
- `apps/mobile/lib/video/recording-file.ts`: moves the clip out of the purgeable camera CACHE into the document directory before the first byte is sent, and deletes it when the job settles. Persistence would otherwise be in name only: the record would survive the process kill and the file it names would not.
- `apps/mobile/lib/video/video-upload-manager.ts`: the single retry / resume authority. Jittered exponential backoff, attempt counts persisted across a process kill, resume on AppState foreground and on NetInfo reconnect, byte progress into the match store, and the `match_videos` write retried on its own budget. Deliberately NOT built on `lib/network/mutation-queue.ts`: that queue is in-memory, FIFO, last-write-wins, has no notion of partial progress, and its `clear()` on sign-out would silently destroy a recording. It does reuse the same NetInfo reconnect signal.
- `apps/mobile/lib/video/video-upload-bootstrap.tsx`, mounted in `app/_layout.tsx`: resumes unfinished uploads on launch once a session exists, and binds the foreground / reconnect triggers.
- `apps/mobile/types/tus-js-client-browser.d.ts`: types for the explicit deep import of tus-js-client's BROWSER build. Its `main` is the NODE build; Metro honours the `browser` field and Jest (>= 28) does not, so importing by path makes both resolve the same file and what the tests exercise is what ships.
- `apps/web/lib/video/resumable-upload.ts`: the same tus transfer for web, where no shim is needed (native `Blob` + `localStorage`).
- `apps/mobile/jest.setup.js`: the library's own AsyncStorage mock, globally. AsyncStorage is now a transitive import of the whole match-flow wizard, so the stub belongs in setup rather than in every suite that renders a match.
- Tests: `tus-rn-shims` (21), `upload-persistence` (25), `recording-file` (12), `video-upload-manager` (38), rewritten `upload-recording` (29), shared `backoff` (7), web `resumable-upload` (10), web `timekeeper-live-step` (8). Mobile 837 / web 90 / shared 246, all green.

**Changed**
- `apps/mobile/lib/video/upload-recording.ts`: the single-shot `FileSystem.uploadAsync(BINARY_CONTENT)` POST is replaced by `uploadFileResumable()`, a tus transfer against `${supabaseUrl}/storage/v1/upload/resumable` with Supabase's mandated 6 MiB chunk size. tus's own retry loop is disabled (`retryDelays: null`) so there is exactly one retry authority. The storage path convention, the `x-upsert` retry semantics and the `status: "ready"` row write are all unchanged: the object key still travels as `Upload-Metadata`, so the storage INSERT policy's `foldername[2] = auth_athlete_id()` still holds.
- `apps/mobile/lib/video/use-video-recorder.ts`: no longer owns the upload. It builds the object key ONCE and hands the clip to the manager; `uploadProgress` is now real byte progress read from the match store instead of a `useState` whose setter was discarded. The stop watchdog is retired on any transition out of `stopping`, because the upload that follows can now run for many minutes.
- `apps/mobile/lib/video/match-upload-store.ts`: new `progress` field, and the docblock's "the file URI is deliberately not recorded" decision is REVERSED, with the reasoning for the reversal and where the lifecycle problem is now solved instead of avoided.
- `apps/mobile/lib/video/upload-banner-state.ts`: an upload in flight now outranks a live recorder error, taking the escape hatch the previous author documented for exactly this change. A persisted job can resume with no recorder involved, so a user who re-enters the same match and denies the camera would otherwise see "Camera permission required" over a running upload.
- `apps/mobile/components/match-flow/upload-progress-banner.tsx`: a real percentage and a hairline progress fill, replacing the indeterminate spinner. It falls back to the spinner only before the first server-confirmed offset.
- `apps/web/hooks/use-video-recorder.ts`: resumable upload with backoff, `uploadProgress`, `canRetryUpload`, `retryUpload()` and `discardUpload()`. A retry resumes from the tus URL and re-PUTs the same key; once the bytes have landed a retry touches only the row.
- `apps/web/app/(app)/session/[id]/match/[matchId]/steps/timekeeper-live-step.tsx`: `uploadStatus === "error"` is no longer treated as terminal. A failed upload used to flash an amber line, unmount, and leave the user on "Match Recorded!" with no video and nothing to act on; the recording only ever exists in that page's memory, so advancing destroyed it. The step now stops and offers "Retry upload" and "Continue without video" (which compensates any orphaned object before advancing).

**Fixed**
- **A superseded upload can no longer corrupt the recording that replaced it.** Re-recording the same match leaves the first transfer running until it notices. Its success path was the one exit with no supersede check, and the only one that mutates the persisted `phase`: a late-resolving first transfer wrote `phase: "row"` onto the SECOND clip's job, whose bytes had never been uploaded. The next launch then skipped the upload entirely and wrote a `match_videos` row at `status='ready'` for an object that does not exist, dispatching the backend slicer at a nonexistent file while the user was told the video uploaded. Every persisted write in the runner is now preceded by a supersede check with no await between, including the success path, the row-write catch, and the tus upload-URL callback (which otherwise stamped the old clip's upload URL onto the new clip's job, so the next resume PATCHed the new bytes into the old object). A superseded run that did complete has its object removed, but only when the key it holds is provably different from the one the match currently owns.
- **Two upload runners could start for one match.** The `runners.has()` check and the registration that followed it straddled an await in both `resumeMatchVideoUploads` and `startMatchVideoUpload`, so two callers could both pass the check before either registered. Not theoretical: `ensureUploadListeners` binds AppState `"active"` and NetInfo reconnect as independent triggers that fire together on the canonical "walk back into wifi and open the app", with the bootstrap's mount effect as a third caller. Both resumed from the same persisted tus URL, the server answered 409, and the loser nulled the URL and began a second full 600 MB transfer against the same key. The slot is now claimed synchronously by `claimRunner()`, and `startMatchVideoUpload` holds it across its whole prepare sequence instead of releasing it at the top.
- **A stalled transfer hung forever and blocked the match.** tus's browser HTTP stack sets no `xhr.timeout`, React Native's `XMLHttpRequest` defaults to 0, and tus's own retry loop is disabled here, so a half-open socket after an iOS suspend left `uploadFileResumable` unsettled: the runner was not in a backoff sleep so a wake was a no-op, and the resume sweep skipped it because a runner was registered. A per-attempt stall watchdog now aborts and retries after 120 s with no server-confirmed progress. It ticks off wall-clock rather than a single timer, so a suspended process detects the stall on its first tick after the app comes back.
- `apps/mobile/lib/video/tus-rn-shims.ts`: a SHORT read reported `done: false`, which is the infinite loop it claimed to prevent. tus sent the short chunk, the server echoed the offset, `_performUpload()` recursed, and tus's own "source is done after N bytes" guard never fired because it only runs on a chunk marked done. Reachable when a resumed source opens a file that has changed size underneath it. It is now marked done, so tus rejects cleanly and the retry loop owns the failure. **The test for this asserted the wrong value**, with a caption describing the correct one.
- **A single 403 no longer destroys the recording.** A non-retryable upload failure routed straight to `abandonJob`, which deletes the local clip, so one response could erase an irreplaceable 600 MB file with no user choice. A 403 can be transient (a token edge, a `match_participants` row not yet visible), and the web half already keeps the recording and offers a retry. Mobile now parks the job and keeps the clip for every failure except the one where the clip is genuinely gone from the device; the retention window, not one response, decides to give up.
- `apps/mobile/lib/video/upload-recording.ts`: the tus file source was closed only on tus's two success paths (`abort()` deliberately does not close it), leaking a native file handle per failed attempt. `uploadFileResumable` now owns the lifetime and closes it in a `finally`. An abort also settles the promise instead of leaving the caller awaiting a transfer nobody is driving.
- `apps/mobile/lib/video/video-upload-manager.ts`: the retention sweep expired jobs BEFORE checking for a live runner, so a job created just inside the window could have its local clip deleted out from under a transfer that was still running. The runner check now comes first.
- `apps/mobile/lib/video/upload-persistence.ts`: the per-match write chain was never pruned, holding one map entry per match for the life of the process. Records are now also normalised on read rather than rejected, so a missing `bytesUploaded` repairs to 0 instead of discarding the only handle on a 600 MB recording (and instead of rendering `width: "NaN%"`).
- **A transient database failure no longer deletes a successfully uploaded video.** Both platforms used to run orphan compensation on the FIRST `match_videos` failure, deleting a 600 MB object that had just uploaded and forcing the retry to send it all again. The row is now retried on its own budget and the object is left alone; deletion happens only when the job is abandoned outright (mobile: past the 7-day retention window; web: the user explicitly continuing without video).
- `apps/mobile/lib/video/upload-persistence.ts`: concurrent `patchUploadJob` calls raced. The tus upload-URL callback and the failure handler fired in the same tick, the failure handler read first, and the retry resumed with `uploadUrl: null`, re-uploading the whole clip from zero. Found by the new manager tests; writes are now serialised per match.

**Not changed, deliberately**
- `buildMatchVideoStoragePath()` and the `<match_id>/<uploader_athlete_id>/<unix_ts>.<ext>` convention, the `match_videos` row shape, and the `status: "ready"` write that the slicer's AFTER INSERT trigger dispatches on.
- No `expo-task-manager` / `expo-background-fetch` and no new `UIBackgroundModes`. Backgrounding still suspends an upload; what changed is that resuming it costs the remaining bytes instead of all of them. True background transfer is a native change and a separate decision.

**Adversarial-review remediation: the Arena tab no longer crashes on a failed read, web reached WCAG AA parity with mobile, email+password sign-in is back, and the Playwright gate runs green for the first time since May.**

Five independent implementer agents, each owning a disjoint file set, working from a four-agent adversarial review of `c40dba9..HEAD`. Tracked under epic **jits-05xx**. Every fix below is gated by a test that was verified RED before the fix and green after.

**Fixed**
- `packages/shared/src/api/queries.ts` (**P0**): `getArenaData` logged its error and returned `data as unknown as ArenaData`, which is `null` on failure, so `apps/web/app/(app)/arena/page.tsx` threw a `TypeError` on `.map()` for any transient read failure on a primary nav tab. `get_arena_data` also RAISEs `athlete_not_found` when `auth_athlete_id()` is null, so the path was guaranteed reachable. Added `getArenaDataResult` as a `Result<T>` sibling (the convention `getGymDetailResult` established) and moved web onto it with a real error plate. The lenient `getArenaData` keeps its exact runtime behaviour INCLUDING the null, pinned by a regression test, because `apps/mobile/lib/arena/use-arena-roster.ts` derives its only failure signal from it.
- `apps/web/app/(app)/gyms/[id]/manage/manage-content.tsx` (**P1**): a transient `gym_managers` read failure made `isGymManager` false and REDIRECTED A REAL GYM MANAGER off their own management page. The redirect now runs only on `ok && !isGymManager`. Same migration to `Result` variants for `gym-detail-content.tsx`, `gym-header-manage-link.tsx` and `gyms-content.tsx`, which previously rendered "no sessions scheduled" and an empty gym finder as fact on a dropped request.
- `apps/web/app/(app)/leaderboard/page.tsx` (**P1**): per-gym `memberCount`, `averageElo` and the gym ranking itself were all computed by grouping a `.limit(50)` athlete scan, so with >50 active athletes every number and the ordering were wrong by construction. Now uses the `get_gym_ladder` RPC, which aggregates over every active athlete and returns an exact count and average in one round trip. No prop consumed by `leaderboard-content.tsx` changed; the label "{memberCount} athletes · Avg:" is now literally true.
- `apps/web/app/design-system/tokens.css` and `apps/web/public/design/tokens.css` (**P0**, jits-ozvd): web still shipped every WCAG AA failure that closed P0 **jits-anbc** reported as "now zero" — that fix was mobile-only. Minimum text contrast was **2.87:1** in dark (14 failing pairs) and **2.89:1** in light (17 failing pairs). Both mirrors now measure **4.60:1 minimum with zero failing text pairs**, verified by an independent WCAG 2.1 implementation self-validated against reference values first. `--color-signal-red #E63946` is untouched; the fix darkens the CTA *label* to Void, as jits-anbc did on mobile. All four token mirrors (two web, two mobile) now agree on all 17 semantic tokens in both themes.
- New `--accent-cta-text` (`#EC6A74` dark / `#AC2B34` light) for the brand red used as TEXT, which measures 4.05:1 dark / 3.21:1 light and cannot pass AA at the locked brand value. Applied to `apps/web/app/(app)/page.tsx`, `settings/settings-content.tsx`, `profile/profile-hero.tsx`, `design/web-layouts/concepts/strava-feed.tsx` and `components/ui/elo-system/rank-row.tsx`. Fills and rules still use `--accent-cta`. The mobile half is **jits-8cfd**.
- `apps/mobile/__tests__/lib/tokens-mirror-drift.test.ts` (**P1**): the drift guard could be DEFEATED by a selector list such as `[data-theme="light"], :root { ... }` — `themeOf` returned on the first match, classified the block light-only, and stayed green while the rendered dark palette changed. Replaced with `themesOf`, which merges a block into every theme it matches and fails loudly when one block claims both. Selector recognition is now normalised, so `[data-theme='light']`, `html[data-theme="light"]` and `:root:not([data-theme="light"])` no longer produce false positives.
- `apps/mobile/lib/arena/use-lobby-presence.ts` (**P1**): when a stray `removeChannel()` did not confirm `'ok'`, `ensure()` adopted the still-joined channel and called `.on()` on it, which throws. Result: lobby presence dead for the entire app session, no Challenge button anywhere on the Arena, and the athlete invisible to everyone else while the UI said they were live. Reachable from one flaky `getCurrentAthlete` read. Now bails out and retries with backoff. The existing test mocked away the very throw production raises; the mock is now honest.
- `apps/mobile/lib/arena/use-arena-live.ts` (**P1**): the background path awaited `leaveLobby()`, whose `untrack` buffers and resolves `'timed out'` only after 10s on a dead socket, before the durable `looking_for_ranked` write. iOS suspended the process first, leaving the athlete flagged live and unreachable — the exact failure this hook's header claims to prevent. Presence lapses on its own; the flag does not. The untrack is still issued first but is no longer awaited ahead of the write.
- `apps/mobile/lib/video/match-upload-store.ts` and `use-video-recorder.ts` (**P1**): `truncation` was never cleared per attempt and the store merges, so a second recording on the same match inherited the first attempt's warning and told the athlete a COMPLETE clip "stops before the end of the match". A stale `videoId` likewise left the summary showing an error banner and a working "Watch Match Video" button at once. Every field except `matchId` is now explicitly per-attempt.
- `apps/mobile/lib/video/upload-banner-state.ts`: a stale store success outranked a live recorder error, showing a green "Match video uploaded" chip while the camera was failing.
- `apps/mobile/lib/video/match-upload-store.ts`: eviction could drop an entry whose upload was still IN FLIGHT, losing its truncation warning and retry key on a ladder night (>8 matches in one session).
- `apps/mobile/components/match-flow/match-flow-wizard.tsx`: the loading guard included `|| !match` and preceded the error guard, so a first-load failure rendered a PERMANENT spinner instead of "Match unavailable". `WizardError` was only reachable on a revalidation failure.
- `apps/mobile/lib/video/use-video-recorder.ts`: render-phase `startRef.current` write moved into an effect; `stop()` with no camera no longer strands the machine in `recording` with the banner hidden; and the unmount camera-release guard was DELETED rather than repaired — React detaches refs in the mutation phase, so it had never once executed. All three `CameraView` test stubs now null the ref on unmount, matching React, which is what exposed it.

**Added**
- `apps/web/components/login-form.tsx` (**P0**): email+password sign-in via `supabase.auth.signInWithPassword`. `sign-up-form.tsx` has always called `signUp({ email, password })`, so web users set a password and then had no way to sign in with it; `/forgot-password` and `/update-password` were meaningless without it. Wires up `components/auth/password-input.tsx`, which had existed with zero consumers. "Sign In" is the surface's single Signal Red CTA, which demotes "Register with Email" to secondary chrome. Errors are mapped so an unknown address and a wrong password read identically (no account enumeration).
- `packages/shared/src/api/queries.ts`: `getPendingChallengesForAthlete()` returning `Result<{incoming, outgoing}>`, the query needed to close the P0 where a challenge arriving while the recipient is off the Arena is invisible for its full 7-day life. **Not yet wired into either UI** — that remains open.

**Changed**
- `CLAUDE.md`: corrected four claims that contradicted the code. The backend path was `experiments/jr_be`, which is not a git repository at all (1 migration, last touched May 26); the real repo is `EloRated/jr_be` (90 migrations). "Mobile nav still has Gyms" was false. "The challenge inbox... not yet built on mobile" was false. The match-video storage key is `<match_id>/<uploader_athlete_id>/<unix_ts>.<ext>` via `buildMatchVideoPath()`, not `matches/{matchId}/{timestamp}.mp4`. Also noted that Next 16 renamed `middleware.ts` to `apps/web/proxy.ts`, which does exist and is load-bearing for auth.
- `apps/web/e2e/smoke.spec.ts`: the suite had been RED since ~2026-05-15 and nobody knew, because Playwright's browsers were never installed locally so it failed before executing. It is enforced by nothing: `.husky/pre-commit` runs only typecheck and test, and `ci.yml` has no Playwright step. Now **12 passed / 0 failed**, verified cold and with `--repeat-each=2`. Stale `text=Login` selectors (a string that never existed on that page) replaced with role-based locators.
- `.gitignore`: `playwright-report/` and `.worktrees/` now match at any depth, like the `test-results/` fix before them.

**Removed**
- `apps/web/components/layout/lobby-presence-bootstrap.tsx`: dead since `ArenaContent` took ownership of `lobby:online`; it had zero importers.


**Shared discovery queries can now report a failed read, and the gym list stopped shipping every active athlete to the device.**

**Added**
- `packages/shared/src/api/queries.ts`: `getGymDetailResult`, `getGymsWithSessionsResult` and `getMatchVideoSignedUrlResult`, three sibling queries returning the existing `Result<T>` union from `api/errors.ts` (the convention the mutations already use). The originals kept their exact behaviour, so every existing call site on web and mobile is untouched. Each pair shares one internal loader that builds the payload AND reports the first fatal error; the lenient wrapper takes the payload, the Result wrapper refuses it (**jits-icei.5**).
- `apps/mobile/__tests__/screens/video-playback.test.tsx`: first test coverage for the match-video screen (5 tests), including the failure-is-not-absence distinction and the retry.

**Fixed**
- **jits-icei.5, P1**: shared queries discarded the PostgREST `error` and returned `null` or `[]`, so a caller could not tell a failed read from an empty result. supabase-js never rejects (postgrest-js sets `shouldThrowOnError = false` and converts even a hard network failure into a resolved `{ data: null, error }`), so no amount of `try`/`catch` at a call site could have recovered it. The shipped consequence: mobile Home told an athlete their gym had nothing scheduled whenever the read failed.
- `apps/mobile/app/(app)/(tabs)/(home)/index.tsx`: discovery now reads the real signal instead of inferring failure from a null gym. The previous workaround covered only a failure of `getGymDetail`'s FIRST read; if the gym row loaded and the sessions read then failed, the error was discarded, a truthy detail came back with `sessions: []`, and Home said "Nothing scheduled at <gym> right now" on a dropped request. That hole is closed. The free-agent branch's error plate was likewise unreachable in production (its `failed` flag could never be true) and is now live.
- `apps/mobile/app/(app)/video/[id].tsx`: "the recording is not there" and "we could not find out" are now different states. A transient failure rendered the "Video Unavailable" empty state, telling an athlete their match video does not exist; it now gets its own message and a Try Again action.
- `getGymDetail`'s ten reads are sorted into fatal and degraded. Fatal (the Result reports failure): the gym row, the session list, and the two capability booleans `isMemberGym` / `isGymManager`, since a false `isGymManager` silently removes the Manage entry from a real manager. Degraded (logged, defaulted): participant and RSVP counts, creator names, the athlete's own rsvp/checked-in lists, and the member count. Promoting those to fatal would hide a LIVE session behind an error plate, which is the same harm by another route.
- A FAILED read still hands back what it established, as `partial` on the failure branch (`GymDetailResult`, `PartialGymDetail`). Refusing the whole payload was an availability regression on the surface this issue exists to fix: nine reads succeeding including a live session, plus one failed `gym_managers` read, would have hidden that session behind an error plate, where the old lenient function rendered it. `partial` is offered only while the session list is trustworthy (a failed sessions read yields null, because the empty list is an artefact of the failure), and the two capability booleans are typed OUT of it so no caller can read an authorization answer off a failed read. `getGymDetailResult`'s type stays assignable to `Result<GymDetail>`.

**Changed**
- **jits-icei.2, P1**: `getGymsWithSessions` no longer issues `SELECT primary_gym_id FROM athletes WHERE status = 'active'` with no limit. That read shipped every active athlete row to the device purely to build a member-count map client side, and it moved onto the Home landing screen for every athlete without a primary gym, plus every server render of web `/gyms`. It now calls the new `get_gym_member_counts()` RPC: one row per gym that has members. On the local dataset that is 19 athlete rows down to 2 gym rows; in production it goes from O(active athletes) to O(gyms with members). **Requires the jr_be migration `20260918030000_gym_member_counts.sql` (jr_be-p33) to be applied first.** If the RPC is missing the counts degrade to 0 with a logged error rather than failing the gym list, so an out-of-order deploy is survivable.
- `packages/shared/src/types/database.ts`: `get_gym_member_counts` added to `Functions`. Hand-written to match what `npm run db:types` will generate, because regenerating against the local database would have rewritten the file from a drifted local schema.

**Not changed, deliberately**
- `getGymDetail`, `getGymsWithSessions` and `getMatchVideoSignedUrl` keep their exact previous behaviour, including returning a partial payload when a later read fails. Web's three `getGymDetail` call sites turn `null` into `notFound()`, so tightening the original would have converted a dropped sessions read into a 404 on a page that used to render. Tests pin both the new strictness and the old leniency.

**Arena ships on mobile at parity with web: a fourth tab, the live challenge handshake, and a sessionless match route that inherits the whole video pipeline. The lobby flag now clears when you leave, which web never did.**

**Added**
- `apps/mobile/app/(app)/(tabs)/arena/index.tsx` + `_layout.tsx` (jits-y1lg): the Arena surface. One Signal Red CTA writes `looking_for_ranked` and joins `lobby:online`; the roster splits into "Online now" (present in Presence) and "Open to challenges" (flagged but absent). Every state is reachable and none is a dead end: skeleton on first paint, an inline retry plate when the read failed, an empty-lobby plate only when the read succeeded, copy in the Online section when nobody is present, and a per-row reason wherever a Challenge is not offered.
- `apps/mobile/lib/arena/use-lobby-presence.ts` (jits-q27s): the `lobby:online` tier, ported from `apps/web/hooks/use-lobby-presence.ts`. Same external-store shape, one channel on the shared constant topic (a per-mount topic isolates the client into a lobby of one, jits-a8y.1), and a desired-payload ref so a join requested before SUBSCRIBED still lands and a websocket rejoin re-tracks what is true now rather than what was true at mount. The channel is created once and ADOPTED on a remount, never rebuilt, because realtime-js 2.105.4 makes a rebuild silently fatal: `channel()` hands back the existing instance for a live topic, `removeChannel()` only tears down when `unsubscribe()` resolves 'ok', `subscribe()` is a no-op unless the adapter is closed, and `on()` throws for presence and postgres_changes alike on a joined channel. A remount racing its own teardown would otherwise leave a channel that never fires SUBSCRIBED, never tracks, and holds "Online now" at zero for the rest of the app session. Releases are awaited and their status checked.
- `apps/mobile/lib/arena/use-arena-live.ts`: owns the `looking_for_ranked` flag and Presence together, because the Arena renders one list off each and they lie the moment they disagree. Shaped as desired-state reconciliation rather than a pair of imperative methods, for two reasons that are really one. Intent is recorded SYNCHRONOUSLY, so a background landing inside the flag write's round trip still has something to clear; without that it finds nothing, returns happy, and leaves an athlete live and unreachable with no path that ever clears them, because the AppState handler ignores "active" and the tab effect cannot fire until they come back. And transitions are SERIALIZED on one promise queue, so a clear racing a set cannot reach the database first and lose. Going live writes the flag then tracks; going offline untracks then clears the flag, with one retry. This is the bug web's model still has: Presence lapses by itself, the column does not, so a web athlete who closes the tab stays parked in "Open to challenges" indefinitely.
- `apps/mobile/lib/arena/use-arena-tab-focus.ts`: you stay live until you leave the Arena TAB. `athlete/[id]` and `match/[matchId]` are registered in `(app)/_layout.tsx` and push OVER the tab navigator, so React Navigation blurs the Arena screen while the Arena tab is still selected. Keying "they left" on screen focus would drop an athlete out of the lobby for reading a profile, or for the match they just accepted. The tab navigator's own index survives a push, so that is what is read, and an unrecognised navigation tree fails OPEN: a false negative silently drops a live athlete with nothing to notice, while a false positive is corrected by backgrounding and by the next visit. Backgrounding and a real teardown still clear. "inactive" does not, because iOS reports it for the notification shade, Control Center, an incoming-call banner, a system alert and a half-swiped app switcher.
- `apps/mobile/lib/arena/use-arena-challenge.ts` (jits-xg50): the handshake, ported from `apps/web/hooks/use-arena-challenge.ts`. Create, a live prompt from the filtered `postgres_changes` INSERT, accept (acceptChallenge, then startMatchFromChallenge, then BROADCAST `match_started`, and only then navigate), decline, cancel, and a synchronous `busyRef` that closes the double-tap window a `useTransition` pending flag leaves open. There is no inbox. Beyond web: the prompt self-dismisses from the challenge row's own status change when the challenger cancels; a challenger whose broadcast went missing recovers into the match from that same status change (`start_match_from_challenge` is idempotent for either party, and its own EXCEPTION block catches the `matches.challenge_id` unique violation and returns the winner's row, so both sides converge with no client-side retry); and `channel.send` is checked for its "ok" status and retried, because it resolves rather than rejecting. The "already navigated" latch is keyed by challenge id, not a boolean: the Arena is a tab screen with no `unmountOnBlur`, so this hook survives the round trip into a match and back, and a one-shot latch would make every later accept a silent no-op that leaves the opponent alone in a match nobody joined.
- `apps/mobile/lib/arena/use-arena-roster.ts`: `getArenaData` at limit 100, never the RPC default of 20 (presence is uncapped, so a low limit silently hid live athletes and under-reported the online count). A null payload is treated as a FAILED READ, not an empty lobby: the shared wrapper logs the PostgREST error and returns the raw payload (jits-icei.5), so null means "we do not know" and must not be rendered as a claim that nobody is looking.
- `apps/mobile/app/(app)/match/[matchId].tsx` (jits-54km): a match with no session behind it, which is where the handshake lands both parties. It mounts `MatchFlowWizard` with `exitHref` `/arena` and `exitLabel` "Back to Arena" and passes no `sessionId`, so the Arena inherits recording, upload and playback with zero Arena-specific video code, and the wizard derives its starting step from `matches.status` as it always did. Registered in `apps/mobile/app/(app)/_layout.tsx` beside the other pushed detail screens.
- `apps/mobile/components/arena/`: `go-live-plate.tsx`, `competitor-row.tsx`, `challenge-prompt-sheet.tsx`, `arena-plates.tsx`, `arena-skeleton.tsx`. All on the ELO brand tokens and `components/ui/elo-system`, none on the legacy shadcn tier.
- `apps/mobile/lib/arena/constants.ts`: the topics, the roster limit and the two routes, each spelled once. A regression guard that carries its own copy of a route string passes green while the app navigates somewhere else, so the tests import these.
- Tests (85 new, 7 new suites): `__tests__/lib/arena/use-lobby-presence.test.ts`, `use-arena-live.test.ts`, `use-arena-challenge.test.ts`, `use-arena-roster.test.ts`, `use-arena-tab-focus.test.ts`, `__tests__/screens/arena.test.tsx`, `__tests__/screens/arena-match-screen.test.tsx`. Failure is driven by returned data throughout (supabase-js resolves transport errors into `{ data: null, error }` and `channel.send` resolves to "ok" / "error" / "timed out"), never by `mockRejectedValue` against a path production cannot produce.

**Changed**
- `apps/mobile/app/(app)/(tabs)/_layout.tsx` and the two tab tests: the bar is now the target 4-up, Home / Arena / Rankings / Profile. `EloTabBar` needed no change; its columns are flex-1 and it reads the list off the navigator. The selected-tab assertion in `__tests__/components/layout/elo-tab-bar.test.tsx` is now derived from the tab list rather than a hardcoded triple, so a future tab cannot leave it asserting a shorter bar than the one being rendered.

**Deliberately not done**
- The 3-pending-challenge cap surfaces as a standing plate and suppressed row actions, never a toast, because `can_create_challenge()` enforces it inside the `challenges_insert` RLS WITH CHECK and the fourth insert is refused by the database. But the cap is only asserted after the opponent's row confirms it: `mapPostgrestError` collapses EVERY 42501 on this insert into MAX_PENDING_CHALLENGES, and `opponent_accepts_match_type` is genuinely reachable, because the roster is a snapshot and this design has people leaving the Arena constantly, which clears their `looking_for_ranked` between the load and the tap. So a refused insert triggers a re-read: an opponent who has left gets "X just left the Arena" plus a roster refresh, a confirmed-eligible opponent gets the cap plate, and an eligibility read that fails gets a toast rather than a standing banner that is confidently wrong about a limit the athlete may be nowhere near.
- `apps/mobile/app/(app)/athlete/[id].tsx` still carries its disabled Challenge placeholder (jits-qwn5). Wiring it needs presence gating on a surface that does not mount the lobby channel, which is a decision about the online-only rule rather than a wiring change.

**Arena now runs the real match wizard, with an instant challenge handshake; web video recording fixed on Safari and switched to MP4/H.264.**

**Added**
- `apps/web/app/(app)/arena/match/[matchId]/page.tsx`: Arena matches render the SAME wizard the Gyms screen uses. The wizard turned out to have no session dependency (its guard is `requireAthlete`, every RPC is keyed on `matchId`, match realtime is `session-match:${matchId}`, and `matches.session_id` is nullable because `chk_match_origin` is satisfied by `challenge_id` alone), so a challenge-originated match renders unchanged. Deliberately NOT done via a shadow `sessions` row: `sessions.gym_id` is `NOT NULL` with no virtual-gym concept, `session_participants_insert_self` forces each athlete to join themselves, and it would pollute the sessions model with fake gym sessions.
- `apps/web/hooks/use-arena-challenge.ts`: instant handshake. Challenge, live prompt, accept, straight into the wizard, with no inbox round trip. Incoming challenges arrive as a `postgres_changes` INSERT filtered to the recipient; the accepting side then broadcasts `match_started` on a per-challenge channel so both parties navigate together. Double-taps are guarded by a ref set synchronously before the await.
- `apps/web/app/(app)/arena/arena-content.tsx`: in-row Challenge action on online athletes only (an offline opponent cannot answer a live prompt), plus incoming-challenge and waiting-for-opponent plates.
- `apps/web/lib/video/recorder-codec.ts` + tests: container negotiation extracted as pure, testable helpers (11 tests).

**Fixed**
- `apps/web/hooks/use-video-recorder.ts` (**jits-rvc, P0**): web recording was dead on Safari and every iOS browser, and reported "Camera access denied" while doing it. `MediaRecorder.isTypeSupported` rejects every WebM type on Safari, so the preference list fell through to an unsupported `"video/webm"` fallback, which made the `MediaRecorder` constructor throw inside a catch that blamed camera permissions. Now: MP4/H.264 is probed first, an unsupported type is never passed to the constructor, and camera failures and codec failures have separate messages.
- Container choice (**jits-kaf.1.2, option A**): the recorder no longer hardcodes WebM. The storage extension and `contentType` are derived from `recorder.mimeType`, which is authoritative because the browser may return a different type than requested. This matters beyond Safari: the jr_be slicer muxes chunks with `-c copy`, and VP8-in-WebM fails that outright while VP9-in-WebM yields an MP4 iOS cannot decode. H.264 is the only source that survives the pipeline untouched.
- `apps/web/hooks/use-video-recorder.ts`: camera tracks are now stopped inside `onstop`, after the final `dataavailable` has flushed. Stopping them synchronously alongside `recorder.stop()` could truncate the last chunk. Upload also gained `upsert: true` so a retry replaces rather than 409s, and the upload catch no longer discards the underlying error.
- `apps/web/hooks/use-lobby-presence.ts` is now mounted by `ArenaContent` rather than the app layout. As a null-rendering client component nested in a Suspense-deferred async server component, its effect did not run reliably, which is what left Arena's "Online now" section empty even while presence was demonstrably correct on the wire. Mounting it from the component that actually renders the list also keeps the channel off every other screen.

**Changed**
- `apps/web/app/(app)/session/[id]/match/[matchId]/`: the wizard's four hard-coded `/session/${sessionId}/lobby` exits are now an `exitHref` / `exitLabel` pair, and `MatchFlowContent` takes an explicit `matchId` plus an `allowTimekeeper` flag. Arena passes `allowTimekeeper={false}`, which collapses the timekeeper variants so both remote athletes get `fighter-live`. Session behaviour is unchanged.
- `apps/web/components/layout/nav-config.ts`: `/arena/match/*` added to the immersive-route patterns so the shell hides during a match.

**Verified end to end on the local stack**: challenge created, opponent accepted, match started, both parties navigated to `/arena/match/<id>`, and the wizard opened on Verify Weights (the fighter path, not timekeeper-wait) showing 175 lbs vs 172 lbs. Typecheck clean across all three workspaces, 257 tests pass, `build:web` green with both Arena routes emitted.

**Still outstanding for video**
- Option B (normalise WebM to H.264/AAC MP4 in the jr_be slicer before slicing, and store the normalised artifact as the playback source) is not done. Until it lands, a browser with no MP4 encoder still produces an unusable recording.
- The pipeline is wired and green only on this machine. The five `app.settings.*` GUCs are set by hand with no migration setting them anywhere, the Cloud Run slicer is not deployed, and `RUNBOOK.md` still documents a `--no-allow-unauthenticated` deploy that would 403 every pg_net slice request. Tracked as jits-kaf.1.1, .1.7, .1.8.

**Arena restored on web, re-skinned to the brand token system, and the app-wide theme mismatch that made text unreadable is fixed.**

**Fixed**
- `apps/web/app/layout.tsx`: the ThemeProvider emitted only `attribute="class"`, but `app/design-system/tokens.css` themes off `[data-theme]`. The brand layer was therefore pinned to its `:root` dark palette and its entire `[data-theme="light"]` branch was dead code, while `defaultTheme="light"` meant `.dark` never applied and every shadcn slot class resolved to light values on the dark shell. Now emits `attribute={["class", "data-theme"]}` with `defaultTheme="dark"` (the brand is dark-first), so both token systems move together. This is the root cause of Arena's section headings rendering at 1.01:1 contrast (near-black on the Void background). Also removes a duplicate `tokens.css` import.
- `apps/web/app/(app)/arena/*`: Arena was the one primary-nav screen never migrated off shadcn slot classes, so it absorbed the full mismatch. Ported `arena-content.tsx`, `looking-for-match-toggle.tsx`, `swipe/swipe-discovery-client.tsx` and both route skeletons to `var(--…)` brand tokens plus the `components/ui/elo-system` primitives (`Plate`, `Avatar32`, `MetaTag`, `LivePill`). Measured result: every piece of Arena content now clears WCAG AA (4.5:1) in both themes, against 9 distinct sub-4.5 pairings before.
- `apps/web/app/(app)/arena/arena-content.tsx`: the ELO difference was coloured `text-red-500` when the opponent was *stronger* and `text-green-500` when *weaker*. `eloDiff` is a strength gap, not a rating change, so both directions read backwards against the colour semantics (Signal Red is CTA + state-negative; Gain Green is rating increases only). Now rendered neutrally as `1113 +113 vs you` in mono.
- `apps/web/app/(app)/arena/looking-for-match-toggle.tsx`: a failed `toggleMatchPreferences` silently reverted the control with no feedback; now raises a toast. Double-taps could fire concurrent, out-of-order mutations; now guarded by a ref set synchronously before the await (a `useTransition` pending flag does NOT cover the await window, so it would have left the race open). The Radix Switch had no accessible name (screen readers announced a bare "switch") and an 18x32px target against the 44px minimum; replaced by the surface's single Signal Red CTA.
- `apps/web/components/domain/online-indicator.tsx`: the presence dot's `ring-background` resolved light and drew a near-white halo on the dark shell, and an 8px green glow violated the no-drop-shadow rule. Now rings on `var(--bg-primary)` with an `sr-only` label so "online" is not conveyed by colour alone.
- `apps/web/components/domain/elo-badge.tsx`: ELO rendered in Inter, not `font-mono`, against the rule that all numeric data is mono + tabular-nums. Its `stakes` variant also used raw `green-700`/`red-700`; now on state tokens.
- `apps/web/components/domain/lobby-active-indicator.tsx`: `animate-ping` looped at Tailwind's default 1000ms, outside the motion budget (only the 480ms rating tick and 1400ms LIVE pulse may auto-animate). Now delegates to `LivePill`.
- `apps/web/components/domain/challenge-badge.tsx`: used amber, which is reserved for draws / Pressure Score. Now a neutral `MetaTag`.

**Added**
- `apps/web/components/domain/theme-chips.tsx`: shared Dark / Light / Auto picker. Surfaced on Profile (`profile-footer-actions.tsx`) and reused by Settings, which previously carried its own copy. With the layout fix above this is the first time the light brand palette has ever rendered.
- `apps/web/app/(app)/arena/arena-content.tsx`: guided empty state. The old one was a bare "No one is looking for a match right now" with no action, the same dead-end pattern `research/012-ftue-discovery-roadmap.md` flags for the Gyms tab. Now branches on whether *you* are live and offers a next step.

**Changed**
- `apps/web/app/(app)/arena/page.tsx`, `swipe/page.tsx`: removed the `redirect("/")` that hid Arena. All of the real code below it was already intact and unreachable.
- `apps/web/components/layout/nav-config.ts`: `/gyms` removed from the primary nav. Same treatment as chat/messages (nav omission, not a redirect), so gym routes stay reachable by direct URL and from the Home and session links. Gym *selection* in signup and settings is untouched. `/arena` added in its place.
- `apps/web/components/layout/bottom-nav-bar.tsx`: the grid was hardcoded `repeat(4, 1fr)`; now derives from `NAV_TABS.length` so adding or hiding a tab cannot drift.
- `apps/web/app/(app)/layout.tsx`: left deliberately WITHOUT a `lobby:online` mount. `useLobbyPresence` is owned by `ArenaContent` instead, because a null-rendering client component nested in a Suspense-deferred async server component did not run its effect reliably, which is why Arena's "Online now" was empty. (An earlier draft of this entry claimed `LobbyPresenceBootstrap` was mounted here. It never was; the component had zero importers and has now been deleted.)
- Arena is ranked-only: the toggle writes `looking_for_ranked` and clears `looking_for_casual` (casual was removed in `47f166b`); the dead `lookingForCasual`/`lookingForRanked` props were dropped from the Competitor mapper.
- Arena section headings renamed "Online now" / "Open to challenges". The old "Looking for Match" section header collided with the toggle of the same name.

**Known, not addressed here**
- `--text-tertiary` (`#6B7280`) measures 3.49:1 on `--bg-elevated` and 4.05:1 on the light plate, below AA for body text. Arena now avoids it for content, but it is still used by the shared `RankRow`, `ParticipantRow` and sidebar chrome. A token-level decision, not an Arena one.
- The `--text-on-accent` / `--accent-cta` CTA pairing measures 3.54:1. That is the brand's defined primary-button pairing and is used app-wide; changing it is a brand decision.

**Video-native TestFlight build: full video module set embedded, OTA runtime forked to 0.2.0 (jits-kaf.2.6). Shipped as v0.2.0 build 21, submitted to TestFlight 2026-07-24 (build 20 failed on the AppCheckCore pod drift fixed below).**

**Added**
- `apps/mobile/package.json`: `expo-video` (~3.0.16, go-forward player), `expo-media-library` (~18.2.1, save-to-phone), `expo-sharing` (~14.0.8, share sheet), `expo-video-thumbnails` (~10.0.8, future poster generation). `expo-av` stays for now; the shipped `video/[id]` player still uses it, and the expo-video swap follows via OTA against the new runtime.
- `apps/mobile/app.json`: `expo-video` plugin; `expo-media-library` plugin with photo-library read/save purpose strings.

**Changed**
- `apps/mobile/app.json`: `expo.version` 0.1.0 -> 0.2.0. With the `appVersion` runtime policy this forks the OTA target: updates published from here on carry runtime 0.2.0 and can never reach the 0.1.0 builds in the field, so future JS may safely use the newly embedded video modules. The final 0.1.0-runtime OTA (Past Match Videos on expo-av) remains the terminal update for older installs.

**Fixed**
- `apps/mobile/app.json` + `expo-build-properties` (~1.0.10): pin CocoaPods `AppCheckCore` to 11.2.0 via `ios.extraPods`. Build 20 failed in the EAS "Install pods" phase because a CNG project resolves pods fresh each build (no committed Podfile.lock) and a post-June AppCheckCore release (transitive dep of GoogleSignIn) added a `RecaptchaInterop` dependency that breaks static-library integration ("Swift pods cannot yet be integrated as static libraries"). The pin restores the June known-good graph (AppCheckCore 11.2.0, no RecaptchaInterop); verified locally with a from-scratch `expo prebuild` + `pod install --repo-update`. Remove the pin when GoogleSignIn/AppCheckCore ship a modular-headers-clean release.

**Past Match Videos on the mobile Profile tab (first mobile playback surface, jits-kaf.2.1 / jits-kaf.2.2 scope)**

**Added**
- `packages/shared/src/api/queries.ts`: `getAthleteVideos()` typed wrapper over the `get_athlete_videos` RPC (own gallery; other athletes gated on `is_scoutable`) and `getMatchVideoSignedUrl()` playback helper (reads `storage_path` off `match_videos` under participant RLS, then signs a 1-hour URL against the private `match-videos` bucket; null on RLS-invisible row, missing path, or sign failure). New `AthleteVideoRow` type. Tests in `packages/shared/src/api/athlete-videos.test.ts`.
- `apps/mobile/lib/profile/use-athlete-videos.ts`: stale-while-revalidate hook (`useCachedResource`, key `athlete-videos:<id>`) serving the Profile section.
- `apps/mobile/components/profile/past-match-videos.tsx`: "Past Match Videos" section on the Profile tab; one row per video (opponent, relative date, duration, Analyzed marker) pushing the player. Renders nothing while the athlete has no videos so the empty state never reads as a broken surface.
- `apps/mobile/app/(app)/video/[id].tsx`: pushed full-screen match-video player with native controls. Deliberately uses `expo-av` (already embedded in the field build) so the screen is OTA-deliverable today; the `expo-video` swap ships with the Phase 2 TestFlight build (jits-kaf.2.6), because an OTA must never reference a native module the installed binary does not carry. Registered on the `(app)` Stack.

**On-device video debugging: recording now actually works on real iOS hardware (live-tested end to end)**

All four fixes below came out of a live on-device test session (real iPhone + simulator opponent against the local stack) that took a real match recording through upload and the slicer pipeline for the first time. None of these failures reproduced in the simulator or unit tests.

**Fixed**
- `apps/mobile/lib/video/use-video-recorder.ts`: recording never started on real hardware — `recordAsync` was called as soon as camera *permission* existed, but the native capture session initializes asynchronously and throws "Camera is not ready yet", an error that was previously invisible (state-only). `start()` now defers until `CameraView`'s `onCameraReady` (new `markCameraReady` wiring through `camera-overlay.tsx` / `live-step.tsx`), with a 3s timeout backstop for the observed case where `onCameraReady` never fires, plus a bounded retry (500ms × 16) for the also-observed case where it fires before the session can actually record.
- `apps/mobile/lib/video/use-video-recorder.ts`: a `stopRecording()` silently ignored by iOS left the recording promise pending forever and the clip lost (observed live). `stop()` now re-issues the stop on a 250ms interval until the promise settles, and a clip the OS finalizes WITHOUT an explicit stop (time cap, lost stop bookkeeping) is now uploaded instead of discarded. A stop (or unmount) arriving during the not-ready retry sleep aborts the retry loop cleanly instead of letting the next attempt record past the match end (review-caught race). The deferred-start backstop timer is held in a ref and cancelled on ready/unmount, and the pending-stop wait short-circuits when the recording settles (no leaked timers; Jest exits cleanly). Error transitions and every start/stop/upload step now emit `[video]` diagnostics tagged with the uploader athlete id (distinguishes devices on a shared Metro).
- `apps/mobile/components/match-flow/steps/ready-step.tsx`: "Couldn't start match" race — both devices call `startMatch` when the ready handshake completes and the RPC succeeds only once; the loser surfaced a misleading error and was stranded on the ready step whenever the winner's timer-started broadcast was missed. The loser now consults `getMatchDetails` and joins the already-running match.
- `packages/shared/src/hooks/use-pending-challenges.ts`: realtime channel name used a per-instance counter as its "unique" suffix, so a second hook instance (remount) collided with the first and crashed to the error boundary ("cannot add `postgres_changes` callbacks after `subscribe()`"). The suffix is now globally unique per effect run.

**Added**
- `apps/mobile/__tests__/lib/video/use-video-recorder.test.ts`: camera-ready deferral + resume, stop while start is deferred, not-ready retry, stop-during-retry-sleep abort, the 3s onCameraReady-timeout backstop (fake timers), OS-finalized clip upload.
- `apps/mobile/__tests__/components/match-flow/ready-step.test.tsx`: start-race rescue (loser joins the in_progress match with the DB started_at, no toast, no broadcast) and the fallthrough (error toast, retry re-armed).
- Backend (separate repo `jr_be`): `supabase/migrations/20260610000000_match_videos_bucket.sql` — the `match-videos` bucket moves from config.toml-only into a migration (private, 2 GiB prod cap), plus the bucket's first `storage.objects` RLS policies: participant-gated SELECT (signed-URL playback), own-folder + participant INSERT/UPDATE (x-upsert retry path) with the participant check hardened against future SELECT-policy broadening, own-folder DELETE (frontend orphan compensation), and uuid-shape guards so malformed paths deny cleanly instead of erroring. pgTAP `supabase/tests/043_match_videos_bucket_test.sql` (24 tests); full suite 1329 green.

**Video upload-path bug fixes, Phase 1 (jits-1v6, jits-81l, jits-hu0, jits-voh, jits-0lc, jits-za8, jits-a8y.13)**

**Fixed**
- `packages/shared/src/api/mutations.ts` + `errors.ts`: `createMatchVideo` / `upsertMatchVideo` now return `Result<{ id }>` (via `mapPostgrestError`) instead of throwing, matching every other mutation in the data layer (jits-0lc). `upsertMatchVideo`'s UPDATE-on-conflict path no longer nulls out optional columns the caller did not pass (`duration_seconds`, `file_size_bytes`, `camera_angle`, `athlete_left_id`, `recorded_by`, `recording_type`, `requested_tier`); a retry that omits a field keeps the existing row's value (jits-za8). A bare 23505 from the video mutations now maps through the new `match_video_create` context to `VIDEO_ALREADY_EXISTS` ("A video has already been uploaded for this match.") instead of the challenge-flavored `MATCH_ALREADY_EXISTS`; the raw code is preserved so the upsert's 23505 interception keeps working.
- `apps/mobile/lib/video/upload-recording.ts`: storage upload now sends `x-upsert: true`, so a retry against the same object key overwrites the half-written object instead of failing 400 "resource already exists" (jits-81l). New optional `storagePath` option lets callers pin the object key across retries. When the `match_videos` upsert fails after the storage write succeeded, the object is removed so no orphan file is left in the bucket (jits-1v6); the new `removeUploadedObject` helper inspects the `remove()` response (a storage-RLS-denied DELETE resolves 200 with `data: []` and NO error) and reports failed cleanup via Sentry `captureException` + `console.warn` without ever masking the original DB error. New `skipCompensation` option (used by the hook's first attempt) defers compensation to the final retry attempt; the new `MatchVideoDbError` carries `path` + `storageObjectPersisted` so callers know whether cleanup is still owed.
- `apps/mobile/lib/video/use-video-recorder.ts`: the upload retry now reuses the SAME storage path (built once per recording) instead of minting a fresh `Date.now()` key per attempt, which could strand two orphan objects per session (jits-voh); the first attempt skips orphan compensation so a transient DB failure no longer deletes the just-uploaded object and forces a full re-upload — compensation runs only after the FINAL attempt fails (including a hook-level cleanup when attempt 1 persisted an object and attempt 2 died at the storage layer). A stop requested before the recorder reaches `recording` (End fired on a very short match) is tracked as a pending-stop intent and honored once recording starts: the stop is deferred briefly and re-issued on a 250ms interval (~2s window) until `recordAsync` settles, because hardware can silently ignore a `stopRecording()` issued before native capture begins (jits-a8y.13; exact native timing still needs on-device verification). `stop()` also reads recorder state from a ref so stale broadcast-handler closures cannot no-op it. Unmounting mid-upload no longer loses the write: the storage + DB chain runs to completion and only React state setters are skipped via a `mountedRef` (jits-hu0).
- `apps/web/hooks/use-video-recorder.ts`: consumes the new `Result` shape from `upsertMatchVideo` (no try/catch around the data layer); on a failed DB upsert after a successful storage upload it removes the stored object (no orphan, jits-1v6), inspecting the `remove()` response (error present OR not exactly one removed object, e.g. a silent storage-RLS denial) and `console.warn`-ing failed cleanup without masking the original DB error. An unmount mid-upload no longer fires state setters while still letting the storage + DB write finish (jits-hu0).

**Changed**
- `packages/shared/src/api/match-video.test.ts`: rewritten for the `Result` shape; covers the UPDATE-on-conflict partial-payload behavior (provided-only columns), non-23505 passthrough, UPDATE-path failures, and the `VIDEO_ALREADY_EXISTS` mapping for a bare 23505.

**Added**
- `apps/mobile/__tests__/lib/video/upload-recording.test.ts`: x-upsert header + endpoint shape, pinned `storagePath` reuse, orphan-compensation delete + observability (remove() resolving with an error, the `data: []` silent-RLS-denial shape, and a rejecting call — all reported, none masking the DB error), `skipCompensation` flagging the persisted object, non-2xx short-circuit.
- `apps/mobile/__tests__/lib/video/use-video-recorder.test.ts`: same-path retry with compensation deferred to the final attempt, hook-level cleanup of a persisted first-attempt object (and no double-compensation), pending-stop on short matches (clip uploaded, re-issued stop when the camera ignores the first one, clean idle when no URI), upload completion after unmount.
- `apps/web/hooks/use-video-recorder.test.ts`: upload→upsert happy path, orphan-compensation delete on DB failure plus failed-cleanup observability (resolved error and `data: []` shapes), DB write completion after unmount.

**Gym Finder city dropdown dead to touch (mobile, jits-t0b)**

**Fixed**
- `apps/mobile/components/ui/select.tsx`: the `SelectTrigger` had `active:opacity-70` on a View nested inside the Pressable; NativeWind v4 css-interop attaches a press responder to that View, swallowing the tap so `onPress` (open) never fired. The city picker on the Gyms tab looked permanently stuck on the defaulted city, and the `Select` in `components/session/template-form-sheet.tsx` was equally dead. Moved the variant onto the Pressable, the same fix jits-vir applied to `SearchSelect`.

**TestFlight build 19 submitted (mobile, v0.1.0)**
- Submitted iOS build 19 to App Store Connect / TestFlight (EAS build `bb1a7332`). First **OTA-capable** build (embeds `expo-updates`), so subsequent JS-only fixes can ship via `eas update`. Bundles the sign-in fix (`jits-bxb`, no longer routes an active athlete to profile-setup) and the Glow Statement launch splash.

**Admin member management: full roster picker + grant admin / gym owner (mobile, jits-p4d)**

**Added**
- `apps/mobile/app/(app)/settings/admin/members.tsx` — new unified admin **Members** screen. Browse the FULL member roster through the gym/city-style `NativeSelect`/`SearchSelect` autocomplete (loads everyone once, filters locally), select a member, then: founders set the platform role (member/admin/founder); any admin grants/revokes "gym owner" (`gym_managers`) status at any gym. Replaces the search-only `admin/roles.tsx`.
- `apps/mobile/components/admin/member-role-section.tsx` — founder-only platform-role editor (folds in the former roles screen's logic, incl. the self-demotion warning). Non-founder admins get a read-only notice.
- `apps/mobile/components/admin/member-gym-owner-section.tsx` — gym-owner manager: lists owned gyms with revoke, plus a gym picker (excludes already-owned) to grant. Reloads after each change.
- `apps/mobile/lib/admin/use-admin-members.ts` — loads the full roster + all gyms once (cancellation-guarded), with `patchRole` to update a member in place after a role change.
- `apps/mobile/lib/admin/use-managed-gyms.ts` — loads the gyms a member manages; refetches on member change / `reload()`.
- `packages/shared/src/api/queries.ts` — `adminListAthletes()` (→ `admin_list_athletes`), `adminListManagedGyms(athleteId)` (→ `admin_list_managed_gyms`), `getAllGyms()` (plain `gyms` SELECT) + `AdminAthlete` / `AdminManagedGym` / `GymOption` types.
- `packages/shared/src/api/mutations.ts` — `addGymManager({ gymId, athleteId })` (→ `admin_add_gym_manager`), `removeGymManager(...)` (→ `admin_remove_gym_manager`).
- `packages/shared/src/api/errors.ts` — `GYM_NOT_FOUND` domain code + `gym_not_found` hint mapping.
- Backend (separate repo `jr_be`): `supabase/migrations/20260609000000_admin_gym_managers.sql` — four `is_admin()`-gated `SECURITY DEFINER` RPCs (`admin_list_athletes`, `admin_add_gym_manager`, `admin_remove_gym_manager`, `admin_list_managed_gyms`). The grant/revoke RPCs bypass the `gym_managers` manager-only INSERT RLS and write `admin_audit` rows. pgTAP `supabase/tests/042_admin_gym_managers_test.sql` (19 assertions, incl. a real RLS-bypass proof under `SET LOCAL ROLE authenticated`). `packages/shared/src/types/database.ts` regenerated.

**Changed**
- `apps/mobile/app/(app)/settings/admin.tsx` — hub link **ROLES → MEMBERS**.

**Removed**
- `apps/mobile/app/(app)/settings/admin/roles.tsx` and `apps/mobile/lib/admin/use-athlete-search.ts` — superseded by the Members screen (its role-setting is folded in). The `searchAthletes` shared wrapper is left in place (no current caller).

**Mobile OTA updates enabled (EAS Update)**

**Added**
- `apps/mobile/package.json`: `expo-updates@~29.0.17` (resolves to 29.0.18, the SDK 54 pinned version). The native updates runtime was missing, so although `app.json` already had a real `updates.url` (`u.expo.dev/146416ac…`), `runtimeVersion: { policy: "appVersion" }`, and `eas.json` channels (development/preview/production), no build could actually receive over-the-air updates. Installing the package makes the next EAS build OTA-capable. From that build onward, JS-only fixes can ship via `eas update --channel <channel>` without a new TestFlight submission, as long as the build's `runtimeVersion` (the app `version`) matches the published update. No app code imports `expo-updates`; it runs passively from the existing `app.json` config. Validated with `expo install --check` (compatible), `tsc`, and `expo export` (ios bundle + config load clean).

**Mobile sign-in no longer dumps an already-active athlete back to profile setup**

**Fixed**
- `apps/mobile/lib/auth/auth-context.tsx`: signing in (Google SSO or email/password) always redirected an already-active athlete to `/profile-setup`. The `onAuthStateChange` callback set `isLoading=false` for the signed-out case but never re-armed it on a fresh sign-in, so after sitting on the login screen (`isLoading` already false, `athlete` still null) the `app/index.tsx` gate ran `if (!athlete) redirect("/profile-setup")` synchronously, before the async `getCurrentAthlete` resolved, and the wrong redirect won every time. Cold-start with a restored session was unaffected. The callback now re-arms `isLoading=true` on a sign-in for a user whose athlete row has not been loaded yet (tracked by a `loadedAthleteForUserId` ref), holding the gate on "Loading..." until the row resolves. Token refreshes and other repeat events for the same user do not re-arm loading, so there is no Loading flash.

**Added**
- `apps/mobile/lib/auth/athlete-load.ts`: pure `needsAthleteLoad(nextUserId, loadedForUserId)` helper used by the auth-state callback (true only for a fresh sign-in or account switch). Unit + state-machine regression tests in `apps/mobile/__tests__/lib/auth/athlete-load.test.ts`.

**Mobile "Glow Statement" launch splash: E·R lettermark → ELO RATED expand (jits-cd9)**

**Added**
- `apps/mobile/components/ui/elo-system/splash-glow-statement.tsx`, new launch-splash variant. Frame 0 is the static DM Sans E·R lettermark (size-matched to the native splash). It HOLDs while the red interpunct fades out, and "WE ARE" rises in (left-aligned). Then the mark's white E/R crossfade out while the Bebas "ELO RATED" crossfades in **at the mark's size** (no size jump) and EXPANDS OUTWARD from the compact E·R seed (E→ELO leftward, R→RATED rightward), the whole wordmark settling DOWN to its final size as it spreads. A Heavy haptic fires and "ARE YOU?" rises in red (right-aligned) on the lock beat. Every animation is finite and lands on a static frame. Reduced-motion shows the resting frame only (no mark, no expand, no haptic).
- `apps/mobile/components/ui/elo-system/er-mark.tsx`, the animated E·R `react-native-svg` mark (`<G>` of the two white DM Sans Bold glyph paths + a Signal Red `<Rect>` interpunct, each on its own opacity so the dot can fade out during the hold), rendered from the same `design/icon-options/er-lettermark/splash.svg` vector source that generates the native splash icon. Absolutely centered in the full screen (ignores safe-area insets, like the native splash). Pure opacity + transform → New-Architecture/Fabric safe.
- `SPLASH_GLOW_STATEMENT` timing block + `EASING_EXPAND` settle curve (no overshoot) and the `SPLASH_VARIANT.GLOW_STATEMENT` key in `packages/shared/src/constants.ts` (single source of truth; no inline magic numbers).
- `research/assets/splash-glow-statement-preview.html`, archived web prototype (look/feel reference only; mirrors `splash-statement-locked.html`).

**Changed**
- `DEFAULT_SPLASH_VARIANT` is now `glow-statement` (was `statement`). "The Statement" and "The Climb" remain as A/B fallbacks selectable via the AsyncStorage override (`splash-variant.ts`); `apps/mobile/app/_layout.tsx` mounts the new variant. `__tests__/lib/splash/splash-variant.test.ts` updated for the new default.
- `apps/mobile/app.json` native splash: replaced the legacy top-level `splash` block (`resizeMode: "contain"`, which scaled the mark with screen aspect) with the `expo-splash-screen` config plugin pinned to a fixed `imageWidth` of 280 dp, so the mark is the same physical size on every device and registers with the 280 dp overlay mark (`MARK_DP` in `splash-glow-statement.tsx`, keep the two equal). **Requires a fresh dev/EAS build** (native splash config is baked at build time).
- `apps/mobile/package.json`: promoted `react-native-svg` from an unpinned peer dependency (declared by `lucide-react-native`) to a pinned direct dependency at `15.15.5` (the version already resolved in the tree and compiled into the build; npm dedupes to a single copy with lucide's peer). This adds no new package, the pin just makes the splash's dependency explicit and safe from `lucide` changing it. (Note: Expo SDK 54 bundles `15.12.1`; aligning is a deferred `expo-doctor` follow-up since 15.15.5 was already building.)

**Mobile gym + city pickers: shared full-screen search overlay (jits-vir)**

**Added**
- `apps/mobile/components/ui/search-select.tsx` — one reusable full-screen search-overlay primitive (`SearchSelect`) for long mobile pickers: a `Pressable` trigger opens a `transparent` `Modal` with the search input pinned to the top and a virtualized `FlatList` of results below. Powers both the gym and city fields; supports option lists and free text (cities). Exported via `components/ui/index.ts`.

**Changed**
- The mobile gym picker (`native-select.tsx`) and city picker (`city-autocomplete.tsx`) are now thin wrappers over `SearchSelect`, replacing the per-field bespoke dropdowns so both share one searchable overlay (the gym list is expected to grow). `training-step.tsx` field order is Weight, Home Gym, City.
- `packages/shared/src/geo`: `na-cities.ts` regenerated to exclude counties/parishes/municipios (~20,900 -> ~17,788 entries); `searchCities` floats major metros to the top of each match tier and excludes the trailing country from substring matching (stops "usa"/"sa" flooding results and keeps the per-keystroke sort fast). `generate-na-cities.mjs` adds the county filter; `geo.test.ts` updated.

**Fixed**
- Search overlay rendered blank on iOS: it used `presentationStyle="fullScreen"`, which presents in a separate native window the app's NativeWind theme variables never reach (this also threw `CoreGraphics NaN` layout errors). Now a `transparent` modal with an inline `useThemedTokens()` background (the DOB-picker pattern), so themed content resolves and is visible.
- Picker trigger was dead to touch: `active:opacity-70` sat on a child `View`, so NativeWind v4 css-interop attached a press responder to that View and swallowed the tap before the parent `Pressable.onPress` could fire. Moved the variant onto the `Pressable` (matching `ui/select.tsx`). Also added `automaticallyAdjustKeyboardInsets` and a 44pt "Done" hit target.

**Removed**
- Dead `@react-native-picker/picker` dependency from `apps/mobile/package.json` (zero imports after the SearchSelect consolidation; `package-lock.json` synced).

**Signup blockers from alpha tester feedback: city autocomplete, SSO name prefill (jits-jws)**

**Added**
- `packages/shared/src/geo/` — bundled offline geography for the city picker. `na-cities.ts` is a generated, flat array of ~20,900 `"City, Region, Country"` labels for the US + Canada; `index.ts` exports `NA_CITIES` + `searchCities(query, limit)` (3-tier ranking: whole-label prefix, then later-word match so "vegas" surfaces "Las Vegas", then substring). Generated by `packages/shared/scripts/generate-na-cities.mjs` (run `npm run gen:cities` in `@jits/shared`) from the `country-state-city` devDependency, which is build-time only and never bundled into either app. Exposed via the new `@jits/shared/geo` package export. Tests in `src/geo/geo.test.ts`.
- `apps/mobile/components/profile-setup/city-autocomplete.tsx` — typeahead city combobox (lazy-`import()`s `@jits/shared/geo` so the dataset stays off cold-start). Free-text: a user can keep a city not in the list, so the picker never dead-ends activation. Active-gym cities surface as pre-type suggestions.
- `apps/web/components/profile-setup/city-autocomplete.tsx` — the web equivalent (HTML combobox, same lazy-load + free-text behavior).

**Changed**
- City selection is no longer limited to the cities of existing gyms (which fell back to just Toronto/Vancouver and blocked testers in any other market). Replaced the city dropdown with the new autocomplete on all three signup surfaces: mobile `training-step.tsx`, web `sign-up-form.tsx`, and web `auth/eua-form.tsx`. Selected value stored verbatim in `athletes.city` (no schema change).
- Mobile profile-setup now prefills first/last name from the Google session's `user_metadata` (`setup-wizard.tsx` `deriveSsoName`) so SSO users don't retype their name. Existing/edited names win. Birthdate is not provided by Google and stays a manual field.
- City validation copy: "Select a city." -> "Enter your city." (web `signup-form-validation.ts`, `eua-form.tsx`), reflecting the typeahead.

**Notes**
- The Google consent screen "Continue to Jits Arena" is external dashboard config, not a code bug. Fix steps documented in `research/014-google-oauth-branding-fix.md`.

**Mobile app icon: E·R lettermark (jits-ais)**

**Changed**
- Replaced the "Podium Tiers" ladder app icon with the co-founder's **E·R lettermark**: bold `E·R` in DM Sans Bold (the brand heading font), Terminal White `#E8EDF2`, with a Signal Red `#E63946` square interpunct, on Void `#0D0F14`. Regenerated all four mobile brand assets from one vector source so they stay pixel-consistent: `apps/mobile/assets/icon.png` (full-bleed, opaque for App Store), `adaptive-icon.png` (transparent foreground sized into the Android safe zone; `android.adaptiveIcon.backgroundColor` stays `#0D0F14`), `splash-icon.png` (transparent, modest centered mark), and `favicon.png` (48²).
- Updated the **native splash mark** to the same E·R, so the cold-launch sequence reads as one motion: home-screen icon (E·R) → native splash (E·R on Void, `splash.backgroundColor #0D0F14`) → the existing `SplashStatement` "ELO RATED" wordmark animation → app. Every stage keeps `#0D0F14`, so there is no color seam; no app.json config, splash component, or font-loading changes were needed.

**Added**
- `design/icon-options/er-lettermark/` — the durable vector source + tooling for the new icon: `icon.svg` / `adaptive-foreground.svg` / `splash.svg` (re-render at any size with `rsvg-convert`, no fonts required), plus `gen.js` (extracts real DM Sans glyph outlines via `opentype.js` and lays out the mark, auto-fitting cap-height/width to the 1024 canvas), `finalize.js`, and `README.md` with the regenerate + render steps. The icon is baked at native build time, so a new EAS build / TestFlight submission is required for it to change on device.

**Mobile admin-tooling alpha: roles / metrics / feature-flags screens (admin-tooling alpha)**

**Added**
- Admin role-management screen (`apps/mobile/app/(app)/settings/admin/roles.tsx`): founder-only athlete search + role assignment (`admin_set_platform_role`). Debounced name search, select an athlete, pick a target role (member/admin/founder), confirm via `Alert.alert`, with the target's current role shown as a Badge. Admins who are not founders get a read-only "Founders only" notice (admins cannot mint roles). Self-guards with the `useIsAdmin()` route-guard pattern; the setter UI gates on `useIsFounder()`.
- Admin metrics screen (`apps/mobile/app/(app)/settings/admin/metrics.tsx`): renders the 8 `get_admin_metrics` counters grouped into Signups / Activation Funnel / Matches / Sessions Plates; numbers in `font-mono tabular-nums` (never Signal Red), with loading / error+retry / refresh states.
- Admin feature-flags screen (`apps/mobile/app/(app)/settings/admin/flags.tsx`): lists every `feature_flags` row (key + description) with a `Switch` that toggles `admin_set_feature_flag` optimistically and rolls back on error (toasting the mapped message). The mobile `Switch` primitive supplies its track/thumb colors from `useThemedTokens()` (RN `Switch` can't take a className).
- Mobile fetch hooks (`apps/mobile/lib/admin/use-admin-metrics.ts`, `use-feature-flags.ts`, `use-athlete-search.ts`): cancelled-ref `useEffect` pattern; the flags hook exposes an optimistic `toggle` and the search hook is debounced (300ms).
- Shared typed wrappers (`packages/shared/src/api/`): `getAdminMetrics` (`Result<AdminMetrics>`, new exported 8-key type), `listFeatureFlags` (`FeatureFlagRow[]`), `searchAthletes` (`AthleteSearchResult[]` = id/display_name/platform_role, `ilike` capped at 20) in `queries.ts`; `setPlatformRole` and `setFeatureFlag` (both `Result<void>`) in `mutations.ts`. New domain error codes + HINT mappings in `errors.ts` (`not_founder`, `last_founder`, `athlete_not_found`, `not_admin`).

**Admin: auto-founder bootstrap by email (jits-2uk.10, backend)**

**Added**
- `founder_allowlist` table + signup-trigger hook (`jr_be` migration `20260608010000_founder_allowlist.sql`) that auto-grants `platform_role='founder'` to seeded emails (`matthew.spon@gmail.com`, `tom_lum@hotmail.com`) at registration. **Spoof-proof:** gated strictly on the IdP-verified SSO provider (`raw_app_meta_data->>'provider' IN ('google','apple')`), NOT on `email_confirmed_at` (auto-set while `enable_confirmations=false`) nor the client-settable `raw_user_meta_data`. Email/password signups do not auto-grant. The allowlist is RLS-locked + `REVOKE ALL` (no client read/write); a one-time backfill covers a pre-existing SSO account. Regenerated `database.ts` for the new table. pgTAP `041` (10 assertions) including a negative-control proving a forged `raw_user_meta_data` provider is ignored. Note: a founder using Apple "Hide My Email" or email/password will not auto-grant and needs a manual `service_role` grant.

**TestFlight build 17 (2026-06-05): gym-owner portal shipped (mobile + backend)**
- Promoted the gym-owner portal to TestFlight as iOS build 17 (v0.1.0). Frontend epic jits-7xv (mobile-only): H1 hub, H2/H3 one-time sessions, H6/H7 roster + athlete detail, H8/H10 gym stats + ELO brackets, H9 gym ladder, all manager-gated behind a 5th "Gym" tab. Backend epic jits-iwd: 5 SECURITY DEFINER RPCs (`get_gym_roster`, `get_gym_athlete_detail`, `get_gym_stats`, `get_gym_stats_by_elo_range`, `get_gym_ladder`) deployed to the hosted Supabase (migration `20260605000000`). Deferred: H4/H5 documents (jits-4pk), H11 attendance/leads (jits-rsn). Follow-ups: gym-stats loss-time metric decision (jits-i8h), local pgTAP pollution cleanup (jits-nft).

**Mobile gym-owner portal: H9 gym ladder (epic jits-7xv.5, 2026-06-05)**

**Added**
- Gym Manager gym ladder screen (`apps/mobile/app/(app)/(tabs)/gym-manager/ladder.tsx`): H9 cross-gym ranking (gyms by avg member ELO) reached from the hub's "Gym Ladder" shortcut. A horizontal city filter chip row ("All Cities" + the cities present on the ladder) defaults to the manager's own gym city; a summary meta-line ("12 Partner Gyms · 90d") plus a right-aligned green "Your Gym #N · +12" callout when the own gym is in view. Each row shows a zero-padded rank, the gym name (+ "· You"), a mono-caps meta line (city · athletes · matches), and a right-aligned avg ELO + momentum arrow; the leader gets a Signal Red left rail and the manager's own gym a Gain Green left rail + tinted background. Pull-to-refresh; tapping a row opens the gym detail. The ladder is aggregate-only (not manager-gated), so it loads via the `getGymLadder` wrapper (no direct `.rpc()`); city filtering is client-side off the full row set for instant chip switching.
- `apps/mobile/lib/gym-manager/use-gym-ladder.ts`: cancelled-ref hook (W3-4 standard) keyed on the range that re-fetches on range change and follows the plain read style ([] on error) the aggregate-only ladder uses, unlike the `Result`-gated roster/stats hooks.
- `apps/mobile/components/gym-manager/ladder-row.tsx`: the H9 row, reusing the `DeltaNumber` elo-system primitive; all numeric values `font-mono` tabular-nums; Signal Red only for the leader rail, Gain Green for the own-gym rail, no drop shadows, 4px radius.
- `apps/mobile/lib/gym-manager/ladder-format.ts`: pure RN-free helpers (`formatGymMeta` with singular/plural + null-city handling, `deriveCities` distinct + case-insensitive sort, `formatLadderSummary`, `findOwnGym` 1-based rank lookup) shared by the screen + row.
- Tests: `apps/mobile/__tests__/lib/gym-manager/ladder-format.test.ts` (15 cases: meta-line join + singularization + null/blank-city drop, city dedupe/sort/trim, summary singularization, own-gym rank lookup + absent/undefined fallbacks).

**Fixed** (epic jits-7xv.5 review)
- Stopped the own-gym-city default from stranding the user on an empty ladder (`apps/mobile/app/(app)/(tabs)/gym-manager/ladder.tsx`): the city default now only applies when the manager's own gym city is actually present in the loaded ladder rows (gated on rows resolving, depends on `cities`); if the own gym is small/new and absent from `get_gym_ladder` (which only lists gyms with active members), the filter stays on "All Cities" instead of scoping to a city with no rows and no active chip. The empty-state copy now reads "No Gyms In {city}" under a city filter rather than the misleading "No Partner Gyms Yet".
- Unified momentum precision in the `getGymLadder` shared wrapper (`packages/shared/src/api/queries.ts`): the BE returns momentum as one-decimal NUMERIC, so the wrapper now rounds it to a whole number (`Math.round`), making the ladder row's `DeltaNumber` arrow and the "Your Gym #N" `formatMomentum` callout agree, matching how the H8 stats screen renders momentum. Added a wrapper test (`packages/shared/src/api/gym-portal.test.ts`).
- Wired up the dead range filter (`apps/mobile/app/(app)/(tabs)/gym-manager/ladder.tsx`): replaced the setter-less `const [range]` with a `RangeChips` control (30d/90d/all) reused from `stats-parts.tsx` for parity with the H8 stats screen, so the windows the hook + BE already support are now selectable instead of the UI implying a control that did not exist.

**Mobile gym-owner portal: H8 gym stats + H10 per-ELO bracket drill-down (epic jits-7xv.4, 2026-06-05)**

**Added**
- Gym Manager gym stats screen (`apps/mobile/app/(app)/(tabs)/gym-manager/stats.tsx`): H8 manager-gated aggregate dashboard reached from the hub's "Gym Stats" shortcut. A 30d/90d/all range chip row drives the whole screen; sections are Gym Rating (avg ELO hero + signed momentum), Submission Rate (big percent + two-segment split meter for submission vs time-expiry), Draws (draw rate + avg ELO on draw with a `Pressure Score` amber note), Winning/Losing Submissions (ranked share lists), Match Duration (avg win/loss finish-time tiles, green/red), and an ELO Trend sparkline. A full-width drill-down tile opens H10, seeding it with the current range.
- Gym Manager stats-by-ELO screen (`apps/mobile/app/(app)/(tabs)/gym-manager/stats-by-elo.tsx`): H10 per-ELO-bracket breakdown (1900+/1700–1900/1500–1700/1300–1500). Seeds its range from the H8 nav param, then owns its own chip toggle; a header meta-line totals athletes/matches/brackets. Each bracket renders as a card (range + tier label, athlete/match counts, six-cell stat grid, top winning/losing subs).
- `apps/mobile/lib/gym-manager/use-gym-stats.ts` + `use-gym-bracket-stats.ts`: cancelled-ref hooks (W3-4 standard) keyed on `(gymId, range)` that re-fetch on range change and map the `NOT_GYM_MANAGER` gating code onto an `isManager` flag for the not-authorized fallback. Load via the `getGymStats` / `getGymStatsByEloRange` wrappers (no direct `.rpc()`).
- `apps/mobile/components/gym-manager/stats-parts.tsx` (`SectionLabel`, `RangeChips`, `DrillDownTile`, `StatHero`, `RatePlate`, `SplitMeter`, `SubRankList`, `DurationGrid`), `gym-stats-trend.tsx` (a `react-native-svg`-free column chart of the running cumulative net-ELO change, newest column Signal Red), and `bracket-card.tsx`. Reuses the `Chip` and `DeltaNumber` elo-system primitives; all numeric values `font-mono` tabular-nums; Signal Red only for accent/negative, draws amber, no drop shadows, 4px radius.
- `apps/mobile/lib/gym-manager/stats-format.ts`: pure RN-free formatters (`formatRangeLabel`, `formatRangeSuffix`, `formatPct`, `formatFinishTime`, `formatMomentum`, `formatTierLabel`, `formatBracketRange`) shared by the screens + parts.
- Tests: `apps/mobile/__tests__/lib/gym-manager/stats-format.test.ts` (22 cases: range labels/suffixes, percent rounding + clamp + non-finite guard, m:ss finish-time formatting + em-dash for no data, aggregate `formatElo` rounding + non-finite guard, signed momentum with the unicode minus glyph, tier labels + bracket en-dash normalization).

**Fixed** (epic jits-7xv.4 review)
- Stopped coloring neutral numeric data Signal Red on the H8 stats screen (`apps/mobile/components/gym-manager/stats-parts.tsx`): the submission-rate headline (`RatePlate` `tone="accent"`) and the winning-submission `%` shares (`SubRankList` `variant="winning"`) now render in default foreground (`text-ink`), per the brand rule reserving Signal Red for CTAs/negative; the draw tile's `text-negative` stays as the sanctioned state-negative usage.
- Fixed the aggregate-ELO decimal leak: the BE returns avg-ELO / avg-ELO-on-draw / bracket avg-ELO as one-decimal NUMERIC, so a new `formatElo` helper (`apps/mobile/lib/gym-manager/stats-format.ts`) rounds them to whole numbers for display, matching the integer ELO shown everywhere else. Applied in `stats-parts.tsx` (`StatHero`), `stats.tsx` (avg ELO on draw), and `bracket-card.tsx` (bracket avg ELO).
- Unified H8 momentum rendering with the bracket cards: `StatHero` now passes `Math.round(momentum)` to `DeltaNumber` so a fractional momentum no longer leaks a raw decimal (the bracket cards already round via `formatMomentum`).
- Made the H10 bracket count + empty state meaningful (`apps/mobile/app/(app)/(tabs)/gym-manager/stats-by-elo.tsx`): the BE always returns all four fixed brackets, so the screen now filters to populated brackets (`athleteCount > 0 || matchCount > 0`) before rendering, totaling and counting off that filtered set. An empty gym now shows the "No Bracket Data Yet" empty state instead of four 0/0 cards and a "4 BRACKETS" line.

**Mobile gym-owner portal: H6 roster + H7 athlete detail (epic jits-7xv.3, 2026-06-05)**

**Added**
- Gym Manager roster screen (`apps/mobile/app/(app)/(tabs)/gym-manager/roster.tsx`): H6 active-member list reached from the hub's "Athletes" shortcut. Members are ordered by ELO DESC (BE order preserved), each row showing a circular avatar, name (+ "· You" for the signed-in manager), a mono meta-line (ELO · last-active · `PROVISIONAL` badge for < 20 matches), and a right-aligned stat block (current ELO + most-recent ELO delta). Pull-to-refresh; manager-gated with a "No Managed Gym" fallback. Loads via the new `getGymRoster` wrapper (no direct `.rpc()`).
- Gym Manager athlete detail screen (`apps/mobile/app/(app)/(tabs)/gym-manager/athlete/[id].tsx`): H7 manager-scoped member detail — hero ELO tile, four stat tiles (Matches, Record `W·L·D`, Win Rate, Peak ELO), an "ELO Trend · Last 10" sparkline, and the "Match History · Last 5" list (opponent + finish type + signed ELO delta). Resolves the managed gym via `useManagedGyms`; the display name is passed through the navigation param (the detail RPC does not echo it). Loads via `getGymAthleteDetail`; handles the `NOT_GYM_MANAGER`/`NOT_GYM_MEMBER` gating codes with distinct fallbacks.
- `apps/mobile/lib/gym-manager/use-gym-roster.ts` + `use-gym-athlete-detail.ts`: cancelled-ref hooks (W3-4 standard) that map the manager-gating `Result<T>` failure codes onto `isManager`/`notMember` flags so the screens can render the not-authorized path.
- `apps/mobile/components/gym-manager/roster-row.tsx`, `athlete-detail-parts.tsx` (`DetailHeader`, `StatTile`/`StatGrid`, `RecentMatchRow`, `SectionLabel`), and `elo-sparkline.tsx` — a `react-native-svg`-free column-chart sparkline scaled into a 48pt band (newest column Signal Red). Reuses the `Avatar32`, `DeltaNumber`, and `EloTile` elo-system primitives; all numeric values `font-mono` tabular-nums; no drop shadows.
- `apps/mobile/lib/gym-manager/roster-format.ts`: pure RN-free formatters (`formatLastActive`, `formatWinRate`, `formatFinish`) shared by the row + detail parts.
- Tests: `apps/mobile/__tests__/lib/gym-manager/roster-format.test.ts` (10 cases: last-active relative phrasing + no-match fallback, win-rate rounding + em-dash, submission vs time-decision finish labels).

**Mobile gym-owner portal: H2 sessions list + H3 create/edit (epic jits-7xv.2, 2026-06-05)**

**Added**
- Gym Manager sessions screen (`apps/mobile/app/(app)/(tabs)/gym-manager/sessions.tsx`): H2 sessions list reached from the hub's "Schedule" shortcut. All/Upcoming filter chips (no "Recurring" chip — recurring schedules are templates), one-time session rows, a top-right `+` and a sticky bottom "New Session" CTA. Reuses `getGymDetail` (already returns only `scheduled`/`active` sessions ending in the future, ascending) via the new hook — no new RPC. Manager-gated with a "No Managed Gym" fallback.
- `apps/mobile/lib/gym-manager/use-gym-sessions.ts`: loads gym name + manager flag + the session list with a cancelled-ref guard (W3-4 standard).
- `apps/mobile/components/gym-manager/session-edit-sheet.tsx`: H3 one-time create/edit bottom sheet (no recurrence UI). Session name, native date + time pickers (iOS spinner / Android `DateTimePickerAndroid`), 1h/2h/3h duration presets (end derived from start + duration), and max participants. Edits write through `updateSession`; "Delete Session" soft-cancels via `cancelSession` behind a confirm Alert. All mutations go through the `@jits/shared` typed wrappers and honor the `Result<T>` shape.
- `apps/mobile/components/gym-manager/session-row.tsx`: H2 row — mono day/time block, title + "One-time · May 16" sub-label, chevron (or LIVE pill for an active session); numeric values `font-mono` tabular-nums.
- `apps/mobile/lib/gym-manager/session-datetime.ts`: pure RN-free date/time helpers (`combineDateAndTime`, `addHours`, `durationHours`, `formatSessionRowParts`, `formatSessionRowDate`) shared by the edit sheet + row.
- Tests: `apps/mobile/__tests__/lib/gym-manager/session-datetime.test.ts` (11 cases: date/time combine, duration add/derive/round/floor, row label formatting).

**Fixed** (jits-7xv.2 adversarial review)
- `apps/mobile/components/gym-manager/session-edit-sheet.tsx`: editing a session no longer silently rewrites its end time. The edit sheet now tracks whether the manager actually moved the start or duration and only sends `scheduledStart`/`scheduledEnd` to `updateSession` when one of them changed; a title- or max-only edit (and any session whose real length isn't a 1/2/3h preset, e.g. a 4h or 90-minute session) keeps the row's true times instead of coercing the end to a rounded preset.
- `apps/mobile/components/gym-manager/session-edit-sheet.tsx`: the create/edit draft is now re-seeded every time the sheet opens (the trigger lives mounted for the screen's lifetime), so a "New Session" prefill can no longer go stale and land in the past. A client-side guard mirrors the backend "no sessions in the past" rule (now − 5min grace) and surfaces a clear toast instead of a raw Postgres error when a schedule write would start in the past.
- Tests: `apps/mobile/__tests__/components/gym-manager/session-edit-sheet.test.tsx` (3 cases: title-only edit omits schedule fields, duration change rewrites schedule, past-start schedule write is blocked with a toast).

**Mobile gym-owner portal: H1 hub + manager-gated tab (epic jits-7xv.1, 2026-06-05)**

**Added**
- Gym Manager tab + route group (`apps/mobile/app/(app)/(tabs)/gym-manager/_layout.tsx`, `index.tsx`): a fifth bottom-nav tab shown only to athletes who manage at least one gym. The H1 hub shows a next-session plate (live session, else soonest upcoming, with a "3H 14M"-style countdown + RSVP/cap meta), This-Month metric tiles (active athletes, matches), and shortcut tiles to Sessions, Athletes (Roster), Gym Stats, and Gym Ladder (Documents + Session Stats are toast placeholders for now). Reuses `getGymDetail` + `getGymManagerStats`; no new RPC.
- `apps/mobile/lib/gym-manager/use-managed-gyms.ts` (resolves the athlete's managed gym(s), gates the tab + drives the hub gym id), `use-gym-hub.ts` (loads the hub data with a cancelled-ref guard), `format-countdown.ts` (pure "3H 14M"/"2D 5H"/"0M" formatter with no 2-hour ceiling, unlike shared `formatTimeUntil`), and `components/gym-manager/hub-parts.tsx` (NextSessionPlate, MetricTile/Grid, ShortcutTile/Grid, SectionLabel; all data values `font-mono` tabular-nums, accent plate, no shadows).
- `getManagedGyms(supabase, athleteId)` + `ManagedGym` in `packages/shared/src/api/queries.ts`: typed read of `gym_managers` joined to `gyms` (name/city) for portal entry resolution.
- Tests: `apps/mobile/__tests__/lib/gym-manager/format-countdown.test.ts` (10 cases: minutes/hours/days/at-or-past-start).

**Changed**
- `apps/mobile/components/layout/elo-tab-bar.tsx`: honor a tab whose `tabBarButton` renders null (hidden-but-mounted), so the gym-manager tab stays hidden for non-managers.
- `apps/mobile/app/(app)/(tabs)/_layout.tsx`: register the gym-manager tab, gated on `useManagedGyms`.

**Mobile: shipped to TestFlight build 16 (v0.1.0, 2026-06-05)**

Promoted iOS build 16 to TestFlight (EAS build `ef5d54ec`, IPA `vymincKnhPtzSyt1pK7aLi`, auto-submitted to App Store Connect app `6774629438`, submission `9b36d53b`; remote build number auto-incremented to 16). Carries the match-flow recording fixes below (P0 `jits-ait` end-match-before-record and P1 `jits-zse` finish-time-required), both verified end-to-end in the iOS simulator against an automated realtime NPC opponent. Targets the current/staging backend (`EXPO_PUBLIC_APP_ENV=staging`), same as build 15; the production backend cutover remains the separate `jits-i1n` task. Quality gate green before build: typecheck (all workspaces), 401 tests (mobile 204, web 39, shared 158), iOS `expo export`. Tester "What to Test" note must be set in App Store Connect (EAS submit does not push it).

**Mobile match flow: fix two bugs that blocked recording a match result (jits-ait, jits-zse, 2026-06-05)**

**Fixed**
- (P0, jits-ait) The session match flow could never record a result or apply ELO. Tapping "End Match" called `end_match` (`apps/mobile/lib/match-flow/use-live-controls.ts`), which flips `matches.status` to `completed`; the very next step then called `record_match_result`, which hard-requires `status='in_progress'` and rejected the now-completed match with `invalid_status` ("Match is not in progress"). The match ended `completed` with `result=null` and **no ELO change for either athlete** (and a reload mapped `completed`→`summary`, skipping result/confirm entirely). `handleEnd` no longer calls `end_match`: it stops the local timer, broadcasts match-ended to the opponent, and advances to result entry; the match stays `in_progress` until `record_match_result` completes it (the `trg_release_session_participants` trigger still releases participants on the `in_progress`→`completed` transition). This brings the mobile flow into parity with the web session flow (`apps/web/.../steps/fighter-live-step.tsx`), which already goes start→record with no `end_match`. The `endMatch`/`end_match` wrapper is retained (with a regression-guard note in `packages/shared/src/api/mutations.ts`) for a future "abandon / no-result" path.
- (P1, jits-zse) A submission result with no finish time failed silently. `apps/mobile/components/match-flow/steps/result-step.tsx` `canSubmit` treated an empty finish time as valid (and `submission-fields.tsx` labeled the field "Finish Time (optional)"), but the BE `record_match_result` *requires* `finish_time_seconds` for a submission (`missing_fields`) — so "Record Result" was tappable with no finish time, fired the RPC, failed, and left the match stuck `in_progress` with only a "couldn't record" toast. `canSubmit` now requires a non-empty + valid finish time for submissions; the field label dropped "(optional)". Draw path and `isFinishTimeValid` (+ its 13 tests) unchanged. Web's form is unaffected (it pre-fills finish time with the elapsed match time).

**Verification**
- Both fixes verified **end-to-end in the iOS simulator** driving the real app (Nia Costa) against an automated realtime NPC opponent (Demo Red): weights → ready-check → live timer → End Match (match correctly stays `in_progress`) → record submission (ELO applied: winner +13 / loser −13) → confirm → "YOU WON". Also verified headless across in-session-challenge + random matchmaking and submission + draw outcomes (real RPCs through RLS). Filed `jits-27s` (P2): the confirm step can strand a user on "waiting for opponent to confirm" if the opponent's realtime confirmation broadcast is missed (works in the common two-live-athletes case; needs a design decision before fixing). Quality gate green: typecheck (all workspaces), mobile 204 tests.

**Mobile: shipped to TestFlight build 15 (v0.1.0, 2026-06-05)**

Promoted iOS build 15 to TestFlight (EAS build `7294749a`, IPA `f9CBAXH4XdH2VzUejtgdoe`, auto-submitted to App Store Connect app `6774629438`; remote build number auto-incremented to 15). Carries today's mobile QA + Design QA sweep (epic `jits-a8y`): the P0 presence-channel fix, all eight P1 fixes (`jits-a8y.2`–`.9`), and the six P2 correctness fixes (`jits-a8y.10`/`.11`/`.12`/`.14`/`.15`/`.21`). Quality gate green before build: typecheck (all workspaces), 401 tests (mobile 204, web 39, shared 158), iOS `expo export`. Targets the current/staging backend (`EXPO_PUBLIC_APP_ENV=staging`); the production backend cutover is the separate `jits-i1n` task. Tester "What to Test" note must be set in App Store Connect (EAS submit does not push it).

**Mobile QA + Design QA sweep: P0 + P1 fixes (epic jits-a8y, 2026-06-05)**

A 5-agent mobile-only review (3 functional QA, 2 design QA) surfaced 33 findings (filed under epic `jits-a8y`); the P0 and all P1 items were fixed, independently reviewed, and shipped green (typecheck all workspaces; mobile 192, web 39, shared 158 tests).

**Fixed**
- (P0, jits-a8y.1) Online presence was non-functional: `apps/mobile/lib/presence/use-online-presence.ts` subscribed to a per-mount topic `app:online:${mountId}`, so Supabase Presence never synced the athlete with anyone (each mount was alone on its own channel) and they never appeared in web's set. Now subscribes to the shared constant topic `"app:online"` with `presence.key = athleteId` (matching web); `mountId` is retained only as a stale-write guard in the `sync` handler. AppState foreground/background track/untrack and channel cleanup unchanged.
- (P1, jits-a8y.2) Waiver/TOS acknowledgement was silently dropped for every brand-new signup: `apps/mobile/lib/profile-setup/use-setup-submit.ts` `acceptTos()` only wrote `waiver_acknowledgements` when an athlete row already existed (a first-time user has none), and `submit()` never wrote it. `submit()` now performs an idempotent (check-then-insert; the table's unique key includes a NULL `session_id`, so NULLs-distinct means upsert/23505 cannot dedup) waiver-ack write against the resolved athlete id, mirroring web `eua-form.tsx`; `acceptTos()` made idempotent too. No trigger-guarded athlete columns are written.
- (P1, jits-a8y.3) Match summary showed a wrong post-match ELO: `apps/mobile/components/match-flow/match-step-renderer.tsx` computed `current_elo + eloDelta` while `current_elo` was already post-match (after `refresh()`), double-counting one delta. Now threads the authoritative `elo_before`/`elo_after` from the participant into `steps/summary-step.tsx` (no arithmetic); casual matches (NULL elo, delta 0) keep the no-tick single-tile behavior.
- (P1, jits-a8y.4) Live match had no back-navigation guard: iOS swipe-back / Android hardware-back could abandon an `in_progress` match (the visual back button was hidden but the gesture was live), orphaning it with no resume path. `apps/mobile/components/match-flow/match-flow-wizard.tsx` now reports the active step up via `onStepChange`; `apps/mobile/app/(app)/session/[id]/match/[matchId].tsx` blocks back via `usePreventRemove` + `Stack.Screen gestureEnabled:false` on the `live`/`end`/`result`/`confirm` steps (early/terminal steps stay navigable; the summary `router.replace` exits are unaffected).
- (P1, jits-a8y.5) A pending athlete who had already accepted TOS was trapped in the setup wizard with no exit (sign-out was wired only into the TOS step, which such a user skips). `apps/mobile/components/profile-setup/setup-wizard.tsx` now renders an always-available "Sign Out" tertiary on the identity/training steps (TOS keeps its own Exit), reusing the existing `signOut` + redirect.
- (P1, jits-a8y.6) Leaderboard ranks were renumbered after the gender filter: `apps/mobile/components/leaderboard/fighters-list.tsx` rendered `rank={index+1}` over the filtered array (a #14 male showed as #3) while the sticky "You" footer used the unfiltered rank and disagreed. Now renders the overall `item.rank` and sets the #1 styling from `item.rank === 1`.
- (P1, jits-a8y.7) Gym-detail fetch ignored its cancelled flag (the check sat in an empty `.then()`): `apps/mobile/app/(app)/(tabs)/gyms/[id].tsx` `fetchAll` now takes a live `isCancelled()` getter and gates every state setter, the error toast, and the `finally` loading setters on it, mirroring the canonical `use-session-for-join.ts` pattern. Pull-to-refresh (default `()=>false`) behaves identically.

**Changed (design system)**
- (P1, jits-a8y.8) Restricted Gain Green (`text-positive`) to genuine ELO increases only. Neutralized decorative green on count/rank data: Wins tile + `{wins}W` in `profile/stats.tsx`, `share-profile-sheet.tsx`, the Wins column in `athlete/head-to-head-card.tsx`, the winning side in `compare-stats-parts.tsx` (now `text-ink` vs `text-ink-3`), and the current-athlete rank in `ui/elo-system/rank-row.tsx`. Genuine rating-increase greens (match-card delta, `delta-number`, profile month delta) left intact.
- (P1, jits-a8y.9) Brought the error screen onto the brand system: `apps/mobile/components/error-boundary.tsx` now uses an ALL-CAPS `font-display` heading, `font-body`/`font-heading` (no system `font-medium`), and ELO tokens (`bg-surface`, `text-ink`/`text-ink-3`, `bg-cta`/`text-ink-on-cta`, `text-negative`, `border-hairline`) replacing legacy shadcn tokens; one primary CTA, sharp corners, no shadow, themes in light and dark.

**Fixed (P2 correctness follow-up, same epic)**
- (P2, jits-a8y.11) Unlocked Edit Profile: `apps/mobile/components/profile/account-section.tsx` now routes the Edit Profile row to `/profile-setup` (the setup hook auto-detects the editing path from the existing active athlete row, seeds values, and shows "Save Changes") instead of a dead "Coming soon" alert. The edit flow was already fully built, just unreachable.
- (P2, jits-a8y.10) Notification toggle now honors the mutation `Result`: `apps/mobile/app/(app)/settings/notifications.tsx` captures the prior value before the optimistic flip and, on a failed `updateNotificationPreferences`, reverts the toggle and shows an error toast (previously a failed save silently appeared to succeed).
- (P2, jits-a8y.12) Surface the IBJJF weight-division gap post-match: `apps/mobile/components/match-step-renderer.tsx` + `steps/summary-step.tsx` render an informational banner ("N weight class(es) apart, heavier athlete's ELO was adjusted") on the ranked summary when `weight_division_gap > 0`, sourced from the BE-stamped per-participant field (identical on both rows). Styled as a metadata/informational plate (surface-shift, mono tabular-nums, no decorative color), shown to both athletes; casual / zero-gap render nothing.
- (P2, jits-a8y.14) Validate finish-time against match duration: added a pure `isFinishTimeValid(input, durationSeconds)` helper in `apps/mobile/lib/match-flow/parse-finish-time.ts` (empty stays valid; non-empty must parse and be `<= duration`); `steps/result-step.tsx` folds it into `canSubmit` (disables the CTA on an over-duration/malformed time) and `steps/submission-fields.tsx` shows an inline hint. `parseFinishTime` itself unchanged. Added 13 tests (in-bounds, boundary, over-duration plain + mm:ss, unbounded `59:59`, malformed, empty/whitespace).
- (P2, jits-a8y.15) `apps/mobile/lib/session/use-session-lobby-realtime.ts`: the realtime INSERT handler now uses `.maybeSingle()` instead of `.single()`, so a joining athlete the viewer cannot read under RLS resolves to `null` (handled by the existing guard) rather than throwing an unhandled promise rejection.

**Changed (a11y)**
- (P2, jits-a8y.21) `apps/mobile/app/(app)/settings/index.tsx`: raised the settings nav rows (Notifications, Help, Video, Feedback, Sign out) to a 44px minimum touch target (`min-h-11`) without changing label size or layout.

**Mobile: close create/edit bottom sheets after a successful mutation (jits-f95, 2026-06-04)**

**Fixed**
- After creating a session (and likewise creating a gym, editing a gym, or saving a session template) the bottom sheet stayed open on success — the form just sat there after the "created" toast. Root cause: the submit handlers live in the component that renders `<Sheet>`, which sits above the `SheetContext` provider and so couldn't call `close()`.
  - `apps/mobile/components/ui/sheet.tsx`: added an imperative `controllerRef?: React.Ref<SheetController>` to `<Sheet>` (exposes `{ open, close }` via `useImperativeHandle`) so a parent can dismiss its own sheet.
  - `apps/mobile/components/session/create-session-sheet.tsx`, `components/gyms/create-gym-sheet.tsx`, `components/gyms/edit-gym-sheet.tsx`, `components/session/template-form-sheet.tsx`: hold a `sheet` ref, pass `controllerRef={sheet}`, and call `sheet.current?.close()` after the mutation succeeds (the sheet's content unmounts on dismiss, so the form also resets for next open).

**Mobile: fix top-right accessory sheets collapsing into a tiny corner box (jits-utl, 2026-06-04)**

**Fixed**
- Tapping a header right-action accessory (gym-detail Edit pencil, gym-list Create `+`, profile/athlete Share, Home notifications bell) rendered a tiny ~half-height box pinned to the top-right corner (just the drag handle visible) instead of a full-width bottom sheet. Root cause: `apps/mobile/components/ui/sheet.tsx` and `apps/mobile/components/notifications/notification-panel.tsx` used the **non-modal** `@gorhom/bottom-sheet` `<BottomSheet>`, which is rendered inline in the React tree and measures its immediate parent to compute the window height. Mounted inside `AppHeader`'s ~32px `rightAction` slot, the sheet sized itself to that slot — hence the collapsed corner box. Affected every sheet triggered from a constrained container, i.e. all top-right accessories.
  - `apps/mobile/components/ui/sheet.tsx`: converted the shared `Sheet` primitive to `<BottomSheetModal>` (portals into a root host, always measures the full window). `open()`/`close()` now map to `present()`/`dismiss()`. Consumers (`EditGymSheet`, `CreateGymSheet`, `CreateSessionSheet`, `TemplateFormSheet`, `ShareProfileSheet`) are unchanged — they only compose `<Sheet>` and inherit the fix.
  - `apps/mobile/components/notifications/notification-panel.tsx`: same non-modal → `<BottomSheetModal>` conversion (`expand()`/`close()` → `present()`/`dismiss()`).
  - `apps/mobile/app/_layout.tsx`: mounted `<BottomSheetModalProvider>` (from `@gorhom/bottom-sheet`) inside `GestureHandlerRootView` / `SafeAreaProvider`, wrapping the app screen tree, so the modal sheets have a full-screen portal host. `OfflineBanner` + `Toaster` stay above it so they stack over an open sheet.

**Mobile: fix dead back chevron on the gym detail (and other deep-link/reload entry routes) (jits-jg4, 2026-06-04)**

**Fixed**
- The gym-detail header's top-left back chevron did nothing when `/gyms/[id]` was the *entry* route (a full JS reload, a `/gyms/*` universal link, or OS state restoration), because the custom `AppHeader` calls `router.back()`, which silently no-ops when the stack has no screen to pop. No nested navigator declared an `initialRouteName`, so the deep screen was the only entry on its stack.
  - `apps/mobile/app/(app)/(tabs)/gyms/_layout.tsx`, `apps/mobile/app/(app)/_layout.tsx`, `apps/mobile/app/(app)/(tabs)/profile/_layout.tsx`: added `export const unstable_settings = { initialRouteName: ... }` anchors (`index` / `(tabs)` / `index`) so the list/tab navigator is always placed beneath the pushed detail screen (`gyms/[id]`, `athlete/[id]`, `session/[id]`, `settings`, `profile/stats`) — back then pops to a real parent even on deep-link/reload entry. No effect on the normal in-app push flow (the anchor is already the first screen there).
  - `apps/mobile/components/layout/app-header.tsx`: hardened the back chevron with a `router.canGoBack()` guard plus an optional `backFallback?: Href` prop — when there is genuinely no history to pop, it `router.replace(backFallback)` instead of being a dead button. `apps/mobile/app/(app)/(tabs)/gyms/[id].tsx` passes `backFallback="/gyms"` on both its headers (main + not-found) as the explicit safety net.

**Match flow: Ready-Check Cancel/Leave so a stuck athlete can abort cleanly (jits-3ie.1, 2026-06-04)**

**Added**
- `jr_be` migration `supabase/migrations/20260604000000_cancel_session_match.sql`: adds `cancelled` to the `matches.status` CHECK constraint and a `cancel_session_match(p_match_id uuid)` RPC (SECURITY DEFINER, `search_path=public`, granted to `authenticated`). A competitor may call it while the match is still `pending`; it verifies the caller is one of the two participants (`auth_athlete_id()`), marks the match `cancelled`, and RELEASES BOTH `session_participants` rows back to `status='available'` / `current_match_id=NULL` so neither athlete is stranded by the `create_session_match` in_match lock. Non-participant -> P0001/`not_participant`; non-pending match -> P0001/`invalid_status`; missing match -> P0001/`not_found`. DB test `supabase/tests/038_cancel_session_match_test.sql` (16 assertions) covers happy path (both released, match cancelled), non-participant rejection (state unchanged), in_progress rejection, and missing-match.
- `packages/shared/src/api/mutations.ts` (`cancelSessionMatch(supabase, matchId): Promise<Result<void>>`): thin wrapper over the RPC, errors mapped via `mapPostgrestError`. `packages/shared/src/api/mutations.test.ts` (4 cases) covers the call shape and `not_participant` / `invalid_status` / unknown error mapping.
- `apps/mobile/components/match-flow/steps/ready-step.tsx`: a "Cancel Match" SECONDARY destructive affordance (Signal-Red `text-negative` text button, below the primary Ready CTA, shown in both the pre-ready and "waiting for opponent" states). Confirms via `Alert` ("Cancel match? Your opponent will be returned to the lobby."), calls `cancelSessionMatch`, broadcasts `match_cancelled` on the match-sync channel, then routes back to `/(app)/session/[id]/lobby`. The opponent's ready step receives the broadcast via a new `onMatchCancelled` callback, shows a toast, and navigates itself back to the lobby. `sessionId` is now threaded through `apps/mobile/components/match-flow/match-step-renderer.tsx`.
- Web parity (minimal): `apps/web/app/(app)/session/[id]/match/[matchId]/steps/ready-check-step.tsx` gains the same "Cancel Match" ghost/Signal-Red secondary button (`window.confirm` -> `cancelSessionMatch` -> broadcast -> `router.replace` to lobby) plus the `onMatchCancelled` opponent handler; `sessionId` threaded through `match-flow-wizard.tsx`.

**Changed**
- `packages/shared/src/hooks/use-session-match-sync.ts`: added a `match_cancelled` broadcast event + `onMatchCancelled` callback and a `broadcastMatchCancelled()` sender. Regenerated `packages/shared/src/types/database.ts` (`db:types`) now includes `cancel_session_match`.

**Shared: stop the "Realtime send() falling back to REST" warning on broadcast (jits-3ie.6, 2026-06-04)**

**Fixed**
- `packages/shared/src/hooks/use-session-match-sync.ts`, `use-match-sync.ts`, `use-lobby-sync.ts`: fire-and-forget broadcasts fired before the channel finished JOIN (`!canPush()`), tripping realtime-js's "send() is automatically falling back to REST API… use httpSend() explicitly" warning. Each hook now tracks the `SUBSCRIBED` status (via the `subscribe` status callback) and routes broadcasts through the websocket `send()` once joined, or the explicit `channel.httpSend(event, payload)` REST path before join. Delivery is unchanged for subscribers; the warning is gone.
- `apps/mobile/components/session/wizard/confirm-step.tsx`: the one-shot `participant_joined` broadcast on a transient channel now uses `channel.httpSend(...)` directly instead of `subscribe()` + `send()` (no JOIN wait, no warning).
- Tests: `use-session-match-sync.test.ts` and `use-lobby-sync.test.ts` mocks now model the `subscribe` status callback + `httpSend`, with new cases asserting pre-join broadcasts use `httpSend` and post-`SUBSCRIBED` broadcasts use `send`. Shared suite green.

**Mobile: chunked SecureStore adapter, kill the ">2048 bytes" auth-token warning (jits-3ie.7, 2026-06-04)**

**Changed**
- `apps/mobile/lib/supabase/secure-storage.ts` (`SecureStoreAdapter`): the Supabase auth session (access + refresh token + user metadata) serialized to one expo-secure-store key crosses the native ~2048-byte soft limit, producing a persistent "Value being stored in SecureStore is larger than 2048 bytes…" runtime warning. The adapter now CHUNKS on the native (iOS/Android) path: `setItem` splits the value into ≤2000-byte UTF-8 chunks (split on code-point boundaries, never mid-character) across `${key}.0`, `${key}.1`, …, writes the chunk count to `${key}.meta` last, and deletes any leftover higher-index chunks from a previously longer value (so token rotation orphans nothing). `getItem` reads the count and reassembles every chunk in order, returning the complete session string (or null if absent or if any chunk is missing, never a partial session). `removeItem` deletes all chunks + the meta key. The web/`localStorage` branch is unchanged. MIGRATION: a legacy single-key value (no meta) is read through by `getItem` so existing signed-in users are not logged out, and the next `setItem` re-chunks and removes the legacy key. Cold-start contract preserved: still a pure drop-in async adapter with the same `getItem`/`setItem`/`removeItem` interface the client consumes; `client.ts` `processLock` + the synchronous `onAuthStateChange` in `auth-context.tsx` (fix 322039e) are untouched, and `getItem` resolves with the full value so the auth gate cannot wedge on a partial read.

**Added**
- `apps/mobile/__tests__/lib/supabase/secure-storage.test.ts` (10 cases): >2KB round-trip with exact reassembly, per-chunk ≤2048-byte assertion, multi-byte (emoji) code-point-boundary round-trip, small/empty values, `removeItem` clears all chunks + meta + legacy key, token-rotation orphan cleanup, legacy single-key migration, missing-chunk returns null, and async-API contract. Targeted mobile typecheck clean; suite green (10/10).

**Shared: fix gym-list "LIVE" vs gym-detail "No Sessions" dead-end (jits-3ie.2, 2026-06-04)**

**Fixed**
- `packages/shared/src/api/queries.ts` (`getGymsWithSessions`): the gym LIST flagged a gym LIVE on `status='active'` alone, while the gym DETAIL (`getGymDetail`) only surfaces sessions with `scheduled_end > now`. A gym whose only active session had already ended therefore showed "LIVE / N in lobby" on the list but "No Sessions Scheduled" in detail (a dead end). Now the list applies the same rule as detail: `status='active' AND scheduled_end > now`. Added `scheduled_end` to the sessions select and gated the active/`hasActiveSession` determination on it, using the identical ISO-string `now` basis (`new Date().toISOString()`) that detail compares against. Both web and mobile consume this query, so both inherit the fix. Added `packages/shared/src/api/queries.test.ts` (4 cases) covering past-end (not LIVE), future-end (LIVE), mixed, and upcoming-scheduled. Targeted typecheck + shared suite green (149 tests).

**Mobile: shipped to TestFlight build 13 (v0.1.0, 2026-06-03)**

Promoted iOS build 13 to TestFlight (EAS build `9951131e`, auto-submitted to App Store Connect app `6774629438`; remote build number 12 → 13). Carries all three of the day's mobile fixes: tap-through icons, un-clipped JetBrains Mono numbers, and the cold-start "Loading…" auth-lock hang. Quality gate green before build: typecheck (all workspaces), 366 tests, iOS `expo export`. Tester "What to Test" note (add: first-open no longer stuck on "Loading…") must be set in App Store Connect; EAS submit does not push it.

**Mobile: fix intermittent cold-start hang on the "Loading…" screen (Supabase auth lock, 2026-06-03)**

User-reported: first open often stuck on a light "Loading…" screen until a force-quit + reopen. Root cause: supabase-js 2.105.4 on React Native has no `navigator.locks`, so auth-js fell back to a no-op lock — the mount-time `getSession()`, the `autoRefreshToken` timer, and the `INITIAL_SESSION` emission raced on the stored session and intermittently stalled the auth gate (`isLoading` never flipped false, so `app/index.tsx` sat on "Loading…" forever). The old `onAuthStateChange` callback also `await`ed a DB query inside the callback (a deadlock footgun once a real lock is active).

**Fixed**
- `apps/mobile/lib/supabase/client.ts`: added `lock: processLock` to the auth config (the required React Native setting; serializes concurrent session access, and its 5s `lockAcquireTimeout` means a stalled storage read now rejects instead of hanging the gate).
- `apps/mobile/lib/auth/auth-context.tsx`: made the `onAuthStateChange` callback synchronous (no awaited Supabase calls inside the lock) and moved the athlete-guard fetch into a separate effect keyed on `user.id`, which runs outside the lock. `isLoading` still gates on the first athlete fetch, so an active athlete never flashes the profile-setup redirect. Relies on auth-js emitting `INITIAL_SESSION` for cold-start hydration (verified in the installed version). Independent review confirmed no deadlock path and `isLoading` reaches false on every route. Quality gate green: typecheck, 366 tests, iOS `expo export`.

**Mobile: shipped to TestFlight build 12 (v0.1.0, 2026-06-03)**

Promoted iOS build 12 to TestFlight (EAS build `e7a2ef8f`, auto-submitted to App Store Connect app `6774629438`; remote build number 11 → 12). Bundles the two mobile fixes below: tap-through icons inside buttons, and un-clipped JetBrains Mono numbers. Quality gate green before build: typecheck (all workspaces), 366 tests, iOS `expo export`. Tester "What to Test" note (icons now tappable + numbers no longer clipped) must be set in App Store Connect; EAS submit does not push it.

**Mobile: fix vertical clipping of JetBrains Mono numbers (lineHeight too tight, 2026-06-03)**

User-reported: big ELO numbers and stat-tile digits ("1000", "0", "0%") were cut off top and bottom on Profile, Rankings, and Athlete screens (and historically Home). Root cause: hand-rolled numeric `<Text>` set `lineHeight` ≈ `fontSize` (1.0–1.09x), and iOS crops the glyph to the line box. The shared `EloTile` primitive already used the correct `fontSize * 1.1`, which is why Home stopped clipping.

**Fixed**
- Bumped `lineHeight` to ~1.2x `fontSize` on every clipping numeric display (12 spots / 10 files): `components/profile/{profile-header,profile-quick-stats}.tsx`, `components/athlete/{competitor-header (x3),head-to-head-card}.tsx`, `app/(app)/(tabs)/profile/stats.tsx`, `components/ui/elo-system/{rank-row,delta-number}.tsx`, `components/share-profile-sheet.tsx`, `components/match-flow/steps/timer-display.tsx`, `components/session/wizard/weight-step.tsx`. Only `lineHeight` changed (fontSize/letterSpacing untouched). Left the already-correct `EloTile` (1.1x) and the tuned splash animation alone. Quality gate green (typecheck + 366 tests).

**Mobile: fix icons swallowing taps inside buttons (SVG hit-test fall-through, 2026-06-03)**

User-reported: bottom-tab icons felt dead, the header back arrow had a "tiny/weird hit radius", and the profile share arrow appeared to do nothing. Root cause: `lucide-react-native` icons render as `react-native-svg`, which hit-tests against the drawn path; a tap landing on the icon's pixels was consumed by the SVG (no `onPress`) instead of bubbling to the parent `Pressable`, so only taps on empty space inside the button registered. The prior touch-target sweep added `hitSlop`/pressed-states but did not address this.

**Fixed**
- Wrapped every decorative icon that sits inside a touchable in `<View pointerEvents="none">` so the tap always falls through to the button. 21 sites across 20 files: `components/layout/{elo-tab-bar,app-header}.tsx`, `components/notifications/{notification-bell,notification-item}.tsx`, `components/session/{session-actions,session-templates,template-card,join-wizard}.tsx`, `components/session/lobby/participant-row.tsx`, `components/profile/account-section.tsx`, `components/auth/auth-form-field.tsx`, `components/share-profile-sheet.tsx`, `components/match-flow/steps/{live-controls,summary-step}.tsx`, `app/(app)/athlete/[id].tsx`, `app/(app)/(tabs)/{gyms/index,gyms/[id],profile/index}.tsx`, `app/(app)/session/[id]/lobby.tsx`, `app/(app)/settings/index.tsx`. Layout unchanged (wrapper shrinks to the icon; Text siblings untouched). Quality gate green (typecheck all workspaces, 366 tests).

**Mobile: leaderboard real-data + navigation + app-wide touch-target/UX polish, shipped to TestFlight build 11 (PR #27, 2026-06-03)**

Merged PR #27 to `development` and promoted iOS build 11 (v0.1.0) to TestFlight (EAS build `fa149447`, auto-submitted to App Store Connect app `6774629438`). Net of three reviewer-agent SHIP passes; quality gate green (typecheck, 366 tests, `expo export`).

**Changed**
- `apps/mobile/components/leaderboard/fighters-list.tsx`, `lib/leaderboard/use-leaderboard-data.ts`: every fighter row + the sticky "You" row now navigate to the athlete profile; removed the FABRICATED ELO trend/delta (was `current_elo` vs `highest_elo` rendered as fake green/red) — rows show a neutral `—`. Rank/ELO/name/gym/gender remain real; a real per-row 30-day delta needs a backend RPC (`jits-4zp.11`).
- `apps/mobile/app/(app)/athlete/[id].tsx`: profile header shows the athlete's name instead of the literal "ATHLETE".
- `apps/mobile/components/ui/elo-system/delta-number.tsx` + web twin: flat placeholder renders a clean `—` (not `— 0`).
- **App-wide touch-target / hit-area + pressed-state sweep** (from a multi-agent audit of all 102 mobile tappables, 60 substandard): primitives `components/ui/button.tsx`, `select.tsx`, `native-select.tsx`, `tabs.tsx`, `elo-system/{participant-row,rank-row,chip}.tsx`, `dialog.tsx`, plus `layout/{app-header,elo-tab-bar}.tsx` and ~24 per-site controls across auth, dashboard, gyms, session/match-flow, profile, settings — all now ≥44pt effective (hitSlop), with reactive `active:` pressed feedback and icon-button accessibility labels. Reactive press states only (no animation). Closes `jits-4zp.1`, `jits-4zp.5`; advances `jits-4zp.6`/`jits-4zp.10`.

**Research: app-wide safe UI/UX polish backlog (jits-4zp, 2026-06-02)**

10-agent audit (8 per-surface scanners + a safety/design critic + a synthesizer) for high-value, client-only, design-system-compliant UI/UX wins that need no backend and no new EAS build, excluding FTUE (jits-r75). No feature code; analysis + tracked work.

**Added**
- `research/013-ux-polish-backlog.md`: 8 prioritized items (4 P1: tappable leaderboard rows, non-red live timer, dead web filter chips + fabricated deltas, branded toasts; plus touch-target/a11y/haptics/red-number sweeps) + 2 deferred P3 batches. Filed as epic `jits-4zp` with 10 children; recommends three batched PRs (hitSlop, a11y labels, design-system numeric/color).

**Research: First-Time User Experience (FTUE) discovery + prioritized roadmap (jits-r75, 2026-06-02)**

Multi-agent discovery (recon both platforms + external best-practice research + a 4-expert consensus panel with an adversarial critic) into the new-user journey from first open to activation. No feature code; deliverable is analysis + tracked work.

**Added**
- `research/012-ftue-discovery-roadmap.md`: the report. Defines the aha moment (first ranked match that moves ELO off 1000) and the instrumentable activation milestone, maps current time-to-value and friction with `file:line` cites, and gives a prioritized roadmap (9 client-only quick wins, 3 medium, 4 bigger bets) with sequencing and open questions. Filed as epic `jits-r75` + 15 children; Apple Sign In cross-referenced to existing `jits-rag`.

**Mobile: Sentry user feedback (shake-to-report + screenshot) for the wider TestFlight rollout (jits-rls, 2026-06-02)**

Finishes the mobile Sentry wiring and turns the existing text-only feedback box into an impactful, screenshot-backed flow that lands in Sentry, where it can drive AI triage (the connected Sentry MCP reads it; Seer can analyze). Decision: Sentry-native User Feedback over a third-party SDK or a custom build (tightest AI loop, no new vendor; tradeoff: the RN form is screenshot-attach only, no freehand annotation). Mobile only. Uses the SDK's built-in shake + screenshot, so no `expo-sensors`/`react-native-view-shot` added.

Shipped as iOS v0.1.0 **build 10** to TestFlight (2026-06-02, EAS build `4a6836c9`, commit `3ea3f9c`). Verified before shipping with a local iOS Release build: the embedded Release bundle (`__DEV__` false, Sentry enabled) launched clean, so `Sentry.init`/`feedbackIntegration`/`Sentry.wrap` run on the release path without the launch crash that hit builds 3-4. Build 10 ships **without** source maps (the `SENTRY_AUTH_TOKEN` was added to EAS after it started); source-map upload activates automatically from the next build (`app.config.js` adds the `@sentry/react-native/expo` plugin once org+project+token are all on EAS).

**Added**
- `apps/mobile/lib/error-tracking/sentry-user-bootstrap.tsx`: side-effect component (mounted in `app/_layout.tsx` alongside the other bootstraps) that keeps Sentry's user context (`id`/`email`/`display_name`) in sync with the signed-in athlete so reports are attributed and the feedback form prefills name/email; clears on sign-out. No-ops until Sentry is initialized.

**Changed**
- `apps/mobile/lib/error-tracking/sentry.ts`: `Sentry.init` now sets `attachScreenshot`/`attachStacktrace` and registers `Sentry.feedbackIntegration({ enableShakeToReport, enableTakeScreenshot, ... })` with on-brand dark styling (Signal Red submit, 4px corners, no Sentry branding). Name/email prefill comes from the Sentry user scope (`setSentryUser()` sets `name` + `username`), NOT the `useSentryUser` option, whose values are used verbatim in 8.11.1 and would have prefilled the literal strings `"email"`/`"username"`. New exports: `isSentryEnabled()`, `showFeedback()` (opens `Sentry.showFeedbackForm()`), `setSentryUser()`/`clearSentryUser()`.
- `apps/mobile/app/_layout.tsx`: root is now wrapped in `Sentry.wrap()` (required: `Sentry.wrap` mounts the feedback form provider, so the shake/manual form can render) and mounts `<SentryUserBootstrap />`.
- `apps/mobile/app/(app)/settings/index.tsx`: the FEEDBACK row opens the Sentry feedback form when Sentry is live (falls back to the existing `/settings/feedback` text screen otherwise); added a tip that shaking the phone reports a bug. The legacy Supabase `feedback.tsx` screen is preserved as the no-DSN fallback.
- `apps/mobile/app.config.js`: conditionally appends the `@sentry/react-native/expo` config plugin only when `SENTRY_ORG` + `SENTRY_PROJECT` + `SENTRY_AUTH_TOKEN` are all present (the plugin only adds build-time source-map/dSYM upload; the native SDK is autolinked regardless). Requiring the token too means a credential-less build never attempts a (failing) upload. Keeps all secrets/slugs in the environment, nothing in the repo.
- `apps/mobile/.env.example`: documented the runtime `EXPO_PUBLIC_SENTRY_DSN` and the optional build-time `SENTRY_ORG`/`SENTRY_PROJECT`/`SENTRY_AUTH_TOKEN` (source-map upload).
- `apps/mobile/lib/error-tracking/sentry.ts` + `apps/mobile/app.config.js`: the DSN and `APP_ENV` are now baked into the config manifest (`extra.SENTRY_DSN`/`extra.APP_ENV`) and read from `Constants.expoConfig.extra` first, with a `process.env.EXPO_PUBLIC_*` fallback. Same hardening as `lib/env.ts`: relying on `EXPO_PUBLIC_*` Metro inlining alone silently dropped values from release bundles (builds 3-4), which would have made Sentry no-op on TestFlight.
- `apps/mobile/eas.json`: the `production` build profile now tags Sentry `environment: staging` (`EXPO_PUBLIC_APP_ENV` = `staging`) so the wider TestFlight rollout reports into a non-production Sentry bucket, separate from real users. The EAS `environment: production` scope is unchanged, so production Supabase creds still inject and TestFlight keeps using the production backend. Flip `EXPO_PUBLIC_APP_ENV` back to `production` at the real App Store launch.

**Mobile: native signup pickers, required city, free-agent in gym dropdown (2026-06-02)**

Aligning the native signup flow with web ahead of the first test invite, and replacing the custom bottom-sheet dropdowns with true platform pickers. Shipped as iOS v0.1.0 build 8 to TestFlight (2026-06-02, EAS build `fbfd3a59`).

**Added**
- `apps/mobile/components/ui/native-select.tsx`: reusable native option picker (built on `@react-native-picker/picker`), a pressable field that opens a modal with the native wheel (iOS) / control (Android) and a Done button. A leading placeholder row (value `""`) keeps an un-scrolled "Done" from silently committing a value (no pre-selection). Replaces the custom bottom-sheet `Select` for the gym and city fields.
- Dependencies `@react-native-community/datetimepicker`, `@react-native-picker/picker` (SDK 54 pinned); `apps/mobile/app.json`: added the datetimepicker plugin.

**Changed**
- `apps/mobile/components/profile-setup/date-of-birth-picker.tsx`: replaced the three custom month/day/year dropdowns with native `@react-native-community/datetimepicker` (iOS spinner / Android dialog). Enforces 16+ via `maximumDate`; a `touched` guard stops "Done" from silently committing the default date.
- `apps/mobile/components/profile-setup/training-step.tsx`: gym is now a native picker with "Free agent (no gym)" folded in as a sentinel option (no pre-selection, user must actively pick a gym or free agent), replacing the separate `Switch`. City is now a **required** native picker sourced from active gyms' cities (auto-filled when a gym is chosen). Training is the final wizard step.
- `apps/mobile/lib/profile-setup/{validation.ts,use-setup-submit.ts,use-setup-data.ts}`, `components/profile-setup/{setup-wizard.tsx,types.ts}`: city is required and always written (never null); `free_agent` derived from the gym sentinel (removed the `freeAgent` field from `WizardValues`); added a distinct/sorted `cities` list to the setup bootstrap.

**Removed**
- `apps/mobile/components/profile-setup/optional-step.tsx` and the `skipOptional` path (city moved into the required Training step).
- Sign in with Apple: it was implemented (auth-context + login + signup, `expo-apple-authentication`) but removed before shipping because the package injects the `com.apple.developer.applesignin` entitlement and the App ID's provisioning profile does not support it yet. The full implementation is preserved in commit `844b16d`; re-enable is tracked in jits-rag.

**Web: capture athlete weight in pounds to match the backend canonical unit (jits-7ry, 2026-06-02)**

The backend stores `athletes.current_weight` in pounds (`get_weight_division()` hard-codes IBJJF division boundaries in lbs), but web labeled the field "kg", validated 20-300, and wrote the raw number into the lbs column, so web-created weights were ~2.2x off and corrupted weight-division / ELO-stakes math. Mobile already stored lbs.

**Fixed**
- `apps/web/lib/profile-setup/signup-form-validation.ts`, `components/sign-up-form.tsx`, `components/auth/eua-form.tsx`, `app/(auth)/eua/page.tsx`, `app/(app)/profile/edit/{edit-profile-form.tsx,edit-profile-content.tsx}`, `app/(app)/profile/profile-hero.tsx`, `components/domain/compare-stats-modal.tsx`: relabeled weight inputs kg -> lbs, widened validation to 50-400 (matching mobile), with no conversion math (the raw value was always written to the lbs column). Renamed `weightKg` -> `weight` and `isWeightKgValid` -> `isValidWeight` across web consumers. Existing web-created rows still need a one-time data backfill (tracked in jits-1qj).

**Mobile: adopt the "Podium Tiers" (B3-11) app icon (2026-06-01)**

**Changed**
- `apps/mobile/assets/icon.png` + `apps/mobile/assets/adaptive-icon.png`: replaced the red "F" monogram with concept B3-11 "Podium Tiers" (from `design/icon-options/batch3/svg/theme4-ascend-b.svg`): three ascending podium tiers (Void → gray → Signal Red) on a `#0D0F14` Void field, with a gold breakthrough cap and a knocked-out up-arrow crowning the winner tier. Rendered to 1024×1024 via `rsvg-convert` and flattened to opaque RGB (no alpha) for App Store compliance.
- `apps/mobile/app.json`: Android `adaptiveIcon.backgroundColor` `#bf1212` -> `#0D0F14` to match the new icon's Void field (was tuned for the old red mark). Requires a native rebuild to take effect.

**Mobile: dark theme by default (2026-06-01)**

**Changed**
- `apps/mobile/app/_layout.tsx`: call NativeWind's `colorScheme.set("dark")` at module scope (before first paint) so the app is dark-first instead of following the OS scheme (which defaulted light). A stored user preference is still re-applied at launch by `ThemeProvider`'s `restore()`.
- `apps/mobile/tailwind.config.js`: `darkMode` `"media"` -> `"class"`. Required so NativeWind's `setColorScheme()` works: under `"media"` it throws, which silently broke `ThemeProvider`'s `restore()` and the profile Light/Dark/System toggle (they had never actually worked). The app uses no `dark:` variants, so the change is invisible to rendering but makes the in-app theme toggle functional and the dark default reversible. Verified on the simulator: default launch is dark, a stored "light" preference is honored, and switching themes no longer throws.

**Mobile: smooth "The Statement" launch splash hand-offs (2026-06-01)**

A screen recording showed two ungraceful seams in the launch sequence: after the native F-logo splash dissolved there was a ~150ms dead-black gap before "WE ARE" appeared, and at the end the statement vanished in a single hard-cut frame straight to the home screen. The reduced-motion fallback also popped the statement in at full opacity.

**Changed**
- `apps/mobile/components/ui/elo-system/splash-statement.tsx`: the overlay now cross-dissolves into the live app underneath (new `farewell` shared value drives the whole overlay's opacity 1->0 over `FADEOUT_MS`) instead of unmounting on a hard cut. `onDone()` now fires from the fade's completion callback (via `runOnJS`), in both the full-motion and reduced-motion paths. The outer overlay is now an `Animated.View` so its Void backdrop fades with it. Reduced-motion now fades the resting frame IN via a new `intro` (text-group opacity) value — opacity only, no transform/scale/glow motion — then dwells and cross-fades out, instead of popping in.
- `packages/shared/src/constants.ts` (`SPLASH_STATEMENT`): shifted the whole choreography 100ms earlier (`WEARE_DELAY_MS` 250->150, `IGNITE_DELAY_MS` 430->330, `AREYOU_DELAY_MS`/`HAPTIC_DELAY_MS` 1180->1080) so "WE ARE" rises right as the native splash finishes dissolving, closing the dead-black gap while preserving the internal rhythm; added `FADEOUT_MS: 300` for the dissolve; `TOTAL_MS` 2140->2040 now marks when the fade-out begins (onDone fires `FADEOUT_MS` later); added `REDUCED_MOTION_FADEIN_MS: 260` and set `REDUCED_MOTION_HOLD_MS` to 700 (readable dwell before the reduced-motion cross-fade).

**Mobile: fix TestFlight launch crash from missing Supabase env (2026-06-01)**

Production/TestFlight builds 0.1.0 (3) and (4) crashed ~400ms after launch with `EXC_CRASH (SIGABRT)`: a native TurboModule exception (`ObjCTurboModule::performVoidMethodInvocation -> objc_exception_rethrow -> std::terminate`). Root cause recovered by reproducing the crash in a local Release simulator build: `lib/env.ts` threw `Missing env var: EXPO_PUBLIC_SUPABASE_URL` at module-load (read by `lib/supabase/client.ts` during expo-router boot); RN surfaced it via `ExceptionsManager.reportException` (a void TurboModule method) which rethrew uncaught -> abort. The Supabase URL/anon key were not embedded in the release JS bundle (confirmed: 0 occurrences in build 4's `main.jsbundle`). Debug builds were unaffected because Metro inlines `.env` at serve-time; release bundles need the value baked in at build-time.

**Added**
- `apps/mobile/app.config.js`: dynamic Expo config that reads `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` from the build environment and writes them to `extra` (`SUPABASE_URL` / `SUPABASE_ANON_KEY`), which `lib/env.ts` reads first and which is embedded via the config manifest, independent of the flaky `EXPO_PUBLIC_*` Metro inlining. Fails the EAS build loudly (throws) when a required var is missing instead of shipping a binary that crashes on launch. Preserves the full `app.json` config (incl. `extra.eas.projectId`).
- `apps/mobile/__tests__/lib/env.test.ts`: guards the resolution order `extra` -> `process.env.EXPO_PUBLIC_*` -> clear throw.

**Changed (EAS infra, not in repo)**
- Consolidated the duplicate-named EAS environment variables `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` (previously a `production`-only var plus a separate `preview,development` var of the same name) into a single var each spanning `production, preview, development` (PUBLIC) -- structurally identical to the `EXPO_PUBLIC_GOOGLE_*` vars, which were injecting correctly. The duplicate-named variables are the most likely reason EAS skipped injecting the Supabase values into the build. Values are kept in the EAS environment only (the repo's secret-scan hook intentionally blocks committing the anon-key JWT).

**Web: App Icon Concepts design section (2026-06-01)**

**Added**
- `apps/web/app/design/app-icon-concepts/page.tsx`: new design-system section, a gallery of 18 candidate ELO RATED app-icon concepts grouped into six creative territories (E / rising-rating chart, typographic monogram, BJJ belt, grappling lock, rating climb, brutalist "Statement"). Server component, data-array driven, mirrors `style-guide/page.tsx` conventions; each icon shown under an iOS-style `rounded-[22%]` mask to preview how it reads as a home-screen icon.
- `apps/web/public/design/icons/team{1-6}-*.svg`: the 18 concept SVGs (vector, full-bleed 1024×1024, flat-color brand palette), copied from the working set at `design/icon-options/svg/`.
- `design/icon-options/`: working directory for the icon exploration (18 source SVGs, rendered PNGs, rounded previews, `contact-sheet.png`, `home-preview.png`, and `BRIEF.md`).

**Changed**
- `apps/web/app/design/layout.tsx`: added an "App Icons" tab to the design-system nav.
- `apps/web/app/design/page.tsx`: added an "App Icon Concepts" card to the design overview grid.
- `apps/web/app/design/app-icon-concepts/page.tsx`: now data-driven from a generated `icons.data.ts` module (rather than a hand-written array) so the gallery can be regenerated by rerunning the workflow; each tile now also shows the concept caption.

**Added (icon-generation workflow + batches)**
- `.claude/workflows/generate-app-icons.js`: reusable multi-agent workflow that generates 18 app-icon SVGs across 6 themes (one designer per theme, 3 distinct SVGs each), then an *independent* curator per theme renders, validates, brand-scores (1-5), and repairs any broken SVG. Parameterized by `batch` (and optionally `themes`) via `args`; output goes to `design/icon-options/<batch>/`.
- `design/icon-options/batch1/` + `batch2/`: the two icon batches so far, each a normalized working dir (`svg/`, `manifest.json` with `batch`/`num`/`label`/`date`/`themes`/`icons`). Batch 2 also has rendered PNGs + `contact-sheet.png`.
- `design/icon-options/build-registry.py`: idempotent, additive generator. Scans every `batch*/manifest.json`, copies each batch's SVGs to `apps/web/public/design/icons/<batch>/`, assigns each icon a stable stakeholder ID (`B<num>-NN`, numbered in theme-display order), sanitizes banned em-dashes out of concept text, and regenerates `icons.data.ts`. Rerunning after a new workflow batch appends it as a new section; nothing is removed.
- `design/icon-options/finalize-batch.py`: promotes a staged workflow run (`design/icon-options/_incoming/svg/`) into the next `batch<N>/` (moves SVGs, writes its `manifest.json` from the workflow result, runs `build-registry.py`). Makes reruns one safe command.
- `design/icon-options/batch1/` + `batch2/` + `batch3/`: the three icon batches (Foundations / Themed Territories / Round 3), each a normalized working dir (`svg/`, `manifest.json`); batches 2 and 3 also have rendered PNGs + `contact-sheet.png`.
- `apps/web/app/design/app-icon-concepts/icons.data.ts` (auto-generated) + `apps/web/public/design/icons/batch{1-10}/*.svg`.
- Ten batches (180 icons): B1 Foundations, B2 Themed Territories, B3 Round 3; subject themes B4 Grappling, B5 Wrestler, B6 Historic Gods; and radical-style explorations B7 Monoline, B8 Glossy Gradient, B9 Retro Pixel, B10 Vintage Crest. Themed/style batches were generated by per-run workflow variants (`design/icon-options/_workflows`-style scripts) that override the flat-brutalist brief; each ran a designer-then-independent-curator pass that renders, scores, and repairs every icon.

**Changed (accumulating, ID-labeled gallery)**
- `apps/web/app/design/app-icon-concepts/page.tsx`: an accumulating, multi-batch gallery. Renders `BATCHES`; the Foundations batch is pinned at the top as the reference set and every other batch follows newest-first. Each batch is its own dated `<section>` (batch number + label + formatted date + icon count + ID range) above its six theme sub-groups laid out in a 2-3 column grid of theme blocks. Icons render as compact ~96px tiles; each tile shows a stable ID chip (e.g. `B2-07`), the name, and an optional `QA n/5` curator score, with the full concept on hover. Ten batches preserved (180 icons).
- `.claude/workflows/generate-app-icons.js`: output now defaults to a neutral `_incoming/` staging dir instead of an existing batch, so a rerun whose `batch` arg does not propagate (it does not when launched by name) can never overwrite a published batch. Promotion to a numbered batch is handled by `finalize-batch.py`.

**Web: Persistent Sidebar authed shell (2026-05-29)**

**Added**
- `apps/web/components/layout/nav-config.ts`: single source of truth for the authed-shell nav, shared by both navs so they cannot drift. Exports `NAV_TABS` (Home `/`, Gyms `/gyms`, Rankings `/leaderboard`, Profile `/profile`), `isImmersiveRoute(pathname)` + the underlying `HIDE_PATTERNS` (extracted verbatim from `bottom-nav-bar.tsx`, scope unchanged), and `isActiveTab(href, pathname)`.
- `apps/web/components/layout/sidebar-rail.tsx`: new client component rendering the persistent left rail at `>= lg` only (`hidden lg:flex`, sticky full-height). `Wordmark` + the 4 `NAV_TABS` links (concept "01 Persistent Sidebar" active styling: Signal Red left accent + elevated bg) + a server-rendered footer slot. Returns `null` on immersive routes (same list as the bottom nav).
- `apps/web/components/layout/sidebar-footer.tsx`: `SidebarFooter` (async) fetches the active athlete null-safely via `getActiveAthlete()` (never `requireAthlete`; the shell wraps `/eua` and `/signup` and must not redirect), rendering a circular shadcn `Avatar` link to `/profile` + name + `current_elo` in `font-mono tabular-nums`. Renders nothing when there is no active athlete. Ships with `SidebarFooterSkeleton` for its Suspense fallback.

**Changed**
- `apps/web/app/(app)/layout.tsx`: wires the rail beside `{children}` in a `lg:flex` row so immersive routes (rail returns `null`) reflow to full width with no gutter. The footer fetch lives inside its own `<Suspense fallback={<SidebarFooterSkeleton/>}>`, and the rail itself is wrapped in `<Suspense>` (its `usePathname` is dynamic under Next 16 `cacheComponents`, same as `BottomNavBar`). Layout stays synchronous; all existing bootstraps and their Suspense boundaries (incl. the bare `DeploymentCheckBootstrap`) are unchanged. The shell root now paints the brand dark surface (`var(--bg-primary)`) instead of the shadcn `bg-background bg-gradient-subtle`, which resolved to a light gray with no `.dark` class active: with the desktop rail and a centered, width-capped column, that light layout background showed through the gutters and below short pages as a gray "box" around the dark content column. Painting the brand surface keeps the whole authed shell uniformly dark at every breakpoint (the content column was already `var(--bg-primary)`).
- `apps/web/components/layout/bottom-nav-bar.tsx`: now imports `NAV_TABS`/`isActiveTab`/`isImmersiveRoute` from `nav-config.ts` (rendered output unchanged) and gains `lg:hidden` so the bottom nav and the rail are never shown together.
- `apps/web/components/layout/page-container.tsx`: opt-in `wide?: boolean` prop. Default is unchanged (`max-w-md`; the ~24 other consumers are untouched); when set, the column widens to `lg:max-w-3xl lg:px-6` at `>= lg` while keeping the comfortable mobile column below `lg`.
- Widened only the 4 in-scope page bodies at `>= lg`: `apps/web/app/(app)/page.tsx`, `/leaderboard/page.tsx`, `/gyms/page.tsx` pass `wide` to `PageContainer`; `apps/web/app/(app)/profile/profile-content.tsx` (no `PageContainer`) gets `lg:max-w-3xl lg:mx-auto` on its content wrapper. No page internals were restructured (the Bento home redesign remains out of scope).
- `apps/web/components/layout/page-container.test.tsx`: adds assertions that the default stays narrow (no `lg:max-w-3xl`) and that `wide` adds the responsive widening classes while preserving the below-`lg` column.
- Design board freshness (now that concept 01 shipped): `apps/web/app/design/web-layouts/page.tsx` replaces the stale "the shipping app is currently a centered `max-w-md` mobile column" intro with the real adopted-shell description, adds a `shipped` flag + a neutral "Shipped" badge on the concept-01 tab and caption; `apps/web/app/design/page.tsx` corrects the Web Layouts card from "Six" to "Seven" concepts and notes concept 01 has shipped. Mock files (`web-layouts/concepts/*`, `_data.ts`) are pure layout and left untouched.

**Mobile launch reveal: "The Statement" splash + splash-variant flag (2026-05-29)**

**Added**
- `apps/mobile/components/ui/elo-system/splash-statement.tsx`: the new default cold-start
  brand reveal ("The Statement"). On the Void background, `WE ARE` (gray eyebrow) rises in,
  `ELO RATED` (white Bebas `Wordmark`, centered) locks in with a fade + subtle scale (no
  flash), then settles into a gentle, even glow breathe; `ARE YOU?` (Signal Red) rises in at
  the wordmark's right edge on the same beat as a Heavy haptic. Reanimated; honors
  `AccessibilityInfo.isReduceMotionEnabled()` (static resting frame, no haptic, then
  dismisses). The wordmark glow is the RN-faithful port of the CSS `brightness`/`text-shadow`
  glow (which don't animate on RN `Text`): a pixel-aligned pure-white duplicate `Wordmark`
  with a static halo, whose *opacity* is animated on the UI thread. Approved design reference:
  `research/assets/splash-statement-locked.html`.
- `packages/shared/src/constants.ts`: `SPLASH_VARIANT` (`climb` | `statement`),
  `DEFAULT_SPLASH_VARIANT` (`statement`), and `SPLASH_STATEMENT` timing block (single source
  of truth for the reveal sequence; reuses `SPLASH_REVEAL.EASING_BEZIER`).
- `apps/mobile/lib/splash/splash-variant.ts` (`getSplashVariant` / `setSplashVariant`):
  best-effort AsyncStorage device override (key `elo-rated:splash-variant`, validates against
  `SPLASH_VARIANT`, falls back to the default), mirroring the elo-cache pattern. Unit-tested
  (`apps/mobile/__tests__/lib/splash/splash-variant.test.ts`). A future Settings toggle can
  call `setSplashVariant()` to switch variants.

**Changed**
- `apps/mobile/app/_layout.tsx`: resolves the splash variant on cold start (settle-once with a
  short fallback so the native splash never hangs) and renders `<SplashStatement/>` (default,
  catch-all for any non-Climb value) or the parked `<SplashReveal/>` ("The Climb", still wired
  and ELO-fed). The Climb is parked, never deleted.

**Mobile: fix TestFlight launch crash from missing EAS build env (2026-05-29)**

**Fixed**
- `jits-00q` — cloud EAS builds (preview/production → TestFlight) crashed on app open. The Supabase client is constructed at module load (`apps/mobile/lib/supabase/client.ts`) and `apps/mobile/lib/env.ts` throws when `EXPO_PUBLIC_SUPABASE_URL`/`EXPO_PUBLIC_SUPABASE_ANON_KEY` are absent. The `apps/mobile/eas.json` profiles defined only `EXPO_PUBLIC_APP_ENV`, and `.env` (the sole place the creds live) is gitignored and not uploaded to cloud builds → uncaught startup throw → instant crash. Worked in dev because the local `.env` is present.

**Changed**
- `apps/mobile/eas.json`: added an `environment` (`development`/`preview`/`production`) to each build profile so the build loads that EAS environment's server-side variables. The Supabase + Google `EXPO_PUBLIC_*` credentials are provisioned as EAS Environment Variables (server-side, not committed — honors the repo JWT secret-scan guard), not hardcoded in `eas.json`.
- `apps/mobile/app.json`: corrected `updates.url` from the `PLACEHOLDER_PROJECT_ID` placeholder to the real EAS projectId (`146416ac-…`) so `expo-updates` targets the actual project (secondary correctness fix; not the crash cause).

**Web bug batch: build prerender, video pre-flight, video-progress hook (2026-05-29)**

**Fixed**
- `jits-v0n` — production `build:web` failed prerendering `/` (and, once `/` was fixed, `/leaderboard`, `/notifications`, `/settings`, `/settings/notifications`): each page's default export was `async` and awaited `requireAthlete()`/`requireAuth()` in the page body, outside `<Suspense>`, which violates Next 16 `cacheComponents` ("Uncached data accessed outside of <Suspense>"). All five pages are now synchronous; the guard already runs inside their Suspense'd content components, so auth/activation enforcement is unchanged. Verified: `build:web` generates all 51 pages; unauthed `/leaderboard`/`/notifications`/`/settings`/`/settings/notifications` return 307→`/login` (middleware) and unauthed `/` redirects to `/login` in-browser (page-level redirect streams correctly through Suspense — no 500).
- `jits-3ng` — `apps/web/hooks/use-video-recorder.ts`: the 2 GiB `MAX_UPLOAD_BYTES` cap was only checked after recording stopped, so a user could record for minutes then be rejected. Now tracks recorded bytes live in `ondataavailable`, exposes `nearingLimit` (≥90%), and auto-stops recording at the cap with a clear error (parity with mobile's pre-flight check). The post-record check remains as a backstop. `nearingLimit` is an additive, non-breaking field on the hook's return.
- `jits-02w` / `jits-5q6` / `jits-c67` / `jits-5uc` — `packages/shared/src/hooks/use-video-progress.ts`: (02w) the `rpcMissing→ref` mirror moved out of the render body into a `useEffect`; (5q6) removed `fetchSnapshot`/`scheduleRefresh` from the realtime-channel effect deps (version-gated via `versionRef`) so a non-memoized `supabase` no longer rebuilds the channel every render; (c67) `rpcMissing` now resets on `videoId` change and on `refresh()`, so degraded "Realtime-only" mode recovers after the RPC ships; (5uc) a transient fallback miss now signals via `error` ("Progress temporarily unavailable") instead of silently keeping stale data. Exported API unchanged.

**Mobile launch reveal: "The Climb" animated splash (2026-05-29)**

**Added**
- `apps/mobile/components/ui/elo-system/splash-reveal.tsx`: new cold-start brand reveal (concept "The Climb"). On a dark Void background, the logo's bars rise one-by-one like a rating climbing, an ELO odometer rolls up (JS rAF + easeOutCubic), the gold "breakthrough" peak pops, the `Wordmark` locks in, and a Signal Red accent rule wipes left→right. Reanimated (mirrors the LIVE-pill idiom) + `expo-haptics` heavy impact on the lock beat. Honors `AccessibilityInfo.isReduceMotionEnabled()` (renders a static resting frame, no motion, then dismisses). Theme-independent (always the Void "arena" palette).
- `packages/shared/src/constants.ts` `SPLASH_REVEAL`: single source of truth for the reveal timings/sequence (bar stagger/rise, peak pop, number roll, wordmark/rule timing, holds, `DEFAULT_ELO = 1481`, brand `EASING_BEZIER`). Consumed by mobile now; reserved for the future web intro.
- `apps/mobile/lib/splash/elo-cache.ts` (`getCachedElo` / `setCachedElo`): best-effort AsyncStorage cache (key `elo-rated:last-elo`) so a returning user watches *their own* rating climb. Falls back to `DEFAULT_ELO` on any miss/failure.
- `expo-splash-screen` dependency (SDK-pinned) wired in `apps/mobile/app/_layout.tsx`: `preventAutoHideAsync()` keeps the native splash up until `SplashReveal` paints and calls `hideAsync()`, for a seamless native→JS hand-off. The overlay mounts once per cold start after the cached ELO resolves.

**Changed**
- `apps/mobile/app.json`: native splash `backgroundColor` `#bf1212` → `#0D0F14` (Void) so the static native splash matches the reveal's background (no seam). Launcher adaptive-icon background stays Signal Red.
- `apps/mobile/lib/auth/auth-context.tsx`: persists `athlete.current_elo` to the device cache whenever it changes, feeding the next launch reveal.

**Mobile gym detail: wire Avg Session stat + Signal Red accent bar (2026-05-29)**

**Changed**
- `apps/mobile/app/(app)/(tabs)/gyms/[id].tsx`: `useGymDetailData` now fetches `getGymManagerStats` inside the existing `fetchAll` `Promise.all` and returns a ready-to-render `avgPerSession` string, replacing the hardcoded `"—"` placeholder. Uses the exact web-parity formula (`totalSessions > 0 ? (totalParticipants / totalSessions).toFixed(1) : "0"`, see `apps/web/app/(app)/gyms/[id]/gym-detail-content.tsx`). The stats fetch is wrapped in `.catch(() => null)` so a slow/failed analytics query degrades the tile to `"0"` and never blocks the gym render. Avg ELO stays `"—"` (its backing query is unbuilt; tracked in jits-ycq).
- `apps/mobile/components/gyms/gym-detail-parts.tsx`: `StatsGrid` now renders the wireframe E2 Signal Red `accentBar` on the populated Avg Session tile only. Per the brand "no decorative color" rule, the still-placeholder Avg ELO tile gets no accent until its data lands.

**Web parity: EloTile Signal Red accent bar (2026-05-29)**

**Added**
- `apps/web/components/ui/elo-system/elo-tile.tsx`: optional `accentBar` prop matching the mobile EloTile and the canonical `.elo-tile::after` wireframe spec (3px Signal Red bottom bar via `var(--accent-cta)`, with `position: relative` + `overflow: hidden`). Enabled on the web Home "Current ELO Rating" hero (`apps/web/app/(app)/page.tsx`); the design-system showcase (`apps/web/app/design/elo-system/page.tsx`) now demonstrates the `accentBar` variant.

**Web: fix /eua dead-end for incomplete (Google-SSO/seed) accounts (2026-05-29)**

**Fixed**
- `apps/web/components/auth/eua-form.tsx`: pending athletes with an incomplete profile (every Google-SSO and seed account) were stuck in an invisible loop at `/eua`. The form tried to activate via `update athletes set status='active'`, but the backend `guard_athlete_columns` BEFORE-UPDATE trigger silently reverts any client status write (`NEW.status := OLD.status`), so the UPDATE returned success with no error, `router.push("/")` ran, and `requireAthlete()` bounced the still-`pending` athlete straight back to `/eua` ("nothing happens"). Activation is owned by the `handle_athlete_activation` trigger, which flips `pending -> active` only when an `athletes` UPDATE supplies `current_weight` + (`primary_gym_id` OR `free_agent`). The form now collects the missing profile fields (weight, gender, DOB, city, gym/free-agent) when needed and writes them (triggering activation) instead of writing `status`; the dead `status` write is removed. The app-liability waiver ack insert is now idempotent (guarded by a prior select, since its `session_id` is NULL and the unique constraint won't catch repeats).
- `apps/web/app/(auth)/eua/page.tsx`: now a server component that fetches the current athlete (via `getCurrentAthlete`, not `requireAthlete`, to avoid the redirect loop), computes `needsProfile`, and passes the profile values + active gyms/cities to `EuaForm`.

**Mobile cleanup: silence dev warnings, dedupe athlete-photo URL helper (2026-05-29)**

**Changed**
- Moved `apps/mobile/app/(app)/(tabs)/gyms/gym-detail-parts.tsx` to `apps/mobile/components/gyms/gym-detail-parts.tsx` (it is a named-export helper, not a route; living under `app/` made expo-router warn "missing the required default export"). Import in `gyms/[id].tsx` updated to `@/components/gyms/gym-detail-parts`.
- New `apps/mobile/lib/athlete-photo.ts` (`athletePhotoSource`): single source of truth that resolves a bare Supabase storage key to a public URL, passes through absolute URLs, or returns null. `Avatar32` now routes `photoUrl` through it (previously it handed a bare key straight to `<Image>`, producing a `file://…/profile.png` "could not find image" warning). `match-card.tsx` and `profile-header.tsx` now import the shared helper instead of each carrying a private copy.

**Home hero ELO tile: vertical clip fix + Signal Red accent bar (2026-05-29)**

**Fixed**
- `apps/mobile/components/ui/elo-system/elo-tile.tsx`: the hero number was vertically clipped because `lineHeight` equalled `fontSize` (React Native crops the glyph box, unlike CSS `line-height: 1`); bumped `lineHeight` to `1.1x` for breathing room and added the brand-required `fontVariant: ["tabular-nums"]` (was missing on mobile).

**Added**
- `apps/mobile/components/ui/elo-system/elo-tile.tsx`: optional `accentBar` prop that renders the 3px Signal Red bottom accent bar from the canonical `.elo-tile::after` wireframe spec (with `overflow-hidden` so it follows the rounded corner). Enabled on the Home "Current ELO Rating" hero in `apps/mobile/app/(app)/(tabs)/(home)/index.tsx`.

**Profile tab: SWR cache + skeleton loading state (2026-05-29)**

**Changed**
- `apps/mobile/lib/profile/use-profile-data.ts`: the composed `{ stats, gymName, eloThisMonth, history }` payload now flows through `useCachedResource` (cache key `profile:${athleteId}`). The fetcher keeps the single `Promise.all([getAthleteStatsRpc, gymLookup, getMatchHistory])` (all three keyed only by `athleteId`, mutually independent) and derives `eloThisMonth` from that same history array. Errors surface via the existing `toast.error` while any stale payload stays on screen; `refreshing` maps to `isStale` and `onRefresh` is `refetch()` (the 600ms `setTimeout` is gone, no manual refresh state). Same public return shape (`{ stats, gymName, eloThisMonth, history, isLoading, refreshing, onRefresh }`).
- `apps/mobile/app/(app)/(tabs)/profile/index.tsx`: the cold-load `<ActivityIndicator>` is replaced by `ProfileSkeleton` (`<SkeletonProvider>` with a header `SkeletonPlate` (64px `SkeletonAvatar` + `SkeletonText lines={2}`), a 3-tile stat strip of `SkeletonBlock`s in a flex-row, then four `<SkeletonParticipantRow/>` under the "Recent Matches" `MetaTag`). `recent` continues to be served from the cached `history.slice(0, 5)` (no second round-trip). The remaining `<ActivityIndicator>` is the pre-auth `!athlete` guard only.

**Mobile Home tab: SWR cache + skeleton loading state (2026-05-29)**

**Changed**
- `apps/mobile/app/(app)/(tabs)/(home)/index.tsx`: rewrote the inline `useDashboardData()` hook on top of `useCachedResource` (cache key `dashboard:${athleteId}`), wrapping the existing parallel `Promise.all([getDashboardSummary, getActiveSession])` as the fetcher body (shared queries untouched). Cold start now renders a `DashboardSkeleton` (a hero `SkeletonBlock` h140 rounded-md for the ELO tile, an accent `SkeletonPlate` with `SkeletonText lines={2}` for the active-session slab, and a `SkeletonPlate` holding 3 `SkeletonParticipantRow` for recent activity) that mirrors the real layout, replacing the bare `<ActivityIndicator>` branch. The real header (Wordmark/NotificationBell/Avatar32) and Welcome-back block render above the skeleton since they don't depend on dashboard data. Pull-to-refresh now calls `refetch()` and drops the artificial 600ms `setTimeout` (SWR keeps stale data on screen while revalidating; `RefreshControl.refreshing` is driven by `isStale`). Fetch errors surface via the existing toast while stale data stays on screen.

**Rankings tab: SWR cache + list-body skeleton loading state (2026-05-29)**

**Changed**
- `apps/mobile/lib/leaderboard/use-leaderboard-data.ts`: routes the composed `{ athletes, gyms }` payload through `useCachedResource` (cache key `leaderboard:athletes`; the gender filter is client-side over the same payload, so it is NOT part of the key). The athletes-table SELECT and `getAthletesStatsRpc(ids)` stay strictly sequential inside the fetcher (the stats RPC genuinely depends on the returned IDs) with no wasted await between them; the fetcher checks the `CancelToken` before post-processing. Errors surface via the existing per-tab `toast.error` while any stale payload stays on screen. Hook still returns `{ athletes, gyms, isLoading, isRefreshing, refresh }` (`isRefreshing` now mapped from `isStale`).
- `apps/mobile/app/(app)/(tabs)/leaderboard/index.tsx`: the full-screen `<ActivityIndicator>` now gates on auth only (`authLoading || !athlete`). Once the athlete resolves, the header + Fighters/Gyms chips + gender filter paint immediately and the list body carries a `RankingsSkeleton` (`<SkeletonProvider>` with 8 static `<SkeletonRankRow/>`) until BOTH the athletes and stats land — never a half-empty list. The skeleton covers both the Fighters and Gyms views; `FightersList`/`GymsList` receive real data only when not loading.

**Parallelize independent sequential round-trips (latency, no behavior change) (2026-05-29)**

**Changed**
- `packages/shared/src/api/queries.ts` `getActiveSession()`: in both priority paths the gym-name lookup and the participant-count query (and, in Priority 2, the athlete check-in row) are now awaited together via `Promise.all` instead of serially. Each batched call depends only on the already-resolved session row (and `athleteId`), so none feeds another. Function signature, return shape, and every query (selects, filters, FK shapes) are unchanged.
- `apps/mobile/lib/profile/use-profile-data.ts`: collapsed the parallel `Promise.all([getAthleteStatsRpc, gymLookup])` + sequential `getMatchHistory` leg into a single `Promise.all([getAthleteStatsRpc, gymLookup, getMatchHistory])` (all three keyed only by `athleteId`, mutually independent). `eloThisMonth` is derived from that history array; the hook now also returns `history` (typed `getMatchHistory` wrapper, replacing the prior raw `supabase.rpc`).
- `apps/mobile/app/(app)/(tabs)/profile/index.tsx`: removed the duplicate `getMatchHistory` `useEffect` (a redundant network round-trip); `recent` is now sliced from the single cached `history` payload returned by `useProfileData`.

**Mobile: first/last name at signup, native elo-system restyling, Google SSO (2026-05-29)**

**Added**
- `apps/mobile/components/ui/elo-system/`: native ELO design-system primitive set (Plate, EloTile, Wordmark, Avatar32, LivePill, MetaTag, Chip, DataRow, DeltaNumber, OutcomeTag, ParticipantRow, RankRow), mirroring `apps/web/components/ui/elo-system/`.
- `apps/mobile/components/layout/`: `app-header.tsx`, `elo-tab-bar.tsx`, `page-container.tsx` layout primitives.
- `apps/mobile/components/auth/auth-buttons.tsx` (`CtaButton`/`TertiaryButton`) and `apps/mobile/components/profile-setup/elo-form-field.tsx` (`EloField`/`EloTextInput`).
- Native Google SSO: `signInWithGoogle` in `apps/mobile/lib/auth/auth-context.tsx` via `@react-native-google-signin/google-signin` (`GoogleSignin.signIn` -> `supabase.auth.signInWithIdToken`), wired into `apps/mobile/app/(auth)/login.tsx`. `apps/mobile/app.json` gains the google-signin config plugin (`iosUrlScheme`).
- `apps/mobile/app/(app)/(tabs)/gyms/gym-detail-parts.tsx`.

**Changed**
- Profile setup collects structured `first_name`/`last_name` (replacing single `display_name`); `display_name` kept in sync as a derived "First Last" label. Validation, submit payload, and the athlete read updated. Aligns with `jr_be` migration `20260529120000`.
- Mobile screens/components rebuilt on the elo-system primitives + ELO tokens (home, gyms, leaderboard, profile, sessions, match-flow, settings, auth, notifications). `apps/mobile/lib/tokens.ts` adds `textSecondary`/`textTertiary` + ELO palette; `apps/mobile/tailwind.config.js` gains the ELO radius/font scale; `apps/mobile/lib/theme/theme-provider.tsx` maps the new vars.
- `packages/shared/src/api/mutations.ts`: `createSessionTemplate` now sets `created_by` (via `auth_athlete_id`); `createInSessionMatch` timekeeper param aligned with the regenerated `database.ts`.

**Removed**
- `apps/mobile/components/athlete-card.tsx`, `athlete-card-parts.tsx`, `elo-badge.tsx` (superseded by elo-system primitives).

**Internal founders Kanban board at /design/board (2026-05-29)**

**Added**
- Backend (`/Users/msponagle/code/experiments/jr_be/supabase/migrations/20260529000000_admin_cards.sql`): new `public.admin_cards` table (`id`, `title`, `notes`, `status` checked `todo|doing|done`, `created_by` defaulting to `auth.uid()`, `created_at`, `updated_at`). Reuses the existing `set_updated_at()` trigger; RLS grants any authenticated user full CRUD (internal/undiscoverable for now). Self-contained and idempotent so it can be published to the remote project unchanged. **Applied to the LOCAL Supabase DB only** (this `jr_be` checkout has no migrations dir / git / config.toml, so `psql` was used directly; remote/prod application is a separate manual step).
- `packages/shared/src/api/queries.ts`: `AdminCard`/`AdminCardStatus` types and `getAdminCards()` query.
- `packages/shared/src/api/mutations.ts`: `createAdminCard()`, `updateAdminCard()`, `deleteAdminCard()` (all return `Result<T>`).
- `apps/web/app/design/board/page.tsx`: new `/design/board` route. Synchronous page wraps an async `BoardContent` (server-side fetch via `getAdminCards`) in `<Suspense>` per the cacheComponents pattern.
- `apps/web/app/design/board/kanban-board.tsx`: client board (To Do / Doing / Done columns) with add, move-between-columns, and delete, persisting via the shared mutations on the browser Supabase client.
- `apps/web/app/design/board/kanban-card.tsx`, `apps/web/app/design/board/add-card-input.tsx`: card and quick-add primitives.
- `apps/web/app/design/board/card-dialog.tsx`: click a card to open a detail dialog (shadcn `Dialog`) that edits the title and a description (the `notes` column) and shows `Created`/`Updated` relative times. Card faces are now clickable and show a compact "updated" timestamp.

**Changed**
- `packages/shared/src/api/queries.ts` + `mutations.ts`: `AdminCard` now exposes `updated_at` (added to the type and the select column lists) so the board can show last-updated times.
- `apps/web/app/design/page.tsx`: added "Founders Board" card to the design hub.
- `apps/web/app/design/layout.tsx`: added "Board" link to the design nav.
- `apps/web/lib/supabase/proxy.ts`: removed `/design` from `publicPaths`, so the entire design section (including the board) is now gated behind login via the existing `proxy.ts` middleware (unauthenticated requests 307 to `/login`). This is also what makes the board's authenticated-only RLS write path work without weakening the policy.
- `packages/shared/src/types/database.ts`: regenerated (`npm run db:types`) to include `admin_cards`.

**Web layout concepts: full-screen desktop directions for team preview (2026-05-29)**

**Added**
- `apps/web/app/design/web-layouts/page.tsx`: new `/design/web-layouts` route. A client-side switcher (segmented tabs) previewing seven full-screen desktop layout directions, each demonstrated on a different screen, in a full-bleed faux-browser frame with per-concept caption (blurb + pros/cons). Built to explore alternatives to the shipping app's centered `max-w-md` mobile column.
- `apps/web/app/design/web-layouts/_data.ts`: shared hardcoded placeholder data (athlete, rankings, gyms, profile stats, activity feed, fixtures/news, arena) so concepts render with no Supabase/auth and stay visually consistent.
- `apps/web/app/design/web-layouts/_frame.tsx`: `ConceptFrame` (full-bleed breakout + browser chrome) and `SectionLabel` shared primitives.
- `apps/web/app/design/web-layouts/concepts/`: seven concept components built from real `elo-system`/shadcn components and brand tokens: `sidebar-home` (persistent left sidebar, Home), `topnav-rankings` (top nav + wide centered, Rankings), `three-col-gyms` (nav, list, detail rail, Gyms), `bento-profile` (asymmetric bento grid, Profile), `split-arena` (55/45 immersive split, Arena), `strava-feed` (Strava-style social activity feed, Home/Activity), `espn-scores` (ESPN-style live scores ticker + news, Home/Live).

**Changed**
- `apps/web/app/design/page.tsx`: added "Web Layouts" card between "Canonical Wireframe" and "Web Screens".
- `apps/web/app/design/layout.tsx`: added "Web Layouts" link to the design nav.

**Public design assets synced with upstream SharePoint brand kit (2026-05-19)**

**Added**
- `apps/web/public/design/tokens.css`: canonical brand tokens copied from `outside_assets/Jits Arena SharePoint/Brand/design-system/tokens.css`. Static HTML in `/public/design/` now references a single source of truth instead of duplicating raw values.
- `apps/web/public/design/wireframe.html`: alpha wireframe (light + dark) synced from `outside_assets/.../activation-kit/app-screens/wireframe.html`. Expanded from 28 to **39 screens** to reach parity with the shipped app surface.
- `apps/web/app/design/wireframe/page.tsx`: new `/design/wireframe` route that iframes the canonical wireframe; linked from the design hub.
- Upstream `outside_assets/.../wireframe.html` and the synced `apps/web/public/design/wireframe.html`: 12 new screen sections added to close the gap between the wireframe and the shipped app: **A4** Forgot Password, **A5** Setup, Identity step, **A6** Setup, Training step (with Free Agent toggle), **F2** Global Ladder, Gyms tab, **G5** Profile Stats (win rate, streak, weekly activity chart, submission breakdown), **H1** Notification Center, **H2** Notification Preferences (push toggles by category), **H3** Feedback (form with category + screenshot), **H4** Video Settings (auto-record toggle, upload quality, storage), **I1** Offline Banner overlay, **I2** Error Boundary overlay, **I3** Toast overlay. Picker dropdown gains three new optgroups (Activation, Notifications, Overlays) and one renamed optgroup (Settings).

**Changed**
- `apps/web/app/design/page.tsx`: added "Canonical Wireframe" card between "UI Kit" and "Web Screens".
- `apps/web/app/design/layout.tsx`: added "Wireframe" link to the design nav.
- `apps/web/public/design/elo-rated-style-guide.html`: replaced inline `:root` raw-color block with `<link>` to `./tokens.css`, plus a bridge layer mapping the page's legacy names (`--void`, `--signal-red`, `--ease-out`, ...) onto canonical tokens (`--color-void`, `--color-signal-red`, `--easing-default`, ...). Eliminates drift risk against the brand system.
- `outside_assets/.../activation-kit/app-screens/wireframe.html`: removed a stray leading `S` character before the `<!DOCTYPE html>` declaration that prevented the page from validating; updated screen-count caption from "28 Screens" to "39 Screens".

**Removed**
- `apps/web/public/design/elo-rated-rebrand.html`: 100KB pre-rebrand Visual Review comparison doc (titled "2026-05-01"). Orphan (not referenced by any route); the rebrand shipped 2026-05-06 so the comparison is no longer load-bearing. Recoverable via git history if needed.

**Verified**
- `apps/web/app/globals.css`, `apps/web/app/design-system/tokens.css`, and `apps/mobile/lib/tokens.ts` already mirror the canonical brand tokens 1:1 (HSL form on web, hex form on mobile). No app-code changes were needed to bring web and native implementations into alignment.

**Match flow two-browser fixes (2026-05-16)**

**Fixed**
- Web `apps/web/hooks/use-session-lobby-realtime.ts`: stop passing the acceptor as `timekeeperId` on `respondToChallenge`. `create_session_match` rejects when the timekeeper is one of the competitors (`HINT invalid_timekeeper`), so accepting a challenge always failed silently for 2-fighter session matches.
- Web `apps/web/app/(app)/session/[id]/match/[matchId]/match-flow-content.tsx` + `match-flow-wizard.tsx`: thread `hasTimekeeper` (`!!match.timekeeper_id`) through the wizard.
- Web `steps/ready-check-step.tsx`: only require the assigned timekeeper to call `startMatch` when one actually exists. With no timekeeper (2-fighter session match), either competitor can start; `start_match` is idempotent and the broadcast `timer_started` event syncs the loser forward.
- Web `steps/fighter-live-step.tsx`: show the "End Match" button when `timekeeperEnabled` is true but the match has no assigned timekeeper.
- Web `steps/result-recording-step.tsx`: only lock the result form behind the timekeeper when one actually exists.
- Web `apps/web/components/sign-up-form.tsx`: switch from `athletes.insert` to `athletes.update`. The auth `on_auth_user_created` trigger already inserts a pending athlete row, so the prior insert always hit RLS (403) and the profile fields (gym, weight, gender, DOB) were never saved — leaving every new user stranded as `pending` after signup.
- Backend (jr_be `supabase/migrations/20260516000000_start_match_accept_session_statuses.sql`): `start_match` now accepts `pending`, `awaiting_timekeeper`, and `weight_check`. `create_session_match` parks 2-fighter session matches in `awaiting_timekeeper`, so the prior `pending`-only check made startMatch unreachable from the ready-check step.

**Gyms wireframe pass (2026-05-15)**

**Changed**
- Web gym detail (`apps/web/app/(app)/gyms/[id]/gym-stats.tsx`): replaced "Matches" stat tile with "Avg ELO" to match wireframe E2 (line ~1440). Placeholder "—" rendered until `getGymManagerStats` exposes `avgElo`.
- Web gym detail (`apps/web/app/(app)/gyms/[id]/gym-detail-content.tsx`): added "Last Session" plate (4-cell DataRow grid: Attendees, Avg Matches, ELO Range, Median) below the stats tiles, per wireframe E2 lines 1444-1450. Values are "—" placeholders pending `getGymDetail` last-session aggregates.
- Web gym list (`apps/web/components/domain/gym-card.tsx`): per-row schedule label now renders next upcoming session day+time (e.g. "Sun 11AM") via `Intl.DateTimeFormat` instead of "N upcoming". Falls back to "No sessions" when none. Live sessions still take precedence.
- Shared (`packages/shared/src/types/session.ts`, `packages/shared/src/api/queries.ts`): `GymListItem` gains `nextSessionStart: string | null`; `getGymsWithSessions` computes the earliest future scheduled-session timestamp per gym.

**Phase 6C: Mobile Gym Management (2026-05-06)**

**Added**
- Mobile: gym creation sheet, gym edit sheet, session templates section with full CRUD.
- Mobile: template-card, template-form-sheet with day/time/duration pickers.
- Gym list "Create" button and gym detail edit button (managers only).

**Phase 10: Analytics + Insights (2026-05-06)**

**Added**
- Analytics queries: `getWeeklyMatchActivity`, `getSubmissionBreakdown`, `getWeightClassStats`, `getGymManagerStats`.
- Rating milestones: 7-tier system (Newcomer to Legend) with `getCurrentMilestone`, `getNextMilestone`, `getMilestoneProgress`.
- Web: athlete insights tab (weekly activity chart, submission breakdown, weight class stats) with CSS-only visualizations.
- Web: gym manager stats dashboard (sessions, check-ins, matches, members) on gym detail page.
- Mobile: submission breakdown, weekly activity, milestone progress on profile stats screen.
- Analytics types: `WeeklyActivity`, `SubmissionBreakdown`, `WeightClassStats`, `GymManagerStats`.

**Phase 6: Gym Manager Onboarding (2026-05-06)**

**Added**
- Gym creation: any active athlete can create a gym and auto-becomes its first manager (backend trigger + web dialog).
- Gym profile editing: managers can update gym name/city via edit dialog on web.
- Session templates: managers can save recurring session configs (day, time, duration, capacity). One-tap "Create Session" from template.
- Backend migration: `session_templates` table, `gyms_insert_active_athlete` policy, `gyms_update_manager` policy, `auto_add_gym_manager` trigger, `create_session_from_template` RPC.
- Shared mutations: `createGym`, `updateGym`, `createSessionTemplate`, `updateSessionTemplate`, `deleteSessionTemplate`, `createSessionFromTemplate`.
- Web components: `create-gym-dialog`, `edit-gym-dialog`, `session-templates`, `template-card`, `template-form-dialog`.

**Phase 9: Notifications + Social (2026-05-06)**

**Added**
- Push notification preferences: dedicated settings page (web) and screen (mobile) with per-channel toggles (challenges, matches, chat).
- Notification center: full notification history built from challenges + match results. Web: `/notifications` route with date grouping. Mobile: enhanced bottom sheet panel with grouped feed.
- Social sharing utilities: `buildShareUrl()` and `buildShareText()` in `@jits/shared/utils/share`.
- Match result sharing: "Share Result" button on match summary (web + mobile) via native share APIs.
- Session invite sharing: "Invite" button on session lobby (web + mobile).
- Existing share-profile sheets migrated to shared utilities and `elorated.com` URLs.

**Changed**
- Web notification bell now links to `/notifications` page instead of opening a sheet panel.
- Mobile notification panel rewritten to show full feed (challenges + match results) grouped by date.
- Web settings page: notification prefs moved to dedicated `/settings/notifications` route.

**Removed**
- `apps/web/components/domain/notification-panel.tsx` (replaced by notifications page).
- `apps/mobile/components/notifications/challenge-item.tsx` (replaced by notification-item).

**Phase 7: Mobile Typography + Polish (2026-05-06)**

**Added**
- Mobile Tailwind font families: `font-display` (Bebas Neue), `font-heading` (DM Sans Bold), `font-body` (Inter), `font-mono` (JetBrains Mono).
- 15 extracted component/hook files from oversized components and screens.

**Changed**
- ~100 raw `font-bold`/`font-semibold` instances replaced with semantic `font-heading`, `font-mono`, or `font-display` across 45+ mobile files.
- 6 Stack layout files updated with themed header styles via `useThemedTokens()`.
- Component splits: `compare-stats-modal` (184->100), `match-flow-wizard` (182->104), `recent-activity-section` (164->110), `notification-panel` (158->119), `athlete-card` (145->110).
- Screen splits: `leaderboard/index` (330->71), `athlete/[id]` (297->108), `profile/index` (236->96).

**Phase 8: Test Coverage + Auth Dedup (2026-05-06)**

**Added**
- 171 new tests across 13 new test files (27 suites, 346 total tests):
  - Match flow: step-router (14), format-elapsed (14), parse-finish-time (17).
  - Session: validate-weight (14), haversine distance (20).
  - Realtime: session-match-sync (15), lobby-sync (13), pending-challenges (8), global-notifications (11).
  - Offline: mutation-queue (17), use-unread-count (9).
  - Mobile: CreateSessionSheet (8), SessionActions (4).
  - Web: session-actions (8), session-list (6).
  - Shared: GymDetail type assertions (5).

**Changed**
- Auth forms deduplicated: extracted 4 shared primitives (`auth-form-shell`, `email-input`, `password-input`, `google-oauth-button`). Forms reduced from 466 to 228 total lines (51%).

**Alpha Build Verification & Hardening (2026-05-06)**

**Added**
- Automation scripts: `scripts/verify-alpha.sh` (full CI verification), `scripts/setup-supabase-env.sh` (staging/prod provisioning), `scripts/seed-gym-manager.sh` (initial manager seeding).
- Mobile tests: `CreateSessionSheet` (8 tests) and `SessionActions` (4 tests) at `apps/mobile/__tests__/components/session/`.
- Web tests: 6 new tests for session list gym manager gating and type assertions.
- Shared tests: `GymDetail.isGymManager` type assertion test.
- Backend: 17 pgTAP tests for `gym_managers` table, RLS policies, `is_gym_manager()` function, and session creation gating.
- Total test count: 16 suites, 175 tests (up from 11/144).

**Changed**
- CLAUDE.md updated: alpha status, app identity, gym manager docs, resolved tech debt items, new directory structure.

**Alpha Build Phase 3: Gym Manager Feature (2026-05-06)**

**Added**
- Gym manager role support: `isGymManager` check in `getGymDetail` query, `gym_managers` table type in `database.ts`.
- Web: session creation gated behind gym manager role (was member-only). Session actions visible to gym managers and creators.
- Mobile: `CreateSessionSheet` (`apps/mobile/components/session/create-session-sheet.tsx`) with title, time presets, duration, capacity, notes.
- Mobile: `SessionActions` (`apps/mobile/components/session/session-actions.tsx`) with activate, end, cancel via native Alert menus.
- Mobile: gym detail screen shows "Start Session" for gym managers and management controls on session cards.

**Alpha Build Phase 4: Build Pipeline (2026-05-06)**

**Added**
- Universal link verification files: `public/.well-known/apple-app-site-association` and `assetlinks.json` for `elorated.com`.
- EAS setup guide (`docs/eas-setup.md`): step-by-step for EAS Build, secrets, TestFlight, Play Console.
- Universal links setup guide (`docs/universal-links-setup.md`).
- EAS submit config for iOS (App Store Connect) and Android (Play Console internal track).

**Changed**
- EAS build profiles use `EXPO_PUBLIC_APP_ENV` (aligned with env setup docs).
- All legal docs (PRIVACY_POLICY.md, TERMS.md) updated: "JITS" to "ELO RATED", domain to `elorated.com`.
- STORE_LISTING.md updated: app name, bundle ID, domain, all user-facing text to ELO RATED branding.

**Alpha Build Phase 1: Infrastructure (2026-05-06)**

**Added**
- GitHub Actions CI/CD pipeline (`.github/workflows/ci.yml`): typecheck, test, build-web, and bundle-mobile jobs on push/PR.
- Sentry error tracking wired for mobile: `apps/mobile/lib/error-tracking/sentry.ts` with guarded init, error boundary forwarding, and `@sentry/react-native/expo` config plugin.
- Multi-environment configuration: `docs/environment-setup.md` covering development/staging/production Supabase project isolation.
- Web `.env.example` with full variable list (`apps/web/.env.example`).

**Changed**
- App identity updated to ELO RATED: bundle ID `com.elorated.mobile`, slug `elo-rated`, scheme `elorated://`, associated domains `elorated.com`.
- Deep link handler and auth redirect updated from `jits://` to `elorated://`.
- Mobile `.env.example` updated with `EXPO_PUBLIC_APP_ENV` and `EXPO_PUBLIC_SENTRY_DSN`.

**Fixed**
- Supabase realtime "Cannot add 'postgres_changes' callbacks after 'subscribe'" error caused by async `removeChannel` race with React 19 Strict Mode effect re-firing. Added unique mount-ID channel names to all affected hooks: `use-pending-challenges` (shared), `use-global-notifications` (shared), `use-session-lobby-realtime` (web), `use-chat-channel` (web), `use-online-presence` (mobile).
- `joinSessionLobby` now uses upsert instead of insert, preventing 23505 duplicate key errors when re-joining a session (`packages/shared/src/api/mutations.ts`).
- Suppress noisy `[push] registration failed not_a_device` console warning on iOS Simulator (`apps/mobile/lib/notifications/push-registration-bootstrap.tsx`).

**Mobile Route Restructure (2026-05-01)**

**Fixed**
- Phantom tab bar items (athlete/[id], session/[id], settings) eliminated by moving tab routes into a dedicated `(tabs)` group under `(app)/`. `href: null` alone did not hide them in expo-router v6.
- Session join/lobby header now uses themed dark background instead of default white.
- Mobile profile and home screens now wrap content in `SafeAreaView` so headers no longer overlap the status bar/notch.

**Changed**
- `apps/mobile/app/(app)/_layout.tsx` converted from `Tabs` to `Stack` navigator.
- Tab routes (`(home)`, `gyms`, `leaderboard`, `profile`) moved to `apps/mobile/app/(app)/(tabs)/`.
- New `apps/mobile/app/(app)/(tabs)/_layout.tsx` holds the tab bar configuration.
- `apps/mobile/app/(app)/session/[id]/_layout.tsx` now applies themed header styles.

**All Matches Ranked (2026-05-01)**

**Removed**
- Casual/Ranked match type selection from web session challenge sheet, direct challenge sheet, and challenge response sheet.
- Casual/Ranked match type selection from mobile challenge action sheet (now simple "Challenge?" confirmation).
- "Ranked"/"Casual" filter tabs from recent activity sections (web + mobile).
- "Ranked"/"Casual" labels from match cards (web + mobile).
- "Casual match (no ELO change)" conditional message from mobile match summary step; ELO delta always shown.
- Separate `looking_for_casual` / `looking_for_ranked` toggles from mobile settings; collapsed to single "Looking for matches" toggle.
- Separate casual/ranked preference display from web dashboard hero subtitle; simplified to "Looking for matches".

**Changed**
- All challenge sheets now hardcode `matchType: "ranked"` and always show ELO stakes preview.
- Web arena toggle collapsed from two badges to single on/off toggle.

**Demo Prep Wave 6: Setup + Branding Polish (2026-05-01)**

**Added**
- Web: "Train independently" free agent toggle on profile setup wizard. Users without a gym can now complete activation (mirrors mobile setup flow).

**Changed**
- Version string updated from "JITS v0.1.0" to "JITS Beta" on both web and mobile profile screens.

**Demo Prep Wave 5: Web Parity Fixes (2026-05-01)**

**Fixed**
- Web: Opponent now navigates to match screen via postgres_changes fallback (same fix as mobile wave 2).
- Web: match_started broadcast handler now navigates participants when matchId is present.
- Web: Session cards show "Return to Lobby" and route directly to lobby for active participants (eliminates join-to-lobby redirect flash, matching mobile).

**Demo Prep Wave 4: Final Polish (2026-05-01)**

**Fixed**
- Leaderboard ranks now recalculate after gender filtering (web + mobile). Filtered views show sequential #1, #2, #3 instead of gaps from the full population ranking.

**Demo Prep Wave 3: Consistency + Resilience (2026-05-01)**

**Fixed**
- Web: Leave session now checks result and shows error toast on failure instead of navigating blindly.
- Web: Confirm result now checks RPC response; resets confirmed state and shows error toast on failure.
- Web: Profile stats now include draws in total match count (consistent with mobile and RPC).
- Mobile: Match confirm step auto-advances after both athletes confirm (1.5s delay), matching web behavior.
- Mobile: EndStep `onAdvance` callback wrapped in `useCallback` for stable reference (prevents timeout restart on re-render).
- Mobile: SessionCard routes directly to lobby when user is already a participant (eliminates join-to-lobby redirect flash).

**Demo Prep Wave 2: Functional Fixes (2026-05-01)**

**Fixed**
- Mobile: Opponent now navigates to match screen when challenged in session lobby (added postgres_changes, challenge_accepted, and match_started navigation paths).
- Mobile: Double-tap guard on challenge button prevents duplicate match creation.
- Web: Match confirm step now auto-advances to summary after both athletes confirm (1.5s delay).
- Web: Login now redirects to dashboard (`/`) instead of `/profile`.
- Web: Auth callback error redirect now includes error param for friendly error messages.
- Web: Achievements "Find a match" link points to `/gyms` instead of hidden `/arena` route.
- Web: Match card links removed from dashboard and profile (pointed to hidden `/match/*/results` route).
- Web: Weight validation on session join tightened to 50-400 lbs range (consistent with mobile).
- Web: Error toasts added for result recording, session creation, and RSVP failures (previously silent).
- Mobile: Gym detail hook now uses cancellation guard on unmount.

**Demo Prep Wave 1: Polish (2026-05-01)**

**Fixed**
- Mobile Jest tests now pass: fixed `react` moduleNameMapper to resolve from workspace root instead of non-existent local `node_modules/react`.
- Web bottom nav bar now hides on `/match/*/live`, `/match/*/results`, and `/profile/setup` routes.
- Auth error page (`apps/web/app/(auth)/error/page.tsx`) shows friendly messages instead of raw Supabase error codes, with a "Back to sign in" button.

**Changed**
- Gym detail pages (web + mobile) now show actual member count (e.g., "12 Members") instead of generic "Members at this gym" text. Added `memberCount` to `GymDetail` type and count query to `getGymDetail`.
- Web empty states (`recent-activity-section`) now include actionable hint text guiding users to join sessions.
- Mobile ELO history placeholder shows "N rating points recorded" or "No matches yet" instead of referencing "polish phase" or "placeholder".
- Mobile rank display shows "Unranked" instead of em dash when rank is 0.
- Mobile auth form fields now show red border (`border-destructive`) on validation errors.
- Mobile "coming soon" text updated: removed outdated phase references (profile editing, video settings, notification toggles).
- Mobile challenge button on athlete profile now looks visibly disabled (secondary variant, reduced opacity).
- Mobile empty states (dashboard recent activity) now include actionable guidance text.

### Added

**Phase 5 Track B2 -- Mobile EAS Build, Sentry, Store Listing Prep**
- Mobile dependency: `@sentry/react-native` (~7.2.0) for error tracking. Config plugin auto-registered in `apps/mobile/app.json` via `npx expo install`.
- `apps/mobile/eas.json` -- EAS Build configuration with `development` (developmentClient + iOS simulator), `preview` (internal distribution, APK on Android), and `production` (autoIncrement, AAB) profiles. Channel names match profile names so EAS Update OTA targeting works out of the box.
- `apps/mobile/lib/error-tracking/sentry-init.ts` -- Sentry initialization driven by `EXPO_PUBLIC_SENTRY_DSN`. No-op when DSN absent (local dev). Exports `captureError(err, context?)` for use from non-React contexts. `tracesSampleRate: 0.1` for beta to keep volume low until we have signal.
- `STORE_LISTING.md` (repo root) -- App Store Connect + Play Store listing draft, beta distribution plan, 18-item pre-launch checklist.
- `PRIVACY_POLICY.md`, `TERMS.md` (repo root) -- placeholder content noting legal review is required before publishing.

**Phase 5 Track A -- Mobile Video Recording, Wake-Lock, Haptics**
- Mobile dependencies: `expo-camera`, `expo-av`, `expo-keep-awake`, `expo-haptics`, `expo-file-system` (the latter required for the upload helper's streaming `FileSystem.uploadAsync` call -- `expo-av` installed for forward compatibility although the live recorder only uses `expo-camera`).
- `apps/mobile/lib/video/use-video-recorder.ts` -- Native video recorder hook (`useVideoRecorder`). Wraps `expo-camera`'s `CameraView` ref + `recordAsync`/`stopRecording` lifecycle, exposes a 6-state machine (`idle`/`recording`/`stopping`/`uploading`/`uploaded`/`error`), retries failed uploads once, and surfaces camera + microphone permission state.
- `apps/mobile/lib/video/upload-recording.ts` -- Streams the local file URI to Supabase Storage via `FileSystem.uploadAsync` (BINARY_CONTENT) instead of base64-loading. Bucket `match-videos`, path `matches/{matchId}/{timestamp}.mp4` -- mirrors web's bucket + path convention (web uses `.webm` because `MediaRecorder` produces WebM; native produces MP4).
- `apps/mobile/components/match-flow/camera-overlay.tsx` -- 16:9 camera preview thumbnail mounted above the timer. Renders a permission-gate fallback when access hasn't been granted (or has been denied) so the match flow keeps running.
- `apps/mobile/components/match-flow/upload-progress-banner.tsx` -- Compact status pill showing recording/upload state (spinner + label, success checkmark, or error). No incremental progress because `FileSystem.uploadAsync` does not emit progress for binary uploads.
- `apps/mobile/lib/match-flow/use-keep-awake.ts` -- Wake-lock during the live match step via `expo-keep-awake`'s imperative `activateKeepAwakeAsync` / `deactivateKeepAwake` pair (keyed on an `active` flag so the lock releases on unmount).
- `apps/mobile/lib/match-flow/use-haptics.ts` -- Centralised haptic vocabulary (`matchStart`, `matchEnd`, `resultRecorded`, `error`, `timeWarning`) wrapping `expo-haptics`. All errors silently swallowed since haptics are pure feedback.

**Phase 5 Track B1 -- Mobile Deep Links, Error Boundary, Offline Handling**
- Mobile dependency: `@react-native-community/netinfo`.
- `apps/mobile/lib/network/use-network-status.ts` -- Network state hook (isConnected / isInternetReachable / type).
- `apps/mobile/lib/network/mutation-queue.ts` -- In-memory queue for critical mutations (match result + confirm). Flushes on reconnect.
- `apps/mobile/components/offline-banner.tsx` -- Top-of-screen banner shown when offline.
- `apps/mobile/components/error-boundary.tsx` -- Root error boundary with retry + sign-out.
- `apps/mobile/lib/deep-links/handler.ts` -- Central deep link parser routing `jits://...` and `https://jits.app/...` URLs to Expo Router.

### Changed

- `apps/mobile/lib/match-flow/use-record-result.ts` and `apps/mobile/components/match-flow/steps/confirm-step.tsx` -- Critical match-result writes (`recordMatchResult`, `confirmMatchResult`) now route through the offline-tolerant mutation queue from `lib/network/mutation-queue.ts`. When offline, the wizard advances optimistically and the result syncs on reconnect. Resolves Phase 5 W3.
- `apps/mobile/lib/network/mutation-queue.ts` -- Added a tiny `subscribe(listener)` API so the new banner can react to queue size changes without polling. Notifies on enqueue (offline path), flush, and clear.
- `apps/mobile/components/match-flow/queue-status-banner.tsx` (new) -- Amber warning banner mounted at the top of `match-flow-wizard.tsx`. Shows when one or more critical writes have been queued for offline replay; auto-dismisses when the queue drains on reconnect.

**Phase 5 Track B2 -- Mobile EAS Build, Sentry, Store Listing Prep**
- `apps/mobile/app.json` -- Sets `name` to `JITS`, `slug` to `jits`, `version` to `0.1.0`. Adds `ios.bundleIdentifier` (`com.jits.mobile`, placeholder), `ios.buildNumber` (`1`), `android.package` (`com.jits.mobile`, placeholder), `android.versionCode` (`1`), `runtimeVersion.policy: "appVersion"`, `updates.url` (`https://u.expo.dev/PLACEHOLDER_PROJECT_ID`), `extra.eas.projectId` (`PLACEHOLDER_PROJECT_ID`). Splash + adaptive-icon background updated to brand red `#bf1212`. `@sentry/react-native` config plugin auto-registered.
- `apps/mobile/assets/{icon,adaptive-icon,favicon,splash-icon}.png` -- Replaced default Expo placeholders with branded EloRated logo rendered from `apps/web/public/logo.svg` via `rsvg-convert` (icon + adaptive: 1024x1024 RGBA on rounded brand-red square; favicon: 48x48; splash-icon: 1024x1024 transparent so the splash background colour shows through).
- `apps/mobile/components/error-boundary.tsx` -- `componentDidCatch` now forwards uncaught errors to Sentry via `captureError(error, { componentStack })`. No-op when Sentry isn't initialized. No fallback-UI behaviour changes.
- `apps/mobile/app/_layout.tsx` -- Calls `initSentry()` at module load (single line, additive only) so JS-bootstrap errors are captured.
- `apps/mobile/.env.example` -- Adds `EXPO_PUBLIC_SENTRY_DSN` placeholder.

**Phase 5 Track B1 -- Mobile Deep Links, Error Boundary, Offline Handling**
- `apps/mobile/app/_layout.tsx` -- Wraps app in ErrorBoundary; mounts OfflineBanner + deep link listener (additive only).
- `apps/mobile/app.json` -- Adds iOS `associatedDomains` and Android `intentFilters` for `jits.app` universal/app links.
- `apps/mobile/app/(app)/settings/index.tsx` -- Removes `Link href={href as never}` casts in favor of a typed `SettingsRoute` union; routes simplified to root paths.
- `apps/mobile/lib/auth/auth-context.tsx` -- `resetPassword` now passes `redirectTo: "jits://reset-password"` so the email lands back inside the app via the new deep-link handler.

### Fixed

- Workspace hoisting fix for `npx expo export` -- simplified `apps/mobile/metro.config.js` to use Expo SDK 52+ automatic monorepo configuration. Removed manual `watchFolders`, `nodeModulesPaths`, and `disableHierarchicalLookup: true` overrides. The previous config blocked Metro from walking nested `node_modules`, so transitive deps like `react-native-reanimated`'s `semver@^7.7.2` (which exposes `semver/functions/satisfies`) failed to resolve when an older `semver@6.3.1` was hoisted at the workspace root. `getDefaultConfig(projectRoot)` now discovers the workspace root and watch folders itself, with hierarchical lookup enabled so nested transitives resolve cleanly. Mobile bundle now compiles cleanly on iOS and Android. Unblocks Phase 5 EAS build setup.

**Phase 4 Track A2 -- Mobile Live Match Wizard**
- `apps/mobile/app/(app)/session/[id]/match/[matchId].tsx` -- Live match wizard replacing the Phase 3 stub. 8-step state machine (wait, weight, ready, live, end, result, confirm, summary) using shared `use-session-match-timer` and `use-session-match-sync` hooks.
- `apps/mobile/components/match-flow/*` -- Step components and orchestrator. Each step under 100 lines.
- `apps/mobile/lib/match-flow/*` -- Format/parse helpers and pure step-routing logic. `useMatchDetails` (cancellation-gated fetch), `useLiveControls` (pause/resume/end mutations + debounce), `useMatchCompletion` (postgres_changes listener for completed/disputed status), and `useRecordResult` (record + broadcast wrapper) split mutation logic out of step components.

**Phase 4 Track A1 -- Mobile Session Join Wizard & Lobby**
- `apps/mobile/app/(app)/session/[id]/join.tsx` -- 4-step session join wizard: geo check (expo-location), waiver acceptance, weight confirmation, summary. Uses shared `getSessionForJoin`, `acceptSessionWaiver`, `joinSessionLobby`. Replaces Phase 3 stub.
- `apps/mobile/app/(app)/session/[id]/lobby.tsx` -- Realtime session lobby with participant list, "Find Random Match" button, leave session, challenge participant. Uses native `postgres_changes` + broadcast subscriptions on `session-participants:{id}` and `session:{id}` channels (mobile-local; the shared `useLobbySync` is challenge-scoped, not session-scoped). Replaces Phase 3 stub.
- `apps/mobile/components/session/join-wizard.tsx` -- Wizard orchestrator: builds the step list dynamically (skips geo when gym lacks coords; skips waiver when already signed) and renders progress dots + Back button.
- `apps/mobile/components/session/wizard-progress.tsx` -- Reusable horizontal-dots step indicator (sibling of profile-setup's wizard-progress).
- `apps/mobile/components/session/wizard/{geo-step,waiver-step,weight-step,confirm-step}.tsx` -- Wizard step components mirroring `apps/web/app/(app)/session/[id]/join/steps/*`. Toast-based error surface; cancellation-safe state.
- `apps/mobile/components/session/lobby/{lobby-header,leave-button,participant-row,challenge-action-sheet}.tsx` -- Lobby sub-components. `challenge-action-sheet` uses RN `Alert.alert` (renders as native iOS action sheet) for casual/ranked selection.
- `apps/mobile/lib/session/distance-from-gym.ts` -- 2km proximity threshold helper wrapping `haversineKm` (matches web's lenient threshold).
- `apps/mobile/lib/session/validate-weight.ts` -- 50-400 lbs weight validator (matches profile-setup wizard).
- `apps/mobile/lib/session/use-session-for-join.ts` -- Hydrates `getSessionForJoin` + active waiver id + already-participant check. Cancellation-gated state writes per Phase 3 W3-4 review.
- `apps/mobile/lib/session/use-session-lobby.ts` -- Hydrates `getSessionLobbyData` with refresh and a participants setter so realtime can mutate locally.
- `apps/mobile/lib/session/use-session-lobby-realtime.ts` -- Mobile-local realtime hook for session lobby (postgres_changes + broadcast). Mirrors web's `apps/web/hooks/use-session-lobby-realtime.ts` pattern.

**Phase 4 Track B -- Push Notifications, Online Presence, Settings (Mobile)**
- Mobile dependencies: `expo-notifications`, `expo-device` (push notification token + device info).
- `apps/mobile/lib/notifications/register-push.ts` -- Push registration helper. Requests permission, fetches Expo push token (requires physical device), reads `Device.osName` / `Device.modelName` for the device label, and calls shared `registerPushDevice`. Returns a discriminated `RegisterPushResult` so callers can react to permission denial vs. actual failure.
- `apps/mobile/lib/notifications/handlers.ts` -- `setupNotificationHandlers()` wires `Notifications.setNotificationHandler` (foreground banner display) and `addNotificationResponseReceivedListener` (tap deep-link via `router.push(payload.data.route)`).
- `apps/mobile/lib/notifications/push-registration-bootstrap.tsx` -- Side-effect bootstrap component (renders null) mounted inside `<AuthProvider>` to register on athlete login.
- `apps/mobile/lib/presence/use-online-presence.ts` -- AppState-aware online presence hook on the `app:online` Supabase Presence channel. Subscribes only when foreground; untracks on background to avoid phantom presence. Exposes `useOnlineStatus(athleteId)` consumer hook backed by `useSyncExternalStore` (mirrors web's pattern).
- `apps/mobile/lib/presence/online-presence-bootstrap.tsx` -- Renders null; mounted inside `<AuthProvider>` to start the channel for the current athlete.
- `apps/mobile/components/notifications/notification-bell.tsx` -- Bell icon with unread badge (consumes shared `usePendingChallenges`). Tapping opens `NotificationPanel`.
- `apps/mobile/components/notifications/notification-panel.tsx` -- Bottom-sheet (gorhom) listing pending challenges. Mirrors `apps/web/components/domain/notification-panel.tsx`.
- `apps/mobile/components/online-indicator.tsx` -- Small green dot rendered only when `useOnlineStatus` returns true.
- `apps/mobile/hooks/use-unread-count.ts` -- AppState-aware unread polling (30s + foreground refresh + manual `refreshUnreadCounts()`). Mobile equivalent of web's window-event hook.

**Phase 3 Track A -- Mobile Dashboard & Profile**
- `apps/mobile/app/(app)/(home)/index.tsx` -- Dashboard with stat overview, active session card, recent matches, and recent activity. Pull-to-refresh via `RefreshControl`. Fetches `getDashboardSummary` + `getActiveSession` in parallel from `@jits/shared`.
- `apps/mobile/app/(app)/profile/index.tsx` -- Profile screen with header (avatar via `expo-image`, name, gym, ELO, record), View Stats / Share buttons, quick stats row, and account section (Edit Profile placeholder, Settings link, Sign Out).
- `apps/mobile/app/(app)/profile/stats.tsx` -- Match history list (FlatList with ranked/casual filter, W-L-D summary) and ELO history placeholder card. Pull-to-refresh.
- `apps/mobile/components/match-card.tsx` -- Native MatchCard mirroring web API. Outcome badges (success/destructive/secondary), ELO delta with color, formatted relative date, optional match-type label, optional `onPress` for navigation.
- `apps/mobile/components/elo-badge.tsx` -- ELO display with `getEloTierBorderClass()` helper porting web's tier thresholds (1400+/1200/1000/<1000). Variants: `display`, `compact`, `stakes`.
- `apps/mobile/components/share-profile-sheet.tsx` -- Bottom-sheet share dialog using gorhom + RN `Share.share`. Builds `https://jits.app/athlete/{id}` URL.
- `apps/mobile/components/dashboard/stat-overview.tsx` -- 2x2 stat grid (ELO, Rank, Record, Win Streak) with peak labels.
- `apps/mobile/components/dashboard/active-session-card.tsx` -- Active/scheduled session card with check-in CTA; falls back to "Find a session" prompt when no active session.
- `apps/mobile/components/dashboard/recent-activity-section.tsx` -- Filterable activity feed with scope (All/Me) and type (All/Ranked/Casual) pills, mirroring web's variant.
- `apps/mobile/components/profile/profile-header.tsx` -- Profile avatar (`expo-image`) with tier-colored ring, name, gym, ELO badge, W-L record, win rate.
- `apps/mobile/components/profile/profile-quick-stats.tsx` -- 2x2 quick stats grid (Total Matches, Current Streak, Best Streak, ELO This Month).

**Phase 3 Track B -- Gyms, Leaderboard, Competitor Profile (Mobile)**
- `apps/mobile/app/(app)/gyms/index.tsx` -- Gym finder list with text filter, location-aware distance (opt-in `expo-location`), pull-to-refresh.
- `apps/mobile/app/(app)/gyms/[id].tsx` -- Gym detail screen with upcoming sessions list. Tapping a session navigates to the join wizard (Phase 4 stub).
- `apps/mobile/app/(app)/leaderboard/index.tsx` -- Leaderboard with fighter/gym tabs and gender filter pills (defaults to the athlete's own gender when set).
- `apps/mobile/app/(app)/athlete/[id].tsx` -- Competitor profile with header (avatar, ELO, record), head-to-head stats card, and Compare Stats modal. Challenge button is a Phase 4 stub (toast info).
- `apps/mobile/components/athlete-card.tsx` -- Athlete row card with rank icon, avatar (`expo-image`), ELO trend, record, and gym (mirrors web).
- `apps/mobile/components/session-card.tsx` -- Session row card with start time, capacity, host name; tap routes to session join.
- `apps/mobile/components/gyms/gym-card.tsx` -- Gym row card with city, member/session counts, optional distance label.
- `apps/mobile/components/compare-stats-modal.tsx` -- Side-by-side stats comparison built on the existing `Dialog` primitive, with All/Ranked/Casual filters.
- `apps/mobile/lib/location/use-location.ts` -- `expo-location` permission + position hook (opt-in, no auto-request) plus `haversineKm` and `formatDistanceKm` helpers.

### Changed

**Phase 5 Track A -- Live Step Integration (Mobile)**
- `apps/mobile/components/match-flow/steps/live-step.tsx` -- Mounts the `<CameraOverlay />` thumbnail above the timer, auto-starts recording when permission flips to granted, auto-stops on end-match (both local end and opponent broadcast), activates the wake-lock for the duration of the step, and fires haptics on match start, time-warning (<= 10s remaining), and match end. Recording is best-effort: a permission-denied user still progresses through the wizard normally.
- `apps/mobile/app.json` -- Adds the `expo-camera` plugin entry with iOS camera + microphone permission strings (`NSCameraUsageDescription` + `NSMicrophoneUsageDescription`) and Android `CAMERA` + `RECORD_AUDIO` permissions plus `recordAudioAndroid: true`.

**Phase 4 Track B -- Settings & Bell Placement (Mobile)**
- `apps/mobile/app/(app)/settings/index.tsx` -- Real settings menu replacing Phase 2 stub. Match Preferences (looking-for-casual, looking-for-ranked toggles via `toggleMatchPreferences`), Notifications placeholder card, General links (Video / Feedback / Help), Account (Sign Out with confirm), and dev-gated Realtime smoke test. Preserves the `__DEV__` developer entry.
- `apps/mobile/app/(app)/settings/feedback.tsx` -- Feedback form mirroring web's flow (Bug / Feature / General categories, multiline message, char counter, success state). Inserts into `feedback` table with the same row shape as `apps/web/app/(app)/settings/feedback/feedback-form.tsx`.
- `apps/mobile/app/(app)/settings/help.tsx` -- FAQ ported from web (6 items, expandable rows). Email Support button via `Linking.openURL("mailto:...")`.
- `apps/mobile/app/(app)/settings/video.tsx` -- Placeholder mirroring web's minimal video settings page.
- `apps/mobile/app/_layout.tsx` -- Mounts `<PushRegistrationBootstrap />` and `<OnlinePresenceBootstrap />` inside the existing `<AuthProvider>` (additive only).
- `apps/mobile/app/(app)/(home)/index.tsx` -- Surgical addition: `<NotificationBell athleteId={athlete.id} />` in the existing greeting header.
- `apps/mobile/app.json` -- Adds the `expo-notifications` plugin (notification color, default channel) and iOS `UIBackgroundModes: ["remote-notification"]` for background push.

**Phase 3 Track A**
- `apps/mobile/app/(app)/_layout.tsx` -- Tab bar now uses `lucide-react-native` icons (Home, Dumbbell, Trophy, User) with theme-aware active/inactive tint via `useThemedTokens()`.

**Phase 1 -- Dark Mode + Phase 3 Native Dependencies**
- Mobile dependencies: `lucide-react-native`, `expo-image`, `expo-image-picker`, `expo-location`. Used by Phase 3 screens (profile photo upload, gym distance, tab icons, performant images).
- `apps/mobile/lib/theme/theme-provider.tsx`, `use-theme.ts`, `index.ts` -- Theme provider + hook wiring system color scheme into NativeWind dark variants. `ThemeProvider` mounts at the root and applies `vars()` overrides on dark mode; `useThemedTokens()` returns the right runtime token map for RN APIs that can't take className.

**Phase 1 -- Monorepo + Expo Scaffold**
- `apps/mobile/` -- Expo React Native app scaffold (`@jits/mobile`) on Expo SDK 54 with Expo Router, NativeWind v4, and `@gorhom/bottom-sheet`.
- `apps/mobile/metro.config.js` -- Metro configured to watch the workspace root and resolve hoisted `node_modules` (`watchFolders` + `nodeModulesPaths` + `disableHierarchicalLookup`); wraps the config with `withNativeWind`.
- `apps/mobile/babel.config.js`, `tailwind.config.js`, `global.css`, `nativewind-env.d.ts` -- NativeWind v4 setup using `babel-preset-expo` with `jsxImportSource: "nativewind"`, `nativewind/babel` preset, and `react-native-reanimated/plugin` last.
- `apps/mobile/tsconfig.json` -- Extends root `tsconfig.base.json`, adds `@jits/shared`/`@jits/shared/*` path aliases and `expo-router/types`.
- Root scripts: `start:mobile`, `typecheck:mobile`.
- `apps/mobile/app.json` -- Adds `scheme: "jits"` for deep linking, `plugins: ["expo-router"]`, and `web.bundler: "metro"`.
- `apps/mobile/components/ui/*` -- Native UI primitives (Button, Card, Input, Label, Avatar, Badge with success variant, Separator, Tabs, Switch, Sheet, Dialog, Select, Toast). NativeWind v4 + class-variance-authority. API mirrors shadcn/ui where reasonable.
- `apps/mobile/lib/cn.ts` -- `cn()` helper for conditional classNames (clsx + tailwind-merge).
- `apps/mobile/lib/tokens.ts` -- semantic color tokens (mirrors web globals.css).
- `apps/mobile/tailwind.config.js` -- Theme extends with light/dark semantic tokens.
- `apps/mobile/app/**` -- Expo Router navigation skeleton with stub screens. Auth group (login/signup/forgot-password), app tab navigator (Home/Gyms/Rankings/Profile), nested session and match routes, athlete profile, settings, profile-setup wizard.

**Phase 2 -- Realtime Hooks & Smoke Test (Track B)**
- `packages/shared/src/hooks/*` -- Ported six platform-agnostic realtime hooks from `apps/web/hooks/`: `use-session-match-timer`, `use-session-match-sync`, `use-match-sync`, `use-lobby-sync`, `use-pending-challenges`, `use-global-notifications`. Hooks now accept the Supabase client as a parameter so the same code runs on web and React Native. `use-lobby-sync` parameterizes navigation via an `onMatchStarted` callback (web `router.push`, mobile expo-router); `use-global-notifications` parameterizes toast (`notify`), current-route lookup (`getCurrentRoute`), unread refresh (`onUnreadRefresh`), and deep-link builders (`buildMessageHref`, `buildLobbyHref`).
- `packages/shared/package.json` -- Adds `./hooks` and `./hooks/*` exports plus `react` peerDependency so the package can house React hooks.
- `apps/mobile/app/(app)/settings/realtime-test.tsx` -- Developer-only smoke-test screen exercising all four Supabase realtime patterns (channel subscribe, presence on `app:online`, broadcast self-echo, postgres-changes on `gyms`) plus `AppState` foreground/background logging. Cleans up channels on unmount.
- `apps/mobile/app/(app)/settings/index.tsx` -- Adds a "Realtime smoke test" entry gated by `__DEV__` so it never ships to production.

**Phase 2 -- Auth Foundation**
- `apps/mobile/lib/supabase/client.ts` -- Supabase mobile client using `expo-secure-store` for token persistence; realtime configured with `heartbeatIntervalMs: 15_000` (no Web Worker on RN). Imports `react-native-url-polyfill/auto` for URL support.
- `apps/mobile/lib/supabase/secure-storage.ts` -- async storage adapter wrapping `expo-secure-store` for Supabase auth (matches `SupportedStorage` interface).
- `apps/mobile/lib/auth/auth-context.tsx` -- `AuthProvider` Context exposing `user`, `session`, `athlete`, `isLoading`, `isAthleteActive`, `signIn`, `signUp`, `signOut`, `resetPassword`, `refreshAthlete`. Subscribes to `onAuthStateChange` and keeps the athlete row in sync via inline Supabase query (mirrors `apps/web/lib/guards.ts` select list).
- `apps/mobile/lib/auth/hooks.ts` -- `useAuth`, `useRequireAuth`, `useRequireAthlete` guard hooks. Mirrors web's `lib/guards.ts` but client-side via Expo Router `router.replace()`.
- `apps/mobile/lib/env.ts` -- typed env access via `expo-constants` and `process.env.EXPO_PUBLIC_*`. Lazy getters so `expo export` can bundle without env vars set.
- `apps/mobile/.env.example` -- documents `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
- Mobile dependencies: `@supabase/supabase-js@^2.94.1`, `expo-secure-store@~15.0.8`, `@react-native-async-storage/async-storage@2.2.0`, `react-native-url-polyfill@^3.0.0`.
- `apps/mobile/components/auth/auth-form-field.tsx` -- Shared label + input + inline error component used by login, signup, and forgot-password screens.
- `apps/mobile/components/profile-setup/*` -- Native multi-step setup wizard: `setup-wizard.tsx` (orchestrator), `wizard-progress.tsx`, `tos-step.tsx`, `identity-step.tsx`, `training-step.tsx`, `optional-step.tsx`, plus `types.ts`. Mirrors `apps/web/app/profile/setup/*`.
- `apps/mobile/lib/profile-setup/*` -- Wizard helpers: `validation.ts` (DOB/age/weight rules), `use-setup-data.ts` (loads athlete/gyms/waiver state), `use-setup-submit.ts` (TOS acknowledgement insert + athlete upsert + `refreshAthlete()` + redirect).
- `packages/shared/src/utils/tos-content.ts` -- Shared `TOS_TEXT` consumed by both web and mobile setup flows. Re-exported from `@jits/shared/utils`.

### Changed

- Extracted `getCurrentAthlete(supabase, authUserId)` and `ATHLETE_GUARD_SELECT` constant to `@jits/shared/api/queries`. Web's `lib/guards.ts` and mobile's `lib/auth/auth-context.tsx` now share the same source of truth, eliminating drift risk.

**Phase 1 -- Dark Mode Wiring**
- `apps/mobile/app.json` -- `userInterfaceStyle: "automatic"` (was `"light"`). Adds `expo-image-picker` (`photosPermission`, `cameraPermission`) and `expo-location` (`locationWhenInUsePermission`) plugin entries with iOS permission descriptions.
- `apps/mobile/tailwind.config.js` -- Semantic color tokens now resolve to `var(--<token>)`; light values are declared on `:root` via an `addBase` plugin and `darkMode` is set to `"media"`. NativeWind classes (`bg-background`, `text-foreground`, etc.) automatically follow the system color scheme via the root `ThemeProvider`. Resolves Phase 1 W1, W5.
- `apps/mobile/app/_layout.tsx` -- Wraps the app in `<ThemeProvider>` so dark-mode CSS variables propagate to all descendants.
- `apps/mobile/lib/tokens.ts` -- Both `lightTokens` and `darkTokens` now share an explicit `ColorTokens` type so the dark map is assignable wherever the light map is expected (used by `useThemedTokens()`).
- `apps/mobile/components/ui/switch.tsx` -- Reads system color scheme via `useThemedTokens()` to pick the light/dark token map for `trackColor`, `thumbColor`, and `ios_backgroundColor` (resolves Phase 1 W3).
- `apps/mobile/components/ui/sheet.tsx` -- `BottomSheet.backgroundStyle` and `handleIndicatorStyle` now driven by `useThemedTokens()` (replaces the hardcoded `hsl(0,0%,100%)` background).
- `apps/mobile/components/ui/input.tsx` -- `placeholderTextColor` defaults to the themed `mutedForeground` token instead of the hardcoded light HSL string.

**Phase 1 -- Monorepo Restructure**
- Restructured repo into npm monorepo: web app moved to `apps/web/`, shared data layer extracted to `packages/shared/` (`@jits/shared`).
  - Files moved: `lib/api/*`, `lib/constants.ts`, `types/*`, pure functions from `lib/utils.ts` (`getInitials`, `extractGymName`, `formatRelativeDate`, `formatRelativeTime`).
  - Web app imports updated to reference `@jits/shared`.
  - Web-specific utilities (`cn`, `hasEnvVars`, `getEloTierClass`, `getProfilePhotoUrl`) remain in `apps/web/lib/utils.ts`.
  - `db:types` script moved to root and now writes to `packages/shared/src/types/database.ts`.
  - Husky `prepare` hook moved to root; pre-commit delegates to workspace scripts.
  - Next.js `turbopack.root` set in `apps/web/next.config.ts` to silence multi-lockfile warning.
  - Post-merge tidy: removed dead `outside_assets` from `apps/web/tsconfig.json` exclude, made `.husky/pre-commit` executable, removed stale root-level build artifacts (`.next/`, `tsconfig.tsbuildinfo`, `next-env.d.ts`).

**Phase 2 -- Realtime Hooks (Track B)**
- `apps/web/components/layout/global-notifications-provider.tsx`, `apps/web/components/domain/notification-bell.tsx`, `apps/web/components/domain/notification-panel.tsx`, `apps/web/app/(app)/match/lobby/[id]/lobby-actions.tsx`, `apps/web/app/(app)/match/[id]/live/match-timer.tsx`, `apps/web/app/(app)/match/[id]/results/record-result-form.tsx`, `apps/web/app/(app)/session/[id]/match/[matchId]/{match-flow-wizard,steps/*}.tsx` -- Updated imports from `@/hooks/<name>` to `@jits/shared/hooks/<name>`. Now pass the Supabase client (memoized via `useMemo(() => createClient(), [])`) and platform-specific callbacks (`onMatchStarted`, `notify`, `getCurrentRoute`, `onUnreadRefresh`, `buildMessageHref`, `buildLobbyHref`) into the shared hooks. Behavior is unchanged.

**Phase 2 -- Auth Wiring**
- `apps/mobile/app/_layout.tsx` -- Wraps app in `AuthProvider`; mounts `Toaster` for in-app notifications (resolves Phase 1 W2).
- `apps/mobile/app/index.tsx` -- Auth-aware routing: redirects to `/login`, `/profile-setup`, or `/(app)/(home)` based on auth state. First runtime use of `@jits/shared/types/database` and `@jits/shared/constants` from mobile (resolves Phase 1 W4).
- `apps/mobile/app/(auth)/login.tsx`, `signup.tsx`, `forgot-password.tsx` -- Replace B3 stubs with email/password forms wired to AuthProvider. Use UI primitives (Card, Input, Label, Button) and Toaster for errors. Inline validation, loading states, KeyboardAvoidingView. OAuth deferred.
- `apps/mobile/app/profile-setup.tsx` -- Replace B3 stub with multi-step setup wizard. Step 1: TOS acceptance writes to `waiver_acknowledgements`. Step 2: identity/training/optional sub-steps with display_name, gender, DOB, weight, primary gym (picker) or free agent toggle, city. Calls `refreshAthlete()` after activation, then redirects to `/`.
- Moved `apps/web/lib/tos-content.ts` to `packages/shared/src/utils/tos-content.ts` for use by both web and mobile setup flows. Web import path updated to `@jits/shared/utils`.

### Beta Hardening Pass (2026-04-23)

**Added**
- `app/(app)/settings/help/page.tsx` -- Static FAQ page at `/settings/help` with 6 common questions covering sessions, ELO, match types, results, weight, and issue reporting. Uses native `<details>` elements with support contact section.
- `app/(app)/settings/feedback/page.tsx` + `feedback-form.tsx` -- Real feedback form replacing placeholder. Client component with category selector (Bug Report, Feature Request, General Feedback), textarea with character counter, Supabase insert, success/error states.

**Changed**
- `app/(app)/leaderboard/page.tsx` -- Adds `highest_elo` to query, computes real `eloTrend` per athlete (up/down/neutral based on current vs peak ELO); zero new RPC calls.
- `app/(app)/leaderboard/leaderboard-content.tsx` -- Passes computed `eloTrend` through to `AthleteCard`.
- `components/domain/athlete-card.tsx` -- Renders `TrendingUp`, `TrendingDown`, or `Minus` icon next to ELO value using semantic color tokens.

**Fixed**
- `lib/api/queries.ts` -- All 12 query functions now check for Supabase errors, log via `console.error`, and return safe fallbacks (`null`, `[]`, `new Map()`, or `false`). Previously errors were silently swallowed.
- `lib/api/chat-queries.ts` -- Same fix for `getConversations`, `getUnreadCounts`, and `getMessages`.

**Removed**
- `messagesEnabled` flag from `lib/feature-flags.ts` -- never checked anywhere in codebase
- `hooks/use-feature-flag.ts` -- unused hook wrapper; flags accessed via `getFlag()` directly

### Claude Design Prep + EloRated Rebrand (2026-04-20)

**Added**
- `DESIGN.md` -- Design system reference for Claude Design onboarding: brand identity (EloRated), color token usage rules, full component inventory (15 shadcn primitives, 29 domain components, 5 layout components), interaction patterns, and layout constraints
- `public/logo.svg` -- Geometric E icon mark with ascending bars (rising ELO chart) and gold peak accent. Brand red container, white letterform, gold step. Three colors, ~700 bytes.

### Conversational Design Feedback Tool (2026-04-17)

**Added**
- `specs/visual-review/feedback-server.mjs` -- Zero-dependency Node bridge server (port 3847) that proxies between the browser-based screen inventory and Claude CLI. Endpoints: `POST /api/chat` (SSE-streamed Claude responses via `--output-format stream-json --include-partial-messages`), `GET /api/diff` (git diff of Claude's changes), `POST /api/accept` (selective git commit), `POST /api/reject` (selective file revert using pre-chat snapshot), `POST /api/cancel` (kill active process), `GET /api/status` (busy/idle state). Serves static files from `specs/visual-review/` so the HTML works at `http://localhost:3847/`. Multi-turn conversations via `--session-id` + `--resume`. Snapshot-based revert only touches files Claude changed (not pre-existing uncommitted work).

**Changed**
- `specs/visual-review/feedback-server.mjs` -- Rewrote stream-json parser to handle `stream_event` wrapper format (content_block_delta for incremental text, content_block_start for tool_use). Added stdout line buffer to fix JSON splitting across chunk boundaries. Added `--include-partial-messages` for real token-by-token streaming. Safety: accept/reject guarded during active Claude process (409); snapshot preserved across multi-turn (only taken when no pending changes); getDirtyFiles includes staged files; reject unstages before reverting; per-file try/catch in unlinkSync.
- `specs/visual-review/screen-inventory.html` -- Styled error messages (red block instead of inline text), cost/duration footer after responses, friendly 409 busy message, better tool_use display ("Editing file..." / "Reading file...").
- `specs/visual-review/screen-inventory.html` -- Reconstructed 19-screen wireframe inventory with v2 feedback overlay: chat panel with threaded messages, streaming text display, inline diff preview (colored unified diff), Accept/Reject buttons per response, pin status badges (open/accepted/rejected), server connection indicator with 10s polling, graceful offline fallback to static pin editing. Data model v2 adds `status`, `sessionId`, `messages[]` per pin with backward-compatible migration from v1 `text` field. Enter to send, Shift+Enter for newline, auto-scroll, cancel button.
- `specs/visual-review/apply-feedback.mjs` -- Updated CLI: launcher mode (no args) starts the bridge server + opens browser; legacy CLI mode preserved for batch processing exported JSON files.

### Screen Inventory Updates (2026-04-15)

**Changed**
- `specs/visual-review/screen-inventory.html` -- Match flow routes (screens 10-17) updated from `/match/[id]/*` to `/session/[id]/match/[matchId] (step: <name>)`. Session Lobby header changed to "Session Lobby", removed planned-but-unshipped timer bar and Timekeeper button. Dashboard "Pending Challenges" renamed to "Recent Activity". Bottom nav corrected across all wireframes (Home/Gyms/Rankings/Profile). Gym Detail notes flag shipped vs planned components.

### UX/UI Full-Pass Review (2026-04-13)

Three-team review (PM + design + implementation). 14 ship-now items plus 6 design decisions.

**Added**
- `components/domain/session-unavailable.tsx` — shared "session not available" UI with `reason?: "not-found" | "ended"`
- `app/profile/setup/setup-wizard.tsx` — multi-step profile-setup stepper (replaces single `setup-form.tsx`)
- `app/profile/setup/wizard-progress.tsx` — reusable dot-progress indicator matching join-wizard pattern
- `app/profile/setup/use-setup-submit.ts` — hook extracting TOS accept + submit logic
- `app/profile/setup/steps/identity-step.tsx`, `training-step.tsx`, `optional-step.tsx`
- Match timer end-of-round signals in `fighter-live-step.tsx`: 800Hz/300ms Web Audio beep, `navigator.vibrate([200,100,200])`, and a visual pulse (`.animate-timer-expired` keyframe in `globals.css`). Single-fire guard via ref, respects `prefers-reduced-motion`.
- `sr-only` `aria-live="polite"` regions in lobby (participant join/leave, challenge received) and match (paused/resumed/expired)
- `role="progressbar"` + `aria-value*` + "Step X of Y — {name}" caption on join-wizard and setup-wizard progress dots
- Back button on join-wizard steps 2+ and setup-wizard steps 2+
- `isCheckedIn` field on `ActiveSessionInfo` (extends `getActiveSession` with a light `session_participants` existence check for RSVP path)

**Changed**
- `app/globals.css` — `--success` light-mode lightness `42% → 37%` for WCAG AA contrast on `--background`; added `@keyframes timer-expired-pulse` under `prefers-reduced-motion: no-preference`
- CLAUDE.md Principle 9 — inline win/loss text now recommends `text-success` / `text-destructive` tokens (was `text-green-500` / `text-red-500`)
- Inline W/L/ELO stat text switched to `text-success` / `text-destructive` tokens across 15+ domain components (match-card, elo-badge, athlete-card, profile-header, stat-overview, challenge-sheet, challenge-response-sheet, compare-stats-modal, session-challenge-sheet, match-history-list, stats-tabs, editable-profile-header, match-summary-step)
- `components/domain/challenge-badge.tsx` — added `dark:text-amber-400 dark:bg-amber-500/15` for dark-mode contrast
- `app/(app)/profile/stats/elo-sparkline.tsx` — hardcoded RGB stroke/fill replaced with `hsl(var(--success))` / `hsl(var(--destructive))`
- `app/(app)/session/[id]/join/steps/weight-confirm-step.tsx` — added `<Label htmlFor="weight">`, `id="weight"`, `inputMode="decimal"`, `autoComplete="off"`; heading now "Confirm your weight (lbs)"
- `app/(app)/session/[id]/join/steps/waiver-step.tsx` — loading label "Signing..." → "Accepting..."
- `app/(app)/session/[id]/join/steps/geo-check-step.tsx` — "Continue anyway" → "Continue"; softer explanatory copy for out-of-geo/denied cases
- `app/(app)/session/[id]/match/[matchId]/steps/result-recording-step.tsx` — "Submit Result" → "Record Result"; 60s timekeeper lock shows live countdown ("Waiting for timekeeper... {n}s")
- `app/(app)/session/[id]/match/[matchId]/steps/ready-check-step.tsx` — added subtitle "Both athletes must tap Ready to start."
- `components/domain/recent-activity-section.tsx` — dead `/arena` empty-state link replaced with `/gyms` ("Find a session")
- `components/domain/active-session-card.tsx` — primary button now shows "Check In" (→ `/session/{id}/join`) when `!isCheckedIn`, else "Go to Lobby" (→ `/session/{id}/lobby`)
- `app/(app)/leaderboard/leaderboard-content.tsx` — gender filter and mode toggle now URL-backed via `useSearchParams`; defaults stripped from URL; preserved other params
- `app/(app)/session/[id]/lobby/session-challenge-sheet.tsx` — stake rows get `aria-label="Win/Draw/Loss: ±N ELO"` and icons get `aria-hidden`
- `app/(app)/session/[id]/lobby/session-lobby-content.tsx` — silent redirect on missing session replaced with `<SessionUnavailable reason="not-found" />`; existing ended branch reuses the component
- `app/(app)/session/[id]/join/join-content.tsx` — `notFound()` replaced with `<SessionUnavailable reason="not-found" />` for friendlier messaging
- `lib/api/queries.ts` — `getActiveSession` returns `isCheckedIn`; `types/session.ts` `ActiveSessionInfo` extended
- `hooks/use-session-lobby-realtime.ts` — emits `announcement` state for aria-live consumers
- Auth forms (`login-form.tsx`, `sign-up-form.tsx`, `forgot-password-form.tsx`) — added `autoComplete` (`email`, `current-password`, `new-password`)

**Removed**
- `app/profile/setup/setup-form.tsx` — superseded by `setup-wizard.tsx`

### Phase 9: Leaderboard Updates (2026-04-13)

**Added**
- Gender filter pills (All/Male/Female) on leaderboard for client-side athlete filtering
- `eloTrend` prop on `AthleteCard` for ELO trend indicators (hardcoded neutral for now)

**Changed**
- Leaderboard data fetch now includes `gender` column from athletes table
- `AthleteCard` ELO display updated to support inline trend icon

### Phase 10: Settings and Profile (2026-04-13)

**Added**
- Video Settings stub page at `app/(app)/settings/video/page.tsx`
- Feedback stub page at `app/(app)/settings/feedback/page.tsx`
- Help & Support stub page at `app/(app)/settings/help/page.tsx`
- Settings "General" section with navigation links to Video, Feedback, and Help pages

**Note**
- City display and editing in profile header was already implemented in Phase 1
- City is already included in `ATHLETE_GUARD_SELECT` from Phase 1

### Phase 7-8: Confirmation/Dispute + Dashboard Cleanup (2026-04-13)

**Added**
- "Sessions" section header with Calendar icon on dashboard

**Changed**
- Dashboard `ActiveSessionCard` now wrapped in styled section matching other dashboard sections

**Note**
- `confirmMatchResult`, `disputeMatchResult` mutations and `ALREADY_CONFIRMED`/`ALREADY_DISPUTED` error codes were already implemented in Phase 6
- `ActiveSessionCard` and `getActiveSession` were already implemented in Phase 3
- Challenge sections were already removed in Phase 2

### Phase 6: Session Match Flow (2026-04-12)

**Added**
- Match flow wizard at `/session/[id]/match/[matchId]` with 8-step state machine (`app/(app)/session/[id]/match/[matchId]/`)
- Timer hook (`hooks/use-session-match-timer.ts`) with pause/resume awareness and broadcast sync
- Match sync hook (`hooks/use-session-match-sync.ts`) for 7 broadcast events (timer, ready, result, confirm)
- Video recorder hook (`hooks/use-video-recorder.ts`) with MediaRecorder, codec negotiation, Supabase Storage upload
- 8 step components: timekeeper-wait, weight-verify, ready-check, fighter-live, timekeeper-live, result-recording, match-summary, match-recorded
- 5 mutations: `pauseMatch`, `resumeMatch`, `endMatch`, `confirmMatchResult`, `disputeMatchResult`
- 3 error codes: `MATCH_NOT_PAUSED`, `ALREADY_CONFIRMED`, `ALREADY_DISPUTED`
- Dual confirmation flow with Postgres Changes auto-advance on both-confirm
- Timekeeper disconnect fallback (60s timeout) in result recording

**Changed**
- `lib/api/queries.ts` extended `MatchDetails` with session fields (`session_id`, `paused_at`, `total_paused_duration`, `timekeeper_id`)

### Phase 5: Session Lobby (2026-04-12)

**Added**
- Session lobby page at `/session/[id]/lobby` with real-time participant list (`app/(app)/session/[id]/lobby/`)
- Realtime hook (`hooks/use-session-lobby-realtime.ts`) with Postgres Changes (participant INSERT/UPDATE/DELETE) and Broadcast (ephemeral challenges, match_started, participant_joined)
- Participant card with avatar, ELO, weight, and challenge button (`participant-card.tsx`)
- In-session challenge sheet with match type toggle and ELO stakes preview (`session-challenge-sheet.tsx`)
- Incoming challenge sheet with accept/decline (`session-challenge-received-sheet.tsx`)
- Random match button calling `random_match` RPC (`random-match-button.tsx`)
- `getSessionLobbyData` query wrapping `get_session_lobby` RPC
- `createInSessionMatch`, `leaveSessionLobby`, `requestRandomMatch` mutations
- Broadcast of `participant_joined` from join wizard confirm step for real-time lobby updates

**Changed**
- `types/session.ts` extended `SessionLobbyData` with `gymName` and `status` fields
- `app/(app)/session/[id]/join/confirm-step.tsx` now broadcasts participant info on join

### Phase 4: Session Lobby Entry (Join Wizard) (2026-04-12)

**Added**
- Session join wizard at `/session/[id]/join` with 4 steps: geo check, waiver, weight confirm, lobby entry (`app/(app)/session/[id]/join/`)
- Geo check step with soft location validation using Haversine formula (`steps/geo-check-step.tsx`)
- Waiver signing step with scrollable text and checkbox (`steps/waiver-step.tsx`)
- Weight confirmation step pre-filled from athlete profile (`steps/weight-confirm-step.tsx`)
- Confirm and join step with session summary and lobby entry (`steps/confirm-step.tsx`)
- `requireSessionParticipant` guard in `lib/guards.ts` for lobby page access control
- `getSessionForJoin` query in `lib/api/queries.ts` for fetching session, gym coords, waiver status, and athlete weight
- `joinSessionLobby` and `acceptSessionWaiver` mutations in `lib/api/mutations.ts`
- Context-aware unique constraint mapping in `lib/api/errors.ts` for `session_join` context

### Phase 3: Gym Finder, Sessions & Dashboard Card (2026-04-12)

**Added**
- Gym Finder page at `/gyms` with search and session indicators (`app/(app)/gyms/`)
- Gym Detail page at `/gyms/[id]` with session list and RSVP (`app/(app)/gyms/[id]/`)
- Session card domain component (`components/domain/session-card.tsx`)
- Gym card domain component (`components/domain/gym-card.tsx`)
- Active session card on dashboard (`components/domain/active-session-card.tsx`)
- "Start Session" button for gym members (prototype testing)
- Session types (`types/session.ts`)
- Session queries: `getGymsWithSessions`, `getGymDetail`, `getActiveSession` (`lib/api/queries.ts`)
- Session mutations: `rsvpToSession`, `cancelRsvp`, `createSession` (`lib/api/mutations.ts`)
- Session error codes in `lib/api/errors.ts`: `SESSION_NOT_FOUND`, `SESSION_FULL`, `ALREADY_JOINED`, `SESSION_NOT_ACTIVE`, `NOT_SESSION_PARTICIPANT`, `WAIVER_REQUIRED`

**Changed**
- Dashboard: replaced Challenges section with Active Session card

### Phase 2: Navigation and hidden features (2026-04-12)

**Added**
- `lib/feature-flags.ts` — Hardcoded feature flag utility with `getFlag()` and `FeatureFlag` type. Initial flags: `timekeeperEnabled`, `messagesEnabled` (both false).
- `hooks/use-feature-flag.ts` — Client hook wrapper for `getFlag()`.
- `app/(app)/gyms/page.tsx` — Placeholder Gyms page ("Coming soon") for bottom nav link.

**Changed**
- `components/layout/bottom-nav-bar.tsx` — Replaced 5-tab nav with 4 tabs: Home, Gyms (MapPin icon), Rankings, Profile. Removed Messages tab, unread badge, and `useUnreadCount` hook. Updated `HIDE_PATTERNS` for session sub-routes.
- `components/layout/bottom-nav-bar.test.tsx` — Updated tests for new 4-tab configuration.
- `app/(app)/page.tsx` — Removed Challenges section from dashboard. Updated HeroSubtitle CTA: "/arena" to "/gyms", "Start looking for matches" to "Find a session", Swords icon to MapPin.
- `app/(app)/arena/page.tsx` — Added `redirect("/")` to hide route.
- `app/(app)/arena/swipe/page.tsx` — Added `redirect("/")` to hide route.
- `app/(app)/match/pending/pending-challenges-content.tsx` — Added `redirect("/")` to hide route.
- `app/(app)/match/lobby/[id]/lobby-content.tsx` — Added `redirect("/")` to hide route.
- `app/(app)/athlete/[id]/challenges/challenges-content.tsx` — Added `redirect("/")` to hide route.

### Phase 1: Registration and onboarding updates (2026-04-12)

**Added**
- `app/profile/setup/theme-picker.tsx` — Extracted theme picker into standalone client component (~40 lines).
- `app/profile/setup/tos-step.tsx` — Terms of Service acceptance step with scrollable text, checkbox, and continue button.
- `lib/tos-content.ts` — Placeholder TOS text constant covering risk acknowledgement, liability release, facility rules, health/insurance, and code of conduct.
- Gender (Select, M/F, required), Date of Birth (date input, required, age >= 16), and City (text, optional) fields added to setup form.
- TOS acceptance stored via `waiver_acknowledgements` table (waiver slug `app-liability-v1`); setup form is now a two-step wizard (TOS first, then profile fields).
- City field added to `EditableProfileHeader` with inline edit support (new `CityField` sub-component).

**Changed**
- `app/profile/setup/setup-form.tsx` — Replaced inline theme grid with `<ThemePicker />` import; added gender/DOB/city state, validation, and Supabase payload fields; added TOS step state. TOS insert has error handling with retry support.
- `app/profile/setup/page.tsx` — Fetches `gender`, `date_of_birth`, `city` from athlete record; queries `waivers` and `waiver_acknowledgements` for TOS status; passes new props to `SetupForm`.
- `lib/guards.ts` — Added `gender`, `date_of_birth`, `city` to `ATHLETE_GUARD_SELECT`.
- `types/database.ts` — Updated generated types to include `gender`, `date_of_birth`, `city` on athletes table, plus `waivers`, `waiver_acknowledgements`, and other new tables from Phase 0 migrations.
- `components/profile/editable-profile-header.tsx` — Added `city` to athlete prop Pick type, `EditingField` union, cancel/save logic, and render tree. Note: component is now ~430 lines (tech debt, already tracked).

### Code quality audit fixes (2026-03-06)

**Fixed**
- `components/domain/conversation-card.tsx` — Unread timestamp used `text-primary` (brand color); changed to `text-foreground` per color token conventions.
- `lib/api/mutations.ts` — `createChallenge()` had unsafe `.data!` non-null assertion on `auth_athlete_id` RPC; replaced with proper null check and early error return.
- `app/(app)/arena/looking-for-match-toggle.tsx` — Used raw `supabase.from("athletes").update()` instead of `toggleMatchPreferences()` mutation from API layer; now uses mutation with optimistic rollback on failure.

### Arena toggle defaults to both match types (2026-02-21)

**Changed**
- `app/(app)/arena/looking-for-match-toggle.tsx` — "Looking for Match" toggle now enables both Casual and Ranked by default (was Casual only).

### Version label on profile (2026-02-21)

**Added**
- `package.json` — Added `name` ("jits-web") and `version` ("0.1.0") fields.
- `app/(app)/profile/profile-content.tsx` — Small "JITS v0.1.0" label at bottom of profile page.

### Backend integration: get_match_details RPC, challenge expiration, canCreateChallenge (2026-02-20)

**Changed**
- `types/database.ts` — Regenerated to include `get_match_details` RPC from BE migration.
- `lib/api/queries.ts` — `getMatchDetails()` now uses single `get_match_details` RPC call instead of two-query workaround (match + challenge join with JS merge). Same return type, no consumer changes needed.
- `hooks/use-global-notifications.ts` — Added "Challenge Expired" toast notifications for both challenger (`challenger_id` filter) and opponent (`opponent_id` filter) when pg_cron auto-expires challenges.
- `components/domain/challenge-sheet.tsx` — ChallengeSheet now validates `canCreateChallenge(opponentId)` when opened; shows loading spinner, then error state if at 3-challenge limit or opponent unavailable.

**Fixed**
- `app/(app)/match/[id]/live/match-timer.tsx` — Removed `remaining` from timer interval effect deps; was tearing down and re-creating the interval every second instead of once.
- `app/(app)/match/lobby/[id]/lobby-actions.tsx` — Weight validation uses `isNaN()` instead of falsy check; Decline button now shows spinner instead of "...".
- `components/domain/challenge-sheet.tsx` — Weight validation uses `isNaN()` instead of falsy check; `canCreateChallenge` async call now uses cleanup flag to prevent state update after unmount.
- `hooks/use-global-notifications.ts` — `resolveSender()` no longer caches failed athlete lookups (prevents permanently showing "Someone").

### Push notifications — device registration, service worker, preferences UI (2026-02-20)

**Added**
- `public/sw.js` — Service worker for Web Push notifications (push event → showNotification, notificationclick → navigate to challenge/chat/match).
- `hooks/use-push-registration.ts` — Hook that registers the service worker and subscribes to Web Push on app launch. Silently no-ops if push isn't supported or VAPID key is missing.
- `components/layout/push-registration-bootstrap.tsx` — Side-effect bootstrap component mounted in app layout to trigger push registration.
- `app/(app)/settings/page.tsx` — New settings page with back navigation.
- `app/(app)/settings/settings-content.tsx` — Server component that fetches notification preferences.
- `app/(app)/settings/notification-preferences.tsx` — Client component with three Switch toggles for challenge/chat/match notification preferences.
- `lib/api/mutations.ts` — `registerPushDevice()`, `removePushDevice()`, `getNotificationPreferences()`, `updateNotificationPreferences()` mutations for push subscriptions and notification preferences tables.
- `types/push-subscription.ts` — Type aliases for `PushSubscription`, `PushSubscriptionInsert`.
- `types/notification-preference.ts` — Type aliases for `NotificationPreference`, `NotificationPreferenceUpdate`.

**Changed**
- `types/database.ts` — Regenerated to include `push_subscriptions` and `notification_preferences` tables from BE migration 010.
- `app/(app)/layout.tsx` — Added `PushBootstrap` Suspense wrapper alongside existing bootstrap components.
- `app/(app)/profile/profile-content.tsx` — "Settings & Privacy" button now links to `/settings` (was a dead button).

### Skeleton loading states, guard optimization, realtime optimization (2026-02-19)

**Changed**
- `app/(app)/match/[id]/live/page.tsx` — Replaced generic inline skeleton with named `LiveMatchSkeleton` component matching actual page layout (name vs name text, badge, timer, button).
- `app/(app)/match/[id]/results/page.tsx` — Replaced generic inline skeleton with named `ResultsSkeleton` component matching results card layout (heading, participant rows with avatars/badges, action buttons).
- `app/(app)/match/lobby/[id]/page.tsx` — Replaced generic inline skeleton with named `LobbySkeleton` component matching VS header layout (two athlete columns with avatars/ELO, badge, stakes card, action buttons).
- `app/(app)/match/pending/page.tsx` — Replaced generic `PendingChallengesSkeleton` with layout-accurate version (header, tabs bar, challenge cards with avatar/name/badge, info card).
- `lib/guards.ts` — `requireAthlete()` and `getActiveAthlete()` now use explicit column select (12 columns) instead of `select("*")` (15 columns), reducing payload on every authenticated page load. Excludes unused `created_at`, `push_token`, and `role`.
- `components/domain/stat-overview.tsx` — Props type narrowed from `Athlete` to `Pick<Athlete, "current_elo" | "highest_elo">` to match guard's explicit select.
- `components/profile/editable-profile-header.tsx` — Props type narrowed from `Athlete` to `Pick<Athlete, ...>` (7 fields) to match guard's explicit select.
- `hooks/use-pending-challenges.ts` — Replaced full-refetch-on-every-event with optimistic state patching: INSERT appends new challenge to state (with lightweight name lookup), UPDATE removes non-pending challenges. Full refetch only on initial mount.

### UI: dashboard challenges section + achievements card restyle (2026-02-19)

**Changed**
- `app/(app)/profile/achievements-section.tsx` — Restyled achievement cards to match dashboard stat-overview layout: icon circle floats top-right, label/value stacked vertically on the left, larger text sizing.
- `app/(app)/page.tsx` — Challenges section header is now a tappable link to pending page with chevron, count badge next to title, limited to 3 visible cards with "+N more" overflow link.

### Fix: match results — winner names + auto-fill finish time (2026-02-19)

**Fixed**
- `lib/api/queries.ts` — `getMatchDetails()` FK join `athletes!fk_participants_athlete` returns an object (many-to-one), not an array. Was doing `[0]` on an object which returned `undefined`, causing both participants to show as "Unknown" in the winner dropdown.

**Added**
- `app/(app)/match/[id]/results/results-content.tsx` — Computes elapsed seconds from `match.started_at` and passes to form as default finish time.
- `app/(app)/match/[id]/results/record-result-form.tsx` — Accepts `elapsedSeconds` prop, initializes `finishTime` state with it.
- `app/(app)/match/[id]/results/submission-fields.tsx` — Accepts `defaultElapsedSeconds` prop, pre-fills min/sec inputs from elapsed match time.

### Fix: Start Match RPC response mismatch (2026-02-19)

**Fixed**
- `lib/api/mutations.ts` — `startMatchFromChallenge()` no longer checks for a `success` field that the backend RPC doesn't return. The RPC returns match data directly; errors come as PostgreSQL exceptions (already handled). This was causing every successful "Start Match" click to show "Unknown error".
- `types/composites.ts` — `StartMatchResponse` fields updated from optional to required, removed phantom `success`/`error` fields to match actual backend contract.
- `app/(app)/match/lobby/[id]/lobby-actions.tsx` — Removed non-null assertion on `match_id` (now typed as required).
- `lib/api/errors.ts` — `mapPostgrestError()` now maps `P0001` business logic errors using `error.hint` (e.g. `not_participant`, `invalid_status`) to clean domain error messages instead of falling through to "Unknown error".

### Cleanup: match flow & chat tech debt (2026-02-19)

**Fixed**
- `hooks/use-chat-channel.ts` — Copied `typingTimers.current` to local variable in cleanup to fix React lint warning about stale ref values.
- `app/(app)/match/lobby/[id]/lobby-actions.tsx` — `handleCancel` now checks mutation result and shows errors instead of fire-and-forget navigation.
- `lib/api/mutations.ts` — Removed dead `!response.success` checks from `startMatch()` and `recordMatchResult()` (errors come as PostgreSQL exceptions, not response bodies). Removed unused `mapRpcError` import.

**Changed**
- `lib/utils.ts` — Added `formatRelativeTime()` (minute/hour granularity: "now", "5m", "3h", "2d", "Jan 15") extracted from `conversation-card.tsx`.
- `components/domain/conversation-card.tsx` — Now imports `formatRelativeTime` from `lib/utils` instead of defining its own copy.

### Dashboard Query Consolidation + Dead Code Cleanup (2026-02-18)

**Changed**
- `app/(app)/page.tsx` — Dashboard now uses a single `get_dashboard_summary` RPC call instead of 3-4 separate queries. Accepted challenges, pending challenge photos, and platform-wide recent activity are all included in the RPC response.
- `types/composites.ts` — Extended `DashboardSummary` type with `accepted_challenges`, `recent_activity`, and photo URL fields on pending challenges.

**Backend dependency**
- `get_dashboard_summary` RPC extended (backend migration `20260218100000_dashboard_summary_v2`) to include accepted challenges, platform-wide recent activity, and profile photo URLs on pending challenges. Deploy backend before this frontend.

**Removed**
- `lib/api/queries.ts` — Removed 5 dead functions superseded by RPCs: `getAthleteProfile()`, `getAthleteStats()`, `getLeaderboard()`, `getAthleteRank()` (all used direct `match_participants` queries blocked by RLS), and `getRecentActivity()` (now embedded in dashboard summary). Also removed `ATHLETE_WITH_GYM_SELECT`, `AthleteWithGym`, `AthleteProfile` types.
- `lib/utils.ts` — Removed `computeStats()` and `computeWinStreak()` (only used by the dead query functions; stats are now computed server-side by RPCs).
- `lib/utils.test.ts` — Removed test blocks for `computeStats` and `computeWinStreak`.

### Challenge → Match Flow Fixes (2026-02-18)

**Fixed**
- `components/domain/challenge-response-sheet.tsx` — Broadcast `challenge_accepted` to `lobby:{challengeId}` channel after acceptance so the challenger's lobby page auto-refreshes.
- `components/domain/challenge-sheet.tsx` — Replaced raw `supabase.from("challenges").insert()` with `createChallenge()` mutation. Removes `currentAthleteId` prop (mutation derives it from auth). Error messages now go through domain error mapping.
- `app/(app)/match/pending/sent-challenges-list.tsx` — Replaced raw `supabase.from("challenges").update()` with `cancelChallenge()` mutation for consistent error handling.
- `app/(app)/match/[id]/live/match-timer.tsx` — Timer broadcast now uses `started_at` from `start_match()` RPC response (server clock) instead of client `new Date()`, preventing timer desync between devices.
- `types/composites.ts` — Added `started_at` field to `StartMatchTimerResponse` interface.

**Changed**
- `app/(app)/athlete/[id]/athlete-profile-actions.tsx` — Removed `currentAthleteId` prop from `ChallengeSheet` call site.

### Prototype-to-Production Guide (2026-02-18)

**Added**
- `research/010-prototype-to-production-guide.md` — Comprehensive guide documenting how the JITS Arena project was built from a Figma Make prototype + Supabase backend in 5 days. Covers project setup, governance layer, Figma audit workflow, 6-phase build cycle, Claude Code prompt patterns, cross-repo coordination, and branching strategy.

### Challenge → Match Flow Bug Spec (2026-02-18)

**Added**
- `specs/challenge-match-flow-fixes.md` — E2E flow analysis documenting 4 bugs: missing lobby broadcast on accept, ChallengeSheet/SentChallengesList bypassing mutations layer, timer client-vs-server timestamp desync. Includes exact file locations, prescribed fixes, and manual test scenario.

### PWA Safe Area Fix (2026-02-18)

**Fixed**
- `components/layout/app-header.tsx` — Added `pt-[env(safe-area-inset-top)]` so the header clears the status bar/notch in standalone PWA mode (Add to Home Screen).

### Demo Video Recording System (2026-02-18)

**Added**
- `demo/record.ts` — Playwright test orchestrator that records 12 per-scene video clips with per-scene browser contexts (no dead time between scenes).
- `demo/scenes/01-login.ts` through `demo/scenes/12-profile.ts` — 12 scene scripts covering login, dashboard, arena, swipe, athlete profile, send/accept challenge, live match, record results, leaderboard, messages, and profile.
- `demo/scenes/types.ts` — Scene interface with `shouldRun` pre-check gates and `skipAuth` for login scene.
- `demo/helpers/auth.ts` — `saveAuthState()` for off-screen auth capture, `createSceneContext()` for per-scene video-recording contexts.
- `demo/helpers/nav.ts` — `navigateTo()` and `tapNavItem()` with `waitUntil: "commit"` to handle Next.js streaming.
- `demo/helpers/pause.ts` — Speed-adjustable pause system (`DEMO_SPEED` multiplier) with per-type overrides.
- `demo/playwright.config.ts` — iPhone 14 viewport (390x844, 3x scale), loads `.env.demo` manually.
- `demo/post-process.sh` — Docker-based ffmpeg pipeline (`jrottenberg/ffmpeg:5-alpine`) for webm-to-mp4 conversion, concatenation, and side-by-side dual-account clips.
- `.env.demo.example` — Template for demo account credentials and speed settings.
- `package.json` — Added `demo:record` and `demo:process` scripts.
- `.gitignore` — Added `.env.demo` and `demo/output/` exclusions.

### Stat Cards Redesign (2026-02-17)

**Changed**
- `components/domain/stat-overview.tsx` — Moved icons into the decorative corner circles (top-right), promoted labels to standalone left-aligned `text-sm`, and added subtle 70% opacity to icons for a cleaner look.

### SSO Avatar Support (2026-02-17)

**Changed**
- `lib/utils.ts` — `getProfilePhotoUrl()` now handles absolute URLs (SSO avatars from Google/Apple) in addition to relative Supabase storage paths. Absolute URLs are returned as-is; relative paths still resolve from the `athlete-photos` bucket.

### Premium Features Teaser (2026-02-17)

**Added**
- `components/domain/premium-features-modal.tsx` — Gold gem icon button that opens a "Coming Soon" modal showcasing future premium features (Video Analysis, ELO Tournaments, Advanced Analytics, Gym Leaderboards, AI Match Insights).
- `components/layout/page-header-actions.tsx` — Premium button added to header alongside notification bell on all main nav pages.

### Dynamic Dashboard Hero Subtitle (2026-02-17)

**Changed**
- `app/(app)/page.tsx` — Hero subtitle is now context-aware: shows pulsing green "Looking for Ranked/Casual matches" when active, or a tappable CTA banner linking to Arena when not looking. Removed `bg-gradient-hero` background.

### Modernize UI/UX Design (2026-02-17)

**Changed**
- **Theme refresh** (`app/globals.css`) — Warmer color palette with blue-tinted dark mode (was pure black). Richer borders using proper HSL values instead of alpha-channel opacity. Increased default border radius from `0.5rem` to `0.75rem` for softer, rounder feel.
- **New animations** (`tailwind.config.ts`) — Added `scale-in`, `slide-up-fade`, `shimmer`, and `glow-pulse` keyframes. Stagger animation support for child elements via `.stagger-children` class.
- **Floating bottom nav** (`components/layout/bottom-nav-bar.tsx`) — Floating pill-style navigation with rounded corners, card-style glass background, and active tab indicator with icon highlight bubble. Increased bottom margin for "floating" effect.
- **Glass header** (`components/layout/app-header.tsx`) — Softer backdrop blur with semi-transparent border for modern frosted glass look.
- **Card component** (`components/ui/card.tsx`) — Cards now use `rounded-2xl` globally. Added `glass` variant for frosted glass cards. `interactive` variant uses `shadow-card-hover` on hover instead of accent background. Added `shadow-card` base utility for consistent elevation.
- **Stat overview cards** (`components/domain/stat-overview.tsx`) — Each stat card gets a colored icon pill (rounded-lg with tinted background), decorative background circle element, and staggered entry animation.
- **Profile header** (`components/domain/profile-header.tsx`) — Stats section uses colored tinted backgrounds (green for wins, red for losses) with rounded-2xl pill containers. Wider avatar outline offset, larger looking-for pulse dot, improved spacing.
- **Athlete card** (`components/domain/athlete-card.tsx`) — Colorized W/L record display (green wins, red losses with dot separator). "You" badge uses primary-tinted background. Slightly smaller avatar (h-11) for better proportion.
- **Match card** (`components/domain/match-card.tsx`) — Slightly larger avatar (h-9). Badges use `rounded-lg`. Match type text uses `font-medium` for emphasis.
- **Dashboard hero** (`app/(app)/page.tsx`) — Gradient hero greeting section with `text-gradient-primary` on athlete name and subtitle. Section headers use icon pills (rounded-lg with tinted background).
- **Recent activity** (`components/domain/recent-activity-section.tsx`) — Filter pills have more padding, `shadow-sm` on active state, softer inactive background. Section header uses icon pill. Empty states use `rounded-2xl`.
- **Arena content** (`app/(app)/arena/arena-content.tsx`) — Section headers use colored icon pills. Badges use `rounded-full`. Competitor cards use `border-border` instead of accent.
- **Leaderboard podium** (`app/(app)/leaderboard/leaderboard-content.tsx`) — Podium slots use translucent gradient backgrounds with colored borders instead of opaque gradients. Trophy icons in rounded-2xl containers with glow effects on gold. Toggle labels use `font-medium` with `transition-colors`.
- **Achievements section** (`app/(app)/profile/achievements-section.tsx`) — Each achievement card gets a colored icon pill (rounded-xl, 9x9) with tinted background. Decorative background circle. Section header uses icon pill. Stagger animation on grid.
- **Profile page** (`app/(app)/profile/profile-content.tsx`) — Buttons use `rounded-xl`. Ghost buttons in account section use `rounded-xl`.
- **App layout** (`app/(app)/layout.tsx`) — Background uses `bg-gradient-subtle` for subtle gradient wash.
- **All skeleton loaders** — Updated from `rounded-lg` to `rounded-2xl` to match new card radius.
- **Badge component** (`components/ui/badge.tsx`) — Default border radius changed from `rounded-md` to `rounded-lg`.
- **Page container** (`components/layout/page-container.tsx`) — Bottom padding increased from `5rem` to `6rem` to accommodate floating nav bar.

**Added**
- `bg-gradient-hero` utility — Subtle primary-tinted top gradient for hero sections (light and dark mode variants)
- `bg-gradient-subtle` utility — Vertical gradient wash for page backgrounds
- `text-gradient-primary` utility — Red-to-orange gradient text effect
- `shadow-glow-primary`, `shadow-glow-success`, `shadow-glow-gold` utilities — Colored glow effects for emphasis
- `shadow-card` and `shadow-card-hover` utilities — Consistent card elevation system
- `.glass` component class — Frosted glass card effect with backdrop blur
- `.stagger-children` component class — Auto-staggered fade-in-up animation for child elements (60ms delay per child)

### Challenge Versus Card Navigation (2026-02-17)

**Changed**
- `components/domain/challenge-versus-card.tsx` — Added optional `href` prop; card now wraps in a Link with hover/active feedback when provided.
- `app/(app)/athlete/[id]/challenges/challenges-content.tsx` — Active challenges pass `href` to navigate to lobby on card tap.

### Challenge & Activity UX Improvements (2026-02-17)

**Changed**
- `components/domain/challenge-sheet.tsx` — Challenge sheet now accepts `defaultMatchType` prop and defaults to Ranked when the opponent has `looking_for_ranked` enabled.
- `app/(app)/athlete/[id]/athlete-profile-actions.tsx` — Threads `lookingForRanked` flag to ChallengeSheet.
- `app/(app)/athlete/[id]/athlete-profile-content.tsx` — Passes `competitor.looking_for_ranked` to AthleteProfileActions.
- `components/domain/recent-activity-section.tsx` — Reordered scope filter: "All" is now the default first option instead of "Me".

### Lobby Presence & Unified Challenge Lobby (2026-02-17)

**Added**
- `hooks/use-lobby-presence.ts` — `lobby:online` Supabase Presence channel (tier 2 of two-tier model). External store pattern with `useLobbyStatus(athleteId)`, `useLobbyIds()`, and imperative `joinLobby()`/`leaveLobby()` API for toggle integration without channel teardown.
- `components/layout/lobby-presence-bootstrap.tsx` — Side-effect client component in app layout. Conditionally tracks if `looking_for_casual` or `looking_for_ranked` is true; everyone subscribes to read.
- `components/domain/lobby-active-indicator.tsx` — Pulsing green dot + "Active now" text. Uses `useLobbyStatus()`, renders nothing when athlete is not in lobby.
- `challenge_accepted` broadcast event in `use-lobby-sync.ts` — when opponent accepts a challenge, the challenger's lobby page auto-refreshes to show "Start Match" state.

**Changed**
- `app/(app)/match/lobby/[id]/lobby-actions.tsx` — Rewritten to handle 3 challenge states:
  - **Pending (challenger):** "Waiting for opponent to respond..." with pulsing clock + Cancel button
  - **Pending (opponent):** Weight input + Accept/Decline buttons
  - **Accepted:** Start Match/Cancel buttons (previous behavior)
- `lib/api/queries.ts` — `getLobbyData()` now accepts `pending` and `accepted` challenges (was `accepted` only)
- All challenge card links updated to point to `/match/lobby/[challengeId]` instead of `/athlete/[id]`:
  - `app/(app)/page.tsx` (dashboard pending challenges)
  - `app/(app)/match/pending/received-challenges-list.tsx`
  - `app/(app)/match/pending/sent-challenges-list.tsx`
- `app/(app)/arena/arena-content.tsx` — Removed "Competitors" section. Split `lookingCompetitors` into "Ready to Fight" (online + in lobby) and "Looking for Match" (interested but offline) with descriptive subtitles. Uses `useLobbyIds()` for real-time filtering.
- `app/(app)/arena/looking-for-match-toggle.tsx` — Wired `joinLobby()`/`leaveLobby()` imperative API after DB toggle update.
- `app/(app)/page.tsx` — Dashboard now fetches accepted challenges in parallel and shows them at top of Challenges section with green "Accepted" badge + "Go to Lobby" text.
- `components/domain/match-card.tsx` — Added `variant="success"` badge for accepted status and "Go to Lobby" text below badge.
- `app/(app)/layout.tsx` — Added `LobbyBootstrap` async component in Suspense boundary alongside existing presence bootstrap.

### Profile Photos (2026-02-17)

**Added**
- `components/profile/profile-photo-upload.tsx` — Photo upload component with Supabase storage integration
- Profile photo upload on setup screen (`app/profile/setup/setup-form.tsx`)
- Editable profile photo on Profile tab header (`components/profile/editable-profile-header.tsx`)

### Compare Stats Modal Enhancement (2026-02-16)

**Added**
- Draws row in compare stats modal
- Ranked/Casual filter pills that recompute stats from head-to-head match history

### Arena Weight Display (2026-02-16)

**Changed**
- Arena competitor cards now show weight alongside gym name (e.g., "Gym Name · 185 lbs") using `current_weight` from `get_arena_data` RPC

### Success Color Token (2026-02-16)

**Added**
- `--success` CSS variable (`hsl(145 63% 42%)` light / `hsl(145 63% 49%)` dark)
- `bg-success`/`text-success`/`text-success-foreground` Tailwind tokens
- Badge `variant="success"` for win badges

**Changed**
- Win badges use green (`variant="success"`), loss badges use red (`variant="destructive"`)
- ELO numbers use default foreground (not `text-primary`)

### Match Type Labels (2026-02-16)

**Changed**
- `MatchCard` shows "Ranked"/"Casual" inline with date via `matchType` prop
- All 6 call sites updated: dashboard matches, dashboard challenges, match history, head-to-head, received challenges, sent challenges

### Single-Header Navigation & Profile Redesign (2026-02-16)

**Changed**
- Consolidated app header navigation pattern
- Profile hero section redesigned
- Match history filters added to stats sub-page

### UI Fixes (2026-02-16)

**Fixed**
- Athlete profile action buttons no longer overflow on mobile — Challenge is now full-width primary CTA with Message and Compare side-by-side below
- Gym names showing "Unknown" everywhere — `extractGymName()` now handles PostgREST's to-one FK join shape (single object) instead of incorrectly treating it as an array. Fixes gym leaderboard, arena, and swipe pages.

### Online Presence Indicators (2026-02-16)

**Added**
- `hooks/use-online-presence.ts` — Core Supabase Presence hook for the `app:online` channel. Uses an external store pattern (`useSyncExternalStore`) so any client component can check online status without a React Context provider. Tracks `{ athlete_id, display_name, profile_photo_url }` per the BE contract.
- `components/layout/online-presence-bootstrap.tsx` — Side-effect client component mounted in app layout. Sets up the presence channel on app open (same pattern as `GlobalNotificationsProvider`).
- `components/domain/online-indicator.tsx` — Green dot component. Uses `useOnlineStatus(athleteId)` from the store. Renders nothing when offline, shows an absolutely-positioned green circle when online. Supports `className` override for size variants.
- Online indicators added to 4 avatar locations: leaderboard athlete cards, arena competitor cards, chat conversation list (DMs only), and competitor profile header.

**Changed**
- `app/(app)/layout.tsx` — Added `PresenceBootstrap` async component in a Suspense boundary.
- `CLAUDE.md` — Added Realtime & Presence architecture section documenting the two-tier model, external store pattern, and all realtime hooks.

### Chat UI Polish — Modern Messaging UX (2026-02-16)

**Added**
- **Message grouping** — consecutive messages from the same sender within 2 minutes cluster together with tight spacing (0.5) and larger gaps (12px) between groups, creating a visual conversation rhythm
- **Date separators** — "Today", "Yesterday", weekday names, or "Feb 14" dividers between message groups from different days (`components/domain/date-separator.tsx`)
- **Sender avatars in thread** — received messages show a small avatar (bottom of each group), with initials fallback; group chats also show sender display names above the first message in each group
- **Adaptive bubble corners** — border radius adjusts based on group position (rounded corners flatten where messages connect, matching iMessage/WhatsApp style)
- **"You:" prefix in inbox** — last message preview shows "You: message text" when the current user sent it, using the existing `last_message_sender_id` from the RPC
- **Enhanced thread header** — avatar + name in header bar; taps through to the other athlete's profile page for direct chats; gym chats show a Users icon
- **Unread visual emphasis** — conversations with unread messages show bold name, darker preview text, and primary-colored timestamp
- Participant profiles fetched server-side in thread page (parallel query) for avatar/name data

**Changed**
- `MessageBubble` — new props: `isFirstInGroup`, `isLastInGroup`, `senderName`, `senderPhotoUrl`, `showAvatar`; timestamps only shown on last message in group
- `ChatThread` — extracted `ThreadHeader` and `MessageList` sub-components; receives `participants` map and `conversationType`
- `ConversationCard` — now receives `currentAthleteId` for "You:" prefix; uses `cn()` for conditional unread styling
- Thread page (`messages/[id]/page.tsx`) — fetches all participant profiles in a single query for the participants map

### Step 12: Match Flow — Lobby → Live → Results (2026-02-14)

**Added**
- Match Lobby page (`app/(app)/match/[id]/page.tsx`) — VS screen with both athletes, ELO stakes for ranked, start match via `start_match_from_challenge()` RPC
- Live Match page (`app/(app)/match/[id]/live/page.tsx`) — countdown timer, start/end match controls, `start_match()` RPC for pending → in_progress transition
- Match Results page (`app/(app)/match/[id]/results/page.tsx`) — dual-purpose: records result via `record_match_result()` RPC or displays completed results with ELO changes
- `record-result-client.tsx` — submission type picker (grouped by category), winner selection, finish time from timer
- `results-display.tsx` — victory/defeat/draw display with ELO delta for ranked matches
- `MATCH_STATUS` and `MATCH_RESULT` constants in `lib/constants.ts`
- Unit tests: `lib/constants.test.ts` (9 tests), `results-display.test.tsx` (8 tests), `live-match-client.test.tsx` (9 tests) — 49 total tests now

**Match Flow Lifecycle**
- Challenge accepted → Match Lobby (VS screen + ELO stakes)
- Start Match → creates match via RPC → redirects to Live page
- Live page → Start Timer (pending → in_progress) → countdown → End Match
- End Match → Results page → record submission/draw → ELO updates (ranked only)
- Results display → Back to Arena / Home navigation

### Phase 1 — Safety Net (2026-02-14)

**Added**
- Error boundaries at root (`app/error.tsx`), app (`app/(app)/error.tsx`), and athlete profile (`app/(app)/athlete/error.tsx`) — graceful error UI instead of raw Next.js error page
- Custom 404 pages at root and app levels (`not-found.tsx`)
- Suspense fallback skeletons for Dashboard, Arena, and Leaderboard pages — loading placeholders instead of blank screens
- Pre-alpha codebase audit (`research/006-pre-alpha-codebase-audit.md`)

**Fixed**
- Removed unused `opacity` variable in swipe-discovery-client
- Removed unused `Badge` import in challenge-sheet
- Removed unused `gyms` query in leaderboard page (gym stats already computed from athlete FK joins)
- Excluded `outside_assets/` from ESLint to eliminate 30+ irrelevant warnings

### Phase 2 — Tooling & Test Foundation (2026-02-14)

**Added**
- Unit tests for `lib/utils.ts` — 17 tests covering `getInitials`, `computeStats`, `computeWinStreak`, `extractGymName` (23 total tests now)
- Husky pre-commit hook running `tsc --noEmit`, `eslint`, and `vitest run` on every commit

**Changed**
- Pinned `@supabase/ssr` (^0.8.0), `@supabase/supabase-js` (^2.94.1), and `next` (^16.1.6) — removed `"latest"` tags
- Rewrote E2E smoke tests for auth-aware routes (public pages + redirect assertions instead of guarded pages)
- Playwright config: increased webServer timeout, `reuseExistingServer: true`

**Known Issue**
- Playwright browser launch hangs in current environment — E2E tests need `npx playwright install` and may require system dependencies

### Phase 3 — Type Safety & Data Patterns (2026-02-14)

**Added**
- `lib/constants.ts` — centralized `MATCH_TYPE`, `CHALLENGE_STATUS`, `MATCH_OUTCOME`, `ATHLETE_STATUS` constants with TypeScript types
- `types/composites.ts` — shared FK join shapes (`ChallengerJoin`, `OpponentJoin`, `GymJoin`, `MatchJoin`), `ComputedStats`, and `EloStakes` types

**Changed**
- Replaced `as unknown as Array<...>` casts with proper FK join array types in `pending-challenges-content.tsx` and `athlete-profile-content.tsx`
- Moved gym fetch from client-side `useEffect` in `setup-form.tsx` to server-side in `setup/page.tsx` — gyms now passed as prop
- Challenge sheet and challenge response sheet now use shared `EloStakes` type and `MATCH_TYPE` constants instead of local duplicates
- Match card uses `MATCH_OUTCOME` constants for result config
- Guards use `ATHLETE_STATUS.PENDING` instead of string literal

### Step 1: Layout Shell + Layout Migration (004-plan)

**Added**
- `components/layout/app-header.tsx` — sticky header with title, optional back button, icon, and right action slot
- `components/layout/bottom-nav-bar.tsx` — fixed 4-tab bottom nav (Home / Rankings / Arena / Profile) with active state highlighting
- `components/layout/page-container.tsx` — mobile-width content wrapper (`max-w-md mx-auto px-4 pb-20`)
- `components/layout/header-user-button.tsx` — server component showing user avatar with initials, linked to profile
- `components/ui/avatar.tsx` — installed shadcn avatar primitive
- `app/(app)/profile/profile-content.tsx` — extracted async profile content for Suspense boundary

**Changed**
- `app/(app)/layout.tsx` — replaced desktop nav bar, footer, and `max-w-5xl` container with mobile app shell (app-header + page-container + bottom-nav-bar)
- `app/(app)/profile/page.tsx` — wrapped in Suspense boundary to fix Next.js 16 prerender error; uses `requireAthlete()` guard instead of inline auth check
- `lib/guards.ts` — fixed `requireAthlete()` column name from `user_id` to `auth_user_id` to match database schema

**Removed**
- `EnvVarWarning` from app layout (dev bootstrapping artifact)
- `ThemeSwitcher` from app layout footer (will move to profile settings in Step 4)
- Desktop top nav bar with Home/Challenges/Gyms links (replaced by bottom nav)
- Footer section from app layout

### Test Suite Setup

**Added**
- Vitest configured with React Testing Library and jsdom environment
  - `vitest.config.ts` — path aliases, jsdom, setup file
  - `vitest.setup.ts` — jest-dom matchers
  - `components/layout/bottom-nav-bar.test.tsx` — 3 tests (renders tabs, active state, correct routes)
  - `components/layout/page-container.test.tsx` — 3 tests (renders children, constraint classes, custom className)
- Playwright configured for E2E testing
  - `playwright.config.ts` — chromium + mobile-chrome projects, auto-start dev server
  - `e2e/smoke.spec.ts` — 3 tests (layout shell renders, nav links correct, login form renders)
- npm scripts: `test`, `test:watch`, `test:e2e`, `test:e2e:ui`, `typecheck`

### Constitution Update (v1.0.0 → v1.1.0)

**Added**
- Principle VI: Testing Discipline — Vitest for unit/component, Playwright for E2E, build gates
- Component Architecture subsection in Tech Stack — three-tier layer rules (ui/domain/layout)
- "Database schema management" added to Out of Scope (separate backend repo)

**Changed**
- Principle II: Added component layer table and install-on-demand rules for shadcn
- Principle III: Added `requireAthlete()` guard standardization rule
- Tech Stack table: Updated UI Components entry, added test framework rows
