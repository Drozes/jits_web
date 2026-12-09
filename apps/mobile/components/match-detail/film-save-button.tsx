import * as React from "react";
import { ActivityIndicator, Linking, Pressable, Text } from "react-native";
import { Download } from "lucide-react-native";
import { toast } from "@/components/ui/toast";
import { FILM_DOWNLOAD_ENABLED, FILM_SAVE_COPY, filmSaveProgressLabel, useFilmSave } from "@/lib/highlight-share";
import { ON_MEDIA, usePalette } from "@/lib/theme/palette";
import { TABULAR, typeStep } from "@/lib/typography";

/**
 * Save to Photos on the film player's top bar (owner request 2026-12-09): for an athlete of the match only (the
 * player's match view reads only for a participant; the timekeeper and anyone else get nothing), the angle on
 * screen at full quality. A secondary on-media control, never Signal Red: the player has no primary of its own.
 * While saving it shows the percentage and takes no second press; leaving the player cancels the save.
 *
 * Also on match detail (owner request 2026-12-09, `variant="plate"`): one per playable angle row of the Film status
 * plate, beside its Watch control, in the plate's ink (a secondary control, never red; a fixed width, so the
 * percentage never moves the row). Leaving the screen cancels it there too.
 */
export function FilmSaveButton({
  videoId,
  participant,
  variant = "media",
  testID = "player-save",
}: {
  videoId: string | null;
  participant: boolean;
  variant?: "media" | "plate";
  testID?: string;
}) {
  if (!FILM_DOWNLOAD_ENABLED || !participant || !videoId) return null;
  return <SaveControl videoId={videoId} variant={variant} testID={testID} />;
}

function SaveControl({ videoId, variant, testID }: { videoId: string; variant: "media" | "plate"; testID: string }) {
  const p = usePalette();
  const color = variant === "media" ? ON_MEDIA.white : p.text2;
  const { saving, progress, save } = useFilmSave(videoId, (outcome) => {
    if (outcome === "saved") toast.success(FILM_SAVE_COPY.saved);
    // Photos access denied: the share sheet had the film; a tap on this opens Settings for next time.
    else if (outcome === "shared")
      toast.info({ text1: FILM_SAVE_COPY.settingsTitle, description: FILM_SAVE_COPY.settingsHint, onPress: () => void Linking.openSettings().catch(() => undefined) });
    else if (outcome === "permission") toast.error(FILM_SAVE_COPY.permission);
    else toast.error(FILM_SAVE_COPY.failed);
  });
  const label = saving ? filmSaveProgressLabel(progress) : FILM_SAVE_COPY.button;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: saving, disabled: saving }}
      disabled={saving}
      onPress={save}
      hitSlop={4}
      className="flex-row items-center justify-center active:opacity-70"
      style={variant === "plate" ? { width: 64, height: 44, gap: 4 } : { minWidth: 44, height: 44, gap: 4 }}
    >
      {saving ? (
        <>
          <ActivityIndicator size="small" color={color} />
          {progress != null ? (
            <Text testID={`${testID}-progress`} className="font-mono" style={[typeStep("caption"), { color }, TABULAR]}>
              {`${Math.round(progress * 100)}%`}
            </Text>
          ) : null}
        </>
      ) : (
        <Download size={20} color={color} strokeWidth={2} />
      )}
    </Pressable>
  );
}
