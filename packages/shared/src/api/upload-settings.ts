import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { mapPostgrestError, type Result } from "./errors";

type Client = SupabaseClient<Database>;

/** The untyped shape of `.rpc` for a function the generated types do not know yet. */
type UntypedRpc = {
  rpc: (fn: string) => PromiseLike<{ data: unknown; error: Parameters<typeof mapPostgrestError>[0] | null }>;
};

/**
 * The server's upload recovery settings (`get_upload_settings()`, jr_be
 * jr_be-yut8.1): the defaults merged with any `client_settings[upload]`
 * override, as raw JSON. Parsing and clamping are the caller's job
 * (`parseUploadSettings` in `apps/mobile/lib/video/upload-settings.ts`), so a
 * bad value can never break an upload. Never throws; any failure (offline,
 * an older backend without the function) is `{ ok: false }` and the caller
 * keeps its cache or its built-in defaults.
 *
 * Called through an untyped `.rpc` because the function is newer than the
 * generated `Database` types; switch to the typed call after the next
 * `npm run db:types`.
 */
export async function getUploadSettings(supabase: Client): Promise<Result<unknown>> {
  try {
    const { data, error } = await (supabase as unknown as UntypedRpc).rpc("get_upload_settings");
    if (error) return { ok: false, error: mapPostgrestError(error, "upload_settings") };
    return { ok: true, data: data as unknown };
  } catch (err) {
    return {
      ok: false,
      error: { code: "UNKNOWN", message: err instanceof Error ? err.message : "Something went wrong." },
    };
  }
}
