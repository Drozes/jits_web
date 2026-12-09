# Independent review: P-TKS round 2 redraw (Dec 1, 2026)

Reviewer: independent agent (did not draw these boards). Scope: the nine boards P-TKS-00 to P-TKS-08 in `project/`, their renders in `_scratch/`, the generators `gen_1.py` and `gen_2.py`, and `build_canvas.py`, checked against BRIEF.md section "Round 2: owner decisions and redraw spec (Dec 1, 2026)", REVIEW-3-ACTORS.md, REVIEW-ADVERSARIAL.md, DESIGN.md and the shipped code in `apps/mobile`. No file other than this one was edited.

## Verdict: PUBLISH AFTER FIXES

The redraw is strong. Almost every Round 2 bullet is drawn, on the right board, with copy that matches the brief and the shipped strings. Two problems block publishing for owner review: the boards contradict each other on what happens when the timekeeper is away for 30 s at the face-off, and there are dashed placeholder boxes and dashed "button" chips that the owner has said he dislikes, including annotation text inside phone mockups. Both are quick fixes. Everything else is SHOULD-FIX.

## How I checked

- Ran `python3 _scratch/verify.py` myself and re-rendered all nine boards. Viewed every frame of every board at full resolution (tiled renders).
- Grepped all nine HTML files for match code, QR, "by code", CAMERA READY, ON HOLD, dashed borders, kg, em and en dashes and AI vendor names.
- Read the shipped sources the boards quote: `components/match-flow/faceoff/faceoff-body.tsx` (gap strip, lines 50 to 82), `lib/match-flow/timekeeper-copy.ts` (TK-WG1, TK-AR1, TK-AR2, TK-D1), `lib/moderation/moderation-copy.ts` (timekeeper consent text), `components/match-flow/verdict/rating-moment.tsx` (the three Signal Red tick marks), and `components/highlight-viewer/` (rail, meta line, no title).
- Measured tap target heights of every text link (all 44 px) and the deadline chip styles (bold plus full amber border at 2:00 or less, regular with 70% amber border above).

## verify.py result and interpretation

All nine boards pass: no script errors, minimum font 10 px, no text under 10 px, no overflowing text, no em or en dashes, root size equals `$preview` on every board (00: 1440 x 4272, 01: 3944 x 1591, 02: 3512 x 1557, 03: 3080 x 1513, 04: 3080 x 1745, 05: 3080 x 1413, 06: 3080 x 1531, 07: 4376 x 1511, 08: 3512 x 1637), and the root scroll height equals the root height. The flag link sits 256 px or more from any button on every frame where it appears (the 1000000000 on P-TKS-04 is the sheet frame with no flag link, a sentinel, not a problem). The red count never exceeds one Signal Red button per phone.

The only clip reported is P-TKS-07, phone index 2 (frame 07-3, "Other finish"): 12 rows from Mounted Triangle Armbar to Other Submission run past the bottom of the phone. I confirmed this is intentional: the list sits in the board's only `overflow-y: auto` container, it is the sheet's scroll area, and the annotation says so. Not a defect.

Note for the next run: verify.py counts reds only on `a` and `button` elements with the exact `#E63946` fill, so it cannot see disabled Start (a dimmed red) or the REC tally. I checked those by eye; both are acceptable (disabled primary and a shipped recording indicator).

## Format

Each `.dc.html` has exactly one `<script src="./support.js"></script>` and one `text/x-dc` data script carrying only `$preview`; there are no other scripts and the markup is static. The map's board index links (`P-TKS-01-Find-Timekeeper.dc.html` to `P-TKS-08-Reel-Share.dc.html`) all resolve to real files, and `boards_1.json` / `boards_2.json` list the same ids, files and sizes as the HTML.

## Spec coverage (Round 2), confirmed

