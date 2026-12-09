/**
 * The "Timekeeper mode, simplified" scenario set (plan 7.5, TS-00 to TS-32
 * and TS-T1), tier `tks`, which replaces T0 to T18 once the slices and the
 * backend land. STUBS ONLY in this phase: each carries its id, what it
 * covers (the plan's table), the slices and migrations it needs (read from
 * the build, `needs.ts`), the roles it has UI for (`--sim-role`), whether
 * the three-simulator gate runs it (plan 7.9 item 5: TS-01, TS-06, TS-11,
 * TS-12, TS-14) and its negative control where the plan names one. A stub
 * never runs: the runner records it `pending` (a failure with
 * `--no-pending` and on any build with the timekeeper capability, so a gate
 * can never read green over a stub). The full plan for each (bots, oracles,
 * negative controls) is in `tks-handoff/SLICE-H.md`.
 */
import type { Scenario } from "../context";
import { HarnessError } from "../../lib/util";
import { TKS_STUBS } from "./stubs";
import ts00 from "./ts00-bot-protocol";
import ts01, { queuedHappyPath } from "./ts01-happy-path";
import ts05 from "./ts05-seat-failure";
import ts06 from "./ts06-own-weight-edit";
import ts07 from "./ts07-swap";
import ts09 from "./ts09-seat-states";
import ts10 from "./ts10-away-after-start";
import ts11 from "./ts11-pause";
import ts12 from "./ts12-flag-timekeeper-mode";
import ts13 from "./ts13-second-flag";
import ts14 from "./ts14-result";
import ts15 from "./ts15-edit-window";
import ts16 from "./ts16-races";
import ts18 from "./ts18-capability-mix-flag-on";
import ts19 from "./ts19-own-weight-happy";
import ts20 from "./ts20-own-weight-d12";
import ts21 from "./ts21-own-weight-flag";
import ts22 from "./ts22-capability-mix";
import ts24 from "./ts24-edit-cap";
import ts25 from "./ts25-unanswered-flag";
import ts26 from "./ts26-flag-soft-limit";
import ts27 from "./ts27-camera-denied";
import ts28 from "./ts28-countdown-length";
import ts29 from "./ts29-timekeeper-to-athlete";
import ts30 from "./ts30-off-memory";
import ts31 from "./ts31-filming-setup";
import ts32 from "./ts32-reask";

export { TKS_STUBS, type TksStub } from "./stubs";

/** The TS scenarios written so far (a written one replaces its stub). */
const WRITTEN: Record<string, Scenario> = {
  "TS-00": ts00,
  "TS-01": ts01,
  "TS-02": queuedHappyPath("TS-02", { first: "decline" }),
  "TS-03": queuedHappyPath("TS-03", { first: "lapse" }),
  "TS-05": ts05,
  "TS-06": ts06,
  "TS-07": ts07,
  "TS-09": ts09,
  "TS-10": ts10,
  "TS-11": ts11,
  "TS-12": ts12,
  "TS-13": ts13,
  "TS-14": ts14,
  "TS-15": ts15,
  "TS-16": ts16,
  "TS-18": ts18,
  "TS-19": ts19, "TS-20": ts20, "TS-21": ts21, "TS-22": ts22, "TS-24": ts24, "TS-25": ts25, "TS-26": ts26, "TS-27": ts27, "TS-28": ts28, "TS-29": ts29, "TS-30": ts30, "TS-31": ts31, "TS-32": ts32 };

export const TKS_SCENARIOS: Scenario[] = TKS_STUBS.map((s): Scenario => WRITTEN[s.id] ?? {
  id: s.id,
  tier: "tks",
  title: `${s.covers} [stub]`,
  needs: s.needs,
  simRoles: s.simRoles,
  threeSims: s.threeSims ?? false,
  stub: true,
  negativeControl: s.negativeControl,
  async run() {
    throw new HarnessError(`${s.id} is a stub: it is written once its slices and migrations land`);
  },
});
