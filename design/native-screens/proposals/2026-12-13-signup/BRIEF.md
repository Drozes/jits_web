# Signup flow options (proposal, 2026-12-13)

## Why

Mattie (owner) went through signup on a phone and it "doesn't feel great": space is badly used, and
making someone view the whole Terms is heavier than the common pattern (a checkbox, with the Terms
openable on demand). Signup is a core flow, more people go through it every week, and it should work
very well. The owner asked for an artifact with a few options for the whole signup flow, not only
the Terms step. This proposal is that artifact: a new page "Proposed (Dec 13 signup)" on the
"ELO RATED Native Screens" canvas, with one row per option.

## Source of truth for the current flow

The local `development` checkout is stale. Draw "today" from `origin/development` (Option E private
gyms at signup is merged there and on `main`). Read files with
`git -C /Users/msponagle/code/EloRated/jits_web show origin/development:apps/mobile/<path>`.
(A copy may also exist at `/private/tmp/claude-501/s/069055864610/scratchpad/dev/apps/mobile/`.)

Key files: `app/(auth)/login.tsx`, `app/(auth)/signup.tsx`, `app/profile-setup.tsx`,
`app/invite-setup.tsx`, `components/profile-setup/{setup-wizard,wizard-progress,tos-step,identity-step,training-step,signup-location-card,gym-picker,date-of-birth-picker}.tsx`,
`components/legal/{terms-key-points,legal-links}.tsx`, `lib/legal/legal-copy.ts`,
`components/ui/elo-system/{button,plate,wordmark}.tsx`, `components/layout/app-header.tsx`,
`lib/tokens.ts`, `tailwind.config.js`, and `TERMS.md` (Key points, lines 9 to 22; Section 5).

Tokens (dark, code wins): page #0D0F14, panel #13151B, plate/input #1E222B, plate bright #262A34,
ink #E8EDF2, ink-2 #9CA3AF, ink-3 #8D929D, CTA red #E63946 (label #0D0F14), red text #EC6A74,
positive #22C55E, amber #F59E0B, hairline rgba(107,114,128,0.45), hairline-strong
rgba(107,114,128,0.62). Fonts: Bebas Neue (wordmark), DM Sans 700 (headings, UPPERCASE button
labels, tracking 1.12), Inter (body), JetBrains Mono (caps step labels). Button height 56, radius 3.
Plate radius 4, padding 16. Input radius 2, ~44 px tall. Field labels DM Sans Bold 10 px caps,
tracking 2.52, ink-3. Selected state is plate-bright + ink check, never red. One red button per
screen. 390 x 844 phone frame.

## Today's flow (normal path)

Login (hero wordmark, email/password, Sign in, Apple, Google, "Register") -> Signup "Step 1 of 2 /
Account" (Apple + Google plate, "Or sign up with email", email, password, confirm, Continue; CTA at
the fold) -> optional "Check your email" -> Setup wizard modal "Step 1 of 3 Terms of Service"
(328 px nested scroll box of the Terms' key points, two link rows, 4-line checkbox label,
I Acknowledge at y~870, off screen, Exit) -> "Step 2 of 3 Who Are You" (first, last, gender
chips, DOB, weight lbs, Instagram; first name autofocuses; Continue at y~1020) -> "Step 3 of 3
Where You Train" (location card, City, Home Gym picker with new gym pane, Gym Instagram, Get Started)
-> Home, where the iOS push prompt fires immediately with no explanation.

Invite path: link or code -> Signup (banner, no confirm password) -> one long "Your Profile" page
(280 px Terms scroll box, links, checkbox, then the whole identity form, inviter gym choice, Get
Started) -> claim runner (match or Arena).

## Problems found (ranked; the options must say which they fix)

1. Age 16 vs 18 shown on consecutive screens (Terms say 18+, DOB picker says "at least 16"). PR #144
   moves code to 18. Draw every option with 18: "You must be at least 18 to compete."
