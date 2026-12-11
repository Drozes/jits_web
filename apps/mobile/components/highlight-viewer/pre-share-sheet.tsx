import * as React from "react";
import { BottomSheetModal, BottomSheetView, type BottomSheetBackdropProps } from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSheetSchemeScope } from "@/lib/theme/use-sheet-scheme-scope";
import { SheetBackdrop, useSheetChrome } from "@/components/ui/sheet";
import { useSheetBackHandler } from "@/components/ui/use-sheet-back-handler";

const renderBackdrop = (props: BottomSheetBackdropProps) => <SheetBackdrop {...props} pressBehavior="close" />;

interface PreShareSheetProps {
  open: boolean;
  /** Fired once the sheet has fully closed (swipe, backdrop, or `open` -> false). */
  onClosed: () => void;
  children: React.ReactNode;
  /** The sheet holds a text field: rise with the keyboard. */
  keyboard?: boolean;
}

/**
 * The gorhom modal around the pre-share flow. Per `notification-panel.tsx`,
 * only `dismiss()` a sheet this component presented and that has not closed
 * itself, or gorhom sticks in DISMISSING and the next `present()` is blank.
 */
export function PreShareSheet({ open, onClosed, children, keyboard = false }: PreShareSheetProps) {
  const ref = React.useRef<BottomSheetModal | null>(null);
  const presentedRef = React.useRef(false);
  // Background and handle come from the opener's scheme (forced dark in the
  // viewer); the portalled content re-enters that same scheme.
  const chrome = useSheetChrome();
  const scope = useSheetSchemeScope();
  const insets = useSafeAreaInsets();

  React.useEffect(() => {
    if (open) {
      ref.current?.present();
      presentedRef.current = true;
    } else if (presentedRef.current) ref.current?.dismiss();
  }, [open]);

  // Android back closes like a swipe, never the viewer behind (jits-mafl.2 M7).
  const onBack = React.useCallback(() => {
    const presented = presentedRef.current;
    if (presented) ref.current?.dismiss();
    return presented;
  }, []);
  const back = useSheetBackHandler({ open, onBack });
  // Closed: onChange(-1), or only onDismiss for a close during the present
  // animation (jits-mafl.2.1). Whichever comes first reports it, once.
  const handleClosed = React.useCallback(() => {
    if (!presentedRef.current) return;
    presentedRef.current = false;
    onClosed();
  }, [onClosed]);
  const handleChange = React.useCallback(
    (index: number) => {
      back.onChange(index);
      if (index === -1) handleClosed();
    },
    [back, handleClosed],
  );

  return (
    <BottomSheetModal
      ref={ref}
      enableDynamicSizing
      enablePanDownToClose
      onChange={handleChange}
      {...(keyboard ? { keyboardBehavior: "interactive" as const, keyboardBlurBehavior: "restore" as const, android_keyboardInputMode: "adjustResize" as const } : {})}
      onDismiss={handleClosed}
      accessible={false} // else the whole sheet is one "Bottom Sheet" leaf to VoiceOver
      backdropComponent={renderBackdrop}
      {...chrome}
    >
      <BottomSheetView style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 16 }}>
        {scope(children)}
      </BottomSheetView>
    </BottomSheetModal>
  );
}
