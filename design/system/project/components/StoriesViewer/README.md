# StoriesViewer

StoriesViewer is the full-screen highlights viewer: a stack of reels the athlete moves through like Stories, with segmented progress bars at the top, a top row of square-cornered 44pt controls, an action rail on the right and the reel's meta on the left. It opens with a zoom out of a ReelTile and closes back into the last watched tile.

## When to use

- Opening any ready reel from the Home `Highlights` row or the Film tab's `Your highlights` row. The viewer plays that lane's reels in order.
- Not for a match's full film: that is the match player on match detail.
- One viewer per navigation. It is a real route, so Android back and the accessibility escape close it.

## Anatomy

All sizes in pt on a 390 x 844 phone (safe top 47, safe bottom 34).

| Part | Spec |
|---|---|
| Video face | The reel, full screen, on `on-media-black`. The poster shows until the first frame. |
| Scrims | Top: `void` 50% to 0 over 120. Bottom: 0 to `void` 70% over 400. Rail band: 0 to `void` 45% over the right 96, full height (only with a rail). No shadows. |
| Progress bars | 8 under the safe area. 2 tall, 8 side inset, 2 apart, square. Track `on-media-text` at 35%, fill `on-media-text`. One segment per reel, at most 10 shown (a window with the current reel 5th). Watched segments are full, the current one fills with playback, later ones are track only. |
| Top row | 8 under the bars, min height 44, right-aligned, 7 apart, 7 side padding. In order: Pause or Play (only when the reel can play), Mute or Unmute, Close. Each is 44 x 44, `radius-plate` 4, fill `on-media-scrim`, icon `on-media-text` (Pause / Play 20, Volume2 / VolumeX 20, X 22), 0.7 opacity while pressed. The left side is empty. |
| Overlay row | At the bottom, inset bottom plus 8. A row, items aligned to the bottom, 10.5 gap, 16 left and 12 right padding, 10.5 bottom padding: the meta column (flex 1) then the rail. |
| Rail | A column, centered, 17.5 apart. Each item is 64 wide: a 44 x 44 target at `radius-button` 3 and a label 3.5 below (DM Sans 700 11/14 (`caption`), `on-media-text`, one line, hidden from accessibility). Primary target: `signal-red` fill, icon 20 in `on-signal`. Secondary: `on-media-scrim` fill, icon 20 in `on-media-text`. Disabled 0.5; busy shows a spinner in `ink-3`. |
| Own reel rail | Share (Send, primary), Save (Download), Settings (only after Save when Photos access was refused), Improve (SlidersHorizontal). Share hides while the arrival share bar shows. |
| Someone else's reel rail | Report (Flag) only, secondary. |
| Meta | A column, 3.5 apart. Optional regenerating banner (`on-media-badge`, `radius-plate`, 10.5 x 7 padding, body 12/16). For a public feed reel, the subject line: name in DM Sans 700 14/18 (`callout`) `on-media-text`, one line, then the source tag 7 to its right (18 tall, 5.25 side padding, `radius-tag`, `on-media-badge`, mono 700 10/13, tracking 1.12, `on-media-tag-text`). Date line: mono 400 12/16 (`small`), uppercase, `on-media-text2`, tabular, `OCT 04 · 0:28`. Instagram handle: Inter 12/16 `on-media-text`, 3.5 vertical padding, tappable. |
| Paused glyph | Centered, 64 x 64, `radius-plate` 4, `on-media-badge`, a filled Play 28 in `on-media-text` nudged 3 right. Static, hidden from accessibility. |
| Couldn't play | Centered on the poster (or `on-media-black`): a badge at `radius-button` 3, 10.5 x 7 padding, `on-media-badge`; mono 400 12/16, uppercase, tracking 1.12, `on-media-text`. |

## Props, variants, states

