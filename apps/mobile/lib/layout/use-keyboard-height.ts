import * as React from "react";
import { Dimensions, Keyboard, Platform, type KeyboardEvent } from "react-native";
import { useReduceMotion } from "@/lib/motion";

/**
 * How far the keyboard's top edge sits above the PHYSICAL bottom of the
 * screen on Android, in dp: what a bar pinned to the bottom of an
 * edge-to-edge window must lift by to sit on the keyboard.
 *
 * Not `endCoordinates.height`: on API 30+ RN reports that as
 * `ime.bottom - systemBars.bottom` (ReactRootView.checkForKeyboardEvents),
 * so it leaves out the navigation bar under the keyboard (48dp on 3-button
 * nav, about 24dp on gesture nav) and a bar lifted by it ends up behind the
 * keyboard. `endCoordinates.screenY` is the keyboard's top in display
 * coordinates on every API level (the bottom of the visible display frame),
 * and `Dimensions.get("screen")` is the real display (`getRealMetrics`,
 * nav bar included). `Dimensions.get("window")` is not used: it comes from
 * `resources.displayMetrics`, which leaves the nav bar out on most devices.
 * Falls back to `height` when the payload has no usable `screenY`.
 */
export function androidKeyboardLift(e: KeyboardEvent | undefined): number {
  const screenY = e?.endCoordinates?.screenY;
  const screenHeight = Dimensions.get("screen").height;
  if (typeof screenY === "number" && screenY > 0 && screenY < screenHeight) {
    return screenHeight - screenY;
  }
  return Math.max(0, e?.endCoordinates?.height ?? 0);
}

/**
 * The room the software keyboard takes at the bottom of the screen on both
 * platforms (0 while hidden), for chrome pinned to the bottom of a screen
 * that has to ride above it (`PinnedCtaBar`, signup G·K spec 5.1). It is the
 * distance from the keyboard's top to the physical bottom edge, so a bar
 * lifted by it needs no safe-area padding of its own while it is up.
 *
 * - iOS: `keyboardWillShow` / `keyboardWillHide` (`height` already runs to
 *   the bottom edge, home indicator included); the next layout is scheduled
 *   on the keyboard's own curve (`Keyboard.scheduleLayoutAnimation`) so the
 *   bar moves with it. Reduce Motion: no animation, an instant jump.
 * - Android: `keyboardDidShow` / `keyboardDidHide` (no "will" or
 *   change-frame events), measured with `androidKeyboardLift` on every
 *   DidShow (the pre-API-30 path re-sends it when the keyboard's height
 *   changes). The app runs edge-to-edge (`app.json` `edgeToEdgeEnabled`), so
 *   the window is not resized for the IME and the lift is done by hand.
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = React.useState(0);
  const reduceMotion = useReduceMotion();
  const reduceRef = React.useRef(reduceMotion);
  reduceRef.current = reduceMotion;

  React.useEffect(() => {
    const ios = Platform.OS === "ios";
    const apply = (e: KeyboardEvent | undefined, next: number) => {
      if (ios && e && !reduceRef.current) Keyboard.scheduleLayoutAnimation?.(e);
      setHeight(next);
    };
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) =>
      apply(e, ios ? Math.max(0, e?.endCoordinates?.height ?? 0) : androidKeyboardLift(e)),
    );
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", (e) => apply(e, 0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return height;
}
