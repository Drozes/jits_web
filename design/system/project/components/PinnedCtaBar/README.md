# PinnedCtaBar

PinnedCtaBar is the bottom bar that holds a step's primary action (and any line or ghost action that goes with it). It rides above the software keyboard on iOS and Android and otherwise clears the home indicator.

**Status: Built, mobile only, not shipped.** Part of the signup G·K kit (epic jits-643p, spec `specs/signup-gk/spec.md` section 9); it ships when the new signup flow goes live behind its flag. There is no web twin: web signup is not part of this work (spec PM12).

## Props, variants, states

| Prop | Type | Notes |
|---|---|---|
| `children` | ReactNode | stacked 10.5pt apart (the CTA, a version line, a ghost "Not now") |
| `bottomPadding` | number | floor under the content while the keyboard is down; the bottom safe-area inset wins when larger. Default 14 (board: 34 on form steps, 24 on Welcome / You're in) |
| `onHeightChange` | `(h: number) => void` | the bar's height, for a screen that scrolls a field into view |
| `testID` | string | |

| State | Look |
|---|---|
| Keyboard down | padding-bottom = max(safe-area bottom, `bottomPadding`) |
| Keyboard up | lifted by the distance from the keyboard's top to the screen's bottom edge; padding-bottom 10.5 (no safe-area padding: the keyboard covers the home indicator and nav bar) |

## Anatomy

| Part | Spec | Tokens |
|---|---|---|
| Bar | column, gap 10.5; padding 14 top, 16 sides | fill `panel` |
| Top edge | 1pt | `hairline` |

## Layout rule

Render it as the LAST child of a flex-1 column, after a flex-1 ScrollView. It takes its own room, so the scroll view ends at the bar's top edge and the bar never covers a field. The column must reach the window's bottom edge (no bottom safe-area padding of its own); the bar pads the home indicator itself.

## Keyboard

`useKeyboardHeight()` (`apps/mobile/lib/layout/use-keyboard-height.ts`):

- iOS: `keyboardWillShow` / `keyboardWillHide`; the move is scheduled on the keyboard's own curve (`Keyboard.scheduleLayoutAnimation`), skipped under Reduce Motion.
- Android: `keyboardDidShow` / `keyboardDidHide`, re-measured on every DidShow. The app runs edge-to-edge (`edgeToEdgeEnabled`), so the window is not resized for the IME and the bar lifts itself by `androidKeyboardLift`: `Dimensions.get("screen").height - endCoordinates.screenY`, the keyboard's top to the physical bottom edge. Not `endCoordinates.height`: on Android 11+ React Native reports that without the navigation bar under the keyboard (48dp on 3-button nav, about 24dp on gesture nav), which would leave the CTA behind the keyboard.

## Motion

The keyboard's own system motion on iOS (not a registry row: the bar follows the OS keyboard). Reduce Motion: an instant jump.

## Accessibility

The bar adds no role of its own; its children carry theirs. It never hides a field, so focus order stays top to bottom.

## Source

- `apps/mobile/components/ui/elo-system/pinned-cta-bar.tsx`
- `apps/mobile/lib/layout/use-keyboard-height.ts`

## Web twin and parity

None (mobile only).

## Do and don't

- Do keep one primary (Signal Red) Button in it.
- Don't position it absolutely over the scroll view.
- Don't put form fields in it.
