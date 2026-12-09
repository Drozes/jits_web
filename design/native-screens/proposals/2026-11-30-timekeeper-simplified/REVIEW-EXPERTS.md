# Adversarial verification of the three expert reviews (UX, UI, growth)

Verifier: independent, Dec 2, 2026. I read expert-ux.md, expert-ui.md and expert-growth.md in full and checked every high-impact claim against the generators (`gen_1.py`, `gen_2.py`), the built boards (`project/P-TKS-*.dc.html`), BRIEF.md, BUILD-PLAN.md, DESIGN.md, `apps/mobile` in this worktree, the backend in `/Users/msponagle/code/EloRated/jr_be-tk-build` (the most recent timekeeper branch; the main `jr_be` checkout is stale at #30) and the owner memories. Nothing was edited except this file.

Path shorthands: `G1` = `gen_1.py`, `G2` = `gen_2.py`, `BP` = `BUILD-PLAN.md`, `M/` = `apps/mobile/`, `BE/` = `jr_be-tk-build/supabase/migrations/`.

Verdict key: CONFIRMED (true as stated), PARTLY TRUE (the core is true, a named part is wrong or overstated), FALSE.

---

## 1. Claim by claim

### UX expert

**UX-1 (BLOCKER). Settings trap: going to iOS Settings backgrounds the app, presence treats it as away, the 30 s away / 60 s camera limit fires, and iOS kills an app whose camera or microphone permission changes.**
CONFIRMED in substance, with two corrections.
- The recovery paths exist on the boards: P-TKS-05 frame 5 "Open Settings" (`G2:441`, notes `G2:839-841`), shipped `M/components/match-flow/faceoff/faceoff-timekeeper.tsx:188` `Linking.openSettings()`; P-TKS-02 frame 3b "Turn on sound in Settings" (`G1:717`, `G1:754`).
- Going to Settings is `background`, and the shipped presence hook stops the heartbeat only on `background` (`M/lib/match-flow/use-timekeeper-presence.ts:45-47`, `:56-66`).
- The rules that then fire are planned, not shipped: 30 s AWAY before Start is a seat failure (`BP:251`, B-10 at `BP:106`), seat failure after 60 s without a ready camera (`BP:236`, `BP:544`). Shipped presence has no 30 s rule (the server reads offline after 60 s, `use-timekeeper-presence.ts:7`).
- iOS terminating an app when a privacy permission is changed in Settings is platform behaviour (not provable from the repo), and the plan itself already states it: "the iOS app kill on a privacy change must read as AWAY, then seat failure" (`BP:169`).
- Correction 1: the expert says this is not raised anywhere. It is raised in BP:169, but the plan accepts seat failure as the outcome. What nobody has said is that this makes the one recovery the timekeeper is offered a guaranteed removal, with no message. That framing is new and correct.
- Correction 2: "blocker" is fair for the microphone link (sound is optional, so the link only costs the seat). For the camera card it is a should-fix: without a camera the timekeeper cannot film anyway, so a seat failure is the correct end state; what is wrong is sending him on a 30 to 60 s errand the app knows will fail.

**UX-2. Default-ON athlete filming has no framing or preview step; the post-Ready copy contradicts "prop it up".**
CONFIRMED. The film card has an icon, title, one line and a switch, no preview (`G1:851-861`; same in `G2:394`). Its ON line says "Your phone films from where it sits. Prop it up facing the mat." (`G1:851`), while the post-Ready footer says "You're ready. Nothing else to do." (P-TKS-03 frame 2, `G1:892`; P-TKS-04 frame 1, `G2:674`). Shipped mounts the preview and framing hint on the READY step precisely to warm the capture session (`M/components/match-flow/match-recorder-surface.tsx:13-33`, jits-2zpe); the plan has no line about keeping that warm-up on the merged face-off (grep of BP for `2zpe`, `warm`, `MatchRecorderCamera`: none).

**UX-3. The second Ready auto-starts a 3 s countdown in two-athlete mode.**
CONFIRMED. BRIEF:154 and :161 ("the match still starts on its own when both athletes are ready"); `M/components/match-flow/countdown/countdown.tsx:17` `COUNTDOWN_MS = 3_000`, applied from the server `started_at` (`live-stage.tsx:64-65`). Note the problem pre-exists for athletes who opted in to recording today; default ON makes it the common case. The timekeeper-mode half (timekeeper taps Start while an athlete is still walking) is plausible but speculative.

**UX-5. Unlimited own-weight edits after Ready can stall the face-off.**
CONFIRMED. B-03 and B-34 clear both readies on every own-weight edit and refuse only after Start (`BP:99`, `BP:131`); no cap exists anywhere in BP (flags are capped at one per athlete; edits are not). In two-athlete mode there is no face-off timeout (BRIEF:161), so the stall is open-ended.

**UX-6. The Edit link disappears after Ready though the server allows edits until Start.**
CONFIRMED. Frames 2, 3, 5, 5b use `quiet_bottom(...)` with no Edit link (`G1:892-898`), while only `ready_bottom()` carries "Not my weight? Edit" (`G1:869-870`). B-03 refuses an own edit only once the match has started (`BP:99`). Leave is the only control left.

**UX-10. Upload and keep-awake already run app-wide, so the "keep open" warnings are wrong.**
PARTLY TRUE. True: the upload manager is a module-level singleton (`M/lib/video/video-upload-manager.ts:1752-1770`) and the screen is held awake app-wide while any upload runs (`M/lib/video/upload-keep-awake.ts:36-49`), so tapping Done (which goes to Home) stops nothing, and frame 8's "The upload stops if you close ELO RATED now" (`G2:1024-1026`) attaches a false consequence to Done. Wrong: "Keep ELO RATED open until your film uploads." is accurate shipped copy (`M/lib/video/upload-copy.ts:23-26`), because iOS suspends the upload as soon as the app backgrounds (`video-upload-manager.ts:1764-1766`). Also wrong as a gap: the expert's fix (warn on lock or app switch with a local notification) is already shipped as `M/lib/video/upload-background-notice.ts` ("Your match film isn't uploaded yet / Open ELO RATED to finish uploading it."). So the real fix is narrower: drop or reword the Done confirm; keep the keep-open line.

**UX-11. Shipped results only support submission or draw, so "Tap a name instead if someone won" invites fake finishes.**
CONFIRMED. `M/components/match-flow/steps/result-step-fields.tsx:21-26` (`"submission" | "draw"`). The time-up copy is at `G2:917` and `G2:1045`. Tapping a name brings the finish chips back (`G2:1044`) and a finish is required, so a points lead can only be recorded by inventing a submission.

**UX-12. A timekeeper whose seat fails is never told.**
PARTLY TRUE. No board draws the failed timekeeper's own phone (frame list: P-TKS-02 has 2b standby and 2c swap release only; P-TKS-01 frame 5 is the athletes' view, `G1:611`). But shipped already exits a timekeeper who is no longer seated with the toast TK-K17 "You're no longer timekeeping this match." (`M/lib/match-flow/timekeeper-copy.ts:141`, `M/lib/match-flow/no-contest-exit.ts:19`, `:77-78`). So he is told, generically and without a reason. The fix is a reasoned variant of TK-K17 (and a drawn frame), not a new state.

