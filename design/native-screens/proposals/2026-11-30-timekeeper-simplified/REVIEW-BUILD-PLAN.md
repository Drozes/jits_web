# Independent review of BUILD-PLAN.md and KICKOFF-PROMPT.md

Reviewer: an independent agent that did not write the plan. Date: 2026-12-01. Method: read BUILD-PLAN.md, KICKOFF-PROMPT.md, BRIEF.md (Round 2 in full), the board copy lines, both CLAUDE.md files of the repos and the workspace policy; checked 35 citations against jr_be `bd9b99e` (read with `git show`, because the jr_be checkout is stale), the jits_web worktree `jits_web-tk-audit` (`design/tk-simplified` at ec708602, base 40047bda), the local Supabase stack (read-only queries) and the husky hooks. Nothing was edited except this file.

## Verdict: READY AFTER FIXES

The plan is unusually well grounded: 31 of the 35 citations checked are exactly right, and every claim that changes the brief (mark_match_ready being timekeeper-only, the 24 hour dispute window, the 60 s plus 10 minute offline window, the one-minute cron, the raw device clock, the one-simulator harness, pgTAP 129, the fixed endcard video, the background upload code in the binary) holds. The coverage of the Round 2 bullets is nearly complete. What stops it from being READY is executability: as written, a fresh orchestrator would hit a backend test setup that cannot work in parallel without a database reset (which the kickoff forbids), two repository rules that silently contradict the kickoff (a mandatory push and a post-commit hook that writes beads from worktrees), a capability guard with a hole on the timekeeper side, a "one dispatch line" that is not a dispatch block and a missed client-visible 24 hour value, a handful of file-ownership collisions between parallel slices, and a pre-human gate whose most important scenario suite is written and judged by the same agent. Each has a concrete fix below; none needs a redesign.

### On `timekeeper_v2`: a justified compatibility guard, not a new feature flag

It does not conflict with "no new feature flag". It adds no `feature_flags` row, no switch anyone can turn, and no client branch: it is the next value of the capability token the shipped design already stamps (`timekeeper_v1`, `lib/supabase/client.ts:32`, `challenges.challenger_tk_capable` and `opponent_tk_capable`, `BE 20261021100000_timekeeper_mode_schema.sql:127-139`). `timekeeper_role` stays the only switch and the only fallback. The guard is justified because 1.0 bundles that have not taken the OTA would otherwise enter the new server flow with the old UI the day the flag is turned on. It is, however, incomplete (MUST-FIX 4): it only covers the two athletes.

## MUST-FIX

### MF-1. Backend testing cannot run as planned on the one shared local stack (sections 2 P4, 4, 4.1, 7.1; kickoff Mandate)

Problem. Phase 1 runs BE-A and BE-B in parallel worktrees, each iterating on its own migrations and running pgTAP, but there is exactly one local database (`supabase_db_jr_be`, verified: 202 rows, max `20261026100000`), `supabase db reset` is forbidden by the kickoff and by jr_be CLAUDE.md, and the plan's own rule is "never re-run an older timekeeper file after a later one". Implementers edit and re-apply M3 or M4 many times; applied to one shared database, BE-A's and BE-B's half-finished function bodies overwrite each other, and a re-applied M3 after M4 or M9 silently reverts later bodies. A cloned scratch database on the same server does not work either: `cron.database_name` is `postgres` (verified), so the `cron.schedule` calls in the timekeeper migrations fail in any other database, and `CREATE DATABASE ... TEMPLATE` is refused while PostgREST and realtime hold connections. The shared stack also carries the unmerged `20261023100000_public_winner_highlights`, so baselines there are not main.

