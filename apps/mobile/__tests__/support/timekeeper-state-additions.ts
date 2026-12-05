import type { TimekeeperMatchStateFull } from "@jits/shared/api/timekeeper";

/**
 * The keys timekeeper mode, simplified added to the state, with the values
 * a timekeeper-mode match reads before anything happened (no flag, no queue,
 * no seat details, no countdown). A test fixture that builds the shipped
 * shape by hand spreads this first, so it stays a `TimekeeperMatchState`
 * (every key Part 1 3.1 always sends is required, REVIEW-FOUNDATION-r1 m6).
 * Foundation-owned.
 */
export const TK_STATE_ADDITIONS: Pick<
  TimekeeperMatchStateFull,
  | "mode"
  | "viewerRole"
  | "status"
  | "serverNow"
  | "readAt"
  | "weightUpdates"
  | "flag"
  | "queue"
  | "seat"
  | "standby"
  | "swapAvailable"
  | "find"
  | "disputeClosesAt"
  | "countdownSeconds"
> = {
  mode: "timekeeper",
  viewerRole: null,
  status: "pending",
  serverNow: null,
  readAt: 0,
  weightUpdates: [],
  flag: {
    status: "none",
    outcome: null,
    flaggerId: null,
    subjectId: null,
    openedAt: null,
    answerBy: null,
    answeredAt: null,
    answer: null,
    decideBy: null,
    before: null,
    after: null,
    myFlagUsed: false,
    cancelAllowed: true,
  },
  queue: null,
  seat: null,
  standby: null,
  swapAvailable: null,
  find: null,
  disputeClosesAt: null,
  countdownSeconds: null,
};
