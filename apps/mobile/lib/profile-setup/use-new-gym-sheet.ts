import * as React from "react";
import { isValidInstagramInput } from "@jits/shared/utils";
import { newGymEntryProblem, titleCaseGymName } from "@jits/shared/gyms";
import { GYM_HINTS, logGymCityUnsupported, type GymPreviewListed } from "@jits/shared/api/gyms";
import type { NewGymDraft, SelectedGym } from "@/components/profile-setup/types";
import { supabase } from "@/lib/supabase/client";
import { loadCityDataset } from "./load-city-dataset";
import { tidyCapitals } from "./gym-copy";
import { useNewGymPreview } from "./use-new-gym-preview";

export interface NewGymSheetInput {
  /** What the athlete typed in the picker. */
  typed: string;
  /** The step's City: prefills the sheet's city when it is a list label. */
  stepCity: string;
  /** Reopening a stored draft (the field, or a `gym_exists` refusal at submit). */
  draft?: NewGymDraft | null;
}

/**
 * The New gym sheet's state and rules (spec 5.1 step 4), shared by the old
 * setup step's sheet (`components/profile-setup/new-gym-sheet.tsx`) and the
 * signup G·K sheet (`components/onboarding/new-gym-sheet-gk.tsx`), which only
 * lay it out differently. Name (title-cased suggestion), strict list city
 * prefilled from the step's City when it is a list label (never over one
 * already set), optional gym Instagram, "I own or coach here", the
 * `preview_new_gym` result and when "Use {name}" may be pressed. Mount the
 * sheet with a fresh `key` per opening so every session starts clean.
 */
export function useNewGymSheet({ typed, stepCity, draft }: NewGymSheetInput) {
  const [name, setName] = React.useState(() => draft?.name ?? titleCaseGymName(typed));
  // GS-12 only when the capitals were actually tidied (review S1): a name
  // typed as it should read gets no "you typed" note.
  const tidiedHelper =
    titleCaseGymName(typed) !== typed.trim().replace(/\s+/g, " ") ? tidyCapitals(typed) : undefined;
  const [cityLabel, setCityLabel] = React.useState(draft?.cityLabel ?? "");
  const [instagram, setInstagram] = React.useState(draft?.instagram ?? "");
  const [staffClaim, setStaffClaim] = React.useState(draft?.staffClaim ?? false);
  const [cityNoMatch, setCityNoMatch] = React.useState(false);

  // Prefill the strict city with the step's city only when it is a list label.
  React.useEffect(() => {
    if (draft?.cityLabel || !stepCity.trim()) return;
    let cancelled = false;
    void loadCityDataset().then((m) => {
      if (!cancelled && m.NA_CITIES.includes(stepCity.trim())) setCityLabel((c) => c || stepCity.trim());
    });
    return () => {
      cancelled = true;
    };
  }, [draft?.cityLabel, stepCity]);

  // PM9: log an unsupported city once per sheet session, with the last
  // unmatched text typed, when the session ends without a list city.
  const unmatched = React.useRef<string | null>(null);
  const latest = React.useRef({ name, cityLabel });
  latest.current = { name, cityLabel };
  React.useEffect(
    () => () => {
      const city = unmatched.current;
      if (city && !latest.current.cityLabel) {
        void logGymCityUnsupported(supabase, { cityText: city, gymName: latest.current.name.trim() || null });
      }
    },
    [],
  );

  const { preview, loading } = useNewGymPreview(name, cityLabel || null);
  // Decisions use only the preview for the CURRENT input; the cards may keep
  // showing the last one while the next is pending (no flicker).
  const fresh = loading ? null : preview;
  const localProblem = newGymEntryProblem(name, cityLabel || null);
  const nameProblem = localProblem === "gym_name_invalid" ? localProblem : fresh?.blocked;
  const nameError =
    nameProblem && nameProblem !== "city_required" && name.trim() ? GYM_HINTS[nameProblem].message : null;
  const instagramOk = isValidInstagramInput(instagram);
  const joining = !!preview?.join_match && !preview.listed_exact;
  // Disabled until the preview for this name and city arrives (review M1), so
  // a listed exact match or a blocked name is never skipped by a fast tap. A
  // FAILED preview (offline) does not block: the server checks again on submit.
  const canUse = !localProblem && !loading && !fresh?.blocked && !fresh?.listed_exact && instagramOk;

  const buildDraft = (joinName: string | null = null): NewGymDraft => ({
    name: name.trim(),
    cityLabel,
    instagram,
    staffClaim,
    joinName,
    typed,
  });
  /** A listed gym ("Use this") as the step's pick. */
  const listedGym = (g: GymPreviewListed): SelectedGym => ({
    id: g.id,
    name: g.name,
    cityLabel: g.city_label,
    listed: true,
    instagramHandle: g.instagram_handle,
  });

  /** City picked from the list: clears the no-match note. */
  const changeCity = (v: string) => {
    setCityLabel(v);
    setCityNoMatch(false);
  };
  /** A typed City query matched no list city (logged at the end, PM9). */
  const cityUnmatched = (q: string) => {
    unmatched.current = q;
    setCityNoMatch(true);
  };

  return {
    name,
    setName,
    tidiedHelper,
    cityLabel,
    changeCity,
    cityUnmatched,
    cityNoMatch,
    instagram,
    setInstagram,
    staffClaim,
    toggleStaffClaim: () => setStaffClaim((v) => !v),
    preview,
    loading,
    nameError,
    joining,
    canUse,
    buildDraft,
    listedGym,
  };
}
