import { isUploadedProfilePhoto } from "@jits/shared/utils";
import { isAtLeastMinAge } from "@/lib/profile-setup/validation";

/** Same 50-character cap as the old wizard's name fields. */
export const NAME_MAX_LENGTH = 50;

export interface AboutValues {
  firstName: string;
  lastName: string;
  /** YYYY-MM-DD, or "". */
  dateOfBirth: string;
}

/**
 * Best-effort first and last name from the auth session's metadata, to
 * prefill About you for an SSO signup. A copy of the old wizard's private
 * `deriveSsoName` (components/profile-setup/setup-wizard.tsx, which stays
 * untouched): Google gives `given_name` / `family_name` (and `name` /
 * `full_name`); Apple and email usually give nothing, so the fields start blank.
 */
export function deriveSsoName(meta: Record<string, unknown> | undefined): { first: string; last: string } {
  if (!meta) return { first: "", last: "" };
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const given = str(meta.given_name);
  const family = str(meta.family_name);
  if (given || family) return { first: given, last: family };
  const full = str(meta.full_name) || str(meta.name);
  if (!full) return { first: "", last: "" };
  const parts = full.split(/\s+/);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

/** `display_name` exactly as the old wizard derives it (use-setup-submit.ts). */
export function deriveDisplayName(firstName: string, lastName: string): string {
  return `${firstName.trim()} ${lastName.trim()}`.trim();
}

/**
 * Where the stored photo came from, for the avatar's source line: an absolute
 * Google URL (the server saves the Google picture at signup, jr_be-y19i), an
 * uploaded storage key, or nothing. Another absolute URL (another provider)
 * draws no source line.
 */
export function profilePhotoSource(url: string | null | undefined): "google" | "upload" | null {
  if (!url) return null;
  if (isUploadedProfilePhoto(url)) return "upload";
  try {
    const host = new URL(url).hostname;
    return host === "googleusercontent.com" || host.endsWith(".googleusercontent.com") ? "google" : null;
  } catch {
    return null;
  }
}

/** Continue is enabled when both names are filled and the date of birth passes the shared 18+ check. */
export function isAboutValid(values: AboutValues, today: Date = new Date()): boolean {
  return values.firstName.trim() !== "" && values.lastName.trim() !== "" && isAtLeastMinAge(values.dateOfBirth, today);
}
