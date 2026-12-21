# Review fixes: six signup looks (2026-12-15)

This round applies the review fixes to the six looks. Nothing was published or committed, and `project/Main.dc.html` and `project/canvas.json` were not touched (checked byte for byte against a backup taken before the work).

## How the boards were changed: generator or direct edit

All six looks were changed through their **generators**, not by editing the HTML by hand. Before any edit, every generator was run and its output was compared with the existing boards: all 42 boards came out byte for byte identical, so the generators are a faithful source. After the edits, every generator was run a second time and the output was compared again with the edited boards. All of them matched, so regenerating reproduces the current HTML exactly.

| Look | Generator | Method |
| --- | --- | --- |
| L1 Fight Night | `generators/l1l2/l1.py` (plus `common.py`) | Generator |
| L2 Broadcast | `generators/l1l2/l2.py` | Generator |
| L3 Mat Room | `generators/l3l4/l3.py`, `generators/l3l4/common.py` | Generator |
| L4 Clean Light | `generators/l3l4/l4.py` | Generator |
| L5 Belt Up | `generators/l5l6/gen_l5.py` | Generator |
| L6 Corner Coach | `generators/l5l6/gen_l6.py` | Generator |

Generator paths: all six generators already wrote their boards to this folder's `project/`. The only output that pointed at a scratch folder was `generators/l1l2/run.py`, which wrote `sizes.json` into the session scratchpad. It now writes `generators/l1l2/sizes.json` next to itself. Screenshot and temporary render paths in `run.py`, `l3l4/shot.py`, `l5l6/render.mjs` and `l5l6/montage.mjs` still point at the scratchpad. That is on purpose, because screenshots do not belong in the repo.

To regenerate: for L1 and L2, run `python3 -c "import sys; sys.path.insert(0,'.'); import l1,l2; s={}; l1.build(s); l2.build(s)"` in `generators/l1l2` (`run.py` also renders screenshots). For L3 and L4, run `python3 l3.py` and `python3 l4.py` in `generators/l3l4`. For L5 and L6, run `python3 gen_l5.py` and `python3 gen_l6.py` in `generators/l5l6`.

## Fixes

### L1 and L2

1. **Disabled "Agree and continue" (L1-02, L2-02).** The 40% opacity was removed. The button now has a solid dimmed fill, `#4A1A1F`. The label is `#F3C9CC` on L1 (9.6:1) and `#D9B8B5` on L2 (7.9:1). The `disabled` attribute is kept. Changed `cta()` in `l1.py` and `l2.py`, and added the constants `DIM_BG` and `DIM_FG`.
2. **Cover flow strip (L1-00, L2-00).** The bar on the Welcome mini is now bone `#F3EEE6` on L1 and ice white `#E8EDF6` on L2, and the other five minis stay red. Under each strip there is a new line, "Welcome has no red button: Apple leads, Google and email follow." (L1: Ash on Black, 7.8:1. L2: Steel on Night, 8.0:1.) The cover heights grew to fit:
   - L1-00-Cover: 1630 to **1660**.
   - L2-00-Cover: 1420 to **1450**.
   - `$preview`, `COVER_H`, `SIZES-L1-L2.json` and `generators/l1l2/sizes.json` were all updated.
3. **Sign in hit area (L1-01, L2-01).** "Sign in" is now an `inline-block` link with `padding: 12px 6px` and `margin: -12px -6px`, which gives a 56 to 59 x 44 px hit area while the text line keeps its own height. The paragraph margins went from `0 0 6px` to `4px 0 12px` on L1, and from `0` to `4px 0 6px` on L2, so the hit area does not overlap "Continue with email" or reach far into the home indicator strip. The rest of the button stack moves up by 10 px. To keep L1-01 from overflowing, the bill on the Welcome screen sits 5 px higher (its top margin went from 12 to 7 px).
4. **L2's own broadcast components (L2-04, L2-05).**
   - L2-04, weight: drawn as a broadcast lower third. An ice name tab reads "WEIGH-IN" (Plex Mono, Night on Ice, 13.1:1). It sits on a `#172033` value bar with "165" (Plex Mono 38 px, 14.5:1), the ice caret and "LBS" (Plex Mono, Ice on Bar, 10.8:1). Under the bar, a sub-strip carries "Used for weight class matching." (7.4:1).
   - L2-04, gender: a two-segment scoreboard toggle, 46 px tall. It is one bar with a divider. The selected side has a Bar fill, a 3 px ice top edge and a lit ice lamp square. The unselected side has a Panel fill, Steel text (7.4:1) and an unlit lamp. Red is never used for the selection.
   - L2-04, layout: the keypad, the Instagram field and all fixed content are unchanged. The column gap went from 14 to 12 px so everything still fits. After rendering, the red Continue sits directly above the keypad, with nothing clipped.
   - L2-05, gym options: drawn as scoreboard rows inside one bordered board, with a "HOME GYM" header strip. The picked row has a 4 px ice edge, a Bar fill and a mono "SELECTED" tag on ice at the right (13.1:1). The square check is gone. "Free agent (no gym)" is an unselected row in the same board, and "Gym not listed? Add it" stays below it.
5. **Rating caption (L2-02 to L2-05).** The rating column on the athlete card now has a small caption, "Your starting rating" (Plex Sans 10 px, Steel on Bar, 6.6:1), under the building readout. This is the full card on Agreement, You and Gym, and the compact card on Your game, which grew from 52 to 60 px tall to fit the two-line caption.

### L3

6. **L3-04 caret and spacing.**
   - The weight input is now sized in `ch` with tabular figures (`width:3ch`). The caret's negative margin cancels the flex gap, so the caret sits immediately after "165". This was checked in a 2x crop.
   - The content's top padding went from 4 to 14 px, about 10 px more space above the h1. The CTA, which sits at a fixed top of 487 px, still clears the Instagram field.
