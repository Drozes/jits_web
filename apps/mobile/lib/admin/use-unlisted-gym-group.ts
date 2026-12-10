import * as React from "react";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import {
  adminDetachAthlete,
  adminGetUnlistedGymGroup,
  adminMergeGyms,
  adminPublishGym,
  adminRenameUnlistedGym,
  type UnlistedGymAthlete,
  type UnlistedGymEntry,
  type UnlistedGymGroup,
} from "@jits/shared/api/gyms";
import { UNLISTED_GYMS_COPY as C } from "./unlisted-gyms-copy";
import { isNotAdmin } from "./use-unlisted-gym-queue";
import { allTicked, carryTicks, prefillFrom, toggleTick } from "./unlisted-gym-selection";

/** What the group detail form holds (AQ-7). */
export interface GroupForm {
  name: string;
  cityLabel: string;
  instagram: string;
}

export interface PublishInput {
  survivor: UnlistedGymEntry;
  mergeEntryIds: string[];
  form: GroupForm;
  grantManager: boolean;
  /** The claimant's name, for the not-granted toast. */
  claimantName?: string | null;
}

/**
 * How a write ended. `done`: success, toasted. `exists`: publish refused
 * with `gym_exists` (a listed gym already has this name in the city), with
 * its id so the screen can offer "Merge into it". `failed`: AQ-12 toasted.
 */
export type GroupWriteOutcome = { kind: "done" } | { kind: "exists"; existingGymId: string } | { kind: "failed" };

/** What is in flight, for the busy buttons. */
export type GroupBusy = "publish" | "merge" | "rename" | { detach: string } | null;

export interface UseUnlistedGymGroupResult {
  group: UnlistedGymGroup | null;
  isLoading: boolean;
  loadFailed: boolean;
  notAdmin: boolean;
  /** The group no longer exists as an unlisted group (`gym_not_found` / `gym_not_unlisted`); go back. */
  gone: boolean;
  ticked: ReadonlySet<string>;
  toggle: (gymId: string) => void;
  /** The admin's `Keep this entry` pick (may be unticked; see `effectiveSurvivor`). */
  survivorId: string | null;
  setSurvivorId: (gymId: string) => void;
  form: GroupForm;
  setForm: (patch: Partial<GroupForm>) => void;
  busy: GroupBusy;
  reload: () => void;
  publish: (input: PublishInput) => Promise<GroupWriteOutcome>;
  merge: (entryIds: string[], target: { id: string; name: string }) => Promise<GroupWriteOutcome>;
  rename: (entryIds: string[], form: GroupForm) => Promise<GroupWriteOutcome>;
  detach: (entry: UnlistedGymEntry, athlete: UnlistedGymAthlete) => Promise<GroupWriteOutcome>;
}

const isGone = (hint: string | undefined) => hint === "gym_not_found" || hint === "gym_not_unlisted";

const FAILED: GroupWriteOutcome = { kind: "failed" };
const DONE: GroupWriteOutcome = { kind: "done" };

/**
 * Admin > Unlisted gyms > group detail (jits-6mk1.7, spec 5.5 items 3 to 7):
 * the group containing `gymId` (`admin_get_unlisted_gym_group`), its tick
 * and survivor state, the public name / city / Instagram form (prefilled
 * once, from the entry with the most athletes), and the four writes:
 * publish (with the atomic manager grant, `p_grant_manager`), merge, rename
 * per ticked entry, and detach one athlete. Each write is guarded against a
 * double tap by a ref, toasts its AQ-12 line, and never shows the server's
 * own text. Detach and rename re-read the group; publish and merge leave it
 * to the screen (it goes back to the queue).
 */
