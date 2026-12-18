import * as React from "react";
import { Keyboard, Platform, type KeyboardEvent } from "react-native";
import { useReduceMotion } from "@/lib/motion";

/**
 * The software keyboard's height on both platforms (0 while hidden), for
 * chrome pinned to the bottom of a screen that has to ride above it
 * (`PinnedCtaBar`, signup G·K spec 5.1).
 *
 * - iOS: `keyboardWillShow` / `keyboardWillHide`, and the next layout is
 *   scheduled on the keyboard's own curve (`Keyboard.scheduleLayoutAnimation`)
 *   so the bar moves with it. Reduce Motion: no animation, an instant jump.
 * - Android: `keyboardDidShow` / `keyboardDidHide` (no "will" events). The
 *   app runs edge-to-edge (`app.json` `edgeToEdgeEnabled`), so the window is
 *   not resized for the IME and the full height must be lifted by hand.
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
      apply(e, Math.max(0, e?.endCoordinates?.height ?? 0)),
    );
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", (e) => apply(e, 0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return height;
}
