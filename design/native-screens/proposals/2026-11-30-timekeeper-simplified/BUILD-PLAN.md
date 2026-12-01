# Timekeeper mode, simplified: build plan

Status: PLAN ONLY, written 2026-12-01. Nothing here is built, filed, pushed or published. This plan supersedes `/Users/msponagle/code/EloRated/tk-scratch-backup/TK-UX-ROUND2-PLAN.md`. It is executed by a fresh orchestrator session started from `KICKOFF-PROMPT.md` in this folder.

Sources read for this plan: `BRIEF.md` (Round 2 overrides everything above it), `REVIEW-3-ACTORS.md`, `REVIEW-ADVERSARIAL.md`, `REVIEW-ROUND2.md`, the text of all nine boards `project/P-TKS-00..08`, jits_web at `origin/development` 40047bda (worktree `jits_web-tk-audit`), jr_be at `origin/main` bd9b99e (read from a detached worktree, because the main jr_be checkout is 126 commits behind), the beads of both repos, the old spec set in `jits_web-tk-design/specs/timekeeper-mode/`, and `tk-scratch-backup/`. Path shorthand: `JW` is the jits_web repo root, `BE` is the jr_be repo root, `c:` is `apps/mobile/components/match-flow/`, `l:` is `apps/mobile/lib/match-flow/`. Anything not confirmed in code or on a device is labelled UNVERIFIED.

Revision 2 (2026-12-01): folds in `REVIEW-BUILD-PLAN.md` (independent review, verdict READY AFTER FIXES; all MUST-FIX and SHOULD-FIX items applied) and the orchestrator's recommended defaults for the six kickoff questions (section 12). The owner can override any default at kickoff.

## 0. Findings that change the brief (read first)

These were found while grounding the plan. Each one changes scope or risk, and several need the owner (section 12).

1. **The flag-OFF flow does not use `mark_match_ready`.** It is timekeeper-only and raises `not_timekeeper_mode` for a two-athlete match (`BE supabase/migrations/20261021100300_timekeeper_faceoff.sql:334-337`). The shared entry points that do serve both modes (`reweigh_for_match`, `check_opponent_weight`, `start_match`, `pause_match`, `resume_match`, `record_match_result`, `confirm_match_result`, `cancel_session_match`) are dispatchers: one dispatch block routes a timekeeper match to a `_tk_*` body, and pgTAP 129 pins the flag-OFF body byte for byte. So the flag-OFF risk is real but narrow: it sits in the dispatch blocks, in `dispute_match_result` and `auto_confirm_locked_results` (not mode-aware today), in the shared mobile files (`c:faceoff/faceoff-body.tsx`, `c:faceoff/faceoff-top.tsx`, `c:steps/confirm-step.tsx`, `c:verdict/verdict-step.tsx`, `components/ui/elo-system/play-once.ts`, `packages/shared/src/hooks/use-session-match-timer.ts`) and in the Arena prompt.
2. **The boards draw a 30 minute dispute window; the server has 24 hours.** `dispute_match_result` allows `completed_at + 24 hours` (`BE 20260927000200_dispute_window.sql:42-130`) and the silent confirm is the cron `auto_confirm_locked_results()` at 24 h (`BE 20260930193200_auto_confirm_opt_out_lockdown.sql:112-167`). "Either of you can dispute for 30 min." and "OPEN TO DISPUTE UNTIL 7:42 PM" need either a timekeeper-mode dispute window of 30 minutes or a copy change. Default (section 12, question 1): keep the 24 hour server window and change the two strings, so no shared result function is touched. `get_match_details` also hard-codes `dispute_locks_at = completed_at + interval '24 hours'` (`BE 20261021100800_timekeeper_reads.sql:329`), read by `l:match-extras.ts:32` and `l:use-dispute-locks-at.ts`; with the default that value stays correct.
3. **The 30 s away rule replaces a much longer shipped window.** Today a timekeeper who goes quiet mid-match is offline after 60 s and the match is a no contest only after a further 10 minutes (`_tk_window`, `BE 20261021100100_timekeeper_mode_core.sql:203-212`; sweep step 6). An explicit Leave mid-match is an immediate no contest. The BRIEF calls the binding rule "A7-ish"; it is A4 in DECISIONS.md. Section 4.6 keeps A4 for a lost connection and applies 30 s to a backgrounded app; that is the default until the owner says otherwise, and it stays a single constant.
4. **Sub-minute rules cannot ride the cron.** The sweep `timekeeper-mode-tick` runs once a minute (`BE 20261021100600_timekeeper_sweeps.sql:509-513`). The design has a 1:00 ask lapse with automatic advance, a 30 s away rule, a 60 s standby, a 2:00 flag decision and a 20 s "can't film" line. These need a lazy, idempotent per-match tick that clients call when a known deadline passes, with the cron as the backstop.
5. **The live clock uses the raw device clock.** `calcElapsed` uses `Date.now()` against server timestamps (`JW packages/shared/src/hooks/use-session-match-timer.ts:26-34`). Pause is already server-first (`l:use-live-controls.ts:188-249`). "Pause carries the tap time in server-clock terms" therefore needs a server clock offset on the timekeeper's live clock first, and that hook is shared with flag OFF.
6. **The three-phone harness does not exist.** `tools/match-loop` drives exactly one simulator, always an athlete; the timekeeper and the other athlete are bots (`tools/match-loop/config.ts:43,116`, `run.ts:311-312`, `sim/timekeeper-screens.ts:1-6`). The asked person's sheet, the timekeeper face-off, live, result and done screens have no UI coverage today. Section 7 builds role rotation and a three-simulator mode; the simulator has no camera, so the timekeeper role on a simulator is UNVERIFIED until the Phase 0 spike.
7. **The "Oct 23 rule" is not on any shipped branch.** Public winner highlights (spec 025) live only on the unmerged branches `feat/public-winner-highlights` in both repos; `origin/main` of jr_be has no `20261023*` migration (203 migrations, last `20261026100200`). Today winner and loser get the same reel push and the same Share and Save (`get_highlight_detail`, which starts at `BE 20261021100500_timekeeper_result_edit.sql:2080` with the share flag at 2128, and `prepare_highlight_share` at 2158). P-TKS-08 frames 6 and 7 are new behaviour, and frame 6 needs a read path the timekeeper does not have.
8. **The reel endcard is a fixed video file.** `BE workers/video-slicer/assets/brand/endcard-9x16-drop.mp4` is re-encoded per reel at `workers/video-slicer/src/highlights/compose.js:429-440`; the worker draws no text on it. "Filmed by @jcruz" is a new per-reel overlay on the outro encode.
9. **The timekeeper already gets one video push per match** (`timekeeper_film_ready`), and the ledger is `UNIQUE (match_id, recipient_id)` (`BE 20261006100200_match_video_pushes.sql:104`). A first-look push must replace or merge with it.
10. **Both native items may be OTA-capable on iOS.** `expo-file-system 19.0.22` in the 1.0 binary already contains the legacy background upload task (research note `jits_web/research/2026-10-26-video-upload-while-recording.md:63`), and `expo-av ~16.0.8` is still linked (`apps/mobile/package.json:34`). Both need a physical-device spike before anyone relies on that. A guard test currently bans importing expo-av (`apps/mobile/__tests__/lib/match-detail/use-video-playback.test.tsx:361-375`) and bead jits-n2im.31 plans to remove it in the next build.
11. **Old 1.0 bundles call the old contract.** They send the capability header `timekeeper_v1` and call `markMatchReady(..., true)` (`l:use-merged-ready.ts:119`). The flag is off on prod, so nothing breaks today, but turning it on later would put un-updated phones into the new server flow. Section 4.1 adds a `timekeeper_v2` capability so only new bundles enter timekeeper matches, for the two athletes at match creation and for the asked person at accept. It is the next value of the shipped capability token, not a feature flag.

## 1. Goal, scope, definition of done

**Goal.** Replace the shipped timekeeper flow, in place, with the flow drawn on P-TKS-01 to P-TKS-08, so that a repeat match costs 14 interactions across three people instead of 20, and verify it locally to a level where the owner's three-phone test is a confirmation, not a bug hunt.

**In scope.**
- jr_be: migrations and pgTAP for every BACKEND line of the Round 2 build table, the push builders for new notification kinds, the reel credit (render context, caption key, worker overlay), settings for credit and first look.
- jits_web mobile and `@jits/shared`: every screen on P-TKS-01 to P-TKS-08 that the current binary can run, board copy used literally except recorded deviations (section 7.6), the rewritten match-loop harness, guard tests, CHANGELOG.
- Native track: device spikes for audible cues and background upload, then either an OTA path or a prepared (not submitted) TestFlight change.
- Retiring `timekeeper_weight_check` and the timekeeper weight verdict UI.
- Fold-ins from open beads listed in section 3.4.

**Out of scope.**
- The two-athlete flow's weight rules (D-9). Flag OFF behaviour must not change.
- Web (`apps/web`), which is locked, and the admin Timekeeper reviews screen (bead jits-o47s.35 stays separate).
- House-account auto-posting (jr_be-dd4, branch `feat/016-content-programs`).
- Off-platform timekeeper invites (jits-o47s.10, jr_be-uey.12), match code or QR (dropped by the owner; PM8 stands).
- Android parity for background upload and audible cues beyond "does not regress".
- Any push, PR, OTA, TestFlight submission, prod migration, prod flag change, shared-environment reset or canvas publish. These are release steps (section 11) and need the owner.

**Definition of done (the end state of the execution session).**
1. Integration branches exist locally in both repos, each slice reviewed by an agent that did not write it, with the review findings closed or filed as beads.
2. The pre-human gate in section 7.9 is green and signed by the independent verifier, with an evidence folder.
3. Every row of the acceptance matrix (section 3) has a named, passing test or a recorded owner waiver.
4. Beads reflect reality: one new epic per repo with closed children, old beads reclassified as in section 3.4, new follow-ups filed.
5. A release packet is ready for the owner: migration apply list in order, edge function and worker deploy notes, OTA notes, rollback steps, the canvas-sync list, and the three-phone human script.

## 2. Preconditions (each with a check; run all in Phase 0)