export function useUnlistedGymGroup(gymId: string | undefined, enabled: boolean): UseUnlistedGymGroupResult {
  const [group, setGroup] = React.useState<UnlistedGymGroup | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [notAdmin, setNotAdmin] = React.useState(false);
  const [gone, setGone] = React.useState(false);
  const [ticked, setTicked] = React.useState<ReadonlySet<string>>(new Set());
  const [survivorId, setSurvivorId] = React.useState<string | null>(null);
  const [form, setFormState] = React.useState<GroupForm>({ name: "", cityLabel: "", instagram: "" });
  const [busy, setBusy] = React.useState<GroupBusy>(null);
  const [tick, setTick] = React.useState(0);
  const busyRef = React.useRef(false);
  const mountedRef = React.useRef(true);
  const groupRef = React.useRef<UnlistedGymGroup | null>(null);
  React.useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  React.useEffect(() => {
    if (!enabled || !gymId) return;
    let cancelled = false;
    setIsLoading(true);
    setLoadFailed(false);
    (async () => {
      const res = await adminGetUnlistedGymGroup(supabase, gymId).catch(() => null);
      if (cancelled) return;
      if (res?.ok) {
        const prev = groupRef.current;
        groupRef.current = res.data;
        setGroup(res.data);
        if (prev) {
          setTicked((t) => carryTicks(t, prev, res.data));
        } else {
          // First read: every entry ticked, the form from the best entry.
          setTicked(allTicked(res.data));
          setFormState(prefillFrom(res.data));
        }
      } else if (res && isGone(res.error.hint)) {
        // Published, merged or emptied elsewhere: drop the stale group.
        groupRef.current = null;
        setGroup(null);
        setGone(true);
        toast.info(C.groupGone);
      } else {
        setLoadFailed(true);
        if (res && isNotAdmin(res.error)) setNotAdmin(true);
      }
      setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, gymId, tick]);

  const reload = React.useCallback(() => setTick((n) => n + 1), []);
  const toggle = React.useCallback((id: string) => setTicked((t) => toggleTick(t, id)), []);
  const setForm = React.useCallback((patch: Partial<GroupForm>) => setFormState((f) => ({ ...f, ...patch })), []);

  /** One write at a time; `run` returns the outcome and whether to re-read. */
  const guarded = React.useCallback(
    async (label: Exclude<GroupBusy, null>, run: () => Promise<GroupWriteOutcome>): Promise<GroupWriteOutcome> => {
      if (busyRef.current) return FAILED;
      busyRef.current = true;
      setBusy(label);
      const out = await run().catch(() => {
        toast.error(C.failed);
        return FAILED;
      });
      busyRef.current = false;
      if (mountedRef.current) setBusy(null);
      return out;
    },
    [],
  );

  /** AQ-12 error, and the redirect flag when the server says not an admin. */
  const fail = React.useCallback((hint: string | undefined): GroupWriteOutcome => {
    toast.error(C.failed);
    if (hint === "not_admin" && mountedRef.current) setNotAdmin(true);
    return FAILED;
  }, []);

  const publish = React.useCallback(
    (input: PublishInput) =>
      guarded("publish", async () => {
        const res = await adminPublishGym(supabase, {
          gymId: input.survivor.gym_id,
          name: input.form.name.trim(),
          cityLabel: input.form.cityLabel,
          instagram: input.form.instagram.trim() || null,
          mergeEntryIds: input.mergeEntryIds,
          grantManager: input.grantManager,
        });
        if (res.ok) {
          toast.success(C.published(input.form.name.trim()));
          if (input.grantManager && !res.data.manager_granted) {
            toast.info(C.managerNotGranted(input.claimantName ?? C.unnamedAthlete));
          }
          return DONE;
        }
        if (res.error.code === "GYM_EXISTS" && res.error.existingGymId) {
          return { kind: "exists", existingGymId: res.error.existingGymId };
        }
        return fail(res.error.hint);
      }),
    [guarded, fail],
  );

  const merge = React.useCallback(
    (entryIds: string[], target: { id: string; name: string }) =>
      guarded("merge", async () => {
        const res = await adminMergeGyms(supabase, { entryIds, targetGymId: target.id });
        if (res.ok) {
          toast.success(C.merged(target.name));
          return DONE;
        }
        return fail(res.error.hint);
      }),
    [guarded, fail],
  );

  const rename = React.useCallback(
    (entryIds: string[], next: GroupForm) =>
      guarded("rename", async () => {
        // Spec 5.5 item 6: one call per ticked entry. Stop at the first
        // refusal; the re-read shows which entries took the new name.
        for (const id of entryIds) {
          const res = await adminRenameUnlistedGym(supabase, { gymId: id, name: next.name.trim(), cityLabel: next.cityLabel || null });
          if (!res.ok) {
            reload();
            return fail(res.error.hint);
          }
        }
        toast.success(C.renamed);
        reload();
        return DONE;
      }),
    [guarded, fail, reload],
  );

  const detach = React.useCallback(
    (entry: UnlistedGymEntry, athlete: UnlistedGymAthlete) =>
      guarded({ detach: athlete.id }, async () => {
        const res = await adminDetachAthlete(supabase, { gymId: entry.gym_id, athleteId: athlete.id });
        if (res.ok) {
          toast.success(C.detached(athlete.display_name ?? C.unnamedAthlete));
          reload();
          return DONE;
        }
        reload();
        return fail(res.error.hint);
      }),
    [guarded, fail, reload],
  );

  return { group, isLoading, loadFailed, notAdmin, gone, ticked, toggle, survivorId, setSurvivorId, form, setForm, busy, reload, publish, merge, rename, detach };
}
