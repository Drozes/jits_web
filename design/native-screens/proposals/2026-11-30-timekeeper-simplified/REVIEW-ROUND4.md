# Review, round 4 (independent): Timekeeper, simplified

Reviewer: independent agent, wrote none of the plan or the boards. Date: 2026-12-02. Local only.

## Verdict: NOT READY (no blockers; 5 should-fix, 6 nits)

The plan and the boards take in every item in the round 4 fix list: A1 to A5, B1, B2, C1 to C12 and the D nits. Both orchestrator corrections are applied the same way in the plan and the boards: the camera-denied seat ends at once through `leave_match_as_timekeeper(match,'camera_denied')` and Settings is offered only after that, and Q20 is read as the athletes' setup. The remaining findings are places where the plan and the boards disagree on a specific detail. Each one is a small text or board fix. None of them reopens a decision.

Checks I ran myself:
- `python3 _scratch/verify.py` is clean on all 9 boards. It finds no dashes and no script errors. The smallest font is 10 px, the root size equals `$preview`, and each phone has at most one red primary. The only clips are in the P-TKS-07 Other finish scroll list, which is intentional.
- There is no solid amber fill. The only amber backgrounds are 6 to 8 px dots and 3 px rules. There are no shadows. The 2 "dashed" hits are in note prose ("no dashed"). Green appears only on LIVE and win deltas. The live clock is 88 px on P-TKS-06 and on P-TKS-03 frame 6.
- No changed file has an em or en dash or an AI vendor name.
- The test IDs have no duplicates. B-38 to B-49, X-10 to X-12 and TS-23 to TS-32 all exist, and the negative controls claimed for B-38, B-40, B-41, TS-24, TS-25 and TS-27 are present.
- The OTA classification is honest. The only item that depends on native work is the cleared-ready sound, and it is called out.
- The 24 h dispute copy is correct: "UNTIL 7:12 PM TOMORROW" is 24 h after the 7:12 PM record. The 30 min edit window ("EDITS CLOSE 7:42 PM") is kept separate.
- There is no regression of D-1 to D-12, D-9 (own weight only), the film card (visible, default ON), the quiet dispute link or the larger multi-angle plate.
- KICKOFF-PROMPT is 1,593 words, refers to Revision 6 and does not re-ask questions 16 or 18 to 22.

## Findings

1. **Should fix.** gen_2.py:1109 and 1163 (P-TKS-07 frame 8b) draw "Go live" as the red primary, with Done as the secondary. BRIEF.md:217, BUILD-PLAN.md:161 and BUILD-PLAN.md:396 all say "a secondary Go live". **Fix:** use `btn("Go live","secondary",48)` and `btn("Done","primary",56)` in gen_2.py and update the 8b note. Making it secondary also lowers the chance of the label clash with the Arena toggle, which the harness taps by label (5.4 harness note).

2. **Should fix.** BRIEF.md:257 and BUILD-PLAN.md:396 say the released-timekeeper toast offers "the same Go live". The board (gen_1.py:721, frame 2c) instead says "You're still live, so you can be asked for the next match", with no button. A released timekeeper is still live, so a Go live button there would be wrong. **Fix:** in both plan lines, replace "offers the same Go live" with "ends with the next step 'You're still live, so you can be asked for the next match.'", and drop A's toast item from the 5.4 row.

3. **Should fix.** The seat-failure reasons differ between the plan and the board.
   - B-44 (BUILD-PLAN.md:144) lists `away_prestart`, `seat_failed`, `camera_denied` and `swapped`, and BRIEF C11 lists "camera not ready".
   - The board (gen_1.py:723-777, frame 2d, and the gen_2.py frame 6 note) draws a consent variant ("Recording wasn't allowed") that has no reason code and no RPC path in the plan.
   - The board has no copy for camera not ready (`seat_failed`).

   **Fix:** add `consent_refused` to B-43, B-44, section 4.13 and the section 13 guardrail list, and state that the consent refusal calls `leave_match_as_timekeeper(match,'consent_refused')`. Add a "(camera not ready) Your camera wasn't ready in time, so we asked the next person." variant to the frame 2d copy and note.

4. **Should fix.** BUILD-PLAN.md:386 says no board draws a "Set your phone down" line on the 10 s countdown. P-TKS-03 frame 7 (gen_1.py:1018 and 1085-1087) draws "SET YOUR PHONE DOWN FACING THE MAT". **Fix:** replace that sentence with "The line SET YOUR PHONE DOWN FACING THE MAT is drawn on P-TKS-03 frame 7 (deck id via Foundation)", and add frame 7 to the P-TKS-03 row and the two-athlete row in 3.2.

