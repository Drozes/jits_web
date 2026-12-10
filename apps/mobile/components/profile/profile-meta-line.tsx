import { Text, View } from "react-native";
import { Info } from "lucide-react-native";
import { isUnlistedGym } from "@jits/shared/gyms";
import { MetaTag } from "@/components/ui/elo-system";
import { GYM_COPY } from "@/lib/profile-setup/gym-copy";
import { useThemedTokens } from "@/lib/theme/use-theme";

const META_TEXT = "font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-xl text-center";
const SEP = "  ·  ";

interface ProfileMetaLineProps {
  gymName: string | null;
  /** `gyms.status` of the athlete's own gym; `unlisted` adds the tag and the info line. */
  gymStatus?: string | null;
  /** The rest of the meta line (weight, gender), already formatted. */
  rest: string[];
}

/**
 * The own Profile's meta line (gym, weight, gender). While the gym is
 * unlisted (spec gym-signup-private-gyms 5.3, board P-GS-E2 frame 2) the gym
 * name carries the `NOT LISTED YET` tag (GS-5) and one info line (GS-22)
 * follows; both go once the gym is `active`. Other athletes' profiles never
 * use the tag: they show the name as plain text.
 */
export function ProfileMetaLine({ gymName, gymStatus, rest }: ProfileMetaLineProps) {
  const tokens = useThemedTokens();
  const unlisted = !!gymName && isUnlistedGym({ status: gymStatus });

  if (!unlisted) {
    const parts = [gymName, ...rest].filter(Boolean) as string[];
    if (parts.length === 0) return null;
    return <Text className={META_TEXT}>{parts.join(SEP)}</Text>;
  }

  return (
    <View className="items-center gap-2">
      <View
        className="flex-row flex-wrap items-center justify-center gap-2"
        testID="profile-gym-meta"
        accessible
        accessibilityLabel={[gymName, "not listed yet", ...rest].join(", ")}
      >
        <Text className={META_TEXT}>{gymName}</Text>
        <MetaTag testID="profile-gym-not-listed">{GYM_COPY.notListedTag}</MetaTag>
        {rest.length > 0 ? <Text className={META_TEXT}>{`·  ${rest.join(SEP)}`}</Text> : null}
      </View>
      <View className="flex-row items-start gap-2 px-4" testID="profile-gym-unlisted-info">
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Info size={13} color={tokens.textTertiary} style={{ marginTop: 2 }} />
        </View>
        <Text className="flex-shrink font-body text-caption text-ink-3">{GYM_COPY.unlistedInfo}</Text>
      </View>
    </View>
  );
}
