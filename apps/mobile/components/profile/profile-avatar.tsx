import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { Camera } from "lucide-react-native";
import { getInitials } from "@jits/shared/utils";
import { athletePhotoSource } from "@/lib/athlete-photo";
import { ON_MEDIA } from "@/lib/theme/palette";
import { useThemedTokens } from "@/lib/theme/use-theme";

interface ProfileAvatarProps {
  displayName: string | null;
  profilePhotoUrl: string | null | undefined;
  /** Makes the avatar a button (own profile only) and draws the camera mark. */
  onPress?: () => void;
  /** Upload or removal in flight: a spinner over the plate, presses ignored. */
  busy?: boolean;
  testID?: string;
}

/**
 * The 80x80 profile plate (4px radius, hairline border, no shadow): the photo,
 * or mono initials. When editable, a 2px-radius camera mark sits on the
 * bottom-right corner and the plate is a button labelled "Change profile photo".
 */
export function ProfileAvatar({ displayName, profilePhotoUrl, onPress, busy, testID }: ProfileAvatarProps) {
  const tokens = useThemedTokens();
  const photoSrc = athletePhotoSource(profilePhotoUrl);
  const initials = getInitials(displayName ?? "");

  const plate = (
    <View className="h-20 w-20 rounded-md bg-surface-3 border border-hairline items-center justify-center overflow-hidden">
      {photoSrc ? (
        <Image
          source={photoSrc}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          transition={150}
        />
      ) : (
        <Text className="font-mono-bold tabular-nums text-headline text-ink tracking-caps">{initials}</Text>
      )}
      {busy ? (
        <View
          testID={testID ? `${testID}-busy` : undefined}
          className="absolute inset-0 items-center justify-center"
          style={{ backgroundColor: ON_MEDIA.scrim }}
        >
          <ActivityIndicator color={ON_MEDIA.text} />
        </View>
      ) : null}
    </View>
  );

  if (!onPress) return <View testID={testID}>{plate}</View>;

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={photoSrc ? "Change profile photo" : "Add profile photo"}
      accessibilityState={{ busy: !!busy, disabled: !!busy }}
      hitSlop={6}
      className="active:opacity-80"
    >
      {plate}
      <View
        pointerEvents="none"
        className="absolute -bottom-1 -right-1 h-6 w-6 rounded-xs bg-surface-4 border border-hairline-strong items-center justify-center"
      >
        <Camera size={12} color={tokens.textPrimary} />
      </View>
    </Pressable>
  );
}
