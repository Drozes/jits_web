import { Text, View } from "react-native";
import { Image } from "expo-image";
import { MetaTag, Mono } from "@/components/ui/elo-system";
import { cn } from "../../lib/cn";
import { athletePhotoSource } from "../../lib/athlete-photo";
import { getInitials } from "@jits/shared/utils";
import type { AthleteGuardRow } from "@jits/shared/api/queries";
import { ProfileMetaLine } from "./profile-meta-line";

interface ProfileHeaderProps {
  athlete: Pick<
    AthleteGuardRow,
    "display_name" | "current_elo" | "highest_elo" | "current_weight" | "profile_photo_url" | "gender"
  >;
  gymName: string | null;
  /** The gym's status: `unlisted` shows NOT LISTED YET and the info line (jits-6mk1.5). */
  gymStatus?: string | null;
  /** Optional global rank caption, ink not red (e.g. "#847 GLOBAL"). */
  rank?: number;
}

/**
 * Centered hero for the My Profile screen, matching G1 wireframe:
 * 80x80 plate avatar with large initials, name in font-heading, meta line
 * (gym, weight, gender), then a single hero ELO tile with rank caption below.
 */
export function ProfileHeader({ athlete, gymName, gymStatus, rank }: ProfileHeaderProps) {
  const photoSrc = athletePhotoSource(athlete.profile_photo_url);
  const initials = getInitials(athlete.display_name ?? "");
  const restParts = [
    athlete.current_weight != null ? `${athlete.current_weight} lbs` : null,
    athlete.gender ? athlete.gender : null,
  ].filter(Boolean) as string[];
  const hasMeta = !!gymName || restParts.length > 0;

  return (
    <View className="items-center gap-3">
      <View
        className={cn(
          "h-20 w-20 rounded-md bg-surface-3 border border-hairline items-center justify-center overflow-hidden",
        )}
      >
        {photoSrc ? (
          <Image
            source={photoSrc}
            style={{ width: "100%", height: "100%" }}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <Text className="font-mono-bold tabular-nums text-headline text-ink tracking-caps">
            {initials}
          </Text>
        )}
      </View>

      <View className="items-center gap-1">
        <Text className="font-heading text-headline text-ink" numberOfLines={1}>
          {athlete.display_name}
        </Text>
        <ProfileMetaLine gymName={gymName} gymStatus={gymStatus} rest={restParts} />
      </View>

      <View className="items-center gap-2 w-full">
        <View className="bg-surface-3 border border-hairline rounded-md px-6 py-5 items-center w-full">
          <Text className="font-mono-bold tabular-nums text-micro text-ink-3 uppercase tracking-caps-xl">
            ELO Rating
          </Text>
          <Mono size="display-72" weight="bold" tracking="numeral" className="text-ink mt-2" style={{ lineHeight: 86 }}>
            {athlete.current_elo}
          </Mono>
          {rank != null ? (
            <Text
              testID="profile-rank"
              className="font-mono-bold text-ink text-small uppercase tracking-caps-l tabular-nums mt-2"
            >
              #{rank}
              <Text className="text-ink-3">  ·  Global</Text>
            </Text>
          ) : athlete.highest_elo && athlete.highest_elo > athlete.current_elo ? (
            <Text className="font-mono tabular-nums text-ink-3 text-micro uppercase tracking-caps-l mt-2">
              Peak {athlete.highest_elo}
            </Text>
          ) : null}
        </View>
        {!hasMeta ? (
          <View className="flex-row gap-2">
            <MetaTag>No-Gi</MetaTag>
            <MetaTag>Sub-Only</MetaTag>
          </View>
        ) : null}
      </View>
    </View>
  );
}
