# StatusChip

StatusChip is the live status chip on the right of every tab root's header: one 28pt mono chip that says whether the athlete is live, what is happening on the mat, and whether a challenge or a result is waiting on them.

## What it is

A single control, `HeaderStatusChip`, with three tones and an optional second segment. It reads the app-wide Arena state (it never fetches) and always carries a label that starts "Live status:". The timekeeping chip is a separate fourth look that takes the same slot.

| Tone | Edge | Fill | Text | Glyph | States |
|---|---|---|---|---|---|
| Neutral | `ink-3` | none | `ink-3` | 6px `ink-3` ring | GO LIVE, GO LIVE · N, GOING LIVE, FINDING YOU, RECONNECTING, OFFLINE · RETRY, WAITING while not live |
| Live | `gain-green` | `gain-green` at 10% | `gain-green` | 6px `gain-green` dot | LIVE, LIVE · JUST YOU, LIVE · N, LIVE · N NEARBY, WAITING while live |
| Incoming | `signal-red` | none | `ink` | "!" | N WANT TO ROLL, {NAME} · m:ss |
| Timekeeping | `attention` | none | `attention` | lucide Timer 10, `attention` | TIMEKEEPING |

## When to use it

- Only in `BrandHeader`, right side, before the bell (8pt apart). One per screen.
- Pushed screens never show it; they get the non-interactive header live dot.
- Don't copy the chip into the body. The Arena body has its own ON AIR strip and Go live toggle.

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Target row | 44pt tall, max width 160 (CONFIRM included), shrinks with the header | |
| Frame | 28pt tall, drawn centred in the row (8pt above and below), 1px edge, `radius-tag` 2px | tone edge |
| Live fill | full frame, `gain-green` at opacity 0.1 | `gain-green` |
| Status segment | padding 8 left and right (4 right when CONFIRM follows), glyph gap 5 | |
| Glyph | 6px: dot (live), 1px ring (neutral), pulsing ring (GOING LIVE, FINDING YOU), "!" text (incoming), "◌" text (RECONNECTING) | tone |
| Text | JetBrains Mono 700 `micro` 10/13, uppercase, tabular figures, one line; Dynamic Type capped at 1.3 | tone text |
| Name | the only part that truncates (tail ellipsis) | tone text |
| CONFIRM segment | "▪ CONFIRM", padding right 8, min width 44; compact "▪" is a 44 by 44 square | tone text |
| Timekeeping | same frame and row, padding 8, Timer icon 10px plus TIMEKEEPING | `attention` |

The frame is drawn behind two separate pressables (status and CONFIRM) so each keeps a full 44pt target.

## States

- **Neutral**: GO LIVE (GO LIVE · N when N others are on the mat) goes live on tap; for the first 240 ms after the tap the chip holds still and takes no taps, then GOING LIVE (a network wait) or FINDING YOU (a fresh fix) shows, disabled; RECONNECTING opens the live menu; OFFLINE · RETRY retries going live.
- **Live**: LIVE · JUST YOU when nobody else is on the mat, LIVE · N for others on the mat, LIVE · N NEARBY when the mat is empty but athletes are close. Tap opens the live menu.
- **Waiting**: WAITING · {NAME} · m:ss while the athlete's own challenge counts down; green only while live, neutral otherwise. Tap opens the Arena (does nothing, read as text, on the Arena itself).
- **Incoming**: N WANT TO ROLL, or {NAME} · m:ss for a single challenge. Tap reopens the challenge prompt.
- **Timekeeping**: wins over every live state while the athlete is timing a match; tap goes to that match.
- **CONFIRM**: appended to any state when a result waits on the athlete's confirmation.
- **Pressed**: opacity 0.7 on the pressed segment.

### Fit rules

1. Try the full "▪ CONFIRM" with at least 3 letters of the name at the user's text size (up to 1.3).
2. If it does not fit, CONFIRM steps down to the lone "▪".
3. Then the text scale steps down by 0.05 until it fits, to 1 (0.8 when the header itself is narrow).
4. The name ellipsizes before anything else is cut; the left side of the header (wordmark and rating) never yields.

## Copy

Literal chip strings: GO LIVE, GO LIVE · N, GOING LIVE, FINDING YOU, RECONNECTING, OFFLINE · RETRY, LIVE, LIVE · JUST YOU, LIVE · N, LIVE · N NEARBY, WAITING · {NAME} · m:ss, N WANT TO ROLL, {NAME} · m:ss, TIMEKEEPING, ▪ CONFIRM, ▪. Counts above 99 read "99+". Names are uppercased in full and truncated by the fit, never shortened to initials. Names and counts in the preview are illustrative.

## Motion

- "LIVE pulse": the green dot while live.
- GOING LIVE and FINDING YOU draw a `PendingDot`, an `ink-3` ring on the same fixed pulse; it is not its own registry row, and it is static under Reduce Motion.
- "Blade clash" on the Arena tab icon belongs to the go-live transition, not to the chip.

## Accessibility

- Every label starts "Live status:" and never equals "Go live" or "Go offline" (the match-loop harness taps the Arena toggle by those names). Examples: "Live status: 2 athletes want to roll. Open challenge", "Live status: waiting for {name}, 42 seconds left. Open Arena", "Live status: Nobody else on your mat, 2 nearby. Open live menu", "Live status: going live", "Live status: reconnecting. Open live menu", "Live status: going live failed. Retry going live", "Live status: timekeeping {A} vs {B}".
- CONFIRM is its own button, label "Confirm result", 44pt square at minimum.
- GOING LIVE and FINDING YOU are disabled buttons; the WAITING chip on the Arena reads as text, not as a button that does nothing.
- When going live failed for location, the hint "Location needed to go live" is added.
- Colour is never the only signal: the copy changes with every state.

## Do / Don't

- Do keep the incoming red to the edge; the copy stays `ink`.
- Do keep green for live only; WAITING turns neutral the moment the athlete is not live.
- Don't use red or green on the timekeeping chip; it is `attention` only.
- Don't add a second chip or a badge next to it; the bell is the only other item on the right.
- Don't let the chip grow past 160 or push the wordmark.

## Source

- `apps/mobile/components/layout/header-status-chip.tsx` (`HeaderStatusChip`, `LiveStatusChip`, `TimekeepingChip`)
- `apps/mobile/lib/arena/header-chip-model.ts` (copy, tones, accessibility labels, `layoutChip` fit)
- `apps/mobile/components/ui/elo-system/live-pill.tsx` (`LiveDot`, `PendingDot`)
- `apps/mobile/lib/match-flow/timekeeper-copy.ts` (TK-H6)
- `apps/mobile/components/layout/brand-header.tsx` (`TabHeaderActions`)
- `apps/mobile/lib/arena/fresh-countdown.ts` (m:ss and the spoken countdown)
