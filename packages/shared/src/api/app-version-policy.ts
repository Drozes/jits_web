import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { mapPostgrestError, type Result } from "./errors";

type Client = SupabaseClient<Database>;

/**
 * One `public.app_version_policy` row (jr_be, the store version gate). Readable
 * by anon and authenticated, so it works before sign-in. Values are raw: the
 * mobile `store-version-policy.ts` parses and validates them, so a bad row can
 * never block the app.
 */
export interface AppVersionPolicyRow {
  min_supported_version: unknown;
  recommended_version: unknown;
  message: unknown;
}

/**
 * The store version policy for one platform. `{ ok: true, data: null }` means
 * no row (no gate). Never throws; any failure is `{ ok: false }` and the
 * caller keeps its last good value (fail open).
 *
 * The table is newer than the generated types on some release branches, so
 * the query goes through an untyped view of the client.
 */
export async function getAppVersionPolicy(
  supabase: Client,
  platform: string,
): Promise<Result<AppVersionPolicyRow | null>> {
  try {
    const { data, error } = await (supabase as unknown as SupabaseClient)
      .from("app_version_policy")
      .select("min_supported_version,recommended_version,message")
      .eq("platform", platform)
      .maybeSingle();
    if (error) return { ok: false, error: mapPostgrestError(error, "app_version_policy") };
    return { ok: true, data: (data as AppVersionPolicyRow | null) ?? null };
  } catch (err) {
    return {
      ok: false,
      error: { code: "UNKNOWN", message: err instanceof Error ? err.message : "Something went wrong." },
    };
  }
}
