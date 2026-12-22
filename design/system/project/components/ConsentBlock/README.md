# ConsentBlock

ConsentBlock is the signup agreement (step 1 of 4): the injury waiver plate ending in a "Section 5" link, then two required checkboxes for the Terms and Privacy Policy and for the waiver.

**Status: Built, mobile only, not shipped.** Part of the signup G·K kit (epic jits-643p, spec `specs/signup-gk/spec.md` section 9); it ships when the new signup flow goes live behind its flag. There is no web twin: web signup is not part of this work (spec PM12).

## Props, variants, states

| Prop | Type | Notes |
|---|---|---|
| `termsChecked`, `waiverChecked` | boolean | |
| `onToggleTerms`, `onToggleWaiver` | `() => void` | |
| `errorAttempt` | number | failed CTA taps: 0 shows no error; the parent adds 1 on each tap of the CTA with a box unticked (each one moves focus again) and sets it back to 0 once both are ticked |
| `lang` | `"en"` or `"fr"` | passed to `legalHref` |

| State | Look |
|---|---|
| Unticked | box fill `plate`, edge `ink-3` |
| Ticked | box fill `plate-bright`, ink check 13, edge `ink-3` |
| Missed (`errorAttempt` above 0) | the unticked box and its row take a `negative` 1pt edge; GroupErrorLine "Tick both boxes to continue"; focus moves to the first unticked box |

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Waiver label | "Injury waiver", mono 700 `micro` caps, `tracking-caps-l`, 24 above, 7 below | `ink-3` |
| Waiver plate | 1pt edge, radius 4, padding 14; Inter `subhead` | fill `plate`, `hairline`, text `ink` |
| Box group | transparent, 1pt edge, radius 4, 14 below the plate | `hairline` |
| Row | min-height 64, padding 14, gap 10.5; the whole row is the checkbox | missed edge `negative` |
| Box | 17.5 x 17.5, radius 2, 1pt edge | `ink-3` edge (decision 21) |
| Divider | 1pt, inset 42 | `hairline-faint` |
| Links | Inter 500, underlined | `ink` |

## Copy

- Waiver: "Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, including for negligence. Read Section 5." (ELO RATED never wraps.)
- Boxes: "I agree to the Terms of Service and Privacy Policy"; "I accept the injury waiver and release (Section 5)".
- Error: "Tick both boxes to continue".
- Pinned bar, above "Agree and continue": "We save the version you accept and the time." (`ConsentVersionLine`).

## Required box edge (decision 21)

`hairline-strong` measures 2.23:1 on `void`, under the 3:1 minimum for a control's edge, so a required box uses `ink-3`: 6.40:1 light, 6.14:1 dark on `void`. Only these consent boxes changed; the old wizard's Terms box (`tos-step.tsx`) is unchanged because the old signup stays as it is behind the flag.

## Motion

None.

## Accessibility

- Each row is a `checkbox` with `checked`, labelled with its whole sentence.
- The Terms row offers "Open the Terms of Service" and "Open the Privacy Policy" as accessibility actions, since a screen reader treats the row as one control. Links inside the label and the plate are `link`s.
- On every failed tap, focus moves to the first unticked box after the frame that draws the error (`focusForAccessibility` in `apps/mobile/lib/a11y/focus.ts`: iOS `sendAccessibilityEvent(ref, "focus")`, Android `setAccessibilityFocus(findNodeHandle(ref))`). A missed box's label carries the error after its sentence ("I accept the injury waiver and release (Section 5), Tick both boxes to continue") and its hint is "Required", so the error is read where focus lands even with VoiceOver hints off, and never twice.
- The error line is an alert. It stays mounted and only its text changes. It makes no separate announcement here on either platform: on iOS `announce={false}` (the focus move would cut it off) and on Android `liveRegion={false}` (TalkBack would read it, then read it again in the focused box's label). The focused box's label carries the error.
- The CTA stays tappable while unticked (dimmed, never silently dead), so a tap can explain what is missing.

## Source

- `apps/mobile/components/onboarding/consent-block.tsx` (`ConsentBlock`)
- `apps/mobile/components/onboarding/consent-row.tsx` (`ConsentRow`, the box and row)
- `apps/mobile/components/onboarding/consent-waiver.tsx` (`WaiverPlate`, `InlineLink`, `ConsentVersionLine`)
- `apps/mobile/components/onboarding/consent-copy.ts` (`CONSENT_COPY`)
- `apps/mobile/lib/legal/legal-copy.ts` (`legalHref`; "Section 5" opens `/legal/terms?section=5`)

## Web twin and parity

None (mobile only).

## Do and don't

- Do keep both boxes unticked by default.
- Don't merge the two boxes into one; the waiver needs its own consent.
- Don't use `hairline-strong` for a required box's edge.
