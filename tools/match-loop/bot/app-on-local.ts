/**
 * Runtime proof that the SIMULATOR APP talks to this local stack. The dotenv
 * check in config.ts is only static (a stale bundle, a dev-client URL
 * override or a hand-edited env could still point the app elsewhere), so a
 * throwaway Red bot connected to the LOCAL realtime must see Blue's app in
 * the app-wide `app:online` presence. Blue's app must be signed in and in the
 * foreground. Runs in preflight AND at the start of every scenario.
 *
 * `proveAppOnline` is the same proof for any account's simulator (the
 * three-simulator runs). The watching bot is never an account a simulator
 * plays, since a bot tracks its own presence in `app:online` and could
 * otherwise be mistaken for that simulator: the three-simulator runs pass
 * Demo Gold, which no simulator ever signs in to.
 */
import type { AthleteIds, Config } from "../config";
import { EnvError } from "../lib/util";
import { MobileOpponent, type Identity } from "./opponent";
import { Trace } from "./trace";

type SeededAccount = keyof AthleteIds;

/** The bot account that watches `account`'s app (pure, for tests): never the account itself. */
export function watcherFor(account: SeededAccount): SeededAccount {
  return account === "red" ? "green" : "red";
}

export async function proveAppOnLocalStack(cfg: Config, ids: AthleteIds, password: string, timeoutMs = 20_000): Promise<string> {
  await proveAppOnline(cfg, ids, password, "blue", timeoutMs);
  return "Blue present in local app:online";
}

export async function proveAppOnline(
  cfg: Config,
  ids: AthleteIds,
  password: string,
  account: SeededAccount,
  timeoutMs = 20_000,
  watcher: Identity | null = null,
): Promise<string> {
  const w = watcherFor(account);
  const who: Identity = watcher ?? { id: ids[w], email: cfg.emails[w], displayName: cfg.names[w], key: w };
  if (who.id === ids[account]) throw new EnvError(`the app:online watcher cannot be ${account} itself`);
  const b = new MobileOpponent(cfg, who, new Trace(null), password);
  const name = account === "blue" ? "Blue" : cfg.names[account];
  try {
    await b.signIn();
    await b.ready();
    const start = Date.now();
    while (!b.appOnline.has(ids[account])) {
      if (Date.now() - start > timeoutMs) {
        throw new EnvError(
          `${name}'s app never appeared in app:online on the LOCAL realtime: the simulator app is not talking to the local stack (or is not signed in / not in the foreground)`,
        );
      }
      await new Promise((res) => setTimeout(res, 500));
    }
    return `${cfg.names[account]} present in local app:online`;
  } finally {
    await b.close();
  }
}
