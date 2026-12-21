# StepBar

StepBar is the 48pt bar at the top of each signup step: a back chevron, four progress pips and a mono "N of 4" counter.

**Status: Built, mobile only, not shipped.** Part of the signup G·K kit (epic jits-643p, spec `specs/signup-gk/spec.md` section 9); it ships when the new signup flow goes live behind its flag. There is no web twin: web signup is not part of this work (spec PM12).

## Props, variants, states

| Prop | Type | Notes |
|---|---|---|
| `step` | number | 1-based current step |
| `total` | number | default 4 |
| `onBack` | `() => void` | shows the 44pt back chevron; leave it out on step 1 |
| `leading` | ReactNode | drawn in the back slot when there is no `onBack` (step 1's quiet "Sign out" link, spec PM15) |
| `progressLabel` | string | the pip track's label, default "Signup progress" |
| `testID` | string | the back button is `<testID>-back` |

| State | Look |
|---|---|
| Step 1 | no chevron; the `leading` slot (or a 44pt spacer) |
| Steps 2 to 4 | chevron-left 20pt in `ink-2`, 44 x 44 target |
| Pips | done and current `signal-red`, upcoming `hairline-strong` |

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Bar | 48pt tall, padding 0 16 0 5.25, gap 10.5 | |
| Back | 44 x 44 button, lucide ChevronLeft 20, stroke 2 | `ink-2` |
| Pips | `WizardPips`: 42 x 3.5 segments, 7 apart, centered in the remaining width; on a narrow phone at a large text size they shrink to fit (`flexShrink`) | `signal-red`, `hairline-strong` |
| Counter | JetBrains Mono `micro` 10/13, caps, `tracking-caps-xl`, tabular, one line, at least 52pt wide and growing to fit "4 OF 4" at the 1.3x cap, never shrinks, right-aligned | `ink-3` |

## Tokens used

`signal-red` (pips, kit decision 12: wizard progress is brand chrome), `hairline-strong`, `ink-2`, `ink-3`.

## Motion

None. Pips change on the next screen; no fill animation.

## Accessibility

- Back is a `button` labelled "Back".
- The pip track is a `progressbar` (min 1, max 4, now = step) labelled "Signup progress".
- The counter caps Dynamic Type at 1.3x (fixed-height chrome, Accessibility.md).

## Source

- `apps/mobile/components/ui/elo-system/step-bar.tsx` (`StepBar`, `STEP_BAR_MAX_FONT_SCALE`)
- `apps/mobile/components/profile-setup/wizard-progress.tsx` (`WizardPips`, shared with the old wizard's `WizardProgress`, whose look is unchanged)

## Web twin and parity

None (mobile only).

## Do and don't

- Do hide the chevron on step 1; offer Sign out there instead.
- Don't add a title to the bar; the step's own title sits below it.
- Don't color the counter; it is metadata.
