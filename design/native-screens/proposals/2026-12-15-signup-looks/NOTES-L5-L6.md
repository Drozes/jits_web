# Notes: L5 "Belt Up" and L6 "Corner Coach" (2026-12-15)

Builder notes for the two looks drawn in this slice. Fourteen board files live in `project/` (`L5-00-Cover` to `L5-06-Youre-In`, `L6-00-Cover` to `L6-06-Youre-In`); sizes are in `SIZES-L5-L6.json`. Nothing was published, and `canvas.json` and `Main.dc.html` were not touched.

## Fonts

- L5 Belt Up: Archivo (variable, weights 800 and 900, set wide with `font-stretch` 112% for titles and 125% for the 1500 numeral and the cover title), DM Sans 400 to 700 for body, inputs, buttons and caps labels, and Bebas Neue for the ELO RATED wordmark only.
- L6 Corner Coach: Inter 400 to 800 for everything in the thread, and Bebas Neue for the ER monogram badge and the ELO RATED wordmark.
- Status bar, the iOS number pad and nothing else use the system font, as iOS would.
- All fonts load from one Google Fonts css2 link per board. Every board rendered with its fonts loaded in headless Chrome.

## How each look carries the fixed rules

- One red button per screen. On Welcome the red button is "Continue with email", because Apple's and Google's sign-in buttons must follow their own brand styles (white or black for Apple, neutral for Google). On the L6 keyboard board the single red button is the "Next" send button riding on the keyboard.
- Agreement: the waiver line is on screen in full and verbatim, "Section 5" is a link, both boxes are unticked (no `checked` attribute anywhere), and "Agree and continue" is drawn in its disabled look: a dimmed red fill (`#66252B` on L5, `#641F24` on L6) with a light label that still reads at 7:1, plus a hint above it ("Tick both boxes to earn your first stripe." on L5, "Tick both boxes to continue." on L6). "We save the version you accept and the time." sits under the boxes.
- L6 consent card: full width (it breaks out of the bubble column on purpose), its own heading "The agreement", the waiver under an "Injury waiver" label at 16 px, both boxes as 48 px rows, the save note, and the disabled CTA pinned in the tray. It carries everything the dedicated L5 screen does.
- You step (both looks): Google-preset portrait drawn with SVG shapes only, "From your Google account", Change photo and Remove (44 px tall), Alex and Moreau prefilled, Mar 14, 1996, and "You must be at least 18 to compete."
- Your game (both looks): number pad up (250 px, top at y 594), the CTA riding directly above it (L5: full-width Continue bar 518 to 594; L6: composer with the weight input and red Next), weight focused with a drawn caret and an "lbs" suffix, gender Male selected, Instagram "@alexmoreau" marked optional.
- Gym: "Use my location" fills Toronto, ON; Toronto BJJ Academy is selected; "Free agent (no gym)" is offered; unlisted gyms get "Add your gym" (L5) or "Add it" (L6).
- You're in: 1500 as the starting number, "Get told when someone challenges you", red "Turn on notifications", and "Not now".
- Selected states never use red: L5 turns a chosen chip or row cotton white with black type; L6 uses chalk chips and the plate-bright row with a chalk check, as the current app does.
- Contrast was checked by script: secondary text 5.65:1 or higher on every ground it sits on, the red CTA label 4.6:1, keypad labels 7:1 or higher, and the radio outline (non-text) 3.29:1.
- L6 "saved" chips use a chalk check, not green: the repo's colour rules keep green for rating gains, wins and LIVE only.

## Belt accuracy (L5)

The adult belt graphic is a white belt with a black rank bar near one end and white stripe tape on the bar, which is how a white belt is worn. Four stripe slots sit evenly across the bar; earned stripes are solid white tape, the stripe being earned is a dashed outline, and the slots still to come are faint outlines. The bar is drawn black (never red, which is for black belts). The tied belt on You're In shows a knot with two tails, and the bar with four stripes sits on one tail. The cover says plainly that this is signup progress, not rank: everyone ties on the same white belt here, and it never claims or shows anyone's real rank.

## Anything invented (copy and small facts not in the brief)

- L5 copy: "Four steps. Four stripes.", "Before you step on the mat", "Put your name on it", "Your game", "Where you train", "Four stripes. Belt tied.", "You're in, Alex", "Tick both boxes to earn your first stripe.", "Filled from your location.", "Search gyms in Toronto" (placeholder), "Not listed? Add your gym", and the three value lines on Welcome (ranked matches recorded on video, an Elo rating that moves with every result, highlight reels of your wins), all describing real features.
- L6 copy: the coach's lines ("Hey, I'm your corner.", "Got your photo and name from Google. Look right?", "Got an Instagram? It's optional.", "Found you: Toronto, ON. Which gym is home?", and so on), the tagline under the wordmark "Ranked jiu-jitsu, on video", and the saved chips ("Agreement saved", "Photo, name and birthday saved", "Brackets and weight saved", "Home gym saved").
- Both: "iOS asks for permission next. You can change it in Settings any time." on the notification card, and "Every new athlete starts at 1500" (1500 is real).
- No other stats, names, gyms or users were invented. Gym search shows no other gym names on purpose.

## Open issues and risks

1. Two board files are well over the ~12,000-character guide: the covers (`L5-00-Cover` about 19,300 characters, `L6-00-Cover` about 24,400) because of the palette grid and the mini-phone flow strip. Phone boards run 6,000 to 12,400 (L6 Your game is the largest at about 12,400 because of the keyboard markup). If the canvas struggles, the flow strip is the first thing to simplify.
2. L5 tells every athlete they tie on a white belt. A coloured or black belt athlete may find that a little cheeky. If the owner likes the look, a later round could ask the athlete's real belt and colour the graphic to match, but that would turn the graphic into a rank claim, which this brief rules out.
3. Where stripes start on the bar varies between gyms and brands; the boards space them evenly across the bar and fill left to right so the progress reads naturally.
4. L6 depends on a chat layout that scrolls; each board shows the thread scrolled to the current question with a "saved" chip standing in for the earlier answers. A real build needs a decision on whether earlier answers stay editable in the thread or only through Back.
5. The L6 Welcome puts the red button on email for the same brand reason as L5. If the owner wants red on the most likely path, it would have to be a non-branded "Get started" before the sign-in choice, which adds a tap.
6. Both looks depart from the current brand book on purpose, because this round explores look and feel: L5 shows a selected item as cotton white with black type (the app uses plate-bright with an ink check), and L6 uses pill buttons and 18 px bubble corners (the app's rule is sharp corners, 3 px buttons, 8 px at most). Whichever look is chosen, the brand book or the look must be brought into line.
7. The visually hidden weight label on `L6-04-Your-Game` is intentional (the coach's question is the visible label); the overflow checker flags it, and that flag can be ignored.

## Render check

Every board was loaded in headless Chromium (Playwright 1.60) with the `support.js` tag removed, at 2x, with fonts loaded, and checked by script for elements outside the root, text overflow and text under 10 px, then inspected by eye. Screenshots: `/private/tmp/claude-501/s/069055864610/scratchpad/looks-shots/L5-*.png` and `L6-*.png`. The generator scripts are in `/private/tmp/claude-501/s/069055864610/scratchpad/l5l6/` (`gen_l5.py`, `gen_l6.py`, `common.py`, `render.mjs`); the board files are the source of truth, and the scripts are only a convenience for regenerating them.
