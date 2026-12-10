# Proposed (Dec 9 Stories viewer): boards, decisions, open points

Status: **PROPOSED, PREPARED, NOT PUBLISHED, NOT YET REVIEWED.** Boards for a new canvas page
"Proposed (Dec 9 Stories viewer)" on "ELO RATED Native Screens"
(https://claude.ai/artifact/PJWm2WeqsG56HS13jHsd5D), drawn against canvas version `1796856766-7d51`.
Nothing is published until an independent reviewer has checked the boards (workspace CLAUDE.md
section 5) and the coordinator publishes them.

Decision (Mattie, 2026-12-09): replace the vertical Reels-style highlight viewer with "Option B: Flat
Stories", everywhere the viewer opens, and go straight to build. Prototype (Option B column):
https://claude.ai/artifact/QuHauXrqUXLHNU7M1dcdwz.

**Spec:** `specs/matches-tab/spec.md` sections 2.4, 8, 17.4 (S1 to S41) and 21, as amended 2026-12-09
(branch `spec/stories-viewer`, commit `36863f89`). The spec wins wherever a board differs; the boards were
aligned to it on 2026-12-09. Build: mobile epic `jits-19w7` (slices `.1` viewer core, `.2` transitions, row
and seen state, `.3` integrate) plus `jr_be-iirf` (public seen state). Current app boards it replaces once
shipped: 34 Highlight viewer and 34b Highlight viewer, public; Main (Home) changes only in its rings.

## Files

| File | What it is |
|---|---|
| `project/P-SV-*.dc.html` | 13 board files (Design type format: the exact `support.js` line, root size equal to the board's w/h and `$preview`, static markup only; 390 px dark, the map is 1440 px). |
| `gen.py` | Writes every board and `boards.json`. Edit boards here, never the output. Spec numbers (bars, window, thresholds, springs, scale formula) are computed or quoted from 8.2 to 8.11. |
| `measure.sh` | Measures each board's natural height with headless Chrome into `heights.json`. |
| `heights.json` | Measured heights used by the final generator pass. |
| `boards.json` | File, title, w and h of every board (read by `build_canvas.py`). |
| `build_canvas.py` | Merges the page into a FRESH copy of `project/canvas.json`: adds page `stories-viewer`, the 13 boards, row notes `sv-row-0..3` and order entries; refuses on any id collision; every other key is copied unchanged. |
| `COPY-DECK.md` | Every string on the boards by spec id (C-V3, C-V4, C-V10 to C-V15), the retired C-V1 and C-V2, and how the earlier draft ids map to the spec. |
| `src/Main.dc.html`, `src/34-Highlight-Viewer.dc.html`, `src/34b-Highlight-Viewer-Public.dc.html` | Snapshots of the live Current app boards at `1796856766-7d51`. The Home frames are rebuilt from `src/Main.dc.html` (header, Recent Activity, tab bar byte for byte; only the Highlights row is redrawn). 34 and 34b are the chrome reference. |

Regenerate: `python3 gen.py && ./measure.sh && python3 gen.py heights.json`, then
`python3 build_canvas.py <fresh canvas.json> <out canvas.json>`.

## Boards

| Board | One line |
|---|---|
| `P-SV-00-Map` | Map: decision, 7-step flow, gesture map with spec thresholds, what changes, what stays, what is decided, what is still open. |
| `P-SV-01-Home-Row-Tap` | Home row tap: press scale, ring on every unwatched reel (public rings from `unseen`, jr_be-iirf), order unchanged. |
| `P-SV-02-Zoom-Open` | Zoom open, mid frame: the full-screen card scaled out of the tile over a void backdrop, tile hidden. |
| `P-SV-03-Viewer-Own` | Your own reel: spec bars, mute then Close top-right, empty top-left, rail with red Share. |
| `P-SV-04-Viewer-Friend` | A friend's reel: subject line with FRIEND tag, Report only, public seen marking. |
| `P-SV-05-Tap-Zones` | Tap zones between the top row and the bottom meta: left third back, right two thirds next; 220 ms / 8 pt rules. |
| `P-SV-06-Cube-Swipe` | Cube at q = 0.4 with the spec's dimming, commit and spring values. |
| `P-SV-07-Hold-To-Pause` | Hold (220 ms) pauses and fades all chrome over 150 ms; scrims stay. |
| `P-SV-08-Swipe-Down-Dismiss` | Dismiss at dy 350 (scale 0.83, backdrop 0.55), chrome on, tapped tile hidden; commit rules and the close / fallback sequence. |
| `P-SV-09-Home-After-Close` | Home after close: the row centred on the last watched reel, watched rings cleared incl. public. |
| `P-SV-10-Next-Page-And-End` | 10-segment window (current fifth), page-ahead at 5 remaining, hold on the last frame, retries, the true end, single-reel mode. |
| `P-SV-11-Accessibility` | Screen readers (C-V11 to C-V15, no auto-advance) and Reduce Motion. |
| `P-SV-12-Playback-Error` | C-V10 over the poster for 1.5 s, then skip; not marked watched; single-reel mode keeps the retry state. |

Layout on the page: the map at (0, 0); three rows of four boards at a 510 px pitch (390 + 120 gap),
340 px between rows with a title note 280 px above each row (same rule as the Nov 30 page).

## Annotation style

Numbered ink marks (20 px, void numerals) on the frames, keyed to a legend under each frame; dashed ink
outlines for zones and finger positions. These are proposal annotations, never app UI, and live only on
this proposed page (no sticky notes on Current app).

## Decided (spec 2.4 and the 2026-12-09 decisions)

1. Public seen state is server-side: a new table plus `mark_public_highlight_seen` (`jr_be-iirf`); the client fails safe without it.
2. Stories applies everywhere the viewer opens, the Film (Matches) tab included; single-reel mode is the same page with one segment and holds at the end (PM14).
3. Auto-advance does not pause after your own reel: this follows from S8, not a separate decision.
4. At the true end the viewer closes with no caught-up message (C-V2 retired).
5. Watched = the tapped reel at open, or 1 s of cumulative playback, or reaching the end; at most once per session; a failed reel keeps its ring.
6. Top row (was design gap A): the left side stays empty; Close and mute sit right-aligned; the subject stays in the bottom meta.
7. C-V10 and chrome entry (was design gap B): C-V10 is an on-media badge centred on the video area, outside the tap zones, not tappable, and a polite live region. Chrome stays hidden during the zoom open, then fades in over 150 ms (CHROME_FADE_MS) when the open settles and playback starts; it appears instantly under Reduce Motion. At dismiss commit the chrome fades out over 150 ms, so the card lands in the tile as a bare poster. Drawn on P-SV-02, P-SV-08 and P-SV-12.

## Still open

1. Spec Q10: should Home's order lift unwatched public reels? Default no.
2. Spec Q11: can many bars read as one long story? Default the 10-segment window.