Fix. Add a precondition and a section 4 rule: each backend implementer and the backend reviewer get a throwaway Supabase stack of their own, started from their worktree with a distinct `project_id` and port block in that worktree's `supabase/config.toml` (not committed), built fresh from `origin/main` plus their migrations; `supabase db reset` is allowed on those stacks only and stays forbidden on `supabase_db_jr_be`. Tests run with `supabase test db` from the worktree (CLI 2.72.7 also supports `--db-url`). Record the known fresh-database differences (pgTAP 148 #24, jr_be-o8m.10; 158 check 31 skipped without an auth-backed athlete, so seed one). The shared stack receives the integrated M1 to M10 once, in file order, after a `pg_dump` backup, at G1. Amend the kickoff mandate to say "no `supabase db reset` of the shared stack; throwaway per-agent stacks may be reset". Add a disk and Docker memory check to P12 (each stack is several GB).

### MF-2. The jits_web CLAUDE.md "Session Completion" rule orders a push; the kickoff must override it explicitly (kickoff Mandate; plan section 8)

Problem. `jits_web-tk-audit/CLAUDE.md` says "Work is NOT complete until `git push` succeeds ... NEVER stop before pushing ... YOU must push", and the kickoff tells the orchestrator to read that file as a rule source. The kickoff's "Local only" line does not say it overrides this, so a fresh session (or any subagent that reads CLAUDE.md on its own) has two contradictory binding instructions. The same file says "run `npm run db:types` after every migration", which the plan correctly forbids, again without saying the plan wins.

Fix. Add to the kickoff mandate, and repeat in every implementer brief: "This mandate overrides the Session Completion section of jits_web CLAUDE.md (no `git pull --rebase`, no `git push`, no `bd dolt push`) and its `npm run db:types` instruction (use the redirect in plan section 5)."

### MF-3. The husky post-commit hook writes beads from the build worktrees (sections 2 P9, 8 Beads; kickoff Mandate)

Problem. `.husky/post-commit` runs `node design/native-screens/drift.mjs --tag --commit <sha>` in the background on every commit, and `drift.mjs` calls `bd` (`drift.mjs:259`) to create or tag the `canvas-drift` bead. Every slice commit that touches a drawn screen will therefore write beads from a worktree, which contradicts "only the orchestrator writes beads, from the main checkouts" and P9's "writes from worktrees are UNVERIFIED", and may dirty `.beads/issues.jsonl` in the worktree. Nobody would notice, because the hook is detached and silent.

Fix. Every commit in a `tks` worktree runs with `CANVAS_DRIFT_DRY_RUN=1` exported (the hook honours it, `drift.mjs:18`; do not use `HUSKY=0`, which would also skip the mandatory pre-commit gate). Put the variable in each worktree's environment setup step in section 5 and in the implementer brief template, and add a Phase 6 step where the orchestrator runs `drift.mjs` once from the main checkout to tag the integration commits on the canvas-drift bead.

### MF-4. The `timekeeper_v2` guard does not cover the timekeeper's own phone (sections 0 item 11, 3.1 B-25, 4.1 M2)

Problem. The capability is stamped only for the two athletes (`challenger_tk_capable`, `opponent_tk_capable`, `invites.inviter_tk_capable`). The asked person can be on a 1.0 bundle without the OTA. When the flag is on, such a person receives the ask, sees the old sheet, accepts through `respond_timekeeper_request`, and runs the old timekeeper face-off and live screens against the new contract: no `camera_ready` in the heartbeat (seat NOT READY, then a seat failure), the old weight check UI, `pause_match` instead of `pause_match_at`. That is exactly the failure the guard exists to prevent.

Fix. In M4, `respond_timekeeper_request` refuses an accept with a typed `update_required` when `_request_has_cap('timekeeper_v2')` is false for the accepting request, and the queue advances as for a decline; optionally `get_timekeeper_candidates` and the search mark people whose last stamped caps lack v2. Add a row to B-25 ("an old-bundle timekeeper cannot be seated"), extend TS-18 with a v1 bot as the asked person, and add the `update_required` string to the deck (the old bundle shows its generic error, which is acceptable).

### MF-5. Result windows: the auto-confirm change is not a dispatch block, and `get_match_details` still says 24 hours (sections 0 item 2, 4.1 M8, 4.10, 3.1 B-21)

