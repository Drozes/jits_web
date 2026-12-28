/** Drives AppState's "change" listeners from a test. */
import { AppState, type AppStateStatus } from "react-native";

export function captureAppState() {
  const listeners = new Set<(s: AppStateStatus) => void>();
  const spy = jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    const fn = listener as (s: AppStateStatus) => void;
    listeners.add(fn);
    return { remove: () => listeners.delete(fn) } as ReturnType<typeof AppState.addEventListener>;
  });
  return {
    /** Background then active: what a return to the app sends. */
    returnToApp() {
      for (const l of [...listeners]) l("background");
      for (const l of [...listeners]) l("active");
    },
    restore: () => spy.mockRestore(),
  };
}
