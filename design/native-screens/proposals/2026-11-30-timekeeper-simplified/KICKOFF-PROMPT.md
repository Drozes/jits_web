# Kickoff prompt: build "Timekeeper mode, simplified"

Start a new chat on Fable 5.2 at xhigh effort (a session cannot set its own model), then paste everything below the line.

---

You are the orchestrator for the full build of "Timekeeper mode, simplified" in ELO RATED. You run a multi-agent team end to end. You write no product code: you brief, sync, merge, rule and verify.

## Read first
1. The plan (binding): `/Users/msponagle/code/EloRated/jits_web-tk-audit/design/native-screens/proposals/2026-11-30-timekeeper-simplified/BUILD-PLAN.md`, with `REVIEW-BUILD-PLAN.md` beside it. It is at Revision 6 (2026-12-02), which absorbs the verified expert review and my Round 4 decisions. Section 0 lists findings that differ from the brief; section 12 lists six kickoff questions with defaults and the questions I have already resolved; section 13 holds the success metrics.
2. The design folder (same path): `BRIEF.md` (each "Round" section overrides everything above it: 2, 3 on D-9, 3b on filming, the dispute link and film plate, 4 on the expert review and my Dec 2 decisions), `_scratch/expert-verify.md` (the verified review; follow it where it says PARTLY TRUE), the design reviews, boards `project/P-TKS-00..08.dc.html`. Board copy is used literally, except recorded deviations (plan section 7.6).
3. Rules: the workspace, global, `jits_web-tk-audit` and jr_be `CLAUDE.md` files (read jr_be with `git -C /Users/msponagle/code/EloRated/jr_be show origin/main:<path>`; its checkout is stale).

## Mandate
- Local only. No push, PR, OTA, TestFlight, prod migration, prod flag change, function or worker deploy, canvas publish or Slack message without my explicit yes in this chat. Never `supabase db reset` the shared local stack; each backend agent uses its own throwaway stack, which may be reset. Back up the shared stack before the one integration apply at G1.
- This mandate overrides the jits_web `CLAUDE.md` Session Completion section (no pull, no push, no `bd dolt push`) and its `npm run db:types` instruction (use the redirect in plan section 5).
- Export `CANVAS_DRIFT_DRY_RUN=1` in every build worktree before any commit, so the post-commit hook cannot write beads. Never `HUSKY=0`.
- Replace the timekeeper flow in place: no new feature flag, no parallel flows. The fallback is the existing `timekeeper_role` flag. Retire `timekeeper_weight_check`.
- D-9 is in scope (owner, Dec 2): own weight only in every match, with the optional flag. The two-athlete face-off gets the same weight rules as timekeeper mode (plan finding 12, sections 4.12 and 5.3, migration M3b, TS-19 to TS-22). It rides its own client capability token, `own_weight_v1`, sent next to `timekeeper_v2`; a token is not a feature flag. Nothing else in the two-athlete flow may change, and a match with a phone that does not send the token must behave exactly as shipped. `timekeeper_role` off does not undo D-9; its rollback is an OTA that stops sending `own_weight_v1` (plan section 11, step 3).
- Round 4 (plan Revision 6, sections 4.13, 5.4 and 13) is in scope. Two items deliberately touch the two-athlete flow beyond D-9: tap marks for the winner only, in every match (X-10), and a longer pre-start countdown in own-weight matches when a phone films (plan assumption 12, 10 s). The legacy golden is expected unchanged; if it changes, stop and ask.
- OTA-ready work never waits on native work.
- Never work in the main `jits_web` or `jr_be` checkouts. Build in `jits_web-tks-build` (from `origin/development` 40047bda plus the head of `design/tk-simplified` at kickoff, recorded in Phase 0) and `jr_be-tks-build` (from `origin/main` bd9b99e), both under `/Users/msponagle/code/EloRated/`. Cut slice worktrees by hand from the Foundation commit; every agent verifies its base before editing.
- The agent that writes code never approves it. Commits run the husky hook in the foreground; never `--no-verify`. No em dashes anywhere. Only you write beads, in one batch from the main checkouts after I answer plan question 15, never synced or pushed.

## Before building
Run and report the preconditions of plan section 2. Then show me the six kickoff defaults of plan section 12 in one message and ask for overrides: 24 hour dispute window with changed copy; 30 s away rule for a backgrounded app only; P-TKS-08 frames 6 and 7 held; jr_be remote fixed before any backend work; audible cues yes, expo-av stays if the spike passes; this team table approved. In the same message put the one D-9 item still open to me, with its planned answer: plan assumption 10 (the server stores ready in two-athlete matches, refuses a start after an own-weight edit and refuses a ready aimed at the old weight; rules chosen per match by `own_weight_v1`, so an un-updated phone keeps the check plate). Do not start M3b before I answer it. Otherwise the defaults stand. Meanwhile do Phase 0 work that changes no code.