Problem. `auto_confirm_locked_results` (`BE 20260930193200:112-167`) is one set-based `WITH locked ... INSERT` statement; "one dispatch line to skip timekeeper matches" can only be a new predicate inside its WHERE, which is a body change of a flag-OFF function, not the prepended dispatch block that B-R3 and 129 allow. Under the plan's own risk rule ("any new hunk in a flag-OFF body that is not one dispatch block holds the migration") and the kickoff stop rule, the build would halt at M8. Separately, `get_match_details` hard-codes `match.dispute_locks_at = completed_at + interval '24 hours'` (`BE 20261021100800_timekeeper_reads.sql:329`) and the mobile confirm and match-detail surfaces read it (`apps/mobile/lib/match-flow/match-extras.ts:32`, `use-dispute-locks-at.ts`); `match_result_lock_seconds()` (86400) is granted to `authenticated` for app copy. With a 30 minute timekeeper-mode window those surfaces would show the wrong lock time.

Fix. Do not touch `auto_confirm_locked_results` at all: `_tk_auto_confirm` in the timekeeper tick inserts `auto_confirmed` rows for both competitors when the timekeeper window closes, after which the cron's `EXISTS (competitor without confirmation)` predicate is false for that match; pgTAP 076 to 078 stay untouched and a new assertion proves the cron never double-inserts. For `get_match_details`, the timekeeper-mode value of `dispute_locks_at` must come from the same window function, through a CONFIG-sanctioned edit reviewed in the 129 diff (it is a timekeeper-file function, so this is a pinned-body change, not a flag-OFF one), or the mobile timekeeper surfaces must read `dispute_closes_at` from the timekeeper state and never `dispute_locks_at`. Name which in section 4.10 and add an acceptance row.

### MF-6. File-ownership collisions and gaps between parallel slices (sections 5.1, 5.2, 4.1, 8)

Problem. "No file has two owners" is not yet true, and several needed files have no owner:
1. The own-weight edit sheet is owned by slice B but "also mounted by A's finder card". A and B merge "in the order they turn green", so if A merges first the build breaks or A ships a stub.
2. The Home tab screen (`apps/mobile/app/(app)/(tabs)/index.tsx`) is unowned, but slice A adds the standby and reopen banners and slice D owns `timekeeping-resume-card.tsx`, both mounted there.
3. The copy deck is owned by Foundation, which is "frozen" after Phase 2. In Phase 3 every missing or wrong string becomes a request to an agent that no longer runs.
4. Foundation is told to update the 26 harness-consumed copy ids "in the same commit", which edits `tools/match-loop/**`, owned by H.
5. Foundation "updates the guard list in `timekeeper-mode-guard.test.ts:71` in the same commit"; that list's only exception is `lib/match-flow/use-merged-ready.ts`, a slice B file that still reads `tk_weight_check_required` until B lands. Removing it in Foundation turns the guard red.
6. Backend: the push builders for the new notification kinds (`supabase/functions/push/social-payload.ts`) are needed by both BE-A (flag, edit notices) and BE-B (standby, release, swap) and are assigned to nobody.
7. The native upload track needs `lib/video/upload-capabilities.ts` and `lib/video/video-upload-manager.ts`; slice E owns its neighbours but not these.
8. `components/ui/elo-system/play-once.ts` and `verdict-step.tsx` (slice D) are shared with the flag-OFF verdict, but section 0 item 1's list of shared flag-OFF risk files omits them, and nothing says the first-view re-key is timekeeper-mode only.

Fix. (1) Foundation ships the edit sheet's frozen props and a stub export; B fills it. (2) Give the Home screen file to A, with D's card mounted by a one-line request recorded in `SLICE-A.md`. (3) Name a Phase 3 copy owner (the copy transcription agent, serialized through the orchestrator) with one merge window per day. (4) Make the harness copy-id update H's first task in Phase 2, sequenced right after Foundation. (5) Foundation leaves the exception in place; B removes it together with its last read. (6) Assign `social-payload.ts` and its Deno tests to BE-A within M9 integration, with BE-B sending kinds and copy by request. (7) Give the two upload files to the native spike agent, merged only after G4. (8) Add `play-once.ts`, `verdict-step.tsx` and the confirm step to the flag-OFF risk list, require the payoff re-key behind the timekeeper-mode role cap, and add a Jest case proving the flag-OFF freshness rule is unchanged.

