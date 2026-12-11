import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { resolveProfilePhotoUrl } from "@jits/shared/utils";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const hasEnvVars =
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export function getEloTierClass(elo: number): string {
  if (elo >= 1400) return "outline-cyan-400/60";
  if (elo >= 1200) return "outline-yellow-400/60";
  if (elo >= 1000) return "outline-gray-400/60";
  return "outline-amber-600/60";
}

/**
 * Build the public URL for a profile photo (shared resolver in
 * `@jits/shared/utils`, so web and mobile agree):
 *  - null → no photo
 *  - Absolute URL (SSO avatar from Google/Apple) → used directly (Google upsized)
 *  - Storage key, optionally `?v=` versioned on upload → public bucket URL
 * `cacheBuster` is only for a just-uploaded photo whose key was not versioned.
 */
export function getProfilePhotoUrl(
  profilePhotoUrl: string | null,
  cacheBuster?: number,
): string | null {
  const url = resolveProfilePhotoUrl(profilePhotoUrl, process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  if (!url || !cacheBuster || /^https?:\/\//i.test(profilePhotoUrl ?? "")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}t=${cacheBuster}`;
}
