# Proposed (Nov 30 Timekeeper, simplified): design brief

Status: PROPOSAL FOR OWNER REVIEW, 2026-11-30. Nothing here is built. Target page on the canvas "ELO RATED Native Screens": a NEW page, id `timekeeper-simplified`, name "Proposed (Nov 30 Timekeeper, simplified)". Board ids use the prefix `P-TKS-`.

## Why

The owner asked for a UX audit of the shipped timekeeper (TK) flow and a version that is "way easier" for users. Two audits of the shipped code (origin/development 40047bda) found:

- A repeat TK match costs 20 interactions across three people (challenger 6, challenged 5, timekeeper 9 incl. a hold); a first match costs 24 (the timekeeper adds a consent sheet, Grant Access and two OS prompts). The two-athlete flow (flag OFF) costs 15.
- The biggest structural friction: (1) recruitment only finds in-app friends or people live in the Arena, the picker never refreshes and search never reaches the server; (2) a strict serial three-person handshake with its own timer at each step (2:00 ask lapse, 10:00 pick deadline, 10:00 face-off, 10:00 pause, 10:00 result stall); (3) a failed timer throws progress away; (4) each phone hides why it is waiting; (5) the phone is a poor gym tool (silent cues, pause waits for the server, nested scrolling finish list, upload babysitting).

## Binding owner decisions (2026-11-30, override D5/A19/R12)

- W1. The timekeeper does NOT confirm weights. No weight UI on the timekeeper's phone.
- W2. Each athlete confirms ONLY their own weight. Nobody is required to confirm the opponent's weight.
- W3. An athlete can still optionally flag/stop if the opponent looks heavier. The flag is an option, not a step.

Earlier decisions that still bind (DECISIONS.md, jits_web-tk-design/specs/timekeeper-mode): portrait recording (A21), no Elo stakes or hints before or during a match and the confirm screen shows no rating (A11, A25), timekeeper leaving mid-match = no contest (A7-ish, Oct 19), result edit only in the first 30 min (A24), both flag-ON and flag-OFF flows first-class (two-athlete flow is not changed by this page), no AI vendor names in copy, no em dashes anywhere in copy.

## Proposed flow (what the boards draw)

Sample data (same as Oct 15): M. Reyes (challenger, 172.5 LBS), D. Okafor (opponent, 171.4 LBS), J. Cruz (timekeeper). Recent timekeeper: J. Cruz. Bench person not a friend: S. Patel.

### 1. Challenge and accept (unchanged taps)
Challenger taps ROLL; challenged taps Accept. TK-AR1 copy corrected to say one of you asks (not "together").