- D-2 dropped: no match code, QR, "joined by code" or code entry on any phone. The only hits for "code" and "QR" are annotation lines that say there is no code (P-TKS-00 D-2 card and Not changed list, P-TKS-01 intro and frame 6 note, P-TKS-02 frame 4 note). Frame 6 of P-TKS-01 draws the "nobody here" case as search, pull to refresh, Leave match, and frame 7 draws Keep looking (+5:00).
- Queue: "Pick up to 3. We ask them one at a time." (01-2), 1:00 per ask (SEEN 0:38, SENT 0:52), auto-advance on no or lapse (01-3B), at most 2 from one athlete ("2 OF YOUR 2 PICKS · D. OKAFOR CAN ADD 1"), standby (01-4, 02-2b, 02-2c), seat failure asks the next name and both athletes keep READY (01-5). All row states QUEUED, SENT, SEEN, TIMING (as the seated card), SAID NO, NO ANSWER, STANDBY are present.
- Seat: NOT READY (amber dot), READY (ink check), AWAY (amber dot) only, as the plate's footer slot, identical on 03, 04 and 05-4. CAMERA READY and ON HOLD never appear in the seat. The weight hold appears once, in the status line ("MATCH ON HOLD · WEIGHT CHECK"), and the timekeeper's hold reason is "ON HOLD · WEIGHT CHECK", naming nobody.
- No weights on the timekeeper's phone: none on 02 (J. Cruz frames), 04-6, 05, 06 or the timekeeper frames of 07.
- No rating before or during a match: the picker rows, the incoming challenge prompt (02-5), the face-off and the live band carry no rating. The verdicts keep it (07-4, 07-5, 07-6). The tab header rating on the asked person's Home is the shipped header, not match data.
- Weight trace: "8.0 LBS UNDER PROFILE" amber tag on THEIR STATED WEIGHT (03-2) and the second tap "172.5 to 127.5 lbs: that's 45.0 lbs less. Save?" (01-2b).
- D-12 (03-4, 05-2), D-13 (01-3, 01-3B, 01-4, 03-5), D-14 (08-4, 08-5, 08-6, 08-8), D-15 (01-1), D-16 (06-1 note), D-17 (03-5, 05-4), D-6 refined (04-2 to 04-7), D-10 clarified (07-10), consent by version (02-1, 02-2, 05-6) are drawn as decided.
- B-2: "1.1 LBS APART · SAME DIVISION" under the opponent's stated weight; the TK-WG1 note correctly does not show because the gap is 0, exactly as `faceoff-body.tsx:79` renders it only when `gap > 0`. Literal copy matches TK-WG1.
- B-3: PAUSED · SYNCING (06-2), synced PAUSED (06-3), NOT SYNCED · CHECK YOUR CONNECTION with rollback (06-4), refused after time up (06-6).
- M-9: "RECORD M. REYES WIN BY RNC" (07-1), loser verdict with full-width Dispute result directly under the result and "COUNTS NOW · OPEN TO DISPUTE UNTIL 7:42 PM" (07-5), winner keeps the rating block and one quiet dispute line (07-4).
- M-10: done screen default "KEEP ELO RATED OPEN · 64%", Done secondary with a leave warning (07-7, 07-8), background variant labelled "AFTER A TESTFLIGHT BUILD" (07-9). "About 15 minutes, including the upload." once (02-1, 02-2).
- M-13, MI-1, MI-2, MI-3, MI-7, MI-10, MI-12 (tap ladder 20 to 18 to 16 to 14 with honest attribution and the off-the-happy-path table), N-1, N-2, N-6: drawn and correct.
- P-TKS-08: reel push, viewer with SHARE TO INSTAGRAM, one-time handle sheet, share sheet caption with "Filmed by @jcruz", endcard credit, timekeeper first look, loser reel private, settings opt-out. Consent text in 02-1 is the literal shipped string from `moderation-copy.ts:96`.

## MUST-FIX (blocks publish)

### M1. The boards contradict each other on 30 s AWAY at the face-off

- Boards and frames: P-TKS-03 frame 5; P-TKS-05 frames 1, 2, 3, 5, 6 (the line under Start) and frame 4; P-TKS-00 D-17 card and the "Not changed" list.
- Problem: P-TKS-03 frame 5 says that after 30 s away "it is a seat failure: the next queued name is asked" and the athletes keep READY. P-TKS-05 tells the timekeeper on every face-off frame "Stay in the app. Away for more than 30 s, the match is a no contest.", and its frame 4 note says "After 30 s: timekeeper left = no contest, as shipped (TK-NC1)". The map's D-17 card says "30 s before timekeeper left = no contest" without separating the face-off from the live match. The owner cannot review a rule the page states two ways. The athlete copy for the same AWAY state also differs between the two generators: 03-5 "WAITING FOR J. CRUZ TO COME BACK" plus "You stay ready." and "Ask someone else instead", versus 05-4 "J. CRUZ LEFT THE APP · 0:24 TO COME BACK" plus "You're ready. Nothing else to do." and no swap link.
- Fix: pick one rule and state it identically everywhere. Recommended (it matches the queue decision "if the seat fails (camera denied, left), the next name is asked automatically"): before Start, 30 s away is a seat failure and the next name is asked; after Start, 30 s away is a no contest (A7, D-17). Then: change the timekeeper's face-off line to something like "Stay in the app. Away for more than 30 s, we ask someone else." (keep the no-contest wording for the live screen); make 03-5 and 05-4 use one athlete string and one set of actions (the countdown "0:24 TO COME BACK" is useful, so merge it into the 03-5 version and keep the swap link on both); split the map's D-17 card into "before Start: next name" and "after Start: no contest", and correct the "Not changed" bullet. Flag the rule to the owner as the designer's assumption (see assumptions below).

