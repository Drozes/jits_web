/**
 * Friend request rows in the bell (PFA Track 3, M-3, board SHIP-FR-08):
 * built from `getFriendRequests().incoming`, unread while open, sorted with
 * the rest, routed to the requester's profile, drawn with a 40px face.
 */
import * as React from "react";
import { render } from "@testing-library/react-native";

jest.mock("lucide-react-native", () => {
  const R = require("react");
  const RN = require("react-native");
  const stub = () => R.createElement(RN.View);
  return new Proxy({}, { get: (_t, p) => (p === "__esModule" ? true : stub) });
});

import type { FriendRequest } from "@jits/shared/api/friend-requests";
import type { NotificationItem } from "@jits/shared/types/notification";
import {
  bellItemAthlete,
  bellItemRoute,
  buildBellLists,
  isFriendRequestItem,
  toFriendRequestBellItems,
} from "@/lib/notifications/notification-items";
import { NotificationRow } from "@/components/notifications/notification-item";

const NOW = Date.parse("2026-12-18T12:00:00Z");
const ID = "0c1d2e3f-4a5b-4c6d-8e7f-998877665544";

function req(over: Partial<FriendRequest> = {}): FriendRequest {
  return {
    requestId: "r-1",
    athleteId: ID,
    displayName: "Tristan Moreau",
    firstName: "Tristan",
    lastName: "Moreau",
    profilePhotoUrl: "athlete-photos/t.jpg",
    currentElo: 1612,
    gymName: "Northside BJJ",
    createdAt: "2026-12-16T12:00:00Z",
    expiresAt: "2027-01-15T12:00:00Z",
    ...over,
  };
}

describe("toFriendRequestBellItems", () => {
  it("builds an unread row that opens the requester's profile", () => {
    const [item] = toFriendRequestBellItems([req()]);
    expect(item).toMatchObject({
      type: "friend_request",
      id: "friend-request-r-1",
      title: "Tristan Moreau wants to be friends",
      body: "1612 ELO · Northside BJJ",
      route: `/athlete/${ID}`,
      createdAt: "2026-12-16T12:00:00Z",
      unread: true,
    });
    expect(isFriendRequestItem(item)).toBe(true);
    expect(bellItemRoute(item)).toBe(`/athlete/${ID}`);
    expect(bellItemAthlete(item)).toEqual({
      id: ID,
      name: "Tristan Moreau",
      firstName: "Tristan",
      lastName: "Moreau",
      photoUrl: "athlete-photos/t.jpg",
    });
  });

  it("no gym: the rating alone", () => {
    expect(toFriendRequestBellItems([req({ gymName: null })])[0].body).toBe("1612 ELO");
  });

  it("flag off (no incoming): no rows", () => {
    expect(toFriendRequestBellItems([])).toEqual([]);
  });
});

describe("buildBellLists with friend requests", () => {
  const history: NotificationItem[] = [
    {
      type: "match_result",
      id: "m-1",
      title: "Match result",
      body: "You won",
      createdAt: "2026-12-17T12:00:00Z",
      route: "/match-detail/m-1",
    } as NotificationItem,
  ];

  it("merges them into the feed newest first; nothing goes to Missed", () => {
    const friends = toFriendRequestBellItems([req(), req({ requestId: "r-2", createdAt: "2026-12-18T11:00:00Z" })]);
    const { feed, missed } = buildBellLists(history, [], [], NOW, undefined, friends);
    expect(feed.map((i) => i.id)).toEqual(["friend-request-r-2", "m-1", "friend-request-r-1"]);
    expect(missed).toEqual([]);
  });

  it("the old call shape still works (no friend rows)", () => {
    const { feed } = buildBellLists(history, [], [], NOW);
    expect(feed.map((i) => i.id)).toEqual(["m-1"]);
  });

  it("rows about no one athlete have no face", () => {
    expect(bellItemAthlete(history[0] as never)).toBeNull();
  });
});

describe("NotificationRow", () => {
  it("a friend request row shows the 40px face instead of the icon", () => {
    const [item] = toFriendRequestBellItems([req()]);
    const s = render(<NotificationRow item={item} onPress={() => {}} />);
    expect(s.getByTestId(`notification-avatar-${item.id}`)).toBeTruthy();
    expect(s.getByText("Tristan Moreau wants to be friends")).toBeTruthy();
    expect(s.getByTestId(`notification-unread-${item.id}`)).toBeTruthy();
  });

  it("other rows keep the icon", () => {
    const item = {
      type: "match_result",
      id: "m-1",
      title: "Match result",
      body: "You won",
      createdAt: "2026-12-17T12:00:00Z",
    } as never;
    const s = render(<NotificationRow item={item} />);
    expect(s.queryByTestId("notification-avatar-m-1")).toBeNull();
  });
});
