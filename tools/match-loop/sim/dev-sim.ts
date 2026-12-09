/**
 * The harness side of the app's dev-only simulator hooks (Foundation F2,
 * lifted from the spike `tks/spike-sim-camera` 37cefb66, SPIKE-SIM-TIMEKEEPER.md):
 * the simulated camera and microphone, and the request interceptor that
 * drops or delays one named RPC for ONE client (the simulator's app). The
 * bots and the stack are never touched by it.
 *
 * Two ways to arm, neither a deep link (so no SpringBoard "Open in" alert):
 *  1. at launch: the iOS user default `devSim` (`DEV_SIM_DEFAULTS_KEY`), read
 *     once by the app through React Native `Settings` when it starts, so the
 *     app must be (re)launched after `armAtLaunch`;
 *  2. live, on a running app: a realtime broadcast on `dev-sim:<athleteId>`,
 *     event `dev_sim_config`, payload `{ config }`, which the app's
 *     `ArenaOwner` listens to while an athlete is signed in (dev builds only).
 *     Any signed-in client may send it; the harness sends it with a bot's.
 *
 * The wire format is the app's own pure module, imported, never re-spelled.
 * The harness refuses a config the app would partly ignore (a typo must fail
 * the run, never arm half a fault), and always leaves the launch default
 * cleared: a default left behind would put the next legacy run's app on a
 * simulated camera (`clearAtLaunch`, the runner's start-of-run repair).
 */
import {
  applyDevSimConfig,
  DEV_CONTROL_EVENT,
  DEV_SIM_DEFAULTS_KEY,
  DEV_SIM_OFF,
  devControlTopic,
  type DevSimConfig,
} from "../../../apps/mobile/lib/dev/dev-control-protocol";
import type { Client } from "../bot/opponent";
import { HarnessError, run } from "../lib/util";

export { DEV_CONTROL_EVENT, DEV_SIM_DEFAULTS_KEY, devControlTopic };

/** The parsed config, or a HarnessError naming every token the app would ignore (pure, for tests). */
export function checkDevSimConfig(config: string): DevSimConfig {
  const { config: parsed, ignored } = applyDevSimConfig(DEV_SIM_OFF, config);
  if (ignored.length) throw new HarnessError(`dev-sim config "${config}" has tokens the app would ignore: ${ignored.join(", ")}`);
  return parsed;
}

/** Config builders, so scenarios never hand-spell the grammar (pure). */
export const DevSim = {
  /** Permission granted, preview ready, no recordAsync (a stand-in handle ends with no file). */
  cameraReady: "camera=ready,mic=granted",
  cameraNotReady: "camera=not_ready",
  cameraSlow: (ms: number) => `camera=slow:${Math.max(0, Math.round(ms))}`,
  /** `{ granted: false, canAskAgain: false }`: the app never re-asks the OS. */
  cameraDenied: "camera=denied",
  micDenied: "mic=denied",
  /** The next call of RPC `name` fails as a network error (one shot unless `all`). */
  drop: (name: string, all = false) => `rpc=${name}:drop${all ? ":all" : ""}`,
  /** The next call of RPC `name` is held `ms`, then sent (one shot unless `all`). */
  delay: (name: string, ms: number, all = false) => `rpc=${name}:delay:${Math.max(0, Math.round(ms))}${all ? ":all" : ""}`,
  rpcOff: "rpc=off",
  reset: "reset",
} as const;

/** `xcrun` argv that writes (config) or deletes (null) the launch default on one simulator (pure, for tests). */
export function devSimDefaultsArgv(udid: string, bundleId: string, config: string | null): string[] {
  return config === null
    ? ["simctl", "spawn", udid, "defaults", "delete", bundleId, DEV_SIM_DEFAULTS_KEY]
    : ["simctl", "spawn", udid, "defaults", "write", bundleId, DEV_SIM_DEFAULTS_KEY, config];
}

/** Write the launch default. The app reads it at its next launch: the caller relaunches. */
export async function armAtLaunch(udid: string, bundleId: string, config: string): Promise<void> {
  checkDevSimConfig(config);
  await run("xcrun", devSimDefaultsArgv(udid, bundleId, config), { timeoutMs: 15_000 });
}

/** The launch default on one simulator, or null when none is set. */
export async function readAtLaunch(udid: string, bundleId: string): Promise<string | null> {
  try {
    const { stdout } = await run("xcrun", ["simctl", "spawn", udid, "defaults", "read", bundleId, DEV_SIM_DEFAULTS_KEY], { timeoutMs: 15_000 });
    return stdout.trim() || null;
  } catch {
    return null; // "does not exist"
  }
}

/** Delete the launch default (a no-op when none is set). Returns the value it removed. */
export async function clearAtLaunch(udid: string, bundleId: string): Promise<string | null> {
  const was = await readAtLaunch(udid, bundleId);
  if (was === null) return null;
  await run("xcrun", devSimDefaultsArgv(udid, bundleId, null), { timeoutMs: 15_000 });
  return was;
}

/**
 * Send one config to `athleteId`'s running app over the live control topic.
 * Subscribes first (a send before the join falls back to REST, spike trap 6)
 * and resolves once the broadcast is acknowledged.
 */
export async function sendLive(client: Client, athleteId: string, config: string, timeoutMs = 10_000): Promise<void> {
  checkDevSimConfig(config);
  const ch = client.channel(devControlTopic(athleteId), { config: { broadcast: { ack: true } } });
  try {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new HarnessError(`dev control channel for ${athleteId.slice(0, 8)} did not join in ${timeoutMs}ms`)), timeoutMs);
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          clearTimeout(t);
          resolve();
        }
      });
    });
    const r = await ch.send({ type: "broadcast", event: DEV_CONTROL_EVENT, payload: { config } });
    if (r !== "ok") throw new HarnessError(`dev control send to ${athleteId.slice(0, 8)}: ${r}`);
  } finally {
    await client.removeChannel(ch).catch(() => undefined);
  }
}
