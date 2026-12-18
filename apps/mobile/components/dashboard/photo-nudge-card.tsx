import { Pressable, Text, View } from "react-native";
import { X } from "lucide-react-native";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/elo-system/button";
import { useProfilePhotoUpload } from "@/lib/profile/use-profile-photo-upload";
import { useThemedTokens } from "@/lib/theme/use-theme";

export const PHOTO_NUDGE_COPY = {
  /** Only when the athlete has exactly one ranked match. */
  eyebrow: "First ranked match",
  /** Any later match count: never claim a first match that is not. */
  eyebrowLater: "Your photo",
  title: "Put a face to your rating",
  body: "Opponents see your photo on rankings and highlights.",
  add: "Add photo",
  notNow: "Not now",
  dismiss: "Dismiss",
} as const;

interface PhotoNudgeCardProps {
  athlete: { display_name: string | null; first_name?: string | null; last_name?: string | null };
  /** The athlete's ranked matches so far (wins, losses and draws). */
  matchCount: number;
  onDismiss: () => void;
}

/**
 * The one-time Home photo nudge (PFA M-2, SHIP AV-4-4): the athlete's own
 * initials face, why a photo matters, then `Add photo` (Home's one red CTA
 * while it shows; the screen never shows it beside Resume, a timekeeping
 * card or the practice offer) and `Not now`. Add runs the profile photo
 * editor's pick-and-upload flow; the card goes once the photo lands.
 */
export function PhotoNudgeCard({ athlete, matchCount, onDismiss }: PhotoNudgeCardProps) {
  const tokens = useThemedTokens();
  const photo = useProfilePhotoUpload();
  return (
    <View testID="photo-nudge-card" className="bg-surface-3 border border-hairline-strong rounded-md" style={{ padding: 14, gap: 12 }}>
      <Pressable
        testID="photo-nudge-dismiss"
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel={PHOTO_NUDGE_COPY.dismiss}
        className="absolute top-0 right-0 items-center justify-center active:opacity-70"
        style={{ width: 44, height: 44, zIndex: 1 }}
      >
        <X size={16} color={tokens.textTertiary} />
      </Pressable>
      <View className="flex-row items-center" style={{ gap: 12, paddingRight: 28 }}>
        <Avatar
          size={56}
          name={athlete.display_name}
          firstName={athlete.first_name}
          lastName={athlete.last_name}
          decorative
        />
        <View className="flex-1" style={{ gap: 2 }}>
          <Text className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps">{matchCount === 1 ? PHOTO_NUDGE_COPY.eyebrow : PHOTO_NUDGE_COPY.eyebrowLater}</Text>
          <Text className="font-heading text-subhead text-ink">{PHOTO_NUDGE_COPY.title}</Text>
          <Text className="font-body text-body text-ink-2">{PHOTO_NUDGE_COPY.body}</Text>
        </View>
      </View>
      <View className="flex-row" style={{ gap: 8 }}>
        <View className="flex-1">
          <Button testID="photo-nudge-not-now" variant="ghost" label={PHOTO_NUDGE_COPY.notNow} height={44} className="w-full" onPress={onDismiss} />
        </View>
        <View className="flex-1">
          <Button
            testID="photo-nudge-add"
            label={PHOTO_NUDGE_COPY.add}
            height={44}
            className="w-full"
            busy={photo.busy}
            onPress={() => void photo.pickAndUpload()}
          />
        </View>
      </View>
    </View>
  );
}
