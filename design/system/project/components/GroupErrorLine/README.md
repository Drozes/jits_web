# GroupErrorLine

GroupErrorLine is one error for a whole group of fields or boxes, in `negative`, under the group.

**Status: Built, mobile only, not shipped.** Part of the signup G·K kit (epic jits-643p, spec `specs/signup-gk/spec.md` section 9); it ships when the new signup flow goes live behind its flag. There is no web twin: web signup is not part of this work (spec PM12).

## Props, variants, states

| Prop | Type | Notes |
|---|---|---|
| `message` | string or null | nothing renders while it is null or empty |
| `className`, `testID` | | |

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Row | margin-top 10.5, gap 5.25, top-aligned | |
| Icon | lucide CircleAlert 16, stroke 2 | `negative` |
| Message | Inter 500 `callout` 14/18 | `negative` |

## Copy

"Tick both boxes to continue" (Agreement). Say what to do, in one sentence, never "Invalid".

## Motion

None.

## Accessibility

`accessibilityRole="alert"` with an assertive live region (Android reads it); on iOS it is announced with `announceForAccessibility` when it appears. Pair it with focus on the first field to fix (ConsentBlock does).

## Source

`apps/mobile/components/ui/elo-system/group-error-line.tsx`

## Web twin and parity

None (mobile only).

## Do and don't

- Do keep the group usable while it shows.
- Don't use Signal Red; errors are `negative`.