### MF-7. The scenario suite that decides the gate is written and judged by one agent (sections 7.2, 7.5, 7.9, 8)

Problem. The harness owner writes every TS scenario, the bots that play the other roles, the database oracles and the screenshot capture, and gate items 4 and 5 pass when those scenarios pass. No independent agent reviews H's work (the "2 rolling" slice reviewers are not assigned to H), mutation probes are required for Jest and pgTAP but not for scenarios, and the verifier only samples ten matrix rows. A weak oracle (for example one that reads its own bot's write) would pass the gate. This is a self-grade at the most important point.

Fix. Assign one slice reviewer to H for every merge of `tools/match-loop/**`. Add scenario negative controls to G5: for at least six rules (queue lapse advance, seat failure keeps readies, away 30 s no contest, pause refused after time up, flag 2:00 continue, D-10 window), a scratch build or a test-only server setting breaks the rule and the named scenario must go red; record the runs in the evidence folder. The verifier reruns two negative controls itself.

## SHOULD-FIX

1. **Flaky policy loophole (7.5, 7.9).** "Counted as red at the final gate until someone explains it" lets the team explain away a red. Make a flaky scenario red unless the owner waives it in writing, consistent with "no reruns hidden".

2. **The three-simulator fallback passes the gate without the owner (7.9 item 5; kickoff gate item 5).** If the three-simulator stage is cut or the simulator-as-timekeeper spike fails, the gate passes on a "documented fallback". The cross-phone promises (same countdown on every phone, seat state within 2 s) are then proved only through database oracles. Require an explicit owner waiver line, as for any other FAIL, and list the uncovered frames in the human script.

3. **Simulated camera must be labelled and guarded (7.5).** The dev-only hook that "reports the preview as mounted and skips `recordAsync`" fakes `camera_ready` and the recording intent. Add a guard test that the hook is inert in a release bundle (the `dev-go-live-hooks.ts` pattern), and mark every gate row that depends on it "simulated camera" in the matrix so the human script covers the real path.

4. **TS-11 "network cut on the simulator" is probably not runnable.** iOS simulators share the host network, and cutting it also cuts the bots and the local stack. Use a dev-only request interceptor (same inert-in-release pattern) that drops or delays `pause_match_at` for one actor, and say so in 7.5.

5. **Plan and kickoff are untracked; renders are git-ignored (P3, 7.7).** `BUILD-PLAN.md`, `KICKOFF-PROMPT.md` and this review are untracked in `jits_web-tk-audit`, and `_scratch/` (which holds the `P-TKS-*.png` renders used by 7.7) is in `.gitignore`, so neither travels into `jits_web-tks-build` when `design/tk-simplified` is merged. Commit the three documents to `design/tk-simplified` before kickoff and update P3's expected sha (ec708602 will change), and point 7.7 at the absolute render path or regenerate the renders into the evidence folder in Phase 0.

6. **The orchestrator's own model and effort are a human step.** A session cannot set its own model. Add a first line to the kickoff: "Start this chat on Fable 5.2 with xhigh effort before pasting." Map the table's names to the Agent tool's `model` values (`fable`, `opus`, `sonnet`, `haiku`) so the orchestrator is not left guessing about version numbers.

7. **Default for an unanswered away-rule question (4.6, 12 Q2).** The plan builds its own reconciliation of D-17 (30 s only for a backgrounded app, the shipped 10 minutes for a lost connection) as the default. That is defensible, but it deviates from a delegated decision. State that the reconciliation is the default only until the owner answers, that the dispute window default is the drawn 30 minutes, and that both remain single constants.

8. **`touch_match_timekeeper` signature (4.1 M5, 11 Rollback 3).** M5 says the three-argument form "replaces" the one-argument form, while rollback relies on old callers still working "by named argument". Specify `DEFAULT` values for the two new parameters and a pgTAP assertion that a one-named-argument call through PostgREST still resolves.