2. Password reset and email confirmation dead-end in the app (no reset screen; confirm link lands on
   Login and does not sign in). Bead jits-r75.12.
3. Primary CTA below the fold on every step; no pinned bottom bar.
4. Invite setup: Get Started is enabled with the waiver unchecked and then silently does nothing.
5. Nested scroll box for the Terms key points on the first screen a new user sees.
6. Step counters disagree: "1 of 2" on Signup, then "1 of 3" in the wizard, none on invite.
7. Asking a lot before any value: city required before gym, weight in lbs only, gender binary with no
   skip, Instagram on the core identity page; invite path never collects city, so data differs.
8. Autofocus raises the keyboard over a ~730 px form.
9. Wizard data lives in memory (killed app loses it); setup is a modal that may swipe-dismiss; Back and
   Sign out sit below the primary action.
10. The two paths look and order things differently (waiver first on invite, own step on normal).
11. Push prompt fires on arrival at Home with no priming.

## The consent decision (legal research summary; research, not legal advice)

An unchecked checkbox with linked Terms is clickwrap, the strongest form of assent in Ontario and the
US (Rudder v. Microsoft; Meyer v. Uber; Berman v. Freedom Financial). The negligence waiver in
Section 5 is the exception: Ontario applies a "reasonable notice" test to onerous terms (Tilden;
Crocker; Isildar v. Kanata Diving; Loychuk in BC), so a waiver that sits only behind a link is the
weak point. The safe lighter design is a short, visible, plain-language waiver line on the consent
screen, ideally with its own checkbox, the full Terms one tap away, an agreement-signalling CTA
("Agree and continue") right under it, and the accepted version and time recorded (jits-rog5.2). No
source requires a separate checkbox; it is a risk-reduction choice. An Ontario lawyer should review
the final consent screen and the Section 5 wording.

Consent layouts, safest first: (1) two unchecked boxes, Terms+Privacy and a plain-language waiver;
(2) one box with an always-visible 2 to 3 line waiver summary above it; (3) "By continuing you agree
to the Terms and Privacy Policy" on the account screen plus a separate waiver checkbox later, just
before the first match (only safe if no athlete-to-athlete activity can happen first); (4) one box,
links only (the owner's first idea; weak for the waiver); (5) no box at all (not recommended).

Plain-language waiver line to use (draft):
"Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes
and ELO RATED from claims, including for negligence. Read Section 5." ("Section 5" is a link that
opens the Terms at Section 5 in the existing legal sheet.)

## Options to draw (one canvas row each)

Every option row starts with a small header card (option name, one-line idea, which problems it fixes,
legal safety rating, effort: S/M/L, OTA-only or needs a build), then the phone screens left to right
in flow order. All screens: pinned bottom CTA bar above the home indicator, one red button, a single
consistent progress indicator that counts the same steps on both paths, nothing important below the
fold at 844 px, keyboard shown on the screens where it would be up (draw at least one screen per row
with the keyboard raised so the pinned CTA rides above it).

- **Row 0, Today (reference).** Redraw the current normal path faithfully from code at 390 x 844 and
  mark the fold line at y=844 on each tall screen so the off-screen CTAs are visible. Screens:
  Signup, Terms step (full height, fold marked), Who Are You (full height, fold marked), Where You
  Train, and the invite "Your Profile" page (full height). Red numbered pins keyed to the problem list.

- **Row A, Tidy (lowest change).** Same steps and order. Signup gets SSO first and a pinned Continue.
  The Terms step becomes a short consent screen: header "Before you step on the mat", the
  plain-language waiver card, checkbox 1 "I agree to the Terms of Service and Privacy Policy" with
  both names as inline links, checkbox 2 "I accept the injury waiver and release (Section 5)",
  pinned "AGREE AND CONTINUE", small "Exit" text link in the header. Who Are You and Where You Train
  keep their fields but get pinned CTAs and no autofocus. One counter: "Step 2 of 4" style across
  Account, Agreement, You, Gym. Invite path uses the same consent screen.

