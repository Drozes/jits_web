/**
 * Settings > Staff > Connect Claude (jr_be spec 027). Shown only when the
 * server answers `staff: true`; hidden while loading, on any error, offline
 * and on a backend without the function, so everyone else sees Settings as
 * before. Not part of the admin section: the gate is staff status, not
 * `athletes.platform_role`.
 */
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { Link, type Href } from "expo-router";
import { Plate } from "@/components/ui/elo-system";
import { useAuth } from "@/lib/auth/hooks";
import { CONNECT_CLAUDE_COPY as COPY } from "@/lib/staff/connect-claude-copy";
import { useStaffLinkStatus } from "@/lib/staff/use-staff-link-status";

export function StaffPlate() {
  const { user } = useAuth();
  // No signed-in user id, no status read.
  return user?.id ? <StaffRows /> : null;
}

function StaffRows() {
  const { data, error } = useStaffLinkStatus();
  if (error || !data?.staff) return null;

  return (
    <View className="gap-2" testID="settings-staff">
      <Text
        accessibilityRole="header"
        className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l px-1"
      >
        {COPY.section}
      </Text>
      <Plate className="p-0 overflow-hidden">
        <Link href={"/settings/connect-claude" as Href} asChild>
          <Pressable
            testID="settings-connect-claude"
            accessibilityRole="link"
            accessibilityLabel={COPY.title}
            className="flex-row items-center justify-between px-4 py-3 min-h-11 active:bg-surface-4"
          >
            <Text className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l">
              {COPY.title}
            </Text>
            {/* The same chevron as the other Settings rows. */}
            <Text
              className="font-mono tabular-nums text-callout text-ink-3"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {"\u203A"}
            </Text>
          </Pressable>
        </Link>
      </Plate>
    </View>
  );
}