9. **Pre-existing pgTAP failures (P10).** The plan names "pgTAP 148 test 7, jr_be-1ct"; jr_be CLAUDE.md documents 148 #24 on a fresh database (jr_be-o8m.10). Record whatever the baseline run actually shows, by test number, on both the shared and the throwaway stacks.

10. **Coverage gaps in the acceptance matrix (section 3).**
    - D-16 (keep the beeps in the reel audio) has no row; add one asserting the reel encode keeps the source audio track when cues are enabled.
    - Retiring `timekeeper_weight_check` (M10) has no row; add one (pgTAP: flag false after M10, new matches snapshot `tk_weight_check_required = false`; Jest: no timekeeper weight-verdict UI is reachable).
    - "The weight hold never appears in the timekeeper's seat, only once in the status line" and "D. OKAFOR UPDATED WEIGHT" on the timekeeper's status line are not asserted anywhere; add them to the P-TKS-03 and P-TKS-05 rows.
    - "All phones backgrounded, the cron backstop fires within about a minute" is in the risk table but not in the TS list; add it to TS-10 or TS-16.
    - D-2 removal: add a deck check that no code, QR or "JOINED BY CODE" string remains on any timekeeper surface.

11. **Bead writes while the auto-commit agent runs (8, 12 Q15).** Until the owner answers Q15, the PM's bead drafts should stay in `tks-handoff/` and be written in one batch after the answer, rather than "filed" at G0.

12. **Review capacity.** Two rolling slice reviewers for five parallel tracks (A, B, C, D, H) plus the fix loops will be the bottleneck of Phase 3. With MF-7 adding H reviews, allow a third reviewer in Phase 3 (the cap of 8 still holds: 5 implementers plus 3 reviewers).

13. **Kickoff team table omissions.** It drops the render-worker reviewer and does not say who reviews the harness. Bring it in line with section 8 and MF-7.

## Team, model and effort table

The spend is placed where the risk is: Fable at xhigh for the backend skeleton, BE-A and the backend reviewer (locks, sweeps and the 129 diff are the costliest mistakes), Fable for slice C (clock offset and optimistic pause) and Fable at max for the verifier. Opus at xhigh for Foundation and the harness is right, because a wrong contract or a weak oracle costs every other agent. Sonnet for slice E and Sonnet at medium for copy transcription are acceptable because the copy is mechanically checked against the deck. The only under-spend is review capacity (SHOULD-FIX 12) and the missing reviewer for the harness (MF-7). Nothing is clearly over-spent; if cost must drop, BE-B can move to Opus at high once the queue state machine is reviewed, but not the reviewer.

## Kickoff prompt

It is self-contained, its paths are correct and absolute, the mandate and stop conditions are clear and match plan sections 8 and 9, and the gate restates 7.9 faithfully. It needs MF-1 (the reset wording), MF-2 (override the push rule and `db:types`), MF-3 (the drift hook variable), SHOULD-FIX 6 (start on Fable xhigh) and SHOULD-FIX 13. It also tells the orchestrator to read jr_be CLAUDE.md through `git show origin/main:`; that works on the cached ref while P1 is broken.

## Style

Neither BUILD-PLAN.md nor KICKOFF-PROMPT.md contains an em dash (U+2014) or a horizontal bar (U+2015); the nine boards contain none either.

## Citation spot-check (35 checked)

`BE` is jr_be at `bd9b99e`; `JW` is `jits_web-tk-audit` at ec708602 (base 40047bda).

