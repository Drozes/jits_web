# MatchFeedCard

MatchFeedCard is one recorded match in the Film tab feed: a full-width 16:9 media plate (the match's poster or an opening still, a film badge, a duration chip or an upload bar) over a meta row (opponent tile, `vs {opponent}`, outcome, rating change, date and tags). The whole card opens match detail. The ghost card and the zero state stand in before the athlete has any match.

## When to use

- The Film tab (route `matches`) feed, one card per recorded match, newest first, grouped by month.
- The ghost card and zero state when the athlete has no match yet; the ghost alone in the low-data state.
- Not for reels: a reel is a ReelTile and plays in the StoriesViewer. Not for the Home feed's compact rows (MatchCard).

## Anatomy

Sizes in pt for a 358 wide card (390 screen, 16 side padding).

| Part | Spec |
|---|---|
| Media plate | Full width, 16:9 (358 x 201), `radius-button` 3, 1px `hairline`, `plate` fill, clips its content. 0.8 opacity while pressed. |
| Poster | The match still, cover fit. Dimmed to 0.38 while uploading. |
| Play glyph | Only when the film can play. Centered 48 x 48 square, `radius-plate` 4, 1px `on-media-strong`, `on-media-badge` fill; a filled Play 20 in `on-media-white`, nudged 2 right. |
| Film badge | Top 8, left 8. 20 tall, 7 side padding, `radius-tag` 2, 1px border; mono 700 10/13 (`micro`), tracking 1.68 (`caps-l`), tabular. Tones below. |
| Duration chip | Right 8, bottom 8 (ready film only). 20 tall, 6 side padding, `radius-tag`, `on-media-badge`; mono 700 11/14 (`caption`), tracking 0.56 (`loose`), `on-media-white`, `4:12`. |
| Upload bar | Uploading with a poster: bottom edge, 3 tall, track `on-media-track`, fill `on-media-amber` at the upload percent. |
| Try again | A failed or paused upload: a secondary Button (44 tall, `plate` fill, 1px `hairline-strong`, DM Sans 700 14 uppercase, `ink`), centered, 16 from the bottom. |
| Opening still | With no poster: `plate`, two 40 AthleteTiles 8 apart around `VS` (Bebas Neue 12, `signal-red-text`), then a caption 12 below (mono 500 10/13, tracking 1.68, `ink-2`, 12 side padding). The first no-film card on the screen adds the helper 8 below (Inter 12/16, `ink-2`, 24 side padding). |
| AthleteTile | Square, `radius-tag` 2, 1px `hairline-strong`, `plate-bright`; the photo, or initials in DM Sans 700 at about a third of the size (13 on a 40 tile, 10 on a 24 tile), tracking 1.12, `ink`. |
| Meta row | 12 top, 4 bottom padding, min height 56, 10 gap, aligned to the top: a 24 AthleteTile, the text column (flex 1, 5 gap) and a 24 x 44 chevron slot (ChevronRight 18, `ink-3`, decoration only). |
| Title | `vs D. Okafor`: DM Sans 700 16/21 (`subhead`), `ink`, one line. |
| Detail line | Wraps, 7 gap: outcome tag, rating change, date, tags. |
| Outcome tag | 18 tall, 5 side padding, `radius-tag`, 1px border, mono 700 10/13, tracking 1.68. `W`: `gain-green` text, `gain-green` border at 50%. `L`: `negative` text and border. `D`: `ink-2` text, `hairline-strong` border. |
| Rating change | Mono 700 12/16 (`small`), tracking 0.56, tabular: `▲ +14` in `gain-green`, `▼ −9` (true minus) in `negative` (in `attention` when the match was a draw: a draw is not a loss), `± 0` in `ink-2`. With a dispute and no change yet: `Pending`, mono 700 11/14, uppercase, tracking 1.12, `attention`. |
| Date | `· SEP 27`: mono 500 11/14, tracking 1.12, `ink-3`. |
| Tags | Same shape as the outcome tag. `FIRST MATCH`, `FIRST WIN`: `ink` text, `hairline-strong` border. `DISPUTED`: `attention` text, `attention-rule` border. |

### Film badge tones

| Tone | Fill / text / border | Labels |
|---|---|---|
| Light | `on-media-chip` / `on-media-ink` / `on-media-chip-border` | `NEW` |
| Outline | `on-media-badge` / `on-media-text` / `on-media-strong` | `BREAKDOWN READY` |
| Amber | `on-media-badge` / `on-media-amber` / `on-media-amber-rule` | `UPLOADING 43%`, `ANALYZING 3/7`, `WAITING 8:12`, `BUILDING HIGHLIGHT`, `UPLOAD PAUSED`, `NEEDS YOUR OK` |
| Red | `on-media-badge` / `on-media-red` / `on-media-red-rule` | `FAILED`, `DIDN'T UPLOAD` |
| Muted | `on-media-badge` / `on-media-text2` / `on-media-strong` | `NO FILM`, a final `DIDN'T UPLOAD` |

## Props, variants, states

| State | Media | Meta |
|---|---|---|
| Ready, unwatched | Poster, play glyph, `NEW`, duration | Outcome, change, date, tags |
| Ready, breakdown done | Poster, play glyph, `BREAKDOWN READY`, duration | Same |
| Processing | Poster dimmed (uploading) or plain; amber badge; upload bar while uploading | Same |
| Upload paused or failed | Amber or red badge, Try again | Same |
| No film | Opening still with `NO FILM FOR THIS ONE` and, on the first such card, the helper | Same |
| No poster yet | Opening still with `STILL ARRIVES AFTER UPLOAD`, `PROCESSING FILM` or `FILM FAILED TO PROCESS` | Same |
| Disputed | As the film allows | `Pending` in place of the change, `DISPUTED` tag |
| Ghost | Dashed 1px `hairline-strong` 16:9 box, `radius-button`, 24 side padding: the viewer's 40 tile at 0.5, `VS` in Bebas 12 `ink-3`, a dashed 40 `?` tile, then the caption (mono 700 10/13, uppercase, tracking 1.68, `ink-2`), 12 apart | Faint dashed placeholders in `hairline`: a 24 box and bars at 45% x 9 and 30% x 8 |

The zero state stacks, 16 apart: the ghost, the progress line `0 of 1 matches to your first highlight` over a 3 tall `hairline-strong` bar, the primary Button `Find a match in the Arena` (56 tall, `signal-red` fill, `on-signal` label), a text action `Challenge a friend` (UserPlus 16) or `Try a practice match`, and the helper row (Video 14 in `ink-3`, Inter 12/16 `ink-2`).

## Copy

Literal from code: `vs {opponent}`, `W`, `L`, `D`, `Pending`, `DISPUTED`, `FIRST MATCH`, `FIRST WIN`, `Try again`, `NO FILM FOR THIS ONE`, `STILL ARRIVES AFTER UPLOAD`, `PROCESSING FILM`, `FILM FAILED TO PROCESS`, `Turn on filming at the face-off.`; zero state: `Your first match will show up here` (`Your first match lands here` with highlight clips off), `0 of 1 matches to your first highlight`, `Find a match in the Arena`, `Challenge a friend`, `Try a practice match`, `Turn on filming at the face-off and we cut your best moments into a highlight.`

## Tokens used

`plate`, `plate-bright`, `hairline`, `hairline-strong`, `ink`, `ink-2`, `ink-3`, `gain-green`, `negative`, `attention`, `attention-rule`, `signal-red-text` (the opening still's VS), `signal-red` and `on-signal` (the zero state CTA only); on media: `on-media-badge`, `on-media-strong`, `on-media-white`, `on-media-text`, `on-media-text2`, `on-media-chip`, `on-media-chip-border`, `on-media-ink`, `on-media-amber`, `on-media-amber-rule`, `on-media-red`, `on-media-red-rule`, `on-media-track`; `radius-tag`, `radius-button`, `radius-plate`; type `heading` 700, `body`, `mono` 500 and 700, `display`.

The W tag's border is `gain-green` at 50% opacity, a derived value with no token of its own.

## Motion

None of its own. The media and meta dim while pressed (opacity, no scale). The feed's loading cards use **Skeleton shimmer**. The upload bar follows real progress and is not decoration.

## Accessibility

- The media and the meta row are two buttons that both open match detail.
- Media label: `Open match vs D. Okafor, new` when it can play; else the badge first, `Uploading 43%. Open match vs M. Park`, or `No film for this one. Open match vs J. Silva`.
- Meta label: the badge, then the result: `Open match vs D. Okafor, new. Won, plus 14, Sep 27, first win` (with a dispute and no change: `Elo pending` and `disputed`; a zero change reads `no change`). The chevron is hidden.
- Try again reads `Try again: upload match video`.
- Zero state: the ghost reads its caption; the progress bar has the progressbar role (0 of 1); the CTA hint is `Opens the Arena tab`; `Challenge a friend` reads `Challenge a friend to a match. Opens an invite with a QR code and link.`
- Every badge over the poster sits on `on-media-badge` or `on-media-chip` (the on-media contrast rule).

## Source

`apps/mobile/components/matches/match-feed-card.tsx`, `match-feed-media.tsx`, `match-feed-meta.tsx`, `match-ghost-card.tsx`, `matches-zero-state.tsx`, `text-action.tsx`, `feed-poster.tsx`, `match-feed-skeleton.tsx`; `apps/mobile/components/film-room/status-badge.tsx`, `opening-still.tsx`, `athlete-tile.tsx`; formats `apps/mobile/lib/film-room/format.ts`.

## Web twin and parity

None. The Film tab is mobile only.

## Do and don't

- Do keep the play glyph a square (4 pt corners), like every control over media.
- Do keep a draw's `D` and a zero change neutral (`ink-2`) in the list. Amber is for a draw's negative rating change (owner decision 2026-12-15; a draw's gain stays `gain-green`; in code on development, ships with the next OTA, fix/design-conformance-drift), pending, processing and disputes.
- Do keep red data off the card: a loss is `negative`, never Signal Red.
- Do keep `Find a match in the Arena` the only Signal Red fill on the Film tab.
- Don't put a badge or text straight on the poster without its badge fill.
- Don't use Gain Green for a ready or uploaded film; green is for wins and rating gains only.
