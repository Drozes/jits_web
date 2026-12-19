/**
 * The Friends screen's Requests section (PFA Track 3, board SHIP-FR-07):
 * incoming requests (Accept / Decline) then the ones I sent (Requested,
 * Cancel). Rendered only while friend requests are on and there is at least
 * one open request; the friends list follows it.
 *
 * Decline opens a sheet with Decline and Decline and block. A decline is
 * never pushed to the requester. Every action is optimistic (the store) and
 * a failure shows the server's message as a toast.
 *
 * The decline sheet stays mounted from the moment it opens until it reports
 * `onClosed`, even when the optimistic decline empties the section: the
 * component then renders the sheet alone (at the same tree position), so it
 * animates closed normally instead of vanishing mid-flight. Screens render
 * this whenever friend requests are on and let it decide what to draw.
 */
import * as React from "react";
import { Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import type { FriendRequest } from "@jits/shared/api/friend-requests";
import { FormSheet } from "@/components/ui/form-sheet";
import { Button } from "@/components/ui/elo-system/button";
import { toast } from "@/components/ui/toast";
import {
  acceptRequest,
  cancelRequest,
  declineRequest,
  friendRequestErrorMessage,
} from "@/lib/friends/use-friend-requests";
import { noteBlocked, refreshBlocks } from "@/lib/moderation/block-store";
import { notifyFriendsChanged } from "@/lib/invites/use-friend-ids";
import { IncomingRequestRow, OutgoingRequestRow } from "./request-row";

export interface RequestsSectionProps {
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  /** A request was accepted: the friends list has a new row. */
  onFriendAdded?: () => void;
  /** Drawn under the rows, only while there are rows (the screen's next header). */
  footer?: React.ReactNode;
}

function SectionLabel({ label, count }: { label: string; count?: number }) {
  return (
    <View className="flex-row items-center justify-between">
      <Text accessibilityRole="header" className="font-mono text-caption tabular-nums uppercase tracking-caps-l text-ink-3">{label}</Text>
      {count != null ? <Text className="font-mono text-caption tabular-nums text-ink-3">{count}</Text> : null}
    </View>
  );
}

export function RequestsSection({ incoming, outgoing, onFriendAdded, footer }: RequestsSectionProps) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [declining, setDeclining] = React.useState<FriendRequest | null>(null);
  const [sheetBusy, setSheetBusy] = React.useState(false);
  // True from the sheet opening until it reports closed (not just `declining`).
  const [sheetMounted, setSheetMounted] = React.useState(false);
  const openDecline = (r: FriendRequest) => {
    setDeclining(r);
    setSheetMounted(true);
  };
  const handleSheetClosed = React.useCallback(() => {
    setDeclining(null);
    setSheetMounted(false);
  }, []);
  // The sheet keeps the last name while it animates closed.
  const shownName = React.useRef("");
  if (declining) shownName.current = declining.displayName;

  const open = (r: FriendRequest) => router.push(`/athlete/${r.athleteId}` as Href);

  const accept = async (r: FriendRequest) => {
    setBusyId(r.athleteId);
    const res = await acceptRequest(r.athleteId);
    setBusyId(null);
    if (!res.ok) {
      toast.error(friendRequestErrorMessage(res.error));
      return;
    }
    notifyFriendsChanged();
    onFriendAdded?.();
  };

  const decline = async (block: boolean) => {
    const r = declining;
    if (!r) return;
    setSheetBusy(true);
    const res = await declineRequest(r.athleteId, block);
    setSheetBusy(false);
    setDeclining(null);
    if (!res.ok) {
      toast.error(friendRequestErrorMessage(res.error));
      return;
    }
    // The server confirmed the block: hide them everywhere at once, then re-read.
    if (block && res.data.blocked) noteBlocked(r.athleteId, r.displayName);
    if (block) void refreshBlocks();
  };

  const cancel = async (r: FriendRequest) => {
    setBusyId(r.athleteId);
    const res = await cancelRequest(r.athleteId);
    setBusyId(null);
    if (!res.ok) toast.error(friendRequestErrorMessage(res.error));
  };

  const hasRows = incoming.length > 0 || outgoing.length > 0;
  if (!hasRows && !sheetMounted) return null;

  return (
    <>
      {hasRows ? (
        <View className="gap-4">
          <View testID="friend-requests-section" className="gap-4 pb-2">
            {incoming.length > 0 ? (
              <View className="gap-2">
                <SectionLabel label="Requests" count={incoming.length} />
                {incoming.map((r) => (
                  <IncomingRequestRow
                    key={r.requestId}
                    request={r}
                    busy={busyId === r.athleteId}
                    onOpen={() => open(r)}
                    onAccept={() => void accept(r)}
                    onDecline={() => openDecline(r)}
                  />
                ))}
              </View>
            ) : null}
            {outgoing.length > 0 ? (
              <View className="gap-2">
                <SectionLabel label="Sent" />
                {outgoing.map((r) => (
                  <OutgoingRequestRow
                    key={r.requestId}
                    request={r}
                    busy={busyId === r.athleteId}
                    onOpen={() => open(r)}
                    onCancel={() => void cancel(r)}
                  />
                ))}
              </View>
            ) : null}
          </View>
          {footer}
        </View>
      ) : null}
      <FormSheet open={declining !== null} busy={sheetBusy} onClosed={handleSheetClosed}>
        <View testID="friend-request-decline-sheet" className="gap-4 px-4 pb-8 pt-2">
          <Text accessibilityRole="header" className="font-heading text-title-l text-ink" numberOfLines={2}>
            {shownName.current}
          </Text>
          <Text className="font-body text-body leading-relaxed text-ink-2">They won't be told.</Text>
          <View className="gap-2">
            <Button
              testID="friend-request-decline-only"
              variant="secondary"
              label="Decline"
              busy={sheetBusy}
              onPress={() => void decline(false)}
            />
            <Button
              testID="friend-request-decline-block"
              variant="ghost"
              label="Decline and block"
              disabled={sheetBusy}
              onPress={() => void decline(true)}
            />
          </View>
        </View>
      </FormSheet>
    </>
  );
}
