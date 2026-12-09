/**
 * Admin > Members: hide an athlete from the Rankings ladder (jits-022u). The
 * hidden list comes from admin_list_ranking_hidden; Hide / Show / Unhide
 * confirm with an Alert first, then call admin_set_ranking_hidden and reload.
 */
import * as React from "react";
import { Alert } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textTertiary: "#999" }),
  useResolvedColorScheme: () => "dark",
}));
const mockToast = { success: jest.fn(), error: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  toast: {
    success: (...a: unknown[]) => mockToast.success(...a),
    error: (...a: unknown[]) => mockToast.error(...a),
  },
}));
const mockList = jest.fn();
const mockSet = jest.fn();
jest.mock("@jits/shared/api/rankings", () => ({
  adminListRankingHidden: (...a: unknown[]) => mockList(...a),
  adminSetRankingHidden: (...a: unknown[]) => mockSet(...a),
}));

import { MemberRankingSection, RankingHiddenList } from "@/components/admin/ranking-visibility";
import { RANKING_HIDDEN_OUTDATED, rankingErrorCopy, useRankingHidden } from "@/lib/admin/use-ranking-hidden";

const HIDDEN = { id: "rev-1", display_name: "App Review", profile_photo_url: null, current_elo: 1512.4, rated_match_count: 1, status: "active" };

function Harness({ member }: { member?: { id: string; display_name: string } }) {
  const ranking = useRankingHidden();
  return (
    <>
      {member ? <MemberRankingSection member={member} ranking={ranking} /> : null}
      <RankingHiddenList ranking={ranking} />
    </>
  );
}

async function renderHarness(member?: { id: string; display_name: string }) {
  const r = render(<Harness member={member} />);
  await act(async () => {
    await Promise.resolve();
  });
  return r;
}

