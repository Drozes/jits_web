/**
 * Keeps what Connect Claude has just said in sight at large text sizes: a new
 * view or notice starts at the top, and a new error line that would be out of
 * view is scrolled to. Nothing moves when the screen first appears.
 */
import * as React from "react";
import {
  Keyboard,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
} from "react-native";

/** Space left above or below a line that was scrolled to. */
const MARGIN = 16;

/**
 * `passive` is a line nobody asked for (a failed background read): it never
 * moves the page away from a notice or from the answer to an action. Returns
 * the cleanup for when the line goes.
 */
type Show = (line: View, passive: boolean) => () => void;

export const RevealContext = React.createContext<Show | null>(null);

interface Span {
  top: number;
  height: number;
}

/** The scroll offset that brings `line` into `page`, or null when it is all in view. */
export function revealOffset(offset: number, page: Span, line: Span): number | null {
  const toTop = line.top - page.top - MARGIN;
  if (line.top < page.top) return Math.max(0, offset + toTop);
  const below = line.top + line.height - (page.top + page.height);
  if (below <= 0) return null;
  // The least that shows the whole line, never past its first words.
  return Math.max(0, offset + Math.min(below + MARGIN, toTop));
}

/** For the screen: `view` names what is on it, so a change of view starts at the top. */
export function useRevealingScroll(view: string, notice: string | null) {
  const ref = React.useRef<ScrollView>(null);
  const offset = React.useRef(0);
  const answers = React.useRef(0);
  const shown = React.useRef({ view, notice });
  const settled = React.useRef(false);

  React.useEffect(() => {
    const before = shown.current;
    shown.current = { view, notice };
    settled.current = true;
    if (before.view === view && (!notice || before.notice === notice)) return;
    offset.current = 0;
    ref.current?.scrollTo({ y: 0, animated: false });
  }, [view, notice]);

  const show = React.useCallback<Show>((line, passive) => {
    if (!passive) answers.current += 1;
    const gone = () => {
      if (!passive) answers.current -= 1;
    };
    // A line that was there when the screen appeared stays where it is.
    if (!settled.current) return gone;
    const measure = () => {
      if (passive && (answers.current > 0 || shown.current.notice)) return;
      const page = ref.current as unknown as View | null;
      page?.measureInWindow((_x, top, _width, height) => {
        line.measureInWindow((_lineX, lineTop, _lineWidth, lineHeight) => {
          const keyboardTop = Keyboard.metrics()?.screenY ?? Infinity;
          const next = revealOffset(
            offset.current,
            { top, height: Math.min(height, keyboardTop - top) },
            { top: lineTop, height: lineHeight },
          );
          if (next !== null) ref.current?.scrollTo({ y: next, animated: true });
        });
      });
    };
    // Two frames: a change of view in the same commit scrolls to the top first,
    // and the line is measured where that leaves it.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(measure);
    });
    return () => {
      cancelAnimationFrame(frame);
      gone();
    };
  }, []);

  const onScroll = React.useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
  }, []);

  return { ref, onScroll, show };
}

/** Wraps a line that is scrolled to each time `message` appears or changes. */
export function Reveal({
  message,
  passive = false,
  children,
}: {
  message: string | null;
  passive?: boolean;
  children: React.ReactNode;
}) {
  const show = React.useContext(RevealContext);
  const ref = React.useRef<View>(null);

  React.useEffect(() => {
    if (!message || !show || !ref.current) return;
    return show(ref.current, passive);
  }, [message, passive, show]);

  return (
    <View ref={ref} collapsable={false}>
      {children}
    </View>
  );
}
