# Signup G·K QA runbook (S10, bead jits-643p.9)

This runbook is the end-to-end check for the new signup flow (epic jits-643p, spec `specs/signup-gk/spec.md`, section 12). It covers the flag in both states, the three sign-up methods, the invite path, resume after a kill at every step, the kill switch and the latch, the reset password screen, the theme work (Auto default, the Welcome switch, the dip), accessibility, the Android keyboard with the pinned CTA, the compatibility matrix of spec 6.6, the analytics events of spec section 10, and every device check the slice builders (S2 to S9) left for S10.

Auth is a medium-high risk area, so the standard-length run applies (test-depth rule): run every case once on the iOS simulator and once on an Android emulator where the case is marked for it, then the device cases on the owner's phone in both themes before the production flag goes on.

The runbook is manual with scripted helpers (shell one-liners for resetting the simulator, flipping the flag and reading the database). There is no Maestro suite in this repo, and `tools/match-loop/` drives match flows only.

## 1. How to use this runbook

### 1.1 Where each case runs

Every case carries one or more tags:

- **[SIM]**: runnable on the iOS simulator against the local stack.
- **[EMU]**: runnable on an Android emulator against the local stack.
- **[DEVICE]**: needs a real phone (a real inbox, Sign in with Apple, real push permission prompts, real keyboards, VoiceOver or TalkBack on hardware, the owner's light-theme pass). There is no staging environment: device runs use a development or preview build pointed at the local stack (section 2.4, with the Mac's LAN address), never production data. The one exception is the owner phone pass (section 8), which runs before the production flag goes on, on a development or preview build carrying `EXPO_PUBLIC_SIGNUP_GK=true`; whether that build talks to production or to the local stack is an owner decision, set out in section 8. The production launch check (section 9) comes after it.

### 1.2 Recording results

Copy the case table of each section into the run log (a bead note on jits-643p.9 or a dated file under this folder that you do not commit) and fill one line per case: `ID | platform | theme | PASS/FAIL | note`. Every FAIL becomes a bead under the epic:

```bash
cd /Users/msponagle/code/EloRated/jits_web
bd create "Signup G·K QA: <short finding>" --parent jits-643p -t bug \
  --description "Case <ID>, <platform/theme>. Steps, expected, actual. Screenshot path."
```

### 1.3 Fresh install, every run

Each numbered run starts from a fresh install unless the case says otherwise. On iOS the Supabase session lives in the keychain (`expo-secure-store`), which survives an uninstall, so a plain uninstall is not a fresh install.

```bash
# iOS simulator: full reset of the app and its saved session
xcrun simctl terminate booted com.elorated.mobile 2>/dev/null
xcrun simctl uninstall booted com.elorated.mobile
xcrun simctl keychain booted reset
xcrun simctl install booted "$APP"          # $APP: the built ELORATED.app (section 2.4)
xcrun simctl launch booted com.elorated.mobile

# Android emulator: clear data and the saved session in one step
adb shell pm clear com.elorated.mobile
adb shell monkey -p com.elorated.mobile -c android.intent.category.LAUNCHER 1
```

"Kill and relaunch" in a case means a cold start that keeps the install:

```bash
xcrun simctl terminate booted com.elorated.mobile && xcrun simctl launch booted com.elorated.mobile
adb shell am force-stop com.elorated.mobile && adb shell monkey -p com.elorated.mobile -c android.intent.category.LAUNCHER 1
```

## 2. Setup

### 2.1 Local backend (jr_be S1 worktree)

The backend half of the epic (jr_be-zbl4: `get_public_flags`, `legal_document_versions`, `legal_acceptances`, `record_legal_acceptance` with the missing-row self-heal, `get_my_legal_acceptance`, the `signup_gk` seed row) lives on branch `feat/signup-gk-s1` in the worktree `/Users/msponagle/code/EloRated/jr_be-wt-sgk-s1` (migration `supabase/migrations/20261218130000_signup_gk_public_flags_and_legal_acceptance.sql`, head 52bfc09 at the time of writing). It runs as an isolated Supabase project so it never collides with the main jr_be stack:

| Item | Value |
|---|---|
| Project id | `jr_be_sgk_s1` |
| API (PostgREST, Auth) | `http://127.0.0.1:57921` |
| Database | `postgresql://postgres:postgres@127.0.0.1:57922/postgres` |
| Studio | `http://127.0.0.1:57923` |
| Mail catcher (Mailpit) | `http://127.0.0.1:57924` |
| Email confirmations | off (`enable_confirmations = false`), so an email signup returns a session at once |

```bash
cd /Users/msponagle/code/EloRated/jr_be-wt-sgk-s1
supabase start                 # prints the anon and service_role keys
supabase status                # prints them again later
supabase test db               # optional: the S1 pgTAP suite, must be green
```

**Local, uncommitted setup (do this first, never commit it).** The S1 worktree's `supabase/config.toml` must be edited by hand before `supabase start`, so this stack does not collide with the main jr_be stack: set `project_id = "jr_be_sgk_s1"` and move the four ports, `[api] port = 57921`, `[db] port = 57922` (and `shadow_port = 57920`; `[db.pooler] port = 57929` if the pooler is ever enabled), `[studio] port = 57923` and `[local_smtp] port = 57924`. These edits exist only in that worktree's working tree. **Never commit or push `supabase/config.toml` with them**: the committed file must keep `project_id = "jr_be"` and the default 5432x ports, or every other jr_be checkout breaks. Check with `git -C /Users/msponagle/code/EloRated/jr_be-wt-sgk-s1 diff --stat` before any commit there, and revert the file (`git checkout -- supabase/config.toml`) when QA is done.

Reset password links need the app scheme in the local redirect allowlist. Before the reset cases (section 4.10), add `"elorated://reset-password"` to `additional_redirect_urls` in that worktree's `supabase/config.toml` (a local, uncommitted edit) and restart the stack (`supabase stop && supabase start`). Without it, GoTrue sends the link back to `site_url` (`http://localhost:3000`) and the app never opens.

### 2.2 Seed data

- Invites must be on for the invite cases: `update public.feature_flags set enabled = true where key = 'invites_enabled';` (insert the row if it is missing).
- One active "inviter" athlete with a home gym (create it through the app with the flag off, or reuse a seeded QA account), used to create invite links in section 4.9.
- A few gyms near the simulator's location, so "Use my location" and Search gyms return rows. Set the simulator location with `xcrun simctl location booted set 43.6532,-79.3832` (Toronto) or Features > Location in the Simulator menu.

Handy database reads (run with `psql "postgresql://postgres:postgres@127.0.0.1:57922/postgres" -c "..."`):

```sql
-- the athlete a test email created, with every activation field
select a.id, a.status, a.first_name, a.last_name, a.display_name, a.date_of_birth, a.gender,
       a.current_weight, a.primary_gym_id, a.free_agent, a.city, a.profile_photo_url
from public.athletes a join auth.users u on u.id = a.auth_user_id
where u.email = 'qa+gk1@example.com';

-- the versioned acceptance and the legacy acknowledgement (PM7)
select * from public.legal_acceptances where athlete_id = '<athlete id>';
select * from public.waiver_acknowledgements where athlete_id = '<athlete id>' and session_id is null;

-- the flag as the app sees it, signed out
select public.get_public_flags();
```

