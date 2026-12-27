/** The top of the feed keeps what it drew while the reader is past it (specs/home-feed 5.3). */
import * as React from "react";
import { render } from "@testing-library/react-native";
import { HomeTop, type HomeTopProps } from "@/components/home/feed/home-top";

jest.mock("@/components/dashboard/home-cards", () => {
  const R = require("react");
  const RN = require("react-native");
  return {
    HomeAlerts: ({ cards }: { cards: { note: string } }) => R.createElement(RN.Text, null, cards.note),
    HomeOffers: () => null,
  };
});
jest.mock("@/components/home/mat-strip/home-mat-strip", () => ({ HomeMatStrip: () => null }));

const top = (note: string, cardsHeld: boolean) => (
  <HomeTop
    {...({ athlete: { id: "me" }, focused: true, nearbyAsk: false, scope: "for_you" } as unknown as HomeTopProps)}
    cards={{ note } as unknown as HomeTopProps["cards"]}
    onScope={() => {}}
    cardsHeld={cardsHeld}
    onCardsHeight={() => {}}
  />
);

it("shows a card change only once the reader is back at the top", () => {
  const s = render(top("Resume your match", false));
  s.rerender(top("Add a photo", true));
  expect(s.getByText("Resume your match")).toBeTruthy();
  expect(s.queryByText("Add a photo")).toBeNull();
  s.rerender(top("Add a photo", false));
  expect(s.getByText("Add a photo")).toBeTruthy();
});
