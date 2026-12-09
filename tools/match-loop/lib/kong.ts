/**
 * The local stack's API gateway access log, read to see the APP's calls
 * (REVIEW-H-r3 MJ1, MJ3, m1). The bots' calls are in the trace; the app's
 * are not, but every request of either reaches the stack's Kong, which logs
 * one access line per request ("POST /rest/v1/rpc/<name> HTTP/1.1" <status>).
 * The app's calls are told from the bots' by the user agent: the iOS app
 * sends "ELORATED/<build> CFNetwork/...", the bots (Node fetch) "node" (seen
 * on the integration stack, 2026-12-09). Read only (`docker logs`), local
 * stacks only (the container is the configured stack's, beside its realtime
 * container).
 */
import { randomUUID } from "node:crypto";
import type { Config } from "../config";
import { HarnessError, run } from "./util";

/** The Kong container of the configured stack (`supabase_realtime_X` -> `supabase_kong_X`). */
export function kongContainer(cfg: Pick<Config, "realtimeContainer">): string {
  return cfg.realtimeContainer.replace(/^supabase_realtime_/, "supabase_kong_");
}

/** One gateway access line of an RPC call. */
export interface RpcCall {
  status: number;
  agent: string;
}

/** The RPC `name`'s calls in `log`, with status and user agent (pure, for tests). */
export function rpcCalls(log: string, name: string): RpcCall[] {
  const re = new RegExp(`"POST /rest/v1/rpc/${name.replace(/[^a-z0-9_]/gi, "")} HTTP/[0-9.]+" (\\d{3}) \\S+ "[^"]*" "([^"]*)"`, "g");
  const out: RpcCall[] = [];
  for (const m of log.matchAll(re)) out.push({ status: Number(m[1]), agent: m[2] });
  return out;
}

/** The HTTP statuses of the RPC `name`'s calls in `log`, every caller (pure, for tests). */
export function rpcStatuses(log: string, name: string): number[] {
  return rpcCalls(log, name).map((c) => c.status);
}

/** A call made by the iOS app (not a bot). */
export function isAppCall(c: RpcCall): boolean {
  return /^ELORATED\//.test(c.agent);
}

/** The gateway's access lines since `sinceIso` (stdout and stderr: Kong logs access to both). */
export async function kongLogSince(cfg: Pick<Config, "realtimeContainer">, sinceIso: string): Promise<string> {
  const r = await run("docker", ["logs", kongContainer(cfg), "--since", sinceIso], { timeoutMs: 20_000 });
  return `${r.stdout}\n${r.stderr}`;
}

/** The statuses of every `name` call the stack saw since `sinceIso`. */
export async function rpcCallsSince(cfg: Pick<Config, "realtimeContainer">, sinceIso: string, name: string): Promise<number[]> {
  return rpcStatuses(await kongLogSince(cfg, sinceIso), name);
}

/** The APP's `name` calls since `sinceIso` (user agent ELORATED/...), with their statuses. */
export async function appCallsSince(cfg: Pick<Config, "realtimeContainer">, sinceIso: string, name: string): Promise<number[]> {
  return rpcCalls(await kongLogSince(cfg, sinceIso), name)
    .filter(isAppCall)
    .map((c) => c.status);
}

/**
 * A window on the gateway log that starts at a marker of the harness's own
 * (REVIEW-H-r4 m-K2): one cheap request with a unique query string, so the
 * window is cut at that line in the log itself, not at a time on another
 * clock (Docker's `--since` is only a coarse first cut, a minute early).
 */
export interface GatewayWindow {
  marker: string;
  since: string;
}

export async function openGatewayWindow(cfg: Pick<Config, "realtimeContainer" | "supabaseUrl" | "publishableKey">): Promise<GatewayWindow> {
  const marker = `tks_window_${randomUUID().replace(/-/g, "")}`;
  const since = new Date(Date.now() - 60_000).toISOString();
  // REVIEW-H-r5 n-1: a marker that never reached the gateway fails here, not later as "marker not in the log".
  const r = await fetch(`${cfg.supabaseUrl}/rest/v1/feature_flags?select=key&key=eq.${marker}`, { headers: { apikey: cfg.publishableKey, "User-Agent": "match-loop-marker" } }).catch((e: unknown) => {
    throw new HarnessError(`the gateway marker request failed: ${e instanceof Error ? e.message : String(e)}`);
  });
  if (!r.ok) throw new HarnessError(`the gateway marker request answered ${r.status}`);
  return { marker, since };
}

/**
 * The log after the window's marker line (pure, for tests); null when the
 * marker is not in it. Kong writes an access line when the response
 * completes (REVIEW-H-r5 n-2), so a slow app request that started before the
 * marker can land after it: that errs toward a false red, the safe side.
 */
export function afterMarker(log: string, marker: string): string | null {
  const at = log.indexOf(marker);
  if (at < 0) return null;
  const eol = log.indexOf("\n", at);
  return eol < 0 ? "" : log.slice(eol + 1);
}

/** Every RPC call in the window, with status and agent; refuses a window whose marker is missing. */
export async function windowCalls(cfg: Pick<Config, "realtimeContainer">, w: GatewayWindow, name: string): Promise<RpcCall[]> {
  const log = afterMarker(await kongLogSince(cfg, w.since), w.marker);
  if (log === null) throw new HarnessError(`the gateway window's marker ${w.marker} is not in the Kong log`);
  return rpcCalls(log, name);
}

/** The app's calls of `name` in the window (statuses). */
export async function appCallsIn(cfg: Pick<Config, "realtimeContainer">, w: GatewayWindow, name: string): Promise<number[]> {
  return (await windowCalls(cfg, w, name)).filter(isAppCall).map((c) => c.status);
}

/**
 * For an ABSENCE oracle (REVIEW-H-r4 m-K1): the app's calls of `name` in the
 * window, refusing (HarnessError) when the window holds no app call of ANY
 * RPC, so "the app made none" can never be "the harness could not see the
 * app". Also returns the distinct app user agents seen (m-K3).
 */
export async function appAbsenceIn(cfg: Pick<Config, "realtimeContainer">, w: GatewayWindow, name: string): Promise<{ calls: number[]; agents: string[] }> {
  const log = afterMarker(await kongLogSince(cfg, w.since), w.marker);
  if (log === null) throw new HarnessError(`the gateway window's marker ${w.marker} is not in the Kong log`);
  const any = [...log.matchAll(/"POST \/rest\/v1\/rpc\/[a-z0-9_]+ HTTP\/[0-9.]+" \d{3} \S+ "[^"]*" "([^"]*)"/g)].map((m) => m[1]).filter((a) => /^ELORATED\//.test(a));
  if (any.length === 0) throw new HarnessError("the gateway window holds no call from the app at all: an absence of one RPC cannot be judged");
  return { calls: rpcCalls(log, name).filter(isAppCall).map((c) => c.status), agents: [...new Set(any)] };
}
