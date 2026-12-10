import type { ImagePickerAsset, ImagePickerOptions } from "expo-image-picker";

/**
 * Library picker options for the own profile photo: images only, a square
 * system crop, JPEG compression. There is no resize step: an exact 512 px
 * resize needs `expo-image-manipulator`, a native module the field builds do
 * not embed (a TestFlight change). The crop plus `quality` keeps a 12 MP
 * square well under the 5 MB bucket limit, and the upload checks the size.
 * The library picker (PHPicker on iOS, the system photo picker on Android)
 * needs no photo library permission.
 */
export const PROFILE_PHOTO_PICK_OPTIONS: ImagePickerOptions = {
  mediaTypes: ["images"],
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.6,
  exif: false,
  base64: false,
};

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
};

/** The picked asset's MIME type: the picker's own, else from the file extension, else JPEG. */
export function pickedPhotoMime(asset: Pick<ImagePickerAsset, "uri" | "mimeType">): string {
  if (asset.mimeType) return asset.mimeType;
  const ext = asset.uri.split("?")[0].split(".").pop()?.toLowerCase() ?? "";
  return MIME_BY_EXT[ext] ?? "image/jpeg";
}

/** True when the picker refused because photo access is denied (older Android, restricted iOS). */
export function isPhotoPermissionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  const code = (err as { code?: unknown } | null)?.code;
  return /permission/i.test(msg) || (typeof code === "string" && /permission/i.test(code));
}
