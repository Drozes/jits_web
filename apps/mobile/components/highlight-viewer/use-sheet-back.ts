import * as React from "react";
import { BackHandler } from "react-native";

/**
 * Android back closes an open viewer sheet, not the viewer (jits-19w7.1):
 * while `open`, the sheet registers its own `hardwareBackPress` handler.
 * Handlers run newest first, so it runs before the viewer shell's close.
 */
export function useSheetBack(open: boolean, close: () => void): void {
  const closeRef = React.useRef(close);
  closeRef.current = close;
  React.useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      closeRef.current();
      return true;
    });
    return () => sub.remove();
  }, [open]);
}
