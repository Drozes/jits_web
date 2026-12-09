/**
 * The local Supabase stacks the harness may drive, and nothing else.
 *
 * The harness resets ratings, cancels matches and writes fixtures, so it must
 * never reach a hosted project or another agent's throwaway stack. The API
 * URL, the database URL and the jr_be root are configurable (config file and
 * environment, `config.ts`), but only ever to one of these closed entries:
 * a local host (127.0.0.1 or localhost), the entry's own API and database
 * ports together (never one stack's API with another's database), and the
 * entry's own realtime container (E8 pauses it). Adding a stack is a reviewed
 * code change here, never a config value.
 *
 *  - `shared`: the shared local stack (`supabase_*_jr_be`, API 54321, DB
 *    54322), the default and the stack of the legacy tiers.
 *  - `integ`: the integration stack of "Timekeeper mode, simplified"
 *    (`jr_be_tks_integ`, API 55821, DB 55822, PM-TKS-73,
 *    tks-handoff/INTEG-STACK.md), for every run of the new flows until the
 *    owner's G1 go.
 *
 * Pure, for tests.
 */
import { EnvError } from "./util";

export interface LocalStack {
  name: "shared" | "integ";
  apiPort: number;
  dbPort: number;
  realtimeContainer: string;
}

export const LOCAL_STACKS: readonly LocalStack[] = Object.freeze([
  Object.freeze({ name: "shared", apiPort: 54321, dbPort: 54322, realtimeContainer: "supabase_realtime_jr_be" } as const),
  Object.freeze({ name: "integ", apiPort: 55821, dbPort: 55822, realtimeContainer: "supabase_realtime_jr_be_tks_integ" } as const),
]);

export const SHARED_STACK = LOCAL_STACKS[0];

const isLocalHost = (host: string) => host === "127.0.0.1" || host === "localhost";

/**
 * The stack a Supabase API URL names: a plain `http://<local host>:<port>`
 * (no user, no password, no query, no path but `/`) whose port is one of the
 * allowed stacks' API ports. Throws EnvError otherwise.
 */
export function stackForApi(url: string): LocalStack {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new EnvError(`REFUSING: Supabase URL ${url} is not a URL`);
  }
  if (u.protocol !== "http:" || !isLocalHost(u.hostname) || u.search || u.hash || u.username || u.password || (u.pathname !== "/" && u.pathname !== "")) {
    throw new EnvError(`REFUSING: Supabase URL ${url} is not a plain local API (http://127.0.0.1:<port>)`);
  }
  const s = LOCAL_STACKS.find((x) => String(x.apiPort) === u.port);
  if (!s) throw new EnvError(`REFUSING: Supabase URL ${url} is no allowed local stack (${LOCAL_STACKS.map((x) => `${x.name} ${x.apiPort}`).join(", ")})`);
  return s;
}

/**
 * The database port of a database URL: exactly
 * `postgresql://postgres:postgres@<local host>:<port>/postgres` (or the
 * `postgres://` scheme) with no query (libpq honours `?host=` and friends),
 * and the port must be `stack`'s own. Throws EnvError otherwise. psql never
 * gets this URL: `lib/psql.ts` builds its connection string from fixed parts
 * and this port.
 */
export function dbPortFor(url: string, stack: LocalStack): number {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new EnvError(`REFUSING: database URL is not a URL`);
  }
  const plain =
    (u.protocol === "postgresql:" || u.protocol === "postgres:") &&
    isLocalHost(u.hostname) &&
    u.username === "postgres" &&
    u.password === "postgres" &&
    u.pathname === "/postgres" &&
    !u.search &&
    !u.hash;
  if (!plain) throw new EnvError("REFUSING: database URL is not postgresql://postgres:postgres@127.0.0.1:<port>/postgres");
  if (u.port !== String(stack.dbPort)) {
    throw new EnvError(`REFUSING: database port ${u.port} is not the ${stack.name} stack's (${stack.dbPort}): never one stack's API with another's database`);
  }
  return stack.dbPort;
}

/** The default database URL of a stack. */
export function defaultDbUrl(stack: LocalStack): string {
  return `postgresql://postgres:postgres@127.0.0.1:${stack.dbPort}/postgres`;
}

/**
 * The stack a simulator build talks to, read from the build itself (pure,
 * for tests). The app reads `Constants.expoConfig.extra.SUPABASE_URL` first
 * (`apps/mobile/lib/env.ts`), and a build launched through RCT_jsLocation
 * takes it from the config embedded at NATIVE build time
 * (`EXConstants.bundle/app.config`), not from Metro's .env: switching
 * Metro's env never moves it (2026-12-05, TS-01's three env errors). Null
 * when the build's stack is the configured one, else why not.
 */
export function embeddedStackProblem(appConfigText: string | null, configured: LocalStack, where: string): string | null {
  if (appConfigText === null) return null; // no embedded config to read: the runtime app:online proof still decides
  let url: unknown;
  try {
    url = (JSON.parse(appConfigText) as { extra?: { SUPABASE_URL?: unknown } }).extra?.SUPABASE_URL;
  } catch {
    return `${where}: the embedded app.config is not JSON`;
  }
  if (typeof url !== "string" || url.length === 0) return null; // the app falls back to Metro's env
  let built: LocalStack;
  try {
    built = stackForApi(url);
  } catch {
    return `${where}: the installed build talks to ${url}, not a local stack`;
  }
  if (built.name !== configured.name) {
    return `${where}: the installed build talks to the ${built.name} stack (${url}, embedded at native build time; Metro's env does not change it), but this run is configured for the ${configured.name} stack. Install the build made for it (tks-handoff/SLICE-H.md section 10).`;
  }
  return null;
}
