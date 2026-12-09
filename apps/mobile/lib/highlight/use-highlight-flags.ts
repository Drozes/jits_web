import * as React from "react";
import { supabase } from "@/lib/supabase/client";
import { getHighlightFlags, type HighlightFlags } from "@jits/shared/api/highlight-share";

const CLOSED: HighlightFlags = { clipsEnabled: false, shareEnabled: false, publicEnabled: false };

/**
 * The highlight flags (`get_highlight_flags`), read once on mount.
 * Fail-closed: every flag is false until the read lands, and stays false when
 * it fails, so a discovery affordance (or the public Home feed) never
 * flashes in on a flag that is off. `publicEnabled` is false on a backend
 * that does not send `public_enabled` yet.
 */
export function useHighlightFlags(): HighlightFlags {
  const [flags, setFlags] = React.useState<HighlightFlags>(CLOSED);
  React.useEffect(() => {
    let cancelled = false;
    void getHighlightFlags(supabase)
      .then((res) => {
        if (cancelled || !res.ok) return;
        const { clipsEnabled, shareEnabled, publicEnabled } = res.data;
        // All-off is the initial state: no re-render for it.
        setFlags((prev) =>
          prev.clipsEnabled === clipsEnabled && prev.shareEnabled === shareEnabled && prev.publicEnabled === publicEnabled
            ? prev
            : { clipsEnabled, shareEnabled, publicEnabled },
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return flags;
}