### M2. Dashed placeholder boxes and annotation text inside phones; dashed "button" chips on the map

- Boards and frames: P-TKS-02 frames 2b, 2c and 4 (a dashed box labelled "HOME (UNCHANGED)" fills the Home screen under the banner); P-TKS-00 tap ladder (the legend chips "removed" and "merged", every struck-through tap chip such as "Confirm lbs" and "Weight looks right, I'm ready", and the amber "Accept and film" chip are dashed boxes).
- Problem: N-3 says no annotation text inside phones, and the owner has said he dislikes dashed boxes, especially ones that look like buttons. "HOME (UNCHANGED)" is an annotation inside a phone drawn as a dashed box. The tap ladder chips represent buttons and are drawn as dashed buttons.
- Fix: on 02, replace the dashed box with a plain solid Home stub (for example a surface-2 block or two greyed shipped Home cards, no label), and put "Home is unchanged" in the frame's annotation. On 00, draw removed taps as solid hairline chips with ink-3 strikethrough text, and merged taps as a solid amber-bordered chip; update the legend the same way.

## SHOULD-FIX

### S1. Decided items are tagged "OWNER DECISION" in red on 04 to 08
- Boards: P-TKS-04 frames 2, 5, 7; P-TKS-05 frames 2, 4; P-TKS-06 frame 1; P-TKS-07 frames 4, 5, 10; P-TKS-08 frames 4, 5, 6, 8.
- Problem: P-TKS-01 to 03 tag these as "DECIDED · D-x" in a neutral box; the gen_2 boards tag the same already-decided items as "OWNER DECISION D-x" in red, which reads as an open ask (only D-9 is still open) and is red text on an annotation tag. The gen_2 boards also number frames "04 · 1" with boxed role tags while gen_1 uses "1 · ATHLETE (M. REYES)".
- Fix: use the gen_1 tag ("DECIDED · D-6", neutral) on every board; optionally align the frame numbering.

### S2. The weight trace tag collides with the flag link
- Board: P-TKS-03 frame 2.
- Problem: "8.0 LBS UNDER PROFILE" sits on the same row as "Opponent's weight looks off?", which wraps to two lines with "off?" alone on the second line; the tag and link nearly touch.
- Fix: put the tag on its own line under "D. OKAFOR · 171.4 LBS" (or under the gap strip) and keep the link on one right-aligned line, as on frame 1.

### S3. B-2's note is never visible
- Board: P-TKS-03 (or the map).
- Problem: the sample is same-division, so the shipped note "Weight gap: the heavier athlete is favoured." is never drawn; the owner asked for B-2 and can only read about it in annotation. The board's gap line also sits inside the opponent card, whereas shipped `faceoff-body.tsx` draws it as its own 32 px strip with hairlines above and below.
- Fix: add one small variant (a cropped plate on 03, or a callout on the map) with a division gap, for example "13.6 LBS APART · 1 DIVISION APART" plus the TK-WG1 note in ink-2. Say in the annotation that the strip moved into the card, or draw it as the shipped strip.

### S4. "J. CRUZ CAN'T FILM YET · ASK SOMEONE ELSE" is only in annotation
- Boards: P-TKS-03 frame 5 copy line, P-TKS-05 frame 5 note.
- Problem: this is an owner-answered Round 2 string (the camera detail in the status line after 20 s) but no phone shows it, nor the NOT READY seat that goes with it.
- Fix: draw it as a variant frame on P-TKS-03 (seat NOT READY, status line in amber, swap link) or replace frame 5's AWAY with a pair.

### S5. The swap is not drawn on the timekeeper's phone
- Board: P-TKS-02 (beside frame 2c).
- Problem: 01-4 says J. Cruz "is told the athletes asked someone else", but no frame shows that notice, and the wording is exactly where blame can leak.
- Fix: draw J. Cruz's quiet release toast with no-blame copy that names nobody, for example "All set. The athletes went with someone else this time. Thanks for being up for it." (owner to confirm the wording).

