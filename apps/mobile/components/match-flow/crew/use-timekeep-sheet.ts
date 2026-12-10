import * as React from "react";
import { Alert } from "react-native";
import { useRouter } from "expo-router";
import { isUuid } from "@jits/shared/utils";
import { supabase } from "@/lib/supabase/client";
import { toast } from "@/components/ui/toast";
import {
  getLatestTimekeeperRequest,
  getMyTimekeepingMatch,
  getTimekeeperRequest,
  markTimekeeperRequestOpened,
  respondTimekeeperRequest,
  type TimekeeperRequest,
} from "@jits/shared/api/timekeeper";
import { giveAiConsent } from "@/lib/moderation/ai-consent";
import { AI_CONSENT_COPY } from "@/lib/moderation/moderation-copy";
import { legalHref } from "@/lib/legal/legal-copy";
import { arenaMatchHref } from "@/lib/arena/constants";
import { HOME_HREF } from "@/lib/deep-links/retired-routes";
import { subscribeIncomingTimekeeperRequests } from "@/lib/match-flow/use-incoming-timekeeper-requests";
import { useScreenFocused } from "@/lib/navigation/use-screen-focused";
import { NO_REPLY, useSendCeiling } from "@/lib/match-flow/send-timing";
import { SHIPPED_COPY, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { releaseCapturePrep, startCapturePrep } from "@/lib/video/capture-prep";
import { track } from "@/lib/analytics";
import { noteStateServerNow, useSecondsLeft } from "./use-seconds-left";

/** How often an open sheet re-reads its request (a missed realtime row cannot leave it up). */
export const TIMEKEEP_SHEET_POLL_MS = 4_000;

/**
 * Decline asks "Decline?" first only when it is tapped this soon after the
 * request shows (P-TKS-02 frame 2 note, BRIEF Round 1 section 3: an
 * anti-mis-tap guard for a sheet that pops up under a thumb). After it, one tap.
 */
export const DECLINE_CONFIRM_WINDOW_MS = 2_000;

/** Refusals that end the sheet with TK-T6 (Round 5: also an accept refused because the asked person turned busy). */
const CLOSED_CODES = new Set(["REQUEST_CLOSED", "NOT_REQUESTED", "TIMEKEEPER_BUSY", "ATHLETE_IN_TIMEKEEPER_MATCH"]);

// ---------------------------------------------------------------------------
// Pure rules (table-tested in timekeep-sheet-view.test.ts)
// ---------------------------------------------------------------------------

/**
 * The consent block and "Accept and film" (P-TKS-02 frame 1) show when the
 * server says the asked person's timekeeper consent version is not current,
 * or when an accept came back `consent_required` (the server's backstop).
 * Otherwise frame 2: plain Accept, no block, no must-allow line.
 */
export function sheetNeedsConsent(request: Pick<TimekeeperRequest, "consentCurrent">, refusedForConsent: boolean): boolean {
  return refusedForConsent || !request.consentCurrent;
}

/**
 * Frame 1 or frame 2 for the sheet on screen, decided once (PM-TKS-91 m-11:
 * nothing mounts or unmounts above Accept). `atOpen` is `sheetNeedsConsent`
 * of the read that first showed the request; a later read never changes it,
 * so a poll that finds `consentCurrent` changed (consent given or withdrawn on
 * another device, a new consent version) leaves the block and its slot as
 * they are. Only a `consent_required` refusal of an Accept turns it on: the
 * server's answer to that tap, as the consent error is. Nothing turns it off
 * while the sheet is open, not even the consent this sheet saves.
 */
export function sheetConsentShown(
  atOpen: boolean | null,
  request: Pick<TimekeeperRequest, "consentCurrent">,
  refusedForConsent: boolean,
): boolean {
  return refusedForConsent || (atOpen ?? sheetNeedsConsent(request, false));
}

/** Decline asks first only inside the window after the request showed; never before it showed. */
export function declineNeedsConfirm(shownAt: number | null, now: number): boolean {
  return shownAt != null && now - shownAt < DECLINE_CONFIRM_WINDOW_MS;
}

/** "{n} MIN MATCH" from the match length, whole minutes; null (no tag) when the length is unknown. */
export function matchMinutesLabel(durationSeconds: number | null): string | null {
  if (durationSeconds == null || !Number.isFinite(durationSeconds) || durationSeconds <= 0) return null;
  return C["TKS-100"]({ n: String(Math.max(1, Math.round(durationSeconds / 60))) });
}

// ---------------------------------------------------------------------------

interface Params {
  matchId: string;
  /** From the realtime row; a push carries only the match, then the newest request sent to me is read. */
  requestId: string | null;
  athleteId: string | null;
}

export interface TimekeepSheetState {
  /** Null while it loads. */
  request: TimekeeperRequest | null;
  /** TK-T5, to `expires_at`, on the server's clock. */
  secondsLeft: number | null;
  answering: "accept" | "decline" | null;
  /**
   * Frame 1 (consent block, "Accept and film", the must-allow line) rather than frame 2.
   * Decided when the request shows and held while the sheet is open (`sheetConsentShown`, m-11).
   */
  needsConsent: boolean;
  /** The consent could not be saved (`AI_CONSENT_COPY.failed`); Accept stays available. */
  consentError: string | null;
  accept: () => void;
  decline: () => void;
  /** "Read the Privacy Policy" in the consent block (section 4, as the shipped consent sheet opens it). */
  openPrivacy: () => void;
}

/**
 * The asked person's sheet (P-TKS-02 frames 1 and 2). Reads the request with
 * `get_timekeeper_request` (the asked person cannot read the match) and keeps
 * it current: its realtime row, a poll and a read when the TK-T5 countdown
 * reaches 0:00. Each read feeds its `server_now` to the shared clock
 * estimate, so ANSWER IN counts on the server's clock. Opening a pending
 * request stamps `opened_at` once (SEEN on the athletes' queue row, B-13).
 *
 * A request the server reports no longer open (withdrawn, lapsed, declined
 * on another device) closes the sheet with TK-T6. One reported accepted, but
 * not by this sheet, was accepted by this person (only the asked person can
 * accept): on another device, or before the app was killed and reopened from
 * the push. While they are still seated (`get_my_timekeeping_match`) the
 * sheet opens the match, with no notice; otherwise TK-T6.
 *
 * Consent (frame 1): when the server says the timekeeper consent version is
 * not current, the sheet itself shows the consent and its primary is
 * "Accept and film", which records consent and accepts in one tap. Decline
 * never needs consent, and asks "Decline?" only when tapped within 2 s of
 * the request showing. `update_required` (an old capability on this request)
 * says so with TKS-N10 and closes. Every press goes busy at once and ends by
 * `SEND_CEILING_MS`.
 */
export function useTimekeepSheet({ matchId, requestId }: Params): TimekeepSheetState {
  const router = useRouter();
  const routerRef = React.useRef(router);
  routerRef.current = router;
  const { within } = useSendCeiling();
  const [request, setRequest] = React.useState<TimekeeperRequest | null>(null);
  const [answering, setAnswering] = React.useState<"accept" | "decline" | null>(null);
  /** Latched for the request on screen: once an Accept came back `consent_required`, the block stays. */
  const [refusedForConsent, setRefusedForConsent] = React.useState(false);
  /** `sheetNeedsConsent` of the read that first showed the request (m-11); null before one shows. */
  const [consentAtOpen, setConsentAtOpen] = React.useState<boolean | null>(null);
  const [consentError, setConsentError] = React.useState<string | null>(null);
  const alive = React.useRef(true);
  const closed = React.useRef(false);
  const answeringRef = React.useRef(false);
  const idRef = React.useRef<string | null>(requestId);
  const requestRef = React.useRef<TimekeeperRequest | null>(null);
  /** When the request first showed (device clock), for the Decline confirm window. */
  const shownAtRef = React.useRef<number | null>(null);
  /** Requests whose `opened_at` this sheet has stamped. */
  const openedRef = React.useRef(new Set<string>());
  // Only the screen on top may navigate: a sheet under another screen (the
  // privacy policy, a second sheet) that sees its request end leaves when it
  // is back on top, never by popping the screen above it.
  const focused = useScreenFocused();
  const focusedRef = React.useRef(focused);
  focusedRef.current = focused;
  const onTopAgain = React.useRef<"over" | "accepted" | null>(null);
  // The capture prep (dynamic capture bitrate 16.3 E11): started while the
  // asked person reads the sheet, so the timekeeper's camera mounts with a
  // decided bitrate. Kept past a handoff to the match (Accept, or already
  // seated), whose viewfinder claims it; released otherwise.
  const handedOffRef = React.useRef(false);

  /** Leave the sheet: back where the asked person was, or Home from a cold start. */
  const leave = React.useCallback((to?: string) => {
    closed.current = true;
    const r = routerRef.current;
    if (to) r.replace(to as never);
    else if (r.canGoBack()) r.back();
    else r.replace(HOME_HREF as never);
  }, []);
  /** Over without an answer from here: TK-T6, unless this sheet is answering it right now. */
  const over = React.useCallback(() => {
    if (closed.current || answeringRef.current || !alive.current) return;
    releaseCapturePrep(matchId);
    if (!focusedRef.current) {
      onTopAgain.current = "over";
      return;
    }
    toast.info(C["TK-T6"]);
    leave();
  }, [leave, matchId]);
  /**
   * Accepted, not by this sheet's answer. Still seated: on to the match (the
   * wizard shows where it stands), with no notice. Not seated: TK-T6. A
   * failed read keeps the sheet; the next poll asks again.
   */
  const accepted = React.useCallback(async () => {
    if (closed.current || answeringRef.current || !alive.current) return;
    if (!focusedRef.current) {
      onTopAgain.current = "accepted";
      return;
    }
    const seat = await getMyTimekeepingMatch(supabase).catch(() => null);
    if (closed.current || answeringRef.current || !alive.current || !seat?.ok) return;
    if (seat.data?.matchId !== matchId) return over();
    if (!focusedRef.current) {
      onTopAgain.current = "accepted";
      return;
    }
    handedOffRef.current = true;
    leave(arenaMatchHref(matchId));
  }, [matchId, leave, over]);
  React.useEffect(() => {
    const next = onTopAgain.current;
    if (!focused || !next) return;
    onTopAgain.current = null;
    if (next === "over") over();
    else void accepted();
  }, [focused, over, accepted]);

  /** SEEN on the athletes' queue row: stamped once per request, fire and forget (no UI). */
  const markOpened = React.useCallback((id: string) => {
    if (openedRef.current.has(id)) return;
    openedRef.current.add(id);
    try {
      void Promise.resolve(markTimekeeperRequestOpened(supabase, id)).catch(() => undefined);
    } catch {
      // A stamp that cannot be sent costs a SEEN mark, never the sheet.
    }
  }, []);

  const refresh = React.useCallback(async () => {
    if (closed.current) return;
    // A malformed id (a crafted `elorated://match/x/timekeep` link, a bad
    // `request` param) can never be read: it is a closed request.
    if (!isUuid(matchId) || (idRef.current !== null && !isUuid(idRef.current))) return over();
    if (!idRef.current) {
      const latest = await getLatestTimekeeperRequest(supabase, matchId);
      if (!alive.current || !latest.ok) return;
      if (!latest.data) return over();
      idRef.current = latest.data.requestId;
    }
    const sentAt = Date.now();
    const res = await getTimekeeperRequest(supabase, idRef.current);
    if (!alive.current) return;
    if (res.ok) noteStateServerNow(res.data.serverNow, sentAt, Date.now());
    if (res.ok && res.data.status === "pending") {
      markOpened(res.data.requestId);
      // A poll that finds nothing new does not re-render the sheet.
      const prev = requestRef.current;
      if (
        prev?.requestId === res.data.requestId &&
        prev.expiresAt === res.data.expiresAt &&
        prev.consentCurrent === res.data.consentCurrent
      ) {
        return;
      }
      if (shownAtRef.current == null || prev?.requestId !== res.data.requestId) {
        shownAtRef.current = Date.now();
        // Frame 1 or frame 2 is decided here, once per request shown (m-11).
        setConsentAtOpen(sheetNeedsConsent(res.data, false));
        setRefusedForConsent(false);
      }
      requestRef.current = res.data;
      setRequest(res.data);
    } else if (res.ok && res.data.status === "accepted") await accepted();
    else if (res.ok || res.error.code === "NOT_REQUESTED") over();
    // Any other failure keeps the sheet; the next poll tries again.
  }, [matchId, over, accepted, markOpened]);

  React.useEffect(() => {
    alive.current = true;
    const run = () => void refresh().catch(() => undefined);
    run();
    const poll = setInterval(run, TIMEKEEP_SHEET_POLL_MS);
    const unsubscribe = subscribeIncomingTimekeeperRequests((row) => {
      if (row.id !== idRef.current || row.status === "pending") return;
      if (row.status === "accepted") void accepted();
      else over();
    });
    return () => {
      alive.current = false;
      clearInterval(poll);
      unsubscribe();
    };
  }, [refresh, over, accepted]);

  // TK-T5 counts on the server's clock (as learned); at 0:00 the server's
  // read decides (`get_timekeeper_request` reads a pending request past
  // `expires_at` as `expired`), so a phone whose clock runs ahead never
  // closes a request that is still open, and the poll keeps asking.
  const secondsLeft = useSecondsLeft(request?.expiresAt);
  React.useEffect(() => {
    if (secondsLeft === 0) void refresh().catch(() => undefined);
  }, [secondsLeft, refresh]);

  /** The answer's failure: the answer stays available. */
  const release = React.useCallback(() => {
    answeringRef.current = false;
    if (alive.current) setAnswering(null);
  }, []);

  const respond = React.useCallback(
    async (accept: boolean) => {
      const req = requestRef.current;
      if (!req || closed.current) return;
      const res = await within(respondTimekeeperRequest(supabase, req.requestId, accept));
      if (!alive.current) return;
      if (res === NO_REPLY || !res) return release();
      if (res.ok) {
        track("timekeeper_request_answered", { match_id: res.data.matchId, accepted: accept });
        if (accept) handedOffRef.current = true;
        else releaseCapturePrep(matchId);
        return leave(accept ? arenaMatchHref(res.data.matchId) : undefined);
      }
      answeringRef.current = false;
      setAnswering(null);
      const code = res.error.code;
      if (code === "CONSENT_REQUIRED") {
        setRefusedForConsent(true);
      } else if (code === "UPDATE_REQUIRED") {
        // This phone's version cannot timekeep this match (B-25): say so and close.
        releaseCapturePrep(matchId);
        toast.info({ text1: C["TKS-N10"].title, description: C["TKS-N10"].body });
        leave();
      } else if (CLOSED_CODES.has(code)) over();
    },
    [leave, over, matchId, within, release],
  );

  const needsConsent = request ? sheetConsentShown(consentAtOpen, request, refusedForConsent) : false;

  const accept = React.useCallback(() => {
    if (!requestRef.current || answeringRef.current || closed.current) return;
    answeringRef.current = true;
    setAnswering("accept");
    setConsentError(null);
    void (async () => {
      try {
        if (needsConsent) {
          // "Accept and film": consent first, then the accept, in one tap (frame 1, D-5).
          const ok = await within(giveAiConsent("timekeeper"));
          if (!alive.current) return;
          if (ok !== true) {
            setConsentError(AI_CONSENT_COPY.failed);
            return release();
          }
          // The block stays after the consent is saved (m-11): it never unmounts above the busy
          // Accept, and a retry after a failed accept records the consent again in the same tap.
        }
        await respond(true);
      } catch {
        release();
      }
    })();
  }, [needsConsent, respond, within, release]);

  const sendDecline = React.useCallback(() => {
    if (!requestRef.current || answeringRef.current || closed.current) return;
    answeringRef.current = true;
    setAnswering("decline");
    void respond(false).catch(() => release());
  }, [respond, release]);

  const decline = React.useCallback(() => {
    if (answeringRef.current || closed.current) return;
    if (!declineNeedsConfirm(shownAtRef.current, Date.now())) return sendDecline();
    // The board's "Decline?" (TKS-N18, PM-TKS-88 m-6); the destructive button keeps TK-T4.
    Alert.alert(C["TKS-N18"], undefined, [
      { text: SHIPPED_COPY.back, style: "cancel" },
      { text: C["TK-T4"], style: "destructive", onPress: sendDecline },
    ]);
  }, [sendDecline]);

  const openPrivacy = React.useCallback(() => {
    routerRef.current.push(legalHref("privacy", undefined, "4") as never);
  }, []);

  // Started once a pending request is shown.
  const prepRequested = request !== null;
  React.useEffect(() => {
    if (prepRequested && isUuid(matchId)) startCapturePrep(matchId, { matchId });
  }, [prepRequested, matchId]);
  React.useEffect(
    () => () => {
      if (!handedOffRef.current) releaseCapturePrep(matchId);
    },
    [matchId],
  );

  return { request, secondsLeft, answering, needsConsent, consentError, accept, decline, openPrivacy };
}
