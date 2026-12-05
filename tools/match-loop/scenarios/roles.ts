/**
 * Role rotation (plan 7.5, stage 1) and the three-simulator cast (stage 2).
 *
 * A timekeeper-mode match has three actors: the challenger, the challenged
 * athlete and the timekeeper. `--sim-role <role>` puts the one simulator
 * (always Demo Blue, LOOP.md step 3) in that role and lets bots play the
 * other two; `--sim-role all` runs each scenario once per role it has UI
 * for. `--three-sims` makes all three actors real UIs, one simulator each
 * (`local.config.json` `sims`), with a fixed cast: Blue challenges, Green is
 * challenged, Red timekeeps (Red's iPhone Air keeps camera and microphone
 * granted, the spike's timekeeper phone).
 *
 * Pure: the runner and the scenarios read the cast, never re-derive it.
 */
import { HarnessError } from "../lib/util";

export const SIM_ROLES = ["challenger", "challenged", "timekeeper"] as const;
export type SimRole = (typeof SIM_ROLES)[number];

/** The three seeded accounts the casts use (Demo Gold stays a spare timekeeper bot). */
export type CastAccount = "blue" | "red" | "green";

export interface CastMember {
  account: CastAccount;
  /** True: a simulator plays this role; false: a bot does. */
  ui: boolean;
}

export type Cast = Readonly<Record<SimRole, CastMember>>;

/** What a run was asked for: one simulator in one role, or three simulators. */
export type CastMode = { kind: "single"; role: SimRole } | { kind: "three" };

/** All three actors are real UIs, one simulator per account. */
export const THREE_SIM_CAST: Cast = {
  challenger: { account: "blue", ui: true },
  challenged: { account: "green", ui: true },
  timekeeper: { account: "red", ui: true },
};

/**
 * One simulator (Blue) plays `role`; Red and Green are the bots, Red always
 * the other athlete when Blue is one (as the shipped scenarios cast it),
 * and Green the timekeeper; when Blue timekeeps, Red challenges Green.
 */
export function singleSimCast(role: SimRole): Cast {
  switch (role) {
    case "challenger":
      return { challenger: { account: "blue", ui: true }, challenged: { account: "red", ui: false }, timekeeper: { account: "green", ui: false } };
    case "challenged":
      return { challenger: { account: "red", ui: false }, challenged: { account: "blue", ui: true }, timekeeper: { account: "green", ui: false } };
    case "timekeeper":
      return { challenger: { account: "red", ui: false }, challenged: { account: "green", ui: false }, timekeeper: { account: "blue", ui: true } };
  }
}

export function castFor(mode: CastMode): Cast {
  return mode.kind === "three" ? THREE_SIM_CAST : singleSimCast(mode.role);
}

/** The role an account plays in a cast. */
export function roleOf(cast: Cast, account: CastAccount): SimRole {
  const r = SIM_ROLES.find((x) => cast[x].account === account);
  if (!r) throw new HarnessError(`${account} has no role in this cast`);
  return r;
}

/** The accounts a cast plays through a simulator, in role order. */
export function uiAccounts(cast: Cast): CastAccount[] {
  return SIM_ROLES.filter((r) => cast[r].ui).map((r) => cast[r].account);
}

/** `--sim-role` value: one role, or `all` (each role the scenario has UI for). */
export function parseSimRole(v: string): SimRole | "all" {
  if (v === "all" || (SIM_ROLES as readonly string[]).includes(v)) return v as SimRole | "all";
  throw new HarnessError(`bad --sim-role ${v} (challenger | challenged | timekeeper | all)`);
}

/**
 * The runs one scenario gets (pure, for tests): with `--three-sims` one run
 * when it supports three simulators; with `--sim-role` one run per asked
 * role it has UI for (none when it has no such role); with neither, null
 * (a run with no cast: the legacy scenarios, which decide their own cast
 * with Blue an athlete, and the bots-only TS-00 and TS-16) or none for a
 * scenario that needs a cast (it has roles or runs on three simulators).
 */
export function castRunsFor(
  scenario: { simRoles?: readonly SimRole[]; threeSims?: boolean },
  ask: { simRole: SimRole | "all" | null; threeSims: boolean },
): CastMode[] | null {
  const roles = scenario.simRoles ?? [];
  if (ask.threeSims) return scenario.threeSims ? [{ kind: "three" }] : [];
  if (ask.simRole === null) return roles.length > 0 || scenario.threeSims ? [] : null;
  // A bots-only scenario (TS-00, TS-16) runs once with no cast under --sim-role all, so
  // one gate command covers the whole TS set per role (REVIEW-H-r1 M3).
  if (ask.simRole === "all" && scenario.simRoles && roles.length === 0 && !scenario.threeSims) return null;
  const wanted = ask.simRole === "all" ? roles : roles.filter((r) => r === ask.simRole);
  return wanted.map((role) => ({ kind: "single", role }));
}

/** The folder tag of one cast run (`TS-01@timekeeper`, `TS-01@three`). */
export function castTag(id: string, mode: CastMode | null): string {
  if (!mode) return id;
  return `${id}@${mode.kind === "three" ? "three" : mode.role}`;
}
