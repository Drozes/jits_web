import * as React from "react";
import { previewNewGym, type GymPreview } from "@jits/shared/api/gyms";
import { newGymEntryProblem } from "@jits/shared/gyms";
import { supabase } from "@/lib/supabase/client";

/** Spec 5.1 step 4: the preview runs debounced while the name or city changes. */
export const NEW_GYM_PREVIEW_DEBOUNCE_MS = 300;

export interface NewGymPreviewState {
  /** The preview for the CURRENT name and city, or null (pending, failed, or not asked). */
  preview: GymPreview | null;
  loading: boolean;
}

/**
 * `preview_new_gym` for the New gym sheet (spec 5.1 step 4, 8.2). It asks
 * only once the shared client check passes (a sane name and a list city):
 * before that the sheet shows the local problem itself. A reply for an older
 * name or city is dropped, and a failed preview shows no card (the server
 * checks again on submit).
 */
export function useNewGymPreview(name: string, cityLabel: string | null): NewGymPreviewState {
  // `preview` null with a matching key: that preview failed.
  const [state, setState] = React.useState<{ key: string; preview: GymPreview | null } | null>(null);
  const key = `${name}\u0000${cityLabel ?? ""}`;
  const askable = newGymEntryProblem(name, cityLabel) === null;

  React.useEffect(() => {
    if (!askable) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void previewNewGym(supabase, { name, cityLabel }).then((res) => {
        if (!cancelled) setState({ key, preview: res.ok ? res.data : null });
      });
    }, NEW_GYM_PREVIEW_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [askable, key, name, cityLabel]);

  const settled = state?.key === key;
  return { preview: askable && settled ? (state?.preview ?? null) : null, loading: askable && !settled };
}