- **Row B, Consent on the account screen (fewest screens).** The Terms step disappears. The account
  screen carries consent right above its pinned Continue: the one-line waiver summary (layout 2) and
  one checkbox with inline Terms / Privacy links, label naming the waiver; the Apple and Google
  buttons are disabled until it is ticked, or tapping them first shows the tick needed. Then "You"
  (first name, last name, date of birth only) and "Your game" (gender, weight with lbs/kg toggle,
  optional Instagram moved here) and "Where you train". Show the error state where the user taps
  Continue without ticking (the box row shakes and turns attention, with "Tick the box to continue").

- **Row C, One thing per screen (most polished, more screens).** Very short screens, one question
  each, big type, pinned CTA, auto-advance where it makes sense: Welcome/value screen ("What's your
  number?" with the rating idea and Apple / Google / email), Agreement (layout 1, two boxes),
  Name, Birthday (DOB with the 18+ rule), Gender + weight, Where you train (location card first),
  then a "You're in" screen that primes push notifications before the OS prompt
  ("Get told when someone challenges you" with Turn on / Not now). Progress is a thin segmented bar
  at the top.

- **Row D, Invite path redesign.** Show how the chosen pattern applies to an invitee: Signup with a
  banner that names what they're accepting, the same consent screen as Row A/C (not a long page),
  a short "You" screen, the inviter gym choice ("Join {first name} at {gym}" preselected), then the
  claim. Fixes the silent disabled-button bug by design.

- **Row E, Consent variants side by side.** Five phones, one per consent layout (1 to 5 above), each
  captioned with its legal safety (High / Good / Depends / Weak / Not recommended) and friction
  (taps, lines of text). Layout 3 shows both moments: the account-screen line and the later
  pre-first-match waiver sheet.

- **Also on the page:** a "00-Signup-Map" board at the top left: the problem list with which option
  fixes each, the recommendation, and the open questions below. Recommendation to state: Row B's
  structure with Row C's polish where cheap (pinned CTAs, push priming, one counter), and consent
  layout 1 or 2, pending a lawyer's look. Fix problems 1, 2 and 4 regardless of the option chosen.

Sample data: email `alex@example.com`, name Alex Moreau, DOB Mar 14 1996, 165 lbs, city Toronto,
ON, gym "Toronto BJJ Academy". Inviter: "Sam" at "Toronto BJJ Academy".

## Open questions to list on the map board

1. Consent: two checkboxes (safest) or one checkbox with a visible waiver line?
2. Can anything athlete-to-athlete happen before the consent step? (Decides whether layout 3 is
   possible.)
3. Keep city required at signup or make it optional (bead jits-r75.6)?
4. Add kg, and a "prefer not to say" or skip for gender, or keep brackets strict?
5. (Answered: prod has `mailer_autoconfirm: true`, so email signup needs no confirmation; the
   confirm screen shows "Account created" and sends the user back to Sign in. Every option should
   sign the user straight in after Continue instead.)

## Addendum (2026-12-13): profile photo in signup (Row F)

Owner request: include the athlete's photo (avatar) in the signup flow, especially because for SSO
we plan to preset it. Per the canvas rule "new row per iteration", existing option rows are NOT
edited; this is a new Row F drawn on the recommended structure (Row B's steps), plus a one-screen
variant for Row C and the invite path.

Facts from code (origin/development):
- Today a photo can be added from the Profile tab avatar or in Edit Profile; signup never asks.
  (Profile tab: `app/(app)/(tabs)/profile/index.tsx`, the `ProfileHeader` avatar wired to
  `useProfilePhotoUpload().changePhoto`, commit 4a9f103e. Edit Profile:
  `components/profile/profile-photo-editor.tsx`, shown only when `isEditing` in `app/profile-setup.tsx:81`.)
- `lib/profile/use-profile-photo-upload.ts`: library pick with a square crop (no camera), upload to
  `athlete-photos/{athleteId}/profile.jpg` with a `?v=` cache-bust, 5 MB max, JPEG/PNG/WebP.
  Literal copy: "Add photo" / "Change photo" / "Remove", "Uploading...", "Removing...",
  "Photo updated", "Photo removed", "Couldn't update your photo. Try again.",
  "That photo is over 5 MB. Choose a smaller one.", alert "Allow photo access" /
  "Turn on photo access for ELO RATED in Settings to choose a profile photo." with
  "Not now" / "Open Settings"; sheet title "Profile photo", "Choose from library", "Remove photo".
- `athletes.profile_photo_url` is client-writable and may hold a storage key or an SSO URL
  (`packages/shared/src/api/friends.ts` comment). With no photo, `ProfileAvatar` shows initials.
- Google sign-in returns a profile picture in the user metadata; Apple returns no photo.

Row F screens (Row B's step counter "Step 2 of 4 · You"):
- F-00 header card: idea "Your face on the mat: preset from Google, one tap for everyone else";
  optional, never blocks Continue; fixes nothing on the numbered list (it is a new ask), effort S/M,
  OTA (expo-image-picker is already in the binary) + a decision on SSO photo storage.
- F-01 Google signup, You step: large avatar (about 96 px, round, it is a photo) at the top showing
  the Google photo, small caption "From your Google account", ghost "Change" and "Remove"; first and
  last name prefilled; DOB below; pinned Continue.
- F-02 Apple or email signup, same step: initials avatar "AM" with a camera badge, ghost "Add photo",
  helper "Optional. Athletes see it in the Arena and on rankings." Continue still enabled.
- F-03 The photo sheet: "Profile photo" with "Choose from library", "Take a photo" (proposed: today
  library only; mark it proposed), "Remove photo" (only when one is set).
- F-04 Uploading and done: avatar with a progress ring and "Uploading...", then the toast
  "Photo updated". Note: the upload needs the pending athlete row id, which exists by this step.
- F-05 Errors: the 5 MB message inline under the avatar, and the photo-access alert drawn as the
  system alert with the literal copy.
- F-06 Row C variant: a dedicated one-question screen "Add your photo" (big avatar, "Choose photo",
  text link "Skip for now"), for Google users preset with "Looks good" as the CTA and "Change" link.
- F-07 Invite path (Row D's You step with the avatar on top), Google-preset example.

Map board: add Row F to "Rows on this page" and an open question 6: "SSO photo: the owner approved
storing the Google picture's URL on Dec 9 (jr_be-y19i). Revisit: copy it into our athlete-photos
bucket instead (stable if Google's URL changes)? Apple has no photo, so Apple users always get the
Add photo path."

## Addendum (2026-12-15): Row G, L4 "Clean Light" with the Dec 13 updates

Owner request: bring look L4 "Clean Light" from the separate exploration canvas
("ELO RATED Signup: 6 Fresh Looks", source `../2026-12-15-signup-looks/`, boards `project/L4-*.dc.html`,
generator `generators/l3l4/l4.py`, notes `NOTES-L3-L4.md`, `FIXES.md`) onto this page as a NEW row,
Row G, with the Dec 13 updates applied. Existing rows stay byte-identical (canvas rule: new row per
iteration); the Map gets a Row G line.

Row G boards, all in L4's visual language (light, Inter, large titles, 4-segment "N of 4" bar, red only
on the one action), same sample data, age 18, verbatim waiver line, unticked boxes:
- G-00 header card (Dec 13 header-card style, like A-00..F-00): idea "Clean Light look on the Dec 13
  flow", which Dec 13 problems it fixes, legal safety (consent layout 1, two boxes), effort, ships OTA
  (light mode on these screens only; the rest of the app stays dark: flag as an open question).
- G-01 Welcome (L4-01).
- G-02 Agreement (L4-02, consent layout 1).
- G-03 Agreement error: tapped "Agree and continue" without both ticks; never silently dead (Dec 13
  B-02 rule): attention edge on the unticked box(es) and "Tick both boxes to continue", no shake
  needed (or a Reduce-Motion-safe one), VoiceOver note in the caption.
- G-04 You, Google signup (L4-03): photo preset from Google, Change photo, Remove; caption with the
  Row F facts (server saves the Google URL, jr_be-y19i; Remove is final).
- G-05 You, Apple or email signup: initials plate "AM" with Add photo, optional, Continue enabled.
- G-06 Your game, keyboard up (L4-04).
- G-07 Where you train (L4-05).
- G-08 You're in + push priming (L4-06).
- G-09 Invite path: the same Agreement and You steps apply; draw the invite Welcome/account screen with
  the banner "Your training partner challenged you. Create your account to accept." and the inviter
  gym choice ("Join Sam at Toronto BJJ Academy" preselected, "Free agent (no gym)").
- G-10 Reset password: the screen the reset link opens (fixes Dec 13 problem 2): "Choose a new
  password", new password field with show toggle, "At least 8 characters", red "Save password", and a
  success state note in the caption ("Password updated", signed in). Caption: needs the deep link
  `elorated://reset-password` to route here and the recovery token to be consumed (bead jits-r75.12).

Captions on each board say which L4 board it comes from or that it is new, and mark proposed
behaviour as proposed.

## Addendum (2026-12-18): Row G·K, Option G on our design kit (light and dark)

Owner request: Option G (Row G, look L4 "Clean Light") is the favourite but was drawn in a palette and type
outside the ELO RATED design kit. Row G·K redraws every Row G screen with the kit only, once in the light
theme (Paddock) and once in the dark theme (Void), as two NEW rows under Row G. Row G and every earlier row
stay byte-identical (canvas rule: new row per iteration).

What stays: the ten screens, their order, copy (verbatim), sample data (Alex Moreau, Mar 14 1996, 18+, Sam at
Toronto BJJ Academy, Toronto ON, 1500), the verbatim waiver line, unticked boxes, and G's UX: one "N of 4"
counter, a pinned CTA that rides above the keyboard, consent layout 1, the never-silent error, the Google photo
preset and Add photo, location first, push priming on You're in, the invite path and reset password.

What changes (the skin only), all values from `apps/mobile/lib/tokens.ts` (origin/development):
- Colour: page `void`; groups, inputs and cards `plate` with a `hairline` edge; selected rows and segments
  `plate-bright` + `hairline-strong` + an ink check (never red); text `ink` / `ink-2` / `ink-3`; errors
  `negative` (G-03's amber became negative: amber is for draws and waiting); `signal-red` only on the one CTA
  fill (label `on-signal`) and the WizardProgress pips; the disabled CTA is the kit Button's opacity 0.5.
- Type: titles DM Sans 700 at headline-2xl 30/36 (G's 34 and 48 px Inter are off the scale); body Inter
  400/500; caps labels JetBrains Mono 700 micro; button labels DM Sans 700 caps; every number in mono
  (1500 at display-96, the weight, the date of birth); the Bebas wordmark stays.
- Shape: radius 2 / 3 / 4 (8 max), square avatars, gutter 16, kit spacing; no shadows or gradients.
- Apple and Google keep their brand styling (Apple black on Paddock, white on Void, as AppleSignInButton
  follows the resolved scheme); the iOS status bar and number pad match the theme.

New patterns that need a kit card: inset form group, full-width segmented control, pinned bottom CTA bar,
consent block, group-level error line, push-priming card, 112 px avatar with photo source line, and the
one-row step bar with back chevron and "N of 4".

Contrast: every text pair passes 4.5:1 (3:1 large) in both themes. The one flag is the kit's own: an unticked
checkbox's `hairline-strong` edge is 2.23:1 on `void` in both themes, below the 3:1 mark floor. It is drawn AS
SHIPPED (tos-step.tsx, selection.tsx); moving it to an `ink-3` edge (6.40:1 Paddock, 6.14:1 Void) is a kit and
code decision, flagged on the option card and not made here.

Files:
- `gen_row_g_kit.py`: one set of screen functions parameterised by a theme dict (light and dark tokens), with
  self-checks (stray colours per phone against that theme's tokens, light/dark structure parity, copy parity
  with Row G, root size equals `$preview`, no em or en dashes, WCAG contrast per text and mark pair).
  Run `python3 gen_row_g_kit.py` (add `--shots DIR` for PNGs).
- `project/P-SU-GK-L-00-Option.dc.html` (option card, capped at Row G's G-00 height of 1853: headline,
  short explanation, what the kit changed vs G, new patterns, a one-line contrast summary and a pointer to
  GK-11) and `P-SU-GK-L-01` to `L-10` (Welcome, Agreement, Agreement-Error, You-Google, You-Add-Photo,
  Your-Game-Keyboard, Where-You-Train, Youre-In, Invite, Reset-Password).
- `project/P-SU-GK-11-Reference.dc.html` (1440 wide, the same dark card styling): the full L4 to kit
  mapping, type, shape and spacing, kept from G, colour check and contrast tables (Paddock and Void), side by
  side. It sits at the end of the light row (x 5834, y 17300; Row G's last board ends at 5754).
- `project/P-SU-GK-D-00-Option.dc.html` (short card, points at GK-L-00 and GK-11) and `P-SU-GK-D-01` to
  `D-10`, same names.
- `canvas-fragment-gk.json`: the 23 board entries (keys `h`, `page`, `title`, `w`, `x`, `y` only, as the
  live canvas; page `signup-dec13`, Row G's x positions, light row and GK-11 at y 17300, dark row at
  17300 + the tallest light-row board, GK-11 included, + 560), notes `su-row-9` and `su-row-10` (280 above
  each row), and the `order` (light row, GK-11, dark row) and `noteOrder` additions.

## Addendum (2026-12-18): Row G·K·T, the theme switch on Welcome

Owner decisions (Dec 18): the app theme defaults to System, our best guess of what the athlete wants, so
signup and the app follow the phone. A very light theme widget sits top right on the Welcome screen only: a
compact 3-way icon segmented control, Auto / Light / Dark, with the kit selection treatment (`plate-bright`
fill, `ink` glyph) plus a 1 pt `ink-2` edge on the selected segment; never red. A tap switches the theme at
once with a short fade (a crossfade or a dip, open question 3; an instant cut under Reduce Motion) and writes the same stored preference as Profile > Account >
Theme (`elo-rated-theme-preference`: system, light or dark): one setting, not two. It is not shown on any
later step. Row G·K·T sits under the G·K dark row (canvas rule: new row per iteration); every earlier row is
unchanged.

The control: three 44 x 32 pt segments (136 x 34 pt visible, 1 pt `hairline-strong` edge and dividers,
radius 2). Touch: hitSlop extends the Pressable's own bounds, and the Pressable is the 32 pt segment, so each
segment gets hitSlop 6 top and bottom: 6 + 32 + 6 = 44, a 44 x 44 pt target (the GKT-04 3x boxes are drawn
from the segment's edge). Build note: keep the control's container overflow visible (overflow hidden would
drop touches in the slop band on iOS), or put the hit area on a 44 pt container. Lucide Contrast, Sun and
Moon at 16 pt, stroke 2; unselected `plate` with an `ink-3` glyph; selected = `plate-bright` surface, `ink`
glyph and a 1 pt `ink-2` edge around the segment (`ink-2` is the kit's focused-input edge, decision 19). The
edge is the non-luminance cue: it carries the state at 3:1 or more in both themes (5.23 on `plate-bright`,
7.22 on `void`, 5.82 on `plate`, lowest of both themes), while the surface step (1.11) and the `ink-3` to
`ink` glyph step (2.65 to 2.86) are kept but stay below 3:1 on their own. This extends the kit's
compact-selection pattern (Chip, OutcomeToggle) and needs a kit card. Pressed is `plate-bright` with no edge
(a surface step, not the Profile row's opacity 0.7, which would drop the glyph to 2.80:1 on Paddock). On Welcome its 44 pt hit row is centred on the wordmark's line (57 to 101 pt from the
top), right on the 16 pt gutter, clear of the status bar and the title. Motion is Reactive: the selection
flips on the tap with the select haptic. TestFlight option: a true crossfade, a still of the old frame fades
1 to 0 over the new theme in `duration.fast` (240 ms) on `easing.brandOut`, like the Angle crossfade (needs
a snapshot module). OTA fallback: fade to the old theme's `void` over `duration.instant` (100 ms), swap the
theme, fade in from the new theme's `void` over `duration.instant` (existing tokens, no new literal). Under
Reduce Motion both are an instant cut. Both go in the Motion registry as one "Theme switch" row.
VoiceOver: the container is role radiogroup, label "Appearance"; each segment is role radio with
accessibilityState `{ checked }` only (no `selected`, which Fabric would announce as well). Labels are
self-describing: "Auto appearance, matches your phone", "Light appearance", "Dark appearance"; iOS does not
voice the radiogroup name, TalkBack does, so the labels carry the context. Icon-only, so Dynamic Type does
not resize it.

Open questions (shown on GKT-00, not decided): (1) existing athletes with no saved preference; the
recommendation is System for new installs and Dark for them until they change it in Profile, because today
the app forces dark before first paint (`app/_layout.tsx`), and Profile meanwhile highlights System for them.
There is no way to tell a new install from an existing athlete with no saved theme (the key
`elo-rated-theme-preference` is empty for both). Proposed: a one-time migration in this release writes
'dark' when the key is empty and a signed-in session already exists; new installs stay on System. That also
fixes Profile showing System while the app is dark. Build note: `theme-provider` restores the stored
preference after the first frame (`requestAnimationFrame`), so with System as the default someone whose
saved pick differs from the phone sees one frame of the phone's theme at launch; restore it before first
paint;
(2) one name and one look: Profile says System with a Monitor glyph in the order Light, Dark, System, this
switch says Auto with Contrast in the order Auto, Light, Dark; (3) a true crossfade needs a snapshot module
(a TestFlight build); the OTA-only dip through `void` (`duration.instant` each half) is the fallback. Also noted: no input sets
`keyboardAppearance`, so the iOS keyboard on later steps follows the phone, not the app, and the on-device
light pass (bead jits-3eeg.12) is still open while a System default puts a real share of athletes on Paddock
on day one.

Files:
- `gen_row_gkt.py`: imports `gen_row_g_kit.py`'s screen functions and tokens (never runs its main), adds
  the widget to `welcome(T)`, and self-checks: stray colours, the Welcome phone without the widget is
  byte-identical to GK-L-01 / GK-D-01 (and present in those board files), copy parity (the only new strings
  are the widget's accessible labels), Paddock/Void structure parity, board format, no em or en dashes, text
  contrast (4.5, 3 large) and widget mark contrast (3:1, including the selected `ink-2` edge on
  `plate-bright`, `void` and `plate`), the selected edge on the checked segment only, no clipping container
  around the switch, the state-cue rows staying below 3:1 (as the boards say), fragment keys, and no overlap with
  `canvas-fragment.json` or `canvas-fragment-gk.json`. Run `python3 gen_row_gkt.py` (add `--shots DIR`).
- `project/P-SU-GKT-00-Option.dc.html` (option card), `P-SU-GKT-01-Welcome-Light-Auto`,
  `P-SU-GKT-02-Welcome-Dark-Auto`, `P-SU-GKT-03-Welcome-Light-Picked` and
  `P-SU-GKT-04-Theme-Switch-Spec` (1440 wide: anatomy at 1:1 and 3x, every state in both themes, size,
  icons, motion, VoiceOver, Dynamic Type and the contrast table).
- `canvas-fragment-gkt.json`: five board entries at y 21549 (the G·K dark row's bottom, 20989, + 560), x 0,
  720, 1190, 1660 and 2130, note `su-row-11` at y 21269, plus `order` and `noteOrder`.
