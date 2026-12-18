/**
 * Settings > Notifications, the `Friend requests` toggle (PFA Track 3, M-3):
 * under the friends toggle, hidden while `friend_requests_enabled` is off,
 * saved through the W0 wrapper with a rollback and toast on failure.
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
jest.mock("@/components/layout/app-header", () => ({ AppHeader: () => null }));
jest.mock("@/components/layout/page-container", () => ({
  PageContainer: ({ children }: { children: React.ReactNode }) => children,
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ athlete: { id: "me" } }) }));
jest.mock("@jits/shared/api/mutations", () => ({
  getNotificationPreferences: jest.fn(() =>
    Promise.resolve({ enable_challenges: true, enable_chat: true, enable_matches: true }),
  ),
  updateNotificationPreferences: jest.fn(),
}));
jest.mock("@jits/shared/api/friends", () => ({
  getFriendsNotificationsEnabled: jest.fn(() => Promise.resolve(true)),
  setFriendsNotificationsEnabled: jest.fn(),
}));
const mockApi = { getFriendRequests: jest.fn(), getPref: jest.fn(), setPref: jest.fn() };
jest.mock("@jits/shared/api/friend-requests", () => ({
  ...jest.requireActual("@jits/shared/api/friend-requests"),
  getFriendRequests: (...a: unknown[]) => mockApi.getFriendRequests(...a),
  getFriendRequestNotificationsEnabled: (...a: unknown[]) => mockApi.getPref(...a),
  setFriendRequestNotificationsEnabled: (...a: unknown[]) => mockApi.setPref(...a),
}));

import NotificationsScreen from "@/app/(app)/settings/notifications";
import { __resetFriendRequestsForTests } from "@/lib/friends/use-friend-requests";

beforeEach(() => {
  jest.clearAllMocks();
  __resetFriendRequestsForTests();
  mockApi.getFriendRequests.mockResolvedValue({ ok: true, data: { enabled: true, incoming: [], outgoing: [] } });
  mockApi.getPref.mockResolvedValue(true);
  mockApi.setPref.mockResolvedValue({ ok: true, data: undefined });
});

async function mount() {
  const s = render(<NotificationsScreen />);
  await act(async () => {});
  return s;
}

it("flag on: Friend requests sits under Friends on the mat", async () => {
  const s = await mount();
  const labels = s.getAllByText(/^(FRIENDS ON THE MAT|FRIEND REQUESTS)$/).map((n) => n.props.children);
  expect(labels).toEqual(["FRIENDS ON THE MAT", "FRIEND REQUESTS"]);
});

it("flag off: no Friend requests toggle", async () => {
  mockApi.getFriendRequests.mockResolvedValue({ ok: true, data: { enabled: false, incoming: [], outgoing: [] } });
  const s = await mount();
  expect(s.getByText("FRIENDS ON THE MAT")).toBeTruthy();
  expect(s.queryByText("FRIEND REQUESTS")).toBeNull();
});

it("saves the switch through the wrapper", async () => {
  const s = await mount();
  await act(async () => {
    fireEvent.press(s.getByText("FRIEND REQUESTS"));
  });
  expect(mockApi.setPref).toHaveBeenCalledWith({ tag: "client" }, "me", false);
  expect(mockToast.error).not.toHaveBeenCalled();
});

it("a failed save rolls back and toasts", async () => {
  mockApi.getPref.mockResolvedValue(false);
  mockApi.setPref.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "" } });
  const s = await mount();
  await act(async () => {
    fireEvent.press(s.getByText("FRIEND REQUESTS"));
  });
  expect(mockApi.setPref).toHaveBeenCalledWith({ tag: "client" }, "me", true);
  expect(mockToast.error).toHaveBeenCalledWith("Could not save notification settings. Please try again.");
  // A second tap tries the same value again: the switch rolled back to off.
  await act(async () => {
    fireEvent.press(s.getByText("FRIEND REQUESTS"));
  });
  expect(mockApi.setPref).toHaveBeenLastCalledWith({ tag: "client" }, "me", true);
});
