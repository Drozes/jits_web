/**
 * The simulators a run drives (plan 7.5 stage 2): one per account, from the
 * `sims` map in `local.config.json` (or `MATCH_LOOP_SIMS`), Blue's falling
 * back to the legacy `udid`. A single-simulator run has one driver (Blue);
 * `--three-sims` has three, one per role of `THREE_SIM_CAST`.
 *
 * Getting a simulator ready (`readySim`) uses no deep link at all: on a
 * fresh simulator `simctl openurl elorated://...` raises SpringBoard's
 * "Open in "ELO RATED"?" alert every time (BASELINE-MOBILE trap 1), which
 * hides the app's tree. So identity is read from the Profile tab (the
 * profile header shows the display name), sign-out is Profile's own Sign Out
 * row, and an "Open in" alert left by someone else is cancelled, never
 * accepted. The iOS "Save Password?" sheet after a sign-in hides the app's
 * tree too (trap 2); `Screens.signIn` dismisses it. Each simulator loads the
 * bundle from the run's Metro (`RCT_jsLocation`, the same user default the
 * baseline sets by hand), and a launch default left by the dev hooks is
 * cleared unless the caller arms one.
 */
import { join } from "node:path";
import type { Config } from "../config";
import { EnvError, ExpectationTimeout, log, run } from "../lib/util";
import type { CastAccount } from "../scenarios/roles";
import { Idb, matches, summarise, type AXElement } from "./idb";
import { Screens } from "./screens";
import { Simctl } from "./simctl";
import { armAtLaunch, clearAtLaunch } from "./dev-sim";
import { jsLocationOf, metroPortProblem } from "./sims-config";
import { MetroLog } from "../oracle/logs";

export { jsLocationOf, metroPortProblem, parseSimsEnv, simsFrom } from "./sims-config";

export interface SimDriver {
  account: CastAccount;
  udid: string;
  idb: Idb;
  simctl: Simctl;
  ui: Screens;
}

/** The SpringBoard "Open in" alert a deep link raises on a fresh simulator, if it is up (pure, for tests). */
export function openInAlertCancel(els: AXElement[]): AXElement | undefined {
  const open = els.some((e) => /^Open in [“"]?ELO RATED[”"]?\?$/i.test(e.AXLabel ?? "")) || els.some((e) => e.type === "Button" && e.AXLabel === "Open");
  if (!open) return undefined;
  return els.find((e) => e.type === "Button" && e.AXLabel === "Cancel");
}

export function simDriver(cfg: Config, account: CastAccount, udid: string, runDir: string): SimDriver {
  const idb = new Idb(udid, cfg.idbPython, join(runDir, `idb-commands-${account}.log`));
  const simctl = new Simctl(udid, cfg.bundleId);
  return { account, udid, idb, simctl, ui: new Screens(idb, simctl) };
}

async function xcrun(args: string[], timeoutMs = 60_000): Promise<string> {
  return (await run("xcrun", args, { timeoutMs })).stdout;
}

/** Boot the simulator when it is not booted, and wait until it has finished booting. */
export async function bootSim(udid: string): Promise<boolean> {
  const booted = (await xcrun(["simctl", "list", "devices", "booted", "-j"])).includes(udid);
  if (booted) return false;
  await xcrun(["simctl", "boot", udid]).catch((e: unknown) => {
    if (!/current state: Booted/i.test(String(e))) throw e;
  });
  await xcrun(["simctl", "bootstatus", udid, "-b"], 180_000);
  return true;
}

/** Point the simulator's app at `metroUrl`; returns the value it had. */
export async function pointAtMetro(udid: string, bundleId: string, metroUrl: string): Promise<string | null> {
  const want = jsLocationOf(metroUrl);
  const had = await xcrun(["simctl", "spawn", udid, "defaults", "read", bundleId, "RCT_jsLocation"], 15_000).then(
    (s) => s.trim(),
    () => null,
  );
  if (had !== want) await xcrun(["simctl", "spawn", udid, "defaults", "write", bundleId, "RCT_jsLocation", want], 15_000);
  return had;
}

