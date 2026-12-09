import Constants from "expo-constants";
import * as Updates from "expo-updates";
import type { AnalyticsValue } from "@jits/shared/analytics";
import { readAppVersionInfo } from "@/lib/updates/app-version";

export type SuperProperties = {
  app_channel: string;
  runtime_version: string | null;
  ota_update_id: string | null;
  app_env_label: string | null;
} & Record<string, AnalyticsValue>;

/**
 * Properties registered on every event (spec 6.3). `app_channel` is the
 * filter for environments: the EAS channel is baked into the binary by the
 * build profile and cannot drift, unlike `EXPO_PUBLIC_APP_ENV` (which is
 * `staging` on production builds). `app_env_label` is that raw label, kept
 * only as information, never for filtering.
 */
export function buildSuperProperties(): SuperProperties {
  let channel: string | null = null;
  let runtimeVersion: string | null = null;
  let otaUpdateId: string | null = null;
  try {
    channel = Updates.channel ?? null;
    runtimeVersion = Updates.runtimeVersion ?? null;
    const info = readAppVersionInfo();
    otaUpdateId = info.isEmbeddedLaunch ? "embedded" : info.updateId;
  } catch {
    // expo-updates unavailable (a dev client without it): keep the nulls.
  }
  const appEnv = Constants.expoConfig?.extra?.APP_ENV;
  return {
    app_channel: __DEV__ || !channel ? "dev" : channel,
    runtime_version: runtimeVersion,
    ota_update_id: otaUpdateId,
    app_env_label: typeof appEnv === "string" && appEnv.length > 0 ? appEnv : null,
  };
}
