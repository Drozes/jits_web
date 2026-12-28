/**
 * Everything above the first day heading (specs/home-feed 5.1): the cards,
 * the strip and the For you / My gym switch. It all scrolls with the feed.
 *
 * Nothing above a scrolled reader may change height (see use-feed-scroll).
 * The strip and the switch are a fixed height; the cards keep theirs while
 * the reader is past them (home-cards-slot).
 */
import { View } from "react-native";
import type { AthleteGuardRow } from "@jits/shared/api/queries";
import type { HomeScope } from "@jits/shared/api/home-feed";
import { HomeCardsSlot } from "@/components/home/feed/home-cards-slot";
import { HomeMatStrip } from "@/components/home/mat-strip/home-mat-strip";
import { SegmentedControl } from "@/components/ui/elo-system/segmented-control";
import { mayOfferInvite } from "@/lib/dashboard/invite-offer";
import type { HomeCards } from "@/lib/dashboard/use-home-cards";
import type { CardsHold } from "@/lib/home-feed/use-feed-scroll";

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
  cardsHold: CardsHold;
  /** The whole block's height: past it, the first day heading is stuck. */
  onHeight: (height: number) => void;
}

export function HomeTop(props: HomeTopProps) {
  const { athlete, cards, focused, nearbyAsk, scope, onScope, cardsHold, onHeight } = props;
  return (
    <View testID="home-top" onLayout={(e) => onHeight(e.nativeEvent.layout.height)}>
      <HomeCardsSlot cards={cards} hold={cardsHold} />
      <View testID="home-strip-slot" onLayout={(e) => cardsHold.onStripHeight(e.nativeEvent.layout.height)}>
        <HomeMatStrip
          athlete={athlete}
          focused={focused}
          nearbyAsk={nearbyAsk}
          inviteAllowed={mayOfferInvite(cards)}
        />
      </View>
      <View style={{ paddingHorizontal: 16, paddingTop: 16 }} testID="home-scope">
        <SegmentedControl options={SCOPES} value={scope} onChange={onScope} label="Show highlights from" />
      </View>
    </View>
  );
}
