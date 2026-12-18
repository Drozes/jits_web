/**
 * Friends (jr_be spec 016, US6): live first, then by name. Remove goes
 * through a confirm sheet. Friendships come from accepted invites and, while
 * `friend_requests_enabled` is on, accepted friend requests (PFA Track 3):
 * the Requests section sits above the list whenever there is an open one.
 */
import * as React from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, Text, View } from "react-native";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import { getMyFriends, removeFriend, type FriendCard } from "@jits/shared/api/friends";
import { AppHeader } from "@/components/layout/app-header";
import { OpenChallenges } from "@/components/invite/open-challenges";
import { useAuth } from "@/lib/auth/hooks";
import { Avatar32, LivePill, Plate } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { supabase } from "@/lib/supabase/client";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useInvitesEnabled } from "@/lib/invites/use-invites-enabled";
import { notifyFriendsChanged } from "@/lib/invites/use-friend-ids";
import { useBlockState, withoutBlocked } from "@/lib/moderation/block-store";
import { useFriendRequests } from "@/lib/friends/use-friend-requests";
import { RequestsSection } from "@/components/friends/requests-section";

export default function FriendsScreen() {
  const router = useRouter();
  const tokens = useThemedTokens();
  const invitesOn = useInvitesEnabled();
  const { athlete } = useAuth();
  const requests = useFriendRequests(athlete?.id);
  const [friends, setFriends] = React.useState<FriendCard[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  // A block ends the friendship on the server; hide them before the re-read lands.
  const blockIds = useBlockState().ids;
  const visibleFriends = React.useMemo(
    () => (friends ? withoutBlocked(friends, (f) => f.athlete_id, blockIds) : friends),
    [friends, blockIds],
  );

  const load = React.useCallback(async () => {
    const res = await getMyFriends(supabase);
    if (res.ok) {
      setFriends(res.data);
      setError(null);
    } else {
      setError("Couldn't load your friends. Check your connection.");
    }
  }, []);

  // Open challenges re-read on every return too (created or withdrawn
  // elsewhere); the first focus is the mount, which already reads them.
  const [focusCount, setFocusCount] = React.useState(0);
  const focusedOnceRef = React.useRef(false);
  const refreshRequests = requests.refresh;
  useFocusEffect(
    React.useCallback(() => {
      void load();
      if (focusedOnceRef.current) void refreshRequests();
      if (focusedOnceRef.current) setFocusCount((n) => n + 1);
      focusedOnceRef.current = true;
    }, [load, refreshRequests]),
  );
  // Requests from blocked athletes never show (a block deletes them server-side).
  const incoming = React.useMemo(() => withoutBlocked(requests.incoming, (r) => r.athleteId, blockIds), [requests.incoming, blockIds]);
  const outgoing = React.useMemo(() => withoutBlocked(requests.outgoing, (r) => r.athleteId, blockIds), [requests.outgoing, blockIds]);

  const confirmRemove = (f: FriendCard) =>
    Alert.alert(`Remove ${f.display_name}?`, "You won't see when they're on the mat.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          const res = await removeFriend(supabase, f.athlete_id);
          if (res.ok) {
            setFriends((cur) => cur?.filter((x) => x.athlete_id !== f.athlete_id) ?? cur);
            notifyFriendsChanged();
          }
          else Alert.alert("Couldn't remove", "Check your connection and try again.");
        },
      },
    ]);

  return (
    <View className="flex-1 bg-surface">
      <AppHeader title="Friends" back backFallback={"/profile" as Href} />
      {error ? (
        <View className="gap-4 p-6">
          <Text accessibilityRole="alert" className="font-body text-callout text-ink-2">{error}</Text>
          <Button variant="secondary" label="Try again" onPress={() => void load()} />
        </View>
      ) : visibleFriends === null ? (
        <View className="items-center py-16">
          <ActivityIndicator color={tokens.textSecondary} accessibilityLabel="Loading friends" />
        </View>
      ) : (
        <FlatList
          data={visibleFriends}
          keyExtractor={(f) => f.athlete_id}
          contentContainerStyle={{ padding: 16, gap: 8 }}
          ListHeaderComponent={
            // Mounted whenever requests are on: the section draws itself only
            // while it has rows, but keeps its decline sheet up until it has
            // closed, even when that decline emptied the list.
            requests.enabled ? (
              <RequestsSection
                incoming={incoming}
                outgoing={outgoing}
                onFriendAdded={() => void load()}
                footer={
                  <View className="flex-row items-center justify-between">
                    <Text accessibilityRole="header" className="font-mono text-caption tabular-nums uppercase tracking-caps-l text-ink-3">
                      Friends
                    </Text>
                    <Text className="font-mono text-caption tabular-nums text-ink-3">{visibleFriends.length}</Text>
                  </View>
                }
              />
            ) : null
          }
          ListEmptyComponent={
            <Plate className="gap-4">
              <Text className="font-body text-callout text-ink leading-6">
                No friends yet. When someone accepts your invite, you're friends automatically.
              </Text>
              {invitesOn ? (
                <Button label="Invite a training partner" onPress={() => router.push("/invite/join" as Href)} />
              ) : null}
            </Plate>
          }
          ListFooterComponent={
            invitesOn ? (
              <View className="gap-4 pt-4">
                <OpenChallenges athleteId={athlete?.id ?? null} reloadKey={focusCount} />
                <Button variant="ghost" height={44} label="Got a challenge code?" onPress={() => router.push("/invite-code" as Href)} />
              </View>
            ) : null
          }
          renderItem={({ item }) => (
            <View className="flex-row items-center gap-3 rounded-sm bg-surface-2 px-3 py-3">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${item.display_name}${item.is_live ? ", on the mat" : ""}, ${item.current_elo} ELO`}
                onPress={() => router.push(`/athlete/${item.athlete_id}` as Href)}
                className="flex-1 flex-row items-center gap-3 active:opacity-70"
              >
                {/* Real photo first, cartoon avatar as the fallback. */}
                <Avatar32 name={item.display_name} photoUrl={item.profile_photo_url ?? item.avatar_url} />
                <View className="flex-1">
                  <Text className="font-heading text-callout text-ink" numberOfLines={1}>{item.display_name}</Text>
                  <Text className="font-mono text-small tabular-nums text-ink-3">{item.current_elo} ELO</Text>
                </View>
                {item.is_live ? <LivePill /> : null}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${item.display_name}`}
                hitSlop={8}
                onPress={() => confirmRemove(item)}
                className="px-2 py-1 active:opacity-70"
              >
                <Text className="font-heading text-caption uppercase tracking-caps-l text-ink-3">Remove</Text>
              </Pressable>
            </View>
          )}
        />
      )}
    </View>
  );
}
