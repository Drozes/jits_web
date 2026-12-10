/**
 * Build gate for the signup location card (jits-6mk1.10, spec
 * gym-signup-private-gyms "Addendum: location at signup").
 *
 * The card asks for location during signup, so the iOS permission dialog must
 * carry the purpose string that mentions signup (jits-6mk1.11). That string
 * lives in the binary's Info.plist, which an OTA cannot change, while this JS
 * reaches every 1.1 install over the air. So the gate reads the one signal an
 * OTA cannot fake: the native build number (`CFBundleVersion`, from
 * `expo-application`, linked since build 23). Build numbers are EAS-remote
 * `autoIncrement` and only go up; build 29 (1.1) is the last one without the
 * new string, so the first production build after this change is 30.
 *
 * Why not something else: `runtimeVersion` / `expo.version` is shared by
 * builds with and without the string (no version bump is needed for a
 * purpose string), `Constants.expoConfig` comes from the running update's
 * manifest (an OTA rewrites it), and there is no JS API that reads an
 * arbitrary Info.plist key.
 *
 * If the next production build is cut WITHOUT the 1.11 change, raise this
 * number (an OTA can do that). Setting it too low never crashes: the dialog
 * would just show the older going-live wording.
 *
 * Android has no purpose string (the system dialog is fixed text) and its
 * manifest already declares coarse and fine location, so the card is not
 * build-gated there. Development builds always show it (they are built from
 * the local app.json), web never does.
 */
export const SIGNUP_LOCATION_MIN_IOS_BUILD = 30;

export interface BuildInfo {
  os: string;
  /** `Application.nativeBuildVersion`, null when unknown. */
  buildNumber: string | null;
  isDev: boolean;
}

export function signupLocationBuildSupported({ os, buildNumber, isDev }: BuildInfo): boolean {
  if (os === "web") return false;
  if (isDev) return true;
  if (os === "android") return true;
  if (os !== "ios") return false;
  // CFBundleVersion may be dotted ("30.1"); the leading integer is the build.
  const n = Number.parseInt((buildNumber ?? "").trim(), 10);
  return Number.isSafeInteger(n) && n >= SIGNUP_LOCATION_MIN_IOS_BUILD;
}
