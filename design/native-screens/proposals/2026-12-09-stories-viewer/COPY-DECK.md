# Copy deck: Proposed (Dec 9 Stories viewer)

Every user-facing string on the P-SV boards. Shipped strings keep their source; new strings carry a
proposed id (C-SV*). Annotation text on the boards (legends, notes, zone labels) is not app copy.

## New (proposed)

| Id | String | Where | Board |
|---|---|---|---|
| C-SV1 | Tap for the next one | First-open hint above the meta, once per install, gone after the first tap or 4 s. Replaces C-V1. | P-SV-03 |
| C-SV2 | Skipping in a moment | Under Try again when a reel cannot play; the story cuts to the next reel after 3 s. | P-SV-12 |
| C-SV3 | Reel {n} of {total} / Reel {n} | VoiceOver label of the segmented bars (adjustable). "Reel {n}" while more pages may follow. | P-SV-11 |
| C-SV4 | Reel ended | VoiceOver announcement when a reel ends (no auto-advance under VoiceOver). | P-SV-11 |

## Retired

| Id | String | Why |
|---|---|---|
| C-V1 | Swipe up for the next one | Vertical paging is gone; replaced by C-SV1. |
| C-V2 | You're all caught up | The viewer closes itself at the end of the story (open question Q3: keep it as a Home toast?). |

## Unchanged (shipped, drawn literally)

| String | Source | Board |
|---|---|---|
| Close | `VIEWER_COPY.close` (viewer-copy.ts) | P-SV-03, 04, 10, 11, 12 |
| Mute / Unmute | `VIEWER_COPY.mute`, `.unmute` | P-SV-03, 04, 10, 11, 12 |
| Share / Save / Improve | `VIEWER_COPY.railShare`, `.railSave`, `.railImprove` | P-SV-03, 11 |
| Share to Instagram / Share reel | `SHARE_COPY.shareToInstagram`, `.shareReel` (a11y) | P-SV-03 |
| Save to Photos | `SHARE_COPY.saveToPhotos` (a11y) | P-SV-03 |
| Improve this reel | `HIGHLIGHT_COPY.improve` (a11y) | P-SV-03 |
| Report / Report reel | viewer-report.tsx | P-SV-04, 05, 10, 12 |
| Instagram, @handle | `VIEWER_COPY.instagramLabel` (a11y), hint "Opens Instagram" | P-SV-03, 04 |
| We couldn't play this reel right now. | `VIEWER_COPY.cannotPlay` | P-SV-12 |
| Try again | `SHARE_COPY.tryAgain` | P-SV-12 |
| Your highlight reel, 28 seconds | `reelPlayerLabel` (highlight-copy.ts) | P-SV-11 |
| FRIEND / YOU TIMED / YOU | `sourceChip` (reel-tile-copy.ts) | P-SV-01, 04, 09 |
| Highlights, Recent Activity, tab labels, header | Current app Home board (Main), unchanged | P-SV-01, 02, 08, 09 |

## Sample data

BUILD-SPEC sample data. The Home row (page 1, 8 reels, homeFeedOrder): 1 your reel vs Dana Okafor
(28 s, SEP 29), 2 Sam Whitfield YOU TIMED (31 s, SEP 29), 3 Leo Tanaka FRIEND (24 s, SEP 24), 4 Priya Shah
(35 s, SEP 23), 5 Jordan Cruz (26 s, SEP 21), 6 Dana Okafor (29 s, SEP 18), 7 your reel vs Leo Tanaka
(33 s, SEP 12, already watched), 8 Sam Whitfield (27 s, SEP 10). Page 2 adds 6 more; reel 14 is Priya Shah
(22 s, AUG 30). Reels 1 to 4 match the Current app Home board. Instagram handles other than @marcusreyes
and @leotanaka (both on boards 34 and 34b) are sample values.
