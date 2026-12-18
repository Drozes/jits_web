/**
 * The signup routing table (specs/signup-gk 6.2): one test per row, both flag
 * states. Flag off must reproduce every current route exactly.
 *
 * Source: apps/mobile/lib/onboarding/routes.ts, lib/invites/launch-route.ts
 */
import { claimSetupRoute, inviteLaunchRoute } from "@/lib/invites/launch-route";
import { makePendingInvite } from "@/lib/invites/pending-invite";
import {
  ONBOARDING_STEP_HREF,
  launchNeedsSignupFlow,
  launchRoute,
  legacySignupRoute,
  registerHref,
} from "@/lib/onboarding/routes";

const invite = makePendingInvite({ code: "K7Q4M2" }, "code");

describe("launchRoute (table 6.2)", () => {
  it.each`
    row                                          | signedIn | status       | pending   | legacy             | gk
    ${"signed out, no invite"}                   | ${false} | ${null}      | ${null}   | ${"/login"}        | ${"/onboarding/welcome"}
    ${"signed out, pending invite"}              | ${false} | ${null}      | ${invite} | ${"/signup"}       | ${"/onboarding/welcome"}
    ${"signed in, athlete missing, no invite"}   | ${true}  | ${null}      | ${null}   | ${"/profile-setup"} | ${"/onboarding"}
    ${"signed in, pending, no invite"}           | ${true}  | ${"pending"} | ${null}   | ${"/profile-setup"} | ${"/onboarding"}
    ${"signed in, athlete missing, invite"}      | ${true}  | ${null}      | ${invite} | ${"/invite-setup"} | ${"/onboarding"}
    ${"signed in, pending, pending invite"}      | ${true}  | ${"pending"} | ${invite} | ${"/invite-setup"} | ${"/onboarding"}
    ${"signed in, active, pending invite"}       | ${true}  | ${"active"}  | ${invite} | ${"/invite/claim"} | ${"/invite/claim"}
    ${"signed in, active"}                       | ${true}  | ${"active"}  | ${null}   | ${"/(app)/(home)"} | ${"/(app)/(home)"}
  `("$row", ({ signedIn, status, pending, legacy, gk }) => {
    expect(launchRoute({ flow: "legacy", pending, signedIn, athleteStatus: status })).toBe(legacy);
    expect(launchRoute({ flow: "gk", pending, signedIn, athleteStatus: status })).toBe(gk);
  });

  it("Login Register", () => {
    expect(registerHref("legacy")).toBe("/signup");
    expect(registerHref("gk")).toBe("/onboarding/welcome");
  });

  it("legacySignupRoute is the flag-off column", () => {
    expect(legacySignupRoute({ pending: null, signedIn: false, athleteStatus: null })).toBe("/login");
    expect(legacySignupRoute({ pending: invite, signedIn: true, athleteStatus: "pending" })).toBe("/invite-setup");
  });

  it("only signed-out or pending launches need the flag", () => {
    expect(launchNeedsSignupFlow({ signedIn: false, athleteStatus: null })).toBe(true);
    expect(launchNeedsSignupFlow({ signedIn: true, athleteStatus: null })).toBe(true);
    expect(launchNeedsSignupFlow({ signedIn: true, athleteStatus: "pending" })).toBe(true);
    expect(launchNeedsSignupFlow({ signedIn: true, athleteStatus: "active" })).toBe(false);
  });

  it("every resolved step has a route", () => {
    expect(ONBOARDING_STEP_HREF).toEqual({
      welcome: "/onboarding/welcome",
      agreement: "/onboarding/agreement",
      about: "/onboarding/about",
      game: "/onboarding/game",
      train: "/onboarding/train",
      done: "/onboarding/done",
      home: "/(app)/(home)",
      "invite-claim": "/invite/claim",
    });
  });
});

describe("inviteLaunchRoute flow input", () => {
  it("omitted flow is today's legacy routes", () => {
    expect(inviteLaunchRoute({ pending: invite, signedIn: false, athleteStatus: null })).toBe("/signup");
    expect(inviteLaunchRoute({ pending: invite, signedIn: true, athleteStatus: "pending" })).toBe("/invite-setup");
  });

  it("gk swaps the two signup rows and keeps the claim", () => {
    expect(inviteLaunchRoute({ pending: invite, signedIn: false, athleteStatus: null, flow: "gk" })).toBe(
      "/onboarding/welcome",
    );
    expect(inviteLaunchRoute({ pending: invite, signedIn: true, athleteStatus: "pending", flow: "gk" })).toBe(
      "/onboarding",
    );
    expect(inviteLaunchRoute({ pending: invite, signedIn: true, athleteStatus: "active", flow: "gk" })).toBe(
      "/invite/claim",
    );
    expect(inviteLaunchRoute({ pending: null, signedIn: false, athleteStatus: null, flow: "gk" })).toBeNull();
  });
});

describe("claimSetupRoute (the claim runner's not-active step, PM4)", () => {
  it.each`
    signedIn | flow        | href
    ${true}  | ${null}     | ${"/invite-setup"}
    ${false} | ${null}     | ${"/invite-setup"}
    ${true}  | ${"legacy"} | ${"/invite-setup"}
    ${false} | ${"legacy"} | ${"/invite-setup"}
    ${true}  | ${"gk"}     | ${"/onboarding"}
    ${false} | ${"gk"}     | ${"/onboarding/welcome"}
  `("signedIn $signedIn, flow $flow -> $href", ({ signedIn, flow, href }) => {
    expect(claimSetupRoute({ signedIn, flow })).toBe(href);
  });
});
