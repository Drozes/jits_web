/**
 * Profile photo upload and removal (jr_be 006 `athlete-photos` bucket).
 *
 * Storage RLS (`20260215125414_profile_photos.sql`) lets an athlete INSERT,
 * UPDATE and DELETE only under their own `{athleteId}/` folder, and any
 * authenticated user SELECT; the bucket is public (5 MB, JPEG/PNG/WebP).
 * `profile_photo_url` is client-writable (allowed by `guard_athlete_columns`).
 *
 * Shared by web (`ProfilePhotoUpload`) and mobile (`useProfilePhotoUpload`).
 * Never throws: failures come back as `{ ok:false, stage, message }`.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import {
  PROFILE_PHOTO_BUCKET,
  PROFILE_PHOTO_MAX_BYTES,
  buildProfilePhotoPath,
  profilePhotoStorageKey,
  toProfilePhotoMimeType,
  versionedProfilePhotoPath,
} from "../utils/profile-photo";

type Client = SupabaseClient<Database>;

export type ProfilePhotoStage = "invalid" | "upload" | "save" | "remove";

export type ProfilePhotoResult =
  | { ok: true; profilePhotoUrl: string | null }
  | { ok: false; stage: ProfilePhotoStage; message: string };

export interface UploadProfilePhotoParams {
  athleteId: string;
  /** Bytes to store: a web `File`/`Blob`, or an `ArrayBuffer` on React Native. */
  body: Blob | ArrayBuffer;
  contentType: string | null | undefined;
  /** Byte size when known (checked against the bucket limit before uploading). */
  size?: number | null;
  /** The athlete's current column value, so a different old key can be cleaned up. */
  previous?: string | null;
  /** Clock for the cache-busting version (tests). */
  now?: () => number;
}

function messageOf(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err) {
    const m = (err as { message?: unknown }).message;
    if (typeof m === "string" && m.length > 0) return m;
  }
  return fallback;
}

async function saveColumn(supabase: Client, athleteId: string, value: string | null) {
  const { data, error } = await supabase
    .from("athletes")
    .update({ profile_photo_url: value })
    .eq("id", athleteId)
    .select("id");
  if (error) return messageOf(error, "Couldn't save your photo.");
  // RLS filters a row the caller does not own: zero rows, no error.
  if (!data || data.length === 0) return "Couldn't save your photo.";
  return null;
}

/**
 * Upload to `{athleteId}/profile.{ext}` (upsert), then point the athlete row
 * at it with a `?v=` version so every cached copy refreshes. A previous key
 * with another extension is removed afterwards (best effort).
 */
export async function uploadProfilePhoto(
  supabase: Client,
  params: UploadProfilePhotoParams,
): Promise<ProfilePhotoResult> {
  const mime = toProfilePhotoMimeType(params.contentType);
  if (!mime) {
    return { ok: false, stage: "invalid", message: "Choose a JPEG, PNG or WebP image." };
  }
  if (params.size != null && params.size > PROFILE_PHOTO_MAX_BYTES) {
    return { ok: false, stage: "invalid", message: "That photo is over 5 MB. Choose a smaller one." };
  }

  const path = buildProfilePhotoPath(params.athleteId, mime);
  try {
    const { error: uploadError } = await supabase.storage
      .from(PROFILE_PHOTO_BUCKET)
      .upload(path, params.body, { contentType: mime, upsert: true, cacheControl: "3600" });
    if (uploadError) {
      return { ok: false, stage: "upload", message: messageOf(uploadError, "Upload failed.") };
    }
  } catch (err) {
    return { ok: false, stage: "upload", message: messageOf(err, "Upload failed.") };
  }

  const value = versionedProfilePhotoPath(path, (params.now ?? Date.now)());
  try {
    const saveError = await saveColumn(supabase, params.athleteId, value);
    if (saveError) return { ok: false, stage: "save", message: saveError };
  } catch (err) {
    return { ok: false, stage: "save", message: messageOf(err, "Couldn't save your photo.") };
  }

  const oldKey = profilePhotoStorageKey(params.previous);
  if (oldKey && oldKey !== path) {
    try {
      await supabase.storage.from(PROFILE_PHOTO_BUCKET).remove([oldKey]);
    } catch {
      // An orphan in the athlete's own folder is harmless (account deletion sweeps the folder).
    }
  }
  return { ok: true, profilePhotoUrl: value };
}

/**
 * Clear the photo: null the column first (so nobody is left pointing at a
 * missing object), then delete the uploaded object if there is one. An SSO
 * URL is simply cleared.
 */
export async function removeProfilePhoto(
  supabase: Client,
  params: { athleteId: string; current: string | null | undefined },
): Promise<ProfilePhotoResult> {
  try {
    const saveError = await saveColumn(supabase, params.athleteId, null);
    if (saveError) return { ok: false, stage: "remove", message: saveError };
  } catch (err) {
    return { ok: false, stage: "remove", message: messageOf(err, "Couldn't remove your photo.") };
  }
  const key = profilePhotoStorageKey(params.current);
  if (key) {
    try {
      await supabase.storage.from(PROFILE_PHOTO_BUCKET).remove([key]);
    } catch {
      // Column already cleared; a leftover object is unreachable from the app.
    }
  }
  return { ok: true, profilePhotoUrl: null };
}