| # | Plan claim and citation | Result | Note |
|---|---|---|---|
| 1 | `mark_match_ready` raises `not_timekeeper_mode` for a two-athlete match, `BE 20261021100300:334-337` | CONFIRMED | Exact lines; it is the only definition of the function |
| 2 | Dispute window is `completed_at + 24 hours`, `BE 20260927000200:42-130` | CONFIRMED | Check at line 91; latest definition of `dispute_match_result` |
| 3 | Silent confirm is the cron `auto_confirm_locked_results()` at 24 h, `BE 20260930193200:112-167` | CONFIRMED | Uses `match_result_lock_seconds()` (86400), set-based; see MF-5 |
| 4 | Offline after 60 s, no contest after a further 10 min, `_tk_window`, `BE 20261021100100:203-212` | CONFIRMED | `tk_offline_grace` 60 s, `tk_offline_window` 10 min |
| 5 | `tk_request_lapse` is 2 min today | CONFIRMED | Same function, line 205 |
| 6 | Cron `timekeeper-mode-tick` every minute, `BE 20261021100600:509-513` | CONFIRMED | `'* * * * *'` |
| 7 | Live clock uses `Date.now()`, `JW packages/shared/src/hooks/use-session-match-timer.ts:26-34` | CONFIRMED | `calcElapsed` |
| 8 | Pause is server-first, `l:use-live-controls.ts:188-249` | CONFIRMED | Clock synced from `res.data.paused_at` |
| 9 | Harness drives one simulator, `tools/match-loop/config.ts:43,116` | CONFIRMED | Single `udid` |
| 10 | Same, `run.ts:311-312` | CONFIRMED | One `Idb` and one `Simctl` per run |
| 11 | Simulator is always an athlete, `sim/timekeeper-screens.ts:1-6` | CONFIRMED | PM18 comment |
| 12 | Seven slice marker files, `scenarios/timekeeper/integration.ts:49-57` | CONFIRMED | Lines 48 to 56, seven entries |
| 13 | pgTAP 129 pins flag-OFF bodies byte for byte; generator `--write`, `--check --refs`, CONFIG | CONFIRMED | Every migration sorting at or after `20261021090000` is treated as a timekeeper file |
| 14 | New pgTAP files from 165 | CONFIRMED | Highest existing is 164 |
| 15 | Reel endcard is a fixed file re-encoded per reel, `workers/video-slicer/assets/brand/endcard-9x16-drop.mp4`, `compose.js:429-440` | CONFIRMED | No text drawn on the outro |
| 16 | Push ledger `UNIQUE (match_id, recipient_id)`, `BE 20261006100200:104` | CONFIRMED | |
| 17 | `expo-av ~16.0.8` linked, `apps/mobile/package.json:34`; `expo-file-system ~19.0.22` | CONFIRMED | Line 34 and line 41 |
| 18 | Background upload task in the 1.0 binary, research note `:63` | CONFIRMED (as a documented claim) | Paragraph at line 62 of the note in the main `jits_web` checkout (not in the tk-audit worktree); device proof still UNVERIFIED, as the plan says |
| 19 | Guard test bans expo-av imports, `use-video-playback.test.tsx:361-375` | CONFIRMED | |
| 20 | Old bundles call `markMatchReady(..., true)`, `l:use-merged-ready.ts:119`, and send `timekeeper_v1` | CONFIRMED | Header set in `lib/supabase/client.ts` |
| 21 | `_tk_reweigh_for_match` writes the challenge weight and deletes both readies, `BE 20261021100300:647-748` | CONFIRMED | |
| 22 | `_tk_start_blockers`, `BE 20261021100100:804-882` | CONFIRMED | Includes the timekeeper check block when `tk_weight_check_required` |
| 23 | Edit guard anchors on `completed_at + 30 min`, `BE 20261021100500:591-595` | CONFIRMED | |
| 24 | `get_highlight_detail` and `prepare_highlight_share`, `BE 20261021100500:2128,2158` | CONFIRMED | 2128 is inside `get_highlight_detail` (starts 2080); 2158 is the start of `prepare_highlight_share` |
| 25 | `request_already_open` path, `BE 20261021100200:437-521` | CONFIRMED | |
| 26 | Consent and block rechecks in `respond_timekeeper_request`, `BE 20261021100200:641-661` | CONFIRMED | |
| 27 | Throttle pattern `_invite_code_throttle`, `BE 20261001100100:694-712` | CONFIRMED | |
| 28 | Latest `get_highlight_render_context`, `BE 20261014200000:37-88` | CONFIRMED | Latest of four definitions |
| 29 | No `20261023*` on jr_be main; 203 migrations, last `20261026100200` | CONFIRMED | |
| 30 | `highlight_ready` routes to `/highlight/<id>?source=push`, `lib/notifications/handlers.ts:234-236` | CONFIRMED | |
| 31 | Payoff freshness rule, `play-once.ts:93-111`, used at `verdict-step.tsx:134` | CONFIRMED | Shared with flag OFF; see MF-6 item 8 |
| 32 | `ELO {n}` on the challenge prompt, `challenge-prompt-sheet.tsx:533-538` | CONFIRMED | Line 535 |
| 33 | Mode-guard list, `timekeeper-mode-guard.test.ts:71` | CONFIRMED | Its exception is a slice B file; see MF-6 item 5 |
| 34 | P1 remote broken; P4 local stack 202 rows, max `20261026100000`; P5 `timekeeper_role = f` | CONFIRMED | Read-only checks today; `timekeeper_weight_check = t` locally |
| 35 | Known pre-existing failure "pgTAP 148 test 7, jr_be-1ct" | UNVERIFIABLE | Not run; jr_be CLAUDE.md documents 148 #24 on a fresh database instead (SHOULD-FIX 9) |

