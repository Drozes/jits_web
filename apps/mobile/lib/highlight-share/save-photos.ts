import { trackPermissionRequest } from "@/lib/permissions/permission-request";
import { loadMediaLibrary } from "./native-modules";

export type SavePhotosResult =
  | { ok: true }
  | { ok: false; reason: "permission" | "unavailable" | "failed"; detail?: string };

type MediaLibrary = NonNullable<ReturnType<typeof loadMediaLibrary>>;

/**
 * The write-only Photos prompt, held as a system permission request so the
 * Android dialog's "background" is not read as leaving the app (live status,
 * presence; jits-3dc2).
 */
function askWriteOnly(media: MediaLibrary) {
  return trackPermissionRequest(() => media.requestPermissionsAsync(true));
}

/**
 * Ask for WRITE-ONLY Photos access before a long download (match film), so a refusal never costs the bytes. The
 * same `savePhotosPermission` string; never reads the library.
 */
export async function ensureSavePermission(): Promise<SavePhotosResult> {
  const media = loadMediaLibrary();
  if (!media) return { ok: false, reason: "unavailable" };
  try {
    const permission = await askWriteOnly(media);
    return permission?.granted ? { ok: true } : { ok: false, reason: "permission" };
  } catch (err) {
    return { ok: false, reason: "failed", detail: err instanceof Error ? err.message : "permission request failed" };
  }
}

/**
 * Save the downloaded reel to the camera roll. Asks for WRITE-ONLY access
 * (`requestPermissionsAsync(true)`, the `savePhotosPermission` string that
 * `app.json` already declares); never reads the library.
 */
export async function saveReelToPhotos(fileUri: string): Promise<SavePhotosResult> {
  const media = loadMediaLibrary();
  if (!media) return { ok: false, reason: "unavailable" };
  try {
    const permission = await askWriteOnly(media);
    if (!permission?.granted) return { ok: false, reason: "permission" };
  } catch (err) {
    return { ok: false, reason: "failed", detail: err instanceof Error ? err.message : "permission request failed" };
  }
  try {
    await media.saveToLibraryAsync(fileUri);
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: "failed", detail: err instanceof Error ? err.message : "unknown" };
  }
}
