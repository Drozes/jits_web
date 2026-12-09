# Proposed (Dec 9 Stories viewer): boards, decisions, open questions

Status: **PROPOSED, PREPARED, NOT PUBLISHED, NOT YET REVIEWED.** Boards for a new canvas page
"Proposed (Dec 9 Stories viewer)" on "ELO RATED Native Screens"
(https://claude.ai/artifact/PJWm2WeqsG56HS13jHsd5D), drawn against canvas version `1796856766-7d51`.
Nothing is published until an independent reviewer has checked the boards (workspace CLAUDE.md
section 5) and the coordinator publishes them.

Decision (Mattie, 2026-12-09): replace the vertical Reels-style highlight viewer with "Option B: Flat
Stories". Interactive prototype (Option B column): https://claude.ai/artifact/QuHauXrqUXLHNU7M1dcdwz.
This reverses the vertical paging of `specs/matches-tab/spec.md` section 8.3. Current app boards it
would replace once shipped: 34 Highlight viewer and 34b Highlight viewer, public; Main (Home) changes
only in its rings.

## Behaviour drawn

- Each reel is one story segment; the story is the Home Highlights row in feed order, starting at the
  tapped reel and running into later feed pages.
- Horizontal, interactive 3D cube between reels (commit past 25% or on a flick, else spring back).
- Tap the right two thirds for the next reel, the left third for the previous one (reel 1 restarts).
- Hold pauses and fades every overlay; release resumes.
- Segmented progress bars at the top, a sliding window of 10 (current reel held at slot 6, edge bars
  faded when more exist); the 2 pt bottom bar is removed.
- Reels play once and auto-advance; no loop. The next page is preloaded (no spinner); the viewer closes
  only when there is truly nothing more.
- Zoom open from the tile; swipe down (or X, or back) shrinks the card back into the tile of the reel you
  are on; Home's row follows the last watched reel.
- Every watched reel loses its ring, other athletes' reels included.
- Sound on by default, last mute choice remembered per device (shipped). Right rail kept: Share (Signal
  Red) on your own reels, Save, Improve; Report only on others'. Mute top right, Close top left (both
  10 pt lower to make room for the bars).

## Files

| File | What it is |
|---|---|
| `project/P-SV-*.dc.html` | 13 board files (Design type format: the exact `support.js` line, root size equal to the board's w/h and `$preview`, static markup only; 390 px dark, the map is 1440 px). |
| `gen.py` | Writes every board and `boards.json`. Edit boards here, never the output. |
| `measure.sh` | Measures each board's natural height with headless Chrome into `heights.json`. |
| `heights.json` | Measured heights used by the final generator pass. |
| `boards.json` | File, title, w and h of every board (read by `build_canvas.py`). |
| `build_canvas.py` | Merges the page into a FRESH copy of `project/canvas.json`: adds page `stories-viewer`, the 13 boards, row notes `sv-row-0..3` and order entries; refuses on any id collision; every other key is copied unchanged. |
| `COPY-DECK.md` | Every string on the boards: new (C-SV1 to C-SV4), retired (C-V1, C-V2), unchanged with its source. |
| `src/Main.dc.html`, `src/34-Highlight-Viewer.dc.html`, `src/34b-Highlight-Viewer-Public.dc.html` | Snapshots of the live Current app boards at `1796856766-7d51`. The Home frames are rebuilt from `src/Main.dc.html` (header, Recent Activity, tab bar byte for byte; only the Highlights row is redrawn). 34 and 34b are the chrome reference. |

Regenerate: `python3 gen.py && ./measure.sh && python3 gen.py heights.json`, then
`python3 build_canvas.py <fresh canvas.json> <out canvas.json>`.

## Boards

| Board | One line |
|---|---|
| `P-SV-00-Map` | Map: decision, 7-step flow, gesture map, what changes, what stays, board list, assumptions, open questions. |
| `P-SV-01-Home-Row-Tap` | Home row tap: press scale on the tapped tile, ring on every unwatched reel (public ones included). |
| `P-SV-02-Zoom-Open` | Zoom open from the tile, mid frame: poster card growing over dimming Home, chrome not yet shown. |
| `P-SV-03-Viewer-Own` | Your own reel: segmented bars, X top left, mute top right, rail with red Share, Save, Improve, first-open hint. |
| `P-SV-04-Viewer-Friend` | A friend's reel: subject line with FRIEND tag, Report only, no rail scrim. |
| `P-SV-05-Tap-Zones` | Tap zones annotated: left third back, right two thirds next, top band and controls excluded. |
| `P-SV-06-Cube-Swipe` | Cube mid transition (about 40%) from reel 3 to reel 4. |
| `P-SV-07-Hold-To-Pause` | Hold to pause: every overlay hidden. |
| `P-SV-08-Swipe-Down-Dismiss` | Swipe down mid drag: card shrinking over dimmed Home, row already scrolled to the empty target slot. |
| `P-SV-09-Home-After-Close` | Home after close: row follows the last watched reel, watched rings cleared including public reels. |
| `P-SV-10-Next-Page-And-End` | Next page preloaded (window of 10 bars, faded edges, no spinner) and the end of the story (auto close). |
| `P-SV-11-Accessibility` | VoiceOver focus order and actions, no auto-advance under VoiceOver, Reduce Motion substitutes. |
| `P-SV-12-Playback-Error` | Reel fails: shipped message and Try again, plus "Skipping in a moment" auto-skip after 3 s. |

Layout on the page: the map at (0, 0); three rows of four boards at a 510 px pitch (390 + 120 gap),
340 px between rows with a title note 280 px above each row (same rule as the Nov 30 page).

## Annotation style

Numbered ink marks (20 px, void numerals) on the frames, keyed to a legend under each frame; dashed ink
outlines for zones and finger positions. These are proposal annotations, never app UI, and live only on
this proposed page (no sticky notes on Current app).

## Assumptions

1. The story is the Home feed list itself, starting at the tapped reel.
2. Watched = on screen and playing for at least 1 s.
3. Window of 10 bars, current reel at slot 6, edge bars at 40% when more exist.
4. Next page requested with 3 reels left; the last loaded reel holds on its last frame if the page is late; a failed page ends the story.
5. No haptics in the viewer; VoiceOver turns auto-advance off.
6. Timings (320 ms open, 200 ms fades, 25% or 500 pt/s cube commit, 120 pt or 800 pt/s dismiss) come from the prototype and platform norms and are to be tuned on device.

## Open questions

1. Where does the seen state for other athletes' reels live: device only, or a new server record (public reels make no own-only calls today)?
2. Matches tab carousel: same Stories viewer, or keep the vertical pager there? Drawn as Stories wherever the viewer opens from a row.
3. Keep an end-of-story moment (C-V2 as a Home toast after the auto close), or close silently as drawn?
4. Should auto-advance wait after your own reel so Share gets a beat?
5. Is the 3 s auto-skip on error right?
6. Which epic carries the build (mobile, plus jr_be if Q1 needs a server record)?
