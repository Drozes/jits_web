/**
 * useInviteAttribution's onSettled contract (S9, S10): it fires once the
 * attribution call has finished whichever way it went, a rejected call
 * included, so the new signup's Where you train stops waiting for an inviter
 * lookup that will never start. A rejected call is reported, not rethrown.
 *
 * Source: apps/mobile/lib/invites/use-invite-attribution.ts
 */
import { renderHook, waitFor } from "@testing-library/react-native";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace, push: jest.fn() }) }));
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

import AsyncStorage from "@react-native-async-storage/async-storage";
import { PENDING_INVITE_KEY, makePendingInvite } from "@/lib/invites/pending-invite";
import { WRONG_CODE_COPY, useInviteAttribution } from "@/lib/invites/use-invite-attribution";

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

// The wrong-code redirect (review N1, jits-643p.9): it goes back to code entry
// for the user it was made for, and never navigates once the hook's user
// changed or it unmounted while the invite was being cleared.
describe("wrong-code redirect", () => {
  const codeInvite = makePendingInvite({ code: "K7Q4M2" }, "code");
  const wrong = { ok: true, data: { ok: true, result: "invalid" } };

  /** Holds clearPendingInvite's storage write until `release()`. */
  function holdClear() {
    let release: () => void = () => undefined;
    const spy = jest
      .spyOn(AsyncStorage, "removeItem")
      .mockImplementation(() => new Promise<void>((r) => (release = r)));
    return { spy, release: () => release() };
  }

  beforeEach(async () => {
    await AsyncStorage.setItem(PENDING_INVITE_KEY, JSON.stringify(codeInvite));
  });

  it("same user, still mounted: clears the invite and replaces to /invite-code (unchanged)", async () => {
    mockAttribution.mockResolvedValue(wrong);
    const onAttributed = jest.fn();
    renderHook(() => useInviteAttribution({ userId: "u1", pending: codeInvite, loaded: true, onAttributed }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
    expect(mockReplace.mock.calls[0][0]).toMatchObject({ pathname: "/invite-code", params: { msg: WRONG_CODE_COPY } });
    expect(onAttributed).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(PENDING_INVITE_KEY)).toBeNull();
  });

  it("the user changed while the invite was cleared: no navigation (the invite is still cleared)", async () => {
    mockAttribution.mockResolvedValue(wrong);
    const hold = holdClear();
    const onSettled = jest.fn();
    const h = renderHook(
      ({ userId }: { userId: string | null }) =>
        useInviteAttribution({ userId, pending: codeInvite, loaded: true, onAttributed: jest.fn(), onSettled }),
      { initialProps: { userId: "u1" as string | null } },
    );
    await waitFor(() => expect(hold.spy).toHaveBeenCalledWith(PENDING_INVITE_KEY));
    h.rerender({ userId: null });
    hold.release();
    await new Promise((r) => setTimeout(r, 0));
    expect(mockReplace).not.toHaveBeenCalled();
    expect(onSettled).toHaveBeenCalledWith("u1");
    hold.spy.mockRestore();
  });

  // Review N-b: an abandoned redirect never holds back the next user's (or the
  // same user's later) onAttributed.
  type Props = { userId: string | null; pending: typeof codeInvite | null };
  const render = (onAttributed: jest.Mock) =>
    renderHook(
      ({ userId, pending: p }: Props) => useInviteAttribution({ userId, pending: p, loaded: true, onAttributed }),
      { initialProps: { userId: "u1", pending: codeInvite } as Props },
    );

  it("another user signs in while the invite is cleared: that user's onAttributed still runs", async () => {
    mockAttribution.mockResolvedValue(wrong);
    const hold = holdClear();
    const onAttributed = jest.fn();
    const h = render(onAttributed);
    await waitFor(() => expect(hold.spy).toHaveBeenCalledWith(PENDING_INVITE_KEY));
    h.rerender({ userId: "u2", pending: null });
    expect(onAttributed).toHaveBeenCalledWith("u2");
    hold.release();
    await new Promise((r) => setTimeout(r, 0));
    expect(mockReplace).not.toHaveBeenCalled();
    expect(onAttributed).not.toHaveBeenCalledWith("u1");
    hold.spy.mockRestore();
  });

  it("the same user comes back after an abandoned redirect: onAttributed runs for them", async () => {
    mockAttribution.mockResolvedValue(wrong);
    const hold = holdClear();
    const onAttributed = jest.fn();
    const h = render(onAttributed);
    await waitFor(() => expect(hold.spy).toHaveBeenCalledWith(PENDING_INVITE_KEY));
    h.rerender({ userId: null, pending: null });
    hold.release();
    await new Promise((r) => setTimeout(r, 0));
    expect(mockReplace).not.toHaveBeenCalled();
    h.rerender({ userId: "u1", pending: null });
    expect(onAttributed).toHaveBeenCalledWith("u1");
    hold.spy.mockRestore();
  });

  it("unmounted while the invite was cleared: no navigation", async () => {
    mockAttribution.mockResolvedValue(wrong);
    const hold = holdClear();
    const h = renderHook(() =>
      useInviteAttribution({ userId: "u1", pending: codeInvite, loaded: true, onAttributed: jest.fn() }),
    );
    await waitFor(() => expect(hold.spy).toHaveBeenCalledWith(PENDING_INVITE_KEY));
    h.unmount();
    hold.release();
    await new Promise((r) => setTimeout(r, 0));
    expect(mockReplace).not.toHaveBeenCalled();
    hold.spy.mockRestore();
  });
});