| # | Precondition | Check | If it fails |
|---|---|---|---|
| P1 | jr_be remote works | `git -C /Users/msponagle/code/EloRated/jr_be ls-remote origin HEAD` exits 0 and prints a sha | Observed 2026-12-01: "Repository not found". The remote is `git@github-personal:Drozes/jr_be.git`; the SSH alias authenticates as `msponagle-git`, and `gh api repos/Drozes/jr_be` returns 404 for that account while `Drozes/jits_web` resolves. A second `gh` login `Drozes` exists in the keyring. Likely cause (UNVERIFIED): `msponagle-git` lost collaborator access to `Drozes/jr_be`. Owner fixes access or confirms that the cached `origin/main` bd9b99e (2026-11-28) is still the head. Default: the remote is fixed first. Phase 0 work that changes no product code may proceed, but no backend work starts on the cached ref and no release step runs until P1 passes. |
| P2 | Bases are the intended ones | jits_web: `git ls-remote origin refs/heads/development` equals 40047bda (true on 2026-12-01). jr_be: `git rev-parse origin/main` equals bd9b99e and `git merge-base --is-ancestor origin/development origin/main` succeeds | Stop and ask which base to use. |
| P3 | Design branch is available | `git -C jits_web-tk-audit log -1 --format=%h design/tk-simplified` prints the head of `design/tk-simplified` at kickoff (recorded in Phase 0; the branch is local only and now also carries this plan, the kickoff prompt and the review) and this folder holds the nine boards. `_scratch/` is git-ignored, so the renders do not travel with a merge: Phase 0 copies `_scratch/P-TKS-*.png` into the evidence folder and section 7.7 reads them there | Stop. |
| P4 | The shared local Supabase is up and at the base schema | `docker ps` shows `supabase_db_jr_be` healthy; `select count(*), max(version) from supabase_migrations.schema_migrations` | Observed: 202 rows, max `20261026100000`. Missing `20261026100100` and `20261026100200`; extra `20261023100000_public_winner_highlights` from an unmerged branch. Back up first (`pg_dump` into `/Users/msponagle/code/EloRated/_local-backups/`), apply the two missing files with `psql -1 -f` and `supabase migration repair --local`, leave the extra migration in place and record every baseline as "main plus public-winner extra". Never `supabase db reset` on this shared stack. |
| P4b | Throwaway backend stacks | Each backend implementer and the backend reviewer can start a Supabase stack of their own from their worktree, with a distinct `project_id` and port block in that worktree's `supabase/config.toml` (not committed), built fresh from `origin/main` plus their migrations; `supabase test db` runs from that worktree | If the machine cannot hold them (P12), run the backend tracks one after another on a single throwaway stack. Never fall back to the shared stack for iteration. |
| P5 | Local flags are at rest | `select key, enabled from feature_flags where key like 'timekeeper%'` shows `timekeeper_role = f` | Set it false before any harness run; the harness refuses to run otherwise. |
| P6 | Simulators | `xcrun simctl list devices available` lists at least three iPhones (13 available on 2026-12-01, none booted); `idb_companion` is on PATH (the `idb` CLI is broken under Python 3.14, use the harness shim) | Stop; three-simulator mode cannot run. |
| P7 | A dev build of `com.elorated.mobile` installs on three simulators and each signs in to a different local account (Demo Blue, Red, Green; Gold as the bench person) | `npm run match-loop -- --preflight-only` per simulator once the harness supports a UDID list | Fall back to role rotation (section 7.5). |
| P8 | Dependencies | The build worktrees have `node_modules` (`npm ci`); `tsx` runs through `npx`; `tools/match-loop/local.config.json` and the LOCAL `.env` are copied from the main checkout, and the app env points at `127.0.0.1` (several hosted and `.bak` variants sit next to it) | Fix before any gate. |
| P9 | bd works | `bd context` from each main checkout; reads work from worktrees (verified), writes from worktrees are UNVERIFIED | Orchestrator writes beads only from the main checkouts. |
| P10 | Baselines recorded on the untouched bases | jits_web: `npm run typecheck`, `npm run test`, `npm run match-loop:typecheck`, `npm run match-loop:test`, `--tier core`, `--tier extended`, `--tier timekeeper --no-pending`. jr_be: `supabase test db`, `node scripts/timekeeper/body-diff-fixture.mjs --check --refs` | Record every pre-existing failure by test number, exactly as the baseline run shows it, on the shared stack and on a fresh throwaway stack (documented candidates, not re-run for this plan: pgTAP 148 test 7, jr_be-1ct; 148 test 24 on a fresh database, jr_be-o8m.10; 158 check 31 skipped without an auth-backed athlete, so seed one; 128 test 11 TODO, jr_be-uey.37; harness tab label drift jits-jh96) so later reds are attributable. |
| P11 | Physical device for the native spikes | `xcrun devicectl list devices` shows a paired iPhone (an iPhone 17 was "available (paired)" on 2026-12-01) | Spikes are deferred to the owner; the native items stay "as drawn" (keep the app open; no sound). |
| P12 | Machine stays awake and nothing else uses the stack | `caffeinate` running; the match-loop run lock in `~/.cache/elorated-match-loop` is free; the second Docker stack `rn-local-*` does not hold ports 54321 or 54322; free disk and Docker memory cover the throwaway stacks of P4b (each is several GB) | Resolve before gates. |
| P13 | Hooks cannot write beads from a build worktree | `CANVAS_DRIFT_DRY_RUN=1` is exported in every `tks` worktree's environment before any commit (the husky post-commit hook runs `design/native-screens/drift.mjs --tag`, which calls `bd`; the hook honours this variable). Never `HUSKY=0`, which would also skip the pre-commit gate | Stop; do not commit. |

## 3. Acceptance criteria

Every requirement traces to a BRIEF Round 2 bullet or a board frame. "pgTAP NNN" names an existing file to rewrite or extend; "pgTAP new" files are numbered from 165. "Jest" is `apps/mobile/__tests__`. "TS-n" is a rewritten harness scenario (section 7.5). The PM agent expands this table to one row per frame string in Phase 0; the rows below are the binding minimum.

### 3.1 Backend rules

| Id | Requirement | Source | Proof |
|---|---|---|---|
| B-01 | Start no longer waits for opponent weight checks or timekeeper weight checks; it waits for a seat, two readies, no open weight hold, and the timekeeper's recording intent | W1, W2, build table line 1 | pgTAP 119 (blocker order), 115, TS-01 |
| B-02 | `mark_match_ready` is a plain ready for either boolean value and writes no opponent check row | build table, finding 11 | pgTAP 118, shared vitest |
| B-03 | Own-weight edit through `reweigh_for_match` updates this match's rated weight, never the profile, clears both readies, stamps who changed and when, and is refused once the match has started | D-12, MI-7, P-TKS-01 2b, P-TKS-03 1 and 4 | pgTAP 118, new race file, TS-06 |
| B-04 | The match weight minus the profile weight is stored per athlete per match at every change | Weight trace | pgTAP new (trace) |
| B-05 | Queue: up to 3 live names, at most 2 added by one athlete, asked one at a time in order, one open ask per match | D-1, P-TKS-01 2 and 3 | pgTAP 116 rewrite |
| B-06 | An ask lapses after 1:00; a decline or lapse asks the next name with no client action; freed places can be refilled | D-1, P-TKS-01 3 and 3b | pgTAP 116, 123, TS-02, TS-03 |
| B-07 | `_tk_busy_as` and `request_already_open` semantics are unchanged for other matches | D-1 | pgTAP 116 (two-match starvation case) |
| B-08 | Pre-pick: the challenger's picks made while the challenge is pending become the queue when the match is created, and the first ask fires at once | D-15, P-TKS-01 1 | pgTAP 116, TS-01 |
| B-09 | Standby: the next name is told when someone is seated and released when the seat is READY or 60 s pass; "Not now" removes them and promotes the next name | D-1, P-TKS-02 2b | pgTAP 116, TS-04 |
| B-10 | Seat failure before Start (Leave, camera not ready beyond the limit, away beyond the limit) asks the next name and keeps both readies; an empty queue returns to the finder with a fresh deadline | D-1, P-TKS-01 5, D-17 before Start | pgTAP 116, 123, TS-05 |
| B-11 | One no-blame swap per match, either athlete, before Start; the released timekeeper gets one notice | D-13, P-TKS-02 2c | pgTAP 116, TS-07 |
| B-12 | One +5:00 extension per match, either athlete; the second expiry cancels as `no_timekeeper` | D-4, P-TKS-01 7 | pgTAP 116, 123, TS-08 |
| B-13 | `opened_at` on asks drives SEEN | REVIEW-3 #5 | pgTAP 116 |
| B-14 | Heartbeat carries `camera_ready`; state exposes seat READY, NOT READY or AWAY, the away countdown and the can't-film moment; no realtime publication is added | Seat answer | pgTAP 123, 125, TS-09 |
| B-15 | After Start, a backgrounded timekeeper is a no contest after 30 s; a lost connection keeps the shipped offline rule unless the owner says otherwise | D-17, finding 3 | pgTAP 123, 124, TS-10 |
| B-16 | Pause accepts the tap time up to 3 s late, refuses later ones, and refuses any pause once time is up; flag-OFF `pause_match` is byte-identical | B-3 | pgTAP 120 rewrite, 126, 129, TS-11 |
| B-17 | Search: 3 or more characters, rate limited, excludes blocked pairs in either direction, bots and inactive accounts, marks busy people, returns a band or NOT NEARBY | D-3, M-13, MI-9 | pgTAP new (search) |
| B-18 | Weight flag: one per athlete per match, before Start only, one at a time; the flagged athlete re-weighs once or keeps their weight; the flagger has 2:00, after which the match continues; cancel only after the answer, recorded as `weight_dispute` with flagger and flagged; a hold open at the face-off timeout is `weight_dispute` | D-6 refined, MI-4, MI-5 | pgTAP 118 rewrite, 124, TS-12, TS-13 |
| B-19 | The timekeeper's state never contains a weight | W1, MI-3 | pgTAP 125 (key scan as the timekeeper) |
| B-20 | Edit window: 30 minutes from the first record, never restarts; an edit tells both athletes. With the default 24 hour dispute window an edit leaves at least 23.5 hours to dispute, so no restart is built; with the 30 minute override the athletes' window restarts from the edit | D-10 | pgTAP 122 |
| B-21 | Silent confirm: an undisputed timekeeper-mode result confirms itself when the dispute window closes (default: the shipped 24 hour cron, untouched); no athlete confirm is required by any rule; `auto_confirm_locked_results` is not modified and never double-inserts | D-8 | pgTAP 121, 076 to 078 unmodified and green |
| B-21b | The dispute lock time every client surface shows equals the server's window for that match (`dispute_locks_at` with the default; `dispute_closes_at` from the timekeeper state if the owner chooses 30 minutes) | finding 2 | pgTAP 125, Jest |
| B-22 | Start, flag, own-weight edit and athlete Leave in the same second are ordered under the match row lock, and the loser gets a typed refusal | MI-7 | pgTAP 128 extension plus a two-connection race script |
| B-23 | Flag OFF is unchanged | binding | pgTAP 126, 155, 083, 084, 061, 066, 129 dispatch kinds |
| B-24 | Turning `timekeeper_role` off mid-match changes nothing for that match: every new rule and sweep step still runs; new matches are two-athlete | binding gate (2) | pgTAP 127 rewrite |
| B-25 | Only `timekeeper_v2` clients enter timekeeper matches, and an old-bundle timekeeper cannot be seated: an accept without the v2 capability is refused `update_required` and the queue advances as for a decline | finding 11 | pgTAP 114, 116, TS-18 |
| B-26 | Every new or changed write works through PostgREST as `authenticated` (pg-safeupdate) | lesson, section 7 | bot protocol scenario TS-00 |
| B-27 | `timekeeper_weight_check` is retired: false after M10, new matches snapshot `tk_weight_check_required = false`, and no timekeeper weight-verdict UI is reachable | binding | pgTAP 114 and 127, Jest |
| B-28 | With every phone backgrounded, the cron backstop fires each sub-minute rule within about a minute | finding 4 | pgTAP 123, TS-10 |
| B-29 | A heartbeat sent with only `p_match_id` as a named argument still resolves through PostgREST | rollback | pgTAP 123, TS-00 |
| B-30 | The reel keeps the source audio track, so recorded beeps stay in the reel | D-16 | worker test (`highlights-ffmpeg.test.mjs`) |

