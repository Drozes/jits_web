import * as React from "react";
import { previewNewGym, type GymPreview } from "@jits/shared/api/gyms";
import { newGymEntryProblem } from "@jits/shared/gyms";
import { supabase } from "@/lib/supabase/client";

/** Spec 5.1 step 4: the preview runs debounced while the name or city changes. */
export const NEW_GYM_PREVIEW_DEBOUNCE_MS = 300;
/**
 * A preview with no reply this long after it was sent counts as failed
 * (the Supabase fetch has no timeout of its own), so a hung request never
 * leaves "Use {name}" disabled. A late reply for that input is ignored.
 */
export const NEW_GYM_PREVIEW_TIMEOUT_MS = 8000;

export interface NewGymPreviewState {
  /**
   * The preview for the CURRENT name and city once it has arrived; while the
   * next one is pending, the last one that arrived (so the cards do not
   * flicker on every keystroke). Null before any arrived, after a failure,
   * or when the input is not askable.
   */
  preview: GymPreview | null;
  /** The preview for the current name and city has not settled yet. */
  loading: boolean;
  /** The preview for the current name and city failed (offline): the server re-checks on submit. */
  failed: boolean;
}

interface Settled {
  key: string;
  preview: GymPreview | null;
}

/**
 * `preview_new_gym` for the New gym sheet (spec 5.1 step 4, 8.2). It asks
 * only once the shared client check passes (a sane name and a list city):
 * before that the sheet shows the local problem itself. A reply for an
 * older name or city is dropped (`cancelled`), so an out-of-order reply can
 * never stand in for the current input.
 */
export function useNewGymPreview(name: string, cityLabel: string | null): NewGymPreviewState {
  const [settled, setSettled] = React.useState<Settled | null>(null);
  const [lastShown, setLastShown] = React.useState<GymPreview | null>(null);
  const key = `${name}\u0000${cityLabel ?? ""}`;
  const askable = newGymEntryProblem(name, cityLabel) === null;

  React.useEffect(() => {
    if (!askable) return;
    let cancelled = false;
    let done = false;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      deadline = setTimeout(() => {
        if (cancelled || done) return;
        done = true;
        setSettled({ key, preview: null });
        // A timed-out preview counts as failed: cards from an older input
        // must not come back while the next one is pending.
        setLastShown(null);
      }, NEW_GYM_PREVIEW_TIMEOUT_MS);
      void previewNewGym(supabase, { name, cityLabel }).then((res) => {
        if (cancelled || done) return;
        done = true;
        clearTimeout(deadline);
        const preview = res.ok ? res.data : null;
        setSettled({ key, preview });
        setLastShown(preview);
      });
    }, NEW_GYM_PREVIEW_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearTimeout(deadline);
    };
  }, [askable, key, name, cityLabel]);

  if (!askable) return { preview: null, loading: false, failed: false };
  if (!settled || settled.key !== key) return { preview: lastShown, loading: true, failed: false };
  return { preview: settled.preview, loading: false, failed: settled.preview === null };
}