7. **L3-01 and L3-03.**
   - L3-01: the two coloured marker pills on the whiteboard ledge were removed. The plain ledge stays.
   - L3-03: the portrait stand-in now uses neutral warm greys: face `#B8A894`, hair `#6B5E51`, neck `#A3927D` and shoulders `#8A7B6B` (the old shoulders were blue grey). `portrait()` in `l3l4/common.py` gained colour parameters, with defaults equal to the old colours, so L4's portrait is unchanged.
   - Small addition: the photo block on the L3 cover's "03 You" mini went from `#55667A` to `#8A7B6B` to match the new portrait.
   - L3-01 Sign in (item 3 for L3): the link is an `inline-block` with `line-height 20px`, `padding 12px 6px` and `margin 0 -6px` (61 x 44 px). Its paragraph went from 40 to 44 px tall, and the button stack's bottom offset went from 30 to 28 px. Net shift: 2 px.

### L4, L5 and L6

8. **L4-04 gender segments.** The segments went from 40 to 44 px tall. The track is 48 px.
9. **L4-02 checkboxes.** Drawn as rounded squares, 22 x 22 with a 6 px radius (they were 26 px circles). A 2 px side margin keeps the 26 px column, so the indented divider still lines up. The edge colour is `#86868B` (3.6:1, non-text).
10. **L4-06 copy.** The line now reads "Every new athlete starts at 1500. Win ranked matches and your number climbs."
11. **L4-05 location order.** The City group now starts with the "Use my location" action, with its arrow icon. Below it is the filled result, "Toronto, ON" with "From your location", led by an ink check that marks it as filled.
12. **L4-00 cover principle.** "Air over ornament" now reads: "White space, hairlines and grouped fills do the structure. No shadows, no gradients. Icons only where they label something." The cover height stays 1650 (content ends at 1625).
13. **Consent headlines.**
    - L4-02: "One quick agreement". The subline changed from "Two quick checks..." to "Two checks. The full Terms are always one tap away." so "quick" is not used twice.
    - L5-02: "Tie on the rules".
    - L6-02: the coach's message now reads "You're signed in. Before we roll, read this."
    - L1 and L3 keep "Before you step on the mat". No L4, L5 or L6 board still contains that phrase.

Item 3 (Sign in) for L4, L5 and L6:
- L4-01: the same treatment as L3-01 (61 x 44 px).
- L5-01 and L6-01: the paragraph was already 44 px tall, so only the link changed (`inline-block`, `line-height 20px`, `padding 12px 6px`, `margin 0 -6px`). The hit areas are 60 x 44 and 58 x 44 px, and nothing moves.

## Files changed

Boards in `project/` (23):
- L1: `L1-00-Cover`, `L1-01-Welcome`, `L1-02-Agreement`
- L2: `L2-00-Cover`, `L2-01-Welcome`, `L2-02-Agreement`, `L2-03-You`, `L2-04-Your-Game`, `L2-05-Gym`
- L3: `L3-00-Cover`, `L3-01-Welcome`, `L3-03-You`, `L3-04-Your-Game`
- L4: `L4-00-Cover`, `L4-01-Welcome`, `L4-02-Agreement`, `L4-04-Your-Game`, `L4-05-Gym`, `L4-06-Youre-In`
- L5: `L5-01-Welcome`, `L5-02-Agreement`
- L6: `L6-01-Welcome`, `L6-02-Agreement`

Generators:
- `generators/l1l2/l1.py`, `l2.py`, `run.py`, `sizes.json`
- `generators/l3l4/common.py`, `l3.py`, `l4.py`
- `generators/l5l6/gen_l5.py`, `gen_l6.py`

Sizes: `SIZES-L1-L2.json` (two cover heights). `SIZES-L3-L4.json` and `SIZES-L5-L6.json` did not need changes.

## Checks

- **Render.** Every changed board was rendered in headless Chrome (support.js tag removed for the check, 2x) to `/private/tmp/claude-501/s/069055864610/scratchpad/looks-shots-fix/`, and each one was looked at by eye.
- **Root size.** The computed root size equals `$preview` on all 23 changed boards. A static scan of all 42 boards confirms the root style matches `$preview` everywhere.
- **Clipping.** No element goes past the frame and nothing is clipped, apart from two cases that were already in the original boards before this round:
  - L3-00-Cover has a 2 px horizontal clip inside one flow mini.
  - L5's belt graphic bleeds off the left edge on purpose (the root has overflow hidden).
- **Keyboard boards.** On L2-04, L3-04 and L4-04 the CTA rides directly above the keypad.
- **Fixed content.** The waiver line is verbatim with the Section 5 link, both boxes are unticked, the sample data is unchanged and there is no invented stat.
- **Static scan (all 42 boards).**
  - The `<script src="./support.js"></script>` line appears exactly once in every board.
  - No em or en dashes (characters or entities).
  - At most one enabled Signal Red filled button per phone board, and zero on the Agreement and L1/L2 Welcome boards.
  - No opacity-dimmed buttons remain.
- **Contrast.** Every changed text element is 4.5:1 or better (ratios are listed with each fix above). The lowest new text pairing is L4 Ink 3 on Fill at 4.6:1, which was not changed.

## Open notes

- L2-04 is now 15.8k characters (it was 14.6k) and L2-05 is 12.7k. Both are over the ~12k guide, mostly because of keypad and row markup.
- The `__pycache__` folders under `generators/` were deleted after the generators ran. They were only Python bytecode caches copied from the scratchpad.
