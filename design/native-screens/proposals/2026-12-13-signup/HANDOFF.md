# Handoff: Proposed (Dec 13 signup) boards

Status: drawn and render-checked locally. Nothing has been published and nothing was written to the canvas. The main session publishes after an independent review.

## What is in this folder

- `gen_signup.py`: the generator. `python3 gen_signup.py` writes every board, measures each board's natural height with headless Chrome and rewrites it at that height. `--no-measure` gives a single fast pass at fixed heights; `--shots DIR` also writes a PNG of every board to DIR. The script asserts that no em dash, en dash or U+2015 appears in any board or title.
- `project/P-SU-*.dc.html`: 44 boards (1 map, 6 header cards, 37 phone boards). Each board follows the Design type format: the exact `support.js` line, the Google Fonts link in `<helmet>`, a root div whose width and height equal `$preview`, static markup only, inline SVG icons, no images or iframes.
- `canvas-fragment.json`: what to merge into `project/canvas.json`:
  - `page`: `{"id": "signup-dec13", "name": "Proposed (Dec 13 signup)"}`;
  - `boards`: 44 entries keyed by file name, each `{x, y, w, h, page, title}`, with titles prefixed "Proposed (Dec 13): ";
  - `order`: the 44 file names in row order;
  - `notes`: 7 `title1` row-title notes, `su-row-0` to `su-row-6`, each placed 280 px above its row with `maxW` equal to the row width.
  The layout has 80 px between boards in a row and 340 px between rows, and no two boards overlap (checked). The fragment carries only this page; it copies nothing from other pages. Merging is left to the main session: add the page to `pages`, the boards to `boards`, append `order`, add the notes, after a fresh read of the live canvas.json.
- `boards.json`: board ids, titles, rows and measured sizes.
- `COPY-DECK.md`: every on-screen string per board, extracted from the generated markup (the phone first, then the caption under it). Mono and caps labels are listed in source case; the boards set them in capitals with CSS.

## Rows, top to bottom

1. **Map** (`P-SU-00-Map`, 1440 wide). It holds:
   - the 11 problems as a table against Rows A to E, with problems 1, 2 and 4 tagged "Fix now";
   - the recommendation, as the brief words it;
   - "Rows on this page";
   - open questions 1 to 5, with Q5 answered: prod has `mailer_autoconfirm` on, and every option signs the user straight in after Continue;
   - the consent research summary, quoting the draft waiver line.
2. **Row 0, Today:** header card, plus R0-01 Signup, R0-02 Account created, R0-03 Terms, R0-04 Who Are You, R0-05 Where You Train and R0-06 the invite "Your Profile" page.
   - Everything is drawn from `origin/development` code with literal copy.
   - Tall screens are drawn at full content height, with an amber dashed "FOLD · 844" line and the area below it tinted.
   - Red numbered pins are keyed to the problem list, and each caption lists its pins.
3. **Row A, Tidy:** header card, A-01 Account, A-02 Agreement (consent layout 1, both boxes drawn ticked), A-03 You at rest, A-04 You with the keyboard up, A-05 Gym.
4. **Row B, Consent on the account screen:** header card (badged "Recommended base"), B-01 Account with consent, B-02 the error state ("Tick the box to continue", attention amber, with the shake described in the caption), B-03 keyboard up, B-04 About you, B-05 Your game (lbs/kg toggle, optional Instagram), B-06 Where you train.
5. **Row C, One thing per screen:** header card, then nine screens:
   - C-01 Welcome, C-02 Email (keyboard up), C-03 Agreement, C-04 Name (keyboard up);
   - C-05 Birthday (inline wheel, 18+), C-06 Gender and weight, C-07 Location ask, C-08 Gym;
   - C-09 "You're in", which primes push with "Turn on notifications" and "Not now".
   A thin 6-segment bar at the top replaces the step counter.
6. **Row D, Invite path:** header card, D-01 Signup with the "Sam challenged you" banner, D-02 the same consent screen in its error state ("Tick both boxes to continue"), D-03 a short You screen with the number pad up, D-04 "Join Sam at Toronto BJJ Academy" preselected, D-05 "You're in" with Sam's challenge on top, then the claim.
7. **Row E, Consent variants:** header card plus six phones:
   - E-01 layout 1;
   - E-02 layout 2;
   - E-03 layout 3, moment 1 (the account-screen line);
   - E-04 layout 3, moment 2 (the waiver sheet before the first match);
   - E-05 layout 4;
   - E-06 layout 5.
   Each caption carries a Legal tag (High, Good, Depends, Depends, Weak, Not recommended) and a friction tag (ticks and lines).

Every header card shows: option name, one-line idea, problems fixed by number, legal safety, effort (S/M/L), how it ships (OTA), the screens in order, and an amber "Also fix 1, 2 and 4 regardless" box.

## Deviations from the brief, and why

