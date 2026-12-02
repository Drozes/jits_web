# Independent review: D-9 fold-in (commit eff28411)

Reviewed 2026-12-02 by an agent that wrote none of the plan. Scope: `BRIEF.md` (Round 3), `BUILD-PLAN.md` (Revision 3, read in full) and `KICKOFF-PROMPT.md` at commit eff28411 on `design/tk-simplified`, checked against jits_web at the worktree head (base 40047bda) and jr_be `origin/main` bd9b99e. Nothing was edited, committed or pushed apart from this file.

Path shorthand follows the plan: `JW` is the jits_web root, `BE` is `supabase/migrations/` in jr_be, `l:` is `apps/mobile/lib/match-flow/`, `c:` is `apps/mobile/components/match-flow/`.

## Verdict

**NOT READY.** The capability-split design is sound in principle and is close to the smallest change that honours the owner's sentence while keeping the D-12 protection. Three gaps must be closed in the plan text before a build starts from it. Each is a small edit to the plan, not a redesign.

1. MUST-FIX 1: a ready tap does not say which opponent weight the athlete saw, so a match can still start at a weight one athlete never saw. This is the exact hole the plan says it closes.
2. MUST-FIX 2: M2 changes what the capability columns mean without clearing values stamped under the old meaning, so an invite or pending challenge created by an old bundle can produce an own-weight match (or a timekeeper match) that the old phone cannot start.
3. MUST-FIX 3: the D-9 rollback in section 11 does not say that it also takes timekeeper mode away, because one capability token selects both features.

## 1. Citation spot check

All ten citations the brief named were opened, plus six more. Every one supports the claim made for it. Two are off by one line, which does not matter.

| Citation | Claim | Result |
|---|---|---|
| `c:faceoff/faceoff-body.tsx:68` | The forced check shows when there is no timekeeper, my weight is in and the match has checks | Correct: `const checking = !f.timekeeper && f.myWeighed && f.weightCheck.active;`. Lines 86 to 87 and 99 to 100 swap in `WeightCheckPlate` and `WeightCheckPanel` as stated |
| `l:use-faceoff.ts:283-295` | The step only advances when my check is `confirmed` | Correct: `myCheckDone` at 285, used at 294 |
| `l:use-faceoff.ts:155-156`, `:209-214`, `:304-313` | Ready is component state fed by a broadcast | Correct |
| `l:use-dual-auto-start.ts:174` | Each phone starts the match when it sees both readies and `canStart` | Correct (the effect is 173 to 177) |
| `BE 20261021100300:334-337` | `mark_match_ready` raises `not_timekeeper_mode` for a two-athlete match | Correct |
| `BE 20261021100300:977-998` | `flagged` and `recheck` rows block the start regardless of the flag | Correct (982 to 996) |
| `BE 20261021100300:1000-1012` | Two confirmed checks are required only when `opponent_weight_check_required` is on | Correct |
| `BE 20261021100300:1113-1120` | `reweigh_for_match` refuses `opponent_not_checked` with the flag off | Correct, one line early (the block is 1114 to 1121) |
| `BE 20261021100300:1135-1139` | A re-weigh turns `confirmed` into `recheck` | Correct, one line early (1136 to 1140) |
| `apps/mobile/lib/supabase/client.ts:45` | The bundle sends `timekeeper_v1` | Correct |
| `BE 20260930195443_opponent_weight_checks.sql:138-162` | The flag is seeded false and fails closed | Correct |
| `c:faceoff/faceoff-body.tsx:158-175` | The shipped two-athlete status strings | Correct, all five strings are there |
| `l:use-faceoff.ts:262-265` | The shipped client clears ready on a weight refusal from `start_match` | Correct for the three codes it knows; see SHOULD-FIX 2 |
| `BE 20261021100100:1165` | `get_timekeeper_match_state` answers `{ok: false, code: not_timekeeper_mode}` | Correct (1164 to 1166) |
| `BE 20261021100100:246-304`, `:364-432` | Capability stamp and match snapshot | Correct; see MUST-FIX 2 for what the stamp code implies |
| `tools/match-loop/bot/opponent.ts:125` | The bot sends `timekeeper_v1` | Correct |
| pgTAP 083, 084 and 155 send no capability header; 126 sends `timekeeper_v1` | Verified by grep on `origin/main` | Correct |

