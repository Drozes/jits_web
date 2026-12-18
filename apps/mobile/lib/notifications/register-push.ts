/**
 * Push notification registration.
 *
 * Mirrors `apps/web/hooks/use-push-registration.ts` but uses the Expo Push
 * service. Steps:
 *   1. Ensure a default Android notification channel exists.
 *   2. Request permission (silently if already granted).
 *   3. Fetch the Expo push token (a physical iOS device; on Android an
 *      emulator with Google Play services also gets an FCM token).
 *   4. Persist the token via the shared `registerPushDevice` mutation.
 *   5. Best effort: record the device's time zone on that row
 *      (`setPushDeviceTimezone`, upload reminder quiet hours, jr_be-1m4s).
 *
 * Returns a discriminated `RegisterPushResult` so callers can surface a
 * meaningful error / log line. Does NOT throw on permission denial -- it just
 * returns `{ ok: false, reason: "permission_denied" }`.
 */
import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { darkTokens } from "../tokens";
import type { SupabaseClient } from "@supabase/supabase-js";
import { registerPushDevice, removePushDeviceByToken, setPushDeviceTimezone } from "@jits/shared/api/mutations";

/** The token this process registered for the signed-in athlete (for sign-out). */
let registeredToken: string | null = null;
/**
 * Bumped by every sign-out. A registration that started before a sign-out
 * and finishes after it must not store its token: the next sign-out would
 * then try to delete a row that belongs to the previous account.
 */
let signOutGeneration = 0;

/** Sign-out waits at most this long for the unregister write. */
export const UNREGISTER_PUSH_TIMEOUT_MS = 2_000;

/**
 * Sign-out: delete this device's push registration while the session can
 * still write it, so the previous athlete's pushes never reach the next
 * account on a shared device. Bounded (never blocks sign-out for long) and
 * never throws; a no-op when nothing was registered in this process.
 */
export async function unregisterPushDeviceOnSignOut(supabase: SupabaseClient): Promise<void> {
  signOutGeneration += 1;
  const token = registeredToken;
  registeredToken = null;
  if (!token) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      removePushDeviceByToken(supabase, token),
      new Promise((resolve) => {
        timer = setTimeout(resolve, UNREGISTER_PUSH_TIMEOUT_MS);
      }),
    ]);
  } catch {
    // Best effort: the row is left behind, as before this change.
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Test-only. */
export function __setRegisteredPushTokenForTests(token: string | null): void {
  registeredToken = token;
}

/** Test-only. */
export function __getRegisteredPushTokenForTests(): string | null {
  return registeredToken;
}

/**
 * `prompted` is true only when this call showed the OS permission prompt
 * (the permission was still askable), so callers can tell a fresh answer
 * from a silent re-check.
 */
export type RegisterPushResult =
  | { ok: true; token: string; prompted: boolean }
  | {
      ok: false;
      reason:
        | "not_a_device"
        | "permission_denied"
        | "no_project_id"
        | "token_failed"
        | "register_failed";
      message?: string;
      prompted: boolean;
    };

/**
 * The Android notification channel every push is posted to. The id MUST stay
 * "default": the jr_be push function sends `channelId: 'default'`
 * (jr_be-hfy), and a push to a channel that does not exist is dropped on
 * Android 8+.
 */
export const ANDROID_CHANNEL_ID = "default";

/**
 * Creates (or updates) the default Android channel; a no-op elsewhere.
 * Idempotent, so it runs at startup (`app/_layout.tsx`) as well as on
 * registration: the channel then exists before any push arrives even when
 * registration never ran.
 */
export async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: "Default",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    // Signal Red, the brand red (was Tailwind red-500). Android keeps an
    // existing channel's light color, so this reaches new installs only.
    lightColor: darkTokens.accentCta,
  });
}

async function ensurePermission(): Promise<{ granted: boolean; prompted: boolean }> {
  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === "granted") return { granted: true, prompted: false };
  // iOS shows the prompt only while undetermined. Android has a runtime
  // prompt only from 13 (API 33), shown while it can ask again; below 13 the
  // request resolves silently, so it never counts as a prompt.
  const androidPrompt =
    Platform.OS === "android" && Number(Platform.Version) >= 33 && existing.canAskAgain === true;
  const prompted = Platform.OS === "android" ? androidPrompt : existing.status === "undetermined";
  const { status } = await Notifications.requestPermissionsAsync();
  return { granted: status === "granted", prompted };
}

function deviceLabel(): string | undefined {
  const os = Device.osName ?? Platform.OS;
  const model = Device.modelName ?? "device";
  return `${os} - ${model}`;
}

/**
 * The device's IANA time zone, from Hermes Intl (no `expo-localization`: that
 * is a native module and would need a build). Undefined when Intl cannot
 * tell, and then nothing is sent (the server uses its default zone).
 */
export function deviceTimeZone(): string | undefined {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof tz === "string" && tz.trim().length > 0 ? tz : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Never fails registration: an older server without the column refuses the
 * write (PGRST204) and the reminder sweep then uses its default zone.
 */
async function recordTimeZone(supabase: SupabaseClient, athleteId: string, token: string): Promise<void> {
  const timezone = deviceTimeZone();
  if (!timezone) return;
  try {
    const res = await setPushDeviceTimezone(supabase, { athleteId, token, timezone });
    if (!res.ok) console.warn(`[push] time zone not recorded: ${res.error.message}`);
  } catch (err) {
    console.warn("[push] time zone not recorded", err);
  }
}

function resolveProjectId(): string | undefined {
  const fromExpoConfig = Constants?.expoConfig?.extra?.eas?.projectId as
    | string
    | undefined;
  const fromEasConfig = (Constants as { easConfig?: { projectId?: string } })
    ?.easConfig?.projectId;
  return fromExpoConfig ?? fromEasConfig;
}

export async function registerForPushNotifications(
  supabase: SupabaseClient,
  athleteId: string,
): Promise<RegisterPushResult> {
  const generation = signOutGeneration;
  // iOS simulators cannot get a push token. Android emulators with Google
  // Play services can (FCM), so they register like a device (jits-mafl.1).
  if (!Device.isDevice && Platform.OS !== "android") {
    return { ok: false, reason: "not_a_device", prompted: false };
  }

  await ensureAndroidChannel();

  const { granted, prompted } = await ensurePermission();
  if (!granted) return { ok: false, reason: "permission_denied", prompted };

  const projectId = resolveProjectId();

  let token: string;
  try {
    const tokenResponse = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();
    token = tokenResponse.data;
  } catch (err) {
    return {
      ok: false,
      // `no_project_id` only when there was genuinely no project id to pass;
      // any other failure (no FCM config, network, Play services) is the
      // token fetch itself.
      reason: projectId ? "token_failed" : "no_project_id",
      message: err instanceof Error ? err.message : String(err),
      prompted,
    };
  }

  const result = await registerPushDevice(supabase, {
    athleteId,
    platform: "expo",
    token,
    deviceLabel: deviceLabel(),
  });

  if (!result.ok) {
    return {
      ok: false,
      reason: "register_failed",
      message: result.error.message,
      prompted,
    };
  }

  // Signed out while this was in flight: the token is not this session's.
  if (generation !== signOutGeneration) return { ok: true, token, prompted };
  registeredToken = token;
  // Fire and forget: registration never waits on the zone write.
  void recordTimeZone(supabase, athleteId, token);
  return { ok: true, token, prompted };
}