Also checked without a line number: `faceoff-top.tsx` is 489 lines (CONFIRMED); `tools/match-loop/sim/capture-screens.ts`, `lib/arena/dev-go-live-hooks.ts`, `tools/match-loop/LOOP.md` and the flags `--preflight-only`, `--tk-flag-on`, `--no-pending` exist (CONFIRMED); `npm run db:types` is hard-wired to `../jr_be` and `../jits_web` (CONFIRMED); board `copy:` lines exist on boards 01 to 08, with boards 04 to 08 using "BRIEF ...; NEW ..." markers that the parser must strip (CONFIRMED). No citation was found WRONG; the only imprecision is item 24's first line number, which points inside the function rather than at its start.

## Re-check (2026-12-01, plan revision 2, commit ad423b8b)

Verdict: **READY AFTER TWO SMALL FIXES.** All seven MUST-FIX items are closed and every SHOULD-FIX item was applied. Re-reading the whole plan turned up two places where the new 24 hour default contradicts text that was not updated. Each would turn a gate red with no rule for what to do, so both still count as must-fix. Each is a one-line edit, and no further review round is needed once they are made. Neither file contains an em dash (U+2014) or a horizontal bar (U+2015). The kickoff and the plan agree on paths, defaults, gates and stop conditions, apart from the minor points listed below.

### MUST-FIX items: status

| Item | Status | Where it is closed |
|---|---|---|
| MF-1 backend stacks | Closed | P4b, P12 (disk and memory), section 4 "Stacks", G1 (fresh throwaway stack, shared stack backed up and migrated once), kickoff Mandate line 15 |
| MF-2 push and `db:types` override | Closed | Section 5 "CLAUDE.md overrides", kickoff line 16 |
| MF-3 drift hook | Closed | P13, section 5 worktree setup, Phase 6 tagging from the main checkout, kickoff line 17 |
| MF-4 v2 gate for the timekeeper | Closed | Finding 11, B-25, M4, section 4.4, TS-18 |
| MF-5 result windows | Closed by the default | Finding 2, B-21, B-21b, M8, section 4.10. The 30 minute override path (dispatch block, no change to `auto_confirm_locked_results`, `dispute_closes_at` on the timekeeper surfaces) is described correctly |
| MF-6 ownership | Closed | Foundation stub for the edit sheet, Home screen owned by A (the path `app/(app)/(tabs)/(home)/index.tsx` exists), Phase 3 copy owner, harness copy ids as H's first task, guard exception kept until B, `social-payload.ts` owned by BE-A in M9, slice N for the upload files, X-07 and the slice D row for `play-once.ts` |
| MF-7 harness independence | Closed | Section 7.5 "Independence of the harness", six negative controls, the verifier reruns two, 3 reviewers in Phase 3, kickoff gate items 5 and 8 |

