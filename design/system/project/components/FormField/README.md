# FormField

FormField is the labelled text input used on every form in the app: a mono-caps label (with an optional Required or Optional MetaTag) over a plate-tier input with a 1px edge that turns ink-2 on focus and negative on error, with a helper or error line under it; the card also covers the Switch used for settings toggles.

## What it is

Two implementations share one look:

- `EloField` + `EloTextInput` (profile setup, edit profile, new gym sheet, report and admin forms). The field owns the label row, the optional tag and the helper or error line; the input reads the field's label as its accessible name.
- `AuthFormField` (login, sign up, password reset). The same label, input and error, plus the password eye toggle.

`Switch` is the app's only toggle: a React Native switch with brand colors and a required accessible label.

## When to use it

- Use FormField for any free-text entry: names, email, password, weight, gym name, Instagram handle.
- Use SearchSelect (see that card) when the answer comes from a list (gym, city, opponent). Its trigger is a FormField-shaped box.
- Use Switch for an on/off setting that takes effect at once (notification categories, timekeeping availability). Do not use it for a choice that needs a Save step.

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Field stack | column, gap 7px (`gap-2`) | |
| Label row | row, gap 7px; label then optional MetaTag | |
| Label | DM Sans 700, `micro` 10/13, uppercase, `tracking-caps-xl` 2.52px | `ink-3` |
| MetaTag | "Required" or "Optional", mono 10px caps, 1px edge, `radius-tag` 2px | `hairline`, `ink-2` (see MetaTag) |
| Input | padding 10.5px 14px (`py-3 px-4`), Inter 400 `callout` 14/18, 1px edge, `radius-tag` 2px (`rounded-xs`); about 41px tall | fill `plate`, text `ink`, placeholder `ink-3` |
| Edge | rest `hairline-strong`, focused `ink-2`, error `negative` | |
| Password toggle | lucide Eye / EyeOff 18px at right 10.5px; input right padding 38.5px (`pr-11`) | `ink-3` |
| Helper line | Inter 400 `small` 12/16 | `ink-3` |
| Error line | Inter 400 `small` 12/16, replaces the helper | `negative` |
| Switch (iOS) | 51 x 31 track, 27px thumb | track on `ink`, off `ink-3`; thumb `void` |
| Settings toggle row | row, gap 10.5px, padding 10.5px 14px; mono `micro` caps label (`tracking-caps-l`, 3.5px below), Inter `small` description; rows split by 1px `hairline-faint` inside a Plate with no padding | `ink-3` label and description |

## States

| State | Look |
|---|---|
| Rest | `hairline-strong` edge, placeholder in `ink-3`, helper line if any |
| Focused | `ink-2` edge. No glow, no red. |
| Filled | value in `ink` |
| Error | `negative` edge and the error line in `negative` instead of the helper |
| Password hidden / shown | Eye (label "Show password") / EyeOff (label "Hide password") |
| Disabled | the caller sets `editable={false}`; no separate style today |
| Switch on / off | `ink` track / `ink-3` track, `void` thumb |

## Copy

Literal strings from code (sample values in the preview are illustrative):

- Login: label "Email", placeholder "you@example.com", error "Enter a valid email"; label "Password", placeholder "Your password", error "At least 8 characters".
- Profile setup: "First Name", helper "Your name as it will appear to other athletes.", placeholder "First name"; "Weight (lbs)", placeholder "e.g. 155", error "Enter a weight between 50 and 400 lbs."
- New gym sheet: "Gym name"; "City" with tag "Required" and helper "Picked from the suggestions, so teammates land on the same city."; "Gym Instagram" with tag "Optional", placeholder "@gymhandle", error "Use up to 30 letters, numbers, periods or underscores."
- Notification settings: "CHALLENGES" / "New, accepted, declined, and expiring challenges"; "MATCHES" / "Match start notifications"; "FRIENDS ON THE MAT" / "A friend goes live, or someone you invited joins".

Rules: labels name the thing, not an instruction. Errors say what to enter, in one short sentence, never "Invalid".

## Motion

None. Edge color changes are instant. The Switch uses the platform's own thumb slide (not a registry row).

## Accessibility

- The visible label is the input's accessible name. `EloTextInput` takes the field's label as its default `accessibilityLabel` and the visible label is then hidden from assistive tech so it is not read twice. `AuthFormField` sets `accessibilityLabelledBy` (Android) and `accessibilityLabel` (iOS).
- `EloField` errors are `accessibilityRole="alert"` with a polite live region, so they are announced when they appear. `AuthFormField` errors are plain text (not announced): known gap.
- The password toggle is a `button` with "Show password" / "Hide password"; its hit slop (13/13/13/8) gives a 44pt tall target that is 39pt wide.
- Inputs are about 41pt tall at default text size; the whole field grows with Dynamic Type.
- Switch requires `label` (the setting's visible name). React Native does not associate a sibling Text with a switch, so without it a screen reader says only "switch".

## Do / Don't

- Do keep the label above the input, in mono caps, every time. No floating labels.
- Do show one error per field, under it, in `negative`, and keep the rest of the form usable.
- Do use the Required / Optional MetaTag when a form mixes both; omit it when every field is required.
- Don't use Signal Red for a focused or invalid field: focus is `ink-2`, invalid is `negative`.
- Don't put helper text inside the input as a placeholder; placeholders show an example value only.
- Don't use a Switch for a destructive or delayed action.

## Source

- `apps/mobile/components/profile-setup/elo-form-field.tsx` (`EloField`, `EloTextInput`)
- `apps/mobile/components/auth/auth-form-field.tsx` (`AuthFormField`, password toggle)
- `apps/mobile/components/ui/switch.tsx` (`Switch`, `useSwitchColors`)
- `apps/mobile/app/(app)/settings/notifications.tsx` (toggle rows), `apps/mobile/components/profile-setup/new-gym-sheet.tsx`, `apps/mobile/lib/profile-setup/gym-copy.ts` (copy)
