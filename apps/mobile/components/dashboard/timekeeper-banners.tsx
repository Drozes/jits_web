import * as React from "react";
import { useTimekeeperEnabled } from "@/lib/match-flow/use-timekeeper-enabled";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Timer } from "lucide-react-native";
import { getIncomingTimekeeperRequest, getTimekeeperRequest } from "@jits/shared/api/timekeeper";
import { useMyEndedSeat } from "@/lib/match-flow/timekeeping-match-store";
import { supabase } from "@/lib/supabase/client";
import { useScreenFocused } from "@/lib/navigation/use-screen-focused";
import { Button } from "@/components/ui/elo-system/button";
import { usePalette } from "@/lib/theme/palette";
import { arenaActions } from "@/lib/arena/arena-store";
import { noteStateServerNow, useSecondsLeft } from "@/components/match-flow/crew/use-seconds-left";
import { shortName } from "@/lib/match-flow/short-name";
import { SEND_CEILING_MS } from "@/lib/match-flow/send-timing";
import { TIMEKEEPER_COPY as C, formatCountdown } from "@/lib/match-flow/timekeeper-copy";
import { AI_CONSENT_COPY } from "@/lib/moderation/moderation-copy";
import {
  dismissTimekeeperNotice,
  noticeCopy,
  postTimekeeperNotice,
  useTimekeeperNotice,
  type TimekeeperNotice,
} from "@/lib/match-flow/timekeeper-notices";
import { declineStandby, useTimekeeperStandbyValue } from "@/lib/match-flow/use-timekeeper-standby";
import {
  clearPendingTimekeeperRequest,
  notePendingTimekeeperRequest,
  subscribeIncomingTimekeeperRequests,
  timekeepHref,
  usePendingTimekeeperRequest,
} from "@/lib/match-flow/use-incoming-timekeeper-requests";
import { useIsTimekeepSheetOpen, isTimekeepSheetOpenFor } from "@/lib/match-flow/timekeep-sheet-store";

/**
 * Home's timekeeper banners (P-TKS-02 frames 2b, 2c, 2d and 4), above the
 * resume cards: the standby banner with "Not now", the reopen banner of a
 * pending request whose sheet is closed, and the released notices
 * (`timekeeper-notices.ts`). Every action is a secondary button: Home's one
 * Signal Red CTA stays the resume card's or the practice offer's. Amber is
 * text, icon and rule only, never a fill.
 *
 * `refreshKey` changes on every match exit (`useMatchExitCount`): the seat
 * that just ended is posted again then (the open-match store re-reads it on
 * that exit, as on mount and on focus).
 */
export function TimekeeperBanners({ athleteId, refreshKey }: { athleteId: string; refreshKey: number }) {
  const focused = useScreenFocused();
  // Timekeeper mode only: with the flag off or unknown nothing is read or drawn (review A r1 m-5).
  const enabled = useTimekeeperEnabled().enabled;
  useEndedSeatNotice(athleteId, focused && enabled, refreshKey);
  if (!enabled) return null;
  return (
    <>
      <StandbyBanner />
      <ReopenRequestBanner athleteId={athleteId} focused={focused} />
      <NoticeBanner focused={focused} />
    </>
  );
}

/** One banner's frame: a plate with an amber top rule (or a plain one). */
function BannerShell({
  testID,
  amber,
  accessibilityLabel,
  children,
}: {
  testID: string;
  amber: boolean;
  accessibilityLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <View
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      className={`gap-3 rounded-md border border-hairline-strong bg-surface-3 px-4 py-3 ${amber ? "border-t-2 border-t-attention" : ""}`}
    >
      {children}
    </View>
  );
}

/** A press that goes busy at once and settles within `SEND_CEILING_MS`. */
function useBoundedPress(): [boolean, (run: () => Promise<unknown>) => void] {
  const [busy, setBusy] = React.useState(false);
  const alive = React.useRef(true);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  const press = React.useCallback(
    (run: () => Promise<unknown>) => {
      if (busy) return;
      setBusy(true);
      let timer: ReturnType<typeof setTimeout> | null = null;
      const ceiling = new Promise((resolve) => {
        timer = setTimeout(resolve, SEND_CEILING_MS);
      });
      void Promise.race([Promise.resolve().then(run).catch(() => undefined), ceiling]).finally(() => {
        if (timer) clearTimeout(timer);
        if (alive.current) setBusy(false);
      });
    },
    [busy],
  );
  return [busy, press];
}

