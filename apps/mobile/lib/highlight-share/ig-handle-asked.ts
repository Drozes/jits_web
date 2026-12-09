import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * "Asked once" for the one-time Instagram sheet (P-TKS-08 frame 3, PM-TKS-13):
 * stored on this device, per athlete id. A reinstall asking once more is
 * harmless; the sheet is also never shown to an athlete who already has a
 * handle (server state), which the caller checks first.
 */
export function igHandleAskedKey(athleteId: string): string {
  return `ig-handle-asked.${athleteId}`;
}

/** True once the athlete answered the sheet on this device. A failed read counts as not asked (the sheet still lets the share through). */
export async function hasAskedIgHandle(athleteId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(igHandleAskedKey(athleteId))) === "1";
  } catch {
    return false;
  }
}

/** Remembers the answer (saved or skipped). Never rejects. */
export async function markIgHandleAsked(athleteId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(igHandleAskedKey(athleteId), "1");
  } catch {
    // The sheet may show once more; nothing else depends on this.
  }
}