## 2. Is the design sound, and is it the simplest thing?

**The split itself is right.** A client-only change (new bundles simply stop showing the plate) would not work: with no check row, `reweigh_for_match` refuses every own-weight edit (`opponent_not_checked`), and nothing would block a start after an edit. A server-only rule that required ready rows for every two-athlete match would stop every phone on the 1.0 embedded bundle from starting a match. Choosing the rules once per match from the two capability stamps, and reusing M3's bodies and the shipped `match_ready` table, is the smallest design that keeps both properties. Server-side ready also fixes a weakness of the shipped flow: a ready held in component state is lost when the app restarts, and a row is not.

**Does server ready break `useDualAutoStart`?** No. The hook takes `myReady`, `opponentReady` and `canStart` as inputs (`l:use-dual-auto-start.ts:161`) and does not care where they come from. Its reset effect (165 to 170) already treats "my ready went false" as a new run, which is what a D-12 clear needs. Both phones still race `start_match` and the loser still reads the match and follows (140 to 146). The `timer_started` broadcast after a successful start is untouched. The recording opt-in broadcast keeps repeating under the server ready policy (`l:use-faceoff-announce.ts:47-48`), so the "No one is recording this match" alert keeps its source.

**Race: automatic start against an own-weight edit.** Sound on the server. Both calls take the match row lock. If the start commits first, the edit is refused. If the edit commits first, both ready rows are gone and the start is refused. TS-16 and B-34 cover both orders.

**Race: ready tap against an own-weight edit.** Not covered. See MUST-FIX 1.

**v2 phone against v1 phone.** Sound for Arena challenges: the challenger is stamped at INSERT and the opponent at accept, each from its own request header, so a mixed pair has no `match_weight_rules` row and stays on the shipped bodies. Not sound for values stamped before M2. See MUST-FIX 2.

**One phone updated mid-match.** Sound. An OTA lands on a cold start. A legacy match stays legacy and the new bundle still renders the legacy face-off. The reverse (a phone that drops back to an old bundle inside an own-weight match, through the rollback OTA or through the updater falling back to the embedded bundle after a launch error) cannot start and ends by Leave, which the plan states for the rollback case.

**App restart.** Better than today, because ready rows survive.

**Can a two-athlete match deadlock?** Only in the stale-stamp case of MUST-FIX 2 and the accepted "unanswered flag holds the match" case of question 16. In both, Leave still works.

## MUST-FIX

### MUST-FIX 1. A ready tap is accepted for a weight the athlete has not seen

**Where.** BUILD-PLAN section 4.2 (line 215: "`mark_match_ready(uuid, boolean)` keeps its signature... the boolean is ignored"), section 4.12 "Start in two-athlete mode" (line 277), B-34 (line 124), TS-16 (line 390), assumption 10 (line 535).

**Problem.** The plan says the D-12 rule guarantees that "the athlete who had not seen the new weight has to tap Ready at {w} lbs again with the UPDATED tag in front of them". That holds only when the other athlete was already ready before the edit. Take this order instead. B is looking at A's weight of 171.4 and has not tapped yet. A edits to 180.0 and taps "Save and ready" (re-weigh, then ready). Before B's screen has refreshed, B taps "Ready at 172.5 lbs". B's call reaches the server after A's two calls, finds no reason to refuse, and writes B's ready row. Both rows now exist, either phone's `useDualAutoStart` fires, and the match is rated at 180.0, a weight B never saw. In timekeeper mode a human Start sits between ready and the match. In two-athlete mode the start is automatic and immediate, so the window is as wide as B's screen is stale.

