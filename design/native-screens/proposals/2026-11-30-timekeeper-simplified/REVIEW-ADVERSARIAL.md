# Adversarial review of P-TKS (Dec 1, 2026)

Reviewer: independent, adversarial. Scope: BRIEF.md, REVIEW-3-ACTORS.md, boards P-TKS-00 to P-TKS-07 (HTML and the rendered PNGs in `_scratch/`), checked against the shipped mobile code in `apps/mobile`, `packages/shared`, jr_be `origin/main` migrations, DESIGN.md and the timekeeper-mode DECISIONS.md in `jits_web-tk-design/specs/timekeeper-mode/`. Items already listed in REVIEW-3-ACTORS.md are not repeated unless this review found that REVIEW-3 got them wrong or missed a consequence.

## Verdict

The proposal is not ready to build, and three of its parts should not go to the owner as drawn. The weight simplification (W1 to W3) is sound in principle, but the boards quietly drop a binding fairness disclosure: the A28 weight-gap note. The proposal also brings back the match code that the backend deliberately refuses in timekeeper mode (PM8) without any of the rules that caused the refusal. The "instant pause" makes the timekeeper's phone disagree with the server, which still owns auto-end, the offline sweep and the pause timeout. The Dec 1 fused timekeeper seat is the right idea in the wrong words. "CAMERA READY" answers a question the athlete is not asking, collides with the athlete's own "Record from my phone" camera, has no data source the server or the athletes' phones can read today, and has no state for the timekeeper being away, offline or gone. "ON HOLD" in that slot puts the blame on the timekeeper. The build notes cover only the weight change; about a dozen other backend and native changes the boards depend on are missing, including two that need a TestFlight build. The 20 to 14 tap count holds on the happy path, but 2 of the 6 saved taps come from D-8, which trades a safety check for a tap, and the off-path costs (code join, flag, keep looking) are not counted. Counts: 3 BLOCKER, 13 MAJOR, 13 MINOR, 7 NIT.

## Findings

### BLOCKER

