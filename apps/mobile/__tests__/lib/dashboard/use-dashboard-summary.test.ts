/**
 * useDashboardSummary's "Could not load dashboard" toast (jits-643p.18).
 *
 * After the invite claim's "Not you?" sign-out, Home stays mounted under the
 * claim screen for a moment; its athlete id goes undefined, the cache key
 * changes and the read that follows fails for want of a session. That failure
 * used to toast over Welcome. A signed-out read never toasts now; a
 * signed-in athlete's failed read still does.
 *
 * Source: apps/mobile/lib/dashboard/use-dashboard-summary.ts
 */
import { act, renderHook, waitFor } from "@testing-library/react-native";

const mockToastError = jest.fn();
jest.mock("@/components/ui/toast", () => ({ toast: { error: (...a: unknown[]) => mockToastError(...a) } }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockGetDashboardSummary = jest.fn();
jest.mock("@jits/shared/api/queries", () => ({
  getDashboardSummary: (...a: unknown[]) => mockGetDashboardSummary(...a),
}));

import { useDashboardSummary } from "@/lib/dashboard/use-dashboard-summary";

const summary = { stats: null, rank: null, recentMatches: [], activity: [] };
const notSignedIn = new Error("not authenticated");

beforeEach(() => {
  mockToastError.mockReset();
  mockGetDashboardSummary.mockReset();
});

/** Lets every pending read settle (each read is one resolved promise). */
const flush = () => act(async () => {});

it("a signed-in athlete's failed read toasts once", async () => {
  mockGetDashboardSummary.mockRejectedValue(new Error("network down"));
  const { result } = renderHook(() => useDashboardSummary("athlete-toast"));
  await waitFor(() => expect(result.current.error).not.toBeNull());
  expect(mockToastError).toHaveBeenCalledTimes(1);
  expect(mockToastError).toHaveBeenCalledWith("Could not load dashboard");
});

it("quiet (the Your numbers sheet) never toasts", async () => {
  mockGetDashboardSummary.mockRejectedValue(new Error("network down"));
  const { result } = renderHook(() => useDashboardSummary("athlete-quiet", { quiet: true }));
  await waitFor(() => expect(result.current.error).not.toBeNull());
  expect(mockToastError).not.toHaveBeenCalled();
});

it("sign-out under a mounted Home: the signed-out read fails without a toast", async () => {
  mockGetDashboardSummary.mockResolvedValueOnce(summary);
  const { result, rerender } = renderHook(({ id }: { id: string | undefined }) => useDashboardSummary(id), {
    initialProps: { id: "athlete-signout" as string | undefined },
  });
  await waitFor(() => expect(result.current.data).toBeDefined());

  // Sign-out: the athlete clears, the key changes and the read without a
  // session fails.
  mockGetDashboardSummary.mockRejectedValueOnce(notSignedIn);
  rerender({ id: undefined });
  await waitFor(() => expect(result.current.error).toBe(notSignedIn));
  await flush();
  expect(mockGetDashboardSummary).toHaveBeenCalledTimes(2);
  expect(mockToastError).not.toHaveBeenCalled();
});

it("a read in flight at sign-out is dropped, never toasted", async () => {
  let reject: (e: Error) => void = () => {};
  mockGetDashboardSummary.mockImplementationOnce(() => new Promise((_res, rej) => (reject = rej)));
  mockGetDashboardSummary.mockRejectedValueOnce(notSignedIn);
  const { result, rerender } = renderHook(({ id }: { id: string | undefined }) => useDashboardSummary(id), {
    initialProps: { id: "athlete-inflight" as string | undefined },
  });
  rerender({ id: undefined });
  await act(async () => reject(notSignedIn));
  await waitFor(() => expect(result.current.error).toBe(notSignedIn));
  await flush();
  expect(mockToastError).not.toHaveBeenCalled();
});

it("signing back in never replays the signed-out error; a new failure still toasts", async () => {
  mockGetDashboardSummary.mockRejectedValueOnce(notSignedIn);
  const { result, rerender } = renderHook(({ id }: { id: string | undefined }) => useDashboardSummary(id), {
    initialProps: { id: undefined as string | undefined },
  });
  await waitFor(() => expect(result.current.error).toBe(notSignedIn));
  expect(mockToastError).not.toHaveBeenCalled();

  mockGetDashboardSummary.mockResolvedValueOnce(summary);
  rerender({ id: "athlete-back" });
  await waitFor(() => expect(result.current.data).toBeDefined());
  await flush();
  expect(mockToastError).not.toHaveBeenCalled();

  mockGetDashboardSummary.mockRejectedValueOnce(new Error("network down"));
  act(() => result.current.refresh());
  await waitFor(() => expect(mockToastError).toHaveBeenCalledTimes(1));
});