That staleness is not small. The state hook polls every 4 seconds (`l:use-timekeeper-state.ts:10`). Its realtime listener watches `match_ready`, `match_timekeeper_requests` and `match_timekeeper_weight_checks` (line 31), not the challenge weights, and M1 publishes only the queue table. A re-weigh deletes ready rows, and filtered DELETE events are not reliably delivered by Postgres changes without a full replica identity (UNVERIFIED for this table). So the poll is the dependable path.

The shipped legacy rules do not have this hole. `check_opponent_weight` takes `p_weight_seen` and refuses `weight_changed` when it differs from the current weight (`BE 20260930195443_opponent_weight_checks.sql:283`, `:353-355`). D-9 as planned is therefore weaker than what it replaces, in exactly the scenario the owner's rule is about.

**Fix.**
- M3: give ready an optional third argument, `mark_match_ready(p_match_id uuid, p_confirm boolean, p_opponent_weight_seen numeric DEFAULT NULL)`, replacing the two-argument form the same way M5 replaces `touch_match_timekeeper` (an old call with two named arguments still resolves; pgTAP asserts it). When the value is given and is distinct from the opponent's current rated weight, refuse with the existing typed hint `weight_changed` and write nothing. In an own-weight match (timekeeper or two-athlete) require it to be non-null, since only v2 bundles reach those matches.
- Mobile (slice B): "Ready at {w} lbs" and "Save and ready" always send the opponent weight on screen. A `weight_changed` refusal re-reads the state and shows the UPDATED tag, with no error toast.
- Tests: add to B-34 "a ready sent with a stale opponent weight is refused `weight_changed`, in either commit order"; add "ready against edit" to the TS-16 race list for both modes; add a fourth pgTAP negative control in section 4.12 (drop the comparison, and the stale-ready assertion must fail).
- Update assumption 10 so the owner sees the full rule at G1: the server refuses a start after an edit, and refuses a ready that was aimed at the old weight.

### MUST-FIX 2. Capability values stamped before M2 keep their old meaning

**Where.** BUILD-PLAN section 4.1 row M2 (line 198), section 4.12 "Snapshot" (line 274: "after M2 both mean sent `timekeeper_v2`"), B-31 (line 121), finding 11 (line 25), TS-22 (line 397).

**Problem.** The plan reuses `challenges.challenger_tk_capable`, `challenges.opponent_tk_capable` and `invites.inviter_tk_capable` and changes the stamp to test for `timekeeper_v2`. Rows written before M2 hold `true` meaning "sent `timekeeper_v1`", and every 1.0 phone sends that today (`apps/mobile/lib/supabase/client.ts:45`). Nothing in M2 clears them. Two paths carry an old value into a new match.

- Invites. The inviter's capability is stamped when the invite is created and copied into the challenge when the booking is inserted (`BE 20261021100100:268-273`). An invite made by a 1.0 bundle before the release stays `true`. When a friend on the new bundle claims it after the release, the challenge has both columns true, M3b writes `own_weight_only = true`, and the inviter (if still on the old bundle) meets a match in which the old screen's check call is refused and its `start_match` is refused `athletes_not_ready`. With `timekeeper_role` on, the same pair gets a timekeeper match that an old bundle cannot run, which is the case finding 11 says `timekeeper_v2` prevents.
- Pending challenges. A challenge inserted by a 1.0 bundle before M2 and accepted afterwards by a new bundle has the same shape. The window is short for Arena challenges (the client withdraws after 10 minutes) but the server keeps them for 7 days.

The result is the deadlock the capability split exists to avoid. Leave still exits, so nothing is corrupted, but the first invite matches after release are the likeliest to hit it.

