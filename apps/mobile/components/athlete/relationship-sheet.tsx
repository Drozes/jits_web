import * as React from "react";
import { View } from "react-native";
import { FormSheet } from "@/components/ui/form-sheet";
import { Button } from "@/components/ui/elo-system/button";
import { useEverTrue } from "@/components/moderation/athlete-moderation-sheet";

export type RelationshipSheetMode = "cancel" | "unfriend";

export const RELATIONSHIP_SHEET_COPY = {
  cancel: "Cancel request",
  unfriend: "Unfriend",
} as const;

interface RelationshipSheetProps {
  /** Null: closed. */
  mode: RelationshipSheetMode | null;
  onClose: () => void;
  onConfirm: (mode: RelationshipSheetMode) => void;
}

/**
 * The sheet behind Requested (`Cancel request`) and Friends (`Unfriend`).
 * Mounted on first open only; a swipe, the backdrop or Android back closes
 * it. The action is an outline (`destructive`), never a second red fill.
 */
export function RelationshipSheet(props: RelationshipSheetProps) {
  const used = useEverTrue(props.mode !== null);
  return used ? <RelationshipSheetBody {...props} /> : null;
}

function RelationshipSheetBody({ mode, onClose, onConfirm }: RelationshipSheetProps) {
  // The content stays on its last mode while the sheet animates closed.
  const [shown, setShown] = React.useState<RelationshipSheetMode>(mode ?? "cancel");
  React.useEffect(() => {
    if (mode) setShown(mode);
  }, [mode]);
  return (
    <FormSheet open={mode !== null} busy={false} onClosed={onClose}>
      <View testID="athlete-relationship-sheet" className="px-4 pb-8 pt-2 gap-2">
        <Button
          testID={shown === "cancel" ? "athlete-relationship-cancel" : "athlete-relationship-unfriend"}
          variant="destructive"
          label={RELATIONSHIP_SHEET_COPY[shown]}
          onPress={() => onConfirm(shown)}
        />
      </View>
    </FormSheet>
  );
}