### 2.3 Flipping the flag

The client resolves the flag in this order (spec 6.1): the `EXPO_PUBLIC_SIGNUP_GK` override, then the remote value from `get_public_flags()` (2.5 s timeout, fetched at launch and whenever Welcome or the resolver mounts), then the cached last remote value in AsyncStorage (`elorated.signup-gk.flag.v1`), then the compiled default `SIGNUP_GK_DEFAULT` (`false`).

- **Remote flag, local stack** (the normal way for these cases):
  ```bash
  psql "postgresql://postgres:postgres@127.0.0.1:57922/postgres" \
    -c "update public.feature_flags set enabled = true where key = 'signup_gk';"   # or false
  ```
  The audited path, which production uses, is `select public.admin_set_feature_flag('signup_gk', true);` run as a signed-in admin (it checks `is_admin()` and writes `admin_audit`), or the ELO admin MCP tool. Use it at least once in this run (case F-09) to prove the audited path works.
- **Build override** (forces a state and ignores the remote value, used for the "override" source and for device builds before the prod row exists): start Metro with `EXPO_PUBLIC_SIGNUP_GK=true` (or `false`). Remove it for every case that exercises the remote flag, the cache or the kill switch.
- **Launch latency rule** (spec 6.1, review fix): when the cache reads off and there is no override, a signed-out or pending launch routes to the old flow at once and refreshes the remote value in the background; the new value takes effect on the next launch, or sooner at the next Welcome or resolver mount. When the cache reads on or is empty, the launch waits up to 2.5 s for the server, so "off always wins". Expect one extra cold start after an off-to-on flip.

### 2.4 Building and pointing the app

1. Work in the worktree under test (for this slice: `/Users/msponagle/code/EloRated/jits_web-wt-sgk-s10`, branch `feat/signup-gk-s10`), with `npm ci` done.
2. Create `apps/mobile/.env.local` (gitignored; never commit it, and move it aside before any OTA, section 9a) with the local stack:
   ```bash
   EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:57921        # Android emulator: http://10.0.2.2:57921
   EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key from supabase status>
   # optional, for the analytics checklist (section 6):
   EXPO_PUBLIC_POSTHOG_KEY=<PostHog DEV project key>
   EXPO_PUBLIC_POSTHOG_DEV=1                                # dev bundles send nothing without it
   ```
3. Build and run a development build once per platform: `cd apps/mobile && npx expo run:ios` (simulator) and `npx expo run:android` (emulator). Note the built app path for fresh installs: `find ~/Library/Developer/Xcode/DerivedData -path "*Debug-iphonesimulator/*.app" -maxdepth 6 -name "*.app" | grep -i elo`.
4. After that, JS-only changes need only Metro: `npx expo start --dev-client` (add `--clear` after changing an `EXPO_PUBLIC_*` value, because Metro inlines them).
5. **An "old build" for the matrix cases** (section 5): run Metro from a worktree of a commit before the epic (for example `git -C /Users/msponagle/code/EloRated/jits_web worktree add /Users/msponagle/code/EloRated/jits_web-wt-qa-old origin/main`, then `npm ci` there) with the same `.env.local`, and open it in the same dev client. The native binary is the same, so this is exactly an old JS bundle on the same install. On a device, the App Store or TestFlight build of runtime 1.1 is the old build.

### 2.5 Simulator and emulator settings used by the cases

| Setting | iOS simulator | Android emulator |
|---|---|---|
| Phone appearance | `xcrun simctl ui booted appearance light` / `dark` | `adb shell cmd uimode night no` / `yes` |
| Large text | `xcrun simctl ui booted content_size accessibility-extra-extra-extra-large` (reset: `large`) | `adb shell settings put system font_scale 2.0` (reset: `1.0`) |
| Reduce Motion | Settings > Accessibility > Motion > Reduce Motion | `adb shell settings put global transition_animation_scale 0` (also `animator_duration_scale` and `window_animation_scale`; reset to `1`) |
| Screen reader | Accessibility Inspector, or VoiceOver on a device | TalkBack (install the Accessibility Suite image, or a device) |
| Navigation mode | n/a | `adb shell cmd overlay enable com.android.internal.systemui.navbar.threebutton` or `...navbar.gestural` |
| Open a link | `xcrun simctl openurl booted "<url>"` | `adb shell am start -a android.intent.action.VIEW -d "<url>"` |
| Location | `xcrun simctl location booted set <lat>,<lng>` | emulator extended controls, Location |

Reading the app's AsyncStorage on the simulator (to check the latch, the flag cache, the theme key and the push hold) is optional: `xcrun simctl get_app_container booted com.elorated.mobile data`, then look under `Library/Application Support/com.elorated.mobile/RCTAsyncLocalStorage_V1/` (`manifest.json` holds small values). Keys used by this flow: `elorated.signup-gk.flag.v1` (flag cache), `elorated.signup-flow.latch.v1` (latch: `{ flow, authUserId, at }`), `elo-rated-theme-preference` (theme), and the push deferral key in `apps/mobile/lib/invites/pending-invite.ts`.

## 3. Reference: what "correct" looks like

### 3.1 Routing (spec 6.2)

| State | Flag off | Flag on |
|---|---|---|
| Signed out, no invite | `/login` | `/onboarding/welcome` |
| Signed out, pending invite | `/signup` | `/onboarding/welcome` with the invite banner |
| Signed in, athlete missing or pending, no invite | `/profile-setup` | `/onboarding` (resolver) |
| Signed in, pending, pending invite | `/invite-setup` | `/onboarding` (resolver, invite variant) |
| Signed in, active, pending invite | `/invite/claim` | `/invite/claim` |
| Signed in, active | Home | Home |
| Login "Register" | `/signup` | `/onboarding/welcome` |
| Edit Profile | `/profile-setup` | `/profile-setup` |

### 3.2 The resolver (spec 7.2)

Not signed in: Welcome. No athlete row: Agreement (the RPC creates the row). Active: You're in only straight after activation in the same session, else Home (or the claim with an invite). No current acceptance: Agreement. Missing first name, last name or date of birth: About you. Missing gender or weight: Your game. Otherwise: Where you train.

### 3.3 Screens and key copy

Welcome (layout W10 "One line"): the Appearance switch top right, the big ELO RATED wordmark, "What's your number?" and the lead "Every ranked match moves your rating. Sign up and get yours." centred in the body; at the top of the bottom bar three small notes "A rating that's earned", "Every match on video", "Highlight reels" (no sub-lines), then Continue with Apple (iOS), Continue with Google, Continue with email, "Already have an account? Sign in". Email: "Your email and a password", "At least 8 characters.", Continue; a taken email shows "There's already an account with this email." with "Sign in instead". Agreement (1 of 4): "One quick agreement", two unticked boxes, "Agree and continue", a quiet "Sign out"; the unticked error is "Tick both boxes to continue". About you (2 of 4), Your game (3 of 4, Male/Female, weight with a lbs/kg toggle, "Instagram (optional)"), Where you train (4 of 4, "Use my location", City, Home gym, "Free agent (no gym)", "Add a gym that isn't listed", Finish). You're in: "Your starting number" 1500, "You're in, {first name}.", "Get told when someone challenges you" with "Turn on notifications" and "Not now". Reset: "Choose a new password", "For {email}", "Save password", toast "Password updated"; a dead link shows "This link has expired or was already used." with "Send a new link".

