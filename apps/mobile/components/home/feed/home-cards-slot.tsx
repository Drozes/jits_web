/**
 * The cards at the top of the feed, in a slot that keeps its height and what
 * it showed while the reader is fully past it (see use-feed-scroll). A card
 * that changes while the block is still on screen, or a touch inside it, ends
 * the hold.
 */
import * as React from "react";
import { View, type LayoutChangeEvent } from "react-native";
import { HomeAlerts, HomeOffers } from "@/components/dashboard/home-cards";
import type { HomeCards } from "@/lib/dashboard/use-home-cards";
import type { CardsHold } from "@/lib/home-feed/use-feed-scroll";

/** The space above the cards, only when one of them draws something. */
const SPACE_ABOVE = 16;

/** What the cards draw from Home's data: held content cannot show this by its size. */
function signatureOf(c: HomeCards): string {
  const nudge = c.photoNudge.visible && !c.offerPractice ? c.nudgeMatches : null;
  return JSON.stringify([c.activeMatch, c.timekeepingMatch, c.offerPractice, nudge]);
}

export function HomeCardsSlot({ cards: latest, hold }: { cards: HomeCards; hold: CardsHold }) {
  const { held, onHeight, onTouch, onChange } = hold;
  const drawn = React.useRef(latest);
  if (!held) drawn.current = latest;
  const cards = drawn.current;
  /** The height the block asks for now, held or not (some cards load their own data). */
  const natural = React.useRef<number | null>(null);
  /** The height it has on screen. */
  const slot = React.useRef<number | null>(null);
  const [hasCards, setHasCards] = React.useState(false);

  const onBlockLayout = (e: LayoutChangeEvent) => {
    const { height } = e.nativeEvent.layout;
    setHasCards(height > 0);
    const next = height > 0 ? height + SPACE_ABOVE : 0;
    if (next === natural.current) return;
    natural.current = next;
    if (held) {
      onChange();
      return;
    }
    slot.current = next;
    onHeight(next);
  };

  // A hold that ends takes up what the block came to ask for meanwhile.
  React.useLayoutEffect(() => {
    if (held || natural.current == null) return;
    slot.current = natural.current;
    onHeight(slot.current);
  }, [held, onHeight]);

  const signature = signatureOf(latest);
  const lastSignature = React.useRef(signature);
  React.useLayoutEffect(() => {
    if (signature === lastSignature.current) return;
    lastSignature.current = signature;
    onChange();
  }, [signature, onChange]);

  return (
    <View
      testID="home-cards"
      style={held && slot.current != null ? { height: slot.current, overflow: "hidden" } : undefined}
      onTouchStart={onTouch}
    >
      <View style={{ paddingHorizontal: 16, paddingTop: hasCards ? SPACE_ABOVE : 0 }}>
        <View testID="home-cards-block" style={{ gap: 20 }} onLayout={onBlockLayout}>
          <HomeAlerts cards={cards} />
          <HomeOffers cards={cards} inviteCard={false} />
        </View>
      </View>
    </View>
  );
}
