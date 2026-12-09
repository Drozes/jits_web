/**
 * The confirm step's words from the copy deck (timekeeper mode spec 2.3 item
 * 2, A25; COPY-DECK Current flow A4, Rounds 4, 6 and 7), taken from
 * `timekeeper-copy.ts` (the one module of timekeeper-mode strings, M-R4) and
 * shaped for the step.
 *
 *  - Both modes: the confirm step shows the winner, how it ended (TK-R6) and
 *    the match length (TK-R7) and no rating; its helper is TK-R8. The result
 *    plate's shipped words (A4) are `SHIPPED_COPY`'s; the timekeeper's done
 *    screen shows the same plate.
 *  - Timekeeper mode (the athlete verdict's dispute): a dispute that met a
 *    newer result says TKS-N48 (PM-TKS-88; the retired TK-RC4 asked the
 *    athlete to confirm, which D-8 removed). The confirm step's timekeeper
 *    header (TK-R5, TK-R5b, TK-RC1, TK-RC2) left in the F-final cleanup (D-11).
 *  - Timekeeper mode, PM29 (COPY-DECK Round 9): a press that failed for a
 *    reason the screen cannot show (a network error, an unknown refusal, no
 *    reply within `SEND_CEILING_MS`) adds `checkConnection` under its shipped
 *    title. The result step's `useRecordResult` and the dispute form's
 *    `useDisputeSubmit` read that line here too; the other shared hooks
 *    (the face-off's and the live step's) read it through `press-copy.ts`.
 *
 * Pure. The step itself keeps the two-athlete header it always had.
 *
 * An adapter over `timekeeper-copy.ts`, not a copy module of its own: every
 * string here is a deck id or a `SHIPPED_COPY` entry from that module.
 * Because the shared files above import this file and not
 * `timekeeper-copy.ts`, the import-based M-R4 surface rule does not see them
 * (importing it would make their two-athlete arms, which keep the shipped
 * DomainError message, a timekeeper-mode surface);
 * `shared-step-message-guard.test.ts` guards the confirm step, its hook,
 * `useRecordResult`, the dispute form and `useDisputeSubmit`.
 */
import { SHIPPED_COPY, TIMEKEEPER_COPY, type TimekeeperToast } from "./timekeeper-copy";

export const CONFIRM_COPY = {
  howItEnded: TIMEKEEPER_COPY["TK-R6"],
  matchLength: TIMEKEEPER_COPY["TK-R7"],
  helper: TIMEKEEPER_COPY["TK-R8"],
  /** The toast when a timekeeper-mode dispute met a result the timekeeper had since edited (TKS-N48). */
  resultChanged: { title: TIMEKEEPER_COPY["TKS-N48"].title, description: TIMEKEEPER_COPY["TKS-N48"].body } as TimekeeperToast,
  /** The toast title when a confirm failed, both modes (the two-athlete toast adds the error's message). */
  couldNotConfirm: SHIPPED_COPY.couldNotConfirm,
  /** PM29: the description under a timekeeper-mode press's failure title (the two-athlete toasts keep the error's message). */
  checkConnection: SHIPPED_COPY.checkConnection,
  /** The recorded-result plate (A4), both modes. */
  plate: {
    winner: SHIPPED_COPY.winner,
    result: SHIPPED_COPY.result,
    draw: SHIPPED_COPY.draw,
    won: SHIPPED_COPY.won,
    resultIn: SHIPPED_COPY.resultIn,
    drawValue: SHIPPED_COPY.drawValue,
    noValue: SHIPPED_COPY.noValue,
    noClock: SHIPPED_COPY.noClock,
  },
} as const;
