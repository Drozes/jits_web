# GroupErrorLine

GroupErrorLine is one error for a whole group of fields or boxes, in `negative`, under the group.

**Status: Built, mobile only, not shipped.** Part of the signup G·K kit (epic jits-643p, spec `specs/signup-gk/spec.md` section 9); it ships when the new signup flow goes live behind its flag. There is no web twin: web signup is not part of this work (spec PM12).

## Props, variants, states

| Prop | Type | Notes |
|---|---|---|
| `message` | string or null | the line is empty (no height) while it is null or empty |
| `announce` | boolean | iOS: announce the message when it appears or changes. Default true; false when focus moves to the field whose label carries the error |
| `liveRegion` | boolean | Android: keep the assertive live region. Default true; false when focus moves to the field whose label carries the error, so TalkBack does not read the error twice. No effect on iOS |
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

`accessibilityRole="alert"` with an assertive live region. The view stays mounted while there is no message (it takes no height then) and only its content changes, so Android's live region announces each new message. iOS has no live regions: the message is announced with `announceForAccessibility` when it appears or changes, unless `announce={false}`. Pass `announce={false}` when the screen moves focus to the field to fix and that field's label carries the error (ConsentBlock does): an announcement would be cut off by the focus move. For the same reason pass `liveRegion={false}` there too (ConsentBlock does): on Android the live region would read the error and then the focused field's label would read it again.

## Source

`apps/mobile/components/ui/elo-system/group-error-line.tsx`

## Web twin and parity

None (mobile only).

## Do and don't

- Do keep the group usable while it shows.
- Don't use Signal Red; errors are `negative`.
