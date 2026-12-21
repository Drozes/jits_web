import { ActivityIndicator, Pressable, View } from "react-native";
import { Camera } from "lucide-react-native";
import { Avatar } from "@/components/ui/avatar";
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
 * The 80x80 profile face: the one square `Avatar` at 80 (PFA M-2, sheet
 * SHIP AV-1-1: 2px corners, hairline-strong edge, photo or "F·L" initials).
 * When editable, a 2px-radius camera mark sits on the bottom-right corner and
 * the face is a button labelled "Change profile photo" (the button names it,
 * so the face itself is decorative there).
 */
export function ProfileAvatar({ displayName, profilePhotoUrl, onPress, busy, testID }: ProfileAvatarProps) {
  const tokens = useThemedTokens();
  const hasPhoto = !!athletePhotoSource(profilePhotoUrl);

  const plate = (
    <View style={{ width: 80, height: 80 }}>
      <Avatar
        size={80}
        name={displayName}
        photoUrl={profilePhotoUrl}
        decorative={!!onPress}
        testID={testID ? `${testID}-face` : undefined}
      />
      {busy ? (
        <View
          testID={testID ? `${testID}-busy` : undefined}
          className="absolute inset-0 items-center justify-center rounded-xs overflow-hidden"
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
      accessibilityLabel={hasPhoto ? "Change profile photo" : "Add profile photo"}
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
