/**
 * Admin > Repeat flaggers (B-42, plan 5.4, acceptance R4-03): read only,
 * modelled on Admin > Repeat disputers. Each athlete with 2 or more
 * flagger-chosen cancels in 7 days, a link to their profile, and the soft
 * limit while it is on. Admin-gated in the client and on the server; the
 * server's text is never shown.
 *
 * Source: apps/mobile/app/(app)/settings/admin/flaggers.tsx,
 * apps/mobile/components/admin/repeat-flaggers.tsx
 */
import * as React from "react";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";

let mockIsAdmin = true;
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ isLoading: false }),
  useIsAdmin: () => mockIsAdmin,
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textTertiary: "#999" }),
  useResolvedColorScheme: () => "dark",
}));
jest.mock("@/components/layout/app-header", () => ({
  AppHeader: ({ title }: { title: string }) => {
    const RN = require("react-native");
    return <RN.Text testID="app-header-title">{title}</RN.Text>;
  },
}));
jest.mock("@/components/layout/page-container", () => ({
  PageContainer: ({ children }: { children: React.ReactNode }) => {
    const RN = require("react-native");
    return <RN.View>{children}</RN.View>;
  },
}));
const mockRedirect = jest.fn();
const mockPush = jest.fn();
const mockRouter = { push: mockPush };
jest.mock("expo-router", () => ({
  Redirect: (p: { href: string }) => {
    mockRedirect(p.href);
    return null;
  },
  useRouter: () => mockRouter,
}));
const mockList = jest.fn();
jest.mock("@jits/shared/api/timekeeper", () => ({
  adminListRepeatFlaggers: (...a: unknown[]) => mockList(...a),
}));

import AdminRepeatFlaggersScreen from "@/app/(app)/settings/admin/flaggers";
import { activeLimitUntil, formatLimitDate } from "@/components/admin/repeat-flaggers";
import { REPEAT_FLAGGERS_COPY as C } from "@/lib/admin/repeat-flaggers-copy";

async function renderScreen() {
  const r = render(<AdminRepeatFlaggersScreen />);
  await act(async () => {
    await Promise.resolve();
  });
  return r;
}

const DAY = 86_400_000;
const LIMIT = new Date(Date.now() + 5 * DAY).toISOString();
const ROW = {
  athleteId: "ath-1",
  displayName: "Kai Reyes",
  cancels: 2,
  lastCancelAt: new Date(Date.now() - 2 * DAY).toISOString(),
  limitedUntil: LIMIT,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockIsAdmin = true;
});

