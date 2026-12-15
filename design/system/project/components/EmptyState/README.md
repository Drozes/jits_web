# EmptyState

EmptyState covers what a list or section shows when it has nothing to show or could not load: the centred panel (empty, filtered, error), the dashed empty box, the degraded plate with Retry, and the list footer's loading and retry rows.

## What it is

Four local patterns with one job: tell the athlete why the space is empty and give them one next step. None of them is a shared component today; each lives beside the list it serves.

| Pattern | Where | Shape |
|---|---|---|
| Centred panel | Film tab library (`FilmRoomEmpty`, `FilmRoomError`) | no container: title, body, optional text action, centred, 48pt below the list header |
| Dashed empty box | Home Recent Activity | 1px dashed `hairline-strong` box, `radius-plate`, 21pt padding, centred text and optional link |
| Degraded plate | Arena roster (`RosterErrorPlate`) | a Plate with a 3pt `ink-3` left rail, kicker, sentence, outline Retry |
| List footer | Film tab library (`ListFooter`) | spinner, or a full-width "tap to retry" row, 24pt above and below |

## When to use it

- Use the centred panel when a whole screen's list is empty, filtered to nothing, or failed.
- Use the dashed box inside a section on a busy screen (Home), where a full panel would be too loud.
- Use the degraded plate when a live list could be wrong rather than empty (the Arena roster could not reach the lobby).
- Use the list footer for paging: the first page stays, only the next page failed.

### Rules

1. **Teach one next step.** Every empty state names the action that fills it ("Turn on filming at the face-off", "Find a match in the Arena", "Show all"). One action at most; it is a text link or an outline button, never a Signal Red fill.
2. **An error never looks like an empty.** Errors say they failed ("COULDN'T LOAD ...", "Couldn't load") and always offer Try again or Retry; an empty state never offers a retry. The degraded plate's `ink-3` rail marks "this may be wrong", not "nothing here".
3. **Ghost the real surface.** The state sits exactly where the content would, in the same container and gutter: the panel in the list, the dashed box in the section, the degraded plate in the roster's slot. Loading uses Skeleton shapes of the real rows, not a centred spinner (the footer spinner is the only spinner, and only under rows that already loaded).

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Panel | column, centred, 48pt top margin, 24pt sides, 8pt gap | |
| Panel title | JetBrains Mono 700 `caption` 11/14 caps `tracking-caps-l`, centred | `ink` |
| Panel body | Inter `body` 13 with line height 19, centred | `ink-2` |
| Panel action | Mono 700 `micro` 10/13 caps `tracking-caps-l`, 8pt above; hit slop 14 top and bottom, 8 sides; pressed opacity 0.7 | `ink` (fixed on development, ships with the next OTA: it was `signal-red-text`) |
| Dashed box | 1px dashed, `radius-plate` 4px, padding 21, centred | `hairline-strong` |
| Dashed box text | Inter `body` 13/17, centred | `ink-2` |
| Dashed box link | Mono 700 `micro` caps `tracking-caps-l`, 7pt above, hit slop 14 / 8 | `ink-2` |
| Degraded plate | Plate (`plate` fill, 1px `hairline`, `radius-plate`, padding 14) with a 3pt left rail | rail `ink-3` |
| Kicker | Mono 700 `micro` caps `tracking-caps-xl` 2.52px | `ink-2` |
| Sentence | Inter `body` 13/17, 3.5pt below the kicker | `ink` |
| Outline Retry | full width, min 44 tall, 14pt above, 1px edge, `radius-button` 3px, 17.5pt sides; DM Sans 700 `small` 12/16 caps `tracking-caps`; pressed `plate-bright` | `hairline-strong`, `ink-2` |
| Footer spinner | system activity indicator, 24pt above and below | `ink-2` in code (the spinner rule says `ink-3`: known drift) |
| Footer retry | full-width row, 24pt above and below, Mono 700 `micro` caps `tracking-caps-l` | `ink-2` |

## States

| Pattern | States |
|---|---|
| Centred panel | empty (no action); filtered to nothing ("Show all"); filtered while older pages are unsearched ("Search older matches"); error ("Try again") |
| Dashed box | Me scope with no matches (with the Arena link); All scope with no activity (no link) |
| Degraded plate | rest; Retry pressed (`plate-bright`); Retry disabled (reduced opacity) |
| List footer | loading more (spinner); failed (retry row); idle (32pt spacer) |

## Copy

Literal strings:
- "NO FILM YET" / "Your matches land here after the final whistle. Turn on filming at the face-off before your next match to get the film and a breakdown."
- "NO MATCHES FOR THIS FILTER" / "Try another result or opponent." / "Show all"
- "NO MATCHES FOR THIS FILTER YET" / "Older matches have not loaded yet." / "Search older matches"
- "COULDN'T LOAD YOUR MATCHES" / "Check your connection and try again." / "Try again"
- "COULDN'T LOAD MORE. TAP TO RETRY"
- "No matches yet, your first match is waiting." / "Find a match in the Arena →"
- "No recent activity yet. Go live in the Arena to get started."
- "Couldn't load" / "We couldn't reach the lobby, so this list is not showing who is actually here." / "Retry"

Voice: plain, second person, no blame, no exclamation marks.

## Motion

None of these states animates. The loading that precedes them uses "Skeleton shimmer". The footer spinner is the platform indicator.

## Accessibility

- Panel actions, the dashed box link, the footer retry row and Retry are `button`s named by their visible text.
- Text actions reach about 41pt with their hit slop (13pt line plus 14 + 14); the outline Retry and the footer row are 44pt or taller.
- Panel titles are plain text, not headers; the screen keeps its own heading.
- Colour never carries the error: the copy says it failed.

## Do / Don't

- Do keep one action per state, and make it say what happens.
- Do keep the list's header and filters visible above a filtered-to-nothing panel, so "Show all" has context.
- Don't draw an empty state with a Signal Red fill, a red title or an illustration.
- Don't show a retry on a true empty, or an empty message after a failed read.
- Don't replace rows that already loaded with an error panel when only the next page failed; use the footer.

## Source

- `apps/mobile/components/film-room/film-room-states.tsx` (`Panel`, `FilmRoomEmpty`, `FilmRoomError`, `ListFooter`)
- `apps/mobile/app/(app)/(tabs)/matches/index.tsx` (where they mount)
- `apps/mobile/components/dashboard/recent-activity-section.tsx` (dashed box)
- `apps/mobile/components/arena/arena-plates.tsx` (`RosterErrorPlate`, `OutlineButton`, `DEGRADED_RAIL`)
- `apps/mobile/components/ui/elo-system/plate.tsx`