- **Extra Row 0 board, R0-02 "Account created".** The brief lists five Row 0 screens. I added the screen that follows email signup, because it is where problem 2 and open question 5 actually happen: the account is already live, yet the user is sent back to Sign in.
- **Problem 11 has no Row 0 screen.** The push prompt fires on Home, which is outside these screens. It is pinned on R0-05, where Get Started leads to Home, and explained in that caption.
- **Progress pips are ink, not red, in Rows A, B and D** (and the Row C bar is ink too). Code uses `bg-cta` pips. Drawing them red would put a second red element on every screen next to the red CTA, so the proposal uses ink for done and current segments and hairline for the rest. Row 0 keeps the red pips, as shipped.
- **Status bar on every phone.** The Design type's SKILL says "no fake status bars", but the brief asks for one. The brief wins.
- **Row B has no confirm password field.** The invite path already ships without it. An eye toggle shows the password instead, which shortens the account screen enough to fit the consent block above the pinned Continue.
- **Row B's Apple and Google buttons** follow the brief's second choice: they look enabled, and tapping one before the tick shows the B-02 message instead of opening the sheet.
- **Row A consent boxes are drawn ticked** (the caption says they start unticked), so the selected style can be reviewed. E-01 shows the same layout unticked.
- **A-05 and B-06 are drawn after "Use my location" has filled the city.** The location card's first-arrival state is drawn on R0-05 and C-07.
- **Row B's caption on B-06 does not claim problem 11.** Row B on its own lands on Home as today; the recommendation adds C-09 there.
- **D-03 drops Instagram** and moves it to the profile, so the invite You screen fits with the keypad up.
- **The Row 0 fold label is short** ("FOLD · 844"), and it sits on the left of R0-03 so it does not hide pin 3 on I Acknowledge.

## Illustrative content (not from code or the brief)

- **"Northside Grappling"** on C-08 is a placeholder for a second nearby gym.
- **The E-04 backdrop** (a dimmed "ELO RATED 1,500 / Arena" sketch behind the waiver sheet) is a sketch, not real data. The caption says so.
- **The D-01 banner sub-line** "It's a ranked match at Toronto BJJ Academy" and the D-05 "Up next: Sam's challenge" plate are proposed copy.
- **Proposed copy across Rows A to E.** Titles such as "Before you step on the mat", "Who are you?", "Your game" and "Where you train", the push-priming bullets and the C-01 value line ("Every match is ranked. Win, and your rating climbs...") are proposals for review, not shipped strings.
- **The B-02 shake** (3 swings, 6 px, 240 ms, one warning haptic, a still Reduce Motion state) is a proposal. Per the DESIGN.md Motion registry rule, it would need a registry entry before it is built.

## Unresolved, for the reviewer and the owner

1. **Inviter name before sign-in.** Today the banner reads "Your training partner" because the name is unknown before sign-in. Naming "Sam" (D-01) needs a public jr_be lookup by invite code. If that lookup is not built, the banner keeps today's wording.
2. **Consent recorded before the account exists (Row B).** The box is ticked before the account exists, so the consent version and time must be written on the first signed-in moment (jits-rog5.2). For Apple and Google, the tick has to survive the OAuth round trip.
3. **"Fixes" tags are my judgement against the brief's problem list.** The reviewer should check the map table against each row's captions. I made the captions, the header cards and the table agree.
4. **Visual sources.** I did not read the existing "Current app" boards (03, 04, 06, 07, 08, 53). Row 0 was drawn from code only. Two details are approximated from the code's classes rather than measured: the native Apple button's label size, and the key points' nested scroll indicator.
5. **Keyboard art is a simplified iOS dark keyboard** (QWERTY about 336 px including the globe and mic row; decimal pad 291 px). On B-03, the bottom of the consent block sits just behind the pinned bar, which is intended: it shows the form scrolled.
6. **Open questions 1 to 4 from the brief** remain open and are listed on the map.

## Render check (headless Chrome)

- **Screenshots** of every board were rendered with `--shots`, and these were inspected by eye: R0-03, R0-04, R0-06, A-02, B-00, B-01, B-03, C-01, C-05, D-03, E-04 and the Map. No overlapping text, no cut-off copy and no broken fonts were found, except for the issues listed next, which were fixed.
- **Fixed after the first pass:**
  - the fold label hid pin 3 on R0-03;
  - the keyboard's right column was clipped (keys are now 32 px);
  - map number tags were uneven widths;
  - the "also fix 1, 2 and 4" line was missing from the header cards;
  - an unverifiable privacy claim on C-05 was replaced with "We use it to check you are 18 or older.";
  - the B-03 consent block was clipped.
- **Automated overflow pass:** a headless Chrome script flags any element with hidden overflow whose content is taller or wider than its box, ignoring the deliberate 328 px and 280 px key-point boxes in Row 0. It reports only B-03 (25 px, the intended scrolled-behind-the-bar state) and D-03 (10 px of bottom padding, nothing visible lost).
- **Format checks:** on all 44 boards, the root width and height equal `$preview`. Every board has the `support.js` line and no `<img>` or `<iframe>`. No em or en dashes appear in any output.

