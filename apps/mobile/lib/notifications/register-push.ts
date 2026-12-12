/**
 * Push notification registration.
 *
 * Mirrors `apps/web/hooks/use-push-registration.ts` but uses the Expo Push
 * service. Steps:
 *   1. Ensure a default Android notification channel exists.
 *   2. Request permission (silently if already granted).
 *   3. Fetch the Expo push token (requires a physical device).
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

export type RegisterPushResult =
  | { ok: true; token: string }
  | {
      ok: false;
      reason:
        | "not_a_device"
        | "permission_denied"
        | "no_project_id"
        | "register_failed";
      message?: string;
    };

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "Default",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    // Signal Red, the brand red (was Tailwind red-500). Android keeps an
    // existing channel's light color, so this reaches new installs only.
    lightColor: darkTokens.accentCta,
  });
}

async function ensurePermission(): Promise<boolean> {
  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  if (existingStatus === "granted") return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === "granted";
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
  if (!Device.isDevice) {
    return { ok: false, reason: "not_a_device" };
  }

  await ensureAndroidChannel();

  const granted = await ensurePermission();
  if (!granted) return { ok: false, reason: "permission_denied" };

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
      reason: "no_project_id",
      message: err instanceof Error ? err.message : String(err),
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
    };
  }

  // Signed out while this was in flight: the token is not this session's.
  if (generation !== signOutGeneration) return { ok: true, token };
  registeredToken = token;
  // Fire and forget: registration never waits on the zone write.
  void recordTimeZone(supabase, athleteId, token);
  return { ok: true, token };
}
