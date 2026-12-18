/**
 * useInviteAttribution's onSettled contract (S9, S10): it fires once the
 * attribution call has finished whichever way it went, a rejected call
 * included, so the new signup's Where you train stops waiting for an inviter
 * lookup that will never start. A rejected call is reported, not rethrown.
 *
 * Source: apps/mobile/lib/invites/use-invite-attribution.ts
 */
import { renderHook, waitFor } from "@testing-library/react-native";

jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn() }) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
const mockAttribution = jest.fn();
jest.mock("@jits/shared/api/invites", () => ({
  recordInviteAttribution: (...a: unknown[]) => mockAttribution(...a),
}));

const mockCapture = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({
  captureException: (...a: unknown[]) => mockCapture(...a),
}));

beforeEach(() => jest.clearAllMocks());

import { makePendingInvite } from "@/lib/invites/pending-invite";
import { useInviteAttribution } from "@/lib/invites/use-invite-attribution";

const pending = makePendingInvite({ token: "Ab3_dE-fGhIjKlMnOpQrSt" }, "universal_link");

it("a rejected attribution call still fires onSettled, never onAttributed, and is reported", async () => {
  const err = new Error("network down");
  mockAttribution.mockRejectedValue(err);
  const onAttributed = jest.fn();
  const onSettled = jest.fn();
  renderHook(() => useInviteAttribution({ userId: "u1", pending, loaded: true, onAttributed, onSettled }));
  await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
  expect(mockAttribution).toHaveBeenCalledTimes(1);
  expect(onAttributed).not.toHaveBeenCalled();
  expect(mockCapture).toHaveBeenCalledWith(err, { where: "recordInviteAttribution" });
});

it("a recorded attribution fires onAttributed, then onSettled", async () => {
  mockAttribution.mockResolvedValue({ ok: true, data: { ok: true, result: "attributed" } });
  const order: string[] = [];
  const onAttributed = jest.fn(() => order.push("attributed"));
  const onSettled = jest.fn(() => order.push("settled"));
  renderHook(() => useInviteAttribution({ userId: "u1", pending, loaded: true, onAttributed, onSettled }));
  await waitFor(() => expect(onSettled).toHaveBeenCalledTimes(1));
  expect(order).toEqual(["attributed", "settled"]);
});
