# ThemeSwitch

ThemeSwitch is the small Auto / Light / Dark control on the Welcome screen, so a new athlete can change the look before signing up. Auto follows the phone and is the default.

**Status: Built, mobile only, not shipped.** Built by slice S3 of epic jits-643p (spec `specs/signup-gk/spec.md` sections 8.3 and 8.4, board GKT-04); this card matches the S3 component and `ThemeDip`. Slice S5 places it on Welcome. There is no web twin (spec PM12).

## Props, variants, states

| Segment | Glyph (lucide, 16, stroke 2) | Preference | Label |
|---|---|---|---|
| Auto | Contrast | `system` | "Auto appearance, matches your phone" |
| Light | Sun | `light` | "Light appearance" |
| Dark | Moon | `dark` | "Dark appearance" |

| Prop | Default | Use |
|---|---|---|
| `surface` | required | Sent with `theme_changed` (`"welcome"` or `"profile"`) |
| `testID` | `"theme-switch"` | Segments are `${testID}-system`, `-light`, `-dark` |
| `className` | none | Placement only |

| State | Look |
|---|---|
| Rest | fill `plate`, glyph `ink-3` |
| Selected | fill `plate-bright`, glyph `ink`, 1pt `ink-2` edge over the control edge (decision 19) |
| Pressed | fill `plate-bright`, no edge |

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Control | 136 x 34 visible, 1pt edge, radius 2, overflow visible | `hairline-strong` |
| Segment | 44 x 32, 1pt dividers, no gaps; hitSlop 6 top and bottom = 44 x 44 | |
| Placement | Welcome only, top right on the 16pt gutter (hit row 57 to 101pt from the top) | |

## Motion

Reactive (registry row "Theme switch"): the selection moves at once (0ms), the `select` haptic fires and the choice is saved (`elo-rated-theme-preference`, the key Profile writes). A tap on the current segment does nothing.

The theme change runs through the root `ThemeDip` (`apps/mobile/lib/theme/theme-dip.tsx`), Reanimated on the UI thread:

| Phase | Veil | Duration |
|---|---|---|
| Fade in | full screen, the OLD theme's `void` (`bgPrimary`), opacity 0 to 1 | `duration.instant` (100ms), linear |
| Swap | stays opaque; the scheme is applied (the latest choice, so a second tap during the fade in wins) and the veil takes the NEW theme's `void` | until the new theme has rendered; at most 300ms (`THEME_DIP_SWAP_TIMEOUT_MS`, a safety wait for when nothing re-renders, not a motion duration) |
| Fade out | the NEW theme's `void` (the theme that actually rendered), opacity 1 to 0 | `duration.instant` (100ms), linear |

- No dip when the choice resolves to the scheme already on screen, that is, switching from Auto to Light or Dark when the phone already shows that appearance: a plain swap.
- Choosing Auto from Light or Dark always dips: with an override on, the phone's own appearance cannot be read, so the change may be visible. On a phone already in the old appearance nothing re-renders, so the screen shows `void` for about 500ms (100ms in, the 300ms wait, 100ms out).
- A tap during the swap or the fade out applies at once, with no new dip.
- Reduce Motion: an instant cut, no veil; the haptic stays.
- Never on mount, and never when the phone itself changes appearance under Auto (iOS cuts; we follow).
- The veil takes no touches and is hidden from screen readers.
- A 240ms true crossfade (`brandOut`) is deferred to a TestFlight build (it needs a native snapshot module).

## Accessibility

A `radiogroup` labelled "Appearance"; segments are `radio`s with `checked` only (no `selected`). No text, so it does not scale with Dynamic Type. The provider restyles in place, so VoiceOver focus stays on the control.

## Analytics

A real change tracks `theme_changed { preference, surface }` (spec section 10) once the choice is saved (after `setPreference` resolves): `surface` is a required prop, `welcome` on Welcome, and the Profile theme row sends `profile`. A tap on the current segment tracks nothing.

## Contrast

| Pair | Paddock | Void |
|---|---|---|
| `ink` glyph on `plate-bright` | 13.27 | 12.18 |
| `ink-2` selected edge on `plate-bright` | 5.23 | 5.65 |
| `ink-3` glyph on `plate` | 5.15 | 5.10 |
| `ink-3` glyph on `plate-bright` (pressed) | 4.64 | 4.60 |
| `hairline-strong` control edge on `void` (decorative; the selected edge carries state) | 2.23 | decorative |

## Default theme (decision 20)

New installs follow the phone (Auto, `system`). A stored choice is kept: existing athletes keep what they set.

## Source

`apps/mobile/components/ui/elo-system/theme-switch.tsx` (slice S3; spec section 8.3). The Profile tab keeps `ThemeSwitcherRow` (`components/profile/account-section.tsx`) for later changes; it writes the same key and runs the same dip.

## Web twin and parity

None (mobile only).

## Do and don't

- Do keep it on Welcome only.
- Don't add text labels; the glyphs and their accessible labels carry it.
- Don't animate on mount or when the phone's appearance changes.