### S6. Challenge copy does not match D-15 pre-pick
- Boards: P-TKS-02 frame 5; P-TKS-00 Arena copy (TK-AR1) and the Proposed flow card.
- Problem: under D-15 the challenger has usually already queued a timekeeper and the first ask fires the moment the challenge is accepted, but the challenged athlete reads "Accept, then one of you asks a timekeeper.", which suggests nobody has been picked yet.
- Fix: for example "Accept and we ask M. Reyes's timekeeper pick straight away. You can add one too." (with the shipped TK-AR1 fallback when nothing is pre-picked).

### S7. The race frame uses an old live layout
- Board: P-TKS-03 frame 6.
- Problem: the athlete's live screen here is a big display clock "00:03 OF 06:00" with no top band, while P-TKS-06 frame 7 defines the athlete's live screen as the slim top band plus "J. CRUZ RUNS THE CLOCK". The note admits it is simplified, but owner reviewers compare frames.
- Fix: reuse the 06-7 band and bottom strip, keeping the amber race line on top.

### S8. Two REVIEW-3 copy items are not drawn
- Boards: P-TKS-03 frames 1 to 5 and 04 frames 1, 4 (the Record from my phone row); P-TKS-05 frame 1.
- Problem: REVIEW-3 #18 "Record from my phone · Adds your angle to the reel" (default to last choice) and #21 the static "10 MIN TO START" before the 3:00 no-contest chip are listed as items to draw; the row says only "Record from my phone OFF" and the timekeeper face-off shows no time at all before 3:00.
- Fix: add the helper line to the row and a quiet "10 MIN TO START" on 05-1, or record in the annotation that they were declined and why.

### S9. The flagged athlete's wait copy covers only one answer
- Board: P-TKS-04 frame 4.
- Problem: "If they don't choose in 2:00, the match goes on at your new weight." is wrong when the athlete tapped "My weight is right: 171.4 lbs".
- Fix: add the variant "the match goes on at 171.4 lbs." in the copy line, or make the sentence weight-neutral ("at the weight you gave").

### S10. Frame 5 of P-TKS-01 is labelled "AT THE FACE-OFF" but shows the finder
- Board: P-TKS-01 frame 5.
- Problem: the label says the athletes are at the face-off; the phone shows the "FIND A TIMEKEEPER" header and the note says they return to the face-off when S. Patel accepts.
- Fix: relabel "BOTH ATHLETES, BACK IN THE FINDER" (or draw it as the face-off with the seat footer reading the next name).

### S11. Footer text touches the phone edge
- Board: P-TKS-05 frame 6.
- Problem: "Stay in the app. Away for more than 30 s, the match is a no contest." wraps to a second line that sits on the bottom border of the phone (the extra consent rows push it down). verify.py does not catch it because the text does not overflow.
- Fix: shorten the line (also needed for M1) or tighten the spacing above Start.

### S12. The burned-in reel title reads as viewer UI
- Board: P-TKS-08 frames 2, 3, 7.
- Problem: "M. REYES / WON BY RNC" and "D. OKAFOR / MATCH VS M. REYES" sit where an overlay title would go. `gen_2.py` `reel_stage` means it as burned-in reel content (spec 020), but the shipped viewer has no title line (`viewer-meta.tsx`, "No title line (spec 020 D)"), so a reader will think the title came back.
- Fix: draw it inside the reel stand-in with the reel's own styling and add "burned into the reel (spec 020)" to the annotation.