**B-1. The match code (D-2) reverses PM8 without any of PM8's rules.** NEW.
- Where: P-TKS-01 frames 4 and 4b; P-TKS-02 frame 5; P-TKS-00 D-2; BRIEF section 2.
- What is wrong: the backend refuses code join in timekeeper mode on purpose. `_tk_code_path_refusal` in jr_be `20261021100200_timekeeper_requests.sql:249-267` raises `not_available_in_timekeeper_mode`. DECISIONS.md PM8 gives the reason: the code paths "bypass the picker's rules (B2)": busy, deadline, notice and blocks. The proposal brings the code back as 4 digits (10,000 values), valid for the whole find window (up to 15 min with +5:00), entered from Home by any member. It specifies none of the following: a block check (D-3 says "blocked users excluded" for search, D-2 says nothing), busy refusal, proximity, rate limiting, code scope, or what an athlete can do about a timekeeper who joined by code. The flag-OFF code that already exists is 6 Crockford characters (`20261006100000_match_timekeeper_join.sql:185`). The proposal shortens it.
- Failure scenario: someone M. Reyes has blocked sees the 4 digits over his shoulder, or simply tries codes. Nothing stops 10,000 guesses in a few minutes. They enter the code, tap "Accept and film" and are seated, which withdraws every other ask. They never set up the camera, or they leave, and the match dies as a no contest (A26 face-off timeout). They can repeat this on the next match. In a second scenario, two matches at nearby gyms pick colliding codes inside the same window and the bench person seats into the wrong match.
- Fix: before D-2 goes to the owner, restate it as "reopen PM8" and specify the rules: a 6-character code (reuse the flag-OFF generator and normalisation), single use, joiner checked by `_tk_invitee_refusal` (blocks, busy, competitor, declined), joiner must have a valid location tag near either competitor when `match_location_required` is on, and a per-account attempt limit (for example 5 a minute, then a lockout). Both athletes see "JOINED BY CODE" on the seat and can remove that timekeeper once before Start (REVIEW-3 #6's no-blame swap must cover code joins). Draw the wrong, expired, used and refused code states on P-TKS-02 frame 5.

**B-2. The binding A28 weight-gap note is silently removed from the athlete face-off.** NEW.
- Where: P-TKS-03 frames 1 to 3; P-TKS-04 frames 1, 3 and 4.
- What is wrong: the shipped face-off shows a gap strip ("{n} LBS APART · {n} DIVISION(S) APART") and, when the gap is above zero, TK-WG1 "Weight gap: the heavier athlete is favoured." (`components/match-flow/faceoff/faceoff-body.tsx:60-82`). DECISIONS.md A28 is explicit that these notes are "reworded WITHOUT points, not removed". Neither appears on any P-TKS-03 or P-TKS-04 frame, and the P-TKS-05 frame 4 "Removed" list does not mention them. This matters more under W2 than before. The athlete no longer confirms the opponent's weight, so the gap line is the only cue that weight matters to this match.
- Failure scenario: D. Okafor edits to a weight two divisions lighter (see M-7). M. Reyes sees a single number in "THEIR STATED WEIGHT" and nothing that says the two are now two divisions apart. He taps Ready.
- Fix: put the gap strip and TK-WG1 back on P-TKS-03 frames 1 to 3, inside or directly under the "THEIR STATED WEIGHT" card. They must update live after any edit or re-weigh (P-TKS-04 frame 4 should show the line changing). List them as KEPT on P-TKS-05 frame 4's compare card.

**B-3. "Pause is instant (local first)" breaks server clock authority, and nothing bounds the divergence.** NEW.
- Where: P-TKS-06 frames 2 and 2b; BRIEF section 7.
- What is wrong: the live clock is server-owned today (TK-L0 "SYNCED TO SERVER CLOCK · ALL PHONES"). The server sweep auto-ends at time up, cancels as `timekeeper_offline` 60 s after the last 15 s heartbeat plus `tk_offline_window`, and cancels on a pause over 10 minutes (`20261021100600_timekeeper_sweeps.sql`, steps 4 and 6; A26). The board freezes the timekeeper's clock locally and says "If the sync fails it retries quietly; the clock stays frozen on this phone either way." This has no ceiling and no reconciliation rule. It also does not say whose timestamp the pause carries when it lands late.
- Failure scenarios: (1) Gym wifi drops just as J. Cruz taps Pause at 05:50. His phone shows PAUSED 05:50 · SYNCING. The server never hears it, auto-ends the match at 06:00, and the athletes' phones move to the result while the timekeeper's phone still says paused. (2) The pause lands 4 s later. If the server stamps arrival time, the athletes' clocks jump back 4 s on resume. If it trusts the phone's time, the timekeeper controls the clock. (3) The offline sweep cancels the match as `timekeeper_offline` while the timekeeper sees a calm "SYNCING".
- Fix: send the pause with the tap time in server-clock terms (the phone already holds the server offset for the synced countdown). Have the server accept a backdated pause within a small bound, for example 3 s, and refuse it after auto-end. Cap SYNCING at about 5 s, then show amber "NOT SYNCED · CHECK YOUR CONNECTION", and roll back to the server state if the server refuses. Draw the refused-after-time-up state and the offline-cancel state. Add the protocol change to the build notes as a backend item.

### MAJOR

**M-1. The fused seat's "CAMERA READY" is the wrong word, and the strip's hierarchy contradicts the rest of the screen.** NEW (the Dec 1 change).
- Where: P-TKS-03 frames 1 to 3 (strip under the VS plate); P-TKS-04 frames 1, 3 and 4.
- What is wrong:
  1. The athlete's question at the face-off is "can we start, and who are we waiting on?" Whether the timekeeper's camera is up is a technical precondition. "CAMERA READY" also sits 300 px above the athlete's own "Record from my phone · OFF" row, so a reader can take it to mean their own phone is filming. Some athletes will read it as "I am being recorded now", which P-TKS-05 says is false ("Recording starts with the match").
  2. The strip claims to use "the same ready line as athletes", but it does not. Athletes say NOT READY / READY. The timekeeper says SETTING UP CAMERA / CAMERA READY / ON HOLD. That is two vocabularies in one plate.
  3. The strip repeats the status line. Frame 1 says "SETTING UP CAMERA" in the strip and "J. CRUZ IS SETTING UP THE CAMERA" above the button, so the same fact appears twice and the plate's job is unclear.
  4. "SETTING UP THE CAMERA" implies the timekeeper is doing something. On P-TKS-05 the timekeeper has no setup action at all (the preview is just there). The athletes are told to wait for an action that does not exist.
- Failure scenario: a first-time athlete sees "✓ CAMERA READY" and "NOT READY" next to their own name, assumes the camera is already rolling, and starts warming up for it. Or they see the check and think the match is about to begin, when it is still waiting on them.
- Fix: in the strip, use the athletes' words, NOT READY (amber dot) / READY (ink check). The role is already clear from "TIMED BY". Keep the camera detail only in the status line ("J. CRUZ IS GETTING THE CAMERA UP"). If the owner wants a word that is not "ready", use "SET" / "GETTING SET". Do not use "CAMERA". Remove the duplicated status line when it says the same thing as the strip.

**M-2. "ON HOLD" in the timekeeper's slot blames the timekeeper for an athlete's weight dispute.** NEW (the Dec 1 change).
- Where: P-TKS-04 frames 3 and 4 (strip reads "ON HOLD"); P-TKS-04 frame 5.
- What is wrong: the hold belongs to the match, and it is caused by an athlete. Putting it in the timekeeper's seat reads as "J. Cruz is on hold", or as J. Cruz holding things up. Meanwhile frame 3 already says "MATCH ON HOLD · WEIGHT CHECK" above the button.
- Fix: the timekeeper strip keeps its own state (READY) during a flag. The hold appears once, in the status line, and as a plate-level amber rule if emphasis is wanted.

**M-3. The fused seat has no data source: the timekeeper's camera readiness is client-only today.** NEW (buildability of the Dec 1 change).
- Where: P-TKS-03 strip; BRIEF build notes.
- What is wrong: `lib/match-flow/use-timekeeper-start.ts:24-38` calls the timekeeper's camera gate "the one Start condition the server cannot see (D12)". It is `permission.granted && consented`, computed only on the timekeeper's phone. The server sees only a recording intent (`match_recording_intents`), which is not the same thing. Showing SETTING UP / READY on the athletes' phones needs a new signal: a column or presence field written by the timekeeper's phone, or a broadcast with a re-read fallback. The build notes do not mention it.
- Fix: add a backend item, for example `match_timekeeper_presence.camera_ready boolean` written with the existing 15 s heartbeat and returned by `get_timekeeper_match_state`. Define what sets it: permission, consent, preview mounted. Define what clears it: backgrounding, preview error, permission revoked.

**M-4. The fused seat and P-TKS-05 have no state for a timekeeper who is away, offline, out of consent or gone.** NEW.
- Where: P-TKS-03 strip (three states only); P-TKS-05 (no seat, no camera states); BRIEF section 6.
- What is wrong: shipped code has TK-D7 "{NAME} IS OFFLINE", TK-D1 "{name} left. Pick a new timekeeper.", TK-K10/K11/K12 (waiting for camera, denied, Open Settings) and the `TimekeeperConsentGate` fallback (`components/match-flow/faceoff/timekeeper-consent-gate.tsx`) for a timekeeper whose consent version changed or was given on another device. P-TKS-05 frame 4 lists "Camera permission card" as REMOVED on the grounds that permission was "granted at Accept". Permission can be revoked between accept and face-off, and the consent version can change. The proposal draws no screen for these cases on either phone.
- Failure scenario: J. Cruz backgrounds the app to answer a text during the face-off. The athletes see "✓ CAMERA READY" for up to 60 s while he is gone. Or he denied the camera at P-TKS-02 frame 3. The athletes see "SETTING UP CAMERA" for 10 minutes, then get a no contest, and never learn why.
- Fix: the strip gets AWAY (amber, after one missed heartbeat), CAN'T FILM (amber, permission or consent missing, with the status line "J. CRUZ CAN'T FILM YET · ASK SOMEONE ELSE") and the TK-D1 transition back to P-TKS-01. P-TKS-05 keeps a compact camera-blocked card and the consent gate as fallbacks, and the compare card says "moved to fallback", not "removed".

**M-5. Ask-3-at-once (D-1) conflicts with the shipped server model and starves concurrent matches.** NEW.
- Where: P-TKS-01 frames 1, 2 and 2b; D-1.
- What is wrong: today `request_match_timekeeper` refuses a second open request per match (`request_already_open`). More importantly, `_tk_busy_as(..., p_count_requests => true)` (`20261021100200_timekeeper_requests.sql:137-165`) makes anyone with an open request on another match "busy", so they cannot be asked or listed. With 3 asks per match, each lasting 2:00, one match takes three people out of every other match's picker. At a small gym with two matches starting together, match 1's three asks can empty match 2's HERE NOW list.
- Failure scenario: two pairs at one gym roll at the same time. Pair 1 asks the three people on the bench. Pair 2 sees "Nobody nearby is live right now." and burns its 10:00, even though two of those three people will be free in seconds.
- Fix: decide whether an open multi-ask request should count as busy. Recommended: it does not; refuse only at accept time if the person is seated elsewhere. Write this into D-1 and into the build notes (schema: several pending requests per match, an atomic first-accept seat under the match row lock, the losers withdrawn with a reason that is NOT recorded as "declined"). As shipped, `_tk_invitee_refusal` bars anyone who "declined a request for this match" from being asked again. A withdrawn-by-race person must stay askable if the seated timekeeper later leaves.

**M-6. The build notes cover only the weight change; most of the proposal has no backend or native plan.** NEW.
- Where: BRIEF "Build notes"; P-TKS-00 "What it takes to build".
- What is wrong: the notes call the weight decision "not a flag flip" and stop there. Items the boards depend on that are missing:
  - multi-ask and withdrawal notices (M-5);
  - the deadline extension RPC for +5:00, which must also extend the code's validity;
  - reopening the code join (B-1);
  - server-wide search RPC, rate limit and privacy (M-14);
  - ask row states (REVIEW-3 #5's `opened_at`);
  - camera-ready signal (M-3);
  - pause protocol (B-3);
  - verdict payoff re-keying for D-8 (REVIEW-3 #3);
  - D-10 window restart semantics (MI-11).
  - Background upload is shown as working on P-TKS-07 frame 4 ("Upload continues in the background"), but `lib/video/upload-capabilities.ts:12` returns `false` in every binary. It needs a native transfer module, which no OTA can add, so a TestFlight build is required.
  - Audible cues (D-7): `expo-av` is installed, but playing sounds while `expo-camera` records needs an iOS audio session that mixes playback with recording and still plays with the ring/silent switch on silent. Getting this wrong can interrupt or duck the recording's audio. UNVERIFIED on device; it may need native audio-session config, which would also mean a TestFlight build.
  - QR scanning on P-TKS-02 frame 5 is feasible with `expo-camera` barcode scanning and `qrcode-generator` (both installed), but it adds a camera permission prompt for the bench person.
- Fix: extend the build notes into a table with columns backend, mobile, native/TestFlight and owner-decision dependency. Mark each line OTA or TestFlight, as section 4 of the workspace CLAUDE.md requires.

**M-7. W2 moves all anti-sandbagging onto one glance at a number, and an athlete can understate their weight with no trace on their profile.** NEW (consequence of a binding decision, not a challenge to it).
- Where: P-TKS-01 weight card; P-TKS-03 frame 1B ("counts for this match only; your profile weight doesn't change"); P-TKS-04.
- What is wrong: before W1/W2, three people actively checked each weight. Now the only check is an optional link, and A11 hides any sign that weight changes the stakes. The match weight is decoupled from the profile, so an athlete can understate every match without their profile ever changing. The Edit sheet has no plausibility check: it accepts any value from 50 to 400 lbs with no delta confirm. A typo of 127.5 for 172.5 is accepted silently and moves the athlete two or more divisions.
- Failure scenario: D. Okafor's profile says 184 lbs. In every match he enters 171 on "Not my weight? Edit". His opponents see "171.4 LBS" with nothing to compare it to and never flag him. Under the Rating V9 weight adjustment the lighter-looking athlete wins more and loses less.
- Fix: show the opponent a neutral tag when the match weight differs from the opponent's profile weight by more than a threshold (for example "8.0 LBS UNDER PROFILE" in amber on the "THEIR STATED WEIGHT" card). Require a second tap on the Edit sheet when the change is above about 5 lbs ("172.5 to 127.5: that's 45 lbs less. Save?"). Record the per-match minus profile delta for admin review. These are owner calls; see the questions below.

**M-8. Seat-on-accept withdraws the backups before the timekeeper can actually film.** NEW.
- Where: P-TKS-01 frame 3; P-TKS-02 frames 1, 2b and 3.
- What is wrong: the first person to accept is seated and the other asks are withdrawn at once. Only then does the camera and microphone step run (P-TKS-02 frame 3), and that step has a LEAVE. D12 says the timekeeper must record. If the seated person denies the camera, leaves at the prompt, or fails the consent version check, the backups are gone and the athletes go back to an empty picker (shipped TK-D1), with part of their 10:00 already spent.
- Failure scenario: J. Cruz accepts and S. Patel's ask is withdrawn ("J. Cruz is timing this one."). J. Cruz denies the camera by mistake, sees Open Settings and gives up. The athletes wait on "SETTING UP CAMERA" (M-4) and get a no contest, while S. Patel stood two metres away.
- Fix: keep the runners-up "on standby" (their sheet says "J. Cruz said yes first. We'll let you know if they can't.") until the seated timekeeper's camera-ready signal (M-3) arrives or 60 s pass. If the seat fails, re-offer automatically. Draw the TK-D1 drop-before-Start state on P-TKS-01, and say whether the athletes' READY survives it (it should).

**M-9. The timekeeper can mis-tap the winner, and with D-8 nothing catches it.** EXTENDS-REVIEW-3 #3.
- Where: P-TKS-07 frames 1 and 3; D-8.
- What is wrong: winner tiles are 3 compact 108 px tiles side by side, and "Record result" commits with no review. The rating is applied at record. Today the athletes' required Confirm is the check against a timekeeper error. D-8 removes it, so the only remaining check is an active dispute that goes to an admin (TK-R8). The loser's verdict ("YOU LOST") is not drawn, yet it is the screen that matters most under D-8. The board puts "Back to Arena" as the red primary and "Dispute result" as a secondary, which nudges a wronged athlete away from the one action that protects them.
- Failure scenario: J. Cruz taps D. OKAFOR while meaning M. REYES (adjacent tiles, sweaty hands, mid-celebration). M. Reyes's phone says YOU LOST. He has his gloves off, taps the big red button and goes home. Thirty minutes later the wrong result is final.
- Fix: the Record button names the outcome ("RECORD M. REYES WIN BY RNC"), so the commit is self-checking at no tap cost. Draw the loser and draw verdicts. On the loser's verdict, "Dispute result" sits as the full-width secondary directly under the result, not at the bottom. Rename "NOTHING TO CONFIRM" (it contradicts "counts as confirmed" two lines below) to "COUNTS NOW · OPEN TO DISPUTE UNTIL 7:42 PM", as REVIEW-3 #3 proposes for the winner.

**M-10. The timekeeper done screen draws a capability that does not exist and invites the only required camera to quit.** EXTENDS-REVIEW-3 #10.
- Where: P-TKS-07 frame 4; P-TKS-02 frame 1 ("About 8 minutes. Keep the app open until the upload finishes.").
- What is wrong: background upload is unsupported in every installed binary (M-6). The frame draws the supported variant as the main state, with Done as the red primary. Under D12 the timekeeper's footage is the one required angle, and in most matches it is the only one. "About 8 minutes" also understates the job: up to 10:00 face-off, a 6:00 match, the result, then a 6-minute 720p upload (roughly 100 to 150 MB at the shipped 2 to 4 Mbps floors) over gym wifi.
- Failure scenario: J. Cruz taps the big red Done at 64%, pockets the phone and the app is suspended. No footage arrives, the match goes to admin review (D12), and any later dispute has no video.
- Fix: draw the unsupported variant as the default: "KEEP ELO RATED OPEN · 64%" as the plate and Done as a secondary that warns before leaving. Show the supported variant as "after build N". Say "About 15 minutes, including the upload" or show the measured upload estimate.

**M-11. Consent gating keys on "first time", not on the consent version, and the face-off fallback is deleted.** NEW.
- Where: P-TKS-02 frames 1 and 2; P-TKS-05 frame 4; D-5.
- What is wrong: the shipped timekeeper consent has its own `TIMEKEEPER_CONSENT_VERSION` and is checked per account (`consentedIn(consent, id, "timekeeper")`). The face-off gate exists because consent can be "accepted on another device or an older build, or the text changed since" (`timekeeper-consent-gate.tsx:12-17`). The board says "Not first time: Accept". If legal changes the consent text (D-5 itself asks for "legal review of the merged sheet"), every repeat timekeeper must see "Accept and film" again. Otherwise App Review 5.1.2(i) consent is stale. The merged button also leaves no path for "time this match but don't send it to AI services", which the shipped "Not now" handled by blocking Start (TK-T8). The proposal should say plainly that refusing consent means you cannot timekeep.
- Fix: the variant rule is "sheet shows consent and Accept and film whenever this account's timekeeper consent version is not current". Keep the face-off consent gate as a fallback (M-4). Add a line under the buttons: "To timekeep, you need to allow this. Decline if you'd rather not."

**M-12. The ask cap plus "first accept wins" lets one athlete decide the timekeeper.** EXTENDS-REVIEW-3 #6 and D-15.
- Where: P-TKS-01 frames 1, 2 and 2b; D-1; REVIEW-3 #11 and D-15.
- What is wrong: the cap of 3 is per match, and the challenger reaches the screen first. With REVIEW-3's D-15 pre-pick, the challenger's asks fire the instant D. Okafor accepts. So the challenger can fill all 3 slots before the challenged athlete sees the screen. First-accept-wins also rewards whoever primed a friend to tap instantly. REVIEW-3 #6 adds relation tags and one swap, but it does not address that one athlete can take every slot.
- Fix: split the cap per athlete (2 each, or 3 total with at least 1 reserved for each athlete), or hold pre-picked asks until the challenged athlete has had the screen for 15 s. Make the relation tags from REVIEW-3 #6 mandatory on the seated card, including "JOINED BY CODE" (B-1).

**M-13. Server-wide search (D-3) and the code (D-2) drop the "physically here" guarantee the shipped picker had.** NEW.
- Where: P-TKS-01 frame 1 search; D-2; D-3.
- What is wrong: the shipped candidates are friends or live athletes with a valid location tag near either competitor (`get_timekeeper_candidates`). Search by name across the whole membership, and a code that anyone can type, both seat people with no evidence they are at the mat. The timekeeper is the platform's anti-fraud witness (the consent text says the video exists "to verify the result, protect against fraud"). Server-wide name search also lets any member find any member's name for an ask they will receive. A ranked martial-arts app has real harassment cases for this, and only blocks are excluded.
- Failure scenario: M. Reyes searches for a friend at home, who accepts and "films" his living room. The timekeeper records a win. D. Okafor has to notice and dispute within 30 minutes under D-8.
- Fix: search results that are not nearby, or that have no location tag, get a "NOT NEARBY" tag on both athletes' phones, and the other athlete gets a one-tap "Ask someone else". Alternatively, require the seated timekeeper's location tag to fall within the on-the-mat band at Start when `match_location_required` is on. Rate-limit search, require 3 or more characters, and exclude anyone who has blocked either athlete (already in `_tk_invitee_refusal`; state it in D-3).

### MINOR

**MI-1. A false "shipped rule" claim: the find chip does not turn Signal Red.** NEW. P-TKS-01 frame 5 note: "The chip turns signal red in the last 2:00 (shipped rule)." The shipped `DeadlineChip` is amber always, "never Signal Red (review product minor 2)", and at 2:00 or less it only switches to bold with the full amber rule (`components/match-flow/crew/deadline-chip.tsx:17-24`). Built as written, this would add red as data, which breaks the brand rule. Fix the note.

**MI-2. The P-TKS-05 compare card omits the gap strip and consent gate.** NEW. It lists removed and moved items, but not the removal of A28's note (B-2) or of the consent gate (M-11). The compare card is the owner's diff, so incomplete diffs mislead. Fix by listing both.

**MI-3. The timekeeper's live screen shows weights, contradicting W1 as the brief words it.** NEW. BRIEF W1: "No weight UI on the timekeeper's phone." P-TKS-06 frame 1 (the timekeeper's phone) shows "172.5 LBS" and "171.4 LBS" in the athlete bar. P-TKS-04 frame 5 also names "D. OKAFOR'S WEIGHT IS BEING CHECKED" to the timekeeper. Either reword W1 to "no weight decisions on the timekeeper's phone", or drop weights from the timekeeper's live bar. Recommended: drop them, and make the hold reason "ON HOLD · ATHLETES ARE SORTING SOMETHING OUT", which does not name or shame the flagged athlete in front of the bench.

**MI-4. Whoever flags first stops the other athlete from flagging.** NEW. P-TKS-04 says "Only one re-weigh round per match" and "one flag at a time". It does not say whether the flagged athlete can then question the flagger. If they cannot, flagging first is a tactic. Fix: one flag per athlete per match, sequential.

**MI-5. The weight hold runs inside the 10:00 face-off timeout, and the flagger's decision has no clock.** NEW. A26 makes no Start within 10 minutes of seating a `faceoff_timeout` no contest, a different `cancel_reason` from `weight_dispute`. A flagger who sits on the "Weight's fine / cancel" card until the timeout ends the match without a `weight_dispute` record. That bypasses D-6's "repeat flaggers reviewed". Fix: give the decision card 2:00, then default to "continue", or record `weight_dispute` when a hold is open at timeout.

**MI-6. The flagged athlete's card is ambiguous.** NEW. P-TKS-04 frame 3: "THEIR STATED WEIGHT · M. REYES · 172.5 LBS" then amber "FLAGGED YOUR WEIGHT" in the same card. This reads as if M. Reyes's weight was flagged. Fix: move "M. REYES QUESTIONED YOUR WEIGHT" into the amber re-weigh panel only, and leave the opponent card unchanged.

**MI-7. Three-phone races at Start are not specified.** NEW. Three cases are open: Start versus a flag tap, Start versus "Save and ready" (a weight edit), and Start versus an athlete Leave. The boards say "flags only before the start" but not who wins a same-second race, or what the losing phone shows. Fix: the server orders all three under the match row lock (the start already locks). The loser sees "THE MATCH STARTED. YOUR CHANGE DIDN'T SAVE." (edit, flag) or the A7 path (leave). Draw it.

**MI-8. "Nobody on the app here?" is untrue for the code path.** NEW. P-TKS-01 frame 4. Entering a code needs an activated ELO RATED account: sign-up, terms, profile with weight, gender, date of birth and gym (CLAUDE.md activation rule). That is not achievable inside the remaining find window by someone "not on the app". Fix: "Someone here with ELO RATED who isn't on your list? Show them a code."

**MI-9. Busy and refused candidates are not drawn for search results.** NEW. The shipped deck has TK-P8 "Timekeeping another match", TK-P9 "Running their own match" and TK-P21 "can't timekeep". Server-wide search will return such people, and the boards show no row state for them. Fix: draw disabled rows with the reason.

**MI-10. The camera step after accept is a full screen with no tap but real reading load, and the tap table does not count it.** NEW. P-TKS-02 frame 3. It also does not cover "camera granted, microphone denied". Shipped capture still records without audio; the reel then has no audio and no beeps for audio sync (D-7). Fix: draw the microphone-denied variant ("You'll film without sound. Fine to start.").

**MI-11. D-10 is ambiguous about which window restarts.** NEW. A24 limits timekeeper edits to 30 minutes after the result was recorded. D-10 restarts the dispute window after an edit. If the edit window also restarts, a colluding timekeeper can keep editing indefinitely (edit at 29:59, again at 59:58, and so on). Fix: state that the edit window is anchored to the first record and never restarts; only the athletes' dispute window does.

**MI-12. The tap ladder misattributes savings, and off-path costs are uncounted.** NEW. P-TKS-00's "14: plus parallel timekeeper finding and no athlete confirm-result tap": parallel finding saves zero taps (it saves time and handoffs); all 2 come from D-8. The "first match 16" counts only the timekeeper's first time. Athletes with no recent timekeeper have nothing pre-ticked, so each first match also costs a tick, or a search plus typing. Uncounted off-path costs:
- code path: Show match code and Done for an athlete; Home row, 4 digits, Continue and Accept for the bench person, about 7 interactions;
- flag path: 3 to 5 interactions across two phones;
- Keep looking: 1 interaction;
- Record from my phone with its consent sheet and OS prompts.

Fix: add a second table, "off the happy path", and attribute the 6 saved taps honestly: 2 from W1, 2 from merging own weight into Ready, 2 from D-8.

**MI-13. REVIEW-3 #4's premise looks stale.** EXTENDS-REVIEW-3 #4 (likely wrong). Bead jits-qokf ("Prod push never fires") is CLOSED: "Push live on prod 2026-09-28" (Vault `app.settings.edge_function_url`). `request_match_timekeeper` notifies `timekeeper_requested` (TK-N1) through `_tk_notify`. The real remaining risk is narrower: asked people who never granted notification permission, and iOS Focus modes. Before rewriting the copy, verify TK-N1 push delivery on prod. UNVERIFIED end to end on a device.

### NIT

**N-1.** P-TKS-06: "REC 02:14" while the clock reads 02:46 elapsed, but P-TKS-05 says "Recording starts with the match", so REC should be 02:46 or more. Same on all four frames.

**N-2.** P-TKS-06 uses full names "MARCUS REYES" / "DANA OKAFOR"; every other board and the sample data use "M. REYES" / "D. OKAFOR".

**N-3.** P-TKS-01 frame 3 has red text "CONTINUES ON BOARD P-TKS-03" inside the phone mock-up, so an annotation reads as UI and adds a second red to that surface. Move it below the frame.

**N-4.** P-TKS-02 frame 4 draws Home with only the "ELO RATED" wordmark. The shipped tab header (jits-1ez5) has the wordmark, the rule, the rating, the status chip and the bell, and the timekeeping chip state (TK-H6) is the natural place for this request too.

**N-5.** The fused strip is placed by `margin-top: -10px` that cancels the parent's 10 px gap (P-TKS-03 and P-TKS-04 HTML). If built the same way in RN, the strip detaches whenever the gap token changes. Build it as a footer slot of the plate component. Also, the strip has no truncation rule. "TIMED BY" plus a long name plus "SETTING UP CAMERA" at 10 to 12 px `nowrap` will collide at large Dynamic Type sizes. Specify name truncation first.

**N-6.** P-TKS-02 frame 1 repeats "ABOUT 8 MIN IN ALL" in the chip and "About 8 minutes." in the body.

**N-7.** Board format checks pass: every board has exactly one `<script src="./support.js"></script>`, the root size equals `$preview` w/h, there is no script-built UI, no text is under 10 px, and no em dash appears in any board. The flag and edit links do have 44 px `min-height`.

## Owner questions

1. D-2: do you want to reopen PM8 (code join in timekeeper mode), knowing it needs blocks, busy, proximity, a 6-character code, rate limits and an athlete-side removal before it is safe (B-1)? Or should the code wait for D-3 search to prove insufficient?
2. Should the A28 weight-gap note stay on the athlete face-off (B-2)? This review reads A28 as binding.
3. Pause: may the timekeeper's phone backdate a pause by up to about 3 s, and what happens if a pause reaches the server after time up (B-3)?
4. The fused seat: may it use the athletes' NOT READY / READY words instead of CAMERA READY, and should it show AWAY and CAN'T FILM states (M-1, M-4)?
5. Sandbagging under W2: should the opponent see a neutral "{n} LBS UNDER PROFILE" tag, and should large self-edits need a second tap (M-7)? Does this count as an Elo hint under A11? This review thinks it does not, because it shows weight, not points.
6. Should runners-up stay on standby until the seated timekeeper's camera is up (M-8)?
7. Ask cap: per athlete or per match? And does an open multi-ask make that person "busy" for other matches at the gym (M-5, M-12)?
8. D-8: will you accept a self-checking Record button ("RECORD M. REYES WIN BY RNC") as the replacement safety check, and is the loser's verdict primary "Dispute result" or "Back to Arena" (M-9)?
9. D-10: is the timekeeper's edit window anchored to the first record (MI-11)?
10. Timekeeping consent: is "decline AI processing means you cannot timekeep" acceptable as stated copy (M-11)?
11. Is a timekeeper found by server search or code, and not nearby, acceptable without a "NOT NEARBY" tag (M-13)?
12. Background upload and possibly audible cues need a TestFlight build. Should P-TKS-07 frame 4 and P-TKS-06 be drawn for the current binary first (M-6, M-10)?

UNVERIFIED in this review: on-device behaviour of `expo-av` playback during `expo-camera` recording on iOS; end-to-end TK-N1 push delivery on prod; the "today" tap counts in BRIEF (taken from the two earlier audits, not recounted here); the per-match versus per-device storage of timekeeper consent beyond what `consentedIn` shows.
