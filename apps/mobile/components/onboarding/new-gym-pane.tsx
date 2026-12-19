import * as React from "react";
import type { NewGymDraft, SelectedGym } from "@/components/profile-setup/types";
import type { SheetSession } from "@/lib/onboarding/use-gym-overlay";
import { NewGymSheetGk } from "./new-gym-sheet-gk";

interface NewGymPaneInput {
  sheet: SheetSession | null;
  city: string;
  closeSheet: (backToSearch: boolean) => void;
  onUseDraft: (draft: NewGymDraft) => void;
  onUseExisting: (gym: SelectedGym) => void;
}

/**
 * The New gym sheet (the G·K keyboard layout, `NewGymSheetGk`) as the gym
 * search overlay's `pane` (the old flow's pattern: no Modal handoff). Cancel
 * and Android back go back to the search when the sheet came from it, else
 * close the overlay. Fresh `key` per opening, so every session starts clean.
 */
export function newGymPane({ sheet, city, closeSheet, onUseDraft, onUseExisting }: NewGymPaneInput) {
  if (!sheet) return null;
  const cancel = () => closeSheet(sheet.origin === "search");
  return {
    onBack: cancel,
    content: (
      <NewGymSheetGk
        key={sheet.key}
        typed={sheet.typed}
        stepCity={city}
        draft={sheet.draft}
        onCancel={cancel}
        onUseDraft={(draft) => {
          onUseDraft(draft);
          closeSheet(false);
        }}
        onUseExisting={(gym) => {
          onUseExisting(gym);
          closeSheet(false);
        }}
      />
    ),
  };
}
