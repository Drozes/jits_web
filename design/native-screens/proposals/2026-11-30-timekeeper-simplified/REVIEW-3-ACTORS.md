# Three-actor UX review of P-TKS (Dec 1, 2026): merged, ranked

Three independent reviewers walked the proposal as the challenger (A), the challenged athlete (B) and the timekeeper (T). They reviewed the boards before the Dec 1 owner fixes (VS fight card, readiness in the plate, always "Ready at {w} lbs"); points already covered by those fixes are dropped here.

## Tier 1: fix before build (fairness, broken promises, lost payoff)

1. **Weight change after the opponent is ready is invisible** (B). The challenger can tap "Not my weight? Edit" after B is ready and the timekeeper can start before B notices: the same hole the brief cites for D-9, now inside TK mode. Fix: B's plate flips the opponent's weight with an amber "UPDATED" tag and the line "M. Reyes changed their weight to 175.0 lbs."; the timekeeper sees "M. REYES UPDATED WEIGHT". Owner call (D-12): the change clears the opponent's ready (recommended) or only holds Start ~10 s. Backend: start blocker.
2. **The flag sheet can cancel without a re-weigh** (B). Remove "Cancel match (no contest)" from the first flag sheet; offer cancel only after the one re-weigh. Give the flagged athlete "My weight is right: 171.4 lbs". Draw the flagged athlete's wait ("M. Reyes is deciding."). Cancel copy to them: "M. Reyes cancelled after your re-weigh. This doesn't count against you." (D-6 refined.)
3. **Rating payoff can be lost without the confirm tap** (A). The verdict odometer and `ratingGain` haptic key on "just confirmed or completed in the last 5 min". With D-8, re-key both on the athlete's first view of the recorded result, persisted per match. Also: the winner's verdict should read "COUNTS NOW · OPEN TO DISPUTE UNTIL 7:42 PM" (one quiet line), not a provisional-sounding plate; the loser keeps the fuller dispute plate.
4. **Boards promise pushes that may not fire on prod** (A, T). "Lock your phone: we'll buzz you", the timekeeper's Home banner and reel/upload pushes depend on push delivery (jits-qokf in the jits_web CLAUDE.md; verify whether it is still open). Until verified, copy says "Keep this screen open. We'll show you the moment someone accepts."
5. **Ask states are a black box** (A). Rows show SENT, SEEN (sheet opened), TIMING, SAID NO, NO ANSWER; a lapsed or declined row frees a slot: "J. Cruz didn't answer · Ask someone else". Backend: `opened_at` on the ask.
6. **Timekeeper choice tilts to the challenger** (B). Not an approval step: relation tags on every ask row and the seated card from each athlete's side ("M. Reyes's friend", "Timed 4 of M. Reyes's matches · 0 of yours", "Joined by code"), one no-blame "Ask someone else instead" before Start (either athlete, once), and the line "Every match is filmed. Either of you can dispute for 30 min." (D-13, Q12-lite.)
7. **Live screen covers the shot** (T). Clock and athlete bar take the bottom ~35% of a portrait preview, where the athletes are. New layout: slim top band (REC, clock, "OF 06:00", names, sound icon top-right), clean middle that ignores touches, bottom bar with a big Pause on the dominant-hand side and HOLD TO END opposite; paused turns the top band amber.

## Tier 2: winner experience

8. **Reel arrival and Instagram share board (new P-TKS-08)** (A, T). Push "Your win over D. Okafor is ready. Watch it." opens the viewer with primary "SHARE TO INSTAGRAM"; one-time "Add your Instagram so @elorated tags you". Interaction with house-account auto posts is an owner call.
9. **Timekeeper payoff** (T). "Filmed by @jcruz" on the reel endcard and in the athletes' share caption (opt-out), and a first-look push to the timekeeper for winner reels only (Oct 23 rule). Optional "Timed 12 matches" on Profile. (D-14.)
10. **No upload babysitting** (T). Push when the film is in; until then "We'll let you know when it's up"; Done stays secondary where background upload is unsupported.
11. **Pre-pick the timekeeper while the challenge is pending** (A). Show RECENT and HERE NOW in the Arena "sent" state; the ask fires on accept. TK-AR2: "Pick your timekeeper now. We ask them the moment D. Okafor accepts." (D-15.)
12. **Smart default tick** (A). Pre-tick a recent timekeeper only if they are here (HERE NOW or online); show presence on recent rows; button "ASK J. CRUZ + 1".
13. **Time-up is a one-tap draw** (T). On auto-end at 0:00 preselect Draw with the time at 06:00 and kicker "TIME UP · NO SUBMISSION".
14. **Plain Accept for the timekeeper** (T). One once-only consent at sign-up (open owner thread); drop "Your rating isn't affected."; say "About 8 minutes."
15. **Moments** (all, within the Motion Rule): timekeeper seated (initials drop into a slot under VS, one haptic), VS slam once per match, opponent READY check stroke, countdown synced to the audible 3-2-1, "TIME" slam on the clock band at 00:00, "Thanks for timing!" rise on record, `reelRevealed` for athletes and the timekeeper. Winner kicker for the challenged athlete: "CHALLENGED BY M. REYES · DEFENDED".

## Tier 3: copy and consistency

16. "YOUR ANGLE: UPLOADING" only if that athlete recorded; otherwise "FILM: J. CRUZ'S ANGLE".
17. Face-off status before ready: "READY WHEN YOU ARE · J. CRUZ IS SETTING UP THE CAMERA"; both ready: "J. CRUZ STARTS THE MATCH · LISTEN FOR THE BEEPS".
18. "Record from my phone · Adds your angle to the reel", default to last choice.
19. Who asks: "You challenged, you pick. D. Okafor can ask too." / "M. Reyes is picking a timekeeper. You can ask someone too." The 3-ask cap counts live asks only.
20. Lost multi-ask race: "All set. J. Cruz is timing this one. Thanks for being up for it."
21. Timekeeper wait reasons: "D. OKAFOR IS WEIGHING IN"; static "10 MIN TO START" before the 3:00 chip.
22. Edit copy under D-8/D-10: TK-ED2 "Fix the result. M. Reyes and D. Okafor are told."; drop TK-ED6.
23. Incoming challenge sheet drops "ELO {n}" (D-11 extended) and says "Leave any time before the start; nothing counts."

## New owner decisions

- D-12 Opponent weight edit after I'm ready: clears my ready (recommended) or holds Start.
- D-13 Q12-lite: relation tags plus one no-blame swap, instead of an approval step (recommended).
- D-14 "Filmed by @handle" credit on reel and caption, opt-out (recommended), plus timekeeper first-look push for winner reels.
- D-15 Pre-pick the timekeeper while the challenge is pending (recommended).
- D-16 Beeps recorded into the reel audio: keep (authentic) or duck in render (backend).
- D-17 A 30 s background grace before "timekeeper left = no contest" (recommended; today any exit counts).
- D-6 refined: no direct cancel from the flag sheet; neutral for the flagged athlete; repeat flaggers reviewed.
