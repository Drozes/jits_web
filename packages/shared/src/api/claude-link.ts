/**
 * Connect Claude (jr_be spec 027, contracts 12.1): a staff member links the
 * elo-admin-mcp connector on a computer to their staff access by typing the
 * code it shows. Six `staff_link_*` RPCs, all answering jsonb.
 *
 * A refusal is `{ ok:false, reason }` with HTTP 200, not an error: it maps to
 * a `STAFF_LINK_*` code here, with the whole payload in `raw`. A backend
 * without the functions is `RPC_MISSING`, a failed fetch (supabase-js leaves
 * the error code empty) is `STAFF_LINK_OFFLINE`, anything else `UNKNOWN`.
 *
 * Nothing here logs, stores or retries: the code is typed by hand and goes
 * only into `staff_link_lookup`, and no error message carries it. Approve and
 * disconnect are called directly, never through an offline queue. No wrapper
 * throws.
 */
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import type { DomainErrorCode, Result } from "./errors";
import { isMissingRpcError } from "./film-room";

type Client = SupabaseClient<Database>;

export type StaffLinkBlocker =
  | "not_allowed"
  | "sign_in_method"
  | "account_check"
  | "linking_off"
  | "alerts_not_ready"
  | "too_many";

export type LinkedComputerOs = "windows" | "mac" | "other";

export interface LinkedComputer {
  link_id: string;
  name: string;
  os: LinkedComputerOs;
  connected_at: string;
  last_used_at: string | null;
  expires_at: string;
  mine: boolean;
  owner_name: string | null;
}

export type StaffLinkStatus =
  | { staff: false }
  | { staff: true; blocker: StaffLinkBlocker | null; computers: LinkedComputer[] };

export interface StaffLinkRequest {
  request_id: string;
  name: string;
  os: LinkedComputerOs;
  started_seconds_ago: number;
  expires_in_seconds: number;
  same_name_connected_at: string | null;
  scopes: string[];
  link_expires_at: string;
}

/** The version of the confirm screen this app shows (`p_confirm_version`). */
export const STAFF_LINK_CONFIRM_VERSION = 1;

const REASON_TO_CODE: Record<string, DomainErrorCode> = {
  not_allowed: "STAFF_LINK_NOT_ALLOWED",
  sign_in_method: "STAFF_LINK_SIGN_IN_METHOD",
  account_check: "STAFF_LINK_ACCOUNT_CHECK",
  locked: "STAFF_LINK_LOCKED",
  code_not_valid: "STAFF_LINK_CODE_NOT_VALID",
  computer_gone: "STAFF_LINK_COMPUTER_GONE",
  linking_off: "STAFF_LINK_OFF",
  alerts_not_ready: "STAFF_LINK_ALERTS_NOT_READY",
  too_many: "STAFF_LINK_TOO_MANY",
  update_app: "STAFF_LINK_UPDATE_APP",
  request_gone: "STAFF_LINK_REQUEST_GONE",
};