## Review fixes (2026-12-13, second pass)

All changes were made in `gen_signup.py` and the boards, `boards.json`, `canvas-fragment.json` and `COPY-DECK.md` were regenerated with `python3 gen_signup.py --shots /private/tmp/claude-501/s/069055864610/scratchpad/su-shots2`. No board HTML was edited by hand. Nothing was published and nothing was committed.

1. **B-06 Gym Instagram.** Checked against `origin/development` `apps/mobile/lib/profile-setup/gym-instagram.ts` (`gymInstagramField()`) and `components/profile-setup/training-step.tsx`: any member of an existing gym sees the field; it is editable while the gym's handle is blank and read-only with "Already set for your gym. Only a gym manager can change it." once set; free agents and a new gym do not see it. B-06 now draws the field exactly as A-05 does (`gym_filled()` with the field), and the caption says the above instead of "shows only for managers".
2. **Map recommendation and Row D.** The map's recommendation no longer says "the invite path included as in Row D". It now reads: "The invite path follows the same steps as the chosen option: Row D shows the pattern on Row A's structure, and under B its consent moves onto the account screen." The B header card did not repeat the claim, so it is unchanged. The D-00 header card gains a second note line: "Drawn on Row A's structure (a separate Agreement step). Under Row B, the invite path's consent moves onto the account screen." (`header_card()` now accepts a list of extra lines.)
3. **D-04 city.** The subtitle is now "If you pick a gym, your city comes from it." The caption says gym members get their city from the gym, and a free agent still has no city (open question 3).
4. **kg toggle.** The B-05 and C-06 captions add "kg display needs a brand-rule change (today: lbs only)."
5. **Consent never pre-ticked by default.** A-02, B-03 and C-03 draw both (or the one) consent boxes unticked, with the CTA in the Button component's disabled look (`btn_red(..., disabled=True)`, opacity 0.5). Captions explain the behaviour through one shared string (`CONSENT_CTA_NOTE`): the CTA is dimmed until the boxes are ticked but still answers a tap with the error message (B-02 or D-02), so it is never silently dead (problem 4). No board needed the ticked state, so no "Filled in" tag was added; D-02 still shows one ticked box as part of its error state. **Consistency extension (beyond the three named boards, flag for the reviewer):** the same dimmed CTA is applied to every other board where the consent CTA sits under an unticked box, so the rule reads the same everywhere: B-01 (same screen as B-03; B-01 was already unticked), B-02 and D-02 (error states, still unticked), E-01, E-02, E-05 (Agree and continue) and E-04 ("Accept and go live" in the waiver sheet). E-03 and E-06 have no box and keep an enabled Continue. This supersedes the earlier deviation "Row A consent boxes are drawn ticked" and the B-03 caption's "ticked consent block".
6. **D-02 saved challenge.** The caption adds: "Proposed behaviour: the strip saying "Sam's challenge is saved" assumes the invite is kept through signup. Nothing persists the invite through signup today."
7. **Ask again at the first challenge.** C-09's caption now reads "Not now goes to Home. Proposed behaviour: the app asks again at the first challenge." D-05's caption gains "Proposed behaviour: after Not now, the app asks again at the first challenge."
8. **Problem 9 for Row D.** `OPT_FIXES["D"]` and the D-00 card's problem list now include 9, so the map ticks Row D for problem 9 like A, B and C. D-03 and D-04 add 9 to their fix tags with the caption line "Back and Exit sit in the header, so nothing is below the CTA."
9. **D-05 header.** The done screen now uses `p_header("Done", 4, 3, back=False)`: a mono "Done" label, the bar full, no step counter and no Back, like C-09. The caption line about the full counter was replaced accordingly. This supersedes the earlier "Drawn with the full counter" note.
10. **Agreement line covers every sign-in button.** On E-03 the line "By continuing you agree to the Terms of Service and Privacy Policy." moved out of the pinned bar to directly above the whole button group (under the title, above Apple, Google, the email fields and the pinned Continue). Its caption says the line must cover every sign-in button, and that under Continue alone an Apple or Google tap would skip it. B-01 has a checkbox rather than a line, so its placement stays as the brief asks (above the pinned Continue), and its caption now makes the same point explicitly: the box covers every sign-in button, Apple and Google wait for the tick (a tap before it shows the B-02 message and does not open the sheet), so no way in skips the agreement.
11. **D-00 Ships.** The Ships value is now "OTA + jr_be", with the note "JS only, plus a new public jr_be lookup by invite code so the D-01 banner can name the inviter; without it the banner keeps Your training partner."

### Checks after regeneration

