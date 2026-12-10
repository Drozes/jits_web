import * as React from "react";
import { getMyInviterGym, type InviterGym } from "@jits/shared/api/gyms";
import { supabase } from "@/lib/supabase/client";

/**
 * The athlete's inviter's current gym (`get_my_inviter_gym`, spec 2.1 item 6
 * and 8.5), for the gym picker's one-tap `Join {first name} at {gym}` row.
 * Null while loading, without an inviter gym, or on any error: the row is an
 * extra, so a failure just leaves it out. Read once per mount when enabled.
 */
export function useInviterGym(enabled: boolean): InviterGym | null {
  const [gym, setGym] = React.useState<InviterGym | null>(null);
  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void getMyInviterGym(supabase).then((res) => {
      if (!cancelled && res.ok) setGym(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return enabled ? gym : null;
}
