/**
 * Pure helpers for `athletes.profile_photo_url` (jr_be 006 + the SSO avatar
 * trigger `20260217600000`). The column holds one of:
 *   - a storage key in the public `athlete-photos` bucket, `{athleteId}/profile.{ext}`,
 *     optionally followed by a `?v=<unix ms>` version written on upload so every
 *     device's image cache misses after a change (the object key never changes);
 *   - an absolute https URL from an SSO provider (Google `lh3.googleusercontent.com`);
 *   - NULL (callers show initials).
 */

export const PROFILE_PHOTO_BUCKET = "athlete-photos";

/** Long edge, in px, asked of Google's image server for SSO avatars. */
export const GOOGLE_PHOTO_SIZE_PX = 256;

/** MIME types the bucket accepts (bucket `allowed_mime_types`). */
export const PROFILE_PHOTO_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type ProfilePhotoMimeType = (typeof PROFILE_PHOTO_MIME_TYPES)[number];

/** Bucket `file_size_limit` (5 MB). */
export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

const EXT_BY_MIME: Record<ProfilePhotoMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Normalise a picker or File MIME type to one the bucket accepts, or null. */
export function toProfilePhotoMimeType(mime: string | null | undefined): ProfilePhotoMimeType | null {
  const m = (mime ?? "").toLowerCase().trim();
  if (m === "image/jpg") return "image/jpeg";
  return (PROFILE_PHOTO_MIME_TYPES as readonly string[]).includes(m) ? (m as ProfilePhotoMimeType) : null;
}

/** `{athleteId}/profile.{ext}`: the only key a user writes (storage RLS: own folder). */
export function buildProfilePhotoPath(athleteId: string, mime: ProfilePhotoMimeType = "image/jpeg"): string {
  return `${athleteId}/profile.${EXT_BY_MIME[mime]}`;
}

/** The value written to the column: the key plus a cache-busting version. */
export function versionedProfilePhotoPath(path: string, version: number): string {
  return `${path}?v=${version}`;
}

function isAbsoluteUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

/**
 * The bucket object key behind a column value, for storage calls (remove).
 * Null for empty values and for absolute (SSO) URLs, which are not ours to delete.
 */
export function profilePhotoStorageKey(value: string | null | undefined): string | null {
  if (!value || isAbsoluteUrl(value)) return null;
  const key = value.split("?")[0];
  return key.length > 0 ? key : null;
}

/** True when the athlete has a photo they uploaded (removable), not an SSO URL. */
export function isUploadedProfilePhoto(value: string | null | undefined): boolean {
  return profilePhotoStorageKey(value) !== null;
}

/**
 * Google serves account avatars at 96 px by default (`/a/...=s96-c`), which is
 * soft on an 80 pt avatar at 3x. Only a trailing `=s<N>` or `=s<N>-c` on an
 * account-avatar path (`/a/` or `/a-/`) is rewritten to a larger square crop;
 * any other URL (other paths, other directives, no directive) is left as is.
 */
export function upsizeGooglePhotoUrl(url: string, size: number = GOOGLE_PHOTO_SIZE_PX): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (!parsed.hostname.endsWith("googleusercontent.com")) return url;
  if (!/^\/a-?\//.test(parsed.pathname)) return url;
  if (parsed.search || parsed.hash) return url;
  return /=s\d+(-c)?$/.test(url) ? url.replace(/=s\d+(-c)?$/, `=s${size}-c`) : url;
}

/**
 * Resolve a column value to a loadable URL: absolute URLs pass through (Google
 * avatars upsized), storage keys become public bucket URLs (keeping a `?v=`
 * version), and an empty value is null so callers fall back to initials.
 */
export function resolveProfilePhotoUrl(
  value: string | null | undefined,
  supabaseUrl: string,
): string | null {
  if (!value) return null;
  if (isAbsoluteUrl(value)) return upsizeGooglePhotoUrl(value);
  return `${supabaseUrl}/storage/v1/object/public/${PROFILE_PHOTO_BUCKET}/${value}`;
}
