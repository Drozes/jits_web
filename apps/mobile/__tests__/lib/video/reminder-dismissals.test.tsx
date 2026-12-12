/**
 * "I didn't film this" (jits-8pyo): the tap goes through the upload-control
 * registry to `dismiss_match_upload_reminder`; the row settles only when the
 * server took it, and the athlete is told either way.
 */
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/lib/moderation/ai-consent", () => ({ giveAiConsent: jest.fn() }));

import { act, renderHook } from "@testing-library/react-native";
import { __setUploadControl, dismissMatchUploadReminder, type UploadControl } from "@/lib/video/upload-control";
import { __resetReminderDismissalsForTests, dismissReminderHere, useReminderDismissedHere, wasReminderDismissedHere } from "@/lib/video/reminder-dismissals";
import { useUploadActions } from "@/lib/video/use-upload-actions";
import { REMINDER_DISMISS_COPY } from "@/lib/video/video-status-copy";

const M = "aaaaaaaa-1111-4111-8111-111111111111";
const mockDismiss = jest.fn<Promise<boolean>, [string]>();
const control: UploadControl = {
  retry: jest.fn(),
  discard: jest.fn(),
  hasPending: jest.fn(),
  stopForSignOut: jest.fn(),
  dismissReminder: (m) => mockDismiss(m),
};

beforeEach(() => {
  jest.clearAllMocks();
  __resetReminderDismissalsForTests();
  __setUploadControl(control);
});
afterAll(() => __setUploadControl(null));

describe("dismissMatchUploadReminder (registry)", () => {
  it("is a safe false before the manager registers", async () => {
    __setUploadControl(null);
    await expect(dismissMatchUploadReminder(M)).resolves.toBe(false);
  });

  it("is false for a registered control without the method (older test doubles)", async () => {
    __setUploadControl({ ...control, dismissReminder: undefined });
    await expect(dismissMatchUploadReminder(M)).resolves.toBe(false);
  });
});

describe("dismissReminderHere", () => {
  it("records the match only when the server took it, and the hook re-renders", async () => {
    mockDismiss.mockResolvedValue(true);
    const { result } = renderHook(() => useReminderDismissedHere(M));
    expect(result.current).toBe(false);
    await act(async () => {
      await expect(dismissReminderHere(M)).resolves.toBe(true);
    });
    expect(mockDismiss).toHaveBeenCalledWith(M);
    expect(result.current).toBe(true);
    expect(wasReminderDismissedHere(M)).toBe(true);
  });

  it("a refusal leaves the action in place", async () => {
    mockDismiss.mockResolvedValue(false);
    await expect(dismissReminderHere(M)).resolves.toBe(false);
    expect(wasReminderDismissedHere(M)).toBe(false);
  });
});

describe("useUploadActions().dismissReminder", () => {
  it("confirms with a neutral toast (never green) when taken", async () => {
    mockDismiss.mockResolvedValue(true);
    const { result } = renderHook(() => useUploadActions(M));
    await act(async () => result.current.dismissReminder());
    expect(mockToast.info).toHaveBeenCalledWith(REMINDER_DISMISS_COPY.done);
    expect(mockToast.success).not.toHaveBeenCalled();
  });

  it("says it could not save when refused", async () => {
    mockDismiss.mockResolvedValue(false);
    const { result } = renderHook(() => useUploadActions(M));
    await act(async () => result.current.dismissReminder());
    expect(mockToast.error).toHaveBeenCalledWith(REMINDER_DISMISS_COPY.failed);
  });
});
