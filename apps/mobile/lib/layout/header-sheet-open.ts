/**
 * Whether the header's Your numbers sheet is up, for surfaces underneath that
 * must hold still while it is (Home's silent playback): a sheet does not
 * blur the screen below it.
 */
import * as React from "react";

let open = false;
const listeners = new Set<() => void>();

export function setHeaderSheetOpen(next: boolean): void {
  if (next === open) return;
  open = next;
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const get = () => open;

export function useHeaderSheetOpen(): boolean {
  return React.useSyncExternalStore(subscribe, get, get);
}
