/**
 * The UDID list of the role-rotation and three-simulator runs (plan 7.5
 * stage 2), pure and free of driver imports so `config.ts` can read it.
 */
import { EnvError } from "../lib/util";

type CastAccount = "blue" | "red" | "green";

/** `blue=UDID,red=UDID,green=UDID` (pure, for tests). Unknown keys and empty values are refused. */
export function parseSimsEnv(v: string): Partial<Record<CastAccount, string>> {
  const out: Partial<Record<CastAccount, string>> = {};
  for (const part of v.split(",").map((s) => s.trim()).filter(Boolean)) {
    const [k, udid] = part.split("=").map((s) => s.trim());
    if ((k !== "blue" && k !== "red" && k !== "green") || !udid) throw new EnvError(`MATCH_LOOP_SIMS: bad entry "${part}" (want blue=UDID,red=UDID,green=UDID)`);
    out[k] = udid;
  }
  return out;
}

/**
 * The simulator of each account (pure, for tests): the config's `sims`,
 * Blue's always the legacy `udid` (every legacy scenario and SK1 drive it,
 * so a different `sims.blue` is refused rather than half honoured). Two
 * accounts on one simulator is refused (a run would sign one out under the
 * other).
 */
export function simsFrom(udid: string, sims: Partial<Record<CastAccount, string>> | undefined): Partial<Record<CastAccount, string>> {
  if (sims?.blue && sims.blue !== udid) throw new EnvError(`sims.blue (${sims.blue}) must be the udid (${udid}): Blue's simulator is the legacy one`);
  const out: Partial<Record<CastAccount, string>> = { ...(sims ?? {}), blue: udid };
  const seen = new Map<string, CastAccount>();
  for (const [acct, u] of Object.entries(out) as [CastAccount, string][]) {
    const other = seen.get(u);
    if (other) throw new EnvError(`sims: ${other} and ${acct} are both on simulator ${u}`);
    seen.set(u, acct);
  }
  return out;
}

/** `127.0.0.1:8083` from `http://127.0.0.1:8083` (pure, for tests): the value of `RCT_jsLocation`. */
export function jsLocationOf(metroUrl: string): string {
  const u = new URL(metroUrl);
  if (!u.port) throw new EnvError(`metroUrl ${metroUrl} has no port`);
  return `${u.hostname}:${u.port}`;
}


/**
 * Why `metroUrl` is not the Metro behind the Metro log (pure, for tests):
 * Expo's "Waiting on http://localhost:<port>" line names the port it serves.
 * Null when they agree or the log names no port. A simulator pointed at a
 * Metro other than the one the run's log (and so its tree check) describes
 * would run another tree's app.
 */
export function metroPortProblem(metroLogText: string, metroUrl: string): string | null {
  const all = [...metroLogText.matchAll(/Waiting on https?:\/\/[^:\s]+:(\d+)/g)];
  if (all.length === 0) return null;
  const logged = all[all.length - 1][1];
  const want = new URL(metroUrl).port;
  return logged === want ? null : `metroUrl ${metroUrl} is not the Metro of the Metro log (it waits on port ${logged})`;
}

/** The udids in `xcrun simctl list devices booted -j` output (pure, for tests). */
export function bootedUdids(json: string): string[] {
  try {
    const d = JSON.parse(json) as { devices?: Record<string, { udid: string; state: string }[]> };
    return Object.values(d.devices ?? {}).flat().filter((x) => x.state === "Booted").map((x) => x.udid);
  } catch {
    return [];
  }
}
