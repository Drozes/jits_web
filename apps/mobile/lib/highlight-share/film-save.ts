import * as React from "react";
import { Platform } from "react-native";
import { supabase } from "@/lib/supabase/client";
import { getMatchVideoSignedUrlResult } from "@jits/shared/api/queries";
import { deleteCachedFile, downloadFilm } from "./download";
import { ensureSavePermission, saveReelToPhotos } from "./save-photos";
import { openShareSheet } from "./share-sheet";

/**
 * Save to Photos for match film (owner request 2026-12-09): an athlete of the match saves the angle on screen, at
 * full quality (the original, or its normalized MP4 for a webm upload: what `getMatchVideoSignedUrlResult` signs;
 * the server only signs for the match's participants). OTA only: expo-media-library and its `savePhotosPermission`
 * string are in the 1.0 binary. Off with this constant (an OTA).
 */
export const FILM_DOWNLOAD_ENABLED = true;

/** Every film-save string. No em dash, no exclamation mark. */
export const FILM_SAVE_COPY = {
  button: "Save video to Photos",
  saving: "Saving video",
  saved: "Saved to Photos",
  failed: "We couldn't save the video. Try again.",
  permission: "Allow ELO RATED to add to Photos in Settings to save the video.",
  /** The share sheet's title (Android; iOS shows none) when Photos access is denied. */
  shareTitle: "Save or share your match film",
  /** After the share sheet, when Photos access is denied: a tap opens Settings. */
  settingsTitle: "Save straight to Photos next time",
  settingsHint: "Tap to allow Photos access in Settings.",
} as const;

/** "Saving video 42%", or "Saving video" before the size is known. */
export function filmSaveProgressLabel(fraction: number | null): string {
  if (fraction == null) return FILM_SAVE_COPY.saving;
  const pct = Math.max(0, Math.min(100, Math.round(fraction * 100)));
  return `${FILM_SAVE_COPY.saving} ${pct}%`;
}

/**
 * `shared`: Photos access is denied (iOS asks no more), so the film went to the system share sheet instead, where
 * "Save Video" needs no app permission (or AirDrop); the sheet cannot say what the person chose.
 */
export type FilmSaveOutcome = "saved" | "shared" | "permission" | "failed" | "cancelled";

/**
 * One save: Photos permission first (a refusal costs no download), then sign, download (cancellable, stall-bounded)
 * and save; the cached file is always deleted afterwards (films are large). Never throws.
 */
export async function saveMatchFilm(videoId: string, onProgress: (fraction: number | null) => void, cancelled: Promise<"cancelled">): Promise<FilmSaveOutcome> {
  const permission = await ensureSavePermission();
  // Denied (owner demo 2026-12-09): download anyway and hand the file to the share sheet. Unavailable: a failure.
  const denied = !permission.ok && permission.reason === "permission";
  if (!permission.ok && !denied) return "failed";
  const signed = await getMatchVideoSignedUrlResult(supabase, videoId, 3600).catch(() => null);
  if (!signed || !signed.ok || !signed.data) return "failed";
  const file = await downloadFilm(`elorated-match-${videoId}.mp4`, signed.data, onProgress, cancelled);
  if (!file.ok) return file.failure === "cancelled" ? "cancelled" : "failed";
  if (denied) {
    try {
      const shared = await openShareSheet(file.uri, FILM_SAVE_COPY.shareTitle);
      return shared.ok ? "shared" : "permission";
    } finally {
      // The sheet has closed. iOS has copied what it needed; Android's targets may read the file later, so there the
      // cache sweep removes it instead.
      if (Platform.OS === "ios") await deleteCachedFile(file.uri);
    }
  }
  try {
    const saved = await saveReelToPhotos(file.uri);
    if (saved.ok) return "saved";
    return saved.reason === "permission" ? "permission" : "failed";
  } finally {
    await deleteCachedFile(file.uri);
  }
}

export interface FilmSave {
  saving: boolean;
  /** 0..1, or null while the size is unknown. */
  progress: number | null;
  save: () => void;
}

/**
 * The player's Save to Photos: one save at a time; leaving the player cancels a save in flight (no toast then).
 * `onDone` gets the outcome of a save that finished while mounted.
 */
export function useFilmSave(videoId: string | null, onDone: (outcome: Exclude<FilmSaveOutcome, "cancelled">) => void): FilmSave {
  const [saving, setSaving] = React.useState(false);
  const [progress, setProgress] = React.useState<number | null>(null);
  const cancelRef = React.useRef<(() => void) | null>(null);
  const doneRef = React.useRef(onDone);
  doneRef.current = onDone;
  React.useEffect(
    () => () => {
      cancelRef.current?.();
      cancelRef.current = null;
    },
    [],
  );
  const save = React.useCallback(() => {
    if (!videoId || cancelRef.current) return;
    let cancel = () => undefined as void;
    const cancelled = new Promise<"cancelled">((resolve) => {
      cancel = () => resolve("cancelled");
    });
    let live = true;
    cancelRef.current = () => {
      live = false;
      cancel();
    };
    setSaving(true);
    setProgress(null);
    void saveMatchFilm(videoId, (f) => live && setProgress(f), cancelled).then((outcome) => {
      if (!live) return;
      cancelRef.current = null;
      setSaving(false);
      setProgress(null);
      if (outcome !== "cancelled") doneRef.current(outcome);
    });
  }, [videoId]);
  return { saving, progress, save };
}
