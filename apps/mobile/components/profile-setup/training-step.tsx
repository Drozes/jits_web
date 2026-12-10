import * as React from "react";
import { InteractionManager, Platform } from "react-native";
import { Plate } from "@/components/ui/elo-system";
import { Button } from "@/components/ui/elo-system/button";
import { formatInstagramHandle } from "@jits/shared/utils";
import type { GymInstagramField } from "@/lib/profile-setup/gym-instagram";
import { isTrainingComplete } from "@/lib/profile-setup/validation";
import type { SetupSubmitOutcome } from "@/lib/profile-setup/use-setup-submit";
import { useInviterGym } from "@/lib/profile-setup/use-inviter-gym";
import { FREE_AGENT_OPTION, NEW_GYM_OPTION, type NewGymDraft, type SelectedGym, type WizardValues } from "./types";
import { EloField } from "./elo-form-field";
import { InstagramField } from "./instagram-field";
import { CityAutocomplete } from "./city-autocomplete";
import { GymPicker } from "./gym-picker";
import { HomeGymStatus, homeGymHelper, homeGymLabel } from "./home-gym-status";
import { NewGymSheet } from "./new-gym-sheet";
import { FROM_YOUR_LOCATION } from "@/lib/profile-setup/signup-location/use-signup-location";

const CITY_HELPER = "Required to activate your profile. The city you train in.";

/**
 * Whether first-time setup offers "Join {inviter} at {gym}" as a pinned
 * picker row. Owner decision 2026-12-10: keep it (spec 5.1). Set to false to
 * remove the row everywhere; nothing else depends on it.
 */
export const SHOW_INVITER_GYM_ROW = true;

/**
 * iOS fallback when a City search Modal's `onDismiss` never arrives: after
 * this long it counts as gone (the slide-out is about 300 ms).
 */
export const CITY_DISMISS_FALLBACK_MS = 1000;

interface TrainingStepProps {
  values: WizardValues;
  onChange: (patch: Partial<WizardValues>) => void;
  /** Resolves with the submit's outcome (a `GYM_EXISTS` refusal reopens the sheet). */
  onSubmit: (values: WizardValues) => Promise<SetupSubmitOutcome | void> | void;
  loading: boolean;
  isEditing: boolean;
  cities: string[];
  gymInstagram: GymInstagramField;
  /**
   * Drawn above City: the signup location card (spec addendum "location at
   * signup", jits-6mk1.10).
   */
  header?: React.ReactNode;
  /** The signup location card's hold on the City field (first-time setup only). */
  cityAssist?: CityAssist;
}

/** How the signup location card drives City (`useSignupLocation`). */
export interface CityAssist {
  /** Controlled City search: the card opens it focused on deny, timeout, no match or Type my city. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Neutral note above the City results for that opening. */
  hint: string | null;
  /** The label the device location filled in; City shows "From your location" while it holds it. */
  prefilledCity: string | null;
  /** The card shows: Get Started is drawn neutral so Use my location is the one red button. */
  quietSubmit: boolean;
  /**
   * Use my location just filled City: open the Home Gym picker on "In your
   * city" (board L1 phone 3) once no City search is up or animating out, then
   * call `onGymOpenHandled` (also when the request is dropped).
   */
  gymOpenPending?: boolean;
  onGymOpenHandled?: () => void;
}

interface SheetSession {
  key: number;
  typed: string;
  draft: NewGymDraft | null;
}

/**
 * "Where You Train", the final submitting step (spec 5.1, board P-GS-E1).
 * City comes first; Home Gym is disabled until City has a value (PM7, GS-1).
 * The gym picker searches `search_gyms`; "Use ... as a new gym" opens the New
 * gym sheet, whose draft is written only on Get Started (one atomic
 * `set_my_home_gym`). Picking a gym no longer fills City.
 */
