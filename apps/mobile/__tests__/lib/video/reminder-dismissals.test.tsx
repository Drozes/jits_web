/**
 * "I didn't film this" (jits-8pyo): the tap asks first (another phone on the
 * account may have the film), then goes through the upload-control registry
 * to the manager, which sends `dismiss_match_upload_reminder`. A dismiss the
 * server confirmed is remembered per athlete and match across a cold start,
 * pruned after 3 days.
 */
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      mockStore.set(k, v);
    },
    removeItem: async (k: string) => {
      mockStore.delete(k);
    },
    getAllKeys: async () => [...mockStore.keys()],
  },
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/lib/moderation/ai-consent", () => ({ giveAiConsent: jest.fn() }));

import { Alert, type AlertButton } from "react-native";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { __setUploadControl, dismissMatchUploadReminder, type UploadControl } from "@/lib/video/upload-control";
import {
  REMINDER_DISMISSED_PREFIX,
  __resetReminderDismissalsForTests,
  dismissReminderHere,
  loadReminderDismissals,
  markReminderDismissedHere,
  useReminderDismissedHere,
  wasReminderDismissedHere,
} from "@/lib/video/reminder-dismissals";
import { useUploadActions } from "@/lib/video/use-upload-actions";
import { REMINDER_DISMISS_COPY } from "@/lib/video/video-status-copy";

const M = "aaaaaaaa-1111-4111-8111-111111111111";
const ME = "a1a1a1a1-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER = "b2b2b2b2-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DAY = 24 * 60 * 60 * 1000;
const mockDismiss = jest.fn<Promise<boolean>, [string]>();
const control: UploadControl = {
  retry: jest.fn(),
  discard: jest.fn(),
  hasPending: jest.fn(),
  stopForSignOut: jest.fn(),
  dismissReminder: (m) => mockDismiss(m),
};

let alertSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockStore.clear();
  __resetReminderDismissalsForTests();
  __setUploadControl(control);
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
});
afterEach(() => alertSpy.mockRestore());
afterAll(() => __setUploadControl(null));

/** The buttons of the last Alert, by label. */
function lastAlertButtons(): Record<string, AlertButton> {
  const buttons = (alertSpy.mock.calls.at(-1)?.[2] ?? []) as AlertButton[];
  return Object.fromEntries(buttons.map((b) => [b.text ?? "", b]));
}

describe("dismissMatchUploadReminder (registry)", () => {
  it("is a safe false before the manager registers", async () => {
    __setUploadControl(null);
    await expect(dismissMatchUploadReminder(M)).resolves.toBe(false);
  });

  it("is false for a registered control without the method (older test doubles)", async () => {
    __setUploadControl({ ...control, dismissReminder: undefined });
    await expect(dismissMatchUploadReminder(M)).resolves.toBe(false);
  });

  it("dismissReminderHere goes through the registry", async () => {
    mockDismiss.mockResolvedValue(true);
    await expect(dismissReminderHere(M)).resolves.toBe(true);
    expect(mockDismiss).toHaveBeenCalledWith(M);
  });
});

describe("confirmed dismissals (persisted per athlete)", () => {
  it("the hook is unknown (null) until this athlete's markers load, then false, then true once marked", async () => {
    const { result } = renderHook(() => useReminderDismissedHere(ME, M));
    expect(result.current).toBeNull();
    await waitFor(() => expect(result.current).toBe(false));
    await act(async () => {
      await markReminderDismissedHere(ME, M);
    });
    expect(result.current).toBe(true);
  });

  it("is null without an athlete or a match", () => {
    expect(renderHook(() => useReminderDismissedHere(null, M)).result.current).toBeNull();
    expect(renderHook(() => useReminderDismissedHere(ME, null)).result.current).toBeNull();
  });

  it("survives a cold start, for that athlete only", async () => {
    await markReminderDismissedHere(ME, M);
    expect(mockStore.has(`${REMINDER_DISMISSED_PREFIX}${ME}::${M}`)).toBe(true);
    __resetReminderDismissalsForTests();
    expect(wasReminderDismissedHere(ME, M)).toBe(false);
    await loadReminderDismissals(ME);
    expect(wasReminderDismissedHere(ME, M)).toBe(true);
    expect(wasReminderDismissedHere(OTHER, M)).toBe(false);
  });

  it("drops a marker older than 3 days, and an unreadable one", async () => {
    const now = Date.now();
    await markReminderDismissedHere(ME, M, now - 3 * DAY - 1);
    mockStore.set(`${REMINDER_DISMISSED_PREFIX}${ME}::bad`, "{not json");
    __resetReminderDismissalsForTests();
    await loadReminderDismissals(ME, now);
    expect(wasReminderDismissedHere(ME, M)).toBe(false);
    expect(mockStore.has(`${REMINDER_DISMISSED_PREFIX}${ME}::${M}`)).toBe(false);
    expect(mockStore.has(`${REMINDER_DISMISSED_PREFIX}${ME}::bad`)).toBe(false);
  });

  it("keeps one inside 3 days", async () => {
    const now = Date.now();
    await markReminderDismissedHere(ME, M, now - 2 * DAY);
    __resetReminderDismissalsForTests();
    await loadReminderDismissals(ME, now);
    expect(wasReminderDismissedHere(ME, M)).toBe(true);
  });
});

describe("useUploadActions().dismissReminder", () => {
  it("asks first with the second-phone warning, and sends nothing until confirmed", () => {
    const { result } = renderHook(() => useUploadActions(M));
    act(() => result.current.dismissReminder());
    expect(alertSpy).toHaveBeenCalledWith(
      "Stop upload reminders?",
      "Only do this if nobody filmed this match on your account. Your other phones will stop getting reminders too.",
      expect.any(Array),
    );
    const b = lastAlertButtons();
    expect(Object.keys(b)).toEqual(["Cancel", "Stop reminders"]);
    expect(b.Cancel.style).toBe("cancel");
    expect(mockDismiss).not.toHaveBeenCalled();
  });

  it("Cancel sends nothing", () => {
    const { result } = renderHook(() => useUploadActions(M));
    act(() => result.current.dismissReminder());
    lastAlertButtons().Cancel.onPress?.();
    expect(mockDismiss).not.toHaveBeenCalled();
  });

  it("Stop reminders sends it and confirms with a neutral toast (never green) when taken", async () => {
    mockDismiss.mockResolvedValue(true);
    const { result } = renderHook(() => useUploadActions(M));
    act(() => result.current.dismissReminder());
    await act(async () => lastAlertButtons()["Stop reminders"].onPress?.());
    expect(mockDismiss).toHaveBeenCalledWith(M);
    expect(mockToast.info).toHaveBeenCalledWith(REMINDER_DISMISS_COPY.done);
    expect(mockToast.success).not.toHaveBeenCalled();
  });

  it("says it could not save when refused", async () => {
    mockDismiss.mockResolvedValue(false);
    const { result } = renderHook(() => useUploadActions(M));
    act(() => result.current.dismissReminder());
    await act(async () => lastAlertButtons()["Stop reminders"].onPress?.());
    expect(mockToast.error).toHaveBeenCalledWith(REMINDER_DISMISS_COPY.failed);
  });
});
