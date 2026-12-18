/**
 * The reset password screen's exits (S8 review S2, S3): Home on an emptied
 * stack; Send a new link back to the existing (auth) stack, else a fresh
 * Forgot password on an emptied stack. The real-router proof is
 * __tests__/app/reset-password-router.test.tsx.
 *
 * Source: apps/mobile/lib/auth/reset-exit.ts
 */
import { hasRouteNamed, leaveResetForHome, leaveResetForNewLink } from "@/lib/auth/reset-exit";

function fakeRouter(canDismiss: boolean) {
  const calls: string[] = [];
  return {
    calls,
    router: {
      canDismiss: () => canDismiss,
      dismissAll: () => calls.push("dismissAll"),
      dismissTo: (h: string) => calls.push(`dismissTo ${h}`),
      replace: (h: string) => calls.push(`replace ${h}`),
    },
  };
}

const tree = (...names: string[]) => ({
  routes: [{ name: "__root", state: { routes: [{ name: "(app)", state: { routes: names.map((name) => ({ name })) } }] } }],
});

describe("hasRouteNamed", () => {
  it("finds a route at any depth", () => {
    expect(hasRouteNamed(tree("forgot-password"), "forgot-password")).toBe(true);
    expect(hasRouteNamed(tree("home"), "forgot-password")).toBe(false);
    expect(hasRouteNamed(undefined, "x")).toBe(false);
  });
});

describe("leaveResetForHome", () => {
  it("empties the stack, then hands off to the launch router", () => {
    const f = fakeRouter(true);
    leaveResetForHome(f.router);
    expect(f.calls).toEqual(["dismissAll", "replace /"]);
  });

  it("only replaces when there is nothing beneath", () => {
    const f = fakeRouter(false);
    leaveResetForHome(f.router);
    expect(f.calls).toEqual(["replace /"]);
  });
});

describe("leaveResetForNewLink", () => {
  it.each([["(auth)"], ["forgot-password"]])("pops to the history when %s is in it", (name) => {
    const f = fakeRouter(true);
    leaveResetForNewLink(f.router, tree(name));
    expect(f.calls).toEqual(["dismissTo /forgot-password"]);
  });

  it("otherwise empties the stack and opens a fresh Forgot password", () => {
    const f = fakeRouter(true);
    leaveResetForNewLink(f.router, tree("(tabs)"));
    expect(f.calls).toEqual(["dismissAll", "replace /forgot-password"]);
  });
});
