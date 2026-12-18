/**
 * PostHog invite_shared (spec posthog-analytics, section 7 row 24): after the
 * share sheet resolves, next to the `shared` RPC log, with the invite kind,
 * whether it was shared and the iOS activity type. Never the link, code or id.
 *
 * Source: apps/mobile/lib/invites/share-invite.ts
 */
import { Share } from "react-native";

const mockTrack = jest.fn();
jest.mock("@/lib/analytics", () => ({
  track: (...a: unknown[]) => mockTrack(...a),
  trackOnce: jest.fn(),
}));
const mockLog = jest.fn(() => Promise.resolve({ ok: true }));
jest.mock("@jits/shared/api/invites", () => ({ logInviteEvent: (...a: unknown[]) => mockLog(...(a as [])) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));

import { shareInvite } from "@/lib/invites/share-invite";

const INVITE = { inviteId: "inv-1", kind: "challenge" as const, url: "https://elorated.com/c/tok", codeDisplay: "AB-12" };
const shareSpy = jest.spyOn(Share, "share");

beforeEach(() => jest.clearAllMocks());

describe("invite_shared", () => {
  it("shared: completed with the activity type, after the RPC log", async () => {
    shareSpy.mockResolvedValueOnce({ action: Share.sharedAction, activityType: "net.whatsapp.WhatsApp.ShareExtension" });
    await expect(shareInvite(INVITE)).resolves.toBe(true);
    expect(mockTrack).toHaveBeenCalledTimes(1);
    expect(mockTrack).toHaveBeenCalledWith("invite_shared", {
      invite_kind: "challenge",
      completed: true,
      activity_type: "net.whatsapp.WhatsApp.ShareExtension",
    });
    expect(mockLog).toHaveBeenCalledTimes(1);
  });

  it("dismissed: not completed, null activity type", async () => {
    shareSpy.mockResolvedValueOnce({ action: Share.dismissedAction } as never);
    await expect(shareInvite({ ...INVITE, kind: "join" })).resolves.toBe(false);
    expect(mockTrack).toHaveBeenCalledWith("invite_shared", { invite_kind: "join", completed: false, activity_type: null });
  });

  it("sends nothing when the sheet fails to open", async () => {
    shareSpy.mockRejectedValueOnce(new Error("no sheet"));
    await expect(shareInvite(INVITE)).resolves.toBe(false);
    expect(mockTrack).not.toHaveBeenCalled();
    expect(mockLog).not.toHaveBeenCalled();
  });
});
