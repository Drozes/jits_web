import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { FREE_AGENT_OPTION, type WizardValues } from "@/components/profile-setup/types";
import { selectedFromInviter } from "@/components/profile-setup/gym-picker";
import type { InviterGymChoiceValue } from "@/components/profile-setup/inviter-gym-choice";
import { joinInviterAt } from "./gym-copy";
import { INVITER_GYM_WAIT_MS, type useInviteHomeGym } from "./use-invite-home-gym";
import type { SetupSubmitOutcome } from "./use-setup-submit";

/** Said when a gym choice appears while Save waited for it (screen readers only). */
export const gymChoiceArrivedAnnouncement = (joinLabel: string) =>
  `Not saved yet. Your Home Gym is set to ${joinLabel}. You can pick Free agent instead, then tap Get Started.`;

interface Options {
  home: ReturnType<typeof useInviteHomeGym>;
  gymChoice: InviterGymChoiceValue;
  submit: (values: WizardValues) => Promise<SetupSubmitOutcome>;
}

/**
 * Invite setup's Save (spec 5.2, jits-6mk1.4). Saves the chosen gym (the
 * inviter's or free agent) through the one `set_my_home_gym` in `submit`.
 * Tapped while the inviter's gym lookup is still in flight, it waits up to
 * `INVITER_GYM_WAIT_MS` with the button busy (`waiting`). A gym that
 * arrives in that wait is shown, announced, and nothing is saved, so nobody
 * joins a gym they never saw; no answer saves today's free agent. A double
 * tap counts once.
 */
export function useInviteSave({ home, gymChoice, submit }: Options) {
  const [waiting, setWaiting] = React.useState(false);
  const saving = React.useRef(false);
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);

  const save = async (values: WizardValues) => {
    if (saving.current) return;
    saving.current = true;
    try {
      let inviter = home.inviter;
      if (home.status !== "done") {
        setWaiting(true);
        const settled = await home.settle(INVITER_GYM_WAIT_MS);
        if (mounted.current) setWaiting(false);
        if (settled.inviter) {
          const label = joinInviterAt(settled.inviter.inviter_first_name, settled.inviter.gym.name);
          AccessibilityInfo.announceForAccessibility(gymChoiceArrivedAnnouncement(label));
          return;
        }
        inviter = null;
      }
      const join = !!inviter && gymChoice === "inviter";
      await submit({
        ...values,
        gymId: join ? inviter!.gym.id : FREE_AGENT_OPTION,
        gym: join ? selectedFromInviter(inviter!) : null,
      });
    } finally {
      saving.current = false;
    }
  };

  return { save, waiting };
}
