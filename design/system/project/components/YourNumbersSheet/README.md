# YourNumbersSheet

YourNumbersSheet is the bottom sheet that opens when the athlete taps the rating beside the wordmark on any tab root: the rating large with the last match's delta, the rating line over the last matches, and four cells (global rank, record, peak, this month).

## What it is

A gorhom `BottomSheetModal` with dynamic height, built on the shared sheet chrome (see Sheet). It is a sheet, not a pushed screen, so the header chip and any countdown stay in place behind it. It reads the dashboard summary Home already caches and the rating history; both load on open. There is no streak.

## When to use it

- Only from the header rating (`HeaderElo`, label "Your rating N").
- "View full stats" is the way to Profile's stats screen; don't add other links.
- Don't reuse the layout for another athlete's numbers; it reads the signed-in athlete only.

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Scrim | full screen behind the sheet | `on-media-scrim` |
| Sheet | `panel` fill, 8px top corners (`radius-sheet`), 1px top edge; never taller than the screen below the top safe area | `panel`, `hairline` |
| Handle | 30 by 4, radius 2, centred in a 24pt band | `ink-3` |
| Content | 16pt sides, 7pt top, 17.5pt between blocks, 32pt plus the safe area at the bottom; scrolls when tall | |
| Title | "Your numbers", DM Sans 700 `callout` 14/18 caps `tracking-caps-l` | `ink` |
| Hero | row, baseline aligned, 12pt apart, wraps: rating JetBrains Mono 700 `display-44` 44/48 with numeral tracking (-0.04em); DeltaChip Mono 700 `subhead` 16/21; "Last match" Mono 400 `micro` caps `tracking-caps-l` | `ink`; delta `gain-green` up, `negative` down, `attention` for a draw that cost rating; label `ink-3` |
| Sparkline | 64pt tall, 4pt pad top and bottom; polyline 1.5pt round joins; 6 by 6 square end mark; peak as a 1px dashed line (3 3) only when it is near the line | line and mark `ink`, peak `hairline-strong` |
| Legend | three notes, space between, wraps: "{n} matches ago", "Peak {p}, dashed" (or "Peak {p}"), "Now" | Mono 400 `micro` caps `tracking-caps` `ink-3` |
| Cells | two columns (half width, 10.5pt right pad), 16pt between rows, 3.5pt inside a cell: label (Mono 400 `micro` caps `ink-3`), value (Mono 700 `subhead` `ink`), note (Mono 400 `micro` caps `ink-3`) | |
| Rank value | "#37" plus "of 412" in Mono 400 `small` 12/16 | `ink`, `ink-2` |
| Record value | one line with no-break spaces, shrinks to 0.6 to fit | `ink` |
| View full stats | secondary Button, 44pt tall, full width | `plate`, `hairline-strong`, `ink` |

## States

| State | What shows |
|---|---|
| Open with history | hero, delta, sparkline, cells, View full stats |
| Last delta 0 or none | hero numeral only |
| Unranked (no matches) | "Your first match sets your rank." in place of the sparkline; rank cell "Unranked" |
| History loading | a 64pt Skeleton block in place of the sparkline; This month shows a 56 by 18 skeleton |
| History failed | "Your rating history is unavailable right now."; This month "Unavailable" (Inter `body` `ink-2`) |
| No rated matches yet | "Your next match starts your rating line." |
| Numbers loading | four skeleton cells (label 40%, value 70%) |
| Numbers failed | "Could not load your numbers." (Inter `body` `ink-2`) and a ghost "Try again" button, 44pt, left aligned |

The rating itself is read from the signed-in athlete and always shows.

## Copy

"Your numbers", "Last match", "{n} matches ago", "Peak {p}, dashed", "Peak {p}", "Now", "Global rank", "#{rank}", "of {total}", "Top {n}%", "Unranked", "Record", "{W}W · {L}L · {D}D", "{n} matches", "Peak", "{n} above now", "At your peak", "This month", "Since {Mon} 1", "0", "Unavailable", "View full stats", "Try again", plus the state lines above. Delta format "▲ +14" / "▼ −9" (the arrow and the sign, never colour alone). Ratings, ranks and counts in the preview are illustrative.

## Motion

- "Sheet / modal present": the gorhom slide and scrim fade; appears in place under Reduce Motion.
- "Header ELO roll" belongs to the header rating, not to the sheet; the hero and the deltas here do not animate (`animate={false}`).
- "Skeleton shimmer" while the history or the numbers load.

## Accessibility

- The title is a `header`.
- The hero is one element: "Rating 1512, up 14 last match" (or "Rating 1512").
- The sparkline is one `image`: "Rating over your last 20 matches, from 1468 to 1512. Peak 1540". Its legend is hidden from assistive tech.
- Each cell is one element with a spoken label, for example "Global rank 37 of 412, top 9 percent", "Peak 1540, 28 above now", "This month: up 22".
- The fixed-shape parts (hero, values, labels, notes) cap Dynamic Type at 1.3; the prose lines scale fully, and the sheet scrolls.
- Both buttons are 44pt tall.

## Do / Don't

- Do keep every number in JetBrains Mono with tabular figures.
- Do colour the delta by meaning: a draw that cost rating is `attention`, not `negative`.
- Don't put a Signal Red fill in the sheet; View full stats is secondary.
- Don't add a streak or a win rate; the cells are fixed at four.
- Don't hide the rating when a read fails; show the failed line and Try again under it.

## Source

- `apps/mobile/components/layout/your-numbers-sheet.tsx`
- `apps/mobile/lib/rating/your-numbers.ts` (cells, legend, notes, tones)
- `apps/mobile/components/layout/header-elo.tsx` (the trigger)
- `apps/mobile/components/ui/sheet.tsx` (`useSheetChrome`, handle, scrim)
- `apps/mobile/components/ui/elo-system/delta-chip.tsx`, `apps/mobile/components/ui/elo-system/mono.tsx`, `apps/mobile/components/ui/elo-system/label.tsx`
