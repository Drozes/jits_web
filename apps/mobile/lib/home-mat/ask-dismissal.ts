/**
 * "Not now" on the nearby ask, remembered per athlete on this device for
 * 14 days. A read that fails counts as dismissed: better no ask than one the
 * athlete already turned down.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

export const ASK_DISMISSAL_MS = 14 * 24 * 60 * 60 * 1000;

export function askDismissalKey(athleteId: string): string {
  return `home-mat:ask-dismissed:v1:${athleteId}`;
}

export async function isAskDismissed(athleteId: string, now: number = Date.now()): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(askDismissalKey(athleteId));
    if (raw === null) return false;
    const at = Number(raw);
    return Number.isFinite(at) && now - at < ASK_DISMISSAL_MS;
  } catch {
    return true;
  }
}

export async function rememberAskDismissed(athleteId: string, now: number = Date.now()): Promise<void> {
  try {
    await AsyncStorage.setItem(askDismissalKey(athleteId), String(now));
  } catch {
    // The ask stays hidden for this session either way.
  }
}
