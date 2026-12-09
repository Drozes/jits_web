import * as React from "react";
import { ActivityIndicator, Pressable, Text } from "react-native";
import { Download } from "lucide-react-native";
import { toast } from "@/components/ui/toast";
import { FILM_DOWNLOAD_ENABLED, FILM_SAVE_COPY, filmSaveProgressLabel, useFilmSave } from "@/lib/highlight-share";
import { ON_MEDIA } from "@/lib/theme/palette";
import { TABULAR, typeStep } from "@/lib/typography";

/**
 * Save to Photos on the film player's top bar (owner request 2026-12-09): for an athlete of the match only (the
 * player's match view reads only for a participant; the timekeeper and anyone else get nothing), the angle on
 * screen at full quality. A secondary on-media control, never Signal Red: the player has no primary of its own.
 * While saving it shows the percentage and takes no second press; leaving the player cancels the save.
 */
export function FilmSaveButton({ videoId, participant }: { videoId: string | null; participant: boolean }) {
  if (!FILM_DOWNLOAD_ENABLED || !participant || !videoId) return null;
  return <SaveControl videoId={videoId} />;
}

function SaveControl({ videoId }: { videoId: string }) {
  const { saving, progress, save } = useFilmSave(videoId, (outcome) => {
    if (outcome === "saved") toast.success(FILM_SAVE_COPY.saved);
    else if (outcome === "permission") toast.error(FILM_SAVE_COPY.permission);
    else toast.error(FILM_SAVE_COPY.failed);
  });
  const label = saving ? filmSaveProgressLabel(progress) : FILM_SAVE_COPY.button;
  return (
    <Pressable
      testID="player-save"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: saving, disabled: saving }}
      disabled={saving}
      onPress={save}
      hitSlop={4}
      className="flex-row items-center justify-center active:opacity-70"
      style={{ minWidth: 44, height: 44, gap: 4 }}
    >
      {saving ? (
        <>
          <ActivityIndicator size="small" color={ON_MEDIA.white} />
          {progress != null ? (
            <Text testID="player-save-progress" className="font-mono" style={[typeStep("caption"), { color: ON_MEDIA.white }, TABULAR]}>
              {`${Math.round(progress * 100)}%`}
            </Text>
          ) : null}
        </>
      ) : (
        <Download size={20} color={ON_MEDIA.white} strokeWidth={2} />
      )}
    </Pressable>
  );
}
