import * as React from "react";
import { ActivityIndicator, Alert, Text, View } from "react-native";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import type { UnlistedGymAthlete, UnlistedGymEntry } from "@jits/shared/api/gyms";
import { formatGymCityLabel, newGymEntryProblem } from "@jits/shared/gyms";
import { isValidInstagramInput } from "@jits/shared/utils";
import { AppHeader } from "@/components/layout/app-header";
import { PageContainer } from "@/components/layout/page-container";
import { Plate } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { LikelyMatchLine } from "@/components/admin/likely-match-line";
import { UnlistedGymEntryCard } from "@/components/admin/unlisted-gym-entry-card";
import { UnlistedGymGroupForm } from "@/components/admin/unlisted-gym-group-form";
import { UnlistedGymPublishPane } from "@/components/admin/unlisted-gym-publish-pane";
import { UnlistedGymMergePane, type MergeTarget } from "@/components/admin/unlisted-gym-merge-pane";
import { useAuth, useIsAdmin } from "@/lib/auth/hooks";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useUnlistedGymGroup } from "@/lib/admin/use-unlisted-gym-group";
import { effectiveSurvivor, publishClaimant, sumAthletes, tickedEntries } from "@/lib/admin/unlisted-gym-selection";
import { athletesLabel, UNLISTED_GYMS_COPY as C } from "@/lib/admin/unlisted-gyms-copy";

/** AQ-13's confirm, then `onConfirm` on Detach only. */
function confirmDetach(name: string, onConfirm: () => void) {
  Alert.alert(C.detachTitle(name), C.detachBody(name), [
    { text: C.cancel, style: "cancel" },
    { text: C.detach, style: "destructive", onPress: onConfirm },
  ]);
}

type Pane = { kind: "form" } | { kind: "publish" } | { kind: "merge"; existing: MergeTarget | null };

/**
 * Admin > Unlisted gyms > group detail (jits-6mk1.7; spec 5.5 items 3 to 7,
 * AQ-4 to AQ-13, board P-GS-E3 frames 2 and 3). The entries with ticks
 * (all on), their athletes with Detach, the `Keep this entry` radio, the
 * public name / strict city / Instagram form, and the three actions. The
 * publish and merge confirms replace the form in place (never a second
 * Modal). A publish refused with `gym_exists` opens the merge confirm on
 * that listed gym. Publish and merge go back to the queue, which re-reads.
 */
