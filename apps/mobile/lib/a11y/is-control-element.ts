import * as React from "react";

/**
 * Whether a child element is clearly a focusable control, for components that
 * hand a label to their child (InsetFormRow). Never compare `type === Text`
 * or `type === TextInput`: on a device NativeWind's jsxImportSource swaps
 * react-native components for "CssInterop.<Name>" wrappers (jest does not).
 */
type ControlProps = { onPress?: unknown; onChangeText?: unknown; accessibilityRole?: string; role?: string };
const STATIC_ROLES = new Set(["none", "text", "header", "summary", "image"]);
const isRole = (r?: string) => r != null && !STATIC_ROLES.has(r);

/** A TextInput (bare or NativeWind-wrapped, "CssInterop.TextInput") or an interactive element. */
export const isControlElement = (c: React.ReactNode) => {
  if (!React.isValidElement<ControlProps>(c)) return false;
  const t = c.type as { displayName?: string; name?: string } | string;
  const name = typeof t === "string" ? t : (t.displayName ?? t.name ?? "");
  const p = c.props;
  return /TextInput$/.test(name) || p.onPress != null || p.onChangeText != null || isRole(p.accessibilityRole) || isRole(p.role);
};
