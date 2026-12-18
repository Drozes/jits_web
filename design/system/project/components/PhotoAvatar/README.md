# PhotoAvatar

PhotoAvatar is the 112pt square profile photo used on Welcome and the Photo step: the photo or the athlete's initials, where the photo came from, and the actions to change it.

**Status: Built, mobile only, not shipped.** Part of the signup G·K kit (epic jits-643p, spec `specs/signup-gk/spec.md` section 9); it ships when the new signup flow goes live behind its flag. There is no web twin: web signup is not part of this work (spec PM12).

## Props, variants, states

| Prop | Type | Notes |
|---|---|---|
| `displayName` | string or null | for the initials |
| `photoUrl` | string or null | through `athletePhotoSource` |
| `source` | `"google"`, `"upload"` or null | `"google"` draws "From your Google account" |
| `onPick` | `() => void` | the square and "Add photo" / "Change photo" |
| `onRemove` | `() => void` | shows "Remove" next to "Change photo" when there is a photo |
| `busy` | boolean | spinner over the square on `on-media-scrim`; presses ignored |
| `testID` | string | parts: `-square`, `-source`, `-pick`, `-remove`, `-busy` |

| State | Look |
|---|---|
| Photo | the photo, 1pt `hairline` edge; ghost "Change photo", a 1 x 16 `hairline` separator, ghost "Remove" |
| Photo from Google | as above, plus the source line |
| No photo | DM Sans 700 `display-36` initials (Dynamic Type capped at 1) on `plate-bright` with a `hairline-strong` edge; a 36pt camera mark at bottom right (-7), `panel` fill, `hairline-strong` edge, lucide Camera 18 `ink`; ghost "Add photo" |
| Busy | spinner, presses ignored |

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Square | 112 x 112, radius 4, clips the photo | |
| Source line | 10.5 below; Google G 14 then Inter `small` 12/16, gap 6 | `ink-3` |
| Actions | ghost Buttons, 44pt tall, gap 7 | `ink` |

The Google G keeps Google's own four colors: it is a third-party mark that may not be recolored, and it is the only non-token color in the kit's signup pieces (`components/onboarding/google-mark.tsx`).

## Motion

None beyond the Button's own press.

## Accessibility

The square is a `button` labelled "Add photo" or "Change photo", with `busy` and `disabled` while busy. The G mark is decorative.

## Source

- `apps/mobile/components/onboarding/photo-avatar.tsx`
- `apps/mobile/components/onboarding/google-mark.tsx`

## Web twin and parity

None (mobile only). The profile tab keeps its 80pt `ProfileAvatar`.

## Do and don't

- Do say where a photo came from when the app supplied it.
- Don't round the square.