/** Press the Alert's button with this text. */
async function pressAlert(text: string) {
  const buttons = (Alert.alert as jest.Mock).mock.calls.at(-1)?.[2] as { text: string; onPress?: () => unknown }[];
  await act(async () => {
    await buttons.find((b) => b.text === text)?.onPress?.();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockList.mockReset();
  mockSet.mockReset();
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  mockSet.mockResolvedValue({ ok: true, data: null });
});

describe("RankingHiddenList", () => {
  it("lists hidden athletes with name and ELO", async () => {
    mockList.mockResolvedValue({ ok: true, data: [HIDDEN] });
    const r = await renderHarness();
    const row = await waitFor(() => r.getByTestId("ranking-hidden-row-rev-1"));
    expect(row).toHaveTextContent(/App Review/);
    expect(row).toHaveTextContent(/1512/);
    expect(r.getByText("HIDDEN FROM RANKINGS (1)")).toBeTruthy();
  });

  it("shows the empty state", async () => {
    mockList.mockResolvedValue({ ok: true, data: [] });
    const r = await renderHarness();
    await waitFor(() => expect(r.getByTestId("ranking-hidden-empty")).toBeTruthy());
  });

  it("says the backend is outdated when the RPC is missing, never PostgREST's text", async () => {
    mockList.mockResolvedValue({ ok: false, error: { code: "RPC_MISSING", message: "This needs the latest backend." } });
    const r = await renderHarness();
    await waitFor(() => expect(r.getByTestId("ranking-hidden-error")).toHaveTextContent(RANKING_HIDDEN_OUTDATED));
  });

  it("Unhide confirms first, then unhides and reloads", async () => {
    mockList.mockResolvedValueOnce({ ok: true, data: [HIDDEN] }).mockResolvedValueOnce({ ok: true, data: [] });
    const r = await renderHarness();
    fireEvent.press(await waitFor(() => r.getByTestId("ranking-unhide-rev-1")));
    expect(Alert.alert).toHaveBeenCalledWith("Show in rankings?", expect.stringContaining("App Review"), expect.any(Array), { cancelable: true, onDismiss: expect.any(Function) });
    expect(mockSet).not.toHaveBeenCalled();
    await pressAlert("Show");
    expect(mockSet).toHaveBeenCalledWith({}, { athleteId: "rev-1", hidden: false });
    expect(mockToast.success).toHaveBeenCalledWith("App Review is back in rankings");
    await waitFor(() => expect(r.getByTestId("ranking-hidden-empty")).toBeTruthy());
    expect(mockList).toHaveBeenCalledTimes(2);
  });

  it("Cancel changes nothing", async () => {
    mockList.mockResolvedValue({ ok: true, data: [HIDDEN] });
    const r = await renderHarness();
    fireEvent.press(await waitFor(() => r.getByTestId("ranking-unhide-rev-1")));
    await pressAlert("Cancel");
    expect(mockSet).not.toHaveBeenCalled();
  });
});

describe("MemberRankingSection", () => {
  it("offers Hide for a shown member and hides after the confirm", async () => {
    mockList.mockResolvedValue({ ok: true, data: [] });
    const r = await renderHarness({ id: "m-1", display_name: "Kai" });
    await waitFor(() => expect(r.getByTestId("member-ranking-state")).toHaveTextContent("Shown on the Rankings ladder."));
    fireEvent.press(r.getByText("Hide from rankings"));
    expect(Alert.alert).toHaveBeenCalledWith("Hide from rankings?", expect.stringContaining("Kai"), expect.any(Array), { cancelable: true, onDismiss: expect.any(Function) });
    await pressAlert("Hide");
    expect(mockSet).toHaveBeenCalledWith({}, { athleteId: "m-1", hidden: true });
    expect(mockToast.success).toHaveBeenCalledWith("Kai is hidden from rankings");
  });

  it("offers Show for a hidden member", async () => {
    mockList.mockResolvedValue({ ok: true, data: [HIDDEN] });
    const r = await renderHarness({ id: "rev-1", display_name: "App Review" });
    await waitFor(() => expect(r.getByText("Show in rankings")).toBeTruthy());
    expect(r.getByTestId("member-ranking-state")).toHaveTextContent("Hidden from the Rankings ladder and rank numbers.");
  });

  it("toasts the server error and keeps the list when the save fails", async () => {
    mockList.mockResolvedValue({ ok: true, data: [] });
    mockSet.mockResolvedValue({ ok: false, error: { code: "NOT_ADMIN", message: "Admins only." } });
    const r = await renderHarness({ id: "m-1", display_name: "Kai" });
    await waitFor(() => expect(r.getByText("Hide from rankings")).toBeTruthy());
    fireEvent.press(r.getByText("Hide from rankings"));
    await pressAlert("Hide");
    expect(mockToast.error).toHaveBeenCalledWith("Admins only.");
    expect(mockList).toHaveBeenCalledTimes(1);
  });
});

describe("rankingErrorCopy", () => {
  it("shows only the curated NOT_ADMIN and ATHLETE_NOT_FOUND messages, the outdated copy for RPC_MISSING, and the fallback otherwise", () => {
    expect(rankingErrorCopy("NOT_ADMIN", "You need admin access to do that.", "fb")).toBe("You need admin access to do that.");
    expect(rankingErrorCopy("ATHLETE_NOT_FOUND", "That athlete could not be found.", "fb")).toBe("That athlete could not be found.");
    expect(rankingErrorCopy("RPC_MISSING", "x", "fb")).toBe(RANKING_HIDDEN_OUTDATED);
    expect(rankingErrorCopy("RLS_VIOLATION", "new row violates row-level security policy", "fb")).toBe("fb");
    expect(rankingErrorCopy("UNKNOWN", "raw", "fb")).toBe("fb");
  });

  it("never toasts raw PostgREST text for an RLS violation on save", async () => {
    mockList.mockResolvedValue({ ok: true, data: [] });
    mockSet.mockResolvedValue({ ok: false, error: { code: "RLS_VIOLATION", message: "new row violates row-level security policy" } });
    const r = await renderHarness({ id: "m-1", display_name: "Kai" });
    await waitFor(() => expect(r.getByText("Hide from rankings")).toBeTruthy());
    fireEvent.press(r.getByText("Hide from rankings"));
    await pressAlert("Hide");
    expect(mockToast.error).toHaveBeenCalledWith("Couldn't save. Try again.");
  });
});

describe("busy state", () => {
  it("disables the toggle and every Unhide from the confirm until the save finishes, and Cancel re-enables them", async () => {
    mockList.mockResolvedValue({ ok: true, data: [HIDDEN] });
    let finish: (v: unknown) => void = () => undefined;
    mockSet.mockReturnValue(new Promise((res) => (finish = res)));
    const r = await renderHarness({ id: "m-1", display_name: "Kai" });
    const toggle = await waitFor(() => r.getByTestId("member-ranking-toggle"));
    expect(toggle.props.accessibilityState).toMatchObject({ disabled: false });

    fireEvent.press(toggle);
    expect(r.getByTestId("member-ranking-toggle").props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    expect(r.getByTestId("ranking-unhide-rev-1").props.accessibilityState).toMatchObject({ disabled: true });
    await pressAlert("Cancel");
    expect(r.getByTestId("member-ranking-toggle").props.accessibilityState).toMatchObject({ disabled: false });

    fireEvent.press(r.getByTestId("member-ranking-toggle"));
    const buttons = (Alert.alert as jest.Mock).mock.calls.at(-1)?.[2] as { text: string; onPress?: () => unknown }[];
    let saving: unknown;
    act(() => {
      saving = buttons.find((b) => b.text === "Hide")?.onPress?.();
    });
    expect(r.getByTestId("member-ranking-toggle").props.accessibilityState).toMatchObject({ disabled: true });
    await act(async () => {
      finish({ ok: true, data: null });
      await saving;
    });
    await waitFor(() => expect(r.getByTestId("member-ranking-toggle").props.accessibilityState).toMatchObject({ disabled: false }));
    expect(mockSet).toHaveBeenCalledTimes(1);
  });

  it("keeps the rows and the count on screen during a refresh (no spinner after the first load)", async () => {
    let finish: (v: unknown) => void = () => undefined;
    mockList.mockResolvedValueOnce({ ok: true, data: [HIDDEN] }).mockReturnValueOnce(new Promise((res) => (finish = res)));
    const r = await renderHarness();
    fireEvent.press(await waitFor(() => r.getByTestId("ranking-unhide-rev-1")));
    await pressAlert("Show");
    // The reload is in flight: the old row and count stay.
    expect(r.getByTestId("ranking-hidden-row-rev-1")).toBeTruthy();
    expect(r.getByText("HIDDEN FROM RANKINGS (1)")).toBeTruthy();
    await act(async () => {
      finish({ ok: true, data: [] });
    });
    await waitFor(() => expect(r.getByText("HIDDEN FROM RANKINGS (0)")).toBeTruthy());
  });
});
