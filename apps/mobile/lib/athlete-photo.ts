import { resolveProfilePhotoUrl } from "@jits/shared/utils";
import { env } from "./env";

/**
 * Resolve an athlete photo reference to a loadable URL: absolute http(s) URLs
 * pass through (Google SSO avatars are asked for at a sharper size), bare
 * storage keys (optionally `?v=` versioned on upload) become public Supabase
 * storage URLs, and no photo is null (callers fall back to initials). The
 * try/catch guards `env.supabaseUrl`, which throws when unset (e.g. during
 * `expo export`). Single source of truth shared by Avatar32, MatchCard, and
 * ProfileHeader so a bare key is never handed straight to <Image>.
 */
export function athletePhotoSource(
  profilePhotoUrl: string | null | undefined,
): string | null {
  if (!profilePhotoUrl) return null;
  if (/^https?:\/\//i.test(profilePhotoUrl)) return resolveProfilePhotoUrl(profilePhotoUrl, "");
  try {
    return resolveProfilePhotoUrl(profilePhotoUrl, env.supabaseUrl);
  } catch {
    return null;
  }
}
