/**
 * DEV-ONLY: the wire format of the simulator control channel (lifted from the
 * spike tks/spike-sim-camera 37cefb66). Pure, no React Native import, so the match-loop
 * harness imports it as is. The app listens on `devControlTopic(athleteId)`
 * for `DEV_CONTROL_EVENT` with `{ config }` (dev builds only), and also reads
 * the same config string once at launch from the iOS user default
 * `DEV_SIM_DEFAULTS_KEY` (`xcrun simctl spawn <udid> defaults write
 * com.elorated.mobile devSim "camera=ready"`).
 *
 * Grammar: comma separated tokens, applied left to right.
 *  - `reset`                      everything off
 *  - `camera=off`                 no simulation (the real expo-camera path)
 *  - `camera=ready`               permission granted, preview mounted and ready, no recordAsync
 *  - `camera=not_ready`           permission granted, preview mounted, never ready (recordAsync rejects "not ready")
 *  - `camera=slow:<ms>`           as ready, but ready only after <ms>
 *  - `camera=denied`              camera permission denied with no re-ask (canAskAgain false)
 *  - `mic=granted` / `mic=denied` microphone permission as reported by the hook
 *  - `rpc=<name>:drop`            the next call of RPC <name> fails as a network error, once
 *  - `rpc=<name>:delay:<ms>`      the next call of RPC <name> is held <ms>, then sent, once
 *  - `rpc=<name>:drop:all` / `...:delay:<ms>:all`  every call, until `rpc=off`
 *  - `rpc=off`                    no interception
 */
export const DEV_SIM_DEFAULTS_KEY = "devSim";
export const DEV_CONTROL_EVENT = "dev_sim_config";
export const devControlTopic = (athleteId: string): string => `dev-sim:${athleteId}`;

export type SimCameraMode = "off" | "ready" | "not_ready" | "slow" | "denied";

export interface RpcFault {
  name: string;
  kind: "drop" | "delay";
  delayMs: number;
  /** false: one shot (consumed by the first matching call). */
  sticky: boolean;
}

export interface DevSimConfig {
  camera: SimCameraMode;
  slowMs: number;
  mic: "granted" | "denied";
  rpc: RpcFault | null;
}

export const DEV_SIM_OFF: DevSimConfig = { camera: "off", slowMs: 0, mic: "granted", rpc: null };

/** Apply a config string to `base`. Unknown tokens are ignored (and returned) so a typo never throws in the app. */
export function applyDevSimConfig(base: DevSimConfig, text: string): { config: DevSimConfig; ignored: string[] } {
  let c: DevSimConfig = { ...base };
  const ignored: string[] = [];
  for (const raw of text.split(",")) {
    const t = raw.trim();
    if (!t) continue;
    if (t === "reset") {
      c = { ...DEV_SIM_OFF };
      continue;
    }
    const [key, value = ""] = t.split("=");
    if (key === "camera") {
      const [mode, ms] = value.split(":");
      if (mode === "slow") c = { ...c, camera: "slow", slowMs: Math.max(0, Number(ms) || 5_000) };
      else if (mode === "off" || mode === "ready" || mode === "not_ready" || mode === "denied") c = { ...c, camera: mode };
      else ignored.push(t);
    } else if (key === "mic" && (value === "granted" || value === "denied")) {
      c = { ...c, mic: value };
    } else if (key === "rpc") {
      if (value === "off") {
        c = { ...c, rpc: null };
        continue;
      }
      const [name, kind, a, b] = value.split(":");
      if (!name || (kind !== "drop" && kind !== "delay")) {
        ignored.push(t);
        continue;
      }
      const delayMs = kind === "delay" ? Math.max(0, Number(a) || 5_000) : 0;
      const sticky = (kind === "delay" ? b : a) === "all";
      c = { ...c, rpc: { name, kind, delayMs, sticky } };
    } else {
      ignored.push(t);
    }
  }
  return { config: c, ignored };
}
