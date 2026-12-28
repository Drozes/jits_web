/**
 * `highlightId:version` of OWN reels watched on this device this session, for
 * a surface that holds reels no own lane has loaded (the Home feed): the
 * NEW tag goes at once, and a read racing the server mark cannot bring it
 * back. The public twin is in `use-public-reel-lane.ts`. Cleared on
 * sign-out.
 */
import { onHighlightStoreReset } from "./reset-registry";

const seen = new Set<string>();
const listeners = new Set<() => void>();

function emit(): void {
  for (const l of listeners) l();
}

export function noteOwnSeen(highlightId: string, version: number | null): void {
  if (version == null) return;
  const key = `${highlightId}:${version}`;
  if (seen.has(key)) return;
  seen.add(key);
  emit();
}

export function isOwnSeen(highlightId: string, version: number): boolean {
  return seen.has(`${highlightId}:${version}`);
}

export function subscribeOwnSeen(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetOwnSeen(): void {
  seen.clear();
  emit();
}

onHighlightStoreReset(resetOwnSeen);
