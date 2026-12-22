# Signup G·K: new signup flow behind a flag (mobile)

Status: build-ready spec, written 2026-12-18 from the owner-approved designs (Row G·K and Row G·K·T, approved by Mattie on 2026-12-18).
Platform: `apps/mobile` plus small, additive `jr_be` changes. Web signup is out of scope (the web app is a locked landing page; see section 3).
Design source: `design/native-screens/proposals/2026-12-13-signup/` (BRIEF.md, COPY-DECK.md, boards `P-SU-GK-L-00..10`, `P-SU-GK-D-00..10`, `P-SU-GK-11-Reference`, `P-SU-GKT-00..04`) on the canvas "ELO RATED Native Screens" (https://claude.ai/artifact/PJWm2WeqsG56HS13jHsd5D, page "Dec 13 signup").
Beads: jits_web epic `jits-643p` (S2 `.1`, S3 `.2`, S4 `.3`, S5 `.4`, S6 `.5`, S7 `.6`, S8 `.7`, S9 `.8`, S10 `.9`; deferred crossfade `.10`; deferred default flip and old-flow removal `.11`); jr_be backend `jr_be-zbl4` (S1). Related: jits-rog5.2, jits-r75.12.

Code references were checked against `origin/development` of jits_web (`fd92e687`) and jr_be (`c5f380d`) on 2026-12-18. Option E (unlisted gyms, epic jits-6mk1) is on origin/main and origin/development.

---

## 1. Problem

Today's mobile signup is three disconnected pieces with mismatched counters and dead ends (BRIEF.md problems 1 to 11). The ones this epic fixes:

1. **Sign-in twice.** Production has `mailer_autoconfirm` on, so an email signup already returns a session, yet `app/(auth)/signup.tsx` shows "Account created" (`ConfirmEmailContent`) and sends the athlete back to Sign in to type the password again.
2. **Two counters that disagree.** The signup screen says "Step 1 of 2", then the setup wizard (`app/profile-setup.tsx` + `components/profile-setup/setup-wizard.tsx`) restarts at "1 of 3".
3. **CTA under the keyboard.** No screen pins its primary button; Continue sits near the fold and under the keyboard once typing (and jits-c649: the new-gym option hides under the keyboard).
4. **Weak consent.** One checkbox over a scrolling Terms summary. Legal (jits-rog5.2) wants the injury waiver visible in plain language, two separate unticked boxes, and a record of which version was accepted and when.
5. **No reset password screen.** A recovery link is rewritten to `/login` (`lib/deep-links/system-path.ts`), so a reset link never lets the athlete set a new password (jits-r75.12).
6. **The OS push prompt arrives cold.** `PushRegistrationBootstrap` prompts as soon as the athlete becomes active, with no explanation of why notifications matter (challenges).
7. **Forced dark.** `app/_layout.tsx` forces dark before first paint and Profile's theme row shows "System" while the app is dark (the row defaults `stored` to `"system"` when nothing is saved).

## 2. Goals

1. One continuous flow: Welcome, email and password (email path only), then four counted steps (Agreement, About you, Your game, Where you train), then You're in. One "N of 4" counter.
2. Sign the athlete straight in after Continue whenever the server returns a session.
3. A pinned CTA that rides above the keyboard on every step.
4. A two-box consent with a visible waiver line and a versioned acceptance record (the record half of jits-rog5.2).
5. Push priming before the iOS prompt.
6. A reset password screen (jits-r75.12).
7. Every screen in kit tokens so it renders in both Paddock (light) and Void (dark), with the theme defaulting to the phone's setting and a very light theme switch on Welcome.
8. **A remote flag that switches between the current and the new signup without a new OTA**, so the team launches with the new flow on and can revert in minutes.
9. No silently dead buttons: every control either works or is not shown.

## 3. Non-goals

- **Web signup** (`apps/web` `/signup`, `/eua`): unchanged. The web app is locked behind the landing page. A web port is a follow-up once mobile settles.
- **The rest of jits-rog5.2.** This epic builds the versioned record, its RPC, and the two-box Agreement screen in the new flow. The re-accept gate for existing users, the server gates on go-live, match start and timekeeper join, the old flow's consent screen, and the web paths stay in jits-rog5.2 (see 7.4 for why the server gates must wait).
- **jits-rog5.1** (local age of majority by province): the new flow uses `MIN_AGE` (18, `@jits/shared`), which is already in code. A province rule lands through jits-rog5.1 in the shared validator both flows call.
- **The 240 ms true theme crossfade** (native `react-native-view-shot`): a later TestFlight item, filed as a deferred bead. This epic ships the OTA-safe dip.
- **kg entry.** Weight stays lbs only (see PM6).
- **Edit Profile.** `app/profile-setup.tsx` stays as it is: it is also the Edit Profile screen (`isEditing` when the athlete is active), whatever the flag says.
- **Deleting the old flow.** Old screens stay untouched and reachable while the flag exists. Removal is a later bead once the flag has been on in production for two OTA releases with no revert.

## 4. Decisions

### 4.1 Owner decisions (2026-12-18, final)

| # | Decision |
|---|---|
| O1 | Build Row G·K plus Row G·K·T exactly as drawn: the flow, copy (COPY-DECK G-01 to G-10, reused verbatim by GK), kit tokens, both themes. |
| O2 | The new signup sits behind a flag. Launch with the new signup on, keep the old one available for a safe revert. |
| O3 | Theme default becomes **System** (follow the phone). Existing users keep whatever they have saved, with no migration. |
| O4 | Profile's "System" is renamed **Auto**; order Auto, Light, Dark; lucide `Contrast` icon for Auto; radio semantics. |
| O5 | A very light theme switch on Welcome (GKT-04). |
| O6 | Motion: ship the OTA dip now; the true crossfade is a later TestFlight item. |

### 4.2 PM decisions taken in this spec

The owner delegated these; each is reversible.

| # | Decision | Why |
|---|---|---|
| PM1 | The flag is a new **anon-readable** remote value served by a SECURITY DEFINER RPC `get_public_flags()` over an allowlist of keys in `feature_flags`, with a cached last value and a compiled default (section 6). | `feature_flags` SELECT is authenticated-only and the Welcome screen runs signed out; PostHog remote flags are disabled by policy (specs/posthog-analytics PM9); `app_version_policy` (jr_be `20261210100200`) is the precedent for an anon-readable server value. A revert is a single audited row write, no OTA. |
| PM2 | The **theme changes are not behind the flag**. They ship in the same OTA regardless. | A signup revert should not flip anyone's theme. The Auto rename and the "Profile shows System while dark" fix are bug fixes for every athlete. |
| PM3 | The **reset password screen is not behind the flag**. | Recovery links come from Forgot password, which both flows share; the old flow has no reset screen at all, so this is a fix for both. |
| PM4 | The new flow lives in a new route directory `app/onboarding/` (paths `/onboarding/...`). Old files (`app/(auth)/signup.tsx`, `app/profile-setup.tsx`, `components/profile-setup/setup-wizard.tsx`, `app/invite-setup.tsx`) are not edited. Approved exception (owner decision 2026-12-21, jits-643p.9): the gym Instagram rule (only a gym's managers and platform admins edit an existing gym's handle; a brand-new gym's creator sets it in the New gym sheet) is platform-wide, so it also changes the old wizard and Edit Profile. The old files themselves are not edited: the change is in the shared `lib/profile-setup/gym-instagram.ts`, which both flows read. | Leaves the revert path byte-for-byte what ships today. A real path segment (not a `( )` group) avoids colliding with `/login`, `/signup` and the `(app)` tabs. |
| PM5 | With the flag on, a signed-out launch lands on the **new Welcome** (not Login). Welcome has "Already have an account? Sign in", and its Apple and Google buttons sign existing athletes in too. With the flag off, signed-out launch lands on Login as today. | G-01 is drawn as the front door. An existing athlete is one tap from Sign in, and SSO buttons work for both. |
| PM6 | Weight is **lbs only** in this epic, as drawn on every GK board. The brief's "lbs/kg" toggle is parked as an open question (Q1). | CLAUDE.md: weight is shown in lbs, never kg, and no conversion at write sites. A display-only kg toggle is possible later, but it is a brand-rule change the owner should make on purpose. |
| PM7 | The new flow writes **both** the new versioned acceptance record and the legacy `app-liability-v1` acknowledgement, through one RPC. The old flow keeps writing only the legacy row. | Old builds and the old wizard read `hasAcceptedTos` from `waiver_acknowledgements`, so an athlete who accepted in the new flow and then lands in the old one (revert, or an old build on another phone) is never asked again and is never blocked. |
| PM8 | The step to show is **derived from server state**, never from local memory, by one pure resolver (section 7.2). | A killed app, a flag flip or a second device all resume at the right step. Both flows write the same athlete columns, so either flow can finish a half-done signup. |
| PM9 | A flag **off** always wins (kill switch). A flag **on** does not pull an athlete out of an old-flow signup already in progress (latch, section 6.4). | A revert must take effect for everyone at once; an unrelated flip to on must not jump someone mid-wizard into a different layout. |
| PM10 | Push: the new flow holds push from the moment the athlete accepts the Agreement, using the existing deferral (`deferPushUntilFirstMatch` in `lib/invites/pending-invite.ts`). "Turn on notifications" on You're in releases it (`releasePushDeferral`), which lets `PushRegistrationBootstrap` show the OS prompt. "Not now" keeps the hold, so the prompt comes after the first match exit, or when the deferral's 4-day cap passes (`PUSH_DEFERRAL_MAX_MS`). Finish on Where you train re-arms the hold just before the activating write (a hold from another device or past the cap is set again), so the 4-day cap restarts at Finish and the OS prompt never lands over You're in. | Reuses tested machinery (the invite path already defers push); no new bootstrap logic. The G-08 note "ask again at the first challenge" is approximated by the first match exit (Q3). |
| PM11 | "Got a challenge code?" is **not** on the new Welcome (it is not drawn there). Code entry stays reachable from Login (`app/(auth)/invite-code.tsx`). Universal-link invites are unaffected. | Matches the board; the link also renders regardless of `invites_enabled` today (known issue). Q4 asks the owner to confirm. |
| PM12 | New kit primitives are **mobile only** for now. Their design-system cards say so. | The web elo-system parity rule is real, but web signup is out of scope and the web app is locked; building unused web twins is waste. A web port adds them. |
| PM13 | Analytics: a small set of new events plus one source value (section 10). No PII, no new identify calls. | PostHog is already live with typed events; the funnel only needs step views, the consent tick, activation, the priming choice and which flow the flag chose. |
| PM14 | The email-and-password screen (not drawn in Row G·K; implied by "Continue with email") follows the Row C board `P-SU-C-02-Email` copy: title "Your email and a password", Email, Password with "At least 8 characters.", pinned Continue; one password field (no confirm field) with a Show toggle like G-10. | One field with Show is the modern pattern and matches the reset screen. The design gap is noted for a GK board in the release canvas pass. |
| PM15 | Step 1 (Agreement) has no back chevron and shows a quiet "Sign out" text link instead (not drawn on GK-02). | The account already exists at step 1, so Back to Welcome would strand a signed-in athlete; without an exit the screen is a trap. Small enough to add to the GK board in the release canvas pass. |

## 5. The flow, screen by screen

Copy is COPY-DECK.md G-01 to G-10 verbatim (GK reuses G copy), with one exception: Welcome's layout W10 drops the three G-01 feature sub-lines (the titles stay verbatim). Layout, tokens and states are the GK boards (`P-SU-GK-L-*` light, `P-SU-GK-D-*` dark; `P-SU-GK-11-Reference` lists the kit changes). All screens: page `void`, plate groups with `hairline`, selected = `plate-bright` + `hairline-strong` + `ink` check (never red), errors in `negative`, `signal-red` only on the one CTA and the step pips, disabled CTA at opacity 0.5, DM Sans 700 30/36 titles, mono for numbers, square avatars, radius 2/3/4. Every step has the pinned CTA bar and keyboard avoidance on iOS and Android.

| # | Screen | Route | Board | Notes |
|---|---|---|---|---|
| W | Welcome | `/onboarding/welcome` | GK-00, GKT-00..03; layout W10 "One line" (P-SU-GKWS-W10-L/-D, owner pick 2026-12-21) | Body: the appearance switch alone at the right of the top row, then the Wordmark hero (Bebas 72, Dynamic Type capped at 1x), "What's your number?" 7pt under it and the lead, centred between two flex spacers (14pt minimum each). The three feature titles ("A rating that's earned", "Every match on video", "Highlight reels"; their sub-lines are dropped) sit at the top of the pinned bar as a quiet row of three (18pt lucide icon over each title, Inter small, `ink-2`, capped at 1.3x, static notes, not buttons), before the Apple button. With a pending invite the wordmark drops to the smaller size (Bebas 48, still capped at 1x), the banner sits under it, the title 17.5pt under the banner, so the invite Welcome fits a 667pt iPhone SE at the default text size, and the feature row is left out (the bar stays short, as the old body dropped its feature rows). Past a 1.4x system text scale (iOS accessibility sizes, Android 1.5x and up) the row moves from the bar to the end of the scrolling body, so the bar keeps its pre-W10 height on a 667pt iPhone SE. No text on Welcome shrinks to fit (jits-643p.22). Then Continue with Apple (iOS, when `APPLE_SIGN_IN_ENABLED`), Continue with Google, Continue with email, "Already have an account? Sign in" (to `/login`). Theme switch top right (GKT-04, section 8.3). Apple and Google run the existing `AuthProvider` SSO calls; on success the resolver takes over. |
| E | Email and password | `/onboarding/email` | Row C `P-SU-C-02` (PM14) | Email, Password + Show, "At least 8 characters.", pinned Continue. Calls `signUp`. Session returned: go straight to the resolver (no "Account created"). No session (confirmation on, a non-prod project): show the existing confirm-email content as the fallback. "User already registered": inline `negative` error with a "Sign in instead" link to `/login` prefilled with the email. |
| 1 | Agreement, 1 of 4 | `/onboarding/agreement` | GK-02, GK-03 | "One quick agreement"; the waiver plate with the verbatim line ending in a "Section 5." link (`legalHref("terms", lang, 5)`); two unticked boxes; "We save the version you accept and the time."; "Agree and continue". Tapping with a box unticked: the group error line "Tick both boxes to continue" in `negative`, announced as an alert, focus moves to the first unticked box. On accept: `record_legal_acceptance` (section 7.3), then set the push hold (PM10). Required consent boxes use an `ink-3` edge (decision D-ink3, section 9). Back from About you (S10 QA fix): when an acceptance for the current versions is already on file, both boxes start ticked and Agree goes straight on to the resolver without calling the record RPC again (it is idempotent anyway), setting the hold or sending `signup_consent_accepted` again; unticking still shows the error; swipe back and Android back stay blocked. |
| 2 | About you, 2 of 4 | `/onboarding/about` | GK-04 (Google), GK-05 (Apple, email) | First name, Last name, Date of birth (existing `date-of-birth-picker`), "You must be at least 18 to compete." (shared `isAtLeastMinAge`). Google: photo preset from the account (`profile_photo_url`, filled by jr_be-y19i) with "Change photo" and "Remove" (Remove is final). Apple and email: initials avatar, "Add photo", "Optional. Athletes see it in the Arena and on rankings." Photo pick and upload reuse `lib/profile/profile-photo-pick.ts`, `use-profile-photo-upload.ts` and `uploadProfilePhoto` / `removeProfilePhoto` (`@jits/shared`). Saves first_name, last_name, display_name (as today's wizard derives it), date_of_birth. Date sheet, iOS (jits-643p.19 redesign, replacing the settle waits of jits-643p.12 and .16): what you see is what you save. The spinner reports a date only when a wheel comes to rest, and JS cannot read a wheel that is still turning, so the sheet does not guess: above the wheels it shows the newest reported date as large mono text in the phone's locale ("March 14, 1994"; VoiceOver reads each new date once), and Done is never grey and never waits: it commits exactly the label's date and closes at once. Done tapped while a wheel still coasts saves the label's date. Until the wheels report a date, a first open (or a stored under-18 date, which opens clamped to the cutoff) reads "Select date" and Done saves nothing; a later open shows the held date and Done keeps it. The picker is always fed the date the sheet opened with, never its own reports. Android keeps the system dialog. |
| 3 | Your game, 3 of 4 | `/onboarding/game` | GK-06 | Gender segmented control (Male, Female), "Used for competition brackets."; Weight in lbs (50 to 400, existing validator), "Used for weight class matching."; "Instagram (optional)" (existing `instagram-field`). No autofocus. Saves gender, current_weight, instagram_handle. Continue (S10 QA fix; owner decision 2026-12-18 for gender): Continue is never disabled (except while saving). While the gender is missing, the weight is missing or out of range, or the Instagram handle is invalid, it looks dimmed (opacity 0.5) and a tap saves nothing and shows every applicable error at once: "Pick one to continue" under the Gender group (alert line, negative segment edges) and the inline range error under Weight (the Instagram error already shows while typing). Every tap moves focus to the first invalid control in screen order: Gender (the keyboard is dismissed and screen reader focus moves to the first segment, whose label carries the error, "Male, Pick one to continue", with the hint "Required", so it is heard with VoiceOver hints off and the line itself is not announced again, as on Agreement), else Weight, else Instagram (keyboard focus). The gender error clears once a gender is picked. The range check runs on the unrounded lbs value (50 to 400). |
| 4 | Where you train, 4 of 4 | `/onboarding/train` | GK-07 | "Where do you train?"; location first ("Use my location", "From your location"), City (existing `city-autocomplete` / `signup-location`), Home gym via the existing `gym-picker` and `new-gym-sheet` (Option E unlisted gyms, `setMyHomeGym`), "Free agent (no gym)", "Add a gym that isn't listed", keep the Gym Instagram field for existing gyms, editable only by that gym's managers and platform admins (owner decision 2026-12-21, "Let not allow the first-member to set it. Unless that member is adding it as a brandnew gym. After that only managers of the gym or admin/founder on the platform."): a plain member sees a stored handle read-only ("Already set for your gym. Only a gym manager can change it.") and no field when the gym has none, and never writes it; the creator of a brand-new gym still sets its handle in the New gym sheet. The same rule applies to the old wizard and Edit Profile (an approved PM4 exception) and is enforced by jr_be `set_gym_instagram_handle`. A typed handle the server did not store is said, never dropped silently (jits-643p.21, here and in the old wizard, invite setup and Edit Profile): a New gym draft that joins someone else's unlisted gym shows `You joined {name}.` with the description `Gym Instagram not saved. Only a gym manager can set it.`; an `applied: false` reply shows `Gym Instagram not saved` / `Only a gym manager can set it.` (plus ` Your gym is tagged as @{handle}.` when the gym has one), and in Edit Profile `Profile updated successfully` with the description `Gym Instagram not saved. Only a gym manager can set it.` (plus the same tagged line). These are GS-28 to GS-30 in `specs/gym-signup-private-gyms/spec.md` 9.1, which also records the two cases the client cannot detect (a joiner typing the gym's existing handle still sees not saved, which is still true; a creator's retry with a different handle keeps the first one, by coalesce, and shows nothing). "Finish" saves the gym or free agent, which activates the athlete (activation trigger). City (S10 QA fix): a gym chosen while City is still empty fills City from the gym's city, whether it is a listed gym (from Search gyms, or a listed match the New gym sheet offers) or an unlisted gym added through "Add a gym that isn't listed"; a City the athlete already typed or picked is never overwritten by a gym's city; when a gym choice or Free agent is made and City is still empty, "Add your city to finish." shows under City, so Finish is never off without a reason. |
| D | You're in | `/onboarding/done` | GK-08 | "Your starting number" 1500 at display-96 mono, "You're in, {first name}.", the body line, the push-priming card ("Get told when someone challenges you", body, "Turn on notifications" / "Not now"). Turn on: release the push hold (OS prompt follows). Not now: keep the hold. Both then go Home (or to `/invite/claim` when an invite is pending, section 5.2). Shown only straight after activation in the same session; an already-active athlete never sees it again. |

### 5.1 Pinned CTA and counter

One step bar per counted step: back chevron (to the previous step; hidden on step 1, because the account already exists and going back to Welcome would strand a signed-in user; step 1 offers "Sign out" as a quiet text link instead), the four pips, and the "N of 4" label. The CTA bar sits above the keyboard (keyboard-aware, respects the home indicator inset) and never hides a field: the scroll view pads its bottom by the bar's height.

### 5.2 Invite path (G-09)

When a pending invite exists (`usePendingInvite`), the same screens run with these differences:

- Welcome, email and every counted step show the invite banner (existing `InviteBanner` pattern): "Your training partner challenged you. Create your account to accept." with the inviter's name where the invite payload has it.
- Where you train: "If you pick a gym, your city comes from it."; "Join {inviter} at {gym}" is preselected (existing `useInviteHomeGym` / `get_my_inviter_gym`), with "Free agent (no gym)" and "Pick a different gym".
- Invite attribution is recorded as `app/invite-setup.tsx` does (`useInviteAttribution`), once per flow, and only after the legal acceptance is recorded (S10 QA fix): it starts on the first step after Agreement that passes its guard (About you, Your game, Where you train or You're in), never on Welcome, Email or Agreement. The 10 s attribution cap on Where you train counts from that start (the flow being ready), not from the screen's first frame.
- The claim (`/invite/claim`) runs only after the Turn on / Not now choice on You're in (checked in S10: `usePushPriming.choose` routes there after the choice; nothing else in the flow opens it).
- The invite is kept through signup; after You're in the athlete goes to `/invite/claim` (existing claim screen), not Home.
- The invite path's push deferral is the same hold (PM10), so nothing changes for invitees who tap Not now.

### 5.3 Reset password (G-10, not flagged)

New root route `app/reset-password.tsx`: "Choose a new password", "For {email}", New password + Show, "At least 8 characters", "Save password". On success: toast "Password updated", the athlete is signed in and goes Home (or the resolver, if still pending). Recovery link handling: `lib/deep-links/system-path.ts` rewrites `reset-password` to `/reset-password` instead of `/login`, keeping the token fragment or query; the screen exchanges it for a session (`supabase.auth.exchangeCodeForSession` for PKCE codes, or `setSession` from the fragment tokens, whichever the current `resetPasswordForEmail` redirect produces; the builder confirms on a real link), then `supabase.auth.updateUser({ password })`. An expired or used link shows an inline error with "Send a new link" (to `/forgot-password`).

**A dead link opened while another account is signed in (decision, S10 QA, RP-07):** the expired or used link error carries no account, so the app cannot tell whether the dead link was for the signed-in athlete (B) or someone else (A). B therefore stays signed in: the expired state shows with the back label "Back to Home" (Back goes Home as B), and B is signed out only when they tap "Send a new link" (the recovery sign-out keeps the reset screen in charge of navigation, then Forgot password opens). A valid link for A still signs B out under the screen (RP-06).

This closes jits-r75.12's in-app half; the Apple Private Relay sender work stays an ops item.

## 6. The flag

### 6.1 Mechanism

- **Server (jr_be, additive):** a row in the existing `feature_flags` table, key `signup_gk`, seeded `enabled = false`. A new function `public.get_public_flags()` returns `jsonb` of `{key: enabled}` for an allowlist hard-coded in the function body (initially only `signup_gk`), `SECURITY DEFINER`, `STABLE`, `SET search_path = ''`, `GRANT EXECUTE` to `anon` and `authenticated`. Table RLS is not widened. Writes go through the existing audited `admin_set_feature_flag`.
- **Client:** `apps/mobile/lib/onboarding/signup-flow-flag.ts` resolves the flag in this order:
  1. `EXPO_PUBLIC_SIGNUP_GK` (`parseBooleanOverride`, as `APPLE_SIGN_IN_ENABLED` does in `lib/env.ts`): a build or QA override.
  2. The remote value, fetched once at launch and again whenever the Welcome screen or the resolver mounts, with a 2.5 s timeout.
  3. The last remote value cached in AsyncStorage (`elorated.signup-gk.flag.v1`).
  4. The compiled default `SIGNUP_GK_DEFAULT` in `lib/env.ts`: `false` in the first OTA.
  A fetch error or timeout falls through to the cache, then the default (fail safe to the old flow until the team flips the default). A definitive server answer fails closed and is cached: a backend without the RPC (`RPC_MISSING`) or a reply without the `signup_gk` key reads as off. Only an unknown answer (network error, timeout, unexpected reply) falls through to the cache.
  **Launch latency (review fix, 2026-12-18):** on a signed-out or pending launch, when the cache already reads off (and no env override is set), the app routes to the old flow at once and refreshes the remote value in the background; that refresh rewrites the cache for the next launch but does not change the current run's flow. The launch waits (up to 2.5 s) only when the cache reads on or is empty, so a revert to off is always seen before routing ("off always wins"). The cost: a flip from off to on reaches an app with a cached off one launch later (or sooner, at the next Welcome or resolver mount).
- **Where it is read:** `app/index.tsx` (signed-out landing and pending-athlete routing), `lib/invites/launch-route.ts` (`inviteLaunchRoute` gains a `flow` input), and Login's "Register" link. Nothing else branches on it.

### 6.2 Routing switch

| State | Flag off (today) | Flag on |
|---|---|---|
| Signed out, no invite | `/login` | `/onboarding/welcome` |
| Signed out, pending invite | `/signup` | `/onboarding/welcome` (invite banner) |
| Signed in, athlete missing or pending, no invite | `/profile-setup` | `/onboarding` (resolver) |
| Signed in, pending, pending invite | `/invite-setup` | `/onboarding` (resolver, invite variant) |
| Signed in, active, pending invite | `/invite/claim` | `/invite/claim` (unchanged) |
| Signed in, active | `/(app)/(home)` | `/(app)/(home)` |
| Login "Register" | `/signup` | `/onboarding/welcome` |
| Edit Profile | `/profile-setup` | `/profile-setup` (unchanged) |
| Signed out from inside the app (Profile or Settings sign-out, account deletion, an expired session) | `/login`, exactly as before this epic (PM4), also with a pending invite in storage, with no wait | `/onboarding/welcome` directly, never `/` (owner decision, S10 QA: Welcome is the signed-out front door; jits-643p.17) |
| Forgot password back with no history | `/login` | `/onboarding/welcome` |
| Invite claim "Not you?" (signs out, keeps the pending invite) | exactly as before this epic (PM4): `await signOut(); router.replace("/")`, and the resulting landing depends on the existing guards, as it did before signup G·K | `/onboarding/welcome` (invite banner) |

The in-app signed-out rows are decided by `signedOutHref()` (`lib/onboarding/signup-flow-flag.ts`), which never waits on the network: `/onboarding/welcome` only when the flag is known on (`EXPO_PUBLIC_SIGNUP_GK` true; else this run's resolution says on; else, with no resolution this run, the cache says on), and `/login` in every other case (off, unknown, an empty or slow cache, an override of false). An active athlete's launch never resolves the flag, so for them the cache decides. The root layout primes that cache at app start (`primeSignupFlagCache()`, one fire-and-forget AsyncStorage read, never awaited, so launch is never delayed; skipped under an override). Once the prime has settled, `knownSignedOutHref()` answers from it synchronously and a sign-out does no storage read; before it settles (a sign-out in the first moments of a run), one cache read capped at 500 ms decides, as before. The primed value never overrides the override or this run's resolution: it only answers when neither exists. Forgot password computes its back target on mount and uses `/login` until then. The invite claim's "Not you?" decides before it signs out, synchronously, the way `useRequireAthlete` splits the known and unknown cases: it calls `knownSignedOutHref()`, and only when that returns Welcome (the flag known on) does it sign out and land on Welcome keeping the pending invite, through the signed-out landing latch. In every other case (known off, or unknown because there is no override, no resolution this run and the app-start prime has not settled) it runs exactly the code it ran before this epic, `await signOut(); router.replace("/")`, with no extra await and no cache read, and the resulting landing depends on the existing guards, as it did before signup G·K (review S1 of jits-643p.17). This row makes no promise about where that ends. With the flag known on none of these rows ever uses `/`: from inside `(app)` expo-router resolves `/` to the Home tab (`app/(app)/(tabs)/(home)/index.tsx`), not the launch gate, so a sign-out there stuck on an empty Home (jits-643p.17). A pushed screen (Settings, Delete account, the claim) and the tab guard beneath it both replace to Welcome for one sign-out; `lib/auth/signed-out-landing.ts` runs only the first of those Welcome replaces, so Welcome mounts once, and `onboarding_step_viewed` is not tracked again for a Welcome that replaces a Welcome within 2 s. Welcome's own guard sends a legacy flow to the old signup, as the gate would.

Accepted rollback behaviour: after a revert (6.3), an app whose cache still reads on (it has not reached the server since) can send one in-app sign-out to Welcome (`/onboarding/welcome`) instead of straight to `/login`. That is self-healing: Welcome's guard refreshes the flag (a cached on waits for the remote, up to the cap), reads off, redirects the legacy result to `legacySignupRoute` (Login, or `/signup` with a pending invite) and rewrites the cache to off and this run's resolution to off, so every later sign-out lands on `/login`. The cost is that one sign-out shows Welcome's loading state while it refreshes (up to the 2.5 s fetch cap) before Login. If the server cannot be reached either, Welcome falls back to the cached on and stays: that is the offline gap of 6.3 step 3, not a new one, and it closes on the next successful fetch.

`/onboarding` (`app/onboarding/index.tsx`) is the resolver screen: it loads state, calls the pure resolver and `router.replace`s to the step. Each step screen also runs the resolver on mount and redirects if it is not the right step (so a deep link or a stale back stack cannot skip Agreement).

### 6.3 Revert procedure (no OTA)

1. An admin runs `admin_set_feature_flag('signup_gk', false)` (or the admin MCP tool), which is audited.
2. Effect: every app that launches, or opens Welcome or the resolver, after that reads off and shows the old flow. An app already on a new-flow screen finishes its current screen, and the next resolver mount sends it to the old wizard (flag off wins, PM9), which finds the saved fields prefilled and the Agreement already accepted (PM7).
3. Offline or timed-out apps use their cached value: an app that cached `true` keeps the new flow until it next reaches the server. This is the one gap; it closes on the next successful fetch.
4. If the compiled default has already been flipped to `true` in a later OTA (6.5), a first launch that never reaches the server would still show the new flow. The revert for that case is the DB flag (which wins as soon as it is read) plus, only if needed, an OTA restoring the default.

### 6.4 Latch for mid-flow flips

`elorated.signup-flow.latch.v1` in AsyncStorage stores `{ flow: "legacy" | "gk", authUserId, at }` when a signup attempt starts (Welcome or Login Register tapped, or the resolver first routes a pending athlete), and is cleared on activation or sign-out.

- Flag off: always legacy (kill switch), whatever the latch says.
- Flag on, latch says legacy for this auth user: stay legacy until activation (do not switch an athlete mid-wizard).
- Flag on, no latch or latch gk: new flow.

### 6.5 Default and launch sequence

1. Backend first: S1 migration applied to prod with `signup_gk = false`. Old builds and the current app ignore it.
2. OTA 1 carries the new flow with `SIGNUP_GK_DEFAULT = false`, the theme changes and the reset screen. Production behaviour is unchanged except theme and reset.
3. QA on device with `EXPO_PUBLIC_SIGNUP_GK=true` in a dev or preview build BEFORE the prod row goes on. There is no staging environment: the build points either at production (override on that one build only, every throwaway account retired afterwards, nothing left in prod) or at the local stack; that choice is the owner's (runbook section 8). Then flip the prod row on for a short device check (the team's own phones), then leave it on: that is the launch.
4. After two OTAs with no revert: OTA N flips `SIGNUP_GK_DEFAULT = true` (so a first launch offline still gets the new flow), and a cleanup bead removes the old screens and the flag.

### 6.6 Compatibility matrix

"Old build" = any installed build whose bundle predates this epic (runtime 1.1, any OTA before OTA 1). "New build" = a bundle with this epic.

| | Flag off | Flag on |
|---|---|---|
| **Old build** | Old flow, as today. | Old flow, as today (old bundles never read `get_public_flags`). |
| **New build** | Old flow; theme default System and Auto rename apply; reset screen works. | New flow. |

Cross cases, all safe because both flows write the same `athletes` columns and the same activation trigger fires:

| Case | Result |
|---|---|
| New flow accepted Agreement, then old flow (revert, or old build on another phone) | The legacy `app-liability-v1` ack exists (PM7), so the old wizard skips its ToS step and prefills saved fields. |
| Old flow accepted ToS, then new flow (flag flipped on after an abandoned old signup, no latch on this device) | No versioned record, so the resolver shows Agreement once; then it resumes at the first missing field. |
| Pending athlete with every field but no gym | Either flow finishes at its gym step. |
| An old-flow write activates the athlete | The new resolver sees `active` and routes Home (no You're in screen; the hold is never set, so push behaves as today). |
| New-flow athlete on an old build | Fine: old builds see an active athlete and go Home. |
| jr_be RPCs called by an old build | None are: old bundles never call the new RPCs. The new RPCs are additive; no existing function changes signature. |
| Invite deep link, flag on or off | The pending invite is stored by the existing capture code regardless; only the signup route chosen differs (table 6.2). Claim is unchanged. |
| Reset password link | Same screen in both flag states (PM3). Old builds keep rewriting it to `/login` as today. |

## 7. Data model and backend (jr_be, all additive)

### 7.1 Unchanged

`athletes` columns, `handle_new_user` (pending row at auth signup, SSO photo via jr_be-y19i), `handle_athlete_activation`, `guard_athlete_columns`, `set_my_home_gym`, `get_my_inviter_gym`, invite claim RPCs, `waivers` / `waiver_acknowledgements` shape and policies.

### 7.2 Step resolver (client, pure)

`apps/mobile/lib/onboarding/resolve-step.ts`, `resolveOnboardingStep(state) -> step`, where state is `{ signedIn, athlete (row or null), hasCurrentAcceptance, hasLegacyAck, justActivated }`:

1. Not signed in: `welcome`.
2. Athlete row missing: retry the load once (the trigger may lag the session by a moment), then `agreement`. The server creates the missing row inside `record_legal_acceptance` when Agreement records; the client never inserts one (athletes has no client INSERT policy). Agreement always calls the RPC, whatever the guard found, then refreshes the athlete when the guard had no row. A `no_athlete` refusal then means server-side creation failed (for example a deleted or dead session) and is terminal: it shows "We couldn’t set up your profile. Sign out and sign in again." inline, with the StepBar's quiet Sign out link still visible and working.
3. Athlete active: `done` if `justActivated` in this session, else `home` (or `invite-claim` when an invite is pending).
4. No current-version acceptance: `agreement`.
5. Missing first_name, last_name or date_of_birth: `about`.
6. Missing gender or current_weight: `game`.
7. Otherwise: `train`.

Fully unit-tested, including the cross cases in 6.6.

### 7.3 Versioned acceptance (S1)

New migration in jr_be (timestamp after the latest on development):

- `public.legal_document_versions (document text, version text, effective_date date, is_current boolean, created_at)`, primary key `(document, version)`, `document IN ('terms', 'privacy')`. Seeded with the bundled versions: `terms` = `TERMS_EN.version` (`9d3bb596e3e5` today, read from `packages/shared/src/legal/documents.generated.ts`) and the matching privacy version, both `is_current`. RLS on, SELECT for anon and authenticated (versions are public), no client writes. Releasing new legal text later adds a row (admin or migration); the RPC accepts any listed version, so older bundles still record what they showed.
- `public.legal_acceptances (id uuid, athlete_id uuid FK athletes ON DELETE CASCADE, terms_version text, privacy_version text, accepted_terms boolean, accepted_injury_waiver boolean, accepted_at timestamptz default now(), platform text CHECK in ('ios','android','web'), app_version text, flow text CHECK in ('signup_gk','legacy','reaccept'))`, unique `(athlete_id, terms_version, privacy_version)`. RLS: SELECT own rows only; no client INSERT/UPDATE/DELETE (the RPC writes). Account deletion and anonymisation follow the athlete row (cascade); check the existing anonymise path keeps or drops these rows consistently with `waiver_acknowledgements` and note it in the migration header.
- `public.record_legal_acceptance(p_terms_version text, p_privacy_version text, p_accepted_terms boolean, p_accepted_injury_waiver boolean, p_platform text, p_app_version text, p_flow text) RETURNS jsonb`, SECURITY DEFINER, `SET search_path = ''`, authenticated only. Creates a missing athletes row for a live (not soft-deleted) auth user exactly as handle_new_user does (ON CONFLICT (auth_user_id) DO NOTHING); rejects with no_athlete only when no row exists and none could be created; either box false; an unknown version pair. Inserts the acceptance idempotently (`ON CONFLICT DO NOTHING`) **and** the legacy `app-liability-v1` acknowledgement with `session_id IS NULL` if none exists (check-then-insert inside the function, since NULLs are distinct in the unique key). Returns `{ accepted_at, terms_version, privacy_version, already_recorded, legacy_ack_written }`. Every UPDATE/DELETE carries a WHERE (pg-safeupdate).
- `public.get_my_legal_acceptance() RETURNS jsonb`: the caller's latest acceptance and whether it matches the current versions. The resolver uses it.
- `public.get_public_flags()` (6.1) and the `signup_gk` seed row.
- pgTAP: anon can call `get_public_flags` and sees only allowlisted keys; anon cannot select `feature_flags`; record RPC rejects unticked boxes, unknown versions, anon; idempotent on repeat; writes the legacy ack exactly once even when one already exists; RLS on `legal_acceptances` (own rows only, no direct writes); safeupdate guard passes.

After S1 merges, jits_web regenerates `packages/shared/src/types/database.ts` (`npm run db:types`) and adds typed wrappers in a new `packages/shared/src/api/onboarding.ts` (`getPublicFlags`, `recordLegalAcceptance`, `getMyLegalAcceptance`), exported through the package export map.

### 7.4 What must wait (rog5.2 boundary)

The server gates in jits-rog5.2 (go-live, match start, timekeeper join requiring a current-version acceptance) **must not ship** until every live path writes `legal_acceptances`: the old wizard, `invite-setup`, web `/signup` and `/eua`, and old builds still in the field (they never will). Shipping them early would block every athlete who signed up through the old flow or an old build. rog5.2 must therefore add its re-accept gate (an in-app Agreement for athletes without a current record) before or with the server gates. The epic carries a `related` link to jits-rog5.2; the coordinator should add this constraint to jits-rog5.2's notes (this PM did not edit that bead).

## 8. Theme

### 8.1 Default System and restore before first paint

- Replace the module-scope `colorScheme.set("dark")` in `app/_layout.tsx` with a restore that runs before the first themed paint: read `elo-rated-theme-preference` while the native splash is still up (fonts are loading then anyway), apply it with `colorScheme.set(pref)`, defaulting to `"system"` when nothing is stored. Bound the read with a 400 ms timeout (the splash variant's budget) that falls back to `"system"`. The `ThemeProvider`'s `requestAnimationFrame(() => restore())` becomes a no-op re-sync.
- Existing users: a stored `light`, `dark` or `system` is honoured as is (no migration). Users with nothing stored now follow the phone; this is the acknowledged consequence of O3.
- The native splash and the JS splash reveal overlays stay dark (they are brand moments and native config); under a light phone the reveal hands over to a light app. `ForceDarkTheme` video subtrees are unchanged.
- `keyboardAppearance` follows the app theme on every text input the flow and the reset screen use (`"dark"` in Void, `"light"` in Paddock), set in the shared input components.

### 8.2 Profile row: Auto, Light, Dark

`components/profile/account-section.tsx` `THEME_OPTIONS` becomes Auto (`Contrast`), Light (`Sun`), Dark (`Moon`), in that order, labels "Auto", "Light", "Dark". The row reads the current preference from the theme provider (one source of truth) instead of defaulting `stored` to `"system"`; the container is `accessibilityRole="radiogroup"` and each option `radio` with `accessibilityState={{ checked }}`. The stored value for Auto stays `"system"` (no key change).

### 8.3 Theme switch on Welcome (GKT-04)

A `ThemeSwitch` component: three 44x32 pt segments, hitSlop 6 top and bottom, lucide `Contrast` / `Sun` / `Moon` at 16 pt; selected = `plate-bright` fill, `ink` glyph, 1 pt `ink-2` edge; pressed = `plate-bright`, no edge. Container `radiogroup` labelled "Appearance"; segments `radio` with `checked`, labels "Auto appearance, matches your phone", "Light appearance", "Dark appearance". It writes the same preference through `useThemePreference().setPreference`, plays the select haptic, and is shown on Welcome only.

### 8.4 Motion: the dip

Changing the theme fades a full-screen overlay in the old theme's `void` to opaque over `duration.instant`, swaps the scheme, then fades it out over `duration.instant`, on the UI thread (Reanimated). Under Reduce Motion the swap is an instant cut. One row "Theme switch" is added to the DESIGN.md Motion registry (Reactive, the values above). The 240 ms true crossfade is the deferred TestFlight bead.

## 9. Kit and design-system work

New mobile primitives (PM12), each with tests and an under-80-line target:

| Component | Path | Used by |
|---|---|---|
| InsetFormGroup (plate group with hairline rows, label column) | `components/ui/elo-system/inset-form-group.tsx` | About, Game, Train, Email, Reset |
| SegmentedControl (2 to 3 options, selection rules of decision 14) | `components/ui/elo-system/segmented-control.tsx` | Game (gender) |
| PinnedCtaBar (keyboard-aware, safe-area aware) | `components/ui/elo-system/pinned-cta-bar.tsx` | every step, Email, Reset |
| StepBar (back chevron, four pips, "N of 4") | `components/ui/elo-system/step-bar.tsx` | steps 1 to 4 |
| GroupErrorLine (`negative`, alert role) | `components/ui/elo-system/group-error-line.tsx` | Agreement, forms |
| ConsentBlock (waiver plate, two boxes with `ink-3` edge, version line) | `components/onboarding/consent-block.tsx` | Agreement |
| PushPrimingCard | `components/onboarding/push-priming-card.tsx` | You're in |
| SquareAvatar112 with photo source line | `components/onboarding/photo-avatar.tsx` | About |
| ThemeSwitch | `components/ui/elo-system/theme-switch.tsx` | Welcome (built in S3 with the theme code) |

Design-system mirror (`design/system/project/`), updated in the same slice as the primitives: a card folder per pattern above (static HTML twin + README, both themes), `README.md` Component cards table and Decisions (new: "Default theme (Decided 2026-12-18): System, follow the phone; stored choices kept"; "Required consent checkbox edge (Decided 2026-12-18): `ink-3`, because `hairline-strong` is 2.23:1, below the 3:1 non-text minimum"), `Motion.md` and root `DESIGN.md` (the Theme switch row), and `Components.md`. Republishing the Design System artifact (https://claude.ai/artifact/NkvxzxKo3R7acP5j6aRTTe) is a release step for the coordinator after review, never from a builder.

## 10. Analytics (PostHog, typed in `packages/shared/src/analytics/events.ts`)

All new events are added to `AnalyticsEventMap` and the allowlist object in the same file. No names, emails or free text.

| Event | Props | When |
|---|---|---|
| `signup_flow_resolved` | `{ flow: "legacy" \| "gk", source: "override" \| "remote" \| "cache" \| "default" \| "latch" }` | Once per launch when the flag is resolved for a signed-out or pending user. Lets the team see the flag reach the field. `source` is the flag's source, or `"latch"` when the latch decided against the flag (flag on, an old-flow signup kept on the old flow, section 6.4; S10 QA fix). Type: `SignupFlowSource`. |
| `onboarding_step_viewed` | `{ step: "welcome" \| "email" \| "agreement" \| "about" \| "game" \| "train" \| "done", step_index: number, has_invite: boolean }` | Each new-flow screen mount (counted steps use 1 to 4; welcome, email and done use 0). |
| `signup_consent_accepted` | `{ error_shown: boolean }` | Agreement accepted (whether the unticked error was seen first). Sent as soon as the record RPC succeeds, before the auth refresh and the push hold, so nothing after the saved consent can lose it (jits-643p.24). The push hold write is best effort and bounded (`settleWithin`); Train re-arms it before activation. |
| `onboarding_step_completed` | `{ step: "about" \| "game" \| "train", step_index: number }` | A saving step's write succeeded and the athlete moves on: About you and Your game when `useStepSave(step)` resolves true, Where you train when Finish verified activation (next to `athlete_activated`). `step_index` uses the same 2 to 4 as `onboarding_step_viewed`. Types: `OnboardingSaveStep` (jits-643p.24). |
| `onboarding_step_error` | `{ step: "about" \| "game" \| "train", kind: "validation" \| "network" \| "server" \| "activation" }` | One per failed save (or refused Continue tap on Your game, which is dimmed but tappable). `validation`: the input was refused (a client check, a gym refusal code, a SQLSTATE 22 or 23 such as the handle CHECK); `network`: the call threw or PostgREST reported no SQLSTATE; `server`: any other refusal; `activation` (train only): every write succeeded but the row is still pending. Never a field value, the copy shown, an error code or the server message. Mapping in `apps/mobile/lib/onboarding/step-analytics.ts`. Type: `OnboardingStepErrorKind` (jits-643p.24). |
| `push_priming_choice` | `{ choice: "turn_on" \| "not_now" }` | You're in. The OS result stays `push_permission_result`. |
| `theme_changed` | `{ preference: "system" \| "light" \| "dark", surface: "welcome" \| "profile" }` | Theme switch or Profile row, once the choice is saved, on a real change only (a repeat of the current value, a quick double tap included, sends nothing). |

Changes to existing events: `athlete_activated.source` gains `"onboarding"`; `signed_in.surface` gains `"welcome"`; `signup_submitted` is also sent from the new Email screen. Screen tracking from `useSegments()` picks up `/onboarding/*` automatically.

**Flow attribution (jits-643p.24).** Every event can be split by flow:

- **Super-property `signup_flow` (`"gk"` or `"legacy"`).** Registered by `decideSignupFlow` (`apps/mobile/lib/onboarding/signup-flow.ts`) with the final flow, after the latch, on every decision for a signed-out or pending person (never for an active athlete). So a pending athlete latched to the old flow while the flag is on reads `"legacy"`. It rides on every event from then on, `$screen` and lifecycle events included. Lifetime: kept through identify of a pending athlete (the anonymous signup person merges into the athlete) and through their activation in the same run, and re-registered after the shared-device reset inside identify; persisted by the SDK across launches, so a pending signup that resumes on a later launch keeps it. Removed from the SDK, a value persisted by an earlier launch included, whenever an athlete who is not pending and was not seen pending in this run is identified: an existing athlete signing in from Welcome or Login, or an athlete who finished signing up on an earlier launch. While that athlete stays identified every later decision is ignored, so a decision that started before their status loaded (the audience reads pending while the athlete row is still loading) cannot stick to them. Cleared by the sign-out reset (a newer decision queued after the reset survives it, and a pending athlete identified after the sign-out was requested is still treated as signing up). A sign-out before the athlete row exists (Agreement before the record) resets nothing, the same anonymous person carries on, and Welcome decides again. So the property marks events sent while the person is signing up (and the rest of the run in which they activated), not the athlete for life. Before this property existed (and for athletes who signed up on another device) it is absent: for lifelong cohorts use `athlete_activated.source` (`"onboarding"` is the new flow; `"profile_setup"` and `"invite_setup"` are the old one).
- **`signup_submitted.flow`** (`"gk"` from the Email screen, `"legacy"` from the old signup screen). **Count signups by flow on this property**, not on `signed_in.flow` and not on the super-property alone: it is sent once per signup attempt with the flow the person actually submitted.
- **`signed_in.flow`**: `"gk"` on surface `welcome`, `"legacy"` on surface `signup`, and on `login` the flow this run decided (null before any decision, for example a cold start straight to Login). It is mostly null or stale for existing athletes signing in, so it describes sign-ins, never signups.

With the flag off nothing else changes: events gain `signup_flow = "legacy"` and the two `flow` props.

## 11. Acceptance criteria per slice

Each slice's bead repeats its criteria. Summary:

- **S1 backend:** 7.3 objects exist; pgTAP covers every bullet in 7.3; `supabase test db` green; migration header documents purpose, rollback (drop the new function and tables; the seed row can stay off) and that no existing object changes (apart from the athletes self-heal insert inside `record_legal_acceptance`, which writes a missing row exactly as `handle_new_user` does); `db push --linked --dry-run` lists only this file when it is applied.
- **S2 flag and router:** 6.1 resolution order with unit tests for every source and the timeout; 6.2 table implemented in `app/index.tsx`, `inviteLaunchRoute` and Login's Register link with tests per row; latch rules of 6.4 tested; `app/onboarding/_layout.tsx` and `index.tsx` (resolver screen) plus placeholder step screens that later slices fill; resolver of 7.2 fully unit-tested; new analytics event types; shared wrappers and regenerated DB types. Flag off: the app behaves exactly as today (test asserts every old route).
- **S3 theme:** 8.1 to 8.4; tests for the restore (stored light, stored dark, stored system, nothing stored, slow read timeout), the Profile row (order, labels, radio state, shows Auto when nothing stored), the ThemeSwitch (roles, labels, writes the key), and Reduce Motion instant cut; `theme_changed` tracked.
- **S4 kit:** the primitives of section 9 with tests (roles, states, both themes via the themed token map, PinnedCtaBar above the keyboard on both platforms); color-semantics guard updated only for the one CTA; design-system mirror cards and decisions; DESIGN.md and Motion row.
- **S5 Welcome, Email, Agreement:** screens per section 5 rows W, E, 1; email signup with a session lands on Agreement with no "Account created"; Agreement error state per G-03 (negative, alert, focus); record RPC called with the bundled versions, platform and app version; legacy ack verified by test; push hold set on accept; events tracked.
- **S6 About you, Your game:** rows 2 and 3; Google preset photo with Change and Remove; Add photo for Apple and email; 18+ validation through the shared validator; lbs only; saves per step and resumes per resolver.
- **S7 Where you train, You're in:** row 4 reusing Option E components (gym picker, new-gym sheet, city and location); Finish activates (status verified as the old submit does); You're in per row D; Turn on releases the hold and the OS prompt appears; Not now keeps it; route to Home or invite claim.
- **S8 Reset password:** section 5.3; deep link rewrite updated with tests in `system-path` tests; expired link handling; works with the flag on and off.
- **S9 Invite path:** section 5.2 on the S5 to S7 screens; attribution recorded; claim after You're in; tests for the invite variant of the resolver and the preselected gym.
- **S10 QA and e2e:** the simulator QA script (section 12) run in both themes, both flag states, iOS and Android emulator; the compatibility matrix 6.6 exercised; PostHog events seen in the dev project; findings filed as beads.

## 12. Test plan

- **Unit (jest, `apps/mobile/__tests__`)**: resolver, flag resolution, latch, routing table, theme restore, each primitive, each screen's validation and submit hook (mocked Supabase), analytics typing.
- **Database (pgTAP, jr_be)**: section 7.3.
- **End to end**: the repo has no Maestro suite; `tools/match-loop/` drives the iOS simulator for match flows only. S10 writes a manual-plus-scripted simulator runbook at `tools/qa/signup-gk/RUNBOOK.md` (fresh install each run; flag on and off; email, Google and Apple where the simulator allows; invite via `elorated://` link; kill and relaunch at each step to prove resume; revert mid-flow; reset password link; light and dark; Reduce Motion; large Dynamic Type; Android keyboard with the pinned CTA). Auth is a medium-high risk area, so the standard-length run applies (test-depth rule).
- **Device**: the owner phone pass in both themes before the flag goes on in prod (closes the gap left by jits-3eeg.12, the never-recorded light pass).
- **Gates**: `npm run typecheck` and `npm run test` on every jits_web slice; `cd apps/mobile && npx expo export --platform ios --no-bytecode` on S2, S3 and S10 (root layout and route changes); `supabase test db` on S1.

## 13. Release plan

1. Apply the S1 migration to prod by hand (dry run lists only this file), `signup_gk` off. Verify `get_public_flags()` as anon through PostgREST (not the SQL editor, because of safeupdate).
2. Merge slices to development after review and green gates; promote to main per the team's flow.
3. Before the OTA: merge the latest origin/main, read the newest production group for runtime 1.1 (`eas update:view`), bump the critical index (`npm run ota:critical -w @jits/mobile`, every production OTA is critical), publish with `--environment production` and `EXPO_PUBLIC_APP_ENV=staging`. JS only: no native dependency is added (`lucide-react-native`, Reanimated, `expo-image-picker`, `expo-notifications` are already in the binary), so this is OTA-eligible on runtime 1.1.
4. Flag on in prod after the device pass (6.5 step 3). Watch `signup_flow_resolved`, step views and `athlete_activated` by source for 48 hours.
5. Canvas: redraw the affected "Current app" boards (signup, profile setup, Profile theme row) through `/canvas-sync` after the release, and mark the Dec 13 signup proposal as shipped. Publish the Design System mirror changes.
6. Later: flip `SIGNUP_GK_DEFAULT` (6.5 step 4); file the old-flow removal bead.

## 14. Slice plan

| Slice | Repo | Files and areas | Depends on | Runs in parallel with | Gate |
|---|---|---|---|---|---|
| **S1** Backend: public flags + versioned acceptance (`jr_be-zbl4`) | jr_be | one new migration, one or two new pgTAP files | none | S3, S4, S8 | `supabase db reset`, `supabase test db` |
| **S2** Flag plumbing, resolver, router switch, route shell (`jits-643p.1`) | jits_web | `lib/onboarding/{signup-flow-flag,resolve-step,latch,routes}.ts`, `lib/env.ts` (one constant), `app/index.tsx`, `lib/invites/launch-route.ts`, `app/(auth)/login.tsx` (Register href only), `app/onboarding/_layout.tsx`, `app/onboarding/index.tsx`, placeholder step files, `packages/shared/src/api/onboarding.ts`, `packages/shared/package.json` exports, `packages/shared/src/types/database.ts`, `packages/shared/src/analytics/events.ts` | S1 (types) | S3, S4, S8 | typecheck, test, expo export |
| **S3** Theme (`jits-643p.2`) | jits_web | `app/_layout.tsx` (theme lines only), `lib/theme/*`, `components/profile/account-section.tsx`, `components/ui/elo-system/theme-switch.tsx`, input components for `keyboardAppearance` | none | S1, S2, S4, S8 | typecheck, test, expo export |
| **S4** Kit primitives + design-system mirror (`jits-643p.3`) | jits_web | `components/ui/elo-system/{inset-form-group,segmented-control,pinned-cta-bar,step-bar,group-error-line}.tsx`, `components/onboarding/{consent-block,push-priming-card,photo-avatar}.tsx`, `design/system/project/**`, `DESIGN.md` | none | S1, S2, S3, S8 | typecheck, test |
| **S5** Welcome, Email, Agreement (`jits-643p.4`) | jits_web | `app/onboarding/{welcome,email,agreement}.tsx`, `lib/onboarding/use-email-signup.ts`, `use-record-acceptance.ts` | S2, S3, S4 | S6, S7 | typecheck, test |
| **S6** About you, Your game (`jits-643p.5`) | jits_web | `app/onboarding/{about,game}.tsx`, `lib/onboarding/use-step-save.ts` | S2, S4 | S5, S7 | typecheck, test |
| **S7** Where you train, You're in, push priming (`jits-643p.6`) | jits_web | `app/onboarding/{train,done}.tsx`, `lib/onboarding/use-finish-signup.ts` (planned as `use-train-submit.ts`), `use-push-priming.ts` | S2, S4 (uses S6's `use-step-save.ts` if it lands first; otherwise S7 owns its own submit hook) | S5, S6 | typecheck, test |
| **S8** Reset password (`jits-643p.7`) | jits_web | `app/reset-password.tsx`, `lib/auth/use-password-reset.ts`, `lib/deep-links/system-path.ts` (one rule), `lib/auth/auth-context.tsx` (recovery session only if needed) | S4 (InsetFormGroup, PinnedCtaBar) | S1, S2, S3, S5 to S7 | typecheck, test |
| **S9** Invite path (`jits-643p.8`) | jits_web | the S5 to S7 screens (banner, preselect), `lib/onboarding/use-invite-onboarding.ts` | S5, S6, S7 | none | typecheck, test |
| **S10** QA runbook + simulator pass + fixes filed (`jits-643p.9`) | jits_web | `tools/qa/signup-gk/RUNBOOK.md`, any jest integration tests | S1 to S9 | none | full gate: typecheck, test, expo export, runbook run |

**Critical path:** S1, S2, (S5 with S6 and S7 in parallel), S9, S10, release. S3, S4 and S8 run beside S1 and S2 and must be merged before S5 starts (S3 and S4) or before S10 (S8).

**S2 deviations recorded (2026-12-18):**
- `packages/shared/src/types/database.ts` was NOT regenerated in S2. A trial run against S1's isolated local stack (`supabase gen types typescript --db-url` on port 57922, never `--linked`) produced a diff far beyond the three RPCs and two tables of S1: the CLI (v3.5.0) adds `ComputedFields: never` to every table (105 lines), and the stack carries other features' migrations not yet in jits_web's types (app version policy, upload reminders, gym merge and publish functions, among others). The wrappers in `packages/shared/src/api/onboarding.ts` keep the untyped client cast (the `api/app-version-policy.ts` precedent) and parse every reply at runtime. Regenerate in a dedicated chore once the jr_be schema and the CLI version are settled, then switch the wrappers to typed `rpc` calls.
- S2 also edits `apps/mobile/lib/auth/auth-context.tsx` (one import and one line in `signOut`: clear the signup latch on every sign-out). S8 may touch the same file for the recovery session; the edits do not overlap, but merge the two with care.

**File-overlap rules for parallel worktrees:** S2 must not edit `app/_layout.tsx` (Expo Router registers `app/onboarding/` without a root `Stack.Screen`; screen options live in `app/onboarding/_layout.tsx`). S3 owns `app/_layout.tsx`. Only S2 edits `packages/shared/src/analytics/events.ts`; later slices import the types. S5, S6 and S7 each create their own files under `app/onboarding/` and `lib/onboarding/` and replace only their own placeholder file.

## 15. Risks

1. **Phone-theme switch for users with nothing saved.** Anyone who never touched the theme row moves from forced dark to their phone's setting. Owner accepted (O3). The light theme has had no recorded on-device pass (jits-3eeg.12): S10 does one.
2. **Dark native splash under a light phone.** A dark flash then a light app. Acceptable for now; a light native splash needs a TestFlight build.
3. **rog5.2 server gates shipped too early** would block old-flow and old-build athletes (7.4).
4. **Pre-auth flag fetch on first launch offline**: falls back to the default (old flow until the default flips). Fine by design. A hanging network can delay the first route by up to the 2.5 s cap; the choice is made once in `app/index.tsx` while the splash is still up, so nothing swaps under the user's finger. If S10 shows the delay is felt, lower the cap or route from the cache and refresh in the background.
5. **Mid-flow flips**: covered by the latch and the resolver; tested in S10.
6. **Keyboard and pinned CTA on Android** (`adjustResize` versus `KeyboardAvoidingView` differences, jits-c649 history). S4 tests both; S10 checks on an emulator.
7. **Lawyer review of the consent screen** (the waiver line and two boxes). The copy is the legal-docs owner decision text; if counsel changes it, it is a copy change in one component.
8. **kg toggle** (Q1): not built; if added later it must convert for display only and store lbs.
9. **Concurrent sessions and OTAs**: other chats ship OTAs on runtime 1.1. Merge origin/main and read the newest prod group before publishing (memory rule).
10. **Option E web release (jits-6mk1.6, .9) still pending**: the mobile gym picker is already live, so S7 depends only on mobile code.
11. **Google photo preset in prod** needs the jr_be-y19i migration applied in prod (owner OK pending). Without it, Google users see "Add photo", which is a graceful fallback.

## 16. Open questions for the owner

1. **kg on the weight field?** The boards show lbs only and the brand rule says lbs. Default in this spec: lbs only. Say if you want a display-only lbs/kg toggle (stored as lbs).
2. **Welcome as the signed-out front door (PM5)?** Default: yes when the flag is on. Alternative: keep Login first and link to the new Welcome.
3. **"Not now" re-ask timing (PM10).** Default: after the first match exit (existing mechanism), capped at 4 days. G-08 suggested "at the first challenge"; that needs a new trigger and can follow.
4. **"Got a challenge code?" on Welcome (PM11).** Default: not shown (not drawn); still on Login.