// ---------------------------------------------------------------------------
// Standby (frame 2b)
// ---------------------------------------------------------------------------

function StandbyBanner() {
  const p = usePalette();
  const standby = useTimekeeperStandbyValue();
  const [busy, press] = useBoundedPress();
  if (!standby) return null;
  const name = shortName(standby.seated.displayName);
  return (
    <BannerShell testID="home-tk-standby" amber>
      <View className="flex-row items-center gap-3">
        <Timer size={16} color={p.amber} />
        <View className="flex-1 gap-0.5">
          <Text testID="home-tk-standby-kicker" className="font-mono-bold text-micro uppercase tracking-caps text-ink-3 tabular-nums">
            {C["TKS-079"]}
          </Text>
          <Text testID="home-tk-standby-body" className="font-body text-body text-ink">
            {C["TKS-109"]({ timekeeper: name })}
          </Text>
        </View>
        <Button
          testID="home-tk-standby-not-now"
          variant="secondary"
          height={36}
          label={AI_CONSENT_COPY.notNow}
          accessibilityLabel={C["TKS-A029"]}
          busy={busy}
          onPress={() => press(() => declineStandby(standby.matchId))}
        />
      </View>
    </BannerShell>
  );
}

// ---------------------------------------------------------------------------
// Reopen a pending request (frame 4)
// ---------------------------------------------------------------------------

interface ShownRequest {
  requestId: string;
  matchId: string;
  expiresAt: string;
  requesterName: string;
}

/**
 * The pending request to reopen: the newest one the app has seen
 * (`usePendingTimekeeperRequest`, fed by the request listener), confirmed
 * and named by `get_timekeeper_request`; re-read on Home's focus. Null while
 * none, while unknown, or once it is answered.
 */
function useReopenRequest(athleteId: string, focused: boolean): ShownRequest | null {
  const pending = usePendingTimekeeperRequest();
  const [shown, setShown] = React.useState<ShownRequest | null>(null);
  const alive = React.useRef(true);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  // Home's focus: the newest pending request sent to me (a missed row).
  React.useEffect(() => {
    if (!focused) return;
    void Promise.resolve()
      .then(() => getIncomingTimekeeperRequest(supabase, athleteId))
      .then(
        (res) => {
          if (!alive.current || !res.ok) return;
          if (res.data) notePendingTimekeeperRequest({ id: res.data.requestId, matchId: res.data.matchId, status: "pending", expiresAt: res.data.expiresAt });
          else clearPendingTimekeeperRequest();
        },
        () => undefined,
      );
  }, [focused, athleteId]);

  // Name it, and confirm it is still pending.
  const pendingId = pending?.id ?? null;
  React.useEffect(() => {
    if (!pendingId) {
      setShown(null);
      return;
    }
    const sentAt = Date.now();
    void Promise.resolve()
      .then(() => getTimekeeperRequest(supabase, pendingId))
      .then(
        (res) => {
          if (!alive.current || !res.ok) return;
          noteStateServerNow(res.data.serverNow, sentAt, Date.now());
          if (res.data.status !== "pending") {
            setShown(null);
            notePendingTimekeeperRequest({ id: pendingId, matchId: res.data.matchId, status: res.data.status, expiresAt: res.data.expiresAt });
            return;
          }
          setShown({
            requestId: res.data.requestId,
            matchId: res.data.matchId,
            expiresAt: res.data.expiresAt,
            requesterName: res.data.requestedBy.displayName,
          });
        },
        () => undefined,
      );
  }, [pendingId]);

  // An answer (here or on another device) ends it at once.
  React.useEffect(
    () =>
      subscribeIncomingTimekeeperRequests((row) => {
        if (row.status !== "pending") setShown((s) => (s?.requestId === row.id ? null : s));
      }),
    [],
  );
  return shown;
}

