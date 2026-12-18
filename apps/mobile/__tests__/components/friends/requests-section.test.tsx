/**
 * The Friends screen's Requests section (PFA Track 3, M-3, board SHIP-FR-07):
 * hidden without rows; incoming Accept / Decline (a sheet with Decline and
 * Decline and block); outgoing Requested with Cancel; failures toast the
 * server's message.
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("lucide-react-native", () => {
  const R = require("react");
  const RN = require("react-native");
  const stub = () => R.createElement(RN.View);
  return new Proxy({}, { get: (_t, p) => (p === "__esModule" ? true : stub) });
});
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/components/ui/form-sheet", () => ({
  FormSheet: ({ open, children }: { open: boolean; children: React.ReactNode }) => (open ? children : null),
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));
const mockNotifyFriends = jest.fn();
jest.mock("@/lib/invites/use-friend-ids", () => ({ notifyFriendsChanged: () => mockNotifyFriends() }));
const mockRefreshBlocks = jest.fn();
const mockNoteBlocked = jest.fn();
jest.mock("@/lib/moderation/block-store", () => ({
  refreshBlocks: () => mockRefreshBlocks(),
  noteBlocked: (...a: unknown[]) => mockNoteBlocked(...a),
}));
const mockStore = { acceptRequest: jest.fn(), declineRequest: jest.fn(), cancelRequest: jest.fn() };
jest.mock("@/lib/friends/use-friend-requests", () => ({
  ...jest.requireActual("@/lib/friends/use-friend-requests"),
  acceptRequest: (...a: unknown[]) => mockStore.acceptRequest(...a),
  declineRequest: (...a: unknown[]) => mockStore.declineRequest(...a),
  cancelRequest: (...a: unknown[]) => mockStore.cancelRequest(...a),
}));

import { RequestsSection } from "@/components/friends/requests-section";
import { requestedAgo, requestMetaLine } from "@/components/friends/request-row";
import type { FriendRequest } from "@jits/shared/api/friend-requests";

const NOW = Date.parse("2026-12-18T12:00:00Z");
function req(athleteId: string, name: string, daysAgo = 2): FriendRequest {
  return {
    requestId: `r-${athleteId}`,
    athleteId,
    displayName: name,
    firstName: name.split(" ")[0],
    lastName: name.split(" ")[1] ?? null,
    profilePhotoUrl: null,
    currentElo: 1612,
    gymName: "Northside BJJ",
    createdAt: new Date(NOW - daysAgo * 86_400_000).toISOString(),
    expiresAt: "2027-01-14T10:00:00Z",
  };
}

const TRISTAN = req("a-1", "Tristan Moreau");
const LUIS = req("a-2", "Luis Ortega", 3);

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: NOW });
  mockStore.acceptRequest.mockResolvedValue({ ok: true, data: { status: "friends" } });
  mockStore.declineRequest.mockResolvedValue({ ok: true, data: { declined: true, blocked: false } });
  mockStore.cancelRequest.mockResolvedValue({ ok: true, data: { cancelled: true } });
});
afterEach(() => jest.useRealTimers());

it("renders nothing without requests", () => {
  const s = render(<RequestsSection incoming={[]} outgoing={[]} />);
  expect(s.queryByTestId("friend-requests-section")).toBeNull();
});

it("incoming: name, rating and gym, age, Accept and Decline; outgoing: Requested with Cancel", () => {
  const s = render(<RequestsSection incoming={[TRISTAN]} outgoing={[LUIS]} />);
  expect(s.getByText("Requests")).toBeTruthy();
  expect(s.getByText("Tristan Moreau")).toBeTruthy();
  expect(s.getByText("1612 ELO · Northside BJJ")).toBeTruthy();
  expect(s.getByText("2D")).toBeTruthy();
  expect(s.getByTestId("friend-request-accept-a-1")).toBeTruthy();
  expect(s.getByTestId("friend-request-decline-a-1")).toBeTruthy();
  expect(s.getByText("Luis Ortega")).toBeTruthy();
  expect(s.getByText("Requested 3d ago")).toBeTruthy();
  expect(s.getByTestId("friend-request-cancel-a-2")).toBeTruthy();
});

it("only outgoing: no incoming header", () => {
  const s = render(<RequestsSection incoming={[]} outgoing={[LUIS]} />);
  expect(s.queryByText("Requests")).toBeNull();
  expect(s.getByText("Sent")).toBeTruthy();
});

it("Accept accepts, refreshes friends and tells the screen", async () => {
  const onFriendAdded = jest.fn();
  const s = render(<RequestsSection incoming={[TRISTAN]} outgoing={[]} onFriendAdded={onFriendAdded} />);
  await act(async () => {
    fireEvent.press(s.getByTestId("friend-request-accept-a-1"));
  });
  expect(mockStore.acceptRequest).toHaveBeenCalledWith("a-1");
  expect(mockNotifyFriends).toHaveBeenCalled();
  expect(onFriendAdded).toHaveBeenCalled();
});

it("a failed accept toasts the server message", async () => {
  mockStore.acceptRequest.mockResolvedValue({ ok: false, error: { code: "FRIEND_REQUEST_NOT_FOUND", message: "That request is no longer open." } });
  const onFriendAdded = jest.fn();
  const s = render(<RequestsSection incoming={[TRISTAN]} outgoing={[]} onFriendAdded={onFriendAdded} />);
  await act(async () => {
    fireEvent.press(s.getByTestId("friend-request-accept-a-1"));
  });
  expect(mockToast.error).toHaveBeenCalledWith("That request is no longer open.");
  expect(onFriendAdded).not.toHaveBeenCalled();
});

it("Decline opens a sheet with Decline and Decline and block; Decline declines without blocking", async () => {
  const s = render(<RequestsSection incoming={[TRISTAN]} outgoing={[]} />);
  expect(s.queryByTestId("friend-request-decline-sheet")).toBeNull();
  fireEvent.press(s.getByTestId("friend-request-decline-a-1"));
  expect(s.getByTestId("friend-request-decline-sheet")).toBeTruthy();
  expect(s.getByText("Decline and block")).toBeTruthy();
  await act(async () => {
    fireEvent.press(s.getByTestId("friend-request-decline-only"));
  });
  expect(mockStore.declineRequest).toHaveBeenCalledWith("a-1", false);
  expect(mockRefreshBlocks).not.toHaveBeenCalled();
  expect(s.queryByTestId("friend-request-decline-sheet")).toBeNull();
});

it("Decline and block declines with the block and refreshes blocks", async () => {
  mockStore.declineRequest.mockResolvedValue({ ok: true, data: { declined: true, blocked: true } });
  const s = render(<RequestsSection incoming={[TRISTAN]} outgoing={[]} />);
  fireEvent.press(s.getByTestId("friend-request-decline-a-1"));
  await act(async () => {
    fireEvent.press(s.getByTestId("friend-request-decline-block"));
  });
  expect(mockStore.declineRequest).toHaveBeenCalledWith("a-1", true);
  // The block store learns of the block at once (not only through the re-read, which may fail).
  expect(mockNoteBlocked).toHaveBeenCalledWith("a-1", TRISTAN.displayName);
  expect(mockRefreshBlocks).toHaveBeenCalled();
});

it("Cancel withdraws my request; a failure toasts", async () => {
  const s = render(<RequestsSection incoming={[]} outgoing={[LUIS]} />);
  await act(async () => {
    fireEvent.press(s.getByTestId("friend-request-cancel-a-2"));
  });
  expect(mockStore.cancelRequest).toHaveBeenCalledWith("a-2");
  mockStore.cancelRequest.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "" } });
  await act(async () => {
    fireEvent.press(s.getByTestId("friend-request-cancel-a-2"));
  });
  expect(mockToast.error).toHaveBeenCalledWith("Something went wrong. Try again.");
});

it("tapping a row opens the athlete's profile", () => {
  const s = render(<RequestsSection incoming={[TRISTAN]} outgoing={[]} />);
  fireEvent.press(s.getByLabelText("Open Tristan Moreau's profile"));
  expect(mockPush).toHaveBeenCalledWith("/athlete/a-1");
});

it("row copy helpers", () => {
  expect(requestMetaLine({ currentElo: 1500, gymName: null })).toBe("1500 ELO");
  expect(requestedAgo(new Date(NOW - 30_000).toISOString())).toBe("Requested just now");
  expect(requestedAgo(new Date(NOW - 3 * 3_600_000).toISOString())).toBe("Requested 3h ago");
  expect(requestedAgo("")).toBe("Requested");
});