- **Changed boards (20):** Map, A-02, B-01, B-02, B-03, B-05, B-06, C-03, C-06, C-09, D-00, D-02, D-03, D-04, D-05, E-01, E-02, E-03, E-04, E-05. Every other board is byte-identical to the previous pass.
- **Screenshots inspected by eye:** Map, A-02, B-01, B-03, B-05, B-06, C-03, C-06, C-09, D-00, D-02, D-03, D-04, D-05, E-03, E-04. No clipped or overlapping copy. New heights: B-06 1146, E-03 1150, D-00 1507, D-04 1106, D-05 1106, B-01 1236.
- **Automated overflow pass:** same result as before: only B-03 (25 px, the intended scrolled-behind-the-bar state), D-03 (10 px of bottom padding) and the deliberate Row 0 key-point boxes (R0-03, R0-06).
- **Format:** on all 44 boards the root size equals `$preview` and the board's `w`/`h` in `canvas-fragment.json`; every board has the `support.js` line and no `<img>` or `<iframe>`; the generator's no-dash assertion passed and a separate scan found no em, en or U+2015 dash in any board.

## Row F: profile photo in signup (2026-12-13, addendum)

Drawn from the BRIEF.md addendum "profile photo in signup (Row F)". Everything was generated by `gen_signup.py` (new section "ROW F", a new `f_card()` header card, two lines added to the map, and `("F", ...)` added to `ROWS`), and the outputs were regenerated with `python3 gen_signup.py --shots /private/tmp/claude-501/s/069055864610/scratchpad/su-shots3`. No board HTML was edited by hand. Nothing was published and nothing was committed.

### What was drawn

Row F sits below Row E, with the same 340 px row gap, and its title note is `su-row-7` (`title1`, "Row F. Profile photo in signup: Google preset, one tap for everyone else", y = 12912, maxW = 5172). The row's boards start at y = 13192. The page now has 52 boards.

- **F-00 Option** (`P-SU-F-00-Option`, 640 wide). This is the header card, badged "On Row B's steps". It gives the idea, says the row fixes nothing on the numbered list (it is a new ask from the owner), and rates legal safety "Unchanged". Effort is S/M. It ships by OTA, because expo-image-picker is already in the binary, plus the open question 6 decision. It lists the screens and three context lines: today's Edit Profile-only photo; the fact that the server already saves the Google URL; and Apple having no photo. To support the "None on the list" line, `header_card()` gained an optional `no_fix` argument. Its default keeps the old text, so the existing cards did not change.
- **F-01 Google You** (390). This is Row B's You step ("Step 2 of 4 · You", title "About you"). It has a 96 px round avatar showing the placeholder portrait, the caption "From your Google account", and ghost "Change photo" and "Remove" buttons. First and last name are prefilled. Date of birth is empty, because Google gives no birthday. Continue is pinned.
- **F-02 Add photo** (390). The same step for an Apple or email signup. The initials avatar reads "AM" and carries the camera mark (a 24 px square with a 2 px radius, as `ProfileAvatar` draws it). Below it are a ghost "Add photo" and the helper "Optional. Athletes see it in the Arena and on rankings." Continue is enabled.
- **F-03 Photo sheet** (390). F-01 sits under a scrim, with the iOS system alert on top: "Profile photo", then "Choose from library", "Take a photo" (with an amber PROPOSED tag), "Remove photo" (destructive) and "Cancel". It is drawn as the alert because the code uses `Alert.alert`, not an action sheet. The alert uses iOS system colours (blue, destructive red, a 14 px radius), and the caption says so.
- **F-04 Uploading, then done** (804 wide, two states side by side). State 1 is the uploading avatar: a scrim and an indeterminate ink ring, with the ghost button reading "Uploading...". State 2 shows the photo, the ghost "Change photo" and "Remove", and the "Photo updated" toast drawn like `components/ui/toast.tsx`: plate, hairline-strong border, a 3 px ink left edge, 4 px radius, sitting 4 px below the status bar plus the 56 pt bar.
- **F-05 Errors** (804, two states). State 1 shows the 5 MB message inline under the avatar in error text (`text-negative`). State 2 shows the "Allow photo access" system alert with its literal body, "Not now" and "Open Settings".
- **F-06 Row C variant** (804, two states). This is one screen in Row C's style, with the segmented bar now at 7 segments and the photo as segment 4, right after Name. State 1 is "Add your photo": a 168 px initials avatar, red "Choose photo" and a ghost "Skip for now". State 2 is the Google preset, "Your photo": red "Looks good" and a ghost "Change photo".
- **F-07 Invite You** (390). Row D's You step ("Step 3 of 4 · You"), at rest. The 88 px Google-preset avatar sits on top. Under it are D-03's fields: first and last name prefilled, date of birth empty, gender unselected, and weight empty.

