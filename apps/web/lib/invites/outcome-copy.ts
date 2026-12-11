import {
  CLAIM_UNKNOWN_COPY,
  DOB_REQUIRED_COPY,
  DOB_REQUIRED_TITLE,
  MIN_AGE,
  UNDERAGE_COPY,
} from "@jits/shared/utils";
import { inviterFirstName } from "./format";
import type { AcceptJoinResult, ClaimResult, InviterCard } from "./types";

/**
 * What the landing page shows after a claim or join accept on web. Copy is
 * verbatim from contract section 7. Web always books (no location), so a
 * successful claim is "booked" with the match starting in the app.
 */
export type InviteOutcome =
  | { kind: "booked"; title: string; body: string; note: string | null }
  /** The match already exists (already claimed or started): it lives in the app. */
  | { kind: "ready"; title: string; body: string }
  | { kind: "friends"; title: string; body: string }
  | { kind: "error"; title: string; body: string }
  /** Transient failure (network, server): the accept can be tried again. */
  | { kind: "retry"; title: string; body: string }
  /**
   * `dob_required`: an older account has no date of birth. The landing page
   * asks for it inline, saves it and retries the same claim. `error` is the
   * inline message after a failed save or an invalid date.
   */
  | { kind: "dob"; title: string; body: string; error: string | null }
  | { kind: "setup" };

export const DOB_OUTCOME: InviteOutcome = {
  kind: "dob",
  title: DOB_REQUIRED_TITLE,
  body: DOB_REQUIRED_COPY,
  error: null,
};

export const UNDERAGE_OUTCOME: InviteOutcome = { kind: "error", title: `${MIN_AGE} and over`, body: UNDERAGE_COPY };

export const TRY_AGAIN_OUTCOME: InviteOutcome = {
  kind: "retry",
  title: "Something went wrong",
  body: "We couldn't reach ELO RATED. Check your connection and try again.",
};

/** Locked web app: setup happens in the app, never on /eua. */
export const APP_SETUP_OUTCOME: InviteOutcome = {
  kind: "error",
  title: "Finish in the app",
  body: "Finish setting up your profile in the ELO RATED app, then open this invite there.",
};

/** Locked web app: a signed-out accept is finished in the app, never on /login. */
export const APP_SIGN_IN_OUTCOME: InviteOutcome = {
  kind: "error",
  title: "Accept in the app",
  body: "You're signed out. Open this invite in the ELO RATED app to accept.",
};

const BOOKED_BODY = "You're booked. The match starts when you're both on the mat.";

function name(inviter: InviterCard | null | undefined): string {
  return inviterFirstName(inviter);
}

/** The name when it opens a sentence (capitalised fallback). */
function nameAtStart(inviter: InviterCard | null | undefined): string {
  return inviterFirstName(inviter, { sentenceStart: true });
}

export function claimOutcome(result: ClaimResult): InviteOutcome {
  if (result.ok) {
    const who = name(result.inviter);
    if (result.match_id) {
      return { kind: "ready", title: "Match ready", body: `Your match with ${who} is ready in the app.` };
    }
    let note: string | null = null;
    if (result.start_blocked_reason === "inviter_busy") {
      note = `${nameAtStart(result.inviter)} is mid-match. We'll hold your spot.`;
    } else if (result.start_blocked_reason === "claimer_busy") {
      note = `Finish your current match first. Your booking with ${who} is saved.`;
    }
    return { kind: "booked", title: "Challenge accepted", body: BOOKED_BODY, note };
  }

  const who = name(result.inviter);
  switch (result.code) {
    case "claimer_not_active":
      return { kind: "setup" };
    case "expired":
      return { kind: "error", title: "Challenge expired", body: `This challenge expired. Ask ${who} for a new one.` };
    case "used":
      return { kind: "error", title: "Already taken", body: "Someone already accepted this challenge." };
    case "revoked":
      return { kind: "error", title: "Challenge withdrawn", body: `${nameAtStart(result.inviter)} withdrew this challenge.` };
    case "self":
      return { kind: "error", title: "Your challenge", body: "This is your own challenge. Send it to a training partner." };
    case "underage":
      return UNDERAGE_OUTCOME;
    case "dob_required":
      return DOB_OUTCOME;
    case "inviter_unavailable":
      return { kind: "error", title: "Not available", body: `${nameAtStart(result.inviter)} can't take matches right now.` };
    case "inviter_weekly_cap":
      // Contract 7 copy. The backend makes the friendship before returning
      // this code (jr_be 20261001300000, jits-b3js.17), so "now friends" holds.
      return {
        kind: "error",
        title: "Weekly limit reached",
        body: `${nameAtStart(result.inviter)} has played this week's invite matches. You're now friends, so challenge them from the Arena.`,
      };
    case "accuracy_too_low":
      return {
        kind: "error",
        title: "Location",
        body: "We couldn't pin your location. Move near a window or turn on Wi-Fi, then try again.",
      };
    case "throttled":
    case "invalid":
      return {
        kind: "error",
        title: "Link not valid",
        body: "This invite link isn't valid. Ask your training partner to send it again.",
      };
    default:
      // A code this build does not know (a newer server): generic and
      // retryable, never the underage or invalid-link copy.
      return { kind: "retry", title: "Something went wrong", body: CLAIM_UNKNOWN_COPY };
  }
}

export function joinOutcome(result: AcceptJoinResult, fallbackName: string | null): InviteOutcome {
  if (result.ok) {
    const who = name(result.inviter);
    const already = result.result === "already_friends";
    return {
      kind: "friends",
      title: already ? "Already friends" : "You're friends",
      body: `You and ${who} are ${already ? "already" : "now"} friends on ELO RATED. You'll see when they're on the mat.`,
    };
  }
  const who = fallbackName || "your training partner";
  switch (result.code) {
    case "claimer_not_active":
      return { kind: "setup" };
    case "self":
      return { kind: "error", title: "Your invite", body: "This is your own invite link." };
    case "revoked":
      return { kind: "error", title: "Link turned off", body: `This invite link was turned off. Ask ${who} for a new one.` };
    case "invalid":
      return {
        kind: "error",
        title: "Link not valid",
        body: "This invite link isn't valid. Ask your training partner to send it again.",
      };
    default:
      return { kind: "retry", title: "Something went wrong", body: CLAIM_UNKNOWN_COPY };
  }
}
