# InsetFormGroup

InsetFormGroup is a short form drawn as one plate card of rows, each with a label column and its value (an input, a date chip or text), in the iOS Settings style.

**Status: Built, mobile only, not shipped.** Part of the signup G·K kit (epic jits-643p, spec `specs/signup-gk/spec.md` section 9); it ships when the new signup flow goes live behind its flag. There is no web twin: web signup is not part of this work (spec PM12).

## Props, variants, states

`InsetFormGroup`

| Prop | Type | Notes |
|---|---|---|
| `children` | `InsetFormRow`s | falsy children are skipped; a divider goes between rows only |
| `invalid` | boolean | the group edge turns `negative` |
| `className`, `testID` | | |

`InsetFormRow`

| Prop | Type | Notes |
|---|---|---|
| `label` | string | the visible label, in a 112pt column; hidden from assistive tech, so the input inside must take it as its `accessibilityLabel` |
| `children` | ReactNode | the value |

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Group | 1pt edge, radius 4 (`rounded-md`), clips its rows | fill `plate`, edge `hairline` (invalid `negative`) |
| Row | min-height 52, padding 0 14, label then value | |
| Label | Inter `callout` 14/18, 112pt wide | `ink` |
| Divider | 1pt, inset 14 from the left | `hairline-faint` |
| Date chip (in a row) | 36pt tall inside a 44pt button, radius 2, mono `callout` | fill `plate-bright`, edge `hairline-strong` |

## Motion

None.

## Accessibility

- Each input's `accessibilityLabel` is its row's visible label (the label Text is hidden to avoid a double read).
- Inputs placed in a row should set `keyboardAppearance` from the resolved theme (spec 8.1); the group does not set it for them.
- Errors go under the group with GroupErrorLine.

## Source

`apps/mobile/components/ui/elo-system/inset-form-group.tsx` (`InsetFormGroup`, `InsetFormRow`)

## Web twin and parity

None (mobile only).

## Do and don't

- Do group fields that belong together (name, birth date).
- Don't put a mono caps label above a row; the label column names it.
- Don't mix an InsetFormGroup and stacked FormFields in one step.