### 3.2 Boards

| Board | Acceptance (all copy literal from the frame, except recorded deviations) | Proof |
|---|---|---|
| P-TKS-01 Find | Pre-pick list on the challenge-sent state with pre-tick only for people here now; "Who's timing?" with RECENT, HERE NOW, FRIENDS; live refresh and pull to refresh; server search from 3 letters; relation tags from each athlete's side; queue rows QUEUED, SENT, SEEN, SAID NO, NO ANSWER, STANDBY and the seated card; the 2-of-2 picks line; own-weight card and the big-change second tap above 5.0 lbs; amber deadline chip (bold with full rule at 2:00 or less); seat-failure banner; nobody-here state; Keep looking (+5:00) | Jest (crew suite rewrite), TS-01 to TS-08, copy deck test, screenshots |
| P-TKS-02 Asked person | Sheet with who asked, matchup, 6 MIN MATCH, the 15 minute line; consent block and "Accept and film" only when the consent version is not current; Decline confirm only within 2 s of opening; camera then microphone right after Accept; microphone-denied variant; standby banner with Not now; release toasts; Home reopen banner until lapse; challenge prompt without rating and with the pre-pick line | Jest (timekeep-sheet rewrite, arena-bootstrap-timekeeper), TS-T1 (simulator as timekeeper), screenshots |
| P-TKS-03 Athlete face-off | One button "Ready at {w} lbs"; "Not my weight? Edit" with Save and ready; opponent weight as information with the gap strip and the TK-WG1 note only when divisions differ; trace tag above 5.0 lbs under profile; flag link at least 24 px from any button and present until Start; seat footer NOT READY, READY, AWAY inside the plate component; status lines naming the blocker; D-12 UPDATED state; AWAY with countdown and swap link; can't-film line after 20 s; the weight hold appears once, in the status line, and never in the seat; race strip on the live screen | Jest (faceoff-athlete-tk rewrite), TS-01, TS-06, TS-09, screenshots, a layout test for the 24 px rule |
| P-TKS-04 Weight flag | First sheet without cancel; flagged panel with Submit new weight and My weight is right; wait state; flagger decision card with 2:00; YOUR FLAG IS USED; timekeeper hold line naming nobody; three cancel verdict variants | Jest, TS-12, TS-13, screenshots |
| P-TKS-05 Timekeeper face-off | No weight anywhere; rows READY or NOT READY; reason names the athlete; "D. OKAFOR UPDATED WEIGHT · WAITING FOR M. REYES" after an opponent edit; the hold line names nobody; static 10 MIN TO START then NO CONTEST IN from 3:00; the stay-in-the-app line; camera-blocked and consent fallbacks; one Start | Jest (faceoff-timekeeper rewrite), TS-T1, a test that no rendered text on a timekeeper screen matches a weight pattern |
| P-TKS-06 Live | Top band, clean middle that ignores touches, PAUSE under the right thumb with a left-hand mirror, HOLD TO END opposite; no weights or ratings; REC equals the clock while live; PAUSED · SYNCING for at most 5 s, synced PAUSED, NOT SYNCED with rollback, refused after time up; TIME moment; athlete read-only view | Jest (live-step-tk rewrite, use-live-controls), TS-11, TS-T1, screenshots |
| P-TKS-07 Result | Winner tiles, 8 chips plus Other finish with search, finish time prefilled; the Record button names the outcome; time up preselects Draw; winner verdict with rating and one dispute line; loser verdict with full-width Dispute result under the result; DEFENDED kicker; payoff plays on first view; done screen KEEP ELO RATED OPEN with the leave warning; edit sheet with the anchored window | Jest (result and verdict suites), TS-01, TS-14, TS-15, screenshots |
| P-TKS-08 Reel and share | Winner push copy and deep link; share bar on arrival from the push; one-time Instagram sheet; caption line and endcard line; settings rows. Frames 6 and 7 (first look, private loser reel) only if the owner approves the dependency in section 6 | Jest, shared vitest, worker tests, pgTAP 113 and new, screenshots |

### 3.3 Cross-cutting

| Id | Requirement | Proof |
|---|---|---|
| X-01 | No em dash, no "!" and no emoji in any copy; no AI vendor names; weights in lbs | existing copy test extended to the new deck |
| X-02 | No rating before or during a match on any timekeeper-mode surface (picker rows, prompt, face-off, live) | Jest text scans, pgTAP (candidates drop `current_elo`) |
| X-03 | One Signal Red primary per surface; amber for pending, hold, away, trace, deadline; green only for LIVE and gains | `color-semantics-guard` with reviewed new rows |
| X-04 | Every new animation is registered (TIME slam, thanks rise, reel arrival, seat drop) with a Reduce Motion state; no haptic on a loss | `motion-rule-guard`, DESIGN.md registry diff |
| X-05 | The flag-OFF wizard renders byte-identically | `renderer-golden` run without `-u` after every merge |
| X-06 | No match code, QR or "JOINED BY CODE" string exists on any timekeeper surface (D-2 dropped) | deck check plus a source scan |
| X-07 | The first-view payoff re-key applies in timekeeper mode only; the flag-OFF freshness rule is unchanged (D-8, finding 1) | Jest (verdict suite, both modes) |
| X-08 | Dev-only hooks (simulated camera, request interceptor) are inert in a release bundle (section 7.5) | guard test in the pattern of `lib/arena/dev-go-live-hooks.ts` |

### 3.4 Existing beads: subsumed, superseded, separate

| Bead | Class | Action |
|---|---|---|
| jits-o47s.30 (silent failed Leave and clock end) | Subsumed | Add the two strings to the new deck ("Couldn't end the match", "Couldn't leave", body "Check your connection and try again."); slice C builds them |
| jits-o47s.31 (camera card contradiction, Settings round trip) | Subsumed | Permission moves to after Accept; the fallback card gets timekeeper copy; the iOS app kill on a privacy change must read as AWAY, then seat failure |
| jits-o47s.32 (done screen strings) | Mostly subsumed | Confirm progress rows are superseded by D-8; voided and admin-recorded done states still need copy (owner or PM ruling) |
| jits-o47s.36 (verdict buttons move under a tap) | Superseded for timekeeper mode, separate for flag OFF | The verdict pair is removed in timekeeper mode; the flag-OFF layout item stays open |
| jits-o47s.38 (Start toast after refusal and minors) | Fold items 1 and 2 into slice C; rest separate | |
| jits-o47s.35 (admin reviews ceilings) | Separate | Untouched |
| jits-o47s.19, .20 (old device script, old release gate) | Superseded | Replaced by section 7.8 and 7.9; keep the flag flip rehearsal idea |
| jits-o47s.21, .22 (old canvas rounds, sync) | Superseded and subsumed | The Oct 15 boards are replaced; sync folds into the release |
| jits-o47s.18 (flag-OFF two-phone device script) | Separate, still owed | Run on this build |
| jr_be-uey.37 (`edit_match_result` lock order) | Fold in | The edit function is touched for D-10; take `matches` first and turn 128 test 11 from TODO to a real assertion |
| jr_be-uey.40 | Item 1 subsumed (queue lapse capped at the find deadline), items 2 and 3 folded in (`result_owed` on Leave after full time; Home card during a stall) | |
| jr_be-uey.47 (heartbeat re-creates presence) | Subsumed | The heartbeat is rewritten |
| jr_be-uey.41 (offline push says "You left") | Separate, more urgent | The AWAY rule makes the wrong push more visible; needs the owner's copy call |
| jr_be-uey.42, .43 (admin party, reels after void) | Separate | |
| jr_be-uey.38 (test gaps) | Partly superseded | 116, 118 and 119 are rewritten; keep the 123 and 125 gaps |
| jr_be-uey.44 | Item 1 subsumed (ask throttle), item 2 superseded, item 3 separate | |
| jr_be-zya.15 (start chirp for audio sync) | Client half subsumed by D-7; worker detector separate | |
| jits-n2im.8, .9, .33 (background upload) | Dependency | The native track here executes them; amend .9 if the OTA route is proven |
| jits-n2im.31 (remove expo-av) | Conflict | Do not ship until the audio decision is made |
| jits-jh96 (harness taps the old tab label) | Prerequisite | Fix in the harness slice first |
| jr_be-17f (consent for sharing beyond participants) | Separate, flag to the owner | D-14 puts a third person's handle on reels |

The stale statuses in both old epics (shipped slices still open or in progress) are cleaned by the PM in Phase 0, with the owner's agreement, so the trackers can be trusted during the build.

## 4. Backend work package (jr_be)

Worktree `/Users/msponagle/code/EloRated/jr_be-tks-build`, branch `tks/integration`, cut from `origin/main` bd9b99e. Rules that bind every migration (from `BE CLAUDE.md` and the pgTAP guards): new files only, timestamps after `20261026100200`; idempotent, with `SET lock_timeout = '5s'` and a closing `RESET`; every UPDATE and DELETE has a top-level WHERE (pgTAP 158; the PostgREST role preloads safeupdate, which pgTAP cannot see); no new function reads either timekeeper flag (114 section 10); a redefined pre-existing function is a byte copy of the newest head plus one dispatch block (rule B-R3, 129); never re-run an older timekeeper file after a later one; regenerate the 129 fixture with `node scripts/timekeeper/body-diff-fixture.mjs --write`, review the diff by hand, then `--check --refs`; lock order is the rating advisory lock (result paths only), then the match row FOR UPDATE, then child rows (128).

**Stacks.** Each backend implementer and the backend reviewer works against a throwaway Supabase stack of their own (P4b); `supabase db reset` is allowed there and only there. The shared stack `supabase_db_jr_be` receives the integrated M1 to M10 exactly once, in file order, after a `pg_dump` backup, at G1, applied with `psql -1 -f` and `supabase migration repair --local`. This is what makes parallel backend work possible: on one shared database, half-finished bodies would overwrite each other and a re-applied early file would silently revert later ones.

Design choice that keeps risk down: **add no column to `matches`.** New per-match state lives in new tables, so `guard_match_columns` (a 129 "exception" function) is not touched.

### 4.1 Migration list and order

