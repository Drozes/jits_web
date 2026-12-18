/**
 * The recovery holds behind `recoveryInProgress` (S8 review follow-up): a
 * token per focused reset screen, so one screen's release never clears
 * another's hold.
 *
 * Source: apps/mobile/lib/auth/recovery-holds.ts
 */
import { createRecoveryHolds } from "@/lib/auth/recovery-holds";

function setup() {
  const changes: boolean[] = [];
  const holds = createRecoveryHolds((on) => changes.push(on));
  return { holds, changes, last: () => changes[changes.length - 1] };
}

describe("createRecoveryHolds", () => {
  it("is on while any hold is out", () => {
    const { holds, last } = setup();
    const a = holds.hold();
    const b = holds.hold();
    expect(last()).toBe(true);
    a();
    expect(last()).toBe(true);
    b();
    expect(last()).toBe(false);
  });

  it("releases a hold once: a second release does not drop another holder", () => {
    const { holds, changes, last } = setup();
    const a = holds.hold();
    a();
    holds.hold();
    const before = changes.length;
    a();
    expect(changes.length).toBe(before);
    expect(last()).toBe(true);
  });

  it("clear drops every hold, and a stale release after it changes nothing", () => {
    const { holds, changes, last } = setup();
    const a = holds.hold();
    holds.hold();
    holds.clear();
    expect(last()).toBe(false);
    const before = changes.length;
    a();
    holds.clear();
    expect(changes.length).toBe(before);
  });
});