**Fix.** Pick one and write it into the M2 row.
- Preferred: M2 sets `invites.inviter_tk_capable = false` on every invite that can still be claimed and both challenge columns to `false` on every pending challenge (each UPDATE with a top-level WHERE, per the migration rules). A phone that has since updated is then treated as legacy for that one match, which the new bundle renders correctly.
- Alternative: leave the old columns alone and stamp new columns for `timekeeper_v2`. This costs three columns and an edit to the pinned snapshot trigger, so the reset is cheaper.
- Tests: add "invite created before M2, claimed by a v2 phone" and "challenge inserted before M2, accepted by a v2 phone" to the B-31 snapshot matrix in pgTAP 114, both expecting no `match_weight_rules` row and `requires_timekeeper = false`. Add an invite-booked match to TS-22.
- Release packet: note that the reset runs at apply time, so invites created between the migration apply and the OTA are stamped under the new meaning from the start.

### MUST-FIX 3. The D-9 rollback also removes timekeeper mode, and the plan does not say so

**Where.** BUILD-PLAN section 11, rollback step 3 (line 518) and step 1 (line 516); KICKOFF-PROMPT line 19; BRIEF Round 3 "ROLLBACK" build note; question 17 (line 557).

**Problem.** One token, `timekeeper_v2`, does two jobs: it admits a phone to timekeeper matches (B-25) and it selects the own-weight rules for two-athlete matches (B-31). Step 3 says the D-9 rollback is "a branch revert of the mobile slice B and Foundation D-9 commits, published as an OTA", after which "the phones stop sending `timekeeper_v2`". A bundle that stops sending the token can no longer enter any timekeeper match, so this step rolls back the whole feature, not only the two-athlete weight screen. The alternative reading is worse: a revert that keeps the header (to keep timekeeper mode) leaves the server writing own-weight snapshots for a bundle that can no longer render them, and every two-athlete match between updated phones then fails to start. The step also lacks the precondition that step 2 has: timekeeper matches in flight must drain, with the flag off, before a bundle that cannot run them is published.

As written, the owner would reasonably believe D-9 can be undone on its own. It cannot.

**Fix.** Choose one at G0 and write it down.
- Minimal (no new mechanism): reword step 3 to say plainly that D-9 has no independent rollback. Undoing it means the header goes back to `timekeeper_v1`, which also turns timekeeper mode off for every updated phone; the order is flag off, drain timekeeper matches, drain pending own-weight matches, then publish. Say the same in KICKOFF line 19, and put it in the G1 message next to assumption 10.
- Independent rollback: give D-9 its own token (for example `own_weight_v1`) with its own stamp, so the D-9 revert drops only that token. This needs new stamp columns and so touches MUST-FIX 2's design.
- Server switch: answer question 17 with yes. A setting read once at match INSERT by the M3b snapshot trigger, never at run time, keeps the "chosen once per match" property and turns D-9 off without an OTA. It is a new switch, which the mandate forbids by default, so it needs the owner's explicit yes.

## SHOULD-FIX

### SHOULD-FIX 1. The cron backstop cannot see a two-athlete match

**Where.** Section 4.5 (line 238: "the cron picks it up as the backstop") against the M9 row (line 206: "128 pins the textual shape of the tick loop: keep the loop, change only the per-match functions").

**Problem.** The cron loop selects only `WHERE m.requires_timekeeper` (`BE 20261021100600_timekeeper_sweeps.sql:463` and `:469`), and pgTAP 128 pins the loop's text (test near line 474). A two-athlete own-weight match with an expired flag decision is never a candidate, so the two statements contradict each other. The impact is small, because either athlete's phone calls the client tick when it returns, but B-28 style claims should not be made for this mode.

**Fix.** Either say that two-athlete flag decisions rely on the client tick only (and that a flag whose two phones are both away continues when one returns), or widen the candidate query by one named clause and list the 128 rewrite for it explicitly.

### SHOULD-FIX 2. `athletes_not_ready` is not a code the shipped auto-start understands

**Where.** Section 4.12 line 277 ("The shipped client already handles a weight refusal from `start_match`") and section 5.3 line 329.

