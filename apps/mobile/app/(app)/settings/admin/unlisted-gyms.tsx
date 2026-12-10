import * as React from "react";
import { ActivityIndicator, Alert, Text, View } from "react-native";
import { Redirect, useFocusEffect, useRouter, type Href } from "expo-router";
import type { GymMergeLogRow } from "@jits/shared/api/gyms";
import { AppHeader } from "@/components/layout/app-header";
import { PageContainer } from "@/components/layout/page-container";
import { Plate } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { UnlistedGymGroupRow } from "@/components/admin/unlisted-gym-group-row";
import { GymMergeRow } from "@/components/admin/gym-merge-row";
import { useAuth, useIsAdmin } from "@/lib/auth/hooks";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useUnlistedGymQueue, type KeptManager } from "@/lib/admin/use-unlisted-gym-queue";
import { UNLISTED_GYMS_COPY as C } from "@/lib/admin/unlisted-gyms-copy";

/** AQ-11's confirm, then `onConfirm` on Undo only. */
function confirmUndo(onConfirm: () => void) {
  Alert.alert(C.undoTitle, undefined, [
    { text: C.cancel, style: "cancel" },
    { text: C.undo, onPress: onConfirm },
  ]);
}

/** The B6 reviewer's condition: offer to remove a claimant who still manages the target. */
function confirmRemoveManager(kept: KeptManager, onConfirm: () => void) {
  Alert.alert(C.removeManagerTitle(kept.name), C.removeManagerBody(kept.name, kept.targetName), [
    { text: C.keep, style: "cancel" },
    { text: C.removeManagerConfirm, style: "destructive", onPress: onConfirm },
  ]);
}

function SectionLabel({ children, right }: { children: string; right?: string }) {
  return (
    <View className="flex-row items-center justify-between">
      <Text accessibilityRole="header" className="font-mono tabular-nums text-micro uppercase tracking-caps-l text-ink-3">
        {children}
      </Text>
      {right ? <Text className="font-mono tabular-nums text-micro uppercase tracking-caps-l text-ink-3">{right}</Text> : null}
    </View>
  );
}

/**
 * Admin > Unlisted gyms (jits-6mk1.7; spec 5.5 item 2, AQ-1 to AQ-6 and
 * AQ-11, board P-GS-E3 frame 1): the clustered queue, most athletes first,
 * and Recent merges with Undo. Self-guarded like the other admin screens: a
 * non-admin, or one the server refuses, is redirected and the admin RPCs are
 * never called for them. Re-reads on focus, so a publish or merge in group
 * detail shows here on the way back.
 */
export default function AdminUnlistedGymsScreen() {
  const { isLoading: authLoading } = useAuth();
  const isAdmin = useIsAdmin();
  const tokens = useThemedTokens();
  const router = useRouter();
  const q = useUnlistedGymQueue(isAdmin);

  // Re-read when the screen regains focus (not on the first focus: the hook reads on mount).
  const focused = React.useRef(false);
  const { reload } = q;
  useFocusEffect(
    React.useCallback(() => {
      if (focused.current) reload();
      focused.current = true;
    }, [reload]),
  );

  if ((!authLoading && !isAdmin) || q.notAdmin) return <Redirect href="/" />;

  const athletes = q.groups.reduce((n, g) => n + g.athlete_count, 0);
  const undo = async (row: GymMergeLogRow) => {
    const kept = await q.undo(row);
    if (kept) confirmRemoveManager(kept, () => void q.removeManager(kept));
  };
  const writing = q.undoingId !== null || q.removingManager;

  return (
    <>
      <AppHeader title={C.title} back />
      <PageContainer noTabBar contentContainerStyle={{ paddingTop: 24, gap: 24 }}>
        {/* Spinner on the first load only; a re-read keeps the list on screen. */}
        {q.isLoading && q.groups.length === 0 && q.merges.length === 0 && !q.loadFailed ? (
          <View className="items-center py-16">
            <ActivityIndicator testID="unlisted-loading" color={tokens.textTertiary} />
          </View>
        ) : (
          <>
            <View className="gap-2.5">
              <SectionLabel right={q.loadFailed ? undefined : C.summary(q.groups.length, athletes)}>{C.title}</SectionLabel>
              <Text className="font-body text-small text-ink-2">{C.intro}</Text>
              {q.loadFailed ? (
                <Plate variant="loss" className="gap-3">
                  <Text className="font-body text-body text-ink">{C.failed}</Text>
                  <Button testID="unlisted-retry" variant="secondary" label={C.retry} height={36} className="self-start" onPress={q.reload} />
                </Plate>
              ) : q.groups.length === 0 ? (
                <Plate>
                  <Text testID="unlisted-empty" className="font-body text-body text-ink-2">
                    {C.empty}
                  </Text>
                </Plate>
              ) : (
                q.groups.map((g) => (
                  <UnlistedGymGroupRow
                    key={g.group_id}
                    group={g}
                    onPress={() => router.push(`/settings/admin/unlisted-gyms/${g.group_id}` as Href)}
                  />
                ))
              )}
            </View>

            {q.mergesFailed || q.merges.length > 0 ? (
            <View className="gap-2.5">
              <SectionLabel>{C.recentMerges}</SectionLabel>
              {q.mergesFailed ? (
                <Button testID="unlisted-merges-retry" variant="secondary" label={C.retry} height={36} className="self-start" onPress={q.reload} />
              ) : q.merges.length > 0 ? (
                <Plate className="overflow-hidden p-0">
                  {q.merges.map((row, i) => (
                    <View key={row.merge_log_id}>
                      {i > 0 ? <View className="h-px bg-hairline-faint" /> : null}
                      <GymMergeRow
                        row={row}
                        busy={q.undoingId === row.merge_log_id}
                        locked={writing && q.undoingId !== row.merge_log_id}
                        onUndo={() => confirmUndo(() => void undo(row))}
                      />
                    </View>
                  ))}
                </Plate>
              ) : null}
            </View>
            ) : null}

            <Button testID="unlisted-refresh" variant="secondary" label={C.refresh} height={36} className="self-start" onPress={q.reload} />
          </>
        )}
      </PageContainer>
    </>
  );
}
