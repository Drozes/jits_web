/**
 * Slice E, P-TKS-08 frame 8 (F08.8-a, F08.8-b): the TIMEKEEPING settings
 * rows. Strings by deck id (TKS-368 to TKS-372), both on by default, a switch
 * flips at once and goes back with a toast when its save fails.
 */
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));
const mockGet = jest.fn();
const mockSetCredit = jest.fn();
const mockSetFirstLook = jest.fn();
jest.mock("@jits/shared/api/highlight-share", () => ({
  getTimekeepingPrefs: (...a: unknown[]) => mockGet(...a),
  setTimekeeperCreditMe: (...a: unknown[]) => mockSetCredit(...a),
  setTimekeeperFirstLook: (...a: unknown[]) => mockSetFirstLook(...a),
}));

import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { TimekeepingPlate } from "@/components/settings/timekeeping-plate";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function renderPlate(handle: string | null = "jcruz", athleteId: string | null = "ath-1") {
  const utils = render(<TimekeepingPlate athleteId={athleteId} handle={handle} />);
  await flush();
  return utils;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({ ok: true, data: { creditMe: true, firstLook: true } });
  mockSetCredit.mockResolvedValue({ ok: true, data: undefined });
  mockSetFirstLook.mockResolvedValue({ ok: true, data: undefined });
});

describe("TimekeepingPlate (frame 8)", () => {
  it("draws the section label, both rows and their descriptions from the deck, both on", async () => {
    const s = await renderPlate();
    expect(s.getByText(TIMEKEEPER_COPY["TKS-368"])).toBeTruthy();
    expect(s.getByText("Credit me on reels I film")).toBeTruthy();
    expect(s.getByText("Filmed by @jcruz on the reel's last frame and in the athletes' caption.")).toBeTruthy();
    expect(s.getByText("First look at winners' reels")).toBeTruthy();
    expect(s.getByText("A push when a reel from a match you timed is up.")).toBeTruthy();
    expect(s.getByTestId("settings-timekeeping-credit").props.accessibilityState).toMatchObject({ checked: true });
    expect(s.getByTestId("settings-timekeeping-first-look").props.accessibilityState).toMatchObject({ checked: true });
    expect(mockGet).toHaveBeenCalledWith(expect.anything(), "ath-1");
  });

  it("shows the stored opt-out as off", async () => {
    mockGet.mockResolvedValue({ ok: true, data: { creditMe: false, firstLook: false } });
    const s = await renderPlate();
    expect(s.getByTestId("settings-timekeeping-credit").props.accessibilityState).toMatchObject({ checked: false });
    expect(s.getByTestId("settings-timekeeping-first-look").props.accessibilityState).toMatchObject({ checked: false });
  });

  it("turning credit off writes the opt-out for this athlete; turning it back on writes true", async () => {
    const s = await renderPlate();
    fireEvent.press(s.getByTestId("settings-timekeeping-credit"));
    await flush();
    expect(mockSetCredit).toHaveBeenLastCalledWith(expect.anything(), "ath-1", false);
    expect(s.getByTestId("settings-timekeeping-credit").props.accessibilityState).toMatchObject({ checked: false });
    fireEvent.press(s.getByTestId("settings-timekeeping-credit"));
    await flush();
    expect(mockSetCredit).toHaveBeenLastCalledWith(expect.anything(), "ath-1", true);
    expect(mockSetFirstLook).not.toHaveBeenCalled();
  });

  it("first look is stored through its own write and nothing else", async () => {
    const s = await renderPlate();
    fireEvent.press(s.getByTestId("settings-timekeeping-first-look"));
    await flush();
    expect(mockSetFirstLook).toHaveBeenCalledWith(expect.anything(), "ath-1", false);
    expect(mockSetCredit).not.toHaveBeenCalled();
  });

  it("a failed save puts the switch back and says so once", async () => {
    mockSetCredit.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const s = await renderPlate();
    fireEvent.press(s.getByTestId("settings-timekeeping-credit"));
    await flush();
    expect(s.getByTestId("settings-timekeeping-credit").props.accessibilityState).toMatchObject({ checked: true });
    expect(mockToast.error).toHaveBeenCalledTimes(1);
    expect(mockToast.error).toHaveBeenCalledWith("Check your connection and try again.");
  });

  it("negative: no Instagram handle hides the credit row (nothing to credit) and keeps first look", async () => {
    const s = await renderPlate(null);
    expect(s.queryByTestId("settings-timekeeping-credit")).toBeNull();
    expect(s.getByTestId("settings-timekeeping-first-look")).toBeTruthy();
  });

  it("negative: no athlete reads and draws nothing", async () => {
    const s = await renderPlate("jcruz", null);
    expect(s.queryByTestId("settings-timekeeping")).toBeNull();
    expect(mockGet).not.toHaveBeenCalled();
  });

  it("negative: a failed read draws the defaults (on), never a blank section", async () => {
    mockGet.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const s = await renderPlate();
    expect(s.getByTestId("settings-timekeeping-credit").props.accessibilityState).toMatchObject({ checked: true });
  });
});
