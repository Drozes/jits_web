import { View } from "react-native";
import { Button } from "@/components/ui/elo-system/button";
import { useAuth } from "@/lib/auth/hooks";
import { useProfilePhotoUpload } from "@/lib/profile/use-profile-photo-upload";
import { ProfileAvatar } from "./profile-avatar";

/**
 * The photo block at the top of Edit Profile: the avatar (tap to change) and
 * ghost text actions. It saves on its own, independent of the wizard's Save.
 */
export function ProfilePhotoEditor() {
  const { athlete } = useAuth();
  const photo = useProfilePhotoUpload();
  if (!athlete) return null;

  return (
    <View className="items-center gap-2" testID="profile-photo-editor">
      <ProfileAvatar
        testID="profile-photo-editor-avatar"
        displayName={athlete.display_name}
        profilePhotoUrl={athlete.profile_photo_url}
        onPress={photo.pickAndUpload}
        busy={photo.busy}
      />
      <View className="flex-row items-center gap-4">
        <Button
          testID="profile-photo-change"
          variant="ghost"
          height={44}
          label={photo.status === "uploading" ? "Uploading..." : photo.hasPhoto ? "Change photo" : "Add photo"}
          onPress={() => void photo.pickAndUpload()}
          disabled={photo.busy}
        />
        {photo.hasPhoto ? (
          <Button
            testID="profile-photo-remove"
            variant="ghost"
            height={44}
            label={photo.status === "removing" ? "Removing..." : "Remove"}
            onPress={() => void photo.remove()}
            disabled={photo.busy}
          />
        ) : null}
      </View>
    </View>
  );
}
