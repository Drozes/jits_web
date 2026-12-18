import * as React from "react";
import { Text, View } from "react-native";
import { Swords } from "lucide-react-native";
import { inviteSignupBanner } from "@jits/shared/utils";
import { cn } from "@/lib/cn";
import { useThemedTokens } from "@/lib/theme/use-theme";

/**
 * The invite banner's two sentences (specs/signup-gk 5.2, COPY-DECK G-09).
 * The inviter's name is unknown before sign-in, so it always reads "Your
 * training partner"; the first sentence is drawn bold.
 */
export function inviteBannerParts(): { lead: string; rest: string } {
  const text = inviteSignupBanner("challenge", null);
  const cut = text.indexOf(". ") + 1;
  return { lead: text.slice(0, cut), rest: text.slice(cut + 1) };
}

/**
 * The invite banner (board GK-L-09 state 1): a Plate with the kit Arena icon
 * (lucide Swords at rest in a 44pt tile) and the challenge line. Shown on
 * Welcome, Email and every counted step while an invite is pending. Static,
 * read as one note.
 */
export function InviteBannerPlate({ className }: { className?: string }) {
  const tokens = useThemedTokens();
  const { lead, rest } = inviteBannerParts();
  return (
    <View
      testID="invite-banner"
      accessible
      accessibilityLabel={`${lead} ${rest}`}
      className={cn(
        "flex-row items-start gap-[14px] rounded-md border border-hairline bg-surface-3 p-[14px]",
        className,
      )}
    >
      <View className="h-[44px] w-[44px] items-center justify-center rounded-xs border border-hairline-strong bg-surface-4">
        <Swords size={22} color={tokens.textPrimary} strokeWidth={2} />
      </View>
      <Text className="flex-1 font-body text-subhead text-ink">
        <Text className="font-body-medium">{lead}</Text> {rest}
      </Text>
    </View>
  );
}
