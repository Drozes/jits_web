import * as React from "react";
import { Pressable, Share, View } from "react-native";
import { ArrowUpRight } from "lucide-react-native";
import { toast } from "@/components/ui";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { buildShareUrl, buildShareText } from "@jits/shared/utils";

/** The athlete profile's header Share action (moved out of the screen unchanged, PFA M-1). */
export function ShareAthleteButton({
  athleteId,
  displayName,
}: {
  athleteId: string;
  displayName: string;
}) {
  const tokens = useThemedTokens();
  async function handleShare() {
    try {
      const url = buildShareUrl("athlete", athleteId);
      const text = buildShareText({ type: "athlete", data: { displayName } });
      await Share.share({ title: `${displayName} on ELO RATED`, message: `${text}: ${url}`, url });
    } catch (err) {
      console.warn("[athlete] share failed", err);
      toast.error("Could not share");
    }
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Share"
      onPress={handleShare}
      hitSlop={10}
      className="w-8 h-8 items-center justify-center rounded-xs active:bg-surface-3"
    >
      <View pointerEvents="none">
        <ArrowUpRight size={18} color={tokens.textSecondary} />
      </View>
    </Pressable>
  );
}