### S13. Status text in button-shaped boxes
- Board: P-TKS-02 frame 3 ("YOUR PHONE IS ASKING") and frame 3b ("OPENING THE FACE-OFF").
- Problem: non-interactive status text in a full-width bordered box the size of a button looks tappable.
- Fix: plain centred status line without the border (06-7's "J. CRUZ RUNS THE CLOCK" strip is shipped, so leave it).

## Designer assumptions: judgement

1. The flagged athlete's Submit (or "My weight is right") also marks them ready. Reasonable: they have just acted on their weight, and it matches 03-1b's "Save and ready", so it saves a tap without hiding anything (the flagger still decides). Flag to the owner as a one-line confirmation, not a blocker.
2. 30 s AWAY at the face-off counts as a seat failure (next name asked) rather than a no contest. Reasonable and better for the athletes, and it follows the owner's queue answer. But the boards currently contradict it (M1), so it must be stated once and flagged to the owner explicitly as a designer call that differs from the shipped TK-NC1 behaviour before Start.
3. "Not now" removes the standby person from the queue. Reasonable. Flag the follow-on: whether the next queued name becomes standby at once (the boards do not say).
4. The swap tells J. Cruz the athletes asked someone else. Reasonable (he has to be released from a seat he may be setting up), but it is the one place blame can leak, so flag the wording to the owner and draw it (S5). It also reintroduces a "withdrawal notice", which the queue rationale says the design avoids; say why this one is different (it happens once, after he was seated).
5. A full-width SHARE TO INSTAGRAM bar on reel arrival, replacing the shipped rail button for that view only. Reasonable for the winner payoff and it stays one Signal Red per surface, but flag it: the same viewer would have two layouts (bar from the push, rail later), which the owner should accept knowingly, and the open house-account question on P-TKS-08 interacts with it.

## Items checked and found clean

Cross-board names, weights and times agree (M. Reyes 172.5, D. Okafor 171.4, profile 179.4, re-weigh 173.0, edit 175.0, gap strips 1.1 / 2.5 / 0.5, finish 04:12 RNC, dispute and edit windows 7:42 PM, rating 1512 to 1526 +14 used in the verdict and the share caption). The map's tap ladder matches the boards (Ask J. Cruz + 1, Ready at 172.5 lbs, Ready at 171.4 lbs, Record M. Reyes win by RNC). Gain Green appears only on LIVE and rating gains; amber marks pending, paused, hold, trace and deadline states; destructive actions are negative-token text, never a red fill; the three red tick marks by the winner's rating are the shipped `rating-moment.tsx` tap marks. No AI vendor names, no kg, no em or en dashes. All text links are 44 px tall.

## Re-check (Dec 1, 2026, after both designers' fixes)

### Verdict: PUBLISH

Both MUST-FIX items are closed, the 30 s away rule and the AWAY strings now read the same on every board, no dashed boxes remain, and I found no regressions. The items left below are minor and do not block owner review.

### What I re-ran and viewed

- `python3 _scratch/verify.py`: all nine boards pass. There are no script errors, the minimum font is 10 px, there is no small or overflowing text, and there are no em or en dashes. Root size equals `$preview` on every board, and the root scroll height equals the root height. Three boards grew to make room for the new frames and notes: 00 is now 1440 x 4462, 03 is 3080 x 1709, 05 is 3080 x 1501, 06 is 3080 x 1599 and 08 is 3512 x 1705. `boards_1.json` and `boards_2.json` match the new sizes. The one clip reported is still P-TKS-07 frame 3, the intentional "Other finish" scroll list.
- The flag-gap check now prints the 1000000000 sentinel on 03 and 04. This is a limit of the script, not a defect. The gen_2 primary buttons are now `<button>` elements, which verify.py's selector does not count, and the 03 frames that show the flag link have no Ready button. Viewed by eye, the flag link sits well over 24 px from any button on every frame. The script's selector should be widened before the next round.
- Format: each board has exactly one `<script src="./support.js"></script>` and static markup.
- Greps across all nine files: the word "dashed" appears in no markup (the one hit on 04 is the annotation sentence "no dashed border"). "Code" and "QR" appear only in annotation lines that say there is no code. The only "OWNER DECISION" left is the map's heading "Binding owner decisions (Nov 30)", which is correct.
- I viewed every frame of 05 and 08; 03 frames 1 to 6, including 5 and 5b; 02 frames 1 to 5, including 2b, 2c, 3 and 3b; the whole map; 01 frames 5 to 7; and the tags and labels on 04, 06 and 07.

### M1 (30 s away): closed

- **The rule is stated once and the same way everywhere.** Before Start, 30 s away is a seat failure: the next queued name is asked and both athletes stay READY. After Start, it is a no contest. The places that say so:
  - P-TKS-03 frame 5, tagged "DESIGNER ASSUMPTION · BEFORE START";
  - P-TKS-05 frames 1 and 4;
  - P-TKS-06 frame 1 (the after-Start half);
  - P-TKS-01 frame 5;
  - the map's two D-17 cards ("Before Start: 30 s away, we ask the next name", tagged as a designer assumption, and "After Start: 30 s away, no contest");
  - the map's "Not changed" list and the off-the-happy-path row.
- **The timekeeper's line under Start is identical on all five face-off frames (05-1, 05-2, 05-3, 05-5, 05-6):** "Stay in the app. Away for more than 30 s, we ask someone else." It no longer touches the bottom edge on 05-6.
- **The athlete AWAY state is identical on P-TKS-03 frame 5 and P-TKS-05 frame 4:**
  - seat "TIMED BY J. CRUZ · AWAY" (amber dot);
  - status "WAITING FOR J. CRUZ · 0:24 TO COME BACK" (amber);
  - "You stay ready.";
  - "Ask someone else instead".
- **The camera variant is now drawn as P-TKS-03 frame 5b:** seat NOT READY, status "J. CRUZ CAN'T FILM YET · ASK SOMEONE ELSE", the same two lines underneath.

### M2 (dashed boxes, annotation inside phones): closed

- P-TKS-02 frames 2b, 2c and 4: the "HOME (UNCHANGED)" dashed box is gone. The space below each banner or toast is now three plain, solid surface blocks with no label, and "Home below is unchanged" has moved to the annotation.
- P-TKS-00 tap ladder:
  - removed taps are solid hairline chips with struck-through ink-3 text;
  - "merged" and "Accept and film" are solid amber-bordered chips;
  - OS prompts are solid chips in italic;
  - the legend matches.

### SHOULD-FIX items from the first pass

- **S1:** every gen_2 board now uses the neutral "DECIDED · D-x" tag. D-9 is the only item still marked open.
- **S2:** 03-2 puts the trace tag on its own line, with the flag link on one line under it.
- **S3:** the map has a "Weight gap strip (A28, B-2)" panel. It shows the same-division sample and a one-division variant ("13.6 LBS APART · 1 DIVISION APART" with "Weight gap: the heavier athlete is favoured."); 186.1 minus 172.5 is 13.6, so the numbers are correct.
- **S4:** the camera variant is drawn as 03-5b.
- **S5:** 02-2c is J. Cruz's swap release: "All set. The athletes went with someone else this time. Thanks for being up for it." It names nobody, and the wording is marked for the owner to confirm.
- **S6:** 02-5 and the map's Arena copy show both versions of TK-AR1. With a pre-pick: "Accept and we ask M. Reyes's timekeeper pick straight away. You can add one too." Without one: "Accept, then one of you asks a timekeeper."
- **S7:** 03-6 reuses the 06-7 band and bottom strip, with the amber race strip under the band.
- **S8:**
  - every "Record from my phone" row on 03, 04 and 05 has "Adds your angle to the reel";
  - 05 shows a static "10 MIN TO START" above the plate until the 3:00 no-contest chip takes its place.
- **S9:** 04-4 reads "the match goes on at the weight you gave."
- **S10:** 01-5 is labelled "BOTH ATHLETES, BACK IN THE FINDER".
- **S11:** fixed.
- **S12:** on 08 the name and result sit inside the reel stand-in, under a faint "ELO RATED / REEL VIDEO" mark, and the notes say they are burned in (spec 020) and that the viewer adds no title.
- **S13:** 02-3 and 02-3b show plain status lines, not boxes.
- **Assumption 3:** the follow-on is now answered on 02-2b. When S. Patel taps Not now, the next queued name becomes standby at once, marked as a designer assumption.

### Remaining items (minor, none blocks publishing)

1. On the map, the D-17 "After Start" card ends with "the seat shows AWAY on both athletes' phones meanwhile". After Start, the athletes are on the live screen, which has no seat. Either draw how the athletes' live band shows the grace (for example an amber "J. CRUZ LEFT THE APP · 0:24" line under the band), or reword the card to "the athletes' live screen says so meanwhile". This is a small wording fix and can ride the next edit.
2. The 05-4 annotation tags this frame "NEW · DECIDED · D-17", while 03-5 tags the same state "DESIGNER ASSUMPTION · BEFORE START". Both annotations explain the rule correctly; matching the tag would only make it tidier.
3. The media stand-in labels ("CAMERA", "REEL VIDEO") are still inside the phones. They mark where live video goes and are not review notes, so I accept them.
4. The flag-gap check in verify.py should also count `button[data-cta]` elements, so the next round can measure the flag link's distance on the gen_2 boards.

### Still to raise with the owner

The designer's calls still need the owner's confirmation:
- 30 s away before Start asks the next name (a change from shipped TK-NC1);
- the flagged athlete's Submit also marks them ready;
- Not now drops the standby person, and the next queued name becomes standby;
- the wording of the swap release toast;
- the full-width share bar when arriving from the push, while later views keep the rail.
The house-account question and D-9 stay open as the boards say.