## 4. Cases

### 4.1 Flag, routing and the kill switch

| ID | Tags | Steps | Expected |
|---|---|---|---|
| F-01 | SIM EMU | Flag off (remote), no override. Fresh install, launch. | Login, exactly as today. No Welcome. `signup_flow_resolved {flow: "legacy", source: "remote"}` (or `"default"` if the stack is down). |
| F-02 | SIM EMU | Flag off. On Login tap "Register". | Old `/signup` screen. |
| F-03 | SIM EMU | Flag on (remote). Fresh install, launch. | Welcome (the launch waited for the server because the cache was empty). `signup_flow_resolved {flow: "gk", source: "remote"}`. |
| F-04 | SIM EMU | Flag on. From Welcome tap "Already have an account? Sign in", then "Register" on Login. | Login opens; Register returns to Welcome (not `/signup`). |
| F-05 | SIM | Flag on, launched once (cache now on). Stop the local stack's API (`supabase stop`) or turn the Mac's network off, kill and relaunch. | After at most 2.5 s, Welcome from the cache: `source: "cache"`. Restart the stack afterwards. |
| F-06 | SIM | Fresh install with the stack stopped (no cache, no server). | Login (compiled default off): `source: "default"`, launch held no more than about 2.5 s. |
| F-07 | SIM | Metro with `EXPO_PUBLIC_SIGNUP_GK=true`, remote flag off. Fresh install. | Welcome: `source: "override"`. Repeat with `false` and the remote flag on: Login. |
| F-08 | SIM | Flag on, app showing Welcome. Flip the flag off. Kill and relaunch. | Login on this relaunch (the cache read on, so the launch waited for the server, which said off). |
| F-09 | SIM | Flip the flag with `admin_set_feature_flag('signup_gk', ...)` as an admin instead of SQL. | Same effect as F-03 / F-08; one `admin_audit` row per call. |
| F-10 | SIM | Flag off, cache off. Flip the flag on, cold start once. | Still Login on this launch (cache off routes at once, refresh in the background); Welcome on the next cold start, or when the resolver or Welcome next mounts. Record the delay felt (spec risk 4). |
| F-11 | SIM | Flag on, signed in as an ACTIVE athlete. Kill and relaunch; open Profile > Edit Profile. | Home, never Welcome or the resolver. Edit Profile opens the old `/profile-setup` editor in both flag states. |

### 4.2 Email signup (new flow)

