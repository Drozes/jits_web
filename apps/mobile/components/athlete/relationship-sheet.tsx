import * as React from "react";
import { Text, View } from "react-native";
import { FormSheet } from "@/components/ui/form-sheet";
import { Button } from "@/components/ui/elo-system/button";
import { useEverTrue } from "@/components/moderation/athlete-moderation-sheet";
import { MODERATION_COPY } from "@/lib/moderation/moderation-copy";
import type { RelationshipAction } from "@/lib/athlete/use-relationship";

/** `decline`: Decline or Decline and block (board SHIP-FR-17); `block` is that block's confirm step. */
export type RelationshipSheetMode = "cancel" | "unfriend" | "decline" | "block";

export const RELATIONSHIP_SHEET_COPY = {
  cancel: "Cancel request",
  unfriend: "Unfriend",
  decline: "Decline",
  declineBlock: "Decline and block",
} as const;

interface RelationshipSheetProps {
  /** Null: closed. */
  mode: RelationshipSheetMode | null;
  /** The athlete's name for the block confirm title. */
  athleteName: string;
  onClose: () => void;
  onConfirm: (action: RelationshipAction) => void;
}

/**
 * The sheet behind Requested (`Cancel request`), Friends (`Unfriend`) and an
 * incoming request's Decline (`Decline`, or `Decline and block` through the
 * same confirm step as Block athlete in the More menu). Mounted on first open
 * only; a swipe, the backdrop or Android back closes it. Destructive actions
 * are outlines (`destructive`), never a second red fill.
 */
export function RelationshipSheet(props: RelationshipSheetProps) {
  const used = useEverTrue(props.mode !== null);
  return used ? <RelationshipSheetBody {...props} /> : null;
}

function RelationshipSheetBody({ mode, athleteName, onClose, onConfirm }: RelationshipSheetProps) {
  // The content stays on its last mode while the sheet animates closed.
  const [shown, setShown] = React.useState<RelationshipSheetMode>(mode ?? "cancel");
  React.useEffect(() => {
    if (mode) setShown(mode);
  }, [mode]);

  let body: React.ReactNode;
  if (shown === "decline") {
    body = (
      <View testID="athlete-relationship-sheet" className="px-4 pb-8 pt-2 gap-2">
        <Button testID="athlete-relationship-decline-confirm" variant="secondary" label={RELATIONSHIP_SHEET_COPY.decline} onPress={() => onConfirm("decline")} />
        <Button testID="athlete-relationship-decline-block" variant="destructive" label={RELATIONSHIP_SHEET_COPY.declineBlock} onPress={() => setShown("block")} />
      </View>
    );
  } else if (shown === "block") {
    body = (
      <View testID="athlete-relationship-sheet" className="px-4 pb-8 pt-2 gap-4">
        <Text accessibilityRole="header" className="font-heading text-title-l text-ink">
          {MODERATION_COPY.blockTitle(athleteName)}
        </Text>
        <Text className="font-body text-body text-ink-2 leading-relaxed">{MODERATION_COPY.blockBody}</Text>
        <View className="gap-2">
          <Button testID="athlete-relationship-block-confirm" variant="destructive" label={RELATIONSHIP_SHEET_COPY.declineBlock} onPress={() => onConfirm("decline_block")} />
          <Button testID="athlete-relationship-block-cancel" variant="ghost" height={44} label={MODERATION_COPY.cancel} onPress={onClose} />
        </View>
      </View>
    );
  } else {
    body = (
      <View testID="athlete-relationship-sheet" className="px-4 pb-8 pt-2 gap-2">
        <Button
          testID={shown === "cancel" ? "athlete-relationship-cancel" : "athlete-relationship-unfriend"}
          variant="destructive"
          label={RELATIONSHIP_SHEET_COPY[shown]}
          onPress={() => onConfirm(shown)}
        />
      </View>
    );
  }

  return (
    <FormSheet open={mode !== null} busy={false} onClosed={onClose}>
      {body}
    </FormSheet>
  );
}