**Problem.** `WEIGHT_GATE_CODES` is `WEIGHT_FLAGGED`, `WEIGHT_CHECK_PENDING`, `WEIGHT_RECHECK_PENDING` (`l:use-dual-auto-start.ts:11`). A refusal of `athletes_not_ready` falls into the generic failure path: a "Couldn't start match" toast, two timed retries, then the run stops (lines 95 to 110). The weight-gate branch itself is also wrong for server ready: it shows "Match on hold", sets local ready false and refetches the legacy checks (`l:use-faceoff.ts:262-265`). After a D-12 clear this refusal is the normal outcome for the phone with the stale view, so it must be silent.

**Fix.** State in section 5.3 that slice B maps `athletes_not_ready` and `weight_changed` to a silent state re-read that counts as no failure and shows no toast, and that `weight_flagged` keeps the hold message. Add both to the `faceoff-two-athlete-own-weight` state table.

### SHOULD-FIX 3. Two different sources are named for the weight rules, and the legacy face-off gains a new network gate

**Where.** Section 5.1 line 303, X-09 (line 154), section 4.7 (line 249), X-05 (line 151).

**Problem.** Line 303 says `l:match-roles.ts` "gains the one read of the rule snapshot" and, in the same sentence, that `l:use-timekeeper-state.ts` is enabled for every challenge-backed face-off and maps `not_timekeeper_mode` to `legacy_check`. Section 4.7 calls the second one "how a new bundle knows to render the legacy face-off". These are two mechanisms. The second makes every legacy face-off wait on a call it does not make today, with a loading state and a failure state on a path the plan says is untouched. The "shipped retry state" for a two-athlete face-off is not cited and I could not find one. `renderer-golden` will only stay identical if its fixtures resolve that read synchronously, which the plan does not say.

**Fix.** Name one source. The simplest is an additive `own_weight_only` key on the match snapshot the wizard already loads, read by `deriveMatchRoles()` synchronously, so a legacy match renders exactly as today with no extra request, and the state hook is enabled only when the cap says `own_only`. If the state call stays the source, specify the loading and failure rendering for the legacy path and how the golden fixture answers it.

### SHOULD-FIX 4. The automatic start now depends on a 4 second poll

**Where.** Section 5.3 line 329; TS-19 (line 394).

**Problem.** Today the second ready arrives by broadcast and the match starts at once. Under own-weight rules the phones learn of the other ready row through the state hook: realtime on `match_ready` inserts when it works, otherwise the 4 second poll. Flag rows are not published at all (M1 publishes the queue table only), so an opened flag is seen only by poll. Nothing in the plan bounds the delay between the second ready tap and the countdown.

**Fix.** Set a budget in TS-19 (for example, the start fires within 2 seconds of the second ready row) and say how it is met: a shorter poll at the two-athlete face-off, publishing `match_weight_flags`, or keeping the ready broadcast as a hint to re-read (never as the source of truth).

### SHOULD-FIX 5. Owner checkpoints for D-9 come late or not at all

**Where.** Section 9, G1 (line 470); KICKOFF line 25 and line 46; questions 16, 17 and 18 (lines 556 to 558).

**Problem.** Assumption 10 is shown at G1, after M3 and M3b are written and reviewed. If the owner rejects it, a night of backend work is redone. Questions 16 to 18 are new with D-9, change M3b (lapse or hold, kill switch, whether a `weight_dispute` cancel counts against anyone) and have no checkpoint at all: the kickoff asks only the six defaults.

**Fix.** Put assumption 10 and questions 16 to 18 in the kickoff message with their planned defaults, alongside the six. Keep the G1 step as the evidence review.

### SHOULD-FIX 6. pgTAP 117 and 160 are listed as untouched but build their matches with `timekeeper_v1`

**Where.** Section 4.11 (line 268: "Unchanged and must stay green untouched: ... 117, 160").

**Problem.** Both files create their capable pairs with the literal `timekeeper_v1` (`supabase/tests/117_timekeeper_code_paths_test.sql:127`, `160_timekeeper_close_seat_on_complete_test.sql:135`). After M2 that header no longer makes a pair capable, so their timekeeper-mode cases will not get timekeeper matches. This predates Revision 3 but it will surface as a red "untouched" file in Phase 1. Not run for this review.

