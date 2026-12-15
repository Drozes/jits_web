# ReelTile

ReelTile is one highlight in a horizontal reel row: a 9:16 poster inside a 2px ring frame, with a one-line caption under it. The same tile has a ready, building, placeholder and loading form, and `ReelCarousel` lays the tiles out as the Home "Highlights" row and the Film tab's "Your highlights" row.

## When to use

- The Home lane (titled `Highlights`) and the Film tab carousel (titled `Your highlights`). Nowhere else: a match's own film is a MatchFeedCard, not a tile.
- Tapping a ready tile opens the Stories viewer (StoriesViewer card) with a zoom out of the poster. Tapping a building tile opens the match, never the viewer.
- Use the ghost, CTA and See all forms only inside a reel row, to fill it when there are few or no reels.

## Anatomy

| Part | Spec |
|---|---|
| Poster | Home 104 x 185, Film 96 x 171 (9:16). `radius-plate` 4px, clipped. Fill `plate-bright` (`bg-surface-4`) under the poster image; with no poster a Clapperboard icon 18 in `ink-3`, centered. |
| Ring frame | Poster plus 8px each way (Home 112 x 193): a 2px border and a 2px gap, corner radius 6px. Border `unseen-ring` when the reel is unwatched, else transparent (the frame keeps its size so rows never jump). |
| Source chip | Top 6, left 6. 18px tall, 5px side padding, `radius-tag`. Fill `plate` at 85%. Label mono 700 10/13 (`micro`), tracking 1.12px (`caps`), `ink-2`. Labels `FRIEND`, `YOU TIMED`, `YOU` (Home mixed lane only); `NEARBY` and `ELO RATED` are reserved; public reels have none. |
| Duration chip | Bottom 5, left 5. 18px tall, 5px side padding, `radius-tag`, fill `on-media-badge`. Mono 700 10/13, no tracking, `on-media-white`, tabular. Whole seconds: `28s`. |
| Caption | Under the frame, 6px gap. 4px side padding, min height 30, 2px gap. Title DM Sans 700 12/16 (`small`) `ink`, one line, truncated. Meta (optional) mono 500 10/13, tracking 1.12px, `ink-3`, not uppercase, may wrap. |
| Building plate | On a `plate-bright` poster under a full `on-media-scrim`. Plate: left, right and bottom 6, padding 7, `radius-tag`, fill `on-media-badge`, a column with 6px gap: Sparkles 14 in `on-media-amber`, then either the step line (DM Sans 700 12/16 `on-media-text`), a step bar and the counter (mono 500 10/13, tracking 1.12px, `on-media-text2`), or the countdown alone (mono 700 11/14 (`caption`), uppercase, tracking 1.12px, `on-media-amber`, tabular). |
| Step bar | Two equal segments, 3px tall, 3px gap, square. Current `on-media-amber`, done `on-media-text`, future `on-media-track`. |
| Shimmer band | 40% of the poster width, skewed -12 degrees, `on-media-glass`, sweeping across the scrim. |
| Ghost | Poster-sized, 1px dashed `hairline-strong`, `radius-plate`, padding 10 / 8, 8px gap. User icon 28 at stroke 1.5 in `ink-3` centered in the free space, then the copy (Inter 11/14 (`caption`) `ink-2`) at the bottom. |
| CTA | Poster-sized, fill `plate`, 1px `hairline-strong`, `radius-button` 3px, padding 12 / 8, 10px gap, centered: Swords 22 in `ink`, label DM Sans 700 12/16 uppercase tracking 1.12px `ink`, centered. Never red. |
| See all | Poster-sized, fill `plate`, 1px `hairline`, `radius-plate`, centered column with 6px gap: `See all` DM Sans 700 12/16 uppercase tracking 1.12px `ink`, then ChevronRight 16 in `ink-2`. |
| Skeleton | A poster-sized `SkeletonBlock` (`plate-bright`, `radius-tag`), shimmering inside the carousel's SkeletonProvider. |
| Carousel | A `MetaTag` title with 16px side padding, then the row 6px below (10px minus 4px pulse room). Columns are the frame width (Home 112) and sit edge to edge: the ring inset is the visual gap between posters. Row gutter 12px (16 minus the 4px inset), 4px padding above and below so the 1.04 pulse never clips, bleeding to the screen edges. Snaps one column at a time. |

## Props, variants, states

