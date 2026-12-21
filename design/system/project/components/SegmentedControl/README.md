# SegmentedControl

SegmentedControl is a full-width choice of two or three options in equal 44pt segments.

**Status: Built, mobile only, not shipped.** Part of the signup G·K kit (epic jits-643p, spec `specs/signup-gk/spec.md` section 9); it ships when the new signup flow goes live behind its flag. There is no web twin: web signup is not part of this work (spec PM12).

## Props, variants, states

| Prop | Type | Notes |
|---|---|---|
| `options` | `{ value, label }[]` | two or three (decision 14: more belongs in a list) |
| `value` | value or null | null while nothing is chosen |
| `onChange` | `(value) => void` | not called for the current option |
| `label` | string | the radiogroup's label, for example "Gender" |
| `invalid` | boolean | a missed required choice: unchosen segments take a `negative` edge |
| `testID` | string | each segment is `<testID>-<value>` |

| State | Look |
|---|---|
| Unselected | fill `plate`, edge `hairline-strong`, label `ink-2` |
| Selected | fill `plate-bright`, edge `hairline-strong`, label `ink`, ink check 14 (decision 9) |
| Pressed | the 0.7 dip (`StatePressable dim`) |
| Invalid | unchosen segments' edge `negative`; never on the selected one |

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Row | gap 7 | |
| Segment | flex 1, 44pt tall, radius 2, 1pt edge | as above |
| Label | DM Sans 700 `small` 12, caps, `tracking-caps`; capped at 1.3x | `ink` / `ink-2` |

## Motion

Reactive: the 0.7 press dip; a new choice fires the `select` haptic. No slide.

## Accessibility

A `radiogroup` (labelled) of `radio`s with `accessibilityState.checked`. Targets are 44pt tall.

## Source

`apps/mobile/components/ui/elo-system/segmented-control.tsx`

## Web twin and parity

None (mobile only).

## Do and don't

- Do use it for a short, exclusive, required choice (gender, gi or no-gi).
- Don't use it to filter a list (that is Chip).
- Don't show the selected segment in red.
