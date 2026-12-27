/**
 * Everything above the first day heading (specs/home-feed 5.1): the cards,
 * the strip and the For you / My gym switch. It all scrolls with the feed.
 *
 * Nothing above a scrolled reader may change height (see use-feed-scroll).
 * The strip and the switch are a fixed height; while the reader is past the
 * cards, the cards' slot keeps its height and shows what it showed, and a
 * change appears once they are back at the top.
 */
import * as React from "react";
import { View, type LayoutChangeEvent } from "react-native";
import type { AthleteGuardRow } from "@jits/shared/api/queries";
import type { HomeScope } from "@jits/shared/api/home-feed";
import { HomeAlerts, HomeOffers } from "@/components/dashboard/home-cards";
import { HomeMatStrip } from "@/components/home/mat-strip/home-mat-strip";
import { SegmentedControl } from "@/components/ui/elo-system/segmented-control";
import type { HomeCards } from "@/lib/dashboard/use-home-cards";

const SCOPES = [
  { value: "for_you", label: "For you" },
  { value: "my_gym", label: "My gym" },
] as const;

export interface HomeTopProps {
  athlete: AthleteGuardRow;
  cards: HomeCards;
  focused: boolean;
  nearbyAsk: boolean;
  scope: HomeScope;
  onScope: (scope: HomeScope) => void;
  /** The reader is past the cards (and not back at the top since). */
  cardsHeld: boolean;
  onCardsHeight: (height: number) => void;
}

export function HomeTop(props: HomeTopProps) {
  const { athlete, focused, nearbyAsk, scope, onScope, cardsHeld, onCardsHeight } = props;
  const drawn = React.useRef(props.cards);
  if (!cardsHeld) drawn.current = props.cards;
  const cards = drawn.current;
  const slot = React.useRef<number | null>(null);
  // With no card the strip sits directly under the header: the space above
  // the cards exists only when one of them draws something.
  const [hasCards, setHasCards] = React.useState(false);
  const onCardsLayout = React.useCallback((e: LayoutChangeEvent) => {
    setHasCards(e.nativeEvent.layout.height > 0);
  }, []);
  return (
    <View>
      <View
        testID="home-cards"
        style={cardsHeld && slot.current != null ? { height: slot.current, overflow: "hidden" } : undefined}
        onLayout={(e: LayoutChangeEvent) => {
          if (cardsHeld) return;
          slot.current = e.nativeEvent.layout.height;
          onCardsHeight(slot.current);
        }}
      >
        <View style={{ paddingHorizontal: 16, paddingTop: hasCards ? 16 : 0 }}>
          <View style={{ gap: 20 }} onLayout={onCardsLayout}>
            <HomeAlerts cards={cards} />
            <HomeOffers cards={cards} />
          </View>
        </View>
      </View>
      <HomeMatStrip athlete={athlete} focused={focused} nearbyAsk={nearbyAsk} />
      <View style={{ paddingHorizontal: 16, paddingTop: 16 }} testID="home-scope">
        <SegmentedControl options={SCOPES} value={scope} onChange={onScope} label="Show highlights from" />
      </View>
    </View>
  );
}