export function TrainingStep(props: TrainingStepProps) {
  const { values, onChange, loading, isEditing, gymInstagram, cityAssist } = props;
  const fromLocation = !!cityAssist?.prefilledCity && values.city === cityAssist.prefilledCity;
  const canSubmit = isTrainingComplete(values) && !loading;
  const hasCity = !!values.city.trim();
  const inviter = useInviterGym(SHOW_INVITER_GYM_ROW && !isEditing);

  // One overlay (the picker's Modal) hosts both the search and the New gym
  // pane: it is open while either is wanted, so going from one to the other
  // (and Cancel back) never dismisses or presents a Modal (review B1).
  const [pickerOpen, setPickerOpen] = React.useState(false);
  // The app opened the picker itself (location auto-open): no keyboard, so
  // the "In your city" rows stay in view (review N3). A manual open focuses.
  const [autoOpened, setAutoOpened] = React.useState(false);
  const onPickerOpenChange = React.useCallback((open: boolean) => {
    setAutoOpened(false);
    setPickerOpen(open);
  }, []);
  const [sheet, setSheet] = React.useState<SheetSession | null>(null);
  const overlayOpen = pickerOpen || !!sheet;
  const openSheet = (typed: string, draft: NewGymDraft | null) =>
    setSheet((s) => ({ key: (s?.key ?? 0) + 1, typed, draft }));

  const pickGym = (gym: SelectedGym) => {
    // Each gym brings its own stored handle; a typed one never carries over.
    onChange({ gymId: gym.id, gym, newGym: null, gymInstagram: formatInstagramHandle(gym.instagramHandle) });
  };
  const pickFreeAgent = () => onChange({ gymId: FREE_AGENT_OPTION, gym: null, newGym: null, gymInstagram: "" });

  /** Back to the search pane (the query is kept), or close the overlay. */
  const closeSheet = (backToSearch: boolean) => {
    setAutoOpened(false);
    setPickerOpen(backToSearch);
    setSheet(null);
  };

  const sheetPane = (session: SheetSession) => (
    <NewGymSheet
      key={session.key}
      typed={session.typed}
      stepCity={values.city}
      draft={session.draft}
      // From the picker: back to the search. From a stored draft: close.
      onCancel={() => closeSheet(!session.draft)}
      onUseDraft={(draft) => {
        onChange({ gymId: NEW_GYM_OPTION, gym: null, newGym: draft, gymInstagram: "" });
        closeSheet(false);
      }}
      onUseExisting={(gym) => {
        pickGym(gym);
        closeSheet(false);
      }}
    />
  );

  // The City search Modal is on screen or still animating out. iOS refuses
  // to present a Modal while another one is dismissing (the J3 B1 lesson),
  // so the auto-opened gym picker waits for the City Modal's onDismiss.
  const [cityModalUp, setCityModalUp] = React.useState(false);
  const cityOpen = !!cityAssist?.open;
  React.useEffect(() => {
    if (cityOpen) {
      setCityModalUp(true);
      return;
    }
    if (Platform.OS !== "ios") {
      setCityModalUp(false);
      return;
    }
    const fallback = setTimeout(() => setCityModalUp(false), CITY_DISMISS_FALLBACK_MS);
    return () => clearTimeout(fallback);
  }, [cityOpen]);
  const onCityOpenChange = cityAssist?.onOpenChange;
  const onCityDismiss = React.useCallback(() => setCityModalUp(false), []);

  // Board L1 phone 3 (owner decision 2026-12-10): after Use my location fills
  // City, Home Gym opens on "In your city". Dropped when the athlete has
  // since changed City or already picked a gym.
  const gymOpenPending = !!cityAssist?.gymOpenPending;
  const onGymOpenHandled = cityAssist?.onGymOpenHandled;
  const prefilledCity = cityAssist?.prefilledCity ?? null;
  const gymChosen = !!values.gymId;
  React.useEffect(() => {
    if (!gymOpenPending || cityOpen || cityModalUp) return;
    if (!hasCity || values.city !== prefilledCity || gymChosen || overlayOpen) {
      onGymOpenHandled?.();
      return;
    }
    const task = InteractionManager.runAfterInteractions(() => {
      onGymOpenHandled?.();
      setAutoOpened(true);
      setPickerOpen(true);
    });
    return () => task.cancel();
  }, [gymOpenPending, cityOpen, cityModalUp, hasCity, values.city, prefilledCity, gymChosen, overlayOpen, onGymOpenHandled]);

  const submit = async () => {
    const res = await props.onSubmit(values);
    if (res && !res.ok && res.code === "GYM_EXISTS" && values.newGym) openSheet(values.newGym.typed, values.newGym);
  };

  return (
    <Plate className="gap-5">
      {props.header}

      <EloField label="City" helper={fromLocation ? FROM_YOUR_LOCATION : CITY_HELPER}>
        <CityAutocomplete
          value={values.city}
          onChange={(v) => onChange({ city: v })}
          suggestions={props.cities}
          testID="setup-city"
          open={cityAssist?.open}
          onOpenChange={onCityOpenChange}
          hint={cityAssist?.hint}
          onDismiss={cityAssist ? onCityDismiss : undefined}
        />
      </EloField>

      <EloField label="Home Gym" helper={homeGymHelper(values, hasCity)}>
        <GymPicker
          value={values.gymId}
          displayLabel={homeGymLabel(values)}
          city={values.city}
          disabled={!hasCity}
          inviter={inviter}
          open={overlayOpen}
          onOpenChange={onPickerOpenChange}
          autoFocusSearch={!autoOpened}
          initialQuery={sheet?.typed ?? ""}
          pane={sheet ? { content: sheetPane(sheet), onBack: () => closeSheet(!sheet.draft) } : null}
          onPickGym={pickGym}
          onPickFreeAgent={pickFreeAgent}
          onNewGym={(typed) => openSheet(typed, null)}
        />
        <HomeGymStatus values={values} />
      </EloField>

      {gymInstagram.visible ? (
        <InstagramField
          label="Gym Instagram"
          placeholder="@gymhandle"
          helper={
            gymInstagram.readOnly ? "Already set for your gym. Only a gym manager can change it." : "Optional."
          }
          value={values.gymInstagram}
          onChange={(text) => onChange({ gymInstagram: text })}
          readOnly={gymInstagram.readOnly}
          testID="setup-gym-instagram"
        />
      ) : null}

      <Button
        testID="setup-submit"
        label={loading ? "Saving..." : isEditing ? "Save Changes" : "Get Started"}
        variant={cityAssist?.quietSubmit ? "secondary" : "primary"}
        onPress={() => void submit()}
        disabled={!canSubmit}
        busy={loading}
      />

    </Plate>
  );
}