const BLOCKERS: ReadonlySet<string> = new Set<StaffLinkBlocker>([
  "not_allowed",
  "sign_in_method",
  "account_check",
  "linking_off",
  "alerts_not_ready",
  "too_many",
]);

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asString(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

function asOs(v: unknown): LinkedComputerOs {
  return v === "windows" || v === "mac" ? v : "other";
}

function parseComputer(v: unknown): LinkedComputer | null {
  if (!isObject(v)) return null;
  const linkId = asString(v.link_id);
  if (!linkId) return null;
  return {
    link_id: linkId,
    name: asString(v.name) ?? "",
    os: asOs(v.os),
    connected_at: asString(v.connected_at) ?? "",
    last_used_at: asString(v.last_used_at),
    expires_at: asString(v.expires_at) ?? "",
    mine: v.mine === true,
    owner_name: asString(v.owner_name),
  };
}

function parseStatus(data: unknown): StaffLinkStatus | null {
  if (!isObject(data)) return null;
  if (data.staff === false) return { staff: false };
  if (data.staff !== true || !Array.isArray(data.computers)) return null;
  const raw = data.blocker;
  // A blocker this build does not know still blocks.
  const blocker =
    raw === null || raw === undefined
      ? null
      : typeof raw === "string" && BLOCKERS.has(raw)
        ? (raw as StaffLinkBlocker)
        : "not_allowed";
  const computers = data.computers.map(parseComputer).filter((c): c is LinkedComputer => c !== null);
  return { staff: true, blocker, computers };
}

/** Everything the confirm screen shows must be present, or there is nothing to approve. */
function parseRequest(data: unknown): StaffLinkRequest | null {
  if (!isObject(data) || !isObject(data.request)) return null;
  const r = data.request;
  const { request_id, name, scopes, link_expires_at, started_seconds_ago, expires_in_seconds } = r;
  if (
    typeof request_id !== "string" ||
    typeof name !== "string" ||
    typeof link_expires_at !== "string" ||
    typeof started_seconds_ago !== "number" ||
    typeof expires_in_seconds !== "number" ||
    !Array.isArray(scopes) ||
    !scopes.every((s) => typeof s === "string")
  ) {
    return null;
  }
  return {
    request_id,
    name,
    os: asOs(r.os),
    started_seconds_ago,
    expires_in_seconds,
    same_name_connected_at: asString(r.same_name_connected_at),
    scopes: scopes as string[],
    link_expires_at,
  };
}

function fail(code: DomainErrorCode, message: string, raw?: unknown): Result<never> {
  // `raw` is typed for PostgREST errors; a refusal keeps its whole payload there.
  return { ok: false, error: { code, message, raw: raw as PostgrestError | undefined } };
}

function transportError(error: PostgrestError): Result<never> {
  if (isMissingRpcError(error)) return fail("RPC_MISSING", "Not available on this server.", error);
  if (error.code === "") return fail("STAFF_LINK_OFFLINE", "The request did not reach the server.", error);
  return fail("UNKNOWN", "Something went wrong.", error);
}

/** One call: transport errors, then `{ ok:false }` refusals, then `parse`. */
async function call<T>(
  run: () => PromiseLike<{ data: unknown; error: PostgrestError | null }>,
  parse: (data: unknown) => { value: T } | null,
): Promise<Result<T>> {
  try {
    const { data, error } = await run();
    if (error) return transportError(error);
    if (isObject(data) && data.ok === false) {
      const reason = asString(data.reason) ?? "";
      return fail(REASON_TO_CODE[reason] ?? "UNKNOWN", `Refused: ${reason || "no reason"}.`, data);
    }
    const parsed = parse(data);
    if (!parsed) return fail("UNKNOWN", "Unexpected answer from the server.");
    return { ok: true, data: parsed.value };
  } catch {
    return fail("UNKNOWN", "Something went wrong.");
  }
}

const wrap = <T>(value: T | null): { value: T } | null => (value === null ? null : { value });
const okOnly = (data: unknown) => (isObject(data) && data.ok === true ? { value: null } : null);

export function getStaffLinkStatus(client: Client): Promise<Result<StaffLinkStatus>> {
  return call(
    () => client.rpc("staff_link_status"),
    (data) => wrap(parseStatus(data)),
  );
}

export function lookupStaffLink(client: Client, code: string): Promise<Result<StaffLinkRequest>> {
  return call(
    () => client.rpc("staff_link_lookup", { p_code: code }),
    (data) => wrap(isObject(data) && data.ok === true ? parseRequest(data) : null),
  );
}

export function approveStaffLink(client: Client, requestId: string): Promise<Result<LinkedComputer>> {
  return call(
    () =>
      client.rpc("staff_link_approve", {
        p_request_id: requestId,
        p_confirm_version: STAFF_LINK_CONFIRM_VERSION,
      }),
    (data) => wrap(isObject(data) && data.ok === true ? parseComputer(data.computer) : null),
  );
}

export function denyStaffLink(client: Client, requestId: string, notMe: boolean): Promise<Result<null>> {
  return call(() => client.rpc("staff_link_deny", { p_request_id: requestId, p_not_me: notMe }), okOnly);
}

export function revokeStaffLink(client: Client, linkId: string): Promise<Result<null>> {
  return call(() => client.rpc("staff_link_revoke", { p_link_id: linkId }), okOnly);
}

/** Disconnects every computer of the caller's own; resolves to how many. */
export function revokeAllStaffLinks(client: Client): Promise<Result<number>> {
  return call(
    () => client.rpc("staff_link_revoke_all"),
    (data) =>
      isObject(data) && data.ok === true ? { value: typeof data.count === "number" ? data.count : 0 } : null,
  );
}