### 2. Find a timekeeper (biggest change)
- One screen for both athletes: "Who's timing?" with sections in this order: RECENT TIMEKEEPERS (people who timed for either athlete before), HERE NOW (live nearby, with the distance band shown, e.g. "ON THE MAT"), FRIENDS.
- The list refreshes on its own (live) and supports pull to refresh.
- Search reaches the server: any ELO RATED member by name (not only the loaded list).
- Ask up to 3 people at once. The first to accept is seated; the other asks are withdrawn automatically with a quiet note to them ("J. Cruz is timing this one"). Replaces one-at-a-time asks.
- No one on the app? "Show match code" fallback: a 4-digit code and QR that a bench person enters from Home ("Timekeep a match"). (Deferred Q4 brought back: OWNER DECISION.)
- Each athlete sees their weight HERE while waiting: an information card "YOUR WEIGHT 172.5 LBS" with "Not my weight? Edit" (owner, Dec 1: no separate confirm button; the face-off's "Ready at {w} lbs" is the one confirm). Correcting weight no longer waits for the timekeeper (fixes P2-1).
- Deadline: one calm chip "10:00 TO FIND A TIMEKEEPER"; on expiry offer "Keep looking (+5:00)" once instead of cancelling straight away (OWNER DECISION).

### 3. The asked person (timekeeper request)
- Sheet shows WHO is asking ("M. Reyes asked you"), the matchup with avatars, the match length ("6 MIN MATCH"), and what it commits them to ("Film in portrait, run the clock, record the result. About 8 minutes. Keep the app open until the upload finishes.").
- First time: consent text shown on the sheet, one button "Accept and film" records consent and accepts (merges the separate "Before you film" sheet). App Review 5.1.2(i) still satisfied: the consent text is visible and the button names it. Not first time: "Accept".
- Camera and microphone permission are asked right after Accept, before the face-off, with a one-line explainer (not on the face-off under the no-contest timer).
- The request can be reopened from Home (banner "M. Reyes asked you to timekeep · Open") until it lapses. Decline asks "Decline?" only if tapped within 2 s of the sheet opening (anti mis-tap), otherwise one tap.

### 4. Face-off, athletes (W2, W3)
- One big button, always: "Ready at 172.5 lbs" (confirms own weight + ready in one tap; owner, Dec 1), with "Not my weight? Edit" text link (re-weighs this match).
- The opponent's stated weight is information only: "D. OKAFOR · 171.4 LBS".
- Optional flag: a small text link "Opponent's weight looks off?" placed at the top by the opponent's weight, at least 24 px from any button. Never a full-width button.
- Status line names the real blocker: "J. CRUZ IS SETTING UP THE CAMERA", "WAITING FOR D. OKAFOR", "J. CRUZ STARTS THE MATCH".
- The "Record from my phone" optional toggle is collapsed into a small row (D8 keeps it optional).

### 5. Weight flag (W3), bounded with no arbiter
- Tap the link opens a sheet: "Question D. Okafor's weight?" with "Ask them to re-weigh" (primary), "Cancel match (no contest)" (destructive, not default) and a large "Never mind".
- Flagged athlete: "M. Reyes questioned your weight. Re-weigh once, then M. Reyes decides." with a weight field and "Submit new weight".
- Flagger after the re-weigh: "D. Okafor re-weighed: 173.0 LBS" with "Weight's fine, continue" (primary) and "Still not right, cancel match".
- Cancel = no contest, no rating, cancel reason `weight_dispute` recorded per athlete (OWNER DECISION on whether it ever counts against the flagger).
- Timekeeper sees "ON HOLD · D. OKAFOR'S WEIGHT IS BEING CHECKED"; Start stays disabled; they do nothing.
- Only one re-weigh round per match. Flags only before the start.

### 6. Face-off, timekeeper (W1)
- No weight UI. Two athlete rows showing READY / NOT READY, the camera preview (portrait, wide lens tag on iOS), one Start button. Start reason names the athlete: "WAITING FOR D. OKAFOR".
- Camera already granted at accept, so no permission card here.
- The no-contest countdown is hidden until the last 3:00 ("NO CONTEST IN 2:59").

### 7. Live
- Audible cues from the timekeeper's phone: 3-2-1 beeps, a buzzer at time up, a double beep at 10 s left (OWNER DECISION: gym etiquette; also helps audio sync per jr_be-zya.15). A speaker icon toggles it.
- Pause is instant on the phone (local first, synced after) with a visible "PAUSED · SYNCING" state, so the clock never runs on after a tap.
- Athletes' phones: read-only "J. CRUZ RUNS THE CLOCK" (unchanged).

### 8. Result
- Timekeeper: winner tiles (M. Reyes / Draw / D. Okafor), then the 8 most common finishes as chips plus "Other finish" opening a searchable list (A12 keeps the full list, only its order and access change), finish time prefilled, one "Record result".
- Athletes: no required "Confirm result" tap. The verdict screen shows the result with "Dispute result" (secondary) and "Back to Arena". Not disputing within the confirm window counts as confirming (already shipped behaviour for leaving). (OWNER DECISION: drops the explicit confirm tap; the rating was already applied at record.)
- Timekeeper done screen: "Result recorded. Thanks for timing!" with upload progress and "Upload continues in the background" where supported; "Done".

## Tap budget (repeat match, interactions = taps + holds)

| Role | Today (shipped, weight sub-flag ON) | Proposed |
|---|---|---|
| Challenger (asks) | 6: Roll, Ask, Confirm lbs, Weight looks right I'm ready, Confirm result, Back | 4: Roll, Ask, Ready at 172.5 lbs, Back |
| Challenged | 5: Accept, Confirm lbs, Weight looks right I'm ready, Confirm result, Back | 3: Accept, Ready at 171.4 lbs, Back |
| Timekeeper | 9: Accept, Confirm A, Confirm B, Start, Hold, winner, finish, Record, Done | 7: Accept, Start, Hold, winner, finish chip, Record, Done |
| Total | 20 (first match 24) | 14 (first match 16: Accept and film merges consent; camera + mic OS prompts remain) |

Handoffs per athlete before the clock: today 3 serial (ask then accept, weights, ready then start); proposed 2 (timekeeper seated while athletes are already weighed in, then Start).

## Owner decisions this page asks for
D-1 Ask up to 3 at once (first accept wins). D-2 Bring back the match code / QR fallback (Q4). D-3 Server-wide name search. D-4 One "+5:00 keep looking" extension. D-5 Merge consent into "Accept and film". D-6 Weight flag ends after one re-weigh; flagger can cancel as no contest; neutral or counted. D-7 Audible cues from the timekeeper's phone. D-8 No required athlete confirm tap (silent confirm unless disputed). D-9 Does the two-athlete flow (flag OFF) also move to own-weight-only? (Not drawn; this page changes TK mode only.) D-10 A timekeeper edit after a silent confirm restarts the 30-min dispute window and notifies both athletes. D-11 Ratings during a match: drop the current ratings from the picker rows and the live bar (extends A11). The verdict keeps the rating (A25 covers the confirm screen only).

## Build notes from the code audit (for the map board and the later build plan)

The weight decision is NOT a flag flip. Today the server hard-requires both athletes' opponent checks in TK mode, and "Weight looks right, I'm ready" silently writes a confirmed opponent check. Needed:
- Backend: `_tk_start_blockers` drops the athlete `weight_check_pending` rule (keep `weight_flagged`; recheck only after a flag); `mark_match_ready` allows a plain ready (client sends false, no fake confirmed rows); `_tk_reweigh_for_match` treats a voluntary own-weight correction as updating the rated weight and clearing only that athlete's ready; set `timekeeper_weight_check = false` (data, per-match snapshot).
- Mobile: TK-F4 becomes "I'm ready"/"Ready at {w} lbs" sending `markMatchReady(..., false)`; the flag link stays available after ready until Start; "Edit weight" must call `reweigh_for_match` (the match's rated weight), not the profile weight editor (today the only way to change the match weight is after being flagged); harness flows and pgTAP for start blockers, ready and reweigh are rewritten.
- Two-athlete mode (D-9): server already has `opponent_weight_check_required` off, but the client forces the check plate; dropping the recheck rule there reopens the "re-weigh after both confirmed, then start" hole (rating stakes change unseen), so it needs an owner call.
- Tap count with only the weight change: TK repeat 20 to 18 (timekeeper 9 to 7). Merging own-weight confirm into ready: 16. The rest of the 14 comes from finding the timekeeper in parallel and dropping the athlete confirm-result tap.

## Round 2: owner decisions and redraw spec (Dec 1, 2026)

This section OVERRIDES anything above that it contradicts. It folds in REVIEW-3-ACTORS.md (three-actor review) and REVIEW-ADVERSARIAL.md (adversarial review). The owner answered five questions directly (marked OWNER) and delegated the rest to the recommendations below (marked REC, owner said "your recommendation").

### Owner answers (Dec 1)
- OWNER. D-2 DROPPED: no match code and no QR in timekeeper mode. PM8 (no code join in TK mode) stands. Remove the code screens (P-TKS-01 frame 4 "Show match code", P-TKS-02 "join by code" frame) and every mention of codes, QR, "JOINED BY CODE" and the code half of the +5:00 rule. The "nobody here" case becomes: search, pull to refresh, Keep looking (+5:00), or leave.
- OWNER. Timekeeper readiness on the athletes' phones: YES, only if reliable and simple. REC implementation: the timekeeper seat under the VS plate uses the athletes' words, NOT READY (amber dot) and READY (ink check), plus AWAY (amber dot). Source: the timekeeper's existing 15 s presence heartbeat carries one extra boolean `camera_ready` (camera permission granted AND timekeeper consent version current AND preview mounted). READY = fresh heartbeat with camera_ready; NOT READY = fresh heartbeat without it; AWAY = one missed heartbeat. No new table, no broadcast. The camera detail lives only in the status line ("J. CRUZ IS GETTING THE CAMERA UP"; when permission or consent is missing for more than 20 s: "J. CRUZ CAN'T FILM YET · ASK SOMEONE ELSE"). The weight hold never appears in the timekeeper's seat; it appears once, in the status line. Build the seat as a footer slot of the plate component (not a negative margin); the name truncates first.
- OWNER (REC chosen, "keep if fallout is simple"). D-1 becomes a QUEUE, not parallel asks: "Pick up to 3. We ask them one at a time." The server keeps one open ask per match (shipped `request_already_open` and `_tk_busy_as` unchanged, so other matches at the gym are never starved and there are no accept races or withdrawal notices). Each ask lapses after 1:00 (was 2:00) and the next name is asked automatically on decline or lapse. Either athlete can add names to the shared queue; at most 2 of the 3 come from one athlete (fixes "one athlete picks the timekeeper"). The next queued person stays on standby until the seated timekeeper's seat shows READY or 60 s pass; if the seat fails (camera denied, left), the next name is asked automatically and the athletes keep their READY. Rationale: same taps for the athletes, zero new concurrency on the server, one tap less of cleanup.
- OWNER. Weight trace: YES. On "THEIR STATED WEIGHT" the opponent sees a neutral amber tag when the match weight is more than 5.0 lbs under that athlete's profile weight: "8.0 LBS UNDER PROFILE". The own-weight Edit sheet asks a second tap when the change is more than 5.0 lbs ("172.5 to 127.5 lbs: that's 45.0 lbs less. Save?"). The match weight minus profile weight is stored per match for admin review. This shows weight, not points, so it does not break A11.
- OWNER (delegated). D-12 to D-17 use the recommendations below.

### Decisions taken on recommendation
- D-12: an opponent weight edit after I'm ready clears MY ready. My plate shows the opponent's new weight with an amber "UPDATED" tag and the line "D. Okafor changed their weight to 175.0 lbs." The timekeeper sees "D. OKAFOR UPDATED WEIGHT" in the status line and Start waits for me.
- D-13: relation tags on every queue row and on the seated card, from each athlete's side ("M. Reyes's friend", "Timed 4 of M. Reyes's matches · 0 of yours", "NOT NEARBY"), plus one no-blame "Ask someone else instead" before Start (either athlete, once per match), and the line "Every match is filmed. Either of you can dispute for 30 min." No approval step.
- D-14: "Filmed by @jcruz" on the reel endcard and the athletes' share caption (the timekeeper can opt out in settings), and a first-look push to the timekeeper for winner reels only (Oct 23 rule).
- D-15: pre-pick the timekeeper queue while the challenge is pending; the first ask fires when the challenge is accepted. The per-athlete cap of 2 and the one swap keep it fair.
- D-16: keep the beeps in the reel audio (authentic, no backend work).
- D-17: a 30 s background grace for the timekeeper before "timekeeper left = no contest"; during the grace the seat shows AWAY on both athletes' phones.
- D-6 refined: no cancel from the first flag sheet; cancel is offered only after the one re-weigh; the flagged athlete gets "My weight is right: 171.4 lbs"; one flag per athlete per match; the flagger's decision card has 2:00, then the match continues; a hold still open at the face-off timeout is recorded as `weight_dispute`. The flagged athlete's opponent card is unchanged; "M. REYES QUESTIONED YOUR WEIGHT" lives only in their amber re-weigh panel.
- D-10 clarified: the timekeeper's 30-min edit window is anchored to the first record and never restarts; only the athletes' dispute window restarts after an edit.
- Consent (M-11): the sheet shows the consent text and "Accept and film" whenever this account's timekeeper consent version is not current, otherwise plain "Accept". Add "To timekeep, you need to allow this. Decline if you'd rather not." Consent at sign-up is NOT drawn (needs legal); the face-off consent gate stays as a fallback.
- Push (REVIEW-3 #4 withdrawn): push is live on prod (jits-qokf closed 2026-09-28). Keep "We'll buzz you" copy.

### Fixes from the adversarial review (all to be drawn)
- B-2: restore the A28 weight-gap line on the athlete face-off: "1.1 LBS APART · SAME DIVISION" with the shipped note "Weight gap: the heavier athlete is favoured." (wording per `faceoff-body.tsx:60-82`).
- B-3: pause stays server-authoritative. The clock freezes on the timekeeper's phone at the tap; the pause carries the tap time in server-clock terms; the server accepts it up to 3 s late and refuses it after time up. "PAUSED · SYNCING" for at most 5 s, then amber "NOT SYNCED · CHECK YOUR CONNECTION" and the clock rolls back to the server. Draw the refused-after-time-up state.
- M-9: the Record button names the outcome ("RECORD M. REYES WIN BY RNC"). Draw the loser verdict: "Dispute result" is a full-width secondary directly under the result, plus "COUNTS NOW · OPEN TO DISPUTE UNTIL 7:42 PM". The winner keeps the rating block (A25/PM9) and the one quiet dispute line.
- M-10: the timekeeper done screen's default is the current binary: "KEEP ELO RATED OPEN · 64%", Done is secondary and warns before leaving; the background-upload variant is labelled "after a TestFlight build". Time copy: "About 15 minutes, including the upload."
- M-13: search needs 3 or more characters, is rate limited, excludes anyone who blocked either athlete; a result with no nearby location tag is tagged NOT NEARBY on both athletes' phones.
- MI-1: the find chip is amber always, never Signal Red (bold with full amber rule at 2:00 or less).
- MI-2: the P-TKS-05 compare card lists every removal honestly ("moved to fallback" for the camera card and consent gate).
- MI-3: no weights on the timekeeper's phone at all (drop them from the live bar); the hold reason on the timekeeper's phone is "ON HOLD · WEIGHT CHECK", naming nobody.
- MI-7: draw one race result: "THE MATCH STARTED. YOUR CHANGE DIDN'T SAVE."
- MI-10: draw the microphone-denied variant: "You'll film without sound. Fine to start."
- MI-12: the tap ladder attributes savings honestly: 2 from W1 (timekeeper weight confirms), 2 from merging own weight into Ready, 2 from D-8. Add a small "off the happy path" table (flag path, Keep looking, Record from my phone, swap).
- N-1 REC time matches the clock; N-2 use "M. REYES" / "D. OKAFOR" everywhere; N-3 no annotation text inside phones; N-6 no repeated "8 min".

### REVIEW-3 items to draw (still open)
Tier 1 #1 (D-12), #2 (D-6 refined), #3 (rating payoff re-keyed to first view of the result), #5 (queue row states SENT, SEEN, TIMING, SAID NO, NO ANSWER, plus QUEUED and STANDBY), #6 (D-13), #7 (live layout: slim top band, clean middle, big Pause under the thumb, HOLD TO END opposite). Tier 2 #8 (NEW board P-TKS-08: reel arrival and Instagram share), #9, #10 (with M-10), #11 (D-15), #12 (pre-tick only people HERE NOW), #13 (time up preselects Draw), #14 (plain Accept per the consent rule above; "About 15 minutes, including the upload"), #15 (moments, Motion Rule). Tier 3 #16 to #23 (copy).

### Build notes table (replaces the build notes above for planning; the map board shows it)
Each line is BACKEND, MOBILE (OTA) or NATIVE (TestFlight):
- BACKEND: drop `weight_check_pending` from `_tk_start_blockers`; plain ready in `mark_match_ready`; own-weight edit via `reweigh_for_match` clears only own ready and the opponent's ready (D-12); profile delta stored; ask queue (ordered names, 1:00 lapse, auto-advance, standby, 2-per-athlete cap, one swap); `camera_ready` on the presence heartbeat; 30 s grace; pause backdating (3 s bound, refuse after time up); server search RPC (3+ chars, rate limit, blocks); `opened_at` on asks; flag rules (one per athlete, 2:00 decision, `weight_dispute` at timeout); D-10 window anchoring.
- MOBILE (OTA): all screens on P-TKS-01 to P-TKS-08 except below; verdict payoff re-key; Record button naming the outcome.
- NATIVE (TestFlight): background upload; audible cues while recording (UNVERIFIED: iOS audio session that mixes with recording and plays on silent).

## Round 3: D-9 decided (Dec 2, 2026)

This section OVERRIDES anything above that it contradicts. It answers D-9 from the list of owner decisions and nothing else; Rounds 1 and 2 stand as written for timekeeper mode.

### Owner answer (Dec 2), verbatim
- OWNER. D-9: "I'm ok with opponent not having to verify their opponents weight in any match. Only their own, with the ability to flag their opponent."

### What it means
- W2 and W3 now apply to EVERY match, including the two-athlete flow that runs when there is no timekeeper. Each athlete confirms only their own weight. Nobody is required to confirm the opponent's weight. Flagging the opponent stays an option, never a step.
- This withdraws two statements above: "two-athlete flow is not changed by this page" (binding decisions) and "D-9 ... (Not drawn; this page changes TK mode only.)". The two-athlete face-off's weight step and ready step change; everything else in the two-athlete flow stays as shipped (who starts the match, the recording toggle, live, result, the confirm step, dispute rules).

### Facts checked in code (Dec 2)
- The server already leaves the opponent check optional: `opponent_weight_check_required` is seeded off, and the two-athlete `start_match` only asks for two confirmed checks when it is on (jr_be `20260930195443_opponent_weight_checks.sql:138-162`, `20261021100300_timekeeper_faceoff.sql:1000-1012`).
- The mobile client forces the check: the opponent's plate becomes "YOUR CHECK" with Confirm and "Doesn't look right" as soon as my own weight is in, and the face-off does not move on until my check is confirmed (`apps/mobile/components/match-flow/faceoff/faceoff-body.tsx:68`, `:86-87`, `:99-100`; `apps/mobile/lib/match-flow/use-faceoff.ts:283-295`).
- In a two-athlete match nobody presses Start and ready is not stored on the server: each phone broadcasts ready and starts the match itself when it sees both (`use-dual-auto-start.ts:174`, `use-faceoff.ts:155-156` and `:304-313`). The hole "re-weigh after both confirmed, then start" is closed today only through the check row the forced plate writes (`20261021100300_timekeeper_faceoff.sql:1113-1120` and `:1135-1139`).

### How the hole stays closed (reuse, no new design)
- D-12 applies to two-athlete matches as written: an opponent weight edit after I'm ready clears MY ready. My plate shows the opponent's new weight with the amber "UPDATED" tag and the line "D. Okafor changed their weight to 175.0 lbs." The match cannot start until I tap "Ready at {w} lbs" again.
- Because a two-athlete match has no timekeeper Start, D-12 becomes a server rule in both modes: ready is stored on the server, an own-weight edit deletes both readies, and the server refuses to start a match that is missing a ready or has an open weight flag. Each ready tap also tells the server which opponent weight was on screen, and a ready aimed at a weight that has since changed is refused, so a tap on a stale screen cannot start the match either. This is an assumption drawn from the owner's sentence, not something he said; the orchestrator asks him at kickoff and confirms it with test evidence at G1 (BUILD-PLAN section 12, assumption 10).
- The weight flag is the P-TKS-04 flow unchanged: the flag link by the opponent's weight, "Ask them to re-weigh", one re-weigh, D-6 refined (no cancel on the first sheet, "My weight is right: {w} lbs", one flag per athlete per match, 2:00 for the flagger's decision, cancel only after the answer, recorded as `weight_dispute`).
- The weight trace is unchanged: the amber "{n} LBS UNDER PROFILE" tag on the opponent's stated weight when the match weight is more than 5.0 lbs under the profile weight, the second tap for an own-weight edit of more than 5.0 lbs, and the delta stored per match.
- Differences forced by having no timekeeper: no timekeeper seat, status line or camera line; the filming control and the "No one is recording this match" alert stay (see Round 3b for the new card); the match still starts on its own when both athletes are ready; there is no face-off timeout, so an unanswered flag holds the match until it is answered or someone leaves (open question for the owner).

### Phones that have not updated
- A phone on an old bundle cannot follow the new rules. The rules are therefore chosen per match, from a capability the app declares on every request (`own_weight_v1`, separate from the timekeeper capability and not a feature flag): when both phones declare it the match uses the own-weight rules above; when either phone is on an old bundle the match behaves exactly as it does today, check plate included. The old screen goes away as phones update, and is removed from the app with the next binary.

### Boards
- No board is drawn for the two-athlete face-off in this round. It is P-TKS-03 and P-TKS-04 without the timekeeper elements, using the shipped two-athlete status strings. The build's Phase 0 lists the copy as a design task and names a board "P-TKS-09 Two-athlete face-off" as owed to the next design pass only if a string turns out to have no source. The "Current app" board for the face-off is redrawn by `/canvas-sync` after release, as for any shipped change.

### Tap budget, two-athlete match
- Today 15 interactions. Each athlete loses "Confirm {w} lbs" and the opponent check "Confirm" and keeps one "Ready at {w} lbs" tap, so the expected count is 11 (to be recounted by the PM and counted by the harness).

### Build notes (added to the Round 2 table)
- BACKEND: a per-match rule snapshot from the two phones' `own_weight_v1` capability, stamped into its own columns; a reset of capability values stamped by old bundles; the weight seen on `mark_match_ready` (refused `weight_changed` when stale); own-weight dispatch in the two-athlete bodies of `start_match`, `reweigh_for_match` and `check_opponent_weight`; `mark_match_ready` for two-athlete own-weight matches; the two-athlete cancel for `weight_dispute`; the flag decision deadline on the tick. The shipped two-athlete bodies stay byte for byte for matches with an old-bundle phone.
- MOBILE (OTA): the two-athlete own-weight face-off built from the P-TKS-03 and P-TKS-04 components; the shipped check plate kept only for matches with an old-bundle phone.
- ROLLBACK: turning `timekeeper_role` off no longer brings back the old two-athlete weight screen. The D-9 rollback is an OTA that stops declaring `own_weight_v1`: new two-athlete matches then use the shipped check plate again, timekeeper mode is not affected, no migration or flag is touched, and a face-off already open under the new rules is ended by Leave (a few minutes of drain).

## Round 3b: filming made the default (Dec 2, 2026)

This section OVERRIDES anything above that it contradicts. It answers three owner comments left on the boards on Dec 2.

### 1. Film from your phone too (P-TKS-03, owner: "We should make this more visible. we WANT users to film when possible.")
- Replaces the collapsed "Record from my phone" row (Round 1 section 4, last bullet) with a full-width card directly under the opponent's weight card, above the status line and Ready, visible without scrolling. Plate surface, strong hairline, 4 px corners, a video icon, and the app's one switch on the right (`apps/mobile/components/ui/switch.tsx` `switchColors()`: ink track when on, ink-3 track when off, Void thumb). Never Signal Red (Ready stays the one red primary), never Gain Green, no dashed border, no shadow.
- Copy. Title: "Film from your phone too". When ON: "Your phone films from where it sits. Prop it up facing the mat." When OFF: "Two angles make a better highlight." (the in-app noun, `TERM` in `video-status-copy.ts`). Inside the card, under the copy, the opponent's shipped choice line stays in timekeeper mode too: "D. OKAFOR RECORDING", "NOT RECORDING" or "· CHOOSING" (`faceoff-body.tsx:191-205`); only the "No one is recording this match" alert stays two-athlete only, since the timekeeper always films. First time (consent or camera permission missing) adds one line: "Turn it on and we ask for the camera and mic once."
- Default rule. The switch is ON by default when this phone already has camera permission AND this account's athlete recording consent is current AND it has room for the recording. Without permission or consent it shows OFF with the first-time line. Low space uses the shipped threshold (`lib/video/recording-space.ts`: match seconds x 1 MB/s x 1.2, so 432 MB for a 6:00 match): below it the card defaults OFF and carries the shipped amber alert inside the card ("Not enough space on this phone to record. Free up {n} GB.", solid amber rule, never dashed); the athlete can still turn it on, since the check is advice, never a gate. The space check moves from "after the switch is on" to "when the face-off opens" (P-TKS-03 frame 1c). Turning it OFF applies to this match only; the next match starts ON again (today `recording-optin.ts` is OFF on first use and remembers the last choice per device). The switch still locks at Ready, as shipped (`faceoff-body.tsx` `disabled={f.myReady}`), and the boards draw it dimmed (the platform disabled look) on every ready frame. The card hides during a weight hold (P-TKS-04 frames 3 and 5) and the choice is kept.
- First time. One tap on the switch opens the shipped "Before you film" consent sheet (`use-ai-consent-gate.ts`, "Allow and film" or "Not now"), then asks for camera and microphone straight away (today the OS prompts wait for the ready step's camera card, `match-recorder-surface.tsx`). Denied camera sets the card back to OFF. Denied microphone films without sound, no tap.
- Taps. Happy path with permission, consent and space: 0 extra taps (the TK repeat total stays 14). Turning it off for a match, or on despite low space: +1. First time: +2 (the switch and "Allow and film") plus the two OS prompts. The map's off-path row reads "0 / +1 / +2". The map's off-path table is updated.
- Where. P-TKS-03 frames 1 to 5b (ON), new frames 1b (first time) and 1c (low space), and every athlete face-off on P-TKS-04 and P-TKS-05 (frame 4) that showed the row. The two-athlete face-off (Round 3) uses the same card and default rule in place of the shipped row; it keeps the opponent's choice line ("D. OKAFOR RECORDING") and the "No one is recording this match" alert, which this note recommends redrawing with a solid amber rule instead of the shipped dashed border. Rename the old phrase wherever it is copy: `match-feed-media.tsx` `RECORDING_HELPER`, `matches-zero-state.tsx`, `film-room-states.tsx`, `video-status-copy.ts` `nobodyRecordedHelper`, `lib/highlight/reel-lane.ts:58` `recordingHelper` and `lib/match-flow/timekeeper-copy.ts:290` `recordFromMyPhone` all carry the old phrase. The first five are helper sentences built on "Turn on Record from my phone at face-off" (`nobodyRecordedHelper` ends "...at the face-off next time."); they should say "Turn on Film from your phone too at the face-off" with the rest of each sentence unchanged. `timekeeper-copy.ts:290` is only the label "Record from my phone", which becomes "Film from your phone too". Their tests pin the strings.
- Build impact: MOBILE (OTA) only. The camera and microphone usage strings are already in `app.json` (NSCameraUsageDescription, NSMicrophoneUsageDescription and the expo-camera plugin), and the permission requests use the expo-camera hooks already in the 1.0 binary (`use-video-recorder.ts`). No native change, no TestFlight build. No backend change (recording intent is already written per match by `recording-intent.ts`).

### 2. Dispute line lower and quieter (P-TKS-07, owner: "Move this lower and make it less bold")
- Overrides M-9's "full-width secondary directly under the result". On every athlete verdict (winner, loser, defended) the line "COUNTS NOW · OPEN TO DISPUTE UNTIL 7:42 PM" and "Dispute result" move to the bottom of the screen, just above Back to Arena. The line is ink-3 mono at normal weight; Dispute result is a plain underlined ink-2 text link at normal weight with a 44 px hit area (no fill, no outline, no red, no dashes). The loser keeps one more ink-3 sentence above the link: "Wrong result? Dispute it and an admin reviews the film. Nothing else to do if it's right." Disputing stays one tap.

### 3. The larger upload component on the athlete verdict (P-TKS-07, owner: "I like the larger upload component.")
- The thin "FILM: J. CRUZ'S ANGLE · UPLOADING" line on the athlete verdicts is replaced by the shipped Film status plate, verdict variant (`components/video-status/film-status-plate.tsx`, jits-n2im.25), which the shipped verdict already renders. It is drawn in the Round 3b default, where both athletes film, so three angles are expected: FILM with the UPLOADING tag in the neutral progress tone; the line "Film is coming in from 3 phones." (`PHASE_COPY.collectingManyLine`); the helper "Your highlight uses every angle that arrives." (`collectingManyHelper`, shown only while the fusion gate is live for the match, `multi_angle_highlights_enabled` on in prod since Oct 14; otherwise "Your highlight starts as soon as it's in."). Rows in the shipped order (`lib/video/film-status.ts` `buildRows`): YOUR ANGLE first with "Keep ELO RATED open until your film uploads." (`lib/video/upload-copy.ts` `keepOpenCopy(false)`; no installed binary has background upload, M-10), then the opponent's angle, then J. CRUZ'S ANGLE with the TIMEKEEPER chip, each with its 2 px track and percent.
- Filming turned off (not drawn): the YOUR ANGLE row and its keep-open line go away, and with only the timekeeper filming the plate reads "Your film is on its way." and "Your highlight starts as soon as it's in."
- Order on the athlete verdict: verdict, VS, rating, Film status plate, then (low on the screen) the quiet dispute line, then Back to Arena.
- Build impact for 2 and 3: MOBILE (OTA) only, no new strings beyond the moved ones.

## Round 4 (Dec 2): expert review and owner decisions

This section OVERRIDES anything above that it contradicts. It absorbs the UX, UI and growth expert review of this proposal (`_scratch/expert-ux.md`, `expert-ui.md`, `expert-growth.md`) as checked claim by claim by an independent verifier (`_scratch/expert-verify.md`, which gives file and line evidence and corrects the claims it found partly true), and the owner's decisions of Dec 2, 2026. The work list is `_scratch/round4-fixlist.md`. Where the verifier marked a claim partly true, this section follows the verifier, not the expert. The build consequences (tests, migrations, owners) are in BUILD-PLAN Revision 6.

### Owner decisions (Dec 2)

**A1. Tap marks on the winner's result only (question 21, resolved).** The three red tick marks beside the verdict rating, which the shipped code calls "the tap", now appear only on the winner's result. The loser never sees them, including after a submission loss, where today's code draws them filled and still (`apps/mobile/components/match-flow/verdict/rating-moment.tsx:156`, and the recorded-result row of the confirm step at `components/match-flow/steps/confirm-step.tsx:289`). The winner keeps the animated marks and the triple haptic. Why: three Signal Red marks beside a rating loss read as punishment, add no information (the finish is already in the copy) and use red as decoration. On the winner they are part of a celebrated moment that feeds the share impulse. This changes shipped behaviour in both modes, so it is an owner-approved exception to "the two-athlete flow is not otherwise changed", and DESIGN.md's Motion registry row "The tap" must drop "the loser sees them filled, still and silent".

**A2. No third person in timekeeper mode: the Oct 18 to 19 rule stands for the alpha.** With `timekeeper_role` on there is still no two-athlete fallback: a pair that cannot find a timekeeper is cancelled as `no_timekeeper`. The growth expert called this a growth cap at every new or small gym, and the verifier confirmed it as fact but classed it as an existing owner decision, not a design slip. The owner keeps the rule for the alpha, with two additions. The build must measure the `no_timekeeper` cancel rate (per accepted timekeeper-mode challenge). And there is a new open question: before timekeeper mode is widened beyond the alpha, decide whether the 0:00 sheet offers "Play without a timekeeper", which would run the D-9 two-athlete own-weight match. No board changes for A2.

**A3. Upload cap (question 22, resolved).** The cap of 10 uploads per athlete per rolling 24 hours stays for an athlete's own angle, but timekeeper angles no longer count toward it and are never refused by it. Why: a gym's regular timekeeper can pass 10 films in a day, and today the 11th timekeeper film is refused after a full match, which loses the evidence film that disputes rely on and the main reel angle. The athlete's cap is now checked when the face-off opens, not after the match: at the cap, the "Film from your phone too" card defaults OFF and carries a reason line, for example "You've hit today's upload limit. Your opponent's and the timekeeper's film still count.", worded so that it is true for the mode (in a two-athlete match there is no timekeeper's film to mention). Nobody then records several hundred megabytes that the server will refuse. The server change is that the cap query excludes timekeeper uploads, with a test.

**A4. An unanswered weight flag in a two-athlete match (question 16, resolved; question 18 resolved with it).** Two-athlete mode has no face-off timeout, so the Round 3 default ("an unanswered flag holds the match until it is answered or someone leaves") was a dead end with no clock and no exit but Leave. New rule: if the flagged athlete has not answered 2:00 after the flag, the flagger gets the existing decision card (play anyway or cancel), with its own 2:00. If nobody acts on that card, the match is cancelled as a neutral `weight_dispute`: it counts against no one, which is also the answer to question 18 (the default stands). The rule reuses the screens and timings of the answered case, so it adds no new design beyond the card's no-answer wording.

**A5. Accepted from the growth review.**
- *Soft limit on repeat flag-then-cancel.* An athlete who, as the flagger, has chosen to cancel after a flag twice within 7 days gets no cancel option on their next flag for a week: the decision card offers only to continue. Admins see a list of repeat flaggers. Nothing is public and there is no rating effect. Why: a fully free flag-then-cancel is a loss-avoidance exit (an athlete who sees a stronger opponent can always find a weight to question), but honest doubt must stay free or nobody uses the flag and the own-weight rule loses its safety net. The same rule applies in both modes, so the modes stay one rule.
- *Question 19: filming OFF is per match, with a memory.* Turning the card OFF still applies to one match only, but after 3 OFFs in a row on one device the card starts OFF (with the line "Two angles make a better highlight.") until the athlete turns it on again. Why: per-match ON maximises footage, but an athlete who switches it off every time and sees it switch itself back on will read it as "the app keeps turning my camera on", a trust and privacy complaint.
- *Question 20: in timekeeper mode the one-time camera and microphone setup moves to "Who's timing?".* The athletes already wait idle on the "Who's timing?" screen while a timekeeper is found. The one-time filming setup (the same "Before you film" consent sheet, the same two OS prompts and the same "we ask for the camera and mic once" line) is offered there, so the face-off card arrives already ON. Idle moments get better permission grant rates than a face-off with an opponent and a timekeeper waiting. Two-athlete mode has no idle step, so it keeps the setup at the film card. (The fix list words this as "the timekeeper's" setup; the screen named is the athletes' waiting screen and the source recommendation is about the athletes' filming setup, so this brief reads it as the athletes' setup in timekeeper mode. The seated timekeeper's own camera and microphone prompts stay right after Accept, as drawn on P-TKS-02.)
- *A timekeeper-to-athlete step.* When the timekeeper's upload reaches 100% on the done screen, a secondary "Go live" takes them to the Arena live (only if they were not live going into the match; one who was live gets live back on leaving, as shipped, so the button would be false), and Profile gains a "Timed N matches" stat. Why: the done screen ended the volunteer's experience on a chore with no reward and no next step, and timekeepers are the people most likely to become the next ranked athletes.

### Blockers (B)

**B1. The Settings trap.** Going to iOS Settings puts the app in the background, which the presence rules treat as AWAY; 30 s AWAY before Start (or 60 s without a ready camera) fails the seat, and iOS also terminates an app whose camera or microphone permission is changed in Settings. The one recovery the boards offer a timekeeper therefore guarantees his removal, without a message. BUILD-PLAN already named the iOS kill and accepted seat failure as the outcome; what was missing is that the app sends the timekeeper on an errand it knows will fail.
- The microphone link "Turn on sound in Settings" (P-TKS-02 frame 3b) is removed. Sound is optional, so the link offered a small gain at the price of the seat. A timekeeper who denied the microphone films without sound and is told so; nothing more.
- The camera "Open Settings" action (P-TKS-05 frame 5) is replaced by an immediate, reasoned end of the seat. The plan chose this over a protected Settings trip (see BUILD-PLAN Revision 6 for the reasons). When the camera is denied and the system can no longer ask, the seat is released at once with the reason recorded as camera denied, the athletes' readies are kept and the next name in the queue is asked, so nobody waits through a wasted minute. The timekeeper's phone then shows the reason and an honest next step: the athletes are asking someone else, and he can allow the camera in Settings for next time. Only once the seat is gone does the screen offer Settings, because then the trip costs nothing.

**B2. The map board is stale.** P-TKS-00 still says "D-9 STILL OPEN" and "two-athlete flow not changed", which three experts found independently. It must show D-9 decided (Dec 2), the two-athlete tap ladder from 15 to 11, and the Round 4 decisions above.

### Should fix (C)

**C1. Default-ON filming as a physical sequence.** Default ON only works if the phone is propped up facing the mat before the match starts, and the boards never drew that step: the film card had no preview, and the post-Ready footer said "You're ready. Nothing else to do.", which contradicts "prop it up". The card shows a live camera preview while it is ON, the footer after Ready becomes prop-the-phone copy ("Prop your phone up facing the mat."), and the copy before Ready says "Prop your phone up, then tap Ready", so that Ready is the last thing done on a phone already in place. The camera must still warm up before Start (the shipped READY step mounts the preview precisely to warm the capture session, jits-2zpe); the card's preview is now that warm-up. In a two-athlete match the second Ready starts the match on its own with the shipped 3 s countdown, so the second athlete is still holding the phone when the match begins; when either phone films, the pre-start countdown is lengthened (the plan assumes 10 s). Timekeeper mode adds nothing for the timekeeper here.

**C2. The athlete's live frame shows the REC tally.** P-TKS-06 frame 7 said "No REC tally", which was only true before filming became the default. It now shows the tally; the old frame survives only as the filming-off variant.

**C3. The live clock goes back to its shipped size.** The proposal shrank the clock from the shipped 88 px (`clock-slab.tsx:8`) to 40 px, against DESIGN.md's rule that display steps pinned to their owner never resize to fit a layout. The clock is restored; if the band cannot fit it, the layout changes, not the clock.

**C4. Weight edits after Ready.** The server allows an own-weight edit until Start, but the boards removed the Edit link after Ready, leaving Leave as the only control. The "Not my weight? Edit" link stays until Start. Because every own edit after Ready clears both readies (D-12) and two-athlete mode has no face-off timeout, unlimited edits could stall a face-off, so own-weight edits after Ready are capped (the plan assumes 2 per athlete per match); past the cap the server refuses with a reason the athlete sees. The athlete whose ready was cleared by the opponent's edit gets a haptic plus a sound and a clear line, since a propped phone gives no other signal. The timekeeper's line names the action to take, for example "ASK M. REYES TO TAP READY".

**C5. Time-up copy.** The shipped result model has only a submission or a draw (`result-step-fields.tsx:21-26`), so "Tap a name instead if someone won" invited an athlete to invent a submission for a points lead. The line is replaced with copy that says a winner needs a submission. The Draw preselect stays: with only two outcomes, a match that reaches time without a tap is a draw, so preselecting it records the true result (the verifier rejected the growth objection to it).

**C6. Controls.** "Still not right, cancel match" sat one gap below the primary with no confirm; it gets a confirm or real spacing from the primary. The locked ON switch after Ready read as OFF (a dimmed ink track is darker than the OFF track), so after Ready the switch is replaced by a state line, "YOUR PHONE FILMS THIS MATCH". The timekeeper's reason under a disabled Start rises from 10 px to at least 13 px body text. The Record button wraps to two lines for long finishes, drawn with the longest case, "RECORD D. OKAFOR WIN BY GUILLOTINE CHOKE", because a truncated label hides exactly the part the button exists to double-check.

**C7. Copy that stated false facts.** "10 MIN TO START" never counted down, so it becomes "START WITHIN 10 MIN" (or a live countdown). "TAP IF WON" uses the jiu-jitsu word for a submission on the screen that records who tapped, so it becomes "SELECT IF WON" or no label. "LISTEN FOR THE BEEPS" shows only when the beep capability is present and sound is on, with fallback copy otherwise (the beeps depend on a device spike, not necessarily a TestFlight build, as the verifier corrected). "Either of you can dispute for 30 min." is removed from the seated card, because the server window is 24 hours. "so @elorated tags you" is reworded so it promises no tag, because nothing tags anyone until content programs ship (BUILD-PLAN question 11).

**C8. The timekeeper's Done confirm.** Tapping Done stops nothing: the upload manager is app-wide and keeps the screen awake while it runs. The real risk is locking the phone or switching apps, because iOS suspends the upload in the background (and the shipped background notice already covers that). The confirm no longer says that leaving stops the upload; it names the real risk or goes away. The plate keeps the accurate line "Keep ELO RATED open until your film uploads."

**C9. The loser's own reel keeps Share and Save.** P-TKS-08 frame 7 removed them, which goes beyond the Oct 23 decision (loser reels stay out of feeds except the loser's own) and contradicts the plan's default for question 3. They are restored; "private" means out of feeds, nothing more.

**C10. Brand rules.** The finder weight was Bebas at 30 px, below the 40 px floor; it becomes 40 px or a non-Bebas face. The solid amber fills (the PAUSED and TIME bands, the error strips) break the token rule that amber is for text, icons and rules only; they are redrawn as amber text and rules on a neutral or on-media surface rather than registering a new token.

**C11. Missing states.** A timekeeper whose seat failed is told today only by the generic shipped toast "You're no longer timekeeping this match." (TK-K17); he now sees the reason (away too long, camera not ready, camera denied, recording consent refused, swapped). The film card gets its at-the-cap state (A3).

**C12. Metrics.** The plan had no success measure. BUILD-PLAN gains a success-metrics section: the north star "shared reels per accepted challenge", a funnel from challenge accepted to reel shared, and guardrails, among them the `no_timekeeper` cancel rate of A2. Any new share-event step must also be added to the database CHECK list in a migration, because the client swallows a rejected step by design (`packages/shared/src/constants/highlights.ts:60-61`) and the data would silently never exist.

### Nits folded in (D)
- AWAY and NOT READY shared the same amber dot; they get distinct marks.
- The NOT NEARBY and "UNDER PROFILE" tags use neutral ink, not amber, since amber means waiting or pending.
- A person shown as NO ANSWER can be asked again (this changes the plan's planned "no" for question 8; the plan limits it to once per match).
- The toast a released timekeeper sees gets a next step that depends on whether he was live when he entered the match. Entering a match takes an athlete offline, and leaving it restores live only if he was live going in. If he was live going in, the toast says "You're still live" as drawn and offers nothing more. If he was not, the P-TKS-02 frame 2c and 2d toasts carry a secondary "Go live".

### Build impact in one line
Every Round 4 item ships by OTA plus jr_be migrations, with one exception: the sound on a cleared ready (C4) rides the same audio capability as the beeps, so until the audio device spike passes it is a haptic only. No item needs a new native dependency.