/** The app's first screen after a launch: the login form, or a tab root (dismissing what hides it). */
async function waitAppUp(d: SimDriver, timeoutMs = 60_000): Promise<"login" | "tabs"> {
  const start = Date.now();
  let last: AXElement[] = [];
  while (Date.now() - start < timeoutMs) {
    last = await d.idb.describe();
    const cancel = openInAlertCancel(last);
    if (cancel) {
      log(`[fleet ${d.account}] cancelling a SpringBoard "Open in" alert left on screen`);
      await d.idb.tap(cancel);
      continue;
    }
    if (last.some((e) => e.AXUniqueId === "login-email")) return "login";
    if (last.some((e) => matches(e, { label: "Home", type: "Button" }))) return "tabs";
    await d.idb.dismissSystemAlerts();
    await d.idb.dismissLogBox();
    await new Promise((r) => setTimeout(r, 700));
  }
  throw new ExpectationTimeout(`${d.account}'s app to show the login form or a tab bar`, timeoutMs, summarise(last));
}

/** The display name on the Profile tab, from the known names (null when none of them shows). */
async function profileName(d: SimDriver, names: readonly string[]): Promise<string | null> {
  await d.ui.tab("Profile");
  const start = Date.now();
  while (Date.now() - start < 10_000) {
    const els = await d.idb.describe();
    const hit = els.find((e) => e.type === "StaticText" && names.includes(e.AXLabel ?? ""));
    if (hit) return hit.AXLabel;
    await new Promise((r) => setTimeout(r, 400));
  }
  return null;
}

/** Sign out through Profile's own row (no deep link). */
async function signOutFromProfile(d: SimDriver): Promise<void> {
  await d.ui.tab("Profile");
  const row = await d.idb.scrollTo({ label: "Sign Out" }, 8);
  await d.idb.tap(row);
  // An upload still in flight asks first (confirmSignOutWithPendingUploads).
  // The guard's alert button is "Sign out anyway" (apps/mobile/lib/video/sign-out-guard.ts).
  const next = await d.idb.waitAny([{ id: "login-email" }, { label: "Sign out anyway" }], 20_000);
  if (next.index === 1) {
    await d.idb.tap(next.el);
    await d.idb.waitFor({ id: "login-email" }, 20_000);
  }
}

export interface ReadySimOptions {
  /** Launch config for the dev hooks (`DevSim`); none clears any default left behind. */
  devSim?: string | null;
  /** Every account's display name, so a simulator signed in as another one is recognised. */
  allNames: readonly string[];
}

/**
 * Boot, point at Metro, (dis)arm the dev hooks, relaunch, and make sure the
 * app is signed in as `account` and on Home. Never opens a deep link.
 */
export async function readySim(
  d: SimDriver,
  cfg: Config,
  who: { email: string; displayName: string },
  password: string,
  opts: ReadySimOptions,
): Promise<{ booted: boolean; jsLocationWas: string | null; signedIn: "already" | "fresh" | "switched" }> {
  const booted = await bootSim(d.udid);
  if (!(await d.simctl.isInstalled())) {
    throw new EnvError(`${cfg.bundleId} is not installed on ${d.account}'s simulator ${d.udid} (install the dev build, BASELINE-MOBILE step 3)`);
  }
  const metro = new MetroLog(cfg.metroLog);
  const portProblem = metro.available ? metroPortProblem(metro.slice(0), cfg.metroUrl) : null;
  if (portProblem) throw new EnvError(portProblem);
  // Restoring the previous value is the session's (the caller records `jsLocationWas`).
  const jsLocationWas = await pointAtMetro(d.udid, cfg.bundleId, cfg.metroUrl);
  if (opts.devSim) await armAtLaunch(d.udid, cfg.bundleId, opts.devSim);
  else await clearAtLaunch(d.udid, cfg.bundleId);
  await d.simctl.terminate();
  await d.simctl.launch();
  let first = await waitAppUp(d);
  let signedIn: "already" | "fresh" | "switched" = "already";
  if (first === "tabs") {
    const name = await profileName(d, opts.allNames);
    if (name !== who.displayName) {
      log(`[fleet ${d.account}] signed in as ${name ?? "an unknown account"}: signing out`);
      await signOutFromProfile(d);
      first = "login";
      signedIn = "switched";
    }
  } else {
    signedIn = "fresh";
  }
  if (first === "login") {
    await d.ui.signIn(who.email, password);
    const name = await profileName(d, opts.allNames);
    if (name !== who.displayName) throw new EnvError(`${d.account}'s simulator shows ${name ?? "no known name"} on Profile after signing in as ${who.email}`);
  }
  await d.ui.tab("Home");
  return { booted, jsLocationWas, signedIn };
}
