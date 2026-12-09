/**
 * Slice E, P-TKS-08 frame 8 (F08.8-a) after PM-TKS-83: the TIMEKEEPING
 * settings row. Strings by deck id (TKS-368 to TKS-370); shown only while
 * `timekeeper_role` is on and the athlete has a handle; no First look row
 * (frame 6 held); no switch state until the read lands.
 */
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));
const mockFlag = jest.fn();
jest.mock("@jits/shared/api/location", () => ({ getFeatureFlag: (...a: unknown[]) => mockFlag(...a) }));
const mockGet = jest.fn();
const mockSetCredit = jest.fn();
jest.mock("@jits/shared/api/highlight-share", () => ({
  getTimekeepingPrefs: (...a: unknown[]) => mockGet(...a),
  setTimekeeperCreditMe: (...a: unknown[]) => mockSetCredit(...a),
}));

import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { TimekeepingPlate } from "@/components/settings/timekeeping-plate";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { __resetTimekeeperEnabledForTests } from "@/lib/match-flow/use-timekeeper-enabled";

async function flush() {
  await act(async () => {
    await Promise.resolve();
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
  __resetTimekeeperEnabledForTests();
  mockFlag.mockResolvedValue({ ok: true, data: true });
  mockGet.mockResolvedValue({ ok: true, data: { creditMe: true, firstLook: true } });
  mockSetCredit.mockResolvedValue({ ok: true, data: undefined });
});

describe("TimekeepingPlate (frame 8)", () => {
  it("draws the section label and the credit row from the deck, on by default, and no First look row", async () => {
    const s = await renderPlate();
    expect(s.getByText(TIMEKEEPER_COPY["TKS-368"])).toBeTruthy();
    expect(s.getByText("Credit me on reels I film")).toBeTruthy();
    expect(s.getByText("Filmed by @jcruz on the reel's last frame and in the athletes' caption.")).toBeTruthy();
    expect(s.getByTestId("settings-timekeeping-credit").props.accessibilityState).toMatchObject({ checked: true });
    expect(s.queryByText("First look at winners' reels")).toBeNull();
    expect(s.queryByText("A push when a reel from a match you timed is up.")).toBeNull();
    expect(s.queryByTestId("settings-timekeeping-first-look")).toBeNull();
    expect(mockGet).toHaveBeenCalledWith(expect.anything(), "ath-1");
  });

  it("shows the stored opt-out as off", async () => {
    mockGet.mockResolvedValue({ ok: true, data: { creditMe: false, firstLook: true } });
    const s = await renderPlate();
    expect(s.getByTestId("settings-timekeeping-credit").props.accessibilityState).toMatchObject({ checked: false });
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

  it("negative: before the read lands, and after a failed read, the row has no switch and no state, never a default ON", async () => {
    mockGet.mockReturnValue(new Promise(() => undefined));
    const pending = await renderPlate();
    expect(pending.getByText("Credit me on reels I film")).toBeTruthy();
    expect(pending.queryByRole("switch")).toBeNull();
    expect(pending.getByTestId("settings-timekeeping-credit").props.accessibilityState).toMatchObject({ disabled: true });
    pending.unmount();
    __resetTimekeeperEnabledForTests();
    mockGet.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const failed = await renderPlate();
    expect(failed.queryByRole("switch")).toBeNull();
    fireEvent.press(failed.getByTestId("settings-timekeeping-credit"));
    await flush();
    expect(mockSetCredit).not.toHaveBeenCalled();
  });

  it("negative: timekeeper_role off or unknown hides the whole section and reads nothing (legacy Settings unchanged)", async () => {
    mockFlag.mockResolvedValue({ ok: true, data: false });
    const off = await renderPlate();
    expect(off.queryByTestId("settings-timekeeping")).toBeNull();
    off.unmount();
    __resetTimekeeperEnabledForTests();
    mockFlag.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
    const unknown = await renderPlate();
    expect(unknown.queryByTestId("settings-timekeeping")).toBeNull();
    expect(mockGet).not.toHaveBeenCalled();
  });

  it("negative: no Instagram handle hides the section", async () => {
    const s = await renderPlate(null);
    expect(s.queryByTestId("settings-timekeeping")).toBeNull();
    expect(mockGet).not.toHaveBeenCalled();
  });

  it("negative: no athlete reads and draws nothing", async () => {
    const s = await renderPlate("jcruz", null);
    expect(s.queryByTestId("settings-timekeeping")).toBeNull();
    expect(mockGet).not.toHaveBeenCalled();
  });
});