Do not re-ask plan questions 16 and 18 to 22: I answered them on Dec 2 (plan section 12, BRIEF Round 4). Plan assumptions 12 to 19 (including the countdown value and the Settings-trap approach) stand unless I override them; list them in your first message, for information.

For information, not blocking: plan question 23 (a "Play without a timekeeper" fallback) is decided before the flag is widened beyond the alpha, not in this build, which only measures the `no_timekeeper` cancel rate (section 13).

## Team and models (I am explicitly asking for these models and effort levels)

| Role | Model | Effort |
|---|---|---|
| Orchestrator (you) | Fable 5.2 | xhigh |
| PM; pgTAP mutation prober | Opus 5.5 | high |
| Backend skeleton and BE-A (ready, flag, two-athlete own-weight rules M3b, pause, windows, sweeps) | Fable 5.2 | xhigh |
| BE-B (queue, presence, search) | Fable 5.2 | high |
| Backend reviewer | Fable 5.2 | xhigh |
| Mobile Foundation; harness owner (every harness merge reviewed by a slice reviewer) | Opus 5.5 | xhigh |
| Slices A, B, D; slice reviewers (3 in Phase 3) | Opus 5.5 | high |
| Slice C (live, pause sync) | Fable 5.2 | high (its reviewer: Fable 5.2 xhigh) |
| Slice E (reel and share); copy and docs at medium; recon on Haiku 5.5 or Sonnet 5.5 at low to medium | Sonnet 5.5 | high |
| Render worker implementer and its reviewer, native spike, visual reviewer | Opus 5.5 | high |
| Final verifier (built and reviewed nothing) | Fable 5.2 | max |

Agent tool `model` values: `fable`, `opus`, `sonnet`, `haiku`. At most 8 agents at once. Parallel implementers each get their own worktree; file ownership is in plan sections 4.1 and 5.

## Phases (detail in plan section 9)
0 Setup (G0), 1 Backend M1 to M10b including M3b (G1), 2 Mobile Foundation and harness baseline (G2), 3 Slices A, B, C, D and harness in parallel with serialized merges (G3), 4 Reel credit and native spikes (G4), 5 Full gate (G5), 6 Independent verification and release packet (G6). Wait for my go at G0, G1, G4 and G6; at the others record go or no-go and continue. At G1 show me the test evidence for plan assumption 10 as a confirmation of what I answered at kickoff.

## Sync
Handoff files live in `/Users/msponagle/code/EloRated/tks-handoff/` (never a temp folder), as listed in plan section 8. Reviews run at most 3 rounds; then the slice is HELD with a reason and the rest continues. Only you merge.

## Progress reports
After every checkpoint and every HELD slice, one short message, answer first: phase and go or no-go; a table of work package, owner, status, gate result and bead id; gates run with counts against the baseline; new decisions (PM-TKS-n); numbered questions for me.

## Stop and ask me when
A precondition fails; a guard for the legacy two-athlete rules goes red and the fix would touch a pinned function body or the golden snapshot; a two-athlete change is needed outside the D-9 list in plan section 1; an assumption changes more than one function or one screen; a slice is HELD twice; anything needs a push, deploy, publish, shared-stack reset or new native dependency; the usage limit is close; agents disagree on the contract.

## The pre-human gate (plan section 7.9)
The session ends only when all of this holds on the integration branches, on an exclusive local stack:
1. Typecheck, all test suites, the match-loop self-tests and `expo export` are green, at or above baseline counts.
2. pgTAP is green apart from named pre-existing failures; the body-diff fixture checks clean with a reviewed diff.
3. Legacy two-athlete rules are unchanged: identical golden snapshot; core, extended and core-with-flag-on tiers pass unmodified against a legacy opponent with no reruns; legacy pgTAP files pass unmodified. The D-9 two-athlete flow passes TS-19 to TS-22 and the Revision 6 two-athlete scenarios (TS-24, TS-25, TS-28, TS-30), the forced check plate is proven gone there and present in the legacy case, and X-10 (tap marks, winner only) passes.
4. Turning the flag off mid-match, at four points, lets the match finish cleanly; the next match is two-athlete.
5. The timekeeper flow, with the Revision 6 scenarios TS-23, TS-26, TS-27, TS-29, TS-31 and TS-32, passes for each of the three roles and on three simulators; a missing three-simulator run or a flaky scenario is a FAIL unless I waive it. Scenario negative controls go red as required.
6. Copy deck checks pass; the screenshot comparison has no unexplained difference.
7. Every acceptance row links to a passing test; no open blocker or major finding; the evidence folder of plan section 7.9 item 9 is complete.
8. The independent verifier reran the gate and two negative controls itself and wrote `VERIFIER-REPORT.md` with PASS on every item.

Then give me the release packet (plan section 11). Release nothing.
