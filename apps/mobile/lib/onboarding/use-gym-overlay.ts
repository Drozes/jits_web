import * as React from "react";
import { InteractionManager, Platform } from "react-native";
import type { NewGymDraft } from "@/components/profile-setup/types";

/** iOS onDismiss can be skipped; this long after the City search closes, treat it as gone. */
export const CITY_DISMISS_FALLBACK_MS = 1000;

/** Where the New gym sheet was opened from: it decides where Cancel goes. */
export type SheetOrigin = "search" | "row" | "draft";

export interface SheetSession {
  key: number;
  typed: string;
  draft: NewGymDraft | null;
  origin: SheetOrigin;
}

interface AutoOpen {
  /** Use my location just filled City (`useSignupLocation().gymOpenPending`). */
  pending: boolean;
  handled: () => void;
  /** The City search is open (controlled). */
  cityOpen: boolean;
  /** Still the city the location filled, and no gym chosen yet. */
  stillWanted: boolean;
}

/**
 * One overlay (the gym search's Modal) hosts both the search and the New gym
 * pane, as in the old training step: it is open while either is wanted, so
 * going from one to the other never dismisses or presents a Modal (iOS
 * refuses a present while another Modal is dismissing; review B1). The
 * on-screen "Add a gym that isn't listed" row opens the overlay straight on
 * the sheet. After Use my location fills City, the search opens on "In your
 * city" once no City search is up or animating out (owner decision
 * 2026-12-10).
 */
export function useGymOverlay(auto: AutoOpen) {
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [autoOpened, setAutoOpened] = React.useState(false);
  const [sheet, setSheet] = React.useState<SheetSession | null>(null);
  const open = pickerOpen || !!sheet;

  const onOpenChange = React.useCallback((next: boolean) => {
    setAutoOpened(false);
    setPickerOpen(next);
    if (!next) setSheet(null);
  }, []);
  const openSheet = React.useCallback((typed: string, draft: NewGymDraft | null, origin: SheetOrigin) => {
    setAutoOpened(false);
    setSheet((s) => ({ key: (s?.key ?? 0) + 1, typed, draft, origin }));
  }, []);
  /** Cancel: back to the search when it came from there, else close. */
  const closeSheet = React.useCallback((backToSearch: boolean) => {
    setAutoOpened(false);
    setPickerOpen(backToSearch);
    setSheet(null);
  }, []);

  const [cityModalUp, setCityModalUp] = React.useState(false);
  React.useEffect(() => {
    if (auto.cityOpen) return void setCityModalUp(true);
    if (Platform.OS !== "ios") return void setCityModalUp(false);
    const fallback = setTimeout(() => setCityModalUp(false), CITY_DISMISS_FALLBACK_MS);
    return () => clearTimeout(fallback);
  }, [auto.cityOpen]);
  const onCityDismiss = React.useCallback(() => setCityModalUp(false), []);

  const { pending, handled, cityOpen, stillWanted } = auto;
  React.useEffect(() => {
    if (!pending || cityOpen || cityModalUp) return;
    if (!stillWanted || open) return void handled();
    const task = InteractionManager.runAfterInteractions(() => {
      handled();
      setAutoOpened(true);
      setPickerOpen(true);
    });
    return () => task.cancel();
  }, [pending, cityOpen, cityModalUp, stillWanted, open, handled]);

  return { open, autoOpened, sheet, onOpenChange, openSheet, closeSheet, onCityDismiss };
}
