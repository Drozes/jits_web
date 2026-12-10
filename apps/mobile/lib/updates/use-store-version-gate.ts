/**
 * App Store version gate (force store update). Reads `app_version_policy`
 * for this platform and decides, through the pure `store-version-policy.ts`,
 * whether this binary must (required) or should (recommended) be updated from
 * the store.
 *
 * - Reads on mount and on every return to the foreground (background to
 *   active only, `inactive` round trips ignored, like the OTA hook), at most
 *   once per `STORE_GATE_CHECK_MIN_INTERVAL_MS`, except while "required",
 *   when every foreground re-reads. A failed read does not count against the
 *   throttle, so the next foreground tries again.
 * - The last good policy stays in memory; a failed read keeps it. No row
 *   means no gate.
 * - FAIL OPEN: any error, an unknown installed version or a malformed row
 *   gives "none".
 * - Disabled in dev and Expo Go (gate is always "none", no read, no listener).
 * - Later stores the dismissed recommended version in AsyncStorage, so that
 *   version is not offered again. A recommended prompt waits for that read.
 *
 * OTA-safe on the 1.0 binary: only RN core (`AppState`, `Linking`,
 * `Platform`), `expo-application`, `expo-constants` and AsyncStorage, all
 * compiled into 1.0.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform, type AppStateStatus } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Application from "expo-application";
import { getAppVersionPolicy } from "@jits/shared/api/app-version-policy";
import { supabase } from "@/lib/supabase/client";
import {
  STORE_GATE_CHECK_MIN_INTERVAL_MS,
  STORE_GATE_READ_TIMEOUT_MS,
  STORE_GATE_DISMISSED_KEY,
  decideStoreGate,
  isStoreGateEnabled,
  normalizeStoreVersionPolicy,
  storeUrlsFor,
  type StoreGate,
  type StoreVersionPolicy,
} from "./store-version-policy";
import { shouldCheckForUpdate } from "./update-policy";

export interface StoreVersionGateState {
  gate: StoreGate;
  /** Server override for the required screen's body, else null. */
  message: string | null;
  openStore: () => void;
  dismissRecommended: () => void;
}

/** Opens the store page: the native scheme, then the web page. Never throws. */
export async function openStorePage(os: string = Platform.OS): Promise<void> {
  const urls = storeUrlsFor(os);
  if (!urls) return;
  try {
    await Linking.openURL(urls.primary);
  } catch {
    try {
      await Linking.openURL(urls.fallback);
    } catch {
      // Nothing else to try; the gate stays up and the user can tap again.
    }
  }
}

export function useStoreVersionGate(): StoreVersionGateState {
  const enabled =
    isStoreGateEnabled({
      isDev: __DEV__,
      isExpoGo: Constants.executionEnvironment === ExecutionEnvironment.StoreClient,
    }) && storeUrlsFor(Platform.OS) !== null;
  const [policy, setPolicy] = useState<StoreVersionPolicy | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [dismissedLoaded, setDismissedLoaded] = useState(false);
  const requiredRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    // Promise.resolve().then: even a synchronous throw stays inside the chain.
    Promise.resolve()
      .then(() => AsyncStorage.getItem(STORE_GATE_DISMISSED_KEY))
      .then((v) => {
        if (!cancelled && typeof v === "string") setDismissed(v);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setDismissedLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let lastCheckAt: number | null = null;
    let inFlight = false;

    const load = () => {
      const now = Date.now();
      // While blocked, every foreground re-reads (no throttle), so a server
      // fix (min lowered) clears the block at once. In-flight still applies.
      const minIntervalMs = requiredRef.current ? 0 : STORE_GATE_CHECK_MIN_INTERVAL_MS;
      if (!shouldCheckForUpdate({ now, lastCheckAt, inFlight, minIntervalMs })) {
        return;
      }
      inFlight = true;
      lastCheckAt = now;
      let timer: ReturnType<typeof setTimeout> | null = null;
      // supabase-js has no request timeout: a hung read must not hold
      // `inFlight` (and so block every later check) for the whole session.
      const timeout = new Promise<{ ok: false }>((resolve) => {
        timer = setTimeout(() => resolve({ ok: false }), STORE_GATE_READ_TIMEOUT_MS);
      });
      void Promise.race([
        Promise.resolve().then(() => getAppVersionPolicy(supabase, Platform.OS)),
        timeout,
      ])
        .then((res) => {
          if (cancelled) return;
          if (!res.ok) {
            lastCheckAt = null;
            return;
          }
          setPolicy(normalizeStoreVersionPolicy(res.data));
        })
        .catch(() => {
          lastCheckAt = null;
        })
        .finally(() => {
          if (timer) clearTimeout(timer);
          inFlight = false;
        });
    };

    load();
    let prev: AppStateStatus = AppState.currentState;
    const sub = AppState.addEventListener("change", (next) => {
      const cameFromBackground = prev === "background";
      if (next !== "inactive") prev = next;
      if (next === "active" && cameFromBackground) load();
    });
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [enabled]);

  const raw: StoreGate = enabled
    ? decideStoreGate(Application.nativeApplicationVersion, policy, dismissed)
    : "none";
  const gate: StoreGate = raw === "recommended" && !dismissedLoaded ? "none" : raw;
  // Read by the AppState listener, which is registered once.
  useEffect(() => {
    requiredRef.current = gate === "required";
  }, [gate]);

  const dismissRecommended = useCallback(() => {
    const version = policy?.recommended;
    if (!version) return;
    setDismissed(version);
    Promise.resolve()
      .then(() => AsyncStorage.setItem(STORE_GATE_DISMISSED_KEY, version))
      .catch(() => undefined);
  }, [policy]);

  const openStore = useCallback(() => {
    void openStorePage();
  }, []);

  return {
    gate,
    message: gate === "required" ? (policy?.message ?? null) : null,
    openStore,
    dismissRecommended,
  };
}
