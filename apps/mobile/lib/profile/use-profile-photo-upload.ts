import * as React from "react";
import { Alert, Linking } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { removeProfilePhoto, uploadProfilePhoto } from "@jits/shared/api/profile-photo";
import { PROFILE_PHOTO_MAX_BYTES } from "@jits/shared/utils";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/lib/auth/hooks";
import { toast } from "@/components/ui/toast";
import {
  PROFILE_PHOTO_PICK_OPTIONS,
  isPhotoPermissionError,
  isPickTooLarge,
  pickedPhotoMime,
} from "./profile-photo-pick";

export type ProfilePhotoStatus = "idle" | "uploading" | "removing";

export const PROFILE_PHOTO_COPY = {
  updated: "Photo updated",
  removed: "Photo removed",
  uploadFailed: "Couldn't update your photo. Try again.",
  removeFailed: "Couldn't remove your photo. Try again.",
  pickFailed: "Couldn't open your photos. Try again.",
  tooLarge: "That photo is over 5 MB. Choose a smaller one.",
  permissionTitle: "Allow photo access",
  permissionBody: "Turn on photo access for ELO RATED in Settings to choose a profile photo.",
  sheetTitle: "Profile photo",
  choose: "Choose from library",
  remove: "Remove photo",
} as const;

function showPermissionAlert() {
  Alert.alert(PROFILE_PHOTO_COPY.permissionTitle, PROFILE_PHOTO_COPY.permissionBody, [
    { text: "Not now", style: "cancel" },
    { text: "Open Settings", onPress: () => void Linking.openSettings() },
  ]);
}

/**
 * The signed-in athlete's own profile photo: pick from the library with a
 * square crop, upload to `athlete-photos/{athleteId}/profile.jpg` (upsert,
 * `?v=` cache-bust, via `@jits/shared/api/profile-photo`), then re-read the
 * auth athlete so every screen that renders it (Profile header, tab avatars)
 * updates at once. `changePhoto` offers Remove when there is a photo.
 */
export function useProfilePhotoUpload() {
  const { athlete, refreshAthleteSoft } = useAuth();
  const [status, setStatus] = React.useState<ProfilePhotoStatus>("idle");
  const busy = React.useRef(false);
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const athleteId = athlete?.id ?? null;
  const current = athlete?.profile_photo_url ?? null;

  const run = React.useCallback(
    async (work: () => Promise<boolean>) => {
      if (busy.current) return;
      busy.current = true;
      try {
        if (await work()) await refreshAthleteSoft();
      } finally {
        busy.current = false;
        if (mounted.current) setStatus("idle");
      }
    },
    [refreshAthleteSoft],
  );

  const pickAndUpload = React.useCallback(
    () =>
      run(async () => {
        if (!athleteId) return false;
        let result: ImagePicker.ImagePickerResult;
        try {
          result = await ImagePicker.launchImageLibraryAsync(PROFILE_PHOTO_PICK_OPTIONS);
        } catch (err) {
          if (isPhotoPermissionError(err)) showPermissionAlert();
          else toast.error(PROFILE_PHOTO_COPY.pickFailed);
          return false;
        }
        const asset = result.canceled ? null : result.assets?.[0];
        if (!asset) return false;
        if (isPickTooLarge(asset, PROFILE_PHOTO_MAX_BYTES)) {
          toast.error(PROFILE_PHOTO_COPY.tooLarge);
          return false;
        }

        if (mounted.current) setStatus("uploading");
        let body: ArrayBuffer;
        try {
          body = await (await fetch(asset.uri)).arrayBuffer();
        } catch {
          toast.error(PROFILE_PHOTO_COPY.uploadFailed);
          return false;
        }
        const res = await uploadProfilePhoto(supabase, {
          athleteId,
          body,
          contentType: pickedPhotoMime(asset),
          size: body.byteLength,
          previous: current,
        });
        if (!res.ok) {
          toast.error(res.stage === "invalid" ? res.message : PROFILE_PHOTO_COPY.uploadFailed);
          return false;
        }
        toast.success(PROFILE_PHOTO_COPY.updated);
        return true;
      }),
    [run, athleteId, current],
  );

  const remove = React.useCallback(
    () =>
      run(async () => {
        if (!athleteId || !current) return false;
        if (mounted.current) setStatus("removing");
        const res = await removeProfilePhoto(supabase, { athleteId, current });
        if (!res.ok) {
          toast.error(PROFILE_PHOTO_COPY.removeFailed);
          return false;
        }
        toast.success(PROFILE_PHOTO_COPY.removed);
        return true;
      }),
    [run, athleteId, current],
  );

  /** Tap on the avatar: straight to the library, or a choice when there is a photo to remove. */
  const changePhoto = React.useCallback(() => {
    if (busy.current) return;
    if (!current) {
      void pickAndUpload();
      return;
    }
    Alert.alert(PROFILE_PHOTO_COPY.sheetTitle, undefined, [
      { text: PROFILE_PHOTO_COPY.choose, onPress: () => void pickAndUpload() },
      { text: PROFILE_PHOTO_COPY.remove, style: "destructive", onPress: () => void remove() },
      { text: "Cancel", style: "cancel" },
    ]);
  }, [current, pickAndUpload, remove]);

  return {
    status,
    busy: status !== "idle",
    hasPhoto: !!current,
    pickAndUpload,
    remove,
    changePhoto,
  };
}
