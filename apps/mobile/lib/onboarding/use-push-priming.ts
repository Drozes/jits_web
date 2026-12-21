import * as React from "react";
import { useRouter } from "expo-router";
import { track } from "@/lib/analytics";
import { releasePushDeferral } from "@/lib/invites/pending-invite";
import { ONBOARDING_STEP_HREF } from "./routes";
import { clearJustActivated } from "./session";
import { settleWithin } from "./settle-within";

export type PushPrimingChoice = "turn_on" | "not_now";

/**
 * You're in's two choices (specs/signup-gk PM10, section 5 row D). "Turn on
 * notifications" releases the push hold (set at Agreement, re-armed by Finish)
 * (`releasePushDeferral`), and `PushRegistrationBootstrap` then shows the OS
 * prompt (its result stays `push_permission_result`). "Not now" keeps the
 * hold: the bootstrap asks after the first match exit, or once the hold's
 * 4-day cap passes. Either way the screen is left for good (the "just
 * activated" mark is cleared) to Home, or to `/invite/claim` when an invite
 * is pending. One choice per screen: a second tap does nothing.
 */
export function usePushPriming(hasInvite: boolean) {
  const router = useRouter();
  const chosen = React.useRef(false);
  const [busy, setBusy] = React.useState(false);

  const choose = React.useCallback(
    async (choice: PushPrimingChoice) => {
      if (chosen.current) return;
      chosen.current = true;
      track("push_priming_choice", { choice });
      if (choice === "turn_on") {
        setBusy(true);
        // A storage failure or a hung AsyncStorage must not strand the
        // athlete here (back is off on this screen): go on after the budget.
        await settleWithin(releasePushDeferral());
      }
      clearJustActivated();
      router.replace(ONBOARDING_STEP_HREF[hasInvite ? "invite-claim" : "home"] as never);
    },
    [hasInvite, router],
  );

  return {
    busy,
    turnOn: React.useCallback(() => void choose("turn_on"), [choose]),
    notNow: React.useCallback(() => void choose("not_now"), [choose]),
  };
}