**Fix.** Move 117 and 160 to the rewrite list with the one-token change, or record them as "header token only" edits.

### SHOULD-FIX 7. An old bundle stranded in an own-weight match needs a proven exit

**Where.** Section 11 step 3 (line 518); risk table line 497.

**Problem.** The plan relies on "either athlete's Leave" to end a match in which one phone has dropped to an old bundle. No test proves that the old bundle's cancel path still works for a match with a `match_weight_rules` row and ready rows.

**Fix.** Add one pgTAP assertion to the new two-athlete file: `cancel_session_match` called with a `timekeeper_v1` header on an own-weight match cancels it and leaves no orphan ready or flag row.

## NIT

1. Section 3.3 lists X-09 before X-08 (lines 154 and 155). Swap the rows.
2. "Flag OFF" is now ambiguous, because with the flag off a match may run either rule set. Lines 15, 372, 398, 436, 474, 477, 490 and 492 use it where "legacy check rules" or "two-athlete" is meant. No sentence still claims that the two-athlete flow must not change or that turning the flag off restores everything: section 1 (line 47), rollback step 1 (line 516) and BRIEF line 149 each state the new position correctly.
3. KICKOFF's team table gives BE-A as "ready, flag, pause, windows, sweeps" and omits the M3b work that section 8 lists for the same agent.
4. KICKOFF's gate has 8 items and the plan's section 7.9 has 9 (the evidence folder is missing from the kickoff, and its items 7 and 8 are numbered differently). This predates Revision 3.
5. Two citations are one line early (`BE 20261021100300:1113-1120` and `:1135-1139`).
6. Section 4, "The shared stack receives the integrated M1 to M10", and KICKOFF "Backend M1 to M10" include M3b only by implication. Say "M1 to M10 including M3b" once.
7. Rollback step 2 names the "Dynamic capture bitrate" group as the previous OTA. Other OTAs may ship on runtime 1.0 before this release, so the packet should name the group that is live on release day.

## Checks that passed

- Gates G0 to G6 are numbered without gaps and match between section 9 and the kickoff prompt; the owner waits at G0, G1, G4 and G6 in both.
- Migration order is consistent: `match_weight_rules` is created in M1, the v2 stamp is M2, M3b follows M3 under the same owner (BE-A) and M9 integrates last. Section 8, section 4.1 and the Phase 1 row agree on ownership.
- Test ids are unique. B-31 to B-37, X-09 and TS-19 to TS-22 are each defined once and are referenced from gate item 3, G3 and the kickoff gate.
- Negative controls add up: seven harness rules in section 7.5 (the list has exactly seven), three pgTAP controls in section 4.12, one Jest control in section 5.3, and "two negative controls" rerun by the verifier in both files.
- Section 11 rollback steps run 1 to 5 with no gap. Section 12 assumptions run 1 to 11 (with 4b) and questions 1 to 18 with no gap; question 13 is marked resolved.
- Em dashes: a grep for the em dash character on the three files returns nothing. The only double-hyphen sequences are command flags inside code spans and table rules.

## Assumptions and open questions from this review

1. Assumption: the 4 second poll and the hook's table list are the behaviour the new face-off would inherit unless the plan says otherwise. The plan does not set a different value.
2. Assumption: filtered DELETE events on `match_ready` are unreliable without a full replica identity. Not verified against this table's configuration.
3. Question for the owner: is an independent D-9 rollback wanted (MUST-FIX 3, question 17)? The answer decides between a reworded step and a second capability token or a server switch.
4. Question for the planner: do invites created before the release matter enough to prefer new columns over the reset in MUST-FIX 2? The reset is assumed here.
5. Not done: pgTAP 117 and 160 were read, not run, so SHOULD-FIX 6 is a prediction from the source.
