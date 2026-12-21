import { AccessibilityInfo, Platform, findNodeHandle, type View } from "react-native";

/**
 * Moves the screen reader's focus to a mounted view (VoiceOver / TalkBack).
 * iOS: the ref-based `sendAccessibilityEvent(view, "focus")`. Android:
 * `setAccessibilityFocus(findNodeHandle(view))`. Call it after the frame that
 * lays the view out (`requestAnimationFrame`), or focus can land on nothing.
 */
export function focusForAccessibility(view: View | null | undefined): void {
  if (!view) return;
  if (Platform.OS !== "android") {
    AccessibilityInfo.sendAccessibilityEvent(view, "focus");
    return;
  }
  const tag = findNodeHandle(view);
  if (tag != null) AccessibilityInfo.setAccessibilityFocus(tag);
}
