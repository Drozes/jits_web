/**
 * The wizard's only backward step beyond the initial correction (timekeeper
 * mode spec 6.2, A5; ARCHITECTURE 2.2; CONTRACT.md part 2 section 5.2). Step
 * order is time order (`MATCH_STEPS`), and the wizard never moves to an
 * earlier step except:
 *  - the initial correction of the two-athlete flow (jits-bmei): on the
 *    first snapshot only, an athlete who has not confirmed goes from
 *    `summary` back to `confirm`. It lives in `planReconcile`
 *    (`reconcile.ts`), keyed on its `initial` flag, and is NOT part of this
 *    rule;
 *  - and, in timekeeper mode, for an athlete, `weight` or `ready` back to
 *    `crew` when the snapshot in hand shows the match pending with no seated
 *    timekeeper: a pre-start drop-out returned the athletes to the picker
 *    (A5).
 * The shipped A8 move (`summary` back to `confirm` after a result edit) is
 * gone with the athletes' confirm (D-8). Nothing else ever moves back, and
 * nothing in the two-athlete flow moves back through this rule. Pure, so the
 * match-loop harness can import it.
 */
import type { MatchStep } from "./step-router";
import type { MatchSnapshot, ReconcileRoles } from "./reconcile";

export function isAllowedBackward(
  from: MatchStep,
  to: MatchStep,
  snapshot: MatchSnapshot,
  roles: ReconcileRoles,
): boolean {
  if (roles.mode !== "timekeeper" || roles.viewer === "timekeeper" || !roles.me) return false;
  if ((from === "weight" || from === "ready") && to === "crew") {
    return snapshot.status === "pending" && !snapshot.timekeeperId;
  }
  return false;
}