| # | File (name after the timestamp) | Content | 129 impact |
|---|---|---|---|
| M1 | `tks_schema` | Tables `match_timekeeper_queue` (match, position, invitee, added_by, status, request id, timestamps), `match_timekeeper_find_state` (extension used, swap used by and when, find decision deadline), `challenge_timekeeper_picks` (pre-pick, keyed by challenge), `match_weight_flags` (flagger, subject, status, opened, answered, decide-by, weight before and after), `match_weight_trace` (athlete, match weight, profile weight, delta, at); columns `match_timekeeper_requests.opened_at`, `match_timekeeper_presence.camera_ready`, `.camera_ready_since`, `.backgrounded_at`; CHECK additions: `cancel_reason` gains `weight_dispute`, history `left_reason` gains `swapped`, `seat_failed`, `away_prestart`, new notification kinds; RLS forced, server-only except what section 4.7 exposes; realtime publication for the queue table only | none (new objects) |
| M2 | `tks_windows_caps` | `_tk_window` gains keys and `tk_request_lapse` becomes 60 s; `timekeeper_v2` capability in the stamp and snapshot path | `_tk_window`, `_stamp_*`, `_request_has_cap` are pinned: `CONFIG` edit in the generator plus regeneration, reviewed by hand |
| M3 | `tks_faceoff` | `_tk_start_blockers`, `mark_match_ready`, `_tk_reweigh_for_match`, weight trace write, weight flag RPCs, `_tk_check_opponent_weight` refuses in timekeeper mode with a typed hint | new signatures only |
| M4 | `tks_queue` | the v2 gate on accept (`update_required`), queue RPCs, pre-pick copy at match creation (AFTER INSERT trigger with its own function, so the pinned snapshot trigger is untouched), `respond_timekeeper_request`, `_tk_lapse_request` with advance, standby, swap, extension, `_tk_seat_timekeeper` and `_tk_unseat_before_start` (keep readies), `_tk_invitee_refusal` | new signatures |
| M5 | `tks_presence` | `touch_match_timekeeper(uuid, boolean DEFAULT NULL, boolean DEFAULT false)` replacing the one-argument form (an old call with only `p_match_id` still resolves by named argument; pgTAP asserts it), seat state derivation, away and can't-film rules, uey.47 fix | signature change |
| M6 | `tks_pause` | New RPC `pause_match_at`; `_tk_resume_match` unchanged; `end_match_clock` interplay | new signature; `pause_match(uuid)` dispatch untouched |
| M7 | `tks_search_candidates` | `search_timekeeper_candidates`, `get_timekeeper_candidates` with RECENT and relation fields and without `current_elo`, throttle table | new signature |
| M8 | `tks_result_windows` | Edit guard proof (first-record anchor), uey.37 lock order, uey.40 items 2 and 3. With the default 24 hour window no dispute or confirm function changes. `auto_confirm_locked_results` is never modified | none with the default; see 4.10 for the 30 minute override |
| M9 | `tks_sweeps_state` | `_tk_due_step`, `_tk_tick_match` with the new steps, client-callable `tick_timekeeper_match(uuid)`, `get_timekeeper_match_state` and `get_my_timekeeping_match` final shapes, `_tk_cancel` reasons and notifications, the push builders in `supabase/functions/push/social-payload.ts` with their Deno tests (owned by BE-A; BE-B sends its kinds and copy by request) | 128 pins the textual shape of the tick loop: keep the loop, change only the per-match functions |
| M10 | `tks_flag_retire` | `timekeeper_weight_check` set false; comment marks it retired. The reader function stays (it is pinned and harmless) | none |
| M11 | `tks_reel_credit` (Phase 4) | See section 6 | `get_highlight_render_context`, `get_highlight_detail` redefined |

Order of work: M1 and M2 first by one implementer (the skeleton, including the agreed final key list of `get_timekeeper_match_state` as a stub). Then two implementers in parallel worktrees: BE-A owns M3, M6, M8; BE-B owns M4, M5, M7. M9 is the integration migration written last by BE-A with BE-B's step functions, because both tracks add sweep steps and state keys. Files are numbered so they apply in the table's order regardless of who finished first.

### 4.2 Readiness and weights (M3)

