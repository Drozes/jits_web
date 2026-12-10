import * as React from "react";
import { getGymInstagramHandle } from "@jits/shared/api/gyms";
import type { SelectedGym } from "@/components/profile-setup/types";
import { supabase } from "@/lib/supabase/client";

/**
 * Fills in the stored Instagram handle of a picked gym that came without one
 * (jits-jtqh). The inviter's gym (`get_my_inviter_gym`'s `_gym_brief`) never
 * carries it; search rows and the current gym read do, so for them this only
 * confirms a blank. One single-row read per gym id per wizard mount (a gym
 * picked again reuses it), never a
 * gym list (production holds far more gyms than PostgREST's 1,000-row cap).
 *
 * `onHandle(gymId, handle)` fires only for a non-null handle; the caller
 * checks the gym is still the selected one. The gym the wizard opens with
 * (Edit Profile's current gym) was read with its handle, so it is skipped.
 * A failed read is silent: the field then behaves as a blank handle, as it
 * did before for any gym outside the old list.
 */
export function usePickedGymHandle(
  gym: SelectedGym | null,
  onHandle: (gymId: string, handle: string) => void,
): void {
  const reads = React.useRef<Map<string, Promise<string | null>> | null>(null);
  // The opening gym was read with its handle: never look it up again.
  if (reads.current === null) reads.current = new Map(gym ? [[gym.id, Promise.resolve(gym.instagramHandle)]] : []);
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const latest = React.useRef(onHandle);
  latest.current = onHandle;

  const gymId = gym?.id ?? null;
  const missing = !!gym && gym.instagramHandle === null;
  React.useEffect(() => {
    if (!gymId || !missing) return;
    const cache = reads.current as Map<string, Promise<string | null>>;
    let read = cache.get(gymId);
    if (!read) {
      read = getGymInstagramHandle(supabase, gymId);
      cache.set(gymId, read);
    }
    void read.then((handle) => {
      if (mounted.current && handle) latest.current(gymId, handle);
    });
  }, [gymId, missing]);
}