describe("AdminRepeatFlaggersScreen (R4-03)", () => {
  it("lists each athlete with the cancel count, the last cancel and the soft limit while it is on", async () => {
    mockList.mockResolvedValue({
      ok: true,
      data: [ROW, { ...ROW, athleteId: "ath-2", displayName: "", cancels: 3, lastCancelAt: "", limitedUntil: null }],
    });
    const r = await renderScreen();
    expect(r.getByTestId("app-header-title")).toHaveTextContent(C.title);
    expect(r.getByText(C.intro)).toBeTruthy();
    const row = within(await waitFor(() => r.getByTestId("flagger-row-ath-1")));
    expect(row.getByText("Kai Reyes")).toBeTruthy();
    expect(row.getByTestId("flagger-counts")).toHaveTextContent(C.cancels(2));
    expect(row.getByTestId("flagger-last-cancel")).toHaveTextContent(C.lastCancel("2d ago"));
    expect(row.getByTestId("flagger-limited")).toHaveTextContent(C.limitedUntil(formatLimitDate(LIMIT)));

    const second = within(r.getByTestId("flagger-row-ath-2"));
    expect(second.getByText(C.unknownAthlete)).toBeTruthy();
    expect(second.getByTestId("flagger-counts")).toHaveTextContent(C.cancels(3));
    // Negative: no last cancel without a time, no limit line without a limit.
    expect(second.queryByTestId("flagger-last-cancel")).toBeNull();
    expect(second.queryByTestId("flagger-limited")).toBeNull();
  });

  it("negative: a limit that has already ended shows no limit line", async () => {
    mockList.mockResolvedValue({ ok: true, data: [{ ...ROW, limitedUntil: new Date(Date.now() - 1000).toISOString() }] });
    const r = await renderScreen();
    await waitFor(() => expect(r.getByTestId("flagger-row-ath-1")).toBeTruthy());
    expect(r.queryByTestId("flagger-limited")).toBeNull();
  });

  it("activeLimitUntil: only a parsable instant ahead of now", () => {
    const now = Date.parse("2026-12-05T12:00:00Z");
    expect(activeLimitUntil({ limitedUntil: "2026-12-06T12:00:00Z" }, now)).toBe("2026-12-06T12:00:00Z");
    expect(activeLimitUntil({ limitedUntil: "2026-12-05T12:00:00Z" }, now)).toBeNull();
    expect(activeLimitUntil({ limitedUntil: "2026-12-04T12:00:00Z" }, now)).toBeNull();
    expect(activeLimitUntil({ limitedUntil: null }, now)).toBeNull();
    expect(activeLimitUntil({ limitedUntil: "not a date" }, now)).toBeNull();
  });

  it("keeps the backend order and opens the athlete profile (the only link)", async () => {
    mockList.mockResolvedValue({ ok: true, data: [{ ...ROW, athleteId: "ath-z" }, { ...ROW, athleteId: "ath-a" }] });
    const r = await renderScreen();
    await waitFor(() => expect(r.getByTestId("flagger-row-ath-z")).toBeTruthy());
    expect(r.getAllByTestId(/^flagger-row-/).map((n) => n.props.testID)).toEqual(["flagger-row-ath-z", "flagger-row-ath-a"]);
    const link = r.getByTestId("flagger-athlete-ath-z");
    expect(link.props.accessibilityLabel).toBe(C.openProfile("Kai Reyes"));
    fireEvent.press(link);
    expect(mockPush).toHaveBeenCalledWith("/(app)/athlete/ath-z");
    expect(r.getAllByRole("link")).toHaveLength(2);
  });

  it("no weight and no rating anywhere on a row", async () => {
    mockList.mockResolvedValue({ ok: true, data: [ROW] });
    const r = await renderScreen();
    await waitFor(() => expect(r.getByTestId("flagger-row-ath-1")).toBeTruthy());
    expect(r.queryByText(/LBS|lbs|ELO/)).toBeNull();
  });

  it("shows the empty state, with Refresh", async () => {
    mockList.mockResolvedValue({ ok: true, data: [] });
    const r = await renderScreen();
    await waitFor(() => expect(r.getByTestId("flaggers-empty")).toHaveTextContent(C.empty));
    expect(r.getByText(C.refresh)).toBeTruthy();
  });

  it("redirects a non-admin and never calls the admin RPC", async () => {
    mockIsAdmin = false;
    await renderScreen();
    expect(mockRedirect).toHaveBeenCalledWith("/");
    expect(mockList).not.toHaveBeenCalled();
  });

  it("redirects when the server says not_admin, showing no error", async () => {
    mockList.mockResolvedValue({ ok: false, error: { code: "NOT_ADMIN", message: "You need admin access to do that." } });
    const r = await renderScreen();
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith("/"));
    expect(r.queryByTestId("flaggers-error")).toBeNull();
  });

  it("says the backend is outdated instead of PostgREST's text when the RPC is missing", async () => {
    mockList.mockResolvedValue({ ok: false, error: { code: "RPC_MISSING", message: "Could not find the function" } });
    const r = await renderScreen();
    await waitFor(() => expect(r.getByTestId("flaggers-error")).toHaveTextContent(C.outdated));
    expect(r.queryByText(/Could not find the function/)).toBeNull();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("never shows a raw UNKNOWN message, and retries", async () => {
    mockList.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "relation does not exist" } });
    const r = await renderScreen();
    await waitFor(() => expect(r.getByTestId("flaggers-error")).toHaveTextContent(C.loadFailed));
    expect(r.queryByText(/relation does not exist/)).toBeNull();
    mockList.mockResolvedValue({ ok: true, data: [] });
    await act(async () => {
      fireEvent.press(r.getByText(C.retry));
    });
    await waitFor(() => expect(r.getByTestId("flaggers-empty")).toBeTruthy());
    expect(mockList).toHaveBeenCalledTimes(2);
  });

  it("a network error is the plain load-failed line", async () => {
    mockList.mockRejectedValue(new Error("Network request failed"));
    const r = await renderScreen();
    await waitFor(() => expect(r.getByTestId("flaggers-error")).toHaveTextContent(C.loadFailed));
    expect(r.queryByText(/Network request failed/)).toBeNull();
  });
});