- `_tk_start_blockers` (`BE 20261021100100:804-882`) keeps `timekeeper_required`, `athletes_not_ready`, `timekeeper_not_recording`; drops the athlete check rules and the whole timekeeper check block; `weight_flagged` now means "an open row in `match_weight_flags`".
- `mark_match_ready(uuid, boolean)` keeps its signature so no old caller breaks; the boolean is ignored; refusals stay typed (`weight_flagged` while the caller is the subject of an open flag and has not answered).
- `_tk_reweigh_for_match` (`BE 20261021100300:647-748`) already writes the challenge weight and deletes both ready rows. Changes: record `weight_changed_by` and `weight_changed_at` (for the UPDATED tag and the timekeeper's "UPDATED WEIGHT" line), write the trace row, stop writing check rows, and return a typed `match_started` refusal after Start so the client can show the MI-7 line. "Save and ready" is the client calling re-weigh then ready; the second call is safe because the first cleared both readies.
- Weight trace: `match_weight_trace` is written at match creation and at each re-weigh. The state returns, to the opponent only, `under_profile_lbs` when the match weight is more than 5.0 lbs under the profile weight. The 5.0 lbs second tap is client-side.

### 4.3 Weight flag (M3)

New RPCs: `flag_opponent_weight(match)`, `answer_weight_flag(match, new_weight or null)`, `decide_weight_flag(match, 'continue' | 'cancel')`. One open flag per match; one flag per athlete (primary key match plus flagger); the second athlete's flag is refused `flag_in_progress` until the first closes. Opening a flag clears the subject's ready only. Answering writes the weight (through the same body as a re-weigh, without clearing the flagger's ready) and, as the designer assumed, marks the subject ready; that side effect is one clearly named statement so the late owner confirmation is a one-line change. The decide-by time is answer time plus `tk_flag_decision` (2:00); the tick continues the match when it passes. Cancel is refused before an answer exists. `_tk_cancel` gains `weight_dispute`, with notifications that name nobody to the timekeeper. Sweep step 3 (face-off timeout) cancels with `weight_dispute` when a flag is open.

### 4.4 Queue (M4)

- The shipped invariant stays: `uq_match_timekeeper_requests_one_pending` and the `request_already_open` path (`BE 20261021100200:437-521`).
- `add_timekeeper_to_queue(match, invitee)` enforces eligibility through `_tk_invitee_refusal`, the cap of 3 live entries (queued, asking, standby, seated) and at most 2 live entries per adding athlete; it appends; if nothing is being asked and nobody is seated it asks at once. `remove_from_timekeeper_queue` for one's own queued entries.
- Advance is one internal function used by decline, lapse, seat failure, swap and "Not now": it marks the current entry, takes the next queued entry that still passes `_tk_invitee_refusal`, and creates the ask with `expires_at = LEAST(now() + 60 s, find deadline)` (this is uey.40 item 1).
- Seat: on accept, the next queued entry becomes `standby` and gets a `timekeeper_standby` notification; it is released (`timekeeper_standby_released`) when the seat first reports READY or after 60 s.
- Seat failure before Start: Leave, the away limit, or camera not ready for longer than `tk_seat_camera_limit` (planned 60 s after seating; the boards do not give a number, see section 12). The history row closes with the matching reason, readies are kept, and advance runs; with an empty queue the match returns to the finder with a fresh deadline and the shipped TK-D1 line.
- Swap: `swap_match_timekeeper(match)` once per match before Start, same mechanics with `left_reason = 'swapped'` and a `timekeeper_released` notification that carries no name and no reason.
- Extension: when the find deadline passes with nobody seated, the match enters a decision state for `tk_find_decision` (planned 60 s; the boards do not say what happens if nobody taps) instead of cancelling. `extend_timekeeper_search(match)` adds 5:00 once. The second expiry, an explicit cancel, or the decision time passing cancels as `no_timekeeper`.
- Pre-pick: `set_challenge_timekeeper_picks(challenge, ids)` by the challenger while the challenge is pending, at most 2. An AFTER INSERT trigger on `matches` copies them into the queue for a timekeeper-mode match and asks the first. Picks for a challenge that never becomes a timekeeper match are ignored.
- Capability gate on accept: `respond_timekeeper_request` refuses an accept with a typed `update_required` when `_request_has_cap('timekeeper_v2')` is false for the accepting request, and the queue advances as for a decline. The old bundle shows its generic error, which is acceptable; the `update_required` string is in the deck for new bundles.
- `respond_timekeeper_request` keeps its consent and block rechecks (`BE 20261021100200:641-661`); `mark_timekeeper_request_opened(request)` stamps `opened_at` once.

### 4.5 Sub-minute timing (M9)

`tick_timekeeper_match(match)` is a client-callable, idempotent RPC for the three parties. It runs the same `_tk_due_step` and `_tk_tick_match` pair the cron runs, for one match, with SKIP LOCKED. Clients call it when a deadline they can see in the state has passed (ask lapse, away limit, standby end, flag decision, find decision). The cron stays as the backstop, so a rule fires at most about a minute late if every phone is gone. It is rate limited per caller. pgTAP proves that calling it early changes nothing and that calling it twice changes nothing more.

### 4.6 Presence, seat and the away rule (M5)

- `touch_match_timekeeper(p_match_id, p_camera_ready, p_backgrounded)`: upserts `seen_at`, stores `camera_ready` and since when; `p_backgrounded = true` is the one beat the app sends as it goes to the background and stamps `backgrounded_at`; a normal beat clears it. The upsert is gated on a pending or in-progress match (uey.47).
- Seat for the athletes: READY is a fresh beat (within 23 s) with `camera_ready`; NOT READY is a fresh beat without it; AWAY is a stale beat or a `backgrounded_at`. The state also returns `away_since`, `seat_fail_at` and `cant_film_since` so every phone shows the same countdown. The presence table stays unpublished (PM13): the athletes read the seat through the state poll.
- Before Start: AWAY for 30 s (backgrounded or silent) is a seat failure (designer assumption).
- After Start (the default, reconciling D-17 with A4; see section 12, question 2): a backgrounded app is a no contest 30 s after `backgrounded_at` (`timekeeper_left`); a lost connection with no background beat keeps the shipped 60 s plus 10 minute offline rule (`timekeeper_offline`) and the shipped offline banner. If the owner wants 30 s for silence as well, it is one window constant.

### 4.7 Reads

`get_timekeeper_match_state` final keys are agreed in M1 and frozen for mobile: `ready`, `weights` (never returned to the timekeeper), `weight_updates`, `under_profile_lbs`, `queue` (rows with status, relation fields, `opened_at`, `expires_at`), `seat` (state, `away_since`, `seat_fail_at`, `cant_film_since`), `standby`, `swap_available`, `find` (deadline, extension used, decision deadline), `flag` (status, flagger, subject, decide-by, before, after, `my_flag_used`), `timeout_at`, `edit_open`, `edit_closes_at`, `dispute_closes_at`, `start_blockers`. Old keys that old tests pin (115 section 4, 125 sections 2 and 5) are removed or kept deliberately and the tests rewritten. `get_timekeeper_request` gains the asker, match length and consent-version hint; a small read gives the standby person their banner.

### 4.8 Pause (M6)

`pause_match_at(p_match_id uuid, p_tapped_at timestamptz)`: timekeeper only, live match only. The server accepts when `now() - p_tapped_at` is between 0 and 3 s and the tap is before computed full time, and sets `paused_at = p_tapped_at`; a later arrival is refused `pause_too_late`; an ended match or a tap at or after full time is refused `match_not_live`. A future timestamp is clamped to `now()`. The plain `pause_match` stays for old callers. Sweep step 4 (auto-end) already requires `paused_at IS NULL`; the race with auto-end is ordered by the match row lock and covered by a two-connection test. This depends on the client's server clock offset (section 5, slice C).

### 4.9 Search and candidates (M7)

`search_timekeeper_candidates(p_match_id, p_query)`: competitor only, query trimmed, at least 3 characters, substring match on `display_name`, at most 20 rows, filtered through `_tk_invitee_refusal` except that busy people are returned with a `busy_as` reason for a disabled row, with `distance_band` or null (NOT NEARBY) and the same relation fields as the candidates. Throttle: an attempts table plus a per-athlete advisory lock, the pattern of `_invite_code_throttle` (`BE 20261001100100_invites_rpcs.sql:694-712`), planned at 10 searches per 30 s. A `pg_trgm` index is added only if the extension is available on the hosted project (UNVERIFIED); without it the query is still correct at the current member count. `get_timekeeper_candidates` adds a RECENT section from `match_timekeeper_history` joined to each athlete's matches, relation fields (`timed_for_challenger`, `timed_for_opponent`, `friend_of`, `same_gym`, `picked_by`) and drops `current_elo`.

### 4.10 Result windows (M8)

- Edit: `_tk_edit_guard` anchors on `matches.completed_at` plus 30 minutes (`BE 20261021100500:591-595`). pgTAP must prove `completed_at` does not move on an edit, so the window never restarts (D-10).
- Dispute and silent confirm, default (24 hours, question 1): nothing changes on the server. `dispute_match_result`, `auto_confirm_locked_results`, `match_result_lock_seconds()` and the `dispute_locks_at` value in `get_match_details` stay as shipped, and the confirm-by-both closure in the edit guard is harmless because nobody confirms by hand inside 30 minutes. The copy changes instead: the deck says the result is open to dispute until the real lock time (24 hours after the record) and the seated card says "Either of you can dispute for 24 hours."; the PM records the deviation from the boards as PM-TKS-1 and the boards are redrawn at the next design pass. The 24 hour window is anchored on `completed_at`, so an edit inside the first 30 minutes leaves the athletes at least 23.5 hours; D-10's "restart" is therefore not built with this default, and both athletes are still told about the edit.
- If the owner overrides to 30 minutes: one dispatch block in `dispute_match_result` sends a timekeeper match to `_tk_dispute_match_result`, whose window is `GREATEST(completed_at, result_edited_at) + tk_dispute_window` (a 129 `CONFIG` edit). `auto_confirm_locked_results` is still not touched: `_tk_auto_confirm` in the timekeeper tick inserts `auto_confirmed` rows for both competitors when the timekeeper window closes, after which the cron's "competitor without a confirmation" predicate is false for that match; pgTAP 076 to 078 stay unmodified and a new assertion proves the cron never double-inserts. Timekeeper-mode mobile surfaces then read `dispute_closes_at` from the timekeeper state and never `dispute_locks_at`, which keeps its hard-coded 24 hours for flag OFF.
- `confirm_match_result` stays callable and harmless in both cases.

### 4.11 pgTAP plan

Rewrite: 116 (queue), 118 (ready, re-weigh, flag), 119 (blockers), 120 (pause), 121 (record, silent confirm, dispute window), 122 (edit anchoring), 123 (every tick step, including the client tick), 124 (every no-contest reason including `weight_dispute`), 125 (state shape per role), 127 (flag flip with every new step), 128 (lock order including the new RPCs and the uey.37 fix), 129 (regenerated and reviewed), 114 (capability v2), 115 (seat, cancel reasons). Unchanged and must stay green untouched: 126, 155, 083, 084, 061, 066, 076 to 078, 117, 160. New files from 165: queue concurrency, search and throttle, weight trace, pause-at, flag limits, race ordering. Each rule in section 3.1 has at least one positive and one refusal assertion. The reviewer runs mutation probes: break one rule in a scratch copy of the function and confirm a named test fails. Deno tests cover the new push kinds in `supabase/functions/push/social-payload.ts`.

## 5. Mobile work packages (jits_web)

Integration worktree `/Users/msponagle/code/EloRated/jits_web-tks-build`, branch `tks/integration`, cut from `origin/development` 40047bda with `design/tk-simplified` merged in so the boards travel with the code. Never work in the main `jits_web` checkout (another agent commits and pushes from it; its Metro on 8081 is not the build under test; use 8082).

**Worktree base gotcha.** Agent worktrees made with `isolation: "worktree"` have come up on a stale `main` without `node_modules`. Every slice brief therefore starts with: `git merge-base --is-ancestor <foundation sha> HEAD` must succeed and `git log -1` must show the expected parent, otherwise stop and report. The orchestrator cuts slice worktrees by hand (`git worktree add ../jits_web-tks-<slice> -b tks/<slice> <foundation sha>`) runs `npm ci` in each, and exports `CANVAS_DRIFT_DRY_RUN=1` in each worktree's environment (P13) so the post-commit hook cannot write beads. In Phase 6 the orchestrator runs `drift.mjs` once from the main checkout to tag the integration commits on the canvas-drift bead.

**CLAUDE.md overrides.** The kickoff mandate overrides two instructions in the jits_web `CLAUDE.md`, and every implementer brief repeats this: the Session Completion section (no `git pull --rebase`, no `git push`, no `bd dolt push`; work is complete when it is committed locally and reported) and the `npm run db:types` instruction (use the redirect below).

**Types.** Never `npm run db:types`: the script is hard-wired to `../jr_be` and writes into `../jits_web` (`JW package.json`, script `db:types`). Run `supabase gen types typescript --local` from the jr_be build worktree and redirect into the build worktree's `packages/shared/src/types/database.ts`.

### 5.1 Foundation (lands first, one implementer, then frozen)

Owns and delivers:
- `packages/shared/src/api/timekeeper.ts` (all timekeeper wrappers live here, not in `queries.ts` or `mutations.ts`), its tests, `errors.ts` (new codes), generated types, the capability header value.
- The copy deck: `l:timekeeper-copy.ts` and `__tests__/lib/match-flow/timekeeper-copy.test.ts`. Today 109 ids are pinned word for word and the key set must equal the test's own table. Foundation lands every new and changed string for all slices from the boards and removes retired ids. It does not edit `tools/match-loop/**`: updating the 26 copy ids the harness consumes is H's first task in Phase 2, sequenced directly after the Foundation commit, and `match-loop:test` is expected red only between those two commits. Slices only read ids. After Foundation is frozen, the copy deck has a named Phase 3 owner: the copy transcription agent, serialized through the orchestrator, with one merge window per night for requested strings.
- `COPY-DECK.json` in this design folder (frame id to strings with placeholders and sample values) and the conformance tests of section 7.6.
- The plate: split `c:faceoff/faceoff-top.tsx` (489 lines, imported by the crew step, countdown, both face-offs and the wizard) into `VsPlate` (big and compact, with a footer slot for the seat and readiness per athlete; the name truncates first), a top bar module (`FaceoffTopBar`, `LeaveButton`, `useLeaveOnBack`) and what remains for slice B. `c:crew/timekeep-matchup.tsx` folds into the plate.
- The own-weight edit sheet's frozen props in a separate props file owned by Foundation, plus a stub component export, so slice A can mount it from the finder card whichever of A and B merges first; slice B fills the body.
- One countdown chip family on the server-clock helper (`c:crew/deadline-chip.tsx` and `c:faceoff/timeout-chip.tsx` use different clocks today).
- Mode plumbing: `l:match-roles.ts` (drop the weight-verdict caps and its own `tk_weight_check_required` read; the guard list in `timekeeper-mode-guard.test.ts:71` keeps its one exception, `l:use-merged-ready.ts`, until slice B removes that file's last read and the exception in the same commit), `l:step-router.ts` and `l:step-seams.ts` (athletes go from result to verdict in timekeeper mode; the confirm step stays for flag OFF), `l:use-timekeeper-state.ts` (new state shape, the client tick call), `l:use-faceoff-leave.ts`, `l:timekeeper-actions.ts`, `c:match-step-renderer.tsx` and `c:match-flow-wizard.tsx` with each step component's props frozen.
- Guard tests and the golden: `color-semantics-guard` rows, `one-button-guard`, `typography-guard`, `renderer-golden` (must not change), `match-route-move`.
- CHANGELOG `## [Unreleased]` skeleton.

### 5.2 Slices (parallel after Foundation, one worktree each)

| Slice | Boards | Owns (existing files; new files live beside them) | Consumes |
|---|---|---|---|
| A Find and ask | P-TKS-01, P-TKS-02 | `c:crew/*` except the chip, attention line and seconds helper; `l:use-crew-leave.ts`, `l:timekeep-sheet-store.ts`, `l:use-incoming-timekeeper-requests.ts`, `l:use-timekeeper-enabled.ts`; `app/(app)/match/[matchId]/timekeep.tsx`; the timekeeper regions of `lib/arena/arena-bootstrap.tsx` (384-407, 588-594) and `lib/notifications/handlers.ts`; `lib/arena/use-arena-timekeeper.ts`, `lib/arena/challenge-api.ts`, `components/arena/challenge-prompt-sheet.tsx` (drop `ELO {n}` at 533-538, the pre-pick line); the pre-pick list on the Arena sent state; the Home tab screen file (`app/(app)/(tabs)/(home)/index.tsx`) and `components/dashboard/home-resume-cards.tsx` with the standby and reopen banners, where slice D's resume card stays mounted through a one-line request recorded in `SLICE-A.md`; the post-accept camera and microphone step | `VsPlate`, chips, copy ids, queue and search wrappers |
| B Athlete face-off and flag | P-TKS-03, P-TKS-04 | `c:faceoff/faceoff-body.tsx`, `faceoff-context.tsx`, `faceoff-weight-check.tsx`, `merged-ready.tsx`, `timekeeper-row.tsx` (retired into the seat footer); `l:use-faceoff.ts`, `use-merged-ready.ts`, `use-weight-check-actions.ts`, `weight-check-view.ts`, `use-match-weights.ts`, `use-wizard-weights.ts`, `recording-intent.ts`, `recording-optin.ts`; the body of the own-weight edit sheet (Foundation ships its props and stub) | plate with seat, state |
| C Timekeeper face-off and live | P-TKS-05, P-TKS-06 | `c:faceoff/faceoff-timekeeper.tsx`, `faceoff-athlete-row.tsx`, `timekeeper-consent-gate.tsx`; `c:countdown/**`, `c:live/**`, `c:steps/live-step.tsx`, `c:camera-overlay.tsx`; `l:use-timekeeper-start.ts`, `use-timekeeper-presence.ts`, `use-live-controls.ts`, `use-pause-resync.ts`, `use-live-receive-policy.ts`, `use-live-auto-end.ts`, `live-view-state.ts`, `use-timekeeper-live-leave.ts`; the server clock offset for the live clock, opt-in so flag OFF keeps the device clock (`packages/shared/src/hooks/use-session-match-timer.ts`) | plate, chips, Leave actions |
| D Result and verdicts | P-TKS-07 | `c:steps/result-step.tsx`, `result-form.tsx`, `result-waiting.tsx`, `result-edit-entry.tsx`, `timekeeper-done.tsx`, `confirm-step.tsx`, `dispute-form.tsx`; `c:verdict/*` except the angle rows; `l:use-record-result.ts`, `use-result-form.ts`, `use-confirm-result.ts`, `use-result-edit-notice.ts`, `use-dispute-*.ts`; `components/ui/elo-system/play-once.ts` (payoff keyed to first view, in timekeeper mode only, behind the role cap, with a Jest case proving the flag-OFF freshness rule is unchanged; today it is "confirmed in this run or completed within 5 minutes", `play-once.ts:93-111`, used at `c:verdict/verdict-step.tsx:134`); `components/dashboard/timekeeping-resume-card.tsx` (mounted by slice A's files); the timekeeper chip in `components/layout/header-status-chip.tsx`; `components/admin/timekeeper-record-form.tsx` as a consumer | one slot for E's share block |
| E Reel and share | P-TKS-08 (frames 6 and 7 held by default) | `components/highlight-viewer/**`, `lib/highlight-share/**`, `packages/shared/src/utils/highlight-caption.ts`, `packages/shared/src/api/highlight-share.ts`, `c:match-upload-line.tsx`, `c:upload-progress-banner.tsx`, `lib/video/upload-copy.ts`, `lib/video/use-film-status.ts`, the TIMEKEEPING settings rows | nothing from A to D; starts after M11 exists |
| N Native spike agent | native track | `lib/video/upload-capabilities.ts`, `lib/video/video-upload-manager.ts`, the new audio cue module; merged only after G4 | slice C's cue call sites by request |
| H Harness | all | `tools/match-loop/**` only. It pins source text in about 20 app files and seven "slice marker" files whose deletion makes scenarios fail (`tools/match-loop/scenarios/timekeeper/integration.ts:49-57`), so one owner updates labels, markers and scenarios as slices report changes. Every merge of `tools/match-loop/**` is reviewed by a slice reviewer who is not H (section 7.5) | every slice's change report |

Rules for all slices: no file has two owners; a needed change in another owner's file is a written request to that owner or to the orchestrator; no new native dependency; copy only by deck id; every press goes busy at once and is bounded by `SEND_CEILING_MS`; nothing appears or disappears above a primary button (the shipped mis-tap lesson); each slice ends with typecheck, its Jest suites, the full mobile suite, and a change report for H (labels, testIDs, files added or removed, copy ids).

Screens that depend on native work ship as drawn for today's binary: the done screen says KEEP ELO RATED OPEN, and the speaker toggle and beeps are built behind a capability check that is false until the audio spike passes.

## 6. Reel credit and native items

| Item | What changes | Ships as |
|---|---|---|
| Endcard "Filmed by @handle" | M11 adds an additive `filmed_by` key to `get_highlight_render_context` (latest body `BE 20261014200000_highlight_render_submission_name.sql:37-88`), non-null only when the match has a timekeeper with a valid handle who has not opted out; worker `overlay.js` and `compose.js:429-440` overlay one line on the outro only when set, so uncredited reels keep today's path; worker tests extended (`highlights-ffmpeg.test.mjs`, `highlights-render.test.mjs`, `highlights-contract.test.mjs`) | Backend migration, then a worker image for `video-highlights` only |
| Caption line | The same key in the `caption` object of `get_highlight_detail`; `buildHighlightCaption` adds "Filmed by @x" before the hashtags inside the 400 character cap | Migration, then OTA |
| Opt-out and first-look switches | `athletes.timekeeper_credit_opt_out` (owner-writable column, like `instagram_handle`) and `notification_preferences.enable_timekeeper_first_look`; TIMEKEEPING settings rows | Migration, then OTA |
| Winner push copy and share bar | `push` builder by outcome ("Your reel is ready" / "Your win over {short name} is ready. Watch it."); the handler already routes `highlight_ready` to `/highlight/<id>?source=push` (`lib/notifications/handlers.ts:234-236`); the bar shows on arrival from the push, and the rail Share is hidden while it shows | Edge function, then OTA |
| One-time Instagram sheet | New sheet before the share sheet when the handle is empty; "asked once" stored on the device unless the owner wants it server-side | OTA |
| Timekeeper first look (frame 6) and private loser reel (frame 7) | Need a read path for a non-owner and a per-reel share rule. Two routes: stack on the unmerged spec 025 branches after a rebase (63 and 31 commits behind), or build a narrow timekeeper-scoped read plus an outcome check in `prepare_highlight_share`. The first-look push must take the timekeeper's one slot in the push ledger | HELD by default (section 12, question 3); the rest of P-TKS-08 ships. The uncovered frames are listed in the release packet |
| Audible cues | Spike on the physical iPhone with the current 1.0 binary: expo-av with a play-and-record mixing mode set before the camera mounts and after recording starts, and an expo-video audio player as a second candidate; ringer on and silent; speaker and AirPods. Pass means the recording is complete and continuous, the beeps are audible at 3 m, present in the file, on time within 100 ms, and haptics still fire | Default: yes to audible cues, and expo-av stays in the binary if the spike passes (jits-n2im.31 is then amended). OTA if a candidate passes; otherwise a TestFlight change (`expo-audio` or a small session module) prepared but not built. UNVERIFIED either way until the spike |
| Background upload | Spike: iOS background single PUT through `expo-file-system/legacy` `createUploadTask`, 500 MB, screen locked 10 minutes, on the 1.0 binary. Then port the 2026-10-04 spike branch ideas onto today's `lib/video/video-upload-manager.ts`, flip `isBackgroundUploadSupported()` to a real capability check plus a server kill switch | iOS OTA if the spike passes; Android and a re-attachable session need a build |

Deploy order for the reel work, for later: migration by hand, `push` function, worker image, types, OTA.

## 7. Verification strategy

### 7.1 Static gates (every merge into an integration branch)
jits_web: `npm run typecheck`, `npm run test` (mobile Jest, shared vitest, web), `npm run match-loop:typecheck`, `npm run match-loop:test`. There is no lint script in the root or mobile package, so lint means the guard suites (color, typography, one-button, modal chrome, motion, legacy shadcn, mode guard); if the PM finds an ESLint config that works it is added, otherwise it is recorded as absent. Before the final gate also `cd apps/mobile && npx expo export --platform ios --no-bytecode`. Test counts may only go up; the baseline is P10. Commits run the husky hook in the foreground; never `--no-verify`.
jr_be: `supabase test db` on an exclusive stack, `node scripts/timekeeper/body-diff-fixture.mjs --check --refs`, `deno test` for the push function, `cd workers/video-slicer && npm test` for the render change.

### 7.2 Unit and component tests
Each slice rewrites the suites named in section 3.2 and adds a state-table test per board: one test per frame that renders the frame's state from a fixture and asserts its strings by deck id. Pure rule modules (queue row state, seat state, status line, flag card, record button label, done screen variant) get exhaustive table tests. Reviewers run mutation probes on at least three rules per slice.

### 7.3 pgTAP
Section 4.11. The reviewer checks one assertion per row of section 3.1 by name.

### 7.4 API-path smoke
TS-00 drives every new RPC through PostgREST as real users with bots, because pgTAP runs as `postgres` and cannot see safeupdate failures.

### 7.5 Harness rewrite (three roles, then three phones)
Stage 1, role rotation: the harness learns `--sim-role challenger | challenged | timekeeper`, with the other two roles played by bots (`bot/timekeeper.ts`, `bot/match-side.ts` extended for the queue, flag, swap and pause-at). Every scenario that has UI on a role runs once per role.
Stage 2, three simulators: a UDID list in `local.config.json`, three dev builds signed in as Blue, Red and Green, one Metro on 8082, and a `--three-sims` mode in which all three actors are real UIs and the oracles assert the database and each screen within 2 s of the action elsewhere.
The simulator has no camera. Phase 0 spikes whether a simulator can be the timekeeper: camera permission granted through `simctl privacy`, plus a dev-only hook (the pattern of `lib/arena/dev-go-live-hooks.ts`, inert in production builds) that reports the preview as mounted and skips `recordAsync`. If that fails, timekeeper screens are covered by component tests, screenshots through the same dev hook, and the human script, and the gate says so plainly. The hook fakes `camera_ready` and the recording intent, so a guard test proves it is inert in a release bundle (X-08), and every matrix row that depends on it is marked "simulated camera" so the human script covers the real camera path.

Independence of the harness. H writes the scenarios, bots and oracles that decide gate items 4 and 5, so H does not grade itself: one slice reviewer who is not H reviews every merge of `tools/match-loop/**`, checking in particular that no oracle reads back its own bot's write. At G5 the suite must also fail when it should. Negative controls: for at least six rules (queue lapse advance, seat failure keeps readies, away 30 s no contest, pause refused after time up, flag 2:00 continue, the D-10 edit window) a scratch build or a test-only server setting breaks the rule, and the named scenario must go red; the runs are kept in the evidence folder. The verifier reruns two negative controls itself.

Scenario set (replaces T0 to T18; flag-OFF tiers are untouched):

| Id | Covers |
|---|---|
| TS-00 | Bot-only protocol of every RPC through the API |
| TS-01 | Happy path with a pre-pick, per role and on three simulators; 14 interactions counted by the harness |
| TS-02, TS-03 | Decline then auto-advance; lapse then auto-advance; refill of a freed place |
| TS-04 | Standby, release on READY, Not now |
| TS-05 | Seat failure for each cause; readies survive |
| TS-06 | Own-weight edit at the finder and at the face-off; big-change tap; D-12 on the other phone; trace tag |
| TS-07 | Swap once; second swap refused; released toast |
| TS-08 | Nobody here, search with NOT NEARBY, +5:00 once, second expiry cancels |
| TS-09 | Seat NOT READY, READY, AWAY, the countdown, can't film after 20 s |
| TS-10 | After Start: backgrounded 30 s is a no contest; lost connection follows the offline rule; with every phone backgrounded the cron backstop fires within about a minute |
| TS-11 | Pause: synced, syncing, not synced with rollback, refused after time up. The failure is produced by a dev-only request interceptor that drops or delays `pause_match_at` for one actor (inert in release, X-08); cutting the simulator's network would also cut the bots and the local stack, because simulators share the host network |
| TS-12, TS-13 | Flag: re-weigh then continue; kept weight; 2:00 timeout; cancel; hold at the face-off timeout; second athlete's flag |
| TS-14 | Result: named Record button, time up preselects Draw, verdicts for winner, loser, draw and DEFENDED, first-view payoff after a relaunch, dispute inside the window; dispute outside the window is tested by backdating `completed_at` as the service role in a fixture, and if the harness cannot do that cleanly the outside-window case lives in pgTAP 121 only |
| TS-15 | An edit inside 30 minutes is accepted, `completed_at` does not move, and both athletes are told; an edit after 30 minutes is refused. Under the 30 minute dispute override only, the dispute window restarts from the edit |
| TS-16 | Races, each 20 times: Start against flag, Start against edit, Start against athlete Leave, record against the no-contest tick, accept against lapse, two adds against the cap |
| TS-17 | Flag off mid-match at four points (finder, face-off, live, result owed): the match finishes under timekeeper rules; the Arena copy and the next match are two-athlete |
| TS-18 | Capability mix: a v1 client and a v2 client get a two-athlete match with the flag on; a v1 bot as the asked person is refused `update_required` and the next name is asked |
| TS-T1 | Simulator as the asked person and timekeeper: sheet, consent variants, standby, Home banner, face-off, live, result, done (needs the spike) |
| Flag OFF | `--tier core` (7), `--tier extended` (20), `--tier core --tk-flag-on`, all with no reruns |

Flaky-test policy: a scenario that fails is rerun at most twice, on an exclusive stack; a pass after a fail is recorded as flaky with the trace and counts as red at the final gate unless the owner waives it in writing. An explanation from the team is not a waiver. pgTAP and simulator gates never run at the same time.

### 7.6 Copy conformance
`COPY-DECK.json` is generated from the boards and curated by the PM: every frame's strings with placeholders and the board's sample values (M. Reyes 172.5, D. Okafor 171.4, J. Cruz, 7:42 PM, and so on). The deck also carries a `deviations` list, one entry per PM or owner ruling, each with the board string, its replacement and the ruling id (the first is PM-TKS-1, the 24 hour dispute wording of section 4.10). Two automated checks: (1) a Jest test renders each deck entry through the app's copy functions with the sample values and compares literally, using the replacement for every listed deviation; (2) a script walks the on-phone text of the nine board HTML files and fails for any string that is neither in the deck, nor the board side of a listed deviation, nor in a reviewed ignore list (media stand-ins such as "Camera"). Check 2 depends on the phone frames being separable in the markup, which is UNVERIFIED; every frame also carries a `copy:` line that can serve as the source if not (the lines on boards 04 to 08 use a different separator from boards 01 to 03, so the parser needs both forms).

### 7.7 Visual conformance
For every frame, the harness puts a simulator into the frame's state (fixtures and bots) and saves a screenshot with `tools/match-loop/sim/capture-screens.ts`. A reviewer agent with vision compares each screenshot with the matching crop of the board renders (copied in Phase 0 from this folder's git-ignored `_scratch/P-TKS-*.png` into the evidence folder) against a checklist: element order, one red primary, tags and their colours, copy, the seat inside the plate, the flag link distance. Listed deviations are expected differences and are checked against their replacements. It is a judged comparison, not a pixel diff, because the boards are 390 px mock-ups and the app runs at a 14 px rem. Output: a table of frame, verdict, differences; any "different" is fixed or waived by the owner.

### 7.8 Human script (prepared, not run by agents)
A three-phone script for the owner: the happy path, one decline, one flag, one pause with airplane mode, timekeeper backgrounding before and after Start, every frame that the automated runs covered only with a simulated camera or not at all (listed by name), a mis-tapped winner caught on the Record button, the upload with the app kept open, and the flag-OFF two-phone script (jits-o47s.18). Run on the local stack over the LAN with the device build recipe in `tk-scratch-backup/` (Release configuration, API-key signing, generic destination).

### 7.9 The pre-human gate
All of the following on the integration branches, on an exclusive stack, in one session, with no reruns hidden:
1. Static gates of 7.1 green in both repos; counts at or above the baseline; `expo export` succeeds.
2. pgTAP fully green except the named pre-existing failures; 129 `--check --refs` clean and its regeneration diff reviewed; mutation probes recorded.
3. Flag OFF: `renderer-golden` unchanged, core, extended and `core --tk-flag-on` green, pgTAP 126, 155, 083, 084, 061, 066 green and unmodified.
4. Flag off mid-match: pgTAP 127 and TS-17 green.
5. Timekeeper flow: TS-00 to TS-18 green per role, and the three-simulator run of TS-01, TS-06, TS-11, TS-12 and TS-14 green. If the three-simulator stage or the simulator-as-timekeeper spike failed, this item is a FAIL that only an explicit owner waiver line can clear, with the uncovered frames listed in the human script. The scenario negative controls all went red as required.
6. Copy deck checks green; visual table has no unexplained difference.
7. Acceptance matrix: every row links to a passing test id.
8. No open review finding of blocker or major severity; minors filed as beads.
9. Evidence folder `/Users/msponagle/code/EloRated/tks-evidence/<date>/` with logs, screenshots, the matrix and the commit list.

**Sign-off.** One verifier agent, on the strongest model, started with a fresh context, that wrote and reviewed nothing in the build. It reruns the gate commands itself, reruns two scenario negative controls, samples ten matrix rows end to end, reads both integration diffs for flag-OFF changes, and writes `VERIFIER-REPORT.md` with PASS or FAIL per item. Only a full PASS, or a FAIL list the owner has waived line by line, ends the session as "ready for the owner".

## 8. Team, models and coordination

The owner asked for explicit models and effort per role; the kickoff prompt repeats this table so the orchestrator may set them.

| Role | Count | Model | Effort | Why |
|---|---|---|---|---|
| Orchestrator (the main session) | 1 | Fable 5.2 (`claude-fable-5-2`) | xhigh | Holds the plan, merges, makes PM-level rulings, decides when to stop; mistakes here multiply |
| PM | 1 | Opus 5.5 | high | Acceptance matrix, copy deck, bead text, decision log; needs care, not deep code reasoning |
| Recon | up to 3 | Haiku 5.5 for single lookups, Sonnet 5.5 for multi-file questions | low to medium | Cheap, frequent, read-only |
| Backend skeleton and BE-A (ready, flag, pause, result windows, sweeps integration) | 1 | Fable 5.2 | xhigh | Concurrency, lock order and sweeps are the riskiest code in the build |
| BE-B (queue, presence, search) | 1 | Fable 5.2 | high | The queue is a state machine under concurrency; search is routine but shares the file |
| Backend reviewer | 1 | Fable 5.2 | xhigh | Adversarial review of locks, races and flag-OFF bodies by a different instance |
| pgTAP mutation prober | 1 | Opus 5.5 | high | Mechanical but must be thorough |
| Mobile Foundation | 1 | Opus 5.5 | xhigh | Touches every choke point; a wrong interface costs every slice |
| Slice A, B, D implementers | 3 | Opus 5.5 | high | Stateful UI against a frozen contract |
| Slice C implementer (live, pause sync, presence) | 1 | Fable 5.2 | high | Clock offset and optimistic pause with rollback |
| Slice E implementer | 1 | Sonnet 5.5 | high | Mostly additive UI and a caption line |
| Harness owner and test writer | 1 | Opus 5.5 | xhigh | The gate is only as good as the scenarios |
| Slice reviewers | 2 rolling, 3 in Phase 3 | Opus 5.5 (Fable 5.2 xhigh for slice C) | high | Independent of the implementer of the same code; one of them reviews every harness merge |
| Render worker implementer and reviewer | 1 + 1 | Opus 5.5 | high | ffmpeg pipeline with pixel-probe tests |
| Native spike agent | 1 | Opus 5.5 | high | Prepares the bundles and the measurement script; a human holds the phone |
| Copy transcription, CHANGELOG, board map, docs | 1 | Sonnet 5.5 | medium | Mechanical |
| Visual conformance reviewer | 1 | Opus 5.5 | high | Vision plus design rules |
| Final verifier | 1 | Fable 5.2 | max | Last line before a human; built nothing |

Agent tool `model` values: Fable 5.2 is `fable`, Opus 5.5 is `opus`, Sonnet 5.5 is `sonnet`, Haiku 5.5 is `haiku`. The orchestrator cannot set its own model: the owner starts the new chat on Fable 5.2 at xhigh effort before pasting the kickoff prompt. This table is approved as written (section 12, question 6). If cost must drop, BE-B may move to Opus 5.5 at high once the queue state machine has passed review; the reviewers do not move.

**Parallelism by phase.** Phase 0: PM plus up to 3 recon. Phase 1: 1 implementer, then 2 in parallel, 1 reviewer, 1 prober (peak 4). Phase 2: Foundation plus harness owner (2), 1 reviewer. Phase 3: 5 implementers (A, B, C, D, H) plus 3 reviewers (peak 8); the copy owner runs only in its merge window, between other agents, never as a ninth. Phase 4: E, render implementer, spike agent, 2 reviewers (peak 5). Phase 5: harness owner, visual reviewer, then the verifier alone. Never more than 8 agents at once.

**Coordination.**
- Vehicle: a resumable Workflow script per phase if the owner agrees at kickoff (earlier overnight runs were stopped by usage limits and resumed from cache); otherwise background agents. Never message an agent that a workflow is running.
- Handoff files in `/Users/msponagle/code/EloRated/tks-handoff/` (not `/private/tmp`, which lost earlier work): `DECISIONS.md` (PM rulings numbered PM-TKS-n), `CONTRACT.md` (the frozen state shape and step props), one `SLICE-<id>.md` per slice (brief, owned files, status, change report), `REVIEW-<id>-rN.md`, `STATUS.md` (the progress table).
- Beads: the PM drafts into `tks-handoff/` and nothing is written until the owner has answered question 15 (whether the auto-commit agent in the main checkout pushes `.beads` changes); then the orchestrator alone writes them in one batch, from the main checkouts, one new epic per repo with children per work package, cross-repo dependencies written in the description; after any bd write in jits_web run `git restore --staged .beads/issues.jsonl`; never `bd sync` or a Dolt push; verify with `bd list --status=open --json --limit 0` because `--graph` creation has duplicated trees before.
- Check-ins: each agent updates its slice file at start, at every blocker and at the end; the orchestrator reads them at each merge and at least every 45 minutes of wall time.
- Review loop: up to 3 rounds per slice; a slice still red after 3 rounds is HELD with a written reason and the rest continues.
- Merge order: backend M1 to M10 in file order; mobile Foundation, then H's baseline, then A, B, C, D in the order they turn green with the full static gate after each merge, then E, then N (the native spike agent's files, only after G4 and only for candidates that passed their spike), then H's final scenarios. The orchestrator commits by pathspec and is the only one who merges.
- Stop and ask the owner when: a precondition fails; a guard for flag OFF goes red and the fix would change a flag-OFF body or the golden; an owner assumption in section 12 turns out to change more than one function or one screen; a slice is HELD twice; anything needs a push, publish, deploy, shared-stack reset or a spend outside the plan; the usage limit is near; two agents disagree on the contract.

## 9. Phases, merge order and checkpoints

Sized for overnight runs of about 8 to 12 hours each. Each checkpoint is a written go or no-go in `STATUS.md`; G0, G1, G4 and G6 also wait for the owner if he asked for that at kickoff.

| Phase | Work | Exit checkpoint |
|---|---|---|
| 0 Setup (2 to 4 h) | Preconditions P1 to P12 plus P4b and P13; baselines; worktrees; PM writes the full acceptance matrix, `COPY-DECK.json`, `CONTRACT.md`, bead drafts; spikes: simulator as timekeeper, copy-deck extraction; owner answers the kickoff questions | G0: preconditions green or waived (P1 fixed before any backend work), contract reviewed by the backend and Foundation leads, bead drafts ready and filed once question 15 is answered |
| 1 Backend (night 1) | M1, M2; then BE-A and BE-B in parallel; M9 integration; M10; review rounds; pgTAP; 129 regeneration; TS-00 | G1: jr_be gate green on a fresh throwaway stack, flag-OFF pgTAP untouched and green, the shared stack backed up and migrated once in file order, types generated into the mobile worktree |
| 2 Foundation (night 2, first half) | Section 5.1; harness baseline (jits-jh96, role flag skeleton) | G2: static gate green, golden unchanged, contract frozen, slice worktrees cut from the Foundation sha and verified |
| 3 Slices (nights 2 and 3) | A, B, C, D and H in parallel, reviews, serialized merges | G3: all four slices merged, static gate green after each, harness per-role scenarios green for merged slices |
| 4 Reel, credit, native (night 4, can overlap night 3) | M11, worker overlay, slice E; audio and upload spike bundles; first look and private reels only if approved | G4: P-TKS-08 approved parts green; spike results recorded; native items classified OTA or TestFlight with evidence |
| 5 Full gate (night 5) | Three-simulator runs, races, flag off mid-match, flag-OFF tiers, copy and visual checks, fixes, reruns of the whole gate after the last fix | G5: section 7.9 items 1 to 8 green |
| 6 Verification and packet | Independent verifier; release packet; bead cleanup; human script | G6: verifier PASS; session ends "ready for the owner" |

A realistic total is five to seven nights. If time runs out, slice E is cut first. Cutting the three-simulator stage (role rotation stays) needs an explicit owner waiver, because it turns gate item 5 into a FAIL; the backend, the flag-OFF proof and the per-role flows are never cut.

## 10. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Late owner confirmations (30 s away before Start asks the next name; flagged athlete's Submit marks them ready; Not now promotes the next standby; swap toast wording; share bar on arrival) | Each is isolated: a window constant, one named statement, one branch in the advance function, one copy id, one prop. The PM records where each lives so a reversal is a small, reviewed change |
| Dispute window and away-rule conflicts with binding decisions | Defaults in section 12: the 24 hour window stays and the copy changes; 30 s applies to a backgrounded app only. Both remain single constants, with the 30 minute override described in 4.10 |
| Native audio is UNVERIFIED and may need a build; expo-av is scheduled for removal | Spike first; the live screen works silently behind a capability check; do not remove expo-av until decided |
| Stale worktree bases | Hand-cut worktrees, an ancestry check as the first line of every brief, the orchestrator re-checks before merging |
| Flaky three-phone tests | Exclusive stack, one run at a time, no silent reruns, role rotation as the stable core, database oracles as the source of truth, known harness traps listed in `tools/match-loop/LOOP.md` (LogBox toast, hidden modals, presence rate limit) |
| The simulator cannot be the timekeeper | Phase 0 spike with a dev-only hook; fallback stated in 7.5; the gap goes to the human script |
| Sub-minute rules depend on client ticks | Cron backstop; pgTAP for early and repeated ticks; a harness case with all phones backgrounded |
| Clock offset change leaks into flag OFF | Opt-in parameter, default off; golden and extended tier prove no change |
| pgTAP cannot see safeupdate | TS-00 through the API for every new write |
| 129 fixture regenerated carelessly hides a flag-OFF change | Regeneration is a reviewed diff; any new hunk in a flag-OFF body that is not one dispatch block holds the migration |
| Shared local database carries an unmerged migration and lags the base | Backup, apply the two missing files, record the baseline; never reset |
| The main checkout's auto-commit agent and bd hook | Never edit files there; beads only by the orchestrator; restore the staged export; ask the owner whether that agent could push bead changes (UNVERIFIED) |
| Old 1.0 bundles enter the new flow when the flag is turned on | `timekeeper_v2` capability; release order in section 11 |
| P-TKS-08 depends on unshipped public-highlight work | Split: credit ships; first look and private reels held for the owner's route decision |
| Credit shows an unverified third-party handle; jr_be-17f consent question | Opt-out default on as drawn; suppress the credit when a block exists between the timekeeper and the athlete; flag to the owner |
| Canvas "Current app" boards drift after ship | Last sync is 2026-10-14 and `drift.mjs` already reports all 64 boards; after release run `/canvas-sync` for boards 15, 21 to 29, 11, 32, 38 and add boards for the timekeeper screens that have none; the proposal page is marked SHIPPED. Publishing needs the owner |
| Usage limits stop a night | Resumable workflow, handoff files outside temp folders, a status table that lets a new session continue |
| jr_be remote stays broken | Default: fix it first. Phase 0 and mobile recon may proceed; backend work and every release step wait |

## 11. Rollback and release (for later; not executed in the build session)

Release order, each step by or with the owner:
1. Fix P1. Open PRs from the integration branches (jr_be to `development` then `main`; jits_web to `development` then `main`).
2. Apply the jr_be migrations to prod by hand, one file per transaction, in file order, with the prior-body checks used on 2026-10-23 (`tk-scratch-backup/prod-apply/`); never `supabase db push` if the dry run lists anything else. `timekeeper_role` stays false throughout. Deploy the `push` function, then the worker image to `video-highlights` only.
3. Publish the OTA for runtime 1.0 from `main` (with `EXPO_PUBLIC_APP_ENV=staging` to match the binary, as recorded in `JW CLAUDE.md`). Not critical. If a build is in App Review, remember that an OTA reaches the reviewer.
4. Human three-phone test on prod-like data with the flag turned on for the test window, or on the local stack first.
5. Turn `timekeeper_role` on with `admin_set_feature_flag`. Run `/canvas-sync`.
6. Native: if a build is needed, the `testflight-release` path, then the OTA that turns the capability checks on.

Rollback, in order of preference:
1. **Flag off**: `admin_set_feature_flag('timekeeper_role', false)`. New matches are two-athlete at once; matches in progress finish under timekeeper rules (proved by B-24). Drain before any further step.
2. **OTA rollback**: republish the previous group ("Dynamic capture bitrate", `dca6c759`) or roll back to it; only after the flag is off and timekeeper matches have drained, because the old bundle speaks the old contract.
3. **Branch revert**: revert the merge commits. Migrations are not rolled back; they are forward-fixed. The old RPC signatures are kept by design (`mark_match_ready`, `pause_match`, `touch_match_timekeeper` by named argument), so the previous bundle with the flag off is unaffected.
4. **Reel credit**: the worker can be pointed back at the previous revision; the migration's key is additive and ignored by the old worker.

## 12. Assumptions and open questions

**Assumptions the plan makes**
1. Bases: jits_web `origin/development` 40047bda and jr_be `origin/main` bd9b99e (a superset of `origin/development` 381bf55).
2. "Replace in place" means `matches.requires_timekeeper` stays the only mode switch and no new feature flag is added; the capability value `timekeeper_v2` is a client version marker, not a flag.
3. No production match has `tk_weight_check_required = true` in flight, because the flag was never turned on in prod (UNVERIFIED against prod).
4. The designer's five calls are built as drawn: 30 s away before Start asks the next name and readies stay; the flagged athlete's answer marks them ready; Not now drops the standby person and promotes the next; the swap toast wording; the full-width share bar on arrival.
4b. The six kickoff defaults below hold unless the owner overrides them at kickoff.
5. Where the boards give no number, the plan uses: seat fails after 60 s without a ready camera; 60 s to choose at the first find expiry; search limited to 10 per 30 s and 20 rows; AWAY after 23 s without a beat.
6. "Filmed by" credits the seated timekeeper at render time (`matches.timekeeper_id`), is burned in at render and not removed later, and existing reels are not re-rendered.
7. The simulator can stand in for a phone in automated three-actor tests; real phones are the owner's test.
8. Beads are written only by the orchestrator from the main checkouts, and nothing is pushed.
9. The old timekeeper spec set in `jits_web-tk-design/specs/timekeeper-mode/` stays the reference for decisions the BRIEF does not override; new rulings are numbered PM-TKS-n.

**Kickoff questions, each with the default the plan is written to (the owner can override any of them at kickoff; none blocks Phase 0)**
1. Dispute window in timekeeper mode. Default: keep the 24 hour server window and change the board copy (section 4.10). This also removes the `dispute_locks_at` problem. Override: 30 minutes as drawn, built as described in 4.10.
2. Away rule after Start. Default: 30 s applies to a backgrounded app only; a lost connection keeps the shipped A4 window (60 s, then 10 minutes). Override: 30 s for any silence, one constant.
3. P-TKS-08 frames 6 and 7 (timekeeper first look, private loser reel). Default: hold both and ship the rest. Losers keep today's reel push and sharing, and the timekeeper keeps today's film push.
4. jr_be remote. Default: fix the access first; no backend work starts on the cached ref. The owner or whoever administers `Drozes/jr_be` restores access.
5. Audible cues. Default: yes, and expo-av stays in the binary if the device spike passes.
6. Team. Default: the model and effort table in section 8 is approved as written, with up to 8 concurrent agents; a resumable Workflow script is used only if the owner says so at kickoff.

**Further open questions**
7. When does a seat with a blocked camera fail on its own (planned 60 s), and what happens at the first find expiry if nobody taps (planned cancel after 60 s)?
8. Can a person who did not answer (NO ANSWER) be asked again in the same match? Planned: no.
9. Is a block between the timekeeper and an athlete enough to suppress the credit, and is burning an unverified handle into video acceptable (jr_be-17f)?
10. Where is "asked once" for the Instagram sheet stored: on the device (planned) or on the server?
11. House account: option (b) on the board is not possible on the decided Instagram Login path; nothing tags anyone until content programs ship. Is the sheet title "so @elorated tags you" acceptable until then?
12. Voided and admin-recorded done screens (jits-o47s.32 items 4 and 6) are not drawn. PM ruling with the old D3 copy, or a board?
13. D-9 stays out of this build. Confirm that the flag-OFF face-off keeps its opponent check plate exactly as shipped.
14. May the PM close the stale beads in both old epics during Phase 0?
15. Does the auto-commit agent in the main jits_web checkout push `.beads` changes? If so, should bead writes wait?
