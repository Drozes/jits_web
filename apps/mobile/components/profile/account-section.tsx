import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Contrast, Moon, Palette, Settings, Sun, UserPen } from "lucide-react-native";
import { useAuth } from "@/lib/auth/hooks";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useThemePreference, type ThemePreference } from "@/lib/theme";
import { Plate, MetaTag } from "@/components/ui/elo-system";
import { cn } from "@/lib/cn";
import { track } from "@/lib/analytics";
import { clearPendingInvite } from "@/lib/invites/pending-invite";
import { confirmSignOutWithPendingUploads } from "@/lib/video/sign-out-guard";

function SettingsRow({
  icon,
  label,
  destructive,
  onPress,
}: {
  icon?: React.ReactNode;
  label: string;
  destructive?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center px-4 h-12 border-t border-hairline-faint active:bg-surface-4"
    >
      {icon ? <View className="mr-3">{icon}</View> : null}
      <Text
        className={cn(
          "font-heading text-small uppercase tracking-caps",
          destructive ? "text-negative" : "text-ink",
        )}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** Auto first (it is the default); Auto is stored as "system" (spec signup-gk 8.2). */
export const THEME_OPTIONS: { value: ThemePreference; icon: typeof Sun; label: string }[] = [
  { value: "system", icon: Contrast, label: "Auto" },
  { value: "light", icon: Sun, label: "Light" },
  { value: "dark", icon: Moon, label: "Dark" },
];

function ThemeSwitcherRow() {
  // One source of truth: the preference the root restored (Auto when nothing
  // is stored), not a second read of storage.
  const { preference, setPreference } = useThemePreference();
  const tokens = useThemedTokens();

  return (
    <View className="flex-row items-center justify-between px-4 h-12">
      <View className="flex-row items-center">
        <View className="mr-3">
          <Palette size={16} color={tokens.textPrimary} />
        </View>
        <Text className="font-heading text-small text-ink uppercase tracking-caps">Theme</Text>
      </View>
      <View
        testID="theme-row"
        accessibilityRole="radiogroup"
        accessibilityLabel="Theme"
        className="flex-row rounded-xs overflow-hidden border border-hairline-strong"
      >
        {THEME_OPTIONS.map(({ value, icon: Icon, label }) => {
          const active = preference === value;
          return (
            <Pressable
              key={value}
              testID={`theme-option-${value}`}
              onPress={() => {
                if (active) return;
                // Tracked once the choice is saved (setPreference never rejects).
                void setPreference(value).then((changed) => {
                  if (changed) track("theme_changed", { preference: value, surface: "profile" });
                });
              }}
              hitSlop={{ top: 10, bottom: 10 }}
              accessibilityRole="radio"
              accessibilityLabel={`${label} theme`}
              accessibilityState={{ checked: active }}
              className={cn(
                "flex-row items-center px-2.5 py-1.5 active:opacity-70",
                active ? "bg-surface-4" : "bg-surface-3",
              )}
            >
              <View pointerEvents="none">
                <Icon size={12} color={active ? tokens.textPrimary : tokens.textTertiary} />
              </View>
              <Text
                className={cn(
                  "font-mono-bold tabular-nums text-micro ml-1 uppercase tracking-caps-l",
                  active ? "text-ink" : "text-ink-3",
                )}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function AccountSection() {
  const { athlete, signOut } = useAuth();
  const router = useRouter();
  const tokens = useThemedTokens();

  return (
    <View className="gap-3">
      <MetaTag>Account</MetaTag>
      <Plate className="p-0 overflow-hidden">
        <ThemeSwitcherRow />
        <SettingsRow
          icon={<UserPen size={16} color={tokens.textPrimary} />}
          label="Edit Profile"
          onPress={() => router.push("/profile-setup")}
        />
        <SettingsRow
          icon={<Settings size={16} color={tokens.textPrimary} />}
          label="Settings & Privacy"
          onPress={() => router.push("/(app)/settings")}
        />
        <SettingsRow
          label="Sign Out"
          destructive
          onPress={async () => {
            // Asks first only when a match film is still uploading (jits-n2im.6).
            if (!(await confirmSignOutWithPendingUploads(athlete?.display_name))) return;
            await clearPendingInvite();
            await signOut();
          }}
        />
      </Plate>
    </View>
  );
}
