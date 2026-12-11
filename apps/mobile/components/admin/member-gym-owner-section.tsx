import * as React from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { Button } from "@/components/ui/elo-system/button";
import { Plate } from "@/components/ui/elo-system";
import { SearchSelect } from "@/components/ui/search-select";
import { toast } from "@/components/ui/toast";
import { useManagedGyms } from "@/lib/admin/use-managed-gyms";
import { useListedGymSearch } from "@/lib/admin/use-listed-gym-search";
import { supabase } from "@/lib/supabase/client";
import { addGymManager, removeGymManager } from "@jits/shared/api/mutations";
import { formatGymCityLabel } from "@jits/shared/gyms";
import type { AdminAthlete, AdminManagedGym } from "@jits/shared/api/queries";

export const GYM_OWNER_SEARCH_HINT = "Type at least 2 letters to search listed gyms.";
export const GYM_OWNER_SEARCH_ERROR = "Couldn't search gyms. Try again.";

/**
 * Gym-owner (gym_managers) manager for one selected member. Lists the gyms the
 * member owns (with revoke) and a gym picker to grant a new one. The picker
 * searches listed gyms on the server (`search_gyms` with listed-only, as the
 * merge picker does), never a full gym list (jits-jtqh); results exclude
 * already-owned gyms, and the owned list reloads after every grant/revoke.
 * Any admin can use this (the server gates on is_admin()).
 */
export function MemberGymOwnerSection({ member }: { member: AdminAthlete }) {
  const { gyms: managed, isLoading, reload } = useManagedGyms(member.id);
  const [pending, setPending] = React.useState<{ id: string; name: string } | null>(null);
  const pendingGymId = pending?.id ?? "";
  const [busy, setBusy] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const search = useListedGymSearch(query, null);

  const managedIds = React.useMemo(
    () => new Set(managed.map((g) => g.gym_id)),
    [managed],
  );
  const available = React.useMemo(
    () =>
      search.results
        .filter((g) => !managedIds.has(g.id))
        .map((g) => ({
          label: g.name,
          value: g.id,
          subtitle: formatGymCityLabel(g.city_label) ?? undefined,
        })),
    [search.results, managedIds],
  );
  const pickGym = (id: string) => {
    const row = search.results.find((g) => g.id === id);
    if (row) setPending({ id: row.id, name: row.name });
  };

  // Reset the pending pick when switching members.
  React.useEffect(() => setPending(null), [member.id]);

  const handleAdd = React.useCallback(async () => {
    if (!pendingGymId) return;
    setBusy(true);
    const result = await addGymManager(supabase, {
      gymId: pendingGymId,
      athleteId: member.id,
    });
    setBusy(false);
    if (result.ok) {
      toast.success(`${member.display_name} is now a gym owner`);
      setPending(null);
      reload();
    } else {
      toast.error(result.error.message);
    }
  }, [pendingGymId, member.id, member.display_name, reload]);

  const handleRemove = React.useCallback(
    (gym: AdminManagedGym) => {
      Alert.alert(
        "Remove gym owner?",
        `Remove ${member.display_name} as owner of ${gym.gym_name}?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: async () => {
              const result = await removeGymManager(supabase, {
                gymId: gym.gym_id,
                athleteId: member.id,
              });
              if (result.ok) {
                toast.success(`Removed from ${gym.gym_name}`);
                reload();
              } else {
                toast.error(result.error.message);
              }
            },
          },
        ],
      );
    },
    [member.id, member.display_name, reload],
  );

  return (
    <Plate className="gap-4">
      <Text className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l">
        GYM OWNERSHIP
      </Text>

      {isLoading ? null : managed.length > 0 ? (
        <View className="gap-3">
          {managed.map((g) => (
            <View
              key={g.gym_id}
              className="flex-row items-center justify-between gap-3"
            >
              <View className="flex-1 min-w-0">
                <Text
                  className="font-body text-body text-ink"
                  numberOfLines={1}
                >
                  {g.gym_name}
                </Text>
                {g.city ? (
                  <Text
                    className="font-mono tabular-nums text-micro text-ink-3"
                    numberOfLines={1}
                  >
                    {g.city}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={() => handleRemove(g)}
                accessibilityRole="button"
                className="px-3 py-2 rounded-md border border-hairline active:bg-surface-4"
              >
                <Text className="font-mono tabular-nums text-micro text-negative uppercase tracking-caps-l">
                  REMOVE
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : (
        <Text className="font-body text-body text-ink-3">
          Not a gym owner yet.
        </Text>
      )}

      <View className="gap-2">
        <Text className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l">
          ADD GYM
        </Text>
        <SearchSelect
          testID="admin-gym-owner-gym"
          value={pendingGymId}
          displayLabel={pending?.name}
          onSelect={pickGym}
          options={available}
          onQueryChange={setQuery}
          loading={search.loading}
          errorText={search.failed ? GYM_OWNER_SEARCH_ERROR : undefined}
          placeholder="Select a gym"
          title="Gyms"
          searchPlaceholder="Search listed gyms"
          emptyHint={GYM_OWNER_SEARCH_HINT}
          noMatchesText={query.length < 2 ? GYM_OWNER_SEARCH_HINT : "No listed gyms match."}
        />
        <Button
          variant="secondary"
          label={busy ? "Saving…" : "Make Gym Owner"}
          height={44}
          disabled={busy || !pendingGymId}
          onPress={handleAdd}
        />
      </View>
    </Plate>
  );
}
