# ThemeSwitch

ThemeSwitch is the small Auto / Light / Dark control on the Welcome screen, so a new athlete can change the look before signing up. Auto follows the phone and is the default.

**Status: Specified, mobile only, not shipped.** Built by slice S3 of epic jits-643p (spec `specs/signup-gk/spec.md` sections 8.3 and 8.4, board GKT-04); this card is written from that spec. There is no web twin (spec PM12).

## Props, variants, states

| Segment | Glyph (lucide, 16, stroke 2) | Preference | Label |
|---|---|---|---|
| Auto | Contrast | `system` | "Auto appearance, matches your phone" |
| Light | Sun | `light` | "Light appearance" |
| Dark | Moon | `dark` | "Dark appearance" |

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

Reactive (registry row "Theme switch"): the selection moves at once (0ms), the `select` haptic fires, the choice is saved and the scheme is set. A tap on the current segment does nothing. The theme swap is a dip: a full-screen overlay in the old theme's `void` fades in over `duration.instant` (100ms), the theme swaps, and it fades out over `duration.instant`, on the UI thread. Reduce Motion: an instant cut; the haptic stays. Never on mount or on an OS appearance change. A 240ms true crossfade (`brandOut`) is deferred to a TestFlight build (it needs a native snapshot module).

## Accessibility

A `radiogroup` labelled "Appearance"; segments are `radio`s with `checked` only (no `selected`). No text, so it does not scale with Dynamic Type. The provider restyles in place, so VoiceOver focus stays on the control.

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

`apps/mobile/components/ui/elo-system/theme-switch.tsx` (slice S3; spec section 8.3). The Profile tab keeps `ThemeSwitcherRow` for later changes.

## Web twin and parity

None (mobile only).

## Do and don't

- Do keep it on Welcome only.
- Don't add text labels; the glyphs and their accessible labels carry it.
- Don't animate on mount or when the phone's appearance changes.
