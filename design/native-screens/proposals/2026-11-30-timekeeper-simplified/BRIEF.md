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
- Each athlete's own weigh-in happens HERE, in parallel, while waiting: a card at the top "Your weight 172.5 LBS · Confirm" (edit link). Weigh-in no longer waits for the timekeeper (fixes P2-1).
- Deadline: one calm chip "10:00 TO FIND A TIMEKEEPER"; on expiry offer "Keep looking (+5:00)" once instead of cancelling straight away (OWNER DECISION).

### 3. The asked person (timekeeper request)
- Sheet shows WHO is asking ("M. Reyes asked you"), the matchup with avatars, the match length ("6 MIN MATCH"), and what it commits them to ("Film in portrait, run the clock, record the result. About 8 minutes. Keep the app open until the upload finishes.").
- First time: consent text shown on the sheet, one button "Accept and film" records consent and accepts (merges the separate "Before you film" sheet). App Review 5.1.2(i) still satisfied: the consent text is visible and the button names it. Not first time: "Accept".
- Camera and microphone permission are asked right after Accept, before the face-off, with a one-line explainer (not on the face-off under the no-contest timer).
- The request can be reopened from Home (banner "M. Reyes asked you to timekeep · Open") until it lapses. Decline asks "Decline?" only if tapped within 2 s of the sheet opening (anti mis-tap), otherwise one tap.

### 4. Face-off, athletes (W2, W3)
- If the athlete confirmed weight while finding a timekeeper, the face-off is one big button: "I'm ready". Otherwise "Ready at 172.5 lbs" (confirms own weight + ready in one tap), with "Not my weight? Edit" text link (re-weighs this match).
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
| Challenger (asks) | 6: Roll, Ask, Confirm lbs, Weight looks right I'm ready, Confirm result, Back | 4: Roll, Ask, I'm ready (weight confirmed in the picker counts in the same card tap: "Ready at 172.5 lbs"), Back |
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
