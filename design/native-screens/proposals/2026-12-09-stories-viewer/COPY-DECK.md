# Copy deck: Proposed (Dec 9 Stories viewer)

Every user-facing string on the P-SV boards, keyed to the spec's copy ids (`specs/matches-tab/spec.md`
section 11 and 8.7, amended 2026-12-09; the spec wins). Annotation text on the boards (legends, notes,
zone labels) is not app copy.

## New (spec ids)

| Id | String | Where | Board |
|---|---|---|---|
| C-V10 | Couldn't play this one | Mono line on an on-media badge centred on the video area (not tappable, polite live region) over the poster of a reel that fails to play, 1.5 s, then the story skips (8.3, S22). | P-SV-12 |
| C-V11 | Reel {n} of {total}, {subject line} | Label of the video area (adjustable); `{total}` is the loaded count with `+` while more may load (8.7, S36). | P-SV-11 |
| C-V12 | Next reel | Accessibility action (8.7). | P-SV-11 |
| C-V13 | Previous reel | Accessibility action (8.7). | P-SV-11 |
| C-V14 | Pause / Play | Accessibility action (8.7). | P-SV-11 |
| C-V15 | Reel ended | Announcement when a reel ends with a screen reader running (no auto-advance) (8.7, S37). | P-SV-11 |

## The earlier draft's ids, folded into the spec

| Draft id | Draft string | Now |
|---|---|---|
| C-SV1 | Tap for the next one | Dropped. S10 removes the swipe hint and adds no replacement hint. |
| C-SV2 | Skipping in a moment | Replaced by C-V10 `Couldn't play this one` (different string; 1.5 s, not 3 s; no Try again in lane mode). |
| C-SV3 | Reel {n} of {total} | Replaced by C-V11, which also carries the subject line and the `+`. |
| C-SV4 | Reel ended | Same string as C-V15. |

## Retired

| Id | String | Why |
|---|---|---|
| C-V1 | Swipe up for the next one | Removed with vertical paging (S10). |
| C-V2 | You're all caught up | Removed (S10); the viewer closes at the true end with no message. |

## Unchanged (shipped, drawn literally)

| String | Source | Board |
|---|---|---|
| Close (C-V4) | `VIEWER_COPY.close` (viewer-copy.ts) | P-SV-03, 04, 10, 11, 12 |
| Mute / Unmute (C-V3) | `VIEWER_COPY.mute`, `.unmute` | P-SV-03, 04, 10, 11, 12 |
| Share / Save / Improve | `VIEWER_COPY.railShare`, `.railSave`, `.railImprove` | P-SV-03, 11 |
| Share to Instagram / Share reel | `SHARE_COPY.shareToInstagram`, `.shareReel` (a11y) | P-SV-03 |
| Save to Photos | `SHARE_COPY.saveToPhotos` (a11y) | P-SV-03 |
| Improve this reel | `HIGHLIGHT_COPY.improve` (a11y) | P-SV-03 |
| Report / Report reel | viewer-report.tsx | P-SV-04, 05, 10, 12 |
| Instagram, @handle | `VIEWER_COPY.instagramLabel` (a11y), hint "Opens Instagram" | P-SV-03, 04 |
| We couldn't play this reel right now. / Try again | `VIEWER_COPY.cannotPlay`, `SHARE_COPY.tryAgain`: single-reel mode only (named in a note) | P-SV-12 |
| FRIEND / YOU TIMED / YOU | `sourceChip` (reel-tile-copy.ts) | P-SV-01, 04, 09 |
| Highlights, Recent Activity, tab labels, header | Current app Home board (Main), unchanged | P-SV-01, 02, 08, 09 |

## Sample data

BUILD-SPEC sample data. The Home row (page 1, 8 reels, homeFeedOrder): 1 your reel vs Dana Okafor
(28 s, SEP 29), 2 Sam Whitfield YOU TIMED (31 s, SEP 29), 3 Leo Tanaka FRIEND (24 s, SEP 24), 4 Priya Shah
(35 s, SEP 23), 5 Jordan Cruz (26 s, SEP 21), 6 Dana Okafor (29 s, SEP 18), 7 your reel vs Leo Tanaka
(33 s, SEP 12, already watched), 8 Sam Whitfield (27 s, SEP 10). Page 2 adds 6 more; reel 14 is Priya Shah
(22 s, AUG 30). Reels 1 to 4 match the Current app Home board (Leo 24 s, as on Main). Instagram handles
other than @marcusreyes and @leotanaka (both on boards 34 and 34b) are sample values.