| State | What shows |
|---|---|
| Playing | Bars advancing, Pause in the top row, the rail and meta. Auto-advances to the next reel at the end. |
| Paused | Play in the top row, the paused glyph in the middle. A tap resumes. |
| Holding | A press held still for 220 ms pauses and fades all chrome out; release brings it back. |
| Muted | VolumeX in the top row. Sound is on by default; the choice is remembered on the device. |
| Couldn't play | `Couldn't play this one`, then the viewer skips to the next reel after 1.5 s. |
| Own reel | Share, Save, Improve rail; date and handle. |
| Someone else's reel | Report rail only; the subject line (name and `FRIEND` / `YOU TIMED`, or no tag) above the date. |
| End of the list | Moving past the last loaded reel waits for more or closes into the tile. |

## Gestures

- Tap (released within 220 ms, moved under 8 pt): the left third goes to the previous reel, the rest to the next. Taps are cuts, never a cube turn. A tap on a paused reel resumes it.
- Hold (still for 220 ms): pauses and hides the chrome; moving 8 pt cancels the hold and becomes a drag.
- Horizontal drag (locks after 8 pt): turns the cube to the next or previous reel; commits past 25% of the travel or a 450 pt/s flick, else springs back. The first reel rubber-bands toward previous (25% of travel, at most 18% of the width).
- Drag down: dismisses into the tile (commits past 130 pt, or 500 pt/s with at least 20 pt). An upward drag does nothing.
- Every reel that plays is marked seen, so its tile loses the ring.

## Copy

Literal from code: `Close`, `Mute`, `Unmute`, `Pause`, `Play`, `Share`, `Save`, `Improve`, `Settings`, `Report`, `Couldn't play this one`, `Next reel`, `Previous reel`, `Reel ended`, `Opens Instagram`. Spoken: `Share to Instagram` or `Share reel`, `Save to Photos` (`Saving…` while busy), `Improve this reel`, `Report reel`, `Instagram, @handle`. Longer states: `Highlights are paused right now.`, `We couldn't play this reel right now.`, `Your reel is being made. It will play here as soon as it's ready.`, `No highlight for this video.`.

## Tokens used

`on-media-black`, `void` (scrims), `on-media-text` (bars, icons, labels), `on-media-text2` (date line), `on-media-tag-text`, `on-media-scrim` (top row and secondary rail fills), `on-media-badge` (tags, glyph, banners), `signal-red` and `on-signal` (Share only), `ink-3` (busy spinner); `radius-tag`, `radius-button`, `radius-plate`; type `heading` 700, `body` 400, `mono` 400 and 700; `safe-top`, `safe-bottom`, `size-hit`.

## Motion

- **Reel zoom open / close** (Moment): opens out of the tapped poster and closes into the last watched tile; the chrome fades in over 150 ms once the open settles.
- **Reel cube turn** (Reactive): the horizontal drag between reels. Reduce Motion: a cross-fade with the same commit rules.
- **Reel chrome fade** (Reactive): the hold. Reduce Motion: the chrome hides and returns at once.
- **Reel swipe-down dismiss** (Reactive). Reduce Motion: vertical move only, then a 200 ms fade.

The progress fill is playback, not decoration. The paused glyph and the couldn't-play badge are static.

## Accessibility

- With a screen reader the video area is one adjustable element labelled `Reel {n} of {total}, {subject}` (`+` after the total while more may load; subject `Your highlight reel, 28 seconds` or `Dana Okafor's highlight reel, 24 seconds`). Swipe up and down move next and previous.
- Custom actions: `Next reel`, `Previous reel`, `Pause` or `Play`, `Close`. The magic tap toggles pause; the escape closes.
- With a screen reader running there is no auto-advance and no hold; `Reel ended` is announced at the end of a reel, and the new position is announced after each move.
- `Couldn't play this one` is a polite live region (also announced on iOS).
- The bars, the rail labels and the paused glyph are hidden; each rail target carries its own spoken label. Every control is 44 x 44 (Close adds a 6 pt hit slop).
- Over media, text sits only on `on-media-badge` or a scrim (the on-media contrast rule).

## Source

`apps/mobile/components/highlight-viewer/stories/` (`stories-viewer.tsx`, `stories-face.tsx`, `stories-progress-bars.tsx`, `stories-paused-glyph.tsx`, `stories-cannot-play.tsx`, `stories-a11y.ts`, `use-stories-gestures.ts`, `use-stories-viewer.ts`), `apps/mobile/components/highlight-viewer/viewer-header.tsx`, `reel-overlay.tsx`, `reel-rail-button.tsx`, `viewer-actions.tsx`, `viewer-report.tsx`, `viewer-meta.tsx`, `viewer-subject-line.tsx`, `reel-scrims.tsx`, `viewer-copy.ts`, `transition/`; constants `apps/mobile/lib/highlight/stories-math.ts`; copy `apps/mobile/lib/highlight-share/share-copy.ts`, `apps/mobile/lib/highlight/highlight-copy.ts`, `apps/mobile/lib/moderation/moderation-copy.ts`.

## Web twin and parity

None. The public reel page on the web is a separate surface.

## Do and don't

- Do keep Share the only Signal Red control in the viewer; Save, Improve, Report and the top row are scrim fills.
- Do keep every control square-cornered (3 or 4 pt); the paused glyph is a square too.
- Do put the subject line only on someone else's reel; your own reel shows the date and handle.
- Don't add a back arrow or a title over the reel; Close sits top right and the burned-in name is the only name.
- Don't add text straight over the video without a badge or scrim.
- Don't make a tap animate a cube turn; taps are cuts.