function ReopenRequestBanner({ athleteId, focused }: { athleteId: string; focused: boolean }) {
  const p = usePalette();
  const router = useRouter();
  const request = useReopenRequest(athleteId, focused);
  // Re-render as sheets open and close (the sheet of this request hides it).
  useIsTimekeepSheetOpen();
  const seconds = useSecondsLeft(request?.expiresAt);
  if (!request || seconds == null || seconds <= 0 || isTimekeepSheetOpenFor(request.matchId)) return null;
  return (
    <BannerShell testID="home-tk-request" amber>
      <View className="flex-row items-center gap-3">
        <Timer size={16} color={p.amber} />
        <View className="flex-1 gap-0.5">
          <Text
            testID="home-tk-request-kicker"
            accessibilityLabel={C["TKS-A028"]}
            className="font-mono-bold text-micro uppercase tracking-caps text-ink-3 tabular-nums"
            style={{ fontVariant: ["tabular-nums"] }}
          >
            {C["TKS-122"]({ m: formatCountdown(seconds) })}
          </Text>
          <Text testID="home-tk-request-body" className="font-body text-body text-ink">
            {C["TKS-123"]({ athleteA: shortName(request.requesterName) })}
          </Text>
        </View>
        <Button
          testID="home-tk-request-open"
          variant="secondary"
          height={36}
          label={C["TKS-124"]}
          accessibilityLabel={C["TKS-A032"]}
          onPress={() => router.push(timekeepHref(request.matchId, request.requestId) as never)}
        />
      </View>
    </BannerShell>
  );
}

// ---------------------------------------------------------------------------
// Released notices (frames 2b copy line, 2c, 2d)
// ---------------------------------------------------------------------------

/**
 * The seat that ended before the start within the server's 10 minutes
 * (`get_my_timekeeping_match().ended_seat`, B-44), from the open-match
 * store's read (`useMyEndedSeat`), which Home refreshes on mount, on focus
 * and on every match exit, so a cold start and the return from the match
 * both show the reason. Posted while Home is focused (and again on each
 * match exit); the notice store shows each one once. Home made a read of its
 * own here until the F-final cleanup (slice A deviation 14).
 */
function useEndedSeatNotice(athleteId: string, focused: boolean, refreshKey: number): void {
  const seat = useMyEndedSeat(athleteId);
  const matchId = seat?.matchId ?? null;
  const reason = seat?.reason ?? null;
  React.useEffect(() => {
    if (!focused || !matchId || !reason) return;
    postTimekeeperNotice({ kind: "seat_ended", matchId, reason });
  }, [focused, matchId, reason, refreshKey]);
}

function NoticeBanner({ focused }: { focused: boolean }) {
  const notice = useTimekeeperNotice();
  // Seen on Home: gone once Home loses focus (it was on screen).
  const shownWhileFocused = React.useRef<string | null>(null);
  if (notice && focused) shownWhileFocused.current = notice.key;
  React.useEffect(() => {
    if (focused) return;
    const key = shownWhileFocused.current;
    shownWhileFocused.current = null;
    if (key) dismissTimekeeperNotice(key);
  }, [focused]);
  if (!notice) return null;
  return <NoticeCard notice={notice} />;
}

function NoticeCard({ notice }: { notice: TimekeeperNotice }) {
  const [busy, press] = useBoundedPress();
  const copy = noticeCopy(notice, shortName);
  return (
    <BannerShell testID="home-tk-notice" amber={notice.kind === "seat_ended" && notice.reason !== "swapped"}>
      <View className="gap-1">
        <Text testID="home-tk-notice-title" className="font-heading text-body text-ink">
          {copy.title}
        </Text>
        {copy.body ? (
          <Text testID="home-tk-notice-body" className="font-body text-small text-ink-2">
            {copy.body}
          </Text>
        ) : null}
      </View>
      {copy.goLive ? (
        <Button
          testID="home-tk-notice-go-live"
          variant="secondary"
          height={44}
          label={C["TKS-114"]}
          // PM-TKS-88 m-9: spoken apart from the Arena toggle's "Go live", which the harness taps by label.
          accessibilityLabel={C["TKS-N28"]}
          busy={busy}
          onPress={() =>
            press(async () => {
              // Gone only once going live succeeded; a refused go-live (location, permission,
              // offline) keeps the offer, and the Arena's own go-live display says why.
              if ((await arenaActions.goLive()) === true) dismissTimekeeperNotice(notice.key);
            })
          }
        />
      ) : null}
    </BannerShell>
  );
}