**Other UX items checked.**
- UX-4 (D-12 clears my ready silently on a propped phone): CONFIRMED as a gap on the boards (frame 4 shows only the UPDATED tag, no haptic or sound is specified).
- UX-7 / UI S-1 / growth N-1 (map stale): see Shared-1.
- UX-8 / UI S-2 (athlete live frame has no REC): see Shared-2.
- UX-9 (three uploads compete; cellular unasked): the bandwidth contention is plausible but not provable from code. The cellular part conflicts with an owner decision: "cellular uploads default on" (multi-angle-video-decisions.md:21). So the "ask before cellular" fix needs the owner, it is not a design fix.
- UX verdict 59 (dispute for 30 min): see growth N-2.

### UI expert

**UI-1. Live clock shrinks from shipped 88 px to 40 px; DESIGN.md:291 forbids resizing.**
CONFIRMED. Shipped `M/components/match-flow/live/clock-slab.tsx:8` (`display-88`, landscape `display-80`); proposal band clock is 40 px mono (`G2:491`). DESIGN.md:291: display steps "are pinned to their owner (... the live clock). They never move to fit a layout."

**UI-2. Bebas 30 px at gen_1.py:281 breaks the 40 px rule.**
CONFIRMED. `G1:280` `bebas(f"{w} LBS", 30)` (the expert's line number is off by one). DESIGN.md:291 and :37 and Open decision 5 (:86): Bebas only at 40 px and up, 36 px face-off weights the single exception.

**UI-3. Solid amber fills break the tokens.ts amber rule.**
CONFIRMED. `M/lib/tokens.ts:46` `attention` is "Text and icons", `:47` `attentionRule` is "Rules only, never text". The live band fills with `AMBER` when paused or at time up (`G2:484`) and the alert strips are solid amber (`G2:503`); shipped paused state is amber text plus an amber-soft Resume (`M/components/match-flow/live/pause-button.tsx:38-39`). It also uses the theme amber over media rather than the `ON_MEDIA` set (DESIGN.md:32).

**UI-4. "TAP IF WON" label.**
CONFIRMED. `G2:554`. In jiu-jitsu "tap" is the submission, on the very screen that records who tapped.

**UI-5. "10 MIN TO START" never counts down.**
CONFIRMED. `G2:454` static label; the note says "it does not tick" (`G2:819`).

**UI-6. The dimmed (locked ON) switch reads OFF.**
CONFIRMED. `G2:372-379`: ink track `#E8EDF2` at 0.4 opacity on the plate composites to about `#6F737B`, darker than the unlocked OFF track ink-3 `#8D929D` (`G2:40`). Only the thumb side differs.

**UI-7. One-tap cancel at gen_2.py:700 with no confirm.**
CONFIRMED. `G2:699-700`: `btn("Weight's fine, continue")` then `text_btn("Still not right, cancel match")` in a panel with `gap=10`; the notes (`G2:743`) describe it as destructive text, with no confirm.

**UI-8. Record button text overflows.**
CONFIRMED (by estimate). `btn()` is single-line, 14 px DM Sans bold caps with tracking, 14 px side padding (`G2:233-241`); the common finishes include "Guillotine Choke", "Triangle Choke", "Ezekiel Choke" (`G2:535`) and the catalogue has "North-South Choke" (`G2:537`). "RECORD D. OKAFOR WIN BY GUILLOTINE CHOKE" is 40 characters, roughly 400 to 430 px at that style, in a 330 px text box. The note concedes truncation (`G2:1039`), which removes the part the button exists to double-check.

**UI-9. "LISTEN FOR THE BEEPS" depends on a TestFlight build.**
PARTLY TRUE. The copy is on P-TKS-03 frame 3 (`G1:894`) and the beeps sit behind a capability check that is false until the device spike passes (`BP:330`). But a TestFlight build is not certain: the plan ships OTA if expo-av passes the spike and needs a TestFlight change only otherwise (`BP:355`). The expert's own report says "native, unverified, behind a capability flag", which is right; the prompt's "depends on a TestFlight build" overstates it. The fix stands either way: show the clause only when the capability is on and the speaker is not muted.

**UI-10. Tap marks are the shipped "The tap" moment, and the loser frame omits them.**
CONFIRMED. `M/components/match-flow/verdict/rating-moment.tsx:11-27` (TapMarks) and `:156` (`submissionWin || submissionLoss`); DESIGN.md:695 ("the loser sees them filled, still and silent"). The board draws marks only when `win` (`G2:925`), and frame 5 calls `rating_card(1490, 1478, "-12", False)` (`G2:1013`), so the loser frame drifts from shipped.

**Other UI items checked.**
- S-7 start reason at 10 px: CONFIRMED (`G2:253-254`, `hold_line` 10 px mono).
- S-15 AWAY and NOT READY share the amber dot: CONFIRMED (`G2:322`).
- S-10 no film-card state at the upload cap: CONFIRMED as a gap (film card states are on, ask, space, off; `G1:840-861`).
- S-13 dispute link 10 px above Back to Arena: not independently measured; plausible from `verdict()` (`G2:985-988`). Nit.
- S-12 timekeeper preview 138 px: not verified against the shipped wizard. Leave as a nit to check.

### Growth expert

**GR-B1. With `timekeeper_role` on, a pair with no third person can never play ranked (no fallback).**
CONFIRMED as fact, but it is an existing owner decision, not a design slip. Owner, Oct 18 to 19: "Product has no two-athlete flow when the flag is on" (timekeeper-mode-decisions.md). The plan cancels as `no_timekeeper` on the second find expiry (`BP:108`, `BP:238`). Mitigation already decided: the owner keeps flag-OFF as a first-class mode and expects to turn timekeeper off quickly after tests, and prod has `timekeeper_role` off. No prior review raised it (grep of BRIEF, BP, REVIEW-*: none). Correct category: Needs owner decision, not Blocker.

**GR-B2a. The plan has no metrics.**
CONFIRMED. grep of BP for metric, funnel, analytics, telemetry, KPI, guardrail: no hits.

**GR-B2b. The share-event step column is a DB CHECK enum that would silently reject new steps.**
PARTLY TRUE. The CHECK is real (`jr_be BE 20260929000000_highlight_share_funnel.sql:715` `chk_highlight_share_event_step`, later widened by `20261008200200_highlight_funnel_matches_steps.sql`), and the client swallows the rejection by design (`packages/shared/src/constants/highlights.ts:60-61`, "Rejected server side (and swallowed)"). But the plan logs no new share step (grep of BP and BRIEF for share events: none), so nothing is being silently rejected today. It is a precondition for the metrics the expert proposes, not a defect in the plan.

**GR-26. Time-up preselects Draw, and draws cost both athletes rating.**
PARTLY TRUE. Draws do cost both athletes rating (jits_web `CLAUDE.md:84`, Pressure Score). But the growth reasoning ("biases outcomes toward a double loss") is wrong: the result model has only submission or draw (`result-step-fields.tsx:21-26`), so a match that reaches time with no submission is a draw by definition. Preselecting it records the true outcome; removing the preselect would only invite the fabricated-finish error in UX-11. Keep the preselect; fix the copy (UX-11).

**GR-S7. P-TKS-08 frame 7 removes Share/Save on the loser's own reel, contradicting the Oct 23 decision and the plan default for question 3.**
CONFIRMED. Frame 7 notes: "No share bar, no Share or Save on the rail" (`G2:1202-1205`). Oct 23 decision keeps loser reels out of feeds "except the loser's own" and says nothing about removing the loser's Share (public-winner-highlights-decisions.md). BP question 3 default: "Losers keep today's reel push and sharing" (`BP:557`), and finding 7 states that today loser and winner get the same Share and Save (`BP:27`). The plan already holds frame 7 by default (`BP:354`), so the build risk is low; the board itself is wrong.

**GR-S6 / Q22. The upload cap of 10 per 24 h is enforced after the match and would refuse a timekeeper's 11th angle.**
CONFIRMED. The cap fires on the reservation INSERT (`BE 20261005100100_match_video_upload_reservation.sql:13-20`); the client preflight and reserve run in the upload manager after recording (`M/lib/video/video-upload-manager.ts:772`, `:798`). The timekeeper is capped "exactly as to a competitor (the cap is the uploader's own)" (`BE 20261006100000_match_timekeeper_join.sql:58`, `:906`). Exempting the timekeeper conflicts with the owner's "Daily cap stays 10/24h" (multi-angle-video-decisions.md:21), so it needs the owner.

**GR-S8. "so @elorated tags you" promises a tag that does not exist.**
CONFIRMED, already raised. Copy at `G2:1147`, `G2:1188`; BP question 11 says "nothing tags anyone until content programs ship" (`BP:575`). Only the copy change is outstanding.

**GR-N2. "dispute for 30 min" vs the 24 h server window.**
CONFIRMED, already raised. Copy at `G1:541`, `G1:609`, `G1:1133`; server window `jr_be BE 20260927000200_dispute_window.sql:91-93` (24 hours); BP finding 2 (`BP:22`) defaults to keeping 24 h and changing the copy. The boards were not updated.

**Other growth items checked.**
- S-10 / row 17 (30 s backgrounded after Start ends the match): CONFIRMED as planned behaviour (B-15, `BP:111`, `BP:252`). It is D-17, delegated by the owner; tuning it is an owner question.
- S-3 (10-minute late-angle wait can delay the winner push): the rule exists (multi-angle-video-decisions.md:15, :21); the risk is plausible, and changing how it applies is an owner question.

### Shared

**Shared-1. Map board P-TKS-00 still shows D-9 STILL OPEN and says the two-athlete flow is unchanged.**
CONFIRMED. `project/P-TKS-00-Map.dc.html` contains "STILL OPEN", "Two-athlete flow (flag OFF) today: 15. Not changed by this page (D-9)." and "two-athlete flow (flag OFF): not drawn, not changed (D-9)."; generator `G1:1033`, tag map `G1:1199`. D-9 was decided Dec 2 (timekeeper-mode-decisions.md, BP question 13 "RESOLVED").

**Shared-2. Athlete live frame P-TKS-06 frame 7 shows no REC tally despite default-ON filming.**
CONFIRMED. `project/P-TKS-06-Live.dc.html` note "No REC tally: M. Reyes is not recording from his phone."; frame at `G2:898`.

---

## 2. Merged, deduplicated, verified list

### Blockers (fix before the boards go back to the owner or into a build)
1. **Settings recovery removes the timekeeper.** Remove "Turn on sound in Settings" from P-TKS-02 3b (sound is optional, the link only costs the seat). For the camera card on P-TKS-05 5, either protect the Settings round trip (grace and a resume path) or replace Open Settings with honest copy and fail the seat at once with a reason. (UX-1; BP:169 already accepts the kill, the boards do not handle it.)
2. **Stale owner-facing map.** P-TKS-00 must show D-9 decided (Dec 2), the two-athlete 15 to 11 row, and drop "not changed". Three experts found it independently. (Shared-1.)

### Should fix (design or copy changes, no new product question)
3. **Default-ON filming as a physical sequence.** Preview in the card when ON, "Prop your phone up, then tap Ready." instead of "Nothing else to do.", a plan line that the recorder still mounts and warms before Start (jits-2zpe), and a longer pre-start (or "Set your phone down") in two-athlete mode when a phone films. (UX-2, UX-3, growth S-2.)
4. **Athlete live frame in the default state.** Redraw P-TKS-06 frame 7 with the REC tally; keep the current one as "filming off". Same for the race strip on P-TKS-03 frame 6. (Shared-2.)
5. **Live clock back to gym-legible size** (64 to 88 px; 40 px breaks DESIGN.md:291). (UI-1.)
6. **D-12 after Ready.** Keep "Not my weight? Edit" until Start; cap own edits after Ready (for example one); alert the athlete whose ready was cleared (haptic and sound); make the timekeeper line actionable. (UX-4, UX-5, UX-6.)
7. **Time-up copy.** Keep Draw preselected, change "Tap a name instead if someone won" to "Tap a name only if someone tapped at the buzzer." (UX-11; growth's objection to the preselect is answered in GR-26.)
8. **Record button overflow.** Two-line primary or a summary plate above "Record result"; draw the longest case. (UI-8.)
9. **One-tap "Still not right, cancel match".** Add a confirm or at least 24 px and a rule from the primary. (UI-7.)
10. **Locked film switch reads OFF.** Replace it after Ready with a state line ("YOUR PHONE FILMS THIS MATCH"). (UI-6.)
11. **Start reason at 10 px.** 13 to 14 px, or put the reason in the disabled Start. (UI S-7.)
12. **Copy that states false facts.** "10 MIN TO START" (static), "TAP IF WON", "LISTEN FOR THE BEEPS" (show only with the capability and sound on), "Either of you can dispute for 30 min." (24 h server window), "so @elorated tags you". (UI-5, UI-4, UI-9, GR-N2, GR-S8.)
13. **Done confirm on the timekeeper's done screen.** Done stops nothing; drop the confirm or reword it to the real risk (locking or switching apps). Keep "Keep ELO RATED open"; the background notice is already shipped. (UX-10, corrected.)
14. **Loser reel frame 7.** Restore the loser's own Share and Save to match the Oct 23 decision and BP question 3; keep "private" meaning out of feeds. (GR-S7.)
15. **Brand rules.** 30 px Bebas finder weight to Mono or 40 px; register or redraw the solid amber band and strips with the on-media set. (UI-2, UI-3.)
16. **Failed timekeeper.** Draw his phone's state with a reason (a reasoned variant of shipped TK-K17). (UX-12, corrected.)
17. **Film card at the upload cap.** A default-OFF state like low space, checked at face-off open. (UI S-10, growth Q22b.)
18. **Measurement.** Add acceptance rows for a small funnel and guardrails, and include any new share steps in a migration that widens the CHECK. (GR-B2, corrected.)

### Needs owner decision (new product questions, not design fixes)
19. **No third person in timekeeper mode** (GR-B1): allow "Play without a timekeeper" at find expiry, or keep the third person a hard rule (the Oct 18 to 19 decision) and measure `no_timekeeper` cancels before widening the flag.
20. **Upload cap for timekeeper angles** (GR-S6): exempt or raise for the timekeeper, against "Daily cap stays 10/24h".
21. **Tap marks** (BP question 21): keep, remove, or winner-only (see disagreements).
22. **30 s backgrounded after Start = no contest** (D-17, GR row 17 and S-10): keep, lengthen, or add an immediate "come back" local notification.
23. **Cellular uploads and upload priority with three angles** (UX-9): the owner set cellular default ON; asking first would reverse it.
24. **Reel timing with stalled athlete angles** (growth S-3): plan the first reel from the timekeeper angle without waiting.
25. **Flag-then-cancel soft limit** (growth Q18) and **filming OFF remembered after 3 OFFs** (growth Q19): both change owner-delegated defaults.

### Nits
- AWAY and NOT READY share the amber dot (UI S-15).
- Dispute link 10 px above Back to Arena (UI S-13).
- NOT NEARBY and UNDER PROFILE as amber tags; stale profile weight (UI S-16, UX-13, growth row 4).
- "ASK J. CRUZ + 1", "0:00 TO FIND A TIMEKEEPER", "All set." toast, "DEFENDED" (UI S-18).
- Finder helper contradicts the 2-per-athlete rule; unclear Ask after a pre-pick (UX-17, UX-18).
- Flagged athlete's field prefilled with the answer (UI S-17).
- Timekeeper preview size (UI S-12), unverified against the shipped wizard.
- Decline confirm only within 2 s (UX verdict 20).

---

## 3. Where the experts disagree, and my call

- **Tap marks.** UI: cut the static marks, keep the winner's triple haptic. Growth: keep on the winner, remove on loss and draw. Plan default: keep as shipped. Shipped code draws them on a submission loss too (`rating-moment.tsx:156`, DESIGN.md:695). My recommendation: growth's middle path, winner-only, animated, and fix the board either way (frame 5 currently drifts from shipped). Red marks beside a loss read as punishment; on the winner they are part of a celebrated, registered moment.
- **Time-up Draw preselect.** Growth: WEAK, remove the preselect. UX and UI: STRONG. My call: keep it. With only submission or draw in the model, time up with no tap is a draw; the defect is the copy (UX-11), not the default.
- **Loser reel frame 7.** UI: STRONG ("says why Share is missing"). Growth: CUT. My call: growth is right; the board goes beyond the Oct 23 decision and contradicts BP question 3.
- **Dispute link placement.** UX and growth accept the owner's quiet link; UI wants 24 px of clearance. Compatible; take the spacing.
- **"Filmed by @handle" on by default.** UX and UI ask for the owner's view (jr_be-17f, unverified handles; BP question 9); growth rates it STRONG. Leave it with BP question 9.
- **Cellular uploads.** UX asks before cellular; the owner decided cellular default ON. Owner question, not a fix.

## 4. FALSE or overstated claims

No claim was flatly false on its facts. These were wrong in part:
- UX-1 "not raised anywhere": BP:169 already names the iOS kill (and accepts seat failure). The new part is that the recovery path guarantees removal.
- UX-10 "keep-open warnings are wrong": the keep-open line is accurate (iOS suspends on background) and the background notice the expert proposes is already shipped. Only the Done confirm is wrong.
- UX-12 "never told": shipped TK-K17 already tells him, without a reason.
- UI-9 "depends on a TestFlight build": it depends on a device spike; OTA if expo-av passes.
- GR-B1 as a "blocker": it is an existing owner decision with flag-OFF as the fallback mode; it is a question to reopen.
- GR-B2 "would silently reject new steps": the CHECK is real, but the plan adds no steps.
- GR-26 "preselecting Draw biases toward a double loss": false reasoning; with submission or draw only, the draw is the true outcome at time up.
- UI-2 line number: `gen_1.py:280`, not 281.
