import * as React from "react";
import { getGymInstagramHandle } from "@jits/shared/api/gyms";
import type { SelectedGym } from "@/components/profile-setup/types";
import { supabase } from "@/lib/supabase/client";

/** The gym whose handle may need reading: the pick, or Edit Profile's bare id. */
export type HandleGym = Pick<SelectedGym, "id" | "instagramHandle" | "handleUnknown">;

/**
 * Fills in the stored Instagram handle of a gym whose source carried none
 * (jits-jtqh): the inviter's gym (`get_my_inviter_gym`'s `_gym_brief`), or
 * Edit Profile's `primary_gym_id` when the current gym read failed. Only a gym
 * marked `handleUnknown` with no handle yet is read: search rows and the
 * current gym read carry the handle, so their null means "none" and is never
 * read again. One single-row read by id, never a gym list (production holds
 * far more gyms than PostgREST's 1,000-row cap).
 *
 * A found handle is kept for the wizard's life, so picking that gym again
 * reuses it. A null result is not kept: `getGymInstagramHandle` returns null
 * both for "none" and for a failed read, so the next pick of that gym reads
 * again. While a read is in flight the field behaves as a blank handle: a
 * manager sees it empty and editable, a member does not see it at all.
 *
 * `onHandle(gymId, handle)` fires only for a non-null handle and only while
 * that gym is still the one passed in: a read for a gym picked before the
 * current one, or one finishing after unmount, is dropped.
 */
export function usePickedGymHandle(
  gym: HandleGym | null,
  onHandle: (gymId: string, handle: string) => void,
): void {
  const reads = React.useRef(new Map<string, Promise<string | null>>());
  const latest = React.useRef(onHandle);
  latest.current = onHandle;

  const gymId = gym?.id ?? null;
  const unknown = !!gym && gym.handleUnknown === true && gym.instagramHandle === null;
  React.useEffect(() => {
    if (!gymId || !unknown) return;
    const cache = reads.current;
    let read = cache.get(gymId);
    if (!read) {
      const started = getGymInstagramHandle(supabase, gymId);
      cache.set(gymId, started);
      // Forget a null (none, or a failed read) so the next pick retries.
      void started.then((handle) => {
        if (handle === null && cache.get(gymId) === started) cache.delete(gymId);
      });
      read = started;
    }
    let current = true;
    void read.then((handle) => {
      if (current && handle) latest.current(gymId, handle);
    });
    return () => {
      current = false;
    };
  }, [gymId, unknown]);
}
