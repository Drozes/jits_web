import * as React from "react";
import { Text, View } from "react-native";
import { Button } from "@/components/ui/elo-system/button";
import type { Relationship } from "@jits/shared/api/friend-requests";
import type { RelationshipAction } from "@/lib/athlete/use-relationship";
import { RelationshipSheet, type RelationshipSheetMode } from "./relationship-sheet";

export const RELATIONSHIP_COPY = {
  add: "Add friend",
  cantRequest: "You can't send a request right now.",
  requested: "Requested",
  requestedNote: "TAP TO CANCEL",
  accept: "Accept",
  decline: "Decline",
  friends: "Friends",
  friendsNote: "MORE",
} as const;

interface RelationshipButtonProps {
  relationship: Relationship | null;
  /** The athlete's name (the Decline and block confirm title). */
  athleteName: string;
  busy: boolean;
  onAction: (action: RelationshipAction) => void;
}

function Note({ children }: { children: string }) {
  return <Text className="font-mono-medium text-micro text-ink-3 tracking-caps tabular-nums">{children}</Text>;
}

/**
 * The friend button on another athlete's profile (PFA M-1, boards SHIP-FR-04,
 * 05, 06 and 17). Red only for `none` (with a request allowed) and
 * `incoming`'s Accept; Requested, Friends and Decline are secondary and open
 * a sheet (Decline offers Decline, or Decline and block). Hidden
 * while the flag is off, on your own profile and for a block you made.
 */
export function RelationshipButton({ relationship: rel, athleteName, busy, onAction }: RelationshipButtonProps) {
  const [sheet, setSheet] = React.useState<RelationshipSheetMode | null>(null);
  if (!rel || !rel.enabled || rel.status === "self" || rel.status === "blocked") return null;

  let body: React.ReactNode;
  if (rel.status === "incoming") {
    body = (
      <View className="flex-row gap-2">
        <Button testID="athlete-relationship-accept" className="flex-1" label={RELATIONSHIP_COPY.accept} busy={busy} onPress={() => onAction("accept")} />
        <Button testID="athlete-relationship-decline" className="flex-1" variant="secondary" label={RELATIONSHIP_COPY.decline} disabled={busy} onPress={() => setSheet("decline")} />
      </View>
    );
  } else if (rel.status === "outgoing") {
    body = (
      <Button testID="athlete-relationship-requested" variant="secondary" label={RELATIONSHIP_COPY.requested} trailing={<Note>{RELATIONSHIP_COPY.requestedNote}</Note>} disabled={busy} onPress={() => setSheet("cancel")} />
    );
  } else if (rel.status === "friends") {
    body = (
      <Button testID="athlete-relationship-friends" variant="secondary" label={RELATIONSHIP_COPY.friends} trailing={<Note>{RELATIONSHIP_COPY.friendsNote}</Note>} disabled={busy} onPress={() => setSheet("unfriend")} />
    );
  } else if (rel.canRequest) {
    body = <Button testID="athlete-relationship-add" label={RELATIONSHIP_COPY.add} busy={busy} onPress={() => onAction("send")} />;
  } else {
    body = (
      <View className="gap-2">
        <Button testID="athlete-relationship-add" variant="secondary" label={RELATIONSHIP_COPY.add} disabled onPress={() => undefined} />
        <Text testID="athlete-relationship-cooldown" className="font-body text-small text-ink-2 text-center">
          {RELATIONSHIP_COPY.cantRequest}
        </Text>
      </View>
    );
  }

  return (
    <View testID="athlete-relationship">
      {body}
      <RelationshipSheet
        mode={sheet}
        athleteName={athleteName}
        onClose={() => setSheet(null)}
        onConfirm={(action) => {
          setSheet(null);
          onAction(action);
        }}
      />
    </View>
  );
}
