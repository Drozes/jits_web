import * as React from "react";
import { Pressable, View } from "react-native";
import { Contrast, Moon, Sun } from "lucide-react-native";
import { cn } from "@/lib/cn";
import { haptics } from "@/lib/motion";
import { track } from "@/lib/analytics";
import { useThemedTokens, useThemePreference, type ThemePreference } from "@/lib/theme";
import type { AnalyticsEventProps } from "@jits/shared/analytics";

/**
 * The compact appearance switch (specs/signup-gk 8.3, board GKT-04): Auto,
 * Light, Dark as three 44 x 32 pt icon segments (136 x 34 pt with the
 * `hairline-strong` edge and dividers). Selected = `plate-bright`, `ink`
 * glyph and a 1 pt `ink-2` edge drawn over the control edge and the dividers
 * it meets; pressed = `plate-bright`, no edge; never red. Each segment gets
 * hitSlop 6 top and bottom (6 + 32 + 6 = 44 pt); the container stays
 * overflow visible so iOS keeps touches in the slop band. It writes the one
 * stored preference Profile writes (`elo-rated-theme-preference`) and changes
 * the theme through the root dip. Icon only, so Dynamic Type leaves it alone.
 * A real change tracks `theme_changed` with the required `surface` once the
 * choice is saved (`setPreference` resolves; it never rejects); a tap on the
 * current choice, or a quick repeat tap before the selection redraws,
 * tracks nothing.
 */
export const THEME_SWITCH_OPTIONS: readonly {
  value: ThemePreference;
  Icon: typeof Sun;
  label: string;
}[] = [
  { value: "system", Icon: Contrast, label: "Auto appearance, matches your phone" },
  { value: "light", Icon: Sun, label: "Light appearance" },
  { value: "dark", Icon: Moon, label: "Dark appearance" },
];

/** Pixel geometry (mobile rem is 14 px, so spacing classes would not land on 44 x 32). */
export const SEGMENT = { width: 44, height: 32 } as const;
const SEGMENT_CHECKED = { ...SEGMENT, zIndex: 1 } as const;
const DIVIDER = { width: 1, height: 32 } as const;
/** The selected edge sits 1 pt outside the segment, over the control edge and dividers. */
const EDGE = { position: "absolute", top: -1, bottom: -1, left: -1, right: -1 } as const;

export type ThemeSwitchSurface = AnalyticsEventProps<"theme_changed">["surface"];

export function ThemeSwitch({
  testID = "theme-switch",
  className,
  surface,
}: {
  testID?: string;
  className?: string;
  /** Where the switch sits, for the `theme_changed` event. */
  surface: ThemeSwitchSurface;
}) {
  const { preference, setPreference } = useThemePreference();
  const tokens = useThemedTokens();

  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel="Appearance"
      className={cn("flex-row self-start border border-hairline-strong rounded-xs bg-surface-3", className)}
      style={{ overflow: "visible" }}
    >
      {THEME_SWITCH_OPTIONS.map(({ value, Icon, label }, i) => {
        const checked = preference === value;
        return (
          <React.Fragment key={value}>
            {i > 0 ? <View className="bg-hairline-strong" style={DIVIDER} /> : null}
            <Pressable
              testID={`${testID}-${value}`}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked }}
              hitSlop={{ top: 6, bottom: 6 }}
              onPress={() => {
                if (checked) return;
                void haptics.select();
                void setPreference(value).then((changed) => {
                  if (changed) track("theme_changed", { preference: value, surface });
                });
              }}
              className={cn(
                "items-center justify-center",
                checked ? "bg-surface-4" : "bg-surface-3 active:bg-surface-4",
              )}
              style={checked ? SEGMENT_CHECKED : SEGMENT}
            >
              {checked ? (
                <View
                  testID={`${testID}-${value}-edge`}
                  pointerEvents="none"
                  className="border border-ink-2 rounded-xs"
                  style={EDGE}
                />
              ) : null}
              <View pointerEvents="none">
                <Icon size={16} strokeWidth={2} color={checked ? tokens.textPrimary : tokens.textTertiary} />
              </View>
            </Pressable>
          </React.Fragment>
        );
      })}
    </View>
  );
}
