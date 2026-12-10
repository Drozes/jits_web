/**
 * The signup location card's state (jits-6mk1.10, spec gym-signup-private-gyms
 * "Addendum: location at signup", boards P-GS-L1 and P-GS-L2).
 *
 * Runs once per signup, when the "Where you train" step first shows with an
 * empty City, and only on a build whose purpose string covers signup
 * (`build-gate.ts`). Lives in the wizard, so the card never comes back during
 * this signup (Back and forward again keeps the outcome).
 *
 * - Permission already granted: no card; one silent fix prefills City on a
 *   match, anything else leaves the field as it is.
 * - Askable (not granted, can ask again, location services on): the card.
 *   `Use my location` asks once (`readLocationOnce`, its 30 s prompt timeout
 *   and 10 s fix budget), reverse geocodes on the device (10 s budget) and
 *   matches a `na-cities` label. Match: City is prefilled (tagged From your
 *   location, still editable). Denied, timeout, error or no match: the City
 *   search opens focused with the neutral hint. `Type my city` does the same.
 * - Not askable (denied before, restricted) or services off: no card, never
 *   a link to Settings.
 * - Answered before on this device (`signup_location_asked`, set by either
 *   button): no card, so a remount or restart never asks twice.
 * - The City search only opens while the step is current (Back while
 *   locating never pops it later), and the whole attempt is capped at 45 s.
 * - After a Use my location tap fills City, `gymOpenPending` asks the step
 *   to open the Home Gym picker on "In your city" (board L1 phone 3, owner
 *   decision 2026-12-10). Never after the silent already-granted prefill:
 *   nothing was tapped, so nothing pops up.
 *
 * The fix is used once to find a city and is never stored or sent.
 */
import * as React from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import * as Location from "expo-location";
import { readLocationOnce } from "@/lib/invites/location";
import { readLocationPermission } from "@/lib/location/permission-cache";
import { loadCityDataset } from "@/lib/profile-setup/load-city-dataset";
import { signupLocationBuildSupported } from "./build-gate";
import { reportSignupLocationEvent, type SignupLocationEvent } from "./events";
import { matchPlacesToCity } from "./match-city";

/** Neutral hint above the City search on every way out of the card (L2). */
export const SIGNUP_CITY_HINT = "No problem. Type your city.";
/** City helper while City holds the prefilled label (L1 phone 3). */
export const FROM_YOUR_LOCATION = "From your location";
/** Budget for the OS reverse geocode (it is a network call on both OSes). */
export const GEOCODE_TIMEOUT_MS = 10_000;
/**
 * Hard cap on the whole Use my location attempt (prompt 30 s + fix 10 s +
 * geocode 10 s can in theory run past it): the buttons are never busy longer.
 */
export const REQUEST_LOCATION_TIMEOUT_MS = 45_000;
/**
 * One-shot device flag, set when the athlete answers the card (either
 * button). Once set the card never shows again on this device, even after the
 * wizard remounts or the app restarts: Android 11+ keeps `canAskAgain` true
 * after a first denial, so the OS state alone cannot stop a second prompt.
 */
export const SIGNUP_LOCATION_ASKED_KEY = "signup_location_asked";

function markAsked(): void {
  AsyncStorage.setItem(SIGNUP_LOCATION_ASKED_KEY, "1").catch(() => {});
}

/** True when the card was answered before, or when that cannot be read (fail closed: no card). */
async function alreadyAsked(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(SIGNUP_LOCATION_ASKED_KEY)) !== null;
  } catch {
    return true;
  }
}

/**
 * `idle`: not started. `off`: never shows (old build, not askable, services
 * off, city already set). `card`: the card shows. `locating`: Use my location
 * is in flight (the card stays, its button busy). `done`: finished either way.
 */
export type SignupLocationPhase = "idle" | "off" | "card" | "locating" | "done";

export interface SignupLocationState {
  phase: SignupLocationPhase;
  /** The card is drawn (askable and not yet answered, or in flight). */
  showCard: boolean;
  requestLocation: () => void;
  typeCity: () => void;
  /** Controlled open state of the City search. */
  cityOpen: boolean;
  setCityOpen: (open: boolean) => void;
  /** The hint for the current City search opening, else null. */
  cityHint: string | null;
  /** The label the device location filled in, else null. */
  prefilledCity: string | null;
  /**
   * Use my location just filled City: the step should open the Home Gym
   * picker once nothing else is on screen, then call `clearGymOpen`.
   */
  gymOpenPending: boolean;
  clearGymOpen: () => void;
}

interface Options {
  /** True once the training step shows in a first-time setup. */
  enabled: boolean;
  city: string;
  onCity: (label: string) => void;
}

const TIMED_OUT = Symbol("timed-out");