5. **Should fix.** P-TKS-03 frame 4 (gen_1.py:1065 and 1068) promises a haptic and "one short sound" with no condition, under the tag "HAPTIC + SOUND". BUILD-PLAN 5.4 and BRIEF.md:260 say the sound plays only once the audio capability spike has passed, and is a haptic only until then. **Fix:** add to the note "The sound plays only with the audio capability (as the beeps); until then, haptic only.", and relabel the tag "HAPTIC (+ SOUND WITH AUDIO CAPABILITY)".

6. **Nit.** The upload-cap card is described differently. BUILD-PLAN.md:391, 467 (TS-23) and 629 (assumption 16) say "switch disabled", but the board draws no switch at all, only a state line. **Fix:** replace "the switch disabled" with "no switch: the state line YOUR PHONE ISN'T FILMING TODAY with the reason (not a disabled switch, C6)" in all three places.

7. **Nit.** KICKOFF-PROMPT.md:66 and 68 (gate items 3 and 5) leave out what plan 7.9 items 3 and 5 add: TS-24, TS-25, TS-28, TS-30 and X-10; and TS-23, TS-26, TS-27, TS-29, TS-31 and TS-32. **Fix:** append "and the Revision 6 scenarios of plan 7.9" to each item.

8. **Nit.** M10b does not appear in the phase lists at KICKOFF-PROMPT.md:51 ("M1 to M10") or BUILD-PLAN.md:549 (the phase 1 row). **Fix:** add M10b (BE-B) to both.

9. **Nit.** The B-49 re-ask is claimed but not drawn. BUILD-PLAN 3.2 (P-TKS-01) says there is a NO ANSWER row that can be added again, but no board shows a re-add affordance. **Fix:** draw "Ask again" on the NO ANSWER row in frame 3 (gen_1.py:531), or mark it in 3.2 as "PM copy, not drawn".

10. **Nit.** The two-athlete row in BUILD-PLAN.md:162 still says "no board", but P-TKS-03 frame 7 and P-TKS-04 frame 8 now draw two-athlete states. **Fix:** cite both frames in that row.

11. **Nit.** The time-up copy at gen_2.py:992 says "tap a name only if someone tapped at the buzzer". C7 renamed the tiles to SELECT precisely because "tap" means a submission. **Fix:** change it to "select a name only if someone tapped at the buzzer".

## Re-check (same day, after the planner's and designer's fixes)

Re-run: `python3 _scratch/verify.py` is clean on all 9 boards. It finds no dashes and no script errors, the smallest font is 10 px, the root size equals `$preview` everywhere (P-TKS-02 is now 3944 x 1629), and each phone has at most one red primary. The only clip is still the intentional P-TKS-07 frame 3 scroll list. There are no em or en dashes in BUILD-PLAN, BRIEF, KICKOFF, gen_1.py or gen_2.py.

### The 11 findings
1. **Fixed.** gen_2.py frame 8b: Go live is secondary at 48 px and Done is primary at 56 px. BUILD-PLAN.md:396 matches.
2. **Fixed as asked, but the fix rests on a false premise.** See R1.
3. **Fixed.**
   - B-43 and B-44 (BUILD-PLAN.md:143-144), M1, section 4.13, the guardrail at :691 and BRIEF C11 all carry `consent_refused`.
   - Frame 2d (gen_1.py:773-777) has copy for away, camera_denied, seat_failed and consent_refused.
4. **Fixed.** BUILD-PLAN.md:386 cites P-TKS-03 frame 7.
5. **Fixed.** The tag at gen_1.py:1069 reads "HAPTIC + LINE · SOUND IF SPIKE PASSES". The "·" matches the board's existing tag style ("ROUND 4 · C7"), so it is acceptable.
6. **Fixed.** The plan now says the card at the cap has no switch, only a state line. The board note at gen_1.py:1046 still says "the switch is disabled", but the same sentence explains it is drawn as a state line, so I am not raising it.
7. **Fixed.** KICKOFF-PROMPT.md:66 and 68 name the Revision 6 scenarios and X-10.
8. **Fixed.** M10b is in KICKOFF-PROMPT.md:51 and BUILD-PLAN.md:549.
9. **Fixed.** "Ask again" is drawn on the NO ANSWER row (gen_1.py:531, with the note at :617). B-49 (:149), section 4.13 (:321) and TS-32 agree: one re-add per match, then `already_asked`, and it counts toward 3 live and the adder's 2. SAID NO rows have no Ask again.
10. **Fixed.** BUILD-PLAN.md:162 cites P-TKS-03 frame 7 and P-TKS-04 frame 8.
11. **Fixed.** gen_2.py:992 and the note and copy now say "select a name".

