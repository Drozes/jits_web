import * as React from "react";

/**
 * Pull to refresh on the finder (P-TKS-01 frame 6, "PULL TO REFRESH"). The
 * wizard owns the one ScrollView the crew step sits in, so the step cannot
 * attach a `RefreshControl` itself: the step registers its refresh here and
 * the wizard's ScrollView, while the step is `crew`, takes
 * `<RefreshControl refreshing={useCrewRefreshing()} onRefresh={refreshCrew} />`
 * (a written request to Foundation, `tks-handoff/SLICE-A.md`). Until that
 * lands the lists still update on their own (HERE NOW "UPDATES LIVE"), and
 * the finder draws no "PULL TO REFRESH" hint: `useCrewRefreshWired` is true
 * only while something reads `useCrewRefreshing` (review A r1 m-3).
 */
let current: (() => Promise<void>) | null = null;
let refreshing = false;
/** How many mounted pull controls read `useCrewRefreshing` (the wizard's RefreshControl). */
let consumers = 0;
const listeners = new Set<() => void>();

function notify(): void {
  for (const l of [...listeners]) l();
}

/** The wizard's `onRefresh`: re-read the finder's lists, if a finder is mounted. */
export function refreshCrew(): void {
  const run = current;
  if (!run || refreshing) return;
  refreshing = true;
  notify();
  void run()
    .catch(() => undefined)
    .finally(() => {
      refreshing = false;
      notify();
    });
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

const read = () => refreshing;

/** The wizard's `refreshing`; reading it is what marks pull to refresh as wired. */
export function useCrewRefreshing(): boolean {
  React.useEffect(() => {
    consumers += 1;
    notify();
    return () => {
      consumers = Math.max(0, consumers - 1);
      notify();
    };
  }, []);
  return React.useSyncExternalStore(subscribe, read, read);
}

const wired = () => consumers > 0;

/** True while a pull control is attached to the finder's scroll: only then does the finder draw "PULL TO REFRESH". */
export function useCrewRefreshWired(): boolean {
  return React.useSyncExternalStore(subscribe, wired, wired);
}

/** Test-only: forget the registration and the consumers. */
export function __resetCrewRefreshForTests(): void {
  current = null;
  refreshing = false;
  consumers = 0;
  listeners.clear();
}

/** The crew step registers its refresh for its lifetime. */
export function useRegisterCrewRefresh(refresh: () => Promise<void>): void {
  const ref = React.useRef(refresh);
  ref.current = refresh;
  React.useEffect(() => {
    const own = () => ref.current();
    current = own;
    return () => {
      if (current === own) current = null;
    };
  }, []);
}