function within<T>(work: Promise<T>, ms: number): Promise<T | typeof TIMED_OUT> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    work,
    new Promise<typeof TIMED_OUT>((resolve) => {
      timer = setTimeout(() => resolve(TIMED_OUT), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** City label for a fix: the label, "unmatched", or "timeout" / "error". */
async function cityForFix(lat: number, lng: number): Promise<string | "unmatched" | "timeout" | "error"> {
  try {
    const places = await within(Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }), GEOCODE_TIMEOUT_MS);
    if (places === TIMED_OUT) return "timeout";
    const geo = await loadCityDataset();
    return matchPlacesToCity(places ?? [], geo.NA_CITIES) ?? "unmatched";
  } catch {
    return "error";
  }
}

async function servicesEnabled(): Promise<boolean> {
  try {
    return await Location.hasServicesEnabledAsync();
  } catch {
    return false;
  }
}

export function useSignupLocation({ enabled, city, onCity }: Options): SignupLocationState {
  const [phase, setPhase] = React.useState<SignupLocationPhase>("idle");
  const [cityOpen, setCityOpenState] = React.useState(false);
  const [cityHint, setCityHint] = React.useState<string | null>(null);
  const [prefilledCity, setPrefilledCity] = React.useState<string | null>(null);
  const [gymOpenPending, setGymOpenPending] = React.useState(false);

  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);
  const cityRef = React.useRef(city);
  cityRef.current = city;
  const onCityRef = React.useRef(onCity);
  onCityRef.current = onCity;
  const phaseRef = React.useRef(phase);
  phaseRef.current = phase;
  // Whether "Where you train" is the current step: a late outcome (Back
  // tapped while locating) must not pop the City search over another step.
  const enabledRef = React.useRef(enabled);
  enabledRef.current = enabled;
  React.useEffect(() => {
    if (enabled) return;
    setCityOpenState(false);
    setCityHint(null);
    // Leaving the step drops the picker request: coming back never pops it.
    setGymOpenPending(false);
  }, [enabled]);

  const report = (e: SignupLocationEvent) => reportSignupLocationEvent(e);

  /** Prefill only while City is still empty (the athlete may have typed meanwhile). */
  const prefill = (label: string): boolean => {
    if (!mounted.current || cityRef.current.trim()) return false;
    onCityRef.current(label);
    setPrefilledCity(label);
    return true;
  };

  const openSearch = () => {
    if (!mounted.current || !enabledRef.current) return;
    // Something the athlete already put in City wins: no search on top of it.
    if (cityRef.current.trim()) return;
    setCityHint(SIGNUP_CITY_HINT);
    setCityOpenState(true);
  };

  const finish = () => {
    if (mounted.current) setPhase("done");
  };

  // The one start-up check, when the step first shows.
  React.useEffect(() => {
    if (!enabled || phaseRef.current !== "idle") return;
    const supported = signupLocationBuildSupported({
      os: Platform.OS,
      buildNumber: Application.nativeBuildVersion,
      isDev: __DEV__,
    });
    if (!supported || cityRef.current.trim()) {
      setPhase("off");
      return;
    }
    setPhase("off");
    void (async () => {
      const perm = await readLocationPermission();
      if (!mounted.current) return;
      if (perm.granted) {
        // Spec flow 1: no card, one silent fix; any failure leaves City as is.
        if (!(await servicesEnabled())) return;
        const r = await readLocationOnce({ ask: false, fast: true });
        if (r.status !== "ok") return;
        const found = await cityForFix(r.reading.lat, r.reading.lng);
        if (found === "timeout" || found === "error") return;
        if (found === "unmatched") report("city_unmatched");
        else if (prefill(found)) report("city_matched");
        return;
      }
      if (!perm.canAskAgain) {
        report("skipped_not_askable");
        return;
      }
      if (await alreadyAsked()) return;
      if (!(await servicesEnabled()) || !mounted.current) return;
      if (cityRef.current.trim()) return;
      setPhase("card");
      report("card_shown");
    })();
  }, [enabled]);

  const requestLocation = React.useCallback(() => {
    if (phaseRef.current !== "card") return;
    phaseRef.current = "locating";
    setPhase("locating");
    markAsked();
    report("use_tapped");
    // Nothing reported or filled in once the overall cap has fired.
    let live = true;
    const emit = (e: SignupLocationEvent) => {
      if (live) report(e);
    };
    const attempt = async (): Promise<string | null> => {
      const r = await readLocationOnce({ ask: true, fast: true });
      if (r.status === "denied") {
        emit("permission_denied");
        return null;
      }
      if (r.status === "unavailable") {
        if (r.reason === "timeout") emit("timeout");
        return null;
      }
      emit("permission_granted");
      const found = await cityForFix(r.reading.lat, r.reading.lng);
      if (found === "timeout") emit("timeout");
      else if (found === "unmatched") emit("city_unmatched");
      return found === "timeout" || found === "unmatched" || found === "error" ? null : found;
    };
    void (async () => {
      let label: string | null = null;
      try {
        const out = await within(attempt(), REQUEST_LOCATION_TIMEOUT_MS);
        if (out === TIMED_OUT) report("timeout");
        else label = out;
      } catch {
        label = null;
      }
      live = false;
      if (label && prefill(label)) {
        report("city_matched");
        finish();
        // Board L1 phone 3: Home Gym opens on "In your city" next, but only
        // while this step is still the one on screen.
        if (enabledRef.current) setGymOpenPending(true);
        return;
      }
      finish();
      openSearch();
    })();
  }, []);

  const typeCity = React.useCallback(() => {
    if (phaseRef.current !== "card") return;
    phaseRef.current = "done";
    markAsked();
    report("type_tapped");
    finish();
    openSearch();
  }, []);

  const setCityOpen = React.useCallback((open: boolean) => {
    setCityOpenState(open);
    // The hint belongs to the opening the card started, not later ones.
    if (!open) setCityHint(null);
  }, []);

  const clearGymOpen = React.useCallback(() => setGymOpenPending(false), []);

  return {
    phase,
    showCard: phase === "card" || phase === "locating",
    requestLocation,
    typeCity,
    cityOpen,
    setCityOpen,
    cityHint,
    prefilledCity,
    gymOpenPending,
    clearGymOpen,
  };
}