| Kind | Variant | Notes |
|---|---|---|
| `ready` | unseen | Ring on. A source chip when the reel is not the athlete's own (and `YOU` on an own reel in the Home mixed lane). Caption `vs {name}` for an own reel, else the other athlete's name. |
| `ready` | seen | Same tile, ring transparent. Watching a reel in the viewer marks it seen. |
| `ready` | no poster | Clapperboard 18 `ink-3` on `plate-bright`. |
| `building` | step 1 / step 2 | `Finding your best moments` / `Cutting your highlight`, step bar, `Step 1 of 2` / `Step 2 of 2`. Caption `vs {name}`, meta `Usually 1 to 3 minutes`. Never a ring. |
| `building` | waiting | Countdown only: `Waiting 8:12` drawn uppercase (`WAITING 8:12`), from the server clock; `Any second now` at zero. |
| `ghost` | `first_highlight` / `next_highlight` | `Your first highlight lands here` / `Record your next match to get a highlight`; the next_highlight ghost on Film carries the caption meta `Turn on filming at the face-off.` A faint ghost (0.4 opacity, outline and icon only, no copy) fills the rest of a short row; it is hidden from accessibility and not pressable. |
| `cta` | `first_highlight` / `find_match` | `Get your first highlight` / `Find a match`. Opens the Arena tab. |
| `see_all` | | Opens the Film tab. |
| `skeleton` | | While the row loads. Scrolling is off while loading. |

## Copy

All literal from code: `FRIEND`, `YOU TIMED`, `YOU`, `28s`, `vs {name}`, `Finding your best moments`, `Cutting your highlight`, `Step 1 of 2`, `Waiting 8:12`, `Any second now`, `Usually 1 to 3 minutes`, `Your first highlight lands here`, `Record your next match to get a highlight`, `Turn on filming at the face-off.`, `Get your first highlight`, `Find a match`, `See all`, row titles `Highlights` (Home) and `Your highlights` (Film). Names are short names (`D. Okafor`).

## Tokens used

`unseen-ring` (ring only), `plate-bright` (poster ground, skeleton), `plate` (source chip at 85%, CTA, See all), `hairline` (See all edge), `hairline-strong` (ghost dash, CTA edge), `ink`, `ink-2`, `ink-3`, `on-media-badge` (duration chip, building plate), `on-media-white`, `on-media-scrim`, `on-media-glass` (shimmer band), `on-media-amber`, `on-media-text`, `on-media-text2`, `on-media-track`; `radius-tag`, `radius-button`, `radius-plate`; type `heading` 700, `body` 400, `mono` 500 and 700.

## Motion

- **Reel ring pulse** (Moment): the first unseen tile seen in a session, or a building tile landing as ready, scales 1.0 to 1.04 and back over 600ms, once. Reduce Motion: no pulse.
- **Reel reveal** (Moment): a building tile that lands as ready while the row is focused fades in over 240ms with the pulse. Reduce Motion: appears at once (the haptic still fires).
- **Reel building shimmer** (Ambient): the glass band sweeps the scrimmed poster every 1400ms, linear, while the reel is being made and the screen is focused. Reduce Motion or blurred: no band, static plate.
- **Skeleton shimmer** (Ambient) on the loading tiles.
- **Reel zoom open / close**: the viewer grows out of the tapped poster and flies back into the last watched tile.

The preview shows the shimmer band mid-sweep on one building tile; every other frame is the rest state.

## Accessibility

- A ready tile is one button: `Watch your highlight vs {name}` (own) or `Watch {name}'s highlight`, plus `, from a friend` or `, from a match you timed` for a chip, plus `, unwatched` when the ring is on. The `YOU` chip adds nothing.
- A building tile is one button: `Your highlight vs {name} is being made. {step line}. Opens the match.` While counting down the line is the static `Waiting for another angle`, so VoiceOver never re-reads every second.
- CTA: `{label}. Opens the Arena tab`. See all: `See all, open Film`. Faint ghosts and skeletons are hidden.
- The row is `accessibilityRole="list"` labelled with its title.
- Every tile is at least 104 x 185, well over the 44pt minimum.

## Source

`apps/mobile/components/reels/reel-tile.tsx`, `reel-tile-frame.tsx` (`REEL_TILE_SIZE`, `TileFrame`, `TileCaption`, `tileColumnWidth`), `reel-tile-ready.tsx`, `reel-tile-building.tsx`, `reel-tile-placeholders.tsx`, `reel-tile-copy.ts` (chips, `BUILDING_COPY`, a11y labels), `reel-carousel.tsx` (`PULSE_ROOM`), `use-reel-row.ts` (`ROW_GUTTER`), `reel-motion.ts`; copy `apps/mobile/lib/highlight/reel-lane.ts` (`REEL_LANE_COPY`).

## Web twin and parity

None. Reels are mobile only.

## Do and don't

- Do keep the ring `unseen-ring` (ink). Never Signal Red, never green.
- Do keep the frame size constant whether the ring shows or not.
- Do draw poster art from the real poster only; with none, the Clapperboard on `plate-bright`.
- Don't add a ring to a building tile; it is not watchable yet.
- Don't make the CTA tile red: the row has no primary CTA.
- Don't put on-media text straight on a poster: it sits on `on-media-badge` (or the 85% `plate` chip).
- Don't animate the pulse on mount or refetch; it is a Moment for a real first sighting or landing.

Observation for the code owners (not a kit rule): at 104px the building plate's inner width is 78px, and `Step 1 of 2` at mono 10px with 1.12px tracking needs about 78px, so it can wrap to two lines (the preview shows the wrap). The Film tile at 96px always wraps it.
