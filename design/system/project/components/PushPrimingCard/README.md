# PushPrimingCard

PushPrimingCard explains why to allow notifications, on the screen shown before the system prompt.

**Status: Built, mobile only, not shipped.** Part of the signup G·K kit (epic jits-643p, spec `specs/signup-gk/spec.md` section 9); it ships when the new signup flow goes live behind its flag. There is no web twin: web signup is not part of this work (spec PM12).

## Props, variants, states

| Prop | Type | Notes |
|---|---|---|
| `title` | string | default "Get told when someone challenges you" |
| `body` | string | default "Turn on notifications and we'll tell you the moment a challenge comes in." |
| `testID` | string | |

No states: the card is presentational. Its actions ("Turn on notifications", primary; "Not now", ghost) live in the screen's PinnedCtaBar (bottom padding 24).

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Card | row, gap 14, padding 14, 1pt edge, radius 4 | fill `plate`, `hairline` |
| Icon box | 44 x 44, radius 2, 1pt edge; lucide Bell 22 | fill `plate-bright`, `hairline-strong`, icon `ink` |
| Title | DM Sans 700 `title` 18/22 | `ink` |
| Body | Inter `callout` 14/18, 5.25 below the title | `ink-2` |

## Copy

`PUSH_PRIMING_COPY` (`title`, `body`, `cta`, `later`).

## Motion

None.

## Accessibility

The title is a `header`; the icon box is hidden from assistive tech.

## Source

`apps/mobile/components/onboarding/push-priming-card.tsx`

## Web twin and parity

None (mobile only).

## Do and don't

- Do show it only before the OS prompt, once.
- Don't add a second red CTA to the card.
