import * as React from "react";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import {
  adminGetUnlistedGymGroup,
  adminListGymMerges,
  adminListUnlistedGymGroups,
  adminUndoGymMerge,
  type GymDomainError,
  type GymMergeLogRow,
  type UnlistedGymGroup,
} from "@jits/shared/api/gyms";
import { removeGymManager } from "@jits/shared/api/mutations";
import { UNLISTED_GYMS_COPY as C } from "./unlisted-gyms-copy";

/** Spec 5.5 item 2: the last 20 merges. */
export const RECENT_MERGES_LIMIT = 20;

/** A refusal that means the caller is not an admin (the screen redirects). */
export const isNotAdmin = (e: GymDomainError) => e.hint === "not_admin";

/** After an undo, the claimant who moved back but still manages the target (B6 reviewer's condition). */
export interface KeptManager {
  athleteId: string;
  name: string;
  targetGymId: string;
  targetName: string;
}

export interface UseUnlistedGymQueueResult {
  groups: UnlistedGymGroup[];
  merges: GymMergeLogRow[];
  isLoading: boolean;
  /** The group list read failed (the screen offers Retry). */
  loadFailed: boolean;
  /** The recent-merges read failed (the section offers Retry on its own). */
  mergesFailed: boolean;
  notAdmin: boolean;
  /** The merge an Undo is in flight for. */
  undoingId: number | null;
  /** A manager removal is in flight. */
  removingManager: boolean;
  reload: () => void;
  /** Undo a merge; resolves with the kept manager to offer removing, if any. */
  undo: (row: GymMergeLogRow) => Promise<KeptManager | null>;
  removeManager: (kept: KeptManager) => Promise<boolean>;
}

/**
 * Admin > Unlisted gyms (jits-6mk1.7, spec 5.5 item 2): the clustered queue
 * (`admin_list_unlisted_gym_groups`) and Recent merges
 * (`admin_list_gym_merges`), with Undo (`admin_undo_gym_merge`, AQ-11/12).
 * Nothing is read until `enabled` (the screen's admin check), so a
 * non-admin never calls the admin RPCs. One write at a time (a ref guard,
 * not state, so a double tap in one frame still sends once). A server
 * error's own text is never shown: only AQ-12.
 */
export function useUnlistedGymQueue(enabled: boolean): UseUnlistedGymQueueResult {
  const [groups, setGroups] = React.useState<UnlistedGymGroup[]>([]);
  const [merges, setMerges] = React.useState<GymMergeLogRow[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [mergesFailed, setMergesFailed] = React.useState(false);
  const [notAdmin, setNotAdmin] = React.useState(false);
  const [undoingId, setUndoingId] = React.useState<number | null>(null);
  const [removingManager, setRemovingManager] = React.useState(false);
  const [tick, setTick] = React.useState(0);
  const busyRef = React.useRef(false);
  const mountedRef = React.useRef(true);
  React.useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setIsLoading(true);
    setLoadFailed(false);
    setMergesFailed(false);
    (async () => {
      const [list, log] = await Promise.all([
        adminListUnlistedGymGroups(supabase).catch(() => null),
        adminListGymMerges(supabase, { limit: RECENT_MERGES_LIMIT }).catch(() => null),
      ]);
      if (cancelled) return;
      if (list?.ok) {
        setGroups(list.data);
      } else {
        setGroups([]);
        setLoadFailed(true);
        if (list && isNotAdmin(list.error)) setNotAdmin(true);
      }
      if (log?.ok) {
        setMerges(log.data);
      } else {
        setMerges([]);
        setMergesFailed(true);
      }
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, tick]);

  const reload = React.useCallback(() => setTick((n) => n + 1), []);

  const undo = React.useCallback(
    async (row: GymMergeLogRow): Promise<KeptManager | null> => {
      if (busyRef.current) return null;
      busyRef.current = true;
      setUndoingId(row.merge_log_id);
      const res = await adminUndoGymMerge(supabase, row.merge_log_id).catch(() => null);
      let kept: KeptManager | null = null;
      if (res?.ok && res.data.claimant_manager_kept && res.data.cleared_staff_claim_athlete_id) {
        // The claimant moved back to the restored entry: read their name from it.
        const athleteId = res.data.cleared_staff_claim_athlete_id;
        const group = await adminGetUnlistedGymGroup(supabase, res.data.gym_id).catch(() => null);
        const found = group?.ok
          ? group.data.entries.flatMap((e) => e.athletes ?? []).find((a) => a.id === athleteId)
          : undefined;
        kept = {
          athleteId,
          name: found?.display_name ?? C.unnamedAthlete,
          targetGymId: res.data.target_gym_id,
          targetName: row.target_gym_name ?? C.unknownGym,
        };
      }
      busyRef.current = false;
      if (!mountedRef.current) return null;
      setUndoingId(null);
      if (res?.ok) {
        toast.success(C.mergeUndone);
        reload();
        return kept;
      }
      toast.error(C.failed);
      if (res && isNotAdmin(res.error)) setNotAdmin(true);
      // `already_undone` / `merge_not_current`: the list is stale, re-read it.
      else reload();
      return null;
    },
    [reload],
  );

  const removeManager = React.useCallback(async (kept: KeptManager): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setRemovingManager(true);
    const res = await removeGymManager(supabase, { gymId: kept.targetGymId, athleteId: kept.athleteId }).catch(() => null);
    busyRef.current = false;
    if (!mountedRef.current) return !!res?.ok;
    setRemovingManager(false);
    if (res?.ok) toast.success(C.managerRemoved(kept.name));
    else toast.error(C.failed);
    return !!res?.ok;
  }, []);

  return { groups, merges, isLoading, loadFailed, mergesFailed, notAdmin, undoingId, removingManager, reload, undo, removeManager };
}