| ID | Tags | Steps | Expected |
|---|---|---|---|
| E-01 | SIM EMU | Flag on. Welcome > Continue with email. Enter `qa+gk1@example.com` and an 8+ character password, Continue. | No "Account created" screen; straight to Agreement (1 of 4). `signup_submitted` sent. |
| E-02 | SIM | Email screen: invalid email; 7-character password; Show/Hide. | "Enter a valid email."; the 8-character rule shown as an error, no request sent; Show reveals and Hide masks; Continue stays tappable (never a dead button). |
| E-03 | SIM | Email screen with an email that already has an account. | "There's already an account with this email." with "Sign in instead"; it opens Login with the email prefilled. |
| E-04 | SIM | Email screen on a backend with confirmations ON (there is no staging: set `enable_confirmations = true` in the local `config.toml`, a local uncommitted edit, and restart). | The existing confirm-email content ("Check Your Email") as the fallback; after confirming, sign in lands in the resolver. Known and out of scope: the confirmation link in the email opens `localhost` in a browser instead of the app (pre-existing; the local backend's site URL, not this flow). |
| E-05 | SIM EMU | Email screen: focus each field. | Keyboard appearance matches the app theme; the pinned Continue sits above the keyboard and never covers a field. |

### 4.3 Google and Apple

| ID | Tags | Steps | Expected |
|---|---|---|---|
| S-01 | DEVICE (SIM if the local stack's Google provider accepts the iOS client id) | Flag on. Welcome > Continue with Google, a new Google account. | Agreement (1 of 4); after Agreement, About you shows the Google photo preset ("From your Google account") with "Change photo" and "Remove". Needs jr_be-y19i for the preset; without it, "Add photo" (graceful fallback). |
| S-02 | DEVICE | Same, Remove the preset photo, Continue; kill and relaunch. | Removal is final: the relaunch shows initials and "Add photo", `profile_photo_url` null. |
| S-03 | DEVICE | Flag on, iOS. Welcome > Continue with Apple, a new Apple ID (also once with Hide My Email). | Agreement; About you shows initials, "Add photo" and "Optional. Athletes see it in the Arena and on rankings." Apple button drawn correctly in light and in dark. |
| S-04 | DEVICE | An EXISTING active athlete taps Google or Apple on Welcome. | Signed in and Home (SSO signs existing athletes in, PM5). `signed_in {surface: "welcome"}`. |
| S-05 | EMU | Android Welcome. | No Apple button; Google and email only. |
| W-01 | SIM EMU | Welcome (layout W10), Paddock and Void, on an iPhone 15 or 16 simulator and the Android emulator. | Body: the switch top right, then ELO RATED in big Bebas, "What's your number?" on one line and the lead, sitting centred in the free room (equal space above the wordmark and below the lead). The bar starts with the row of three feature notes (icon over title, small grey text, centred), then Apple (iOS only), Google, email and Sign in. No feature sub-lines anywhere. Android: the row sits straight above Continue with Google. Nothing scrolls at the default text size. |
| W-02 | SIM | iPhone SE (3rd gen, 375 x 667), default text size, both themes, with and without an invite (open an invite link for the second pass). | Everything fits with no scroll; the bar never covers the lead. With an invite the wordmark is the smaller size (Bebas 48) and the banner, title and lead still fit with no scroll. |
| W-03 | SIM EMU | iPhone SE (375 x 667) at the largest standard size (Settings, Display, Text Size, last step) and then at the largest accessibility size; Android emulator at font size 1.3x and then the largest. | Up to the largest standard size (and Android 1.3x) the feature row stays in the bar, its titles wrap at word boundaries and stop growing at 1.3x; the wordmark never grows. At accessibility sizes (and Android 1.5x and up) the row leaves the bar and sits at the end of the body (scroll to it); the bar is back to its old height and the wordmark and the start of the title stay visible above it. No text is shrunk, clipped or broken mid-word. |
| W-04 | DEVICE | VoiceOver and TalkBack on Welcome. | Order: the switch (top row), ELO RATED, the title (a heading), the lead, the three feature notes (read as plain text, no "button"), then Continue with Apple (iOS), Google, email, Sign in. |

### 4.4 Agreement (1 of 4)

| ID | Tags | Steps | Expected |
|---|---|---|---|
| AG-01 | SIM EMU | On Agreement, tap Agree and continue with no box ticked; then with one ticked. | "Tick both boxes to continue" in the negative color, announced as an alert; focus moves to the first unticked box each time. |
| AG-02 | SIM | Tick both, Agree and continue. | Resolver to About you. DB: one `legal_acceptances` row (flow `signup_gk`, the bundle's terms and privacy versions, platform, app version) AND one legacy `app-liability-v1` acknowledgement with `session_id` null (PM7). Push hold set. `signup_consent_accepted {error_shown}` true if AG-01 ran first, else false. |
| AG-03 | SIM | Tap the "Section 5." link and the Terms and Privacy links. | The legal document opens at section 5 (Terms) or the Privacy Policy, in the app language; back returns to Agreement with the ticks kept. |
| AG-04 | SIM | Agreement: no back chevron; tap "Sign out". | Signed out, lands on Welcome (flag on). No swipe back or Android back to Welcome while signed in. |
| AG-05 | SIM | Agreement with the API stopped: tap Agree and continue. | "We couldn't save your agreement. Check your connection and try again." inline; nothing recorded; retry works once the stack is back. |
| AG-06 | SIM | An account with no athlete row (delete the row with SQL after signup but before Agreement), then Agree. | The RPC creates the row server-side and the flow continues to About you. If the session is dead, the terminal copy "We couldn't set up your profile. Sign out and sign in again." with Sign out still working. |

### 4.5 About you (2 of 4) and Your game (3 of 4)

| ID | Tags | Steps | Expected |
|---|---|---|---|
| AB-01 | SIM EMU | About you: first and last name, a date of birth under 18. | "You must be at least 18 to compete."; Continue does not save. |
| AB-02 | SIM | Valid names and a date of birth 18+, Continue. | Your game. DB: first_name, last_name, display_name ("First Last", as the old wizard derives it), date_of_birth saved; status still pending. |
| AB-03 | SIM EMU | Open the date of birth sheet while a name field has the keyboard up. | Keyboard dismisses, sheet opens cleanly, the chosen date shows on the chip. |
| AB-04 | SIM | Add photo (email account): pick a photo, then Change photo. | Uploads and shows in the 112 pt square avatar; Change replaces it. |
| AB-05 | SIM DEVICE (real device required before the OTA) | iOS: open the date sheet on a later open (a date already on the chip). Turn the year wheel slowly onto a year and let it rest; repeat with the month and the day wheels. Then fling the year wheel hard, wait until it stops, and compare. | Above the wheels, the sheet shows the date as large text ("March 14, 1994" in the phone's language). Every time a wheel comes to rest, the label equals the date the wheels show, including after a hard fling that creeps slowly onto its last row (the label may update a moment after the wheel stops, and once more if iOS reports the last row late). Tap Done: the chip shows the label's date. VoiceOver reads the new date once after each change (jits-643p.19 redesign). |
| AB-05b | SIM DEVICE (real device required before the OTA) | iOS: fling the year wheel hard and tap Done while it is still spinning; repeat 10 times, up and down, on later opens. Before each tap, note the label. | Done is never grey and never waits: the sheet closes at once, and the chip shows exactly the date the label showed when Done was tapped (the newest date the wheels reported, not where the coasting wheel would have stopped). Reopening shows that date on the label and the wheels. A mismatch between the label at the tap and the chip is a FAIL; a chip that differs from where the wheel would have stopped is expected. |
| AB-05c | SIM DEVICE (real device required before the OTA) | iOS: (1) first open (no date on the chip): the label reads "Select date"; tap Done without moving anything. (2) First open again: fling the year wheel and tap Done before it stops (nothing reported yet). (3) A stored date past the 18-year cutoff (opens clamped): tap Done untouched. (4) Time from tapping Done to the sheet closing, 10 times. | (1) and (2): the sheet closes, the chip stays "Select date" and Continue stays disabled; the cutoff date is never saved. (3): the label reads "Select date" and the chip keeps the stored date (with the age error). (4): the sheet closes at once every time, no grey Done and no delay. |

**AB-05, AB-05b and AB-05c need a real iPhone before the OTA that carries this sheet.** The simulator's wheel momentum differs from hardware, and only a phone shows whether iOS reports a hard fling's last row before the athlete looks at the label. A simulator PASS does not clear them; record the device PASS on jits-643p.12.

| ID | Tags | Steps | Expected |
|---|---|---|---|
| GA-01 | SIM EMU | Your game: no field autofocused. Pick Female, weight 165 lbs, an Instagram handle, Continue. | Where you train. DB: gender, current_weight 165, instagram_handle. |
| GA-02 | SIM | Weight 49 and 401 lbs; switch to kg and enter 22.6 and 181.5. Also 49.96 lbs (rounds to 50.0 but is out of range unrounded). | "Enter a weight between 50 and 400 lbs." / "Enter a weight between 22.7 and 181.4 kg."; no save. |
| GA-02b | SIM EMU | Pick a gender, leave the weight empty (then out of range), tap Continue. | Continue looks dimmed but answers the tap: the range error shows under Weight (empty field included) and the weight field takes focus (keyboard up), on every tap; nothing is saved. Then with no gender picked (weight valid, then weight empty too): Continue still answers the tap, "Pick one to continue" shows under Gender (with the range error too when the weight is empty), the keyboard drops, and with VoiceOver / TalkBack on, focus lands on Male and reads "Male, Pick one to continue" (with Speak Hints off too; with hints on, "Required" follows, and the error is not read twice). Picking a gender clears it. Nothing is saved. |
| GA-03 | SIM | Enter 165 lbs, toggle to kg and back. | 74.8 kg, then exactly 165 lbs again (no drift). Saving in kg stores pounds (75 kg saves about 165.3). |
| GA-04 | SIM | Instagram "not valid!". | The shared client rule's copy under the field, "Use up to 30 letters, numbers, periods or underscores." (`INSTAGRAM_HANDLE_ERROR`, the same rule and copy as the old wizard), and Continue dimmed: a tap focuses the Instagram field; no save. |
| GA-05 | SIM EMU | Focus the weight field. | Decimal pad; the pinned Continue visible above it; mono font on the value. |

### 4.6 Where you train (4 of 4) and You're in

| ID | Tags | Steps | Expected |
|---|---|---|---|
| TR-01 | SIM EMU | Use my location (allow). | "From your location" fills the city; Search gyms opens by itself (iOS fallback after about 1 s); pick a gym; Finish. |
| TR-02 | SIM | Free agent (no gym) with a typed city, Finish. | Activated: DB status `active`, `free_agent` true, city set. `athlete_activated {source: "onboarding"}`. You're in shows 1500 and "You're in, {first name}." |
| TR-03 | SIM | "Add a gym that isn't listed": fill the add-gym pane, Finish. | The unlisted (private) gym is created and set as home gym (Option E); activated. The pane sits inside the overlay correctly. |
| TR-03b | SIM | With City empty, "Add a gym that isn't listed" with a city in the pane; then, with City still empty, Free agent. | The pane's city fills City (Finish turns on). City is never overwritten when it was already set. With Free agent and no City, "Add your city to finish." shows under City, so Finish is never off without a reason. |
| TR-04 | SIM | As a plain member (not a manager of the gym, `platform_role` member): pick an existing gym with no Instagram, then one that already has one; Finish. | No Gym Instagram field for the first (owner decision 2026-12-21: a member never sets an existing gym's handle). For the second the handle shows read-only with "Already set for your gym. Only a gym manager can change it."; Finish writes nothing to it (DB: the gym's `instagram_handle` unchanged, no `set_gym_instagram_handle` call). |
| TR-04b | SIM | Make the test athlete a manager of a gym (`insert into public.gym_managers (gym_id, athlete_id) values ('<gym id>', '<athlete id>');`), pick that gym: set a handle on a blank gym, or change or clear an existing one; Finish. Repeat once as a platform admin (`platform_role` admin) on a gym they do not manage. | The field is editable with "Optional."; Finish saves the new handle (or clears it to NULL). Same for the admin. |
| TR-04c | SIM | As a plain member, "Add a gym that isn't listed" with an Instagram handle in the New gym sheet; Finish. | The new gym is created with that handle (the creator sets it); no Gym Instagram field under Home gym. |
| TR-04c2 | SIM | As a second plain member (not the creator), "Add a gym that isn't listed" with the same name and city as the gym from TR-04c (so it joins it), with a different Instagram handle typed in the New gym sheet; Finish. Repeat with no handle typed. Then repeat the first run in the old wizard (TR-04d's screens). | The toast reads "You joined {gym}." with "Gym Instagram not saved. Only a gym manager can set it."; the gym's `instagram_handle` is unchanged (still the creator's from TR-04c, or NULL). With no handle typed: just "You joined {gym}.". The old wizard shows the same toast (jits-643p.21). |
| TR-04d | SIM | Old screens (flag off, or Profile > Edit Profile): repeat TR-04 and TR-04b in the old wizard's training step. | The same rule: a member sees an existing handle read-only and no field for a gym with none; a manager or admin edits it (approved PM4 exception, jits-643p.9). |
| TR-05 | SIM EMU | Focus City or Gym Instagram with the keyboard up. | Finish stays visible above the keyboard (the old jits-c649 bug does not return). |
| TR-06 | SIM DEVICE | You're in > Turn on notifications. | The OS permission prompt appears after the tap (never over You're in on its own), then Home. `push_priming_choice {choice: "turn_on"}`, then `push_permission_result`. |
| TR-07 | SIM DEVICE | Fresh signup, You're in > Not now. Then play one match to the end (or wait out the 4-day cap by moving the stored hold timestamp back). | No prompt at Not now. The prompt appears after the first match exit, or once the cap passes. The cap counts from Finish, not from Agreement (Finish re-arms the hold). `push_priming_choice {choice: "not_now"}`. |
| TR-08 | SIM | On You're in, kill and relaunch. | Home; You're in is never shown again to an active athlete. |
| TR-09 | SIM | Swipe back or Android back on You're in. | Nothing happens (gesture and back are held). |

### 4.7 Resume: kill and relaunch at every step

Run once with email and, on a device, once with Google. After each kill, the relaunch must land on the step the resolver names (3.2), with saved fields prefilled.

| ID | Tags | Kill on | Expected after relaunch |
|---|---|---|---|
| R-01 | SIM EMU | Welcome (signed out) | Welcome. |
| R-02 | SIM | Email, before Continue | Welcome (no account yet). |
| R-03 | SIM EMU | Agreement, boxes ticked, not submitted | Agreement, boxes unticked. |
| R-03b | SIM | About you, then Back to Agreement | Both boxes ticked (the acceptance is on file); swipe back and Android back still do nothing; Agree goes on to About you with no second record (DB: still one `legal_acceptances` row) and no second `signup_consent_accepted`. |
| R-04 | SIM EMU | About you, after Agreement | About you. |
| R-05 | SIM | About you, half filled (not saved) | About you, empty (nothing saved). |
| R-06 | SIM EMU | Your game, after About saved | Your game. |
| R-07 | SIM EMU | Where you train, after Game saved | Where you train. With an invite: a loading state of up to 3 s while the inviter lookup runs, at most 10 s if attribution hangs, then the invite rows or the standard step. |
| R-08 | SIM | You're in | Home (covered by TR-08). |
| R-09 | SIM | Open a step deep link out of order (for example `elorated://onboarding/train` while About is missing) | The step's guard redirects to About you; Agreement can never be skipped. |

### 4.8 Revert mid-flow and the latch

| ID | Tags | Steps | Expected |
|---|---|---|---|
| L-01 | SIM | Flag on. Sign up to About you (Agreement accepted). Flip the flag off. Kill and relaunch. | Old wizard (`/profile-setup`), its ToS step skipped (the legacy ack exists, PM7), saved fields prefilled. Finishing activates as today. |
| L-02 | SIM | Flag on, on Your game. Flip off, do not kill; tap Continue. | The current screen finishes; the next resolver mount sends to the old wizard (off wins, PM9). |
| L-03 | SIM | Flag off. Login > Register, create an account, reach the old wizard's profile step. Flip the flag on. Kill and relaunch (twice, see F-10). | Stays in the old wizard (latch `legacy` for this user); `signup_flow_resolved {flow: "legacy", source: "latch"}`. Finish activates; latch cleared. |
| L-04 | SIM | Flag off. Create an account in the old flow, accept ToS, quit. On a FRESH install (no latch) with the flag on, sign in with it. | Resolver shows Agreement once (no versioned record), then resumes at the first missing field. |
| L-05 | SIM | Flag on, latch `gk` (mid new flow). Sign out from Agreement, sign up a different email. | Latch belongs to the first auth user; the second gets its own; no cross-account carry-over. |
| L-06 | SIM | Pending athlete with every field except the gym, either flow. | Finishes at its gym step in either flag state. |

### 4.9 Invite path (flag on unless stated)

Create an invite as the inviter (Arena or Profile invite, which calls `create_invite`) and take its link `https://elorated.com/c/<token>`; on the simulator use the scheme form `elorated://c/<token>` with `xcrun simctl openurl`. For a code invite, use "Got a challenge code?" on Login (codes live 30 minutes).

| ID | Tags | Steps | Expected |
|---|---|---|---|
| I-01 | SIM EMU | Fresh install, open the invite link. | Welcome with the banner "Your training partner challenged you. Create your account to accept." (inviter name when the payload has it) under the ELO RATED wordmark (drawn smaller than without an invite) and above the title; no feature row in the bar (it starts with Continue with Apple, or Google on Android), at every text size. On an iPhone SE (375 x 667) at the default text size the invite Welcome fits with no scroll. Flag off: `/signup` as today. |
| I-02 | SIM | Continue with email; walk every step. | The banner shows on Email and on steps 1 to 4. Attribution is recorded once (one row server side), only after Agree succeeds: no attribution row while the athlete is still on Agreement (check the DB before tapping Agree), the row appears once About you opens. Back to Agreement and forward again adds no second row. `onboarding_step_viewed` carries `has_invite: true`. |
| I-03 | SIM | Where you train. | "If you pick a gym, your city comes from it."; "Join {inviter} at {gym}" preselected, with "Free agent (no gym)" and "Pick a different gym" (it opens search). |
| I-04 | SIM | Finish with the inviter's gym, then wait 5 s on You're in before choosing; then either choice. | No claim while You're in waits for the choice (the claim screen mounts only after Turn on or Not now). Then `/invite/claim` (not Home); the claim runs as today. |
| I-05 | SIM | Kill and relaunch at Agreement, About, Game and Train with the invite pending. | The invite survives; the resume lands as in 4.7; Train shows the invite rows after at most 3 s. |
| I-06 | SIM | Block the attribution call (stop the API right after Your game saves, relaunch onto Train, then restart the API after 15 s). | Train shows the standard step 10 s after it is ready to attribute (the cap counts from the flow being ready on Train, not from the screen's first frame); it never swaps under the athlete later. |
| I-07 | SIM | Code invite with a wrong code, then sign up. | Back to code entry with "That code didn't match. Check it and try again." |
| I-08 | SIM | Flag off with a pending invite, signed in pending. | `/invite-setup` as today (old invite setup untouched). |
| I-09 | SIM | An ACTIVE athlete opens an invite link. | `/invite/claim` in both flag states. |
| I-10 | SIM | Hand-typed `elorated://invite-setup`. | Known gap: the old screen opens directly (no code produces this link). Record, do not file unless it misbehaves. |

### 4.10 Reset password (not flagged, PM3)

Prerequisite: the redirect allowlist edit in 2.1. Send the mail from Login > Forgot password; open it in Mailpit (`http://127.0.0.1:57924`) on the Mac, then open the link on the simulator (`xcrun simctl openurl booted "<link from the mail>"`), or on a device from the real inbox.

| ID | Tags | Steps | Expected |
|---|---|---|---|
| RP-01 | SIM EMU | App cold (killed), open the link. | "Choose a new password", "For {email}", New password with Show. |
| RP-02 | SIM | App warm on Login > Forgot password, open the link. | The reset screen stays focused (it is not replaced by Home when the link signs in). |
| RP-03 | SIM | Type 7 characters, Save password. | The 8-character rule as an error, no request. |
| RP-04 | SIM | 8+ characters, Save password. | Toast "Password updated"; Home (a pending athlete goes to the resolver with the flag on, or `/profile-setup` with it off). Sign out, sign in with the new password. |
| RP-05 | SIM | Open the same link again; and a link older than 1 hour. | "This link has expired or was already used." with "Send a new link", which opens Forgot password (one auth stack, no bounce Home). |
| RP-06 | SIM | Signed in as account B, open account A's link. | B is signed out under the screen (not sent to Sign in); the screen shows A's email; saving signs A in and goes Home. |
| RP-07 | SIM | Signed in as B, open a DEAD link for A. | B stays signed in, the expired state shows, and the back label reads "Back to Home" (Back goes Home as B). B is signed out only on "Send a new link", which opens Forgot password. Decision (spec 5.3): the expired-link error carries no account, so the app cannot tell A's dead link from B's and never signs B out on it alone. |
| RP-08 | SIM | Open a valid link, then tap Back before saving. | Signed in by the link: "Back to Home" goes Home cleanly. |
| RP-09 | SIM | Repeat RP-01 and RP-04 with the flag off. | Same screen and behaviour. |
| RP-10 | SIM | Light and dark. | Keyboard appearance matches the theme on both fields. |
| RP-11 | EMU DEVICE | Android: open the `elorated://` link. | The reset screen opens. |

### 4.11 Theme (not flagged, PM2)

| ID | Tags | Steps | Expected |
|---|---|---|---|
| TH-01 | SIM EMU | Fresh install, phone light. Launch. | Light (Paddock) from the first themed frame: Auto is the default; no dark frame between the splash and the app (the native splash itself stays dark, known). |
| TH-02 | SIM EMU | Same with the phone dark. | Dark (Void). |
| TH-03 | SIM | Stored Light, phone dark: kill and relaunch. Then stored Dark, phone light. | The stored choice from the first frame; the gate opens well under 400 ms. |
| TH-04 | SIM | Welcome Appearance switch: Auto, Light, Dark. | Each tap dips through the old theme's void (about 100 ms out, 100 ms in), the select haptic plays (device), and the choice persists across a relaunch. `theme_changed {preference, surface: "welcome"}` once per real change, after the choice is saved. |
| TH-05 | SIM | Profile > Account theme row. | Auto, Light, Dark in that order (Contrast, Sun, Moon icons), radios; shows Auto on a fresh install. `theme_changed {surface: "profile"}`. |
| TH-06 | SIM | Light to Auto on a phone that is light (unchanged). | Light or Dark to Auto always runs the dip (the phone cannot be read under an override); on a light phone the dip through the light void shows no visible flash. |
| TH-07 | SIM | Dark to Auto on a dark phone; then switch the phone to light. | The veil lifts in the dark void (no appearance event); the later phone change cuts to light with no extra dip. |
| TH-08 | SIM | Under Light, change the phone appearance; then choose Auto. | The app stays Light while overridden; Auto follows the phone's new setting. |
| TH-09 | SIM EMU | Status bar and keyboard in both themes on Welcome, Email, every step and Reset. | Status bar readable; `keyboardAppearance` matches. |
| TH-10 | EMU | Android: switch theme quickly twice. | No stuck veil: the 300 ms swap timeout lifts it even on a slow re-render. |

### 4.12 Accessibility and motion

| ID | Tags | Steps | Expected |
|---|---|---|---|
| AX-01 | SIM EMU | Reduce Motion on. Change the theme on Welcome and Profile. | An instant cut, no dip. Every other motion on the flow is still (no ambient loop). |
| AX-02 | SIM EMU | Largest Dynamic Type / font scale 2.0. Walk Welcome to You're in. | No clipped copy; the StepBar counter "N OF 4" stays on one line, pips shrink; the CTA bar never hides a field; the 1500 numeral fits. |
| AX-03 | SIM | iPhone SE (1st gen, 320 pt) simulator at the largest accessibility size. | StepBar: "4 OF 4" on one line, no overlap. |
| AX-04 | DEVICE | VoiceOver: Agreement, tap Agree with a box unticked. | Focus lands on the first unticked box and reads its label plus ", Tick both boxes to continue" (with Speak Hints off too; with hints on, "Required" follows); one reading, not cut off, the error never twice. |
| AX-05 | DEVICE EMU | TalkBack: same flow, double tap twice. | Focus on the first unticked row each time with the same reading. If TalkBack does not move focus, file it (fix idea: a short delay before focusing, as drift-prompt-sheet does). |
| AX-06 | DEVICE | VoiceOver on Welcome's Appearance switch, Profile theme row, gender, unit toggle, gym radio rows, name rows, the date chip. | Radiogroup "Appearance" with radios "Auto appearance, matches your phone", "Light appearance", "Dark appearance" and checked state; the date chip reads "Date of birth, Mar 14, 1996" (with the chosen date); gender and unit toggles are radios; gym rows are radios. |

### 4.13 Android keyboard with the pinned CTA

The PinnedCtaBar lifts itself on Android because the app is edge-to-edge; its lift is the distance from the keyboard top to the physical screen bottom.

| ID | Tags | Steps | Expected |
|---|---|---|---|
| KB-01 | EMU | Pixel-class emulator API 34 or 35, 3-button navigation. Email screen, focus a field. | The bar's bottom edge sits on the keyboard top: Continue fully visible, no gap larger than the 10.5 pt padding. |
| KB-02 | EMU | Same with gesture navigation. | Same. |
| KB-03 | EMU | With the keyboard open, show or hide the suggestion strip, or switch to the number pad (Your game weight). | Known limit: on API 30+ RN only re-sends the keyboard event on visibility changes. If the bar mis-sits after a height change, file it (follow-up: a WindowInsets listener). |
| KB-04 | EMU | API 29 or lower emulator. | Same as KB-01 (legacy path). |
| KB-05 | EMU | Split screen (multi-window). | Note the result: the screen height can overshoot in multi-window. |
| KB-06 | EMU SIM | Every step with fields (Email, About, Game, Train, Reset): focus the lowest field. | The scroll view pads by the bar's height; no field is hidden behind the bar. |

## 5. Compatibility matrix (spec 6.6)

"Old build" is a bundle from before this epic (section 2.4 step 5 on the simulator; the store or TestFlight runtime 1.1 build on a device). "New build" is the worktree under test.

| ID | Tags | Build | Flag | Steps | Expected |
|---|---|---|---|---|---|
| M-01 | SIM | Old | off | Fresh install, sign up. | Old flow as today. |
| M-02 | SIM | Old | on | Fresh install, sign up. | Old flow as today (old bundles never call `get_public_flags`). |
| M-03 | SIM | New | off | Fresh install, sign up; check theme and reset. | Old flow; theme defaults to Auto and the Profile row says Auto; the reset screen works. |
| M-04 | SIM | New | on | Fresh install, sign up. | New flow. |
| M-05 | SIM | New then old | on | Accept Agreement in the new flow, then open the account in the old build (same stack). | Old wizard skips its ToS step (legacy ack) and prefills saved fields. |
| M-06 | SIM | Old then new | on | Accept ToS in the old build, quit, then sign in on a fresh new-build install. | Agreement once, then resume at the first missing field. |
| M-07 | SIM | Either | either | Pending athlete with every field but the gym. | Finishes at its gym step. |
| M-08 | SIM | Old write | on | Activate the athlete through the old flow, then open the new build. | The resolver sees active and goes Home; no You're in; the push hold was never set, so push behaves as today. |
| M-09 | SIM | Old | on | Sign in on the old build with an athlete activated in the new flow. | Home. |
| M-10 | SIM | Old | on | Use the old build for a full signup while watching Postgres logs. | It calls none of the new RPCs (`get_public_flags`, `record_legal_acceptance`, `get_my_legal_acceptance`). |
| M-11 | SIM | New | off and on | Open an invite link in each flag state. | The pending invite is stored either way; only the signup route differs (3.1). Claim unchanged. |
| M-12 | SIM DEVICE | Old and new | either | Open a reset password link on each. | New build: the reset screen in both flag states. Old build: rewritten to Login as today. |

## 6. Analytics checklist (spec section 10)

Run with `EXPO_PUBLIC_POSTHOG_KEY` set to the DEV project and `EXPO_PUBLIC_POSTHOG_DEV=1` (section 2.4), and watch PostHog's live events for the test device. No names, emails or free text may appear in any property.

| ID | Event | Props to check | Fired by |
|---|---|---|---|
| AN-01 | `signup_flow_resolved` | `flow` legacy or gk; `source` override, remote, cache, default, or latch (the latch overrode the flag: flag on, an old-flow signup kept on the old flow) | Once per launch for a signed-out or pending user (F-01, F-03, F-05, F-06, F-07; `latch` in L-03). |
| AN-02 | `onboarding_step_viewed` | `step` welcome, email, agreement, about, game, train, done; `step_index` 0 for welcome, email and done, 1 to 4 for the counted steps; `has_invite` | Each new-flow screen mount (E-01 to TR-02; I-02 for `has_invite: true`). |
| AN-03 | `signup_consent_accepted` | `error_shown` true or false | Agreement accepted (AG-01 then AG-02, and AG-02 alone). |
| AN-04 | `push_priming_choice` | `choice` turn_on or not_now | You're in (TR-06, TR-07). The OS result stays `push_permission_result`. |
| AN-05 | `theme_changed` | `preference` system, light or dark; `surface` welcome or profile | Only after the choice is saved, once per real change (TH-04, TH-05). |
| AN-06 | `athlete_activated` | `source: "onboarding"`, `free_agent` | Finish (TR-02, TR-03). |
| AN-07 | `signed_in` | `surface: "welcome"` | SSO on Welcome (S-04). |
| AN-08 | `signup_submitted` | same props as the old screen | New Email screen (E-01). |
| AN-09 | Screen views | `/onboarding/*` paths | Picked up automatically from `useSegments()`. |

## 7. Consolidated device QA list

These checks come from the slice handoffs (S3 to S9) and cannot be proven in unit tests. Tags as above.

**Theme (S3)**
- D-01 [SIM DEVICE] Cold launch with stored light, and stored dark, against the opposite phone setting: no wrong-theme frame; the restore gate opens well under 400 ms.
- D-02 [SIM DEVICE] Dip visuals: Light to Auto on an unchanged phone (about 500 ms of void) and on a phone changed while the override was applied.
- D-03 [EMU DEVICE] Android slow re-render: the 300 ms swap timeout lifts the veil.
- D-04 [DEVICE] Launch while the app is not yet active (for example from a notification): the 400 ms cap still opens the gate.
- D-05 [DEVICE] Select haptic on the Welcome switch; the hitSlop band (6 pt above and below) catches near-miss taps.

**Kit (S4)**
- D-06 [EMU] KB-01 to KB-05 (Android keyboard lift, both navigation modes, suggestion strip and number pad, API 29, split screen).
- D-07 [DEVICE EMU] AX-04 and AX-05 (VoiceOver and TalkBack focus on the unticked Agreement box).
- D-08 [SIM] AX-03 (StepBar on a 320 pt iPhone SE at the largest text size).

**Welcome, Email, Agreement (S5)**
- D-09 [DEVICE] Apple button in light and dark.
- D-10 [SIM EMU] Email keyboard with the pinned bar (E-05).
- D-11 [SIM] ThemeSwitch on Welcome (TH-04); Sign out from Agreement (AG-04); Login prefill after "Sign in instead" (E-03).
- D-12 [SIM] Confirmations-on fallback (E-04); the `no_athlete` terminal copy (AG-06).

**About you, Your game (S6)**
- D-13 [SIM EMU] Decimal pad with the pinned Continue visible on iOS and Android (GA-05).
- D-14 [SIM EMU] Date of birth sheet opened while a name field has the keyboard (AB-03).
- D-14b [DEVICE, required before the OTA] Date of birth wheels on a real iPhone: the label matches the wheels at rest, Done mid-spin saves the label's date, Done never waits, a first open saves nothing untouched (AB-05, AB-05b, AB-05c; jits-643p.12, jits-643p.19).
- D-15 [DEVICE] VoiceOver on the name rows, the date chip ("Date of birth, Mar 14, 1996"), the unit toggle and the gender radios (AX-06).
- D-16 [DEVICE] Google photo preset and Remove on a real Google signup (S-01, S-02).
- D-17 [SIM] Mono font on the weight input; the lbs/kg toggle round trip (GA-03).

**Where you train, You're in (S7)**
- D-18 [SIM EMU] Keyboard versus Finish (jits-c649, TR-05).
- D-19 [SIM] Use my location opening Search gyms by itself (InteractionManager, 1 s iOS fallback) (TR-01).
- D-20 [SIM] The add-gym pane inside the overlay modal (TR-03).
- D-21 [DEVICE] The OS push prompt after Turn on, never over You're in (TR-06); Not now re-asks after the first match exit, cap 4 days from Finish (TR-07).
- D-22 [DEVICE] Radio group and radio rows with VoiceOver on Where you train.
- D-23 [SIM] Risk: the flag flips off between Finish and You're in. Expected: Finish has already activated; You're in may be skipped (the resolver sends an active athlete Home). Record what happens.

**Reset password (S8)**
- D-24 [DEVICE] Confirm the PRODUCTION Supabase redirect allowlist has `elorated://reset-password` (jits-by0) before relying on it.
- D-25 [DEVICE] Real inbox, cold and warm link, "For {email}", Show, the 8-character error, save toast, Home (pending athlete: resolver or `/profile-setup`, flag on and off), sign in with the new password (RP-01 to RP-04).
- D-26 [DEVICE] Reused link and a link older than 1 hour (RP-05); other-account link (RP-06, RP-07); "Back to Home" label (RP-08).
- D-27 [DEVICE] Light and dark keyboard appearance (RP-10); Android `elorated://` link (RP-11).
- D-28 [ops] Hide My Email users: the relay sender registration (SPF, DKIM) is an ops item, not code; note whether the mail arrives.

**Invite path (S9)**
- D-29 [SIM DEVICE] The invite banner layout on small phones (iPhone SE, a 360 dp Android).
- D-30 [SIM] Pick a different gym opens search (I-03).
- D-31 [SIM] Kill and relaunch mid-flow with an invite (I-05), including up to 3 s of loading on a relaunch at Train and the 10 s attribution cap (I-06).
- D-32 [SIM] A code invite across a long signup: the 30-minute code TTL.
- D-33 [SIM] The claim runner's setup step routes to the new flow when the flag is on and to `/invite-setup` when off.
- D-34 [SIM] Hand-typed `elorated://invite-setup` (I-10, known gap).

## 8. Owner phone pass (covers jits-3eeg.12, the never-recorded light pass)

**Order:** this pass runs BEFORE the production flag goes on (section 9 comes after it). The production `signup_gk` row stays off throughout; the new flow is forced on only for this one build.

**Build:** a development or preview build carrying this JS, with `EXPO_PUBLIC_SIGNUP_GK=true` set for that build only (the override ignores the remote flag, spec 6.1). Never set the override in the EAS `production` environment or in any build or OTA that reaches other users.

**Backend: an owner decision.** There is no staging environment, so the choice is one of these two. Record which one was used on jits-643p.9.

- **Option A, production backend, override on this one build.** Point the build at production (the EAS `production` environment's Supabase URL and anon key). Needs jr_be-zbl4 applied in production first (section 9 step 1): without `record_legal_acceptance` and `get_my_legal_acceptance` the flow stops at Agreement. Real Apple or Google sign-in, real inbox and real push all work. Cost: every signup in the pass creates a real production account and real rows (`athletes`, `legal_acceptances`, auth users). They must not stay: after the pass, retire every throwaway account (the team's test-account cleanup, anonymise or delete) and confirm no test account is left in production rankings or lists. The production flag itself is untouched.
- **Option B, the local stack.** Point the build at the local stack over the LAN (`EXPO_PUBLIC_SUPABASE_URL=http://<Mac LAN IP>:57921`, the phone on the same network; section 2.1 and 2.4). Nothing touches production. Limits: the reset mail lands in Mailpit, not a real inbox (step 5 becomes a Mailpit check); native Apple and Google sign-in are configured in the local `config.toml` but are not proven on a phone against it; push tokens register against the local database only.

Run it once with the phone in light and once in dark (Auto), with throwaway accounts:

1. Fresh install (delete the app; on iOS the old session may survive in the keychain, so sign out first).
2. Welcome in the phone's theme; flip the Appearance switch through all three; back to Auto.
3. One full signup with Apple (or Google), every step, You're in > Turn on notifications; then a second throwaway with email and Not now.
4. Kill and relaunch once mid-flow.
5. Forgot password with a real inbox; reset; sign in with the new password.
6. Profile > Account theme row: Auto, Light, Dark; kill and relaunch on Light and on Dark.
7. Spot check the light theme across Home, Arena, Film, Rankings and Profile (the jits-3eeg.12 surfaces: splash variants in light, sheets and modals with Reduce Motion, switches, button variants including busy and disabled, dense screens). File anything off as beads.

Record the pass on jits-643p.9 and on jits-3eeg.12 (`bd update <id> --append-notes ...`), including the backend option used and, for Option A, that every throwaway account was retired.

## 9. Launch check (production)

After the simulator and device runs are green and findings are filed:

1. Confirm jr_be-zbl4 is applied in production (`supabase migration list --linked` from jr_be) and `select public.get_public_flags();` returns `{"signup_gk": false}`.
2. Confirm the OTA carrying this epic is live on the production runtime.
3. Flip the production row on with the audited path (`admin_set_feature_flag('signup_gk', true)` or the admin MCP tool), cold start the team's phones twice (the first cold start may still read the cached off), and run steps 2 to 4 of section 8 on a store or TestFlight build with no override (this time the remote flag decides). Retire any account this creates, as in section 8 Option A.
4. Revert drill: flip it off, cold start, confirm Login (old flow) on the next launch; flip it back on.

## 9a. Cleanup before any OTA

QA leaves local files that an OTA publish would read. Before any `eas update` from a worktree used for this runbook:

1. Move `apps/mobile/.env.local` (and any `apps/mobile/.env`) aside, for example `mv apps/mobile/.env.local /private/tmp/signup-gk-env.local.bak`. `eas update` inlines `EXPO_PUBLIC_*` values from these files into the bundle; left in place they would ship the local stack's URL and key, or the `EXPO_PUBLIC_SIGNUP_GK` override, to every user.
2. Make sure no `EXPO_PUBLIC_SIGNUP_GK` is exported in the publishing shell (`env | grep EXPO_PUBLIC_`).
3. Revert the S1 worktree's local `supabase/config.toml` edits (section 2.1) if that worktree is going to be committed from.
4. Then follow the normal OTA rules (CLAUDE.md "Production state and release history": `--environment production`, verify the manifest `extra` against the previous group).

## 10. Gates for the code in this slice

`npm run typecheck`, `npm run test` (rerun any timeout alone with `--runInBand`), and `cd apps/mobile && npx expo export --platform ios --no-bytecode` must pass before this slice is merged.
