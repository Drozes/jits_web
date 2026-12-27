/**
 * Sheets and modals drawn over a tab screen. The screen keeps its focus under
 * them, so each one says here that it is up, and Home's silent playback holds
 * still while any is (specs/home-feed 5.4).
 */
import * as React from "react";

let covers = 0;
const listeners = new Set<() => void>();

function change(by: number): void {
  covers = Math.max(0, covers + by);
  for (const l of [...listeners]) l();
}

/** A sheet or modal registers itself while `open`. */
export function useRegisterScreenCover(open: boolean): void {
  React.useEffect(() => {
    if (!open) return;
    change(1);
    return () => change(-1);
  }, [open]);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const get = () => covers > 0;

export function useScreenCovered(): boolean {
  return React.useSyncExternalStore(subscribe, get, get);
}