### New findings
- **R1 (should fix): "You're still live" is not always true.**
  - The claim appears in BRIEF.md:257 ("he is already live"), the frame 2c toast (gen_1.py:721/773) and every frame 2d variant (gen_1.py:724-777, "and you're still live").
  - The finder lets athletes ask people who are not live. P-TKS-01 shows R. Lima tagged OFFLINE in RECENT (gen_1.py:486), and FRIENDS and server search return non-live people with NOT NEARBY.
  - jits_web `CLAUDE.md` (live persists) says entering a match screen takes the user offline, and leaving restores live only if they were live going in.
  - So a timekeeper who was picked while offline is told something false, and a timekeeper who was live sees a redundant "Go live" on frame 8b.

  **Fix:** make the next step depend on whether he was live when he entered the match.
  - Live on entry: keep "You're still live, so you can be asked for the next match." and hide Go live on 8b.
  - Not live on entry: show "Go live" (secondary) in the 2c and 2d toasts and on 8b.
  - Record this in BRIEF.md:257, in the BUILD-PLAN 5.4 timekeeper-to-athlete row (put slice A's toast item back for the not-live case) and in TS-29. Add one sentence to the notes for frames 2c, 2d and 8b. No redraw is needed beyond the notes.
- **R2 (nit):** B-43 (BUILD-PLAN.md:143) says consent refusal is "drawn on P-TKS-02 frame 2d". Frame 2d only draws the resulting toast; the refusal itself happens at the face-off consent fallback (P-TKS-05 frame 6). Cite both frames.
- **R3 (nit):** KICKOFF-PROMPT.md is now 1,621 words, slightly over the 1,600 budget. Trim about 25 words. This is optional.

### Final verdict: NOT READY
R1 is the only finding that blocks READY. It is copy and notes only. Once R1 is fixed, the proposal is READY without another full review; a spot-check of those notes is enough.

## Final spot-check (after the R1 to R3 fixes)

Re-run: `python3 _scratch/verify.py` is clean. P-TKS-02 is 3944 x 1737 and its root size equals `$preview`. There are no dashes and no script errors, the smallest font is 10 px, and each phone has at most one red primary. The only clip is the intentional P-TKS-07 frame 3 list. There are no em or en dashes in any plan file or generator.

- **R1 is consistent across the plan, apart from one board error below (S1).** The live-going-in rule appears the same way in BRIEF.md:217 and :257, BUILD-PLAN 3.2 (:161), the 5.4 row (:396, with slice A's toasts restored for the not-live case) and TS-29 (:473, both cases tested). On the boards:
  - P-TKS-02 frame 2c is drawn as the live variant, and its note and copy carry both variants.
  - P-TKS-02 frame 2d is drawn as the not-live variant, with a secondary Go live and no still-live line.
  - P-TKS-07 frame 8b is labelled NOT LIVE GOING IN, and its note says Go live is hidden for the live case.
- **R2 is fixed.** B-43 cites P-TKS-05 frame 6 for the refusal and P-TKS-02 frame 2d for the toast.
- **R3 is fixed.** KICKOFF-PROMPT.md is 1,600 words.

### Remaining
- **S1 (should fix):** P-TKS-02 frame 2d is drawn as the not-live variant and offers "Go live", but its shipped tab header still shows the green LIVE status chip. `tab_header()` at gen_1.py:686-690 always draws LIVE. The frame contradicts itself, and this is exactly the case R1 was about. **Fix:** give `tab_header` a `live=True` parameter. Have frame 2d pass `live=False` and draw the shipped offline chip state (neutral ink, no green, and never the label "Go live", per the tab header rule). Frame 2c stays LIVE.
- **S2 (nit):** In the frame 2d copy line (gen_1.py:782), the first sentence still ends "Nothing counts against you, and you're still live.", which contradicts the drawn toast and the variant suffixes later in the same line. **Fix:** cut ", and you're still live" from that first sentence; the "(live going in) + and you're still live" suffix already covers it.

### Final verdict: NOT READY
The only blocker is S1, a one-frame header fix. When S1 is fixed and S2 is folded in, and `verify.py` stays clean, the proposal is READY and needs no further review.
