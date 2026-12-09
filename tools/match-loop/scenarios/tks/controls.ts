/**
 * The negative controls' precondition (plan 7.5; REVIEW-H-r1 M4, REVIEW-H-r3
 * MJ4). A control runs a scenario against a scratch backend (or build) that
 * breaks one rule on purpose; `negativeControlVerdict` (lib/results.ts)
 * passes it only when the `env:` oracle naming the breaking setting PASSED
 * and the first red is the control's named oracle.
 *
 * How the setting is read back: a scratch backend made for a control
 * defines `public.tks_negative_control()` returning the control's `env:` id
 * (for example `env:reweigh-keeps-readies`); the normal stacks do not define
 * it. Read as postgres. On a normal run the oracle is recorded `info`
 * (not armed), so it neither passes nor fails a gate run; under a control it
 * is a hard `pass` when the stack names this scenario's setting, and a hard
 * FAIL when it names another (the wrong scratch stack). The function's
 * contract is a request to BE-A through the orchestrator (SLICE-H section 8).
 */
import type { ScenarioCtx } from "../context";
import type { TksStub } from "./stubs";
import { queryJson } from "../../lib/psql";
import { negativeControlVerdict, type ScenarioResult } from "../../lib/results";
import { TKS_STUBS } from "./stubs";

/** The control the stack is armed for (`public.tks_negative_control()`), or null on a normal stack. */
export async function armedControl(): Promise<string | null> {
  // Two reads: a call to a function that does not exist fails at parse time, whatever the CASE.
  const exists = (await queryJson<{ ok: boolean }>(`select to_regprocedure('public.tks_negative_control()') is not null as ok`))[0]?.ok ?? false;
  if (!exists) return null;
  return (await queryJson<{ armed: string | null }>(`select public.tks_negative_control() as armed`))[0]?.armed ?? null;
}

/** Record the stub's `settingActive` oracle (call it first, before any oracle the broken rule could turn red). */
export async function recordControlSetting(ctx: ScenarioCtx, stub: Pick<TksStub, "id" | "control">): Promise<void> {
  if (!stub.control) return;
  const armed = await armedControl();
  if (armed === null) {
    ctx.info(stub.control.settingActive, "the control's breaking setting (not armed: a normal run)", null);
    return;
  }
  ctx.eq(stub.control.settingActive, stub.control.settingActive, armed, "public.tks_negative_control() on this stack");
}

/** One scenario's control verdict (the stub's named oracles; the armed control must be the scenario's). */
export function controlOutcome(r: ScenarioResult, armed: string | null): { id: string; armed: string | null; passed: boolean; why: string } {
  const base = r.id.split("@")[0];
  const control = TKS_STUBS.find((s) => s.id === base)?.control;
  if (!control) return { id: r.id, armed, passed: false, why: "this scenario has no negative control" };
  if (armed !== control.settingActive) return { id: r.id, armed, passed: false, why: `the armed control is ${armed}, not ${control.settingActive}` };
  const v = negativeControlVerdict(r, control);
  return { id: r.id, armed, passed: v.passed, why: v.why };
}
