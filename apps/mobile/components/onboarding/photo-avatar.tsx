import * as React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { Image } from "expo-image";
import { Camera } from "lucide-react-native";
import { getInitials } from "@jits/shared/utils";
import { StatePressable } from "@/components/ui/state-pressable";
import { Button } from "@/components/ui/elo-system/button";
import { GoogleMark } from "@/components/onboarding/google-mark";
import { athletePhotoSource } from "@/lib/athlete-photo";
import { ON_MEDIA } from "@/lib/theme/palette";
import { useThemedTokens } from "@/lib/theme/use-theme";

export interface PhotoAvatarProps {
  displayName: string | null;
  photoUrl: string | null | undefined;
  /** Where the photo came from; "google" draws the "From your Google account" line. */
  source?: "google" | "upload" | null;
  /** Opens the picker ("Add photo" / "Change photo"). */
  onPick: () => void;
  /** Shown with a photo: "Remove". */
  onRemove?: () => void;
  /** Upload or removal in flight: spinner over the square, presses ignored. */
  busy?: boolean;
  testID?: string;
}

/**
 * 112pt square avatar (G·K kit, mobile only): 4pt radius, the photo or
 * DM Sans initials on `plate-bright` with a camera mark, then the photo's
 * source line and ghost actions. Shared by Welcome and the Photo step.
 */
export function PhotoAvatar({ displayName, photoUrl, source, onPick, onRemove, busy, testID }: PhotoAvatarProps) {
  const tokens = useThemedTokens();
  const photo = athletePhotoSource(photoUrl);
  const id = (s: string) => (testID ? `${testID}-${s}` : undefined);
  return (
    <View testID={testID} className="items-center">
      <StatePressable
        dim
        testID={id("square")}
        onPress={onPick}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={photo ? "Change photo" : "Add photo"}
        accessibilityState={{ busy: !!busy, disabled: !!busy }}
      >
        <View
          className={`h-32 w-32 items-center justify-center overflow-hidden rounded-md border ${photo ? "border-hairline" : "border-hairline-strong bg-surface-4"}`}
        >
          {photo ? (
            <Image source={photo} style={{ width: "100%", height: "100%" }} contentFit="cover" />
          ) : (
            <Text maxFontSizeMultiplier={1} className="font-heading text-display-36 text-ink">
              {getInitials(displayName ?? "")}
            </Text>
          )}
          {busy ? (
            <View testID={id("busy")} className="absolute inset-0 items-center justify-center" style={{ backgroundColor: ON_MEDIA.scrim }}>
              <ActivityIndicator color={ON_MEDIA.text} />
            </View>
          ) : null}
        </View>
        {photo ? null : (
          <View pointerEvents="none" className="absolute -bottom-2 -right-2 h-10 w-10 items-center justify-center rounded-xs border border-hairline-strong bg-surface-2">
            <Camera size={18} color={tokens.textPrimary} />
          </View>
        )}
      </StatePressable>
      {photo && source === "google" ? (
        <View testID={id("source")} className="mt-3 flex-row items-center gap-1.5">
          <GoogleMark size={14} />
          <Text className="font-body text-small text-ink-3">From your Google account</Text>
        </View>
      ) : null}
      <View className="mt-2 flex-row items-center gap-2">
        <Button variant="ghost" height={44} label={photo ? "Change photo" : "Add photo"} onPress={onPick} disabled={busy} testID={id("pick")} />
        {photo && onRemove ? (
          <>
            <View className="h-[16px] w-px bg-hairline" />
            <Button variant="ghost" height={44} label="Remove" onPress={onRemove} disabled={busy} testID={id("remove")} />
          </>
        ) : null}
      </View>
    </View>
  );
}
