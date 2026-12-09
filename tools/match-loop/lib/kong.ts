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
import type { Config } from "../config";
import { run } from "./util";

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
