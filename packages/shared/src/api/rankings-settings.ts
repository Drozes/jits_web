/**
 * The server-picked Rankings tab layout (PFA BE-C `get_rankings_settings()`,
 * `client_settings` key `rankings`, set by admins through
 * `admin_set_client_setting`). The app reads it once and falls back to
 * `classic`: an unknown or missing value is `classic`, and so is a backend
 * without the RPC ("function not found", `ok:true`). Any other failure is
 * `{ ok:false }`, and the caller shows `classic` (or keeps a cached value).
 * Never throws.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { mapPostgrestError, type Result } from "./errors";
import { isMissingRpcError } from "./film-room";

type Client = SupabaseClient<Database>;

export const RANKINGS_LAYOUTS = ["classic", "a", "b", "c"] as const;
export type RankingsLayout = (typeof RANKINGS_LAYOUTS)[number];
export const DEFAULT_RANKINGS_LAYOUT: RankingsLayout = "classic";

export function isRankingsLayout(value: unknown): value is RankingsLayout {
  return (RANKINGS_LAYOUTS as readonly unknown[]).includes(value);
}

/** `{ layout }` from the RPC body; anything unexpected reads as `classic`. */
export function parseRankingsSettings(data: unknown): { layout: RankingsLayout } {
  const layout =
    data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>).layout : undefined;
  return { layout: isRankingsLayout(layout) ? layout : DEFAULT_RANKINGS_LAYOUT };
}

export async function getRankingsSettings(supabase: Client): Promise<Result<{ layout: RankingsLayout }>> {
  try {
    const { data, error } = await supabase.rpc("get_rankings_settings", {});
    if (error) {
      if (isMissingRpcError(error)) return { ok: true, data: { layout: DEFAULT_RANKINGS_LAYOUT } };
      return { ok: false, error: mapPostgrestError(error, "rankings_settings") };
    }
    return { ok: true, data: parseRankingsSettings(data) };
  } catch (err) {
    return {
      ok: false,
      error: { code: "UNKNOWN", message: err instanceof Error ? err.message : "Something went wrong." },
    };
  }
}