### Remaining MUST-FIX

**R-1. TS-15 still tests a restart that the default no longer builds (sections 7.5 TS-15 and 7.9 item 5).** TS-15 reads "Edit inside the window restarts the dispute window". With the default 24 hour window, section 4.10 and B-20 say no restart is built. TS-15 would fail or test nothing, and gate item 5 needs "TS-00 to TS-18 green". Fix: change TS-15 to "Edit inside the 30 minute window is accepted, `completed_at` does not move, both athletes are told; edit after 30 minutes is refused; with the 30 minute override, the athletes' dispute window restarts from the edit".

**R-2. The copy change of PM-TKS-1 has no path through the copy and visual gates (sections 3.2, 7.6, 7.7, 7.9 item 6).** Three parts of the plan pull against each other:
- Section 3.2 still says "all copy literal from the frame".
- Check 2 of section 7.6 fails on any board string that is missing from the deck. The default removes "Either of you can dispute for 30 min." and "OPEN TO DISPUTE UNTIL 7:42 PM", and with a 24 hour window that time also needs a day ("tomorrow").
- Section 7.7 says any "different" verdict is fixed or waived by the owner, line by line.

As written, gate item 6 goes red, or the team silently ignore-lists the board strings. Fix: give `COPY-DECK.json` a `deviations` list in which each entry names a PM-TKS-n ruling, the board string and the replacement. Check 2 accepts a board string only when it is listed there, check 1 tests the replacement, and the visual review treats a listed deviation as expected. Add "except the deviations recorded in `COPY-DECK.json`" to the 3.2 header and to section 1 "board copy used literally", as the kickoff already says.

### SHOULD-FIX (minor, none blocks)

1. Section 9 Phase 0 still says "Preconditions P1 to P12". P4b and P13 were added, so it should say P1 to P13 including P4b.
2. The stop rule in section 8 says "reset" without qualification, while the kickoff says "shared-stack reset" and P4b allows resets of throwaway stacks. Use the kickoff's wording.
3. TS-14 "dispute ... outside the window" and the 24 hour silent confirm cannot be reached in a harness run. `match_result_lock_seconds()` is a constant `SELECT 86400` with no test-only override, unlike `_tk_window`. Say that the harness backdates `matches.completed_at` as the service role (or leaves this to pgTAP 076 to 078 and 121), so nobody adds a new override function to a flag-OFF path.
4. Peak concurrency in Phase 3 is 8 (5 implementers plus 3 reviewers), but the Phase 3 copy owner is a ninth agent. Either run the copy owner only between merges while a reviewer is idle, or say that the cap counts it.
5. Rows X-06, X-07 and X-08 in the section 3.3 table have four cells under a three-column header, so the Source text spills into the Proof column. Add a Source column or drop the cell.
6. The merge-order bullet in section 8 omits slice N, which the slice table says merges only after G4. Add it after E.
7. Foundation ships the edit sheet's stub and slice B fills its body. Put the frozen props in a separate types file so that the sheet file itself has one owner.
8. Slice D's resume card is mounted through `components/dashboard/home-resume-cards.tsx`, not directly in the Home screen file. Slice A's banners may belong there too, and that file is unowned. Give it to slice A along with the Home screen file.

### Section 4.10 under the 24 hour default

Section 4.10 is otherwise consistent:
- The edit guard anchors on `completed_at`, pgTAP proves that it never moves, and so an edit inside the first 30 minutes leaves at least 23.5 hours to dispute. Dropping D-10's restart is therefore safe and is stated in B-20.
- `dispute_match_result`, `auto_confirm_locked_results`, `match_result_lock_seconds()` and `get_match_details.dispute_locks_at` all stay untouched, so flag-OFF risk at that point falls to zero, and B-21b holds trivially.
- The confirm-by-both closure in the edit guard is indeed harmless, because athletes no longer confirm by hand in timekeeper mode.

The only fallout is R-1 and R-2 above, plus SHOULD-FIX 3.