Conventions held on every board:
- a pinned CTA, and one red button per screen (on F-03 and F-05 state 2, the screen's red Continue sits under the scrim);
- selected states are never red, and there are no shadows;
- Row B's counter is used, and the sample data is Alex Moreau, aged 18 ("You must be at least 18 to compete.").

**State-pair boards.** F-04, F-05 and F-06 each draw two states of one screen side by side, each under a mono state label, with one caption across both. Their width is 804: two 390 px phones and a 24 px gap. I chose this over extra board ids so the row keeps exactly the F-00 to F-07 ids the addendum lists.

**Placeholder portrait.** The Google photo stand-in is an inline SVG: a flat ground, a head circle and a shoulders shape, in neutral greys. There is no `<img>`, no external URL and no likeness. Every caption that shows it says it is a placeholder.

### Proposed vs existing

Existing, with copy taken literally from `origin/development`:
- the copy "Add photo", "Change photo", "Remove", "Uploading...", "Photo updated", "That photo is over 5 MB. Choose a smaller one.", "Allow photo access", "Turn on photo access for ELO RATED in Settings to choose a profile photo.", "Not now", "Open Settings", "Profile photo", "Choose from library", "Remove photo" and "Cancel";
- library-only picking with a square crop;
- the spinner over a scrim while busy;
- the camera mark on an editable avatar;
- the Photo sheet showing Remove only when a photo is set (with no photo, a tap goes straight to the library);
- initials when there is no photo;
- name prefill from Google metadata.

Proposed, and marked so in the captions:
- asking for the photo in signup at all;
- "From your Google account";
- the helper "Optional. Athletes see it in the Arena and on rankings.";
- "Take a photo";
- the 5 MB message inline (today it is an error toast);
- Continue not waiting for the upload;
- initials that follow the typed name (today's avatar reads the saved display name);
- the round shape and the 96 px size (today: a 70 pt square plate, `h-20` at rem 14, with a 4 px radius);
- the Row C screen's copy: "Add your photo", "Your photo", "Choose photo", "Skip for now", "Looks good" and both lead lines;
- Row C's seventh segment.

### What Google metadata the code reads today

- **Client (jits_web, `origin/development`).** The client reads only name fields from Google metadata. `components/profile-setup/setup-wizard.tsx` `deriveSsoName()` reads `given_name` / `family_name`, falling back to `full_name` / `name`. `lib/profile-setup/invite-setup-values.ts` reads `full_name` / `name`. `lib/auth/auth-context.tsx` `signInWithGoogle()` passes only the ID token to `supabase.auth.signInWithIdToken` and ignores the Google SDK's `user.photo`. **No client code reads `picture` or `avatar_url` from the user metadata.** The `avatar_url` hits in `packages/shared` (friends, invites, rankings, timekeeper) and on the web invite hero are the `athletes.avatar_url` column (the cartoon), not auth metadata.
- **Server (jr_be).** `handle_new_user()` already copies `raw_user_meta_data->>'avatar_url'` into `athletes.profile_photo_url` when the auth user is created. It was introduced in `20260217600000_sso_avatar_on_signup.sql` and kept in `20261013100200_rating_v9_rpcs.sql` (applied on prod 2026-10-23). *(Corrected in the Row F review fixes below: the current definition is `supabase/migrations/20261212100000_sso_profile_photo.sql`, bead jr_be-y19i, on jr_be origin/main. It reads `avatar_url`, else `picture`, https only, and an `auth.identities` trigger also fills an empty photo when Google is linked later. Whether it is applied on prod was not verified.)* So a Google signup already gets the Google picture's URL as its profile photo, with no client involvement. Supabase fills `avatar_url` from the Google ID token's `picture` claim; confirm this on a real Google signup before relying on it. The app displays absolute URLs through `lib/athlete-photo.ts` `athletePhotoSource()`, which asks Google avatars for a sharper size. Open question 6 (copy the picture into `athlete-photos`, or keep the URL) is therefore really "keep today's server behaviour, or add a copy step". The map's Q6 adds one sentence saying so.
- **Pending athlete row.** The same trigger inserts the `pending` athletes row at account creation, so the athlete id that `uploadProfilePhoto()` needs exists by the You step.

### Map changes

The map changes in two places only:
- "Rows on this page" gains "Row F: Profile photo in signup: Google preset, one tap for everyone else";
- open questions gain Q6 (amber), the addendum's wording plus "Today the server stores the Google URL (handle_new_user)."

The problem table is unchanged, because Row F fixes no numbered problem. The map grew from 1691 to 1770 px tall. Every row below it therefore moves down 79 px in `canvas-fragment.json`, with x positions, sizes and order unchanged. This matters only if an earlier fragment was already merged into the live canvas.

### Checksums (the "existing boards unchanged" rule)

SHA-256 was taken of all 44 existing `project/*.html` files before any change, and again after the final regeneration:
- 43 of the 44 are byte-identical;
- only `P-SU-00-Map.dc.html` changed (ed7f211a... to 3a1f0594...);
- 8 new files were added (F-00 to F-07).

The before copy is at `/private/tmp/claude-501/s/069055864610/scratchpad/rowf/project-before/`, with the hash lists `before.sha` and `after.sha` beside it.

### Checks

- **Screenshots inspected by eye:** F-00 to F-07 and the Map. Two fixes were made after the first pass. The camera mark sat off the circle on the 168 px avatar; it is now placed on the circle's edge for any size, and for the 96 px avatar the position is unchanged. The toast let the title's descender show under it; its padding is now 12 px, matching py-3 at about 10.5 px plus line height.
- **Automated overflow pass (headless Chrome):** no element with hidden overflow loses content, on F-00 to F-07 or on the Map.
- **Format:** on all 52 boards the root size equals `$preview` and the board's w/h in `canvas-fragment.json`. Every board has the `support.js` line, and none has an `<img>` or `<iframe>`. No boards overlap. The generator's no-dash assertion passed, and a separate scan found no em, en or U+2015 dash in the boards, `COPY-DECK.md`, `boards.json` or `canvas-fragment.json`. `COPY-DECK.md` has the 8 new sections.

### Open for the reviewer and the owner

1. **Avatar shape.** The brief asks for round avatars "because they are photos", but DESIGN.md (rule 15 and the radius table) says avatars are square, following the code, and `ProfileAvatar` is a square plate with a 4 px radius. I drew round, as briefed, and every board says the shape needs an owner call. If it stays square, change `avatar()`'s `border-radius: 50%` to 4 px.
2. **Take a photo needs a camera permission line.** The expo-image-picker camera permission is already declared, so the code could ship by OTA, but its line reads "ELO RATED uses your camera to record your matches." A new athlete would see that prompt at signup. A photo-specific line needs a build.
3. **Toast vs inline 5 MB.** The inline message is proposed. If it is not adopted, F-05 state 1 should show today's error toast, which has a red left edge.
4. **F-07 step counter.** F-07 uses Row D's counter ("Step 3 of 4"), because it is Row D's You step. The other phone boards use Row B's ("Step 2 of 4").

### Main session change after Row F (2026-12-13)
Avatar shape resolved: square plate with a 4 px radius, matching `ProfileAvatar` and DESIGN.md (code wins; the
brief's "round" was a brief error). `avatar()` now uses `border-radius: 4px` and `F_SHAPE_NOTE` says so. This
supersedes the "Avatar shape" open issue above. Size stays 96 px in the proposal (today 70 pt).

## Row F review fixes (2026-12-13)

All changes were made in `gen_signup.py` and the outputs regenerated with `python3 gen_signup.py --shots /private/tmp/claude-501/s/069055864610/scratchpad/su-shots5`. No board HTML was edited by hand. Nothing was published and nothing was committed.

### What changed

1. **F-04 state 1 now draws today's busy avatar (was the blocker).** `busy_ring()` is gone. `avatar(busy=True)` draws what `components/profile/profile-avatar.tsx` renders: the full-plate scrim with a small `ActivityIndicator` (drawn as a 20 px, 8-spoke iOS spinner, one frame) centred on the plate, in `ON_MEDIA.text` (#E8EDF2, `onMediaTokens.text` in `lib/tokens.ts`, aliased as `ON_MEDIA` in `lib/theme/palette.ts`). The scrim colour now follows the code too: `ON_MEDIA.scrim`, `rgba(0,0,0,0.55)` (it was drawn as `rgba(13,15,20,0.55)`). The camera mark stays while busy, because `ProfileAvatar` renders it whenever `onPress` is set. The caption still opens with "Existing:" and now says "the camera mark stays" and "the spinner turns rather than counting". The board title lost the word "ring".
2. **Where photos can be added today.** F-00 now says "Today a photo can be added from the Profile tab avatar or in Edit Profile; signup never asks." (Profile tab: `app/(app)/(tabs)/profile/index.tsx`, the `ProfileHeader` avatar wired to `useProfilePhotoUpload().changePhoto`, commit 4a9f103e.) F-03's first note adds "(today this sheet opens from the Profile tab avatar; Edit Profile goes straight to the library)". F-02's "later in Edit Profile" became "later from Profile". BRIEF.md's addendum carries the same sentence, with the file references.
3. **jr_be source.** F-00 and F-01 now read "(jr_be handle_new_user reads avatar_url, else picture)". F-01 gained the line "Remove is final: the server does not restore the Google photo." The current definition is jr_be `supabase/migrations/20261212100000_sso_profile_photo.sql` (bead jr_be-y19i, on jr_be `origin/main`, commits a3faff3 and fd28e53). It adds `_sso_photo_url()` (avatar_url, else picture, https and at most 2048 characters), uses it in `handle_new_user()`, and adds the `on_auth_identity_sso_photo` trigger (AFTER INSERT ON `auth.identities`), which fills an empty photo when Google is linked later and never overwrites one. That is also why Remove is final: removing sets the photo empty, and no later sign-in inserts a new identity row. The Row F comment in `gen_signup.py` cites this migration. **Whether 20261212100000 is applied on prod was not verified.**
4. **Map Q6, BRIEF.md and COPY-DECK.md** now read: "SSO photo: the owner approved storing the Google picture's URL on Dec 9 (jr_be-y19i). Revisit: copy it into our athlete-photos bucket instead (stable if Google's URL changes)? Apple has no photo, so Apple users always get the Add photo path." The bead id is kept on one line.
5. **F-04 storage path:** `athlete-photos/{athleteId}/profile.{jpg, png or webp}` (extension from the file type).
6. **F-00 Ships line** adds: "Take a photo can ride OTA, but its permission prompt says 'record your matches'; a photo-specific line needs a TestFlight build."
7. **`F_SHAPE_NOTE`** adds "Proposed: a 96 px plate (70 pt today)." (`ProfileAvatar` is `h-20 w-20`, 70 pt at rem 14.) It shows on F-01 and F-06.
8. **Camera mark overhang.** The mark now sits at `right: -4px; bottom: -4px` on every avatar size (code: `absolute -bottom-1 -right-1`), and the outer wrapper is `overflow: visible`, so nothing clips it. Checked by eye on F-01, F-02, F-04, F-05, F-06 and F-07.
9. **Board codes never break.** A new `nbc()` wraps codes such as F-02, D-03 and R0-02 in `<i style="font-style: normal; white-space: nowrap">`. It is an `<i>`, not a `<span>`, so `strings_of()` keeps each sentence whole in COPY-DECK.md, and the text keeps its plain hyphen, so the no-dash assertion is untouched. It is opt-in (`nowrap_codes=True` on `caption()`, `phone_board()` and `header_card()`; `pair_board()` is Row F only and always uses it; `mono()` gained a `raw` argument with a default of False) so the boards drawn before Row F stay byte-identical.

### Checks

- **Checksums.** SHA-256 of all 52 `project/*.html` files before and after: 43 byte-identical; changed only `P-SU-00-Map.dc.html` and the eight `P-SU-F-*` boards. Before copies and hash lists: `/private/tmp/claude-501/s/069055864610/scratchpad/rowf-fix/` (`before.sha`, `after.sha`, `project-before/`).
- **Sizes.** The Map is still 1440 x 1770 (Q6 is still four lines), so no row below it moves in `canvas-fragment.json`. Row F board heights changed: F-00 1330 to 1368, F-01 1216 to 1286, F-03 1156 to 1196. Total page height is 14900. In `canvas-fragment.json` only those three heights and the F-04 title changed.
- **Screenshots inspected by eye:** F-00 to F-07 and the Map, in `/private/tmp/claude-501/s/069055864610/scratchpad/su-shots5/`. No code or bead id breaks across lines.
- **Automated overflow pass (headless Chrome):** no element with hidden overflow loses content and no element sits outside the board, on F-00 to F-07 and the Map.
- **Dashes:** the generator's assertion passed, and a scan of the boards, COPY-DECK.md, boards.json, canvas-fragment.json, HANDOFF.md and BRIEF.md found no em, en or U+2015 dash.

### Still open

- BRIEF.md's addendum still gives the storage path as `profile.jpg`; only the board caption was asked to change.
- The camera mark is drawn 24 px. On native, `h-6 w-6` at rem 14 is 21 pt (and the icon 12, drawn 13). It was not changed here.

## Row G: Clean Light look (L4) on the Dec 13 flow (2026-12-15, addendum)

Built to the BRIEF.md addendum of 2026-12-15. Nothing is published or committed; the main session publishes after an independent review.

### What was drawn

Eleven boards, `P-SU-G-00` to `P-SU-G-10`, in a new Row G below Row F:
- **G-00 Option:** the header card in gen_signup's `header_card` style (dark), badge "Look L4 · Clean Light", problems 1 to 11, legal safety High, effort L, ships OTA, the screen list and the light-mode open question.
- **G-01 Welcome, G-02 Agreement (1 of 4), G-06 Your game (number pad up), G-07 Where you train (4 of 4), G-08 You're in:** the L4 screens, unchanged.
- **G-03 Agreement, tapped without both ticks:** new. Terms box ticked, the waiver box with a dark amber attention edge, `aria-invalid`, and "Tick both boxes to continue" as a `role="alert"` message under the boxes. The button keeps its dimmed look.
- **G-04 About you, Google signup:** L4-03 with the Google photo preset. The one change from L4-03: the date button keeps its 36 px pill inside a 44 px tap target.
- **G-05 About you, Apple or email:** new. A 112 px initials circle (AM) with a camera mark, an "Add photo" button and the helper "Optional. Athletes see it in the Arena and on rankings."
- **G-09 Invite path:** new, a pair board (804 wide, like Row F's state pairs). State 1 is the welcome with a challenge banner ("Your training partner challenged you. Create your account to accept.") in place of the feature rows; state 2 is the gym step with "Join Sam at Toronto BJJ Academy" preselected, "Free agent (no gym)" and "Pick a different gym".
- **G-10 Reset password:** new. "Choose a new password", "For alex@example.com", a password field with Show, "At least 8 characters" (today's signup rule) and a red "Save password". Drawn at rest, keyboard down.

### Source mapping and how the code is organised

- `gen_row_g.py` (new) holds verbatim copies of the L4 generator's components (`generators/l3l4/l4.py` and `common.py` in `../2026-12-15-signup-looks/`), plus the new screens and `register(m)`, which adds the boards to gen_signup through its own `board()`, `phone_board()`, `pair_board()` and `header_card()`. The code is copied rather than imported so this folder's output does not move if the looks folder changes.
- `python3 gen_row_g.py` runs `check_l4_match()`: the phone markup of G-01, G-02, G-06, G-07 and G-08 is byte-identical to the root div of L4-01, L4-02, L4-04, L4-05 and L4-06. G-04 differs from L4-03 by design (the date tap target).
- The L4 CSS is scoped under `.l4` so it cannot touch the dark caption, which is gen_signup's `caption()`.
- gen_signup.py changes, all no-ops for existing boards: `board()` takes optional `fonts` and `style`; `page()` takes `fonts` (default `FONTS`); `main()` passes them through; Row G is added to `ROWS` and to the map's "Rows on this page"; `gen_row_g.register()` is called before the layout section. Row G boards load the L4 font link (Inter opsz 14..32, weights 400 to 800, plus the existing families).

### Proposed vs existing

Every caption names its L4 source or says New, and marks proposed copy and behaviour. Proposed: the light look on signup only; the attention state on G-03 (the never-silent rule from B-02 and D-02); showing the Google photo at signup (the server already saves it, jr_be-y19i); the initials avatar following the typed name; the invite banner and gym preselect, with the invite kept through signup; the reset screen and its route. Existing: the waiver line, the two boxes, the 18+ rule, 1500 as the starting rating, the 8-character rule, expo-notifications and expo-image-picker in the binary, and the `elorated` scheme in app.json.

### Map changes

One line only: "Row G: Clean Light look (L4) on the Dec 13 flow" in "Rows on this page". The problem table is unchanged. The map grew from 1770 to 1803 px, so every row below it moves down 33 px in `canvas-fragment.json` (x positions, sizes and order unchanged). Row G sits at y 14933, 340 px below Row F, with title note `su-row-8`.

### Checksums (the "existing boards unchanged" rule)

SHA-256 of all 52 existing `project/*.html` files was taken before any change and again after the final regeneration:
- 51 of the 52 are byte-identical;
- only `P-SU-00-Map.dc.html` changed (9fa19cd2... to eac68480...);
- 11 new files were added (G-00 to G-10), 63 boards in all.

The before copy is at `/private/tmp/claude-501/s/069055864610/scratchpad/rowg/before/`, with `before.sha` and `after.sha` beside it.

### Checks

- **Screenshots inspected by eye** (`/private/tmp/claude-501/s/069055864610/scratchpad/su-shots-g/`): G-00 to G-10 and the Map. No clipping or overlap; the number pad on G-06 sits below a visible Continue; every phone's CTA is visible; one red filled button per phone (G-02 and G-03 show only the dimmed one). The first Map legend line wrapped to two lines and was shortened.
- **Automated overflow pass (headless Chrome, L4's shot.py check):** nothing leaves the root and no clipped container loses content, on G-00 to G-10 and the Map.
- **Format:** root size equals `$preview` and the fragment's w/h on every G board and the Map; each has the `support.js` line and no `<img>` or `<iframe>`; no boards overlap in the fragment. No em, en or U+2015 dash in the boards, `COPY-DECK.md`, `boards.json` or `canvas-fragment.json`. Smallest text is 10 px. The attention colour is the light theme's existing `attention` token #92400E (amber-800), 7.1:1 on white; the other colours are L4's, which passed its contrast check.

### Open for the reviewer and the owner

1. **Avatar shape.** G-04 and G-05 keep L4's 112 px circle. Today's `ProfileAvatar` and the Row F decision are a square plate with a 4 px radius. Owner call; the captions say so.
2. **Light mode on signup only.** The app is dark; signup would end on a white You're in and land on a dark Home. Owner call, noted on G-00.
3. **Gym Instagram omitted.** Today's code shows a Gym Instagram field to members of an existing gym (B-06 draws it); L4-05 and G-07 leave it out, and the G-07 caption says the build keeps it.
4. **Reset password route.** `+native-intent` (`lib/deep-links/system-path.ts`) rewrites `reset-password` to `/login` today, so G-10 needs that rewrite changed and the recovery token consumed (jits-r75.12).
5. **Inviter name before sign-in.** The banner says "Your training partner" because the name is unknown before sign-in; state 2's "Join Sam" assumes the invite is read once the account exists.
6. **Invite persistence.** Nothing keeps an invite through signup today; G-09 proposes it.
7. **Attention colour.** G-03 uses the light theme's existing `attention` token (#92400E, amber-800, `lib/tokens.ts`), so no new token is needed. The dark theme's amber (#F59E0B) would fail on white.
