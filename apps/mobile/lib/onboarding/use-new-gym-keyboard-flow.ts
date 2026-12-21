import * as React from "react";
import {
  InteractionManager,
  Keyboard,
  Platform,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type TextInput,
} from "react-native";
import { CITY_DISMISS_FALLBACK_MS } from "./use-gym-overlay";

/** Room kept between a revealed field and the scroll view's edge. */
export const REVEAL_GAP = 16;

interface Span {
  y: number;
  h: number;
}

/**
 * Where to scroll so `field` (content coordinates) sits inside the visible
 * `viewport` (scroll offset `y`, height `h`), with `gap` around it; null when
 * it is already in view or nothing is measured yet. Below the fold: its
 * bottom edge lands `gap` above the viewport's bottom. Above: its top lands
 * `gap` under the viewport's top.
 */
export function revealOffset(field: Span | null, viewport: Span, gap = REVEAL_GAP): number | null {
  if (!field || viewport.h <= 0) return null;
  const bottom = field.y + field.h + gap;
  if (bottom > viewport.y + viewport.h) return Math.max(0, bottom - viewport.h);
  if (field.y - gap < viewport.y) return Math.max(0, field.y - gap);
  return null;
}

type Chain = "idle" | "city" | "focus";

/**
 * The signup G·K New gym sheet's keyboard flow (jits-643p.9 owner QA):
 *
 * - Return keys: Gym name's Next opens the City search when City is empty
 *   (City is a search overlay, not a text field), else goes straight to Gym
 *   Instagram; a City picked from that Next moves on to Gym Instagram once
 *   the City overlay is gone (iOS: its `onDismiss`, with the overlay hook's
 *   fallback; Android: after the close settles). City closed without a pick,
 *   or opened again by hand before that move, stops the chain. Gym
 *   Instagram's Done dismisses the keyboard.
 * - Reveal: the scroll view shrinks above the pinned bar (which rides the
 *   keyboard), and RN does not scroll a focused field into view there, so
 *   Gym Instagram is scrolled into view when it gains focus and again when
 *   the scroll view's height changes while it has focus (the keyboard
 *   arriving).
 */
export function useNewGymKeyboardFlow(cityLabel: string) {
  const scrollRef = React.useRef<ScrollView>(null);
  const instagramRef = React.useRef<TextInput>(null);
  const [cityOpen, setCityOpen] = React.useState(false);
  const chain = React.useRef<Chain>("idle");

  const viewport = React.useRef<Span>({ y: 0, h: 0 });
  const field = React.useRef<Span | null>(null);
  const instagramFocused = React.useRef(false);
  const reveal = () => {
    const y = revealOffset(field.current, viewport.current);
    if (y !== null) scrollRef.current?.scrollTo({ y, animated: true });
  };

  const focusInstagram = () => instagramRef.current?.focus();
  const onNameSubmit = () => {
    if (cityLabel) return focusInstagram();
    chain.current = "city";
    setCityOpen(true);
  };
  /** Call with every City pick (before the overlay closes). */
  const onCityPicked = () => {
    if (chain.current === "city") chain.current = "focus";
  };
  const onCityOpenChange = (open: boolean) => {
    // Closed without a pick, or opened again by hand (a tap on City while the
    // last pick's move to Gym Instagram is still waiting): the chain ends.
    if (open || chain.current === "city") chain.current = "idle";
    setCityOpen(open);
  };
  const fallbackTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearFallback = React.useCallback(() => {
    if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
    fallbackTimer.current = null;
  }, []);
  const afterCityGone = React.useCallback(() => {
    clearFallback();
    if (chain.current !== "focus") return;
    chain.current = "idle";
    instagramRef.current?.focus();
  }, [clearFallback]);
  React.useEffect(() => {
    if (cityOpen || chain.current !== "focus") return;
    if (Platform.OS === "ios") {
      fallbackTimer.current = setTimeout(afterCityGone, CITY_DISMISS_FALLBACK_MS);
      return clearFallback;
    }
    const task = InteractionManager.runAfterInteractions(afterCityGone);
    return () => task.cancel();
  }, [cityOpen, afterCityGone, clearFallback]);

  return {
    scrollRef,
    instagramRef,
    city: { open: cityOpen, onOpenChange: onCityOpenChange, onDismiss: afterCityGone },
    onNameSubmit,
    onCityPicked,
    scrollProps: {
      scrollEventThrottle: 16,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        viewport.current = { ...viewport.current, y: e.nativeEvent.contentOffset.y };
      },
      onLayout: (e: LayoutChangeEvent) => {
        viewport.current = { ...viewport.current, h: e.nativeEvent.layout.height };
        if (instagramFocused.current) reveal();
      },
    },
    instagramSlot: {
      onLayout: (e: LayoutChangeEvent) => {
        const { y, height } = e.nativeEvent.layout;
        field.current = { y, h: height };
      },
    },
    instagramInput: {
      returnKeyType: "done" as const,
      submitBehavior: "blurAndSubmit" as const,
      onSubmitEditing: () => Keyboard.dismiss(),
      onFocus: () => {
        instagramFocused.current = true;
        reveal();
      },
      onBlur: () => {
        instagramFocused.current = false;
      },
    },
  };
}