export default function AdminUnlistedGymGroupScreen() {
  const { gymId } = useLocalSearchParams<{ gymId: string }>();
  const { isLoading: authLoading } = useAuth();
  const isAdmin = useIsAdmin();
  const tokens = useThemedTokens();
  const router = useRouter();
  const g = useUnlistedGymGroup(gymId, isAdmin);
  const [pane, setPane] = React.useState<Pane>({ kind: "form" });
  const [grantManager, setGrantManager] = React.useState(true);
  const gone = g.gone;
  React.useEffect(() => {
    // The group was handled elsewhere (the hook toasted): back to the queue.
    if (gone) router.back();
  }, [gone, router]);

  if ((!authLoading && !isAdmin) || g.notAdmin) return <Redirect href="/" />;

  const group = g.group;
  const ticked = tickedEntries(group, g.ticked);
  const survivor = effectiveSurvivor(ticked, g.survivorId);
  const claimant = publishClaimant(ticked, survivor);
  const athletes = sumAthletes(ticked);
  const writing = g.busy !== null;
  const formOk = !newGymEntryProblem(g.form.name, g.form.cityLabel || null) && isValidInstagramInput(g.form.instagram);
  const city = formatGymCityLabel(group?.city_label ?? null);

  const publish = async () => {
    if (!survivor) return;
    const out = await g.publish({
      survivor,
      mergeEntryIds: ticked.filter((e) => e.gym_id !== survivor.gym_id).map((e) => e.gym_id),
      form: g.form,
      grantManager: !!claimant && grantManager,
      claimantName: claimant?.display_name ?? null,
    });
    if (out.kind === "done") router.back();
    else if (out.kind === "exists") setPane({ kind: "merge", existing: { id: out.existingGymId, name: g.form.name.trim() } });
  };
  const merge = async (target: MergeTarget) => {
    const out = await g.merge(
      ticked.map((e) => e.gym_id),
      target,
    );
    if (out.kind === "done") router.back();
  };
  const failedPlate = (
    <Plate variant="loss" testID="unlisted-group-failed" className="gap-3">
      <Text className="font-body text-body text-ink">{C.failed}</Text>
      <View className="flex-row gap-3">
        <Button testID="unlisted-group-retry" variant="secondary" label={C.retry} height={36} onPress={g.reload} />
        {group ? null : <Button variant="ghost" label={C.back} height={36} onPress={() => router.back()} />}
      </View>
    </Plate>
  );
  const detach = (entry: UnlistedGymEntry, a: UnlistedGymAthlete) =>
    confirmDetach(a.display_name ?? C.unnamedAthlete, () => void g.detach(entry, a));

  return (
    <>
      <AppHeader title={group?.entries[0]?.name ?? C.title} back />
      <PageContainer noTabBar keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ paddingTop: 18, gap: 18 }}>
        {g.isLoading && !group ? (
          <View className="items-center py-16">
            <ActivityIndicator testID="unlisted-group-loading" color={tokens.textTertiary} />
          </View>
        ) : !group ? (
          gone ? null : failedPlate
        ) : pane.kind === "publish" ? (
          <UnlistedGymPublishPane
            name={g.form.name.trim()}
            otherEntries={Math.max(ticked.length - 1, 0)}
            athletes={athletes}
            claimant={claimant ? (claimant.display_name ?? C.unnamedAthlete) : null}
            grantManager={grantManager}
            onGrantManagerChange={setGrantManager}
            busy={g.busy === "publish"}
            onPublish={() => void publish()}
            onCancel={() => setPane({ kind: "form" })}
          />
        ) : pane.kind === "merge" ? (
          <UnlistedGymMergePane
            initialQuery={pane.existing ? g.form.name.trim() : (group.likely_match?.name ?? g.form.name)}
            city={group.city_label}
            initialTarget={pane.existing}
            entries={ticked.length}
            athletes={athletes}
            busy={g.busy === "merge"}
            onMerge={(t) => void merge(t)}
            onCancel={() => setPane({ kind: "form" })}
          />
        ) : (
          <>
            {g.loadFailed ? failedPlate : null}
            <View className="gap-2">
              <Text className="font-mono tabular-nums text-micro uppercase tracking-caps-l text-ink-3">
                {[city, athletesLabel(group.athlete_count)].filter(Boolean).join(" · ")}
              </Text>
              {group.entries.map((e) => (
                <UnlistedGymEntryCard
                  key={e.gym_id}
                  entry={e}
                  ticked={g.ticked.has(e.gym_id)}
                  kept={survivor?.gym_id === e.gym_id}
                  detachingId={typeof g.busy === "object" && g.busy ? g.busy.detach : null}
                  locked={writing}
                  onToggle={() => g.toggle(e.gym_id)}
                  onKeep={() => g.setSurvivorId(e.gym_id)}
                  onDetach={(a) => detach(e, a)}
                />
              ))}
              {group.likely_match ? <LikelyMatchLine testID="unlisted-group-likely" name={group.likely_match.name} /> : null}
            </View>
            <UnlistedGymGroupForm form={g.form} onChange={g.setForm} />
            <View className="gap-2.5">
              <Button
                testID="unlisted-publish"
                label={C.publish}
                height={48}
                disabled={!formOk || !survivor || writing}
                onPress={() => {
                  setGrantManager(true);
                  setPane({ kind: "publish" });
                }}
              />
              <Button
                testID="unlisted-merge"
                variant="secondary"
                label={C.merge}
                height={48}
                disabled={ticked.length === 0 || writing}
                onPress={() => setPane({ kind: "merge", existing: null })}
              />
              <Button
                testID="unlisted-rename"
                variant="ghost"
                label={C.rename}
                height={44}
                busy={g.busy === "rename"}
                disabled={!formOk || ticked.length === 0 || (writing && g.busy !== "rename")}
                onPress={() =>
                  void g.rename(
                    ticked.map((e) => e.gym_id),
                    g.form,
                  )
                }
              />
            </View>
          </>
        )}
      </PageContainer>
    </>
  );
}
