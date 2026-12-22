import * as React from "react";
import { AccessibilityInfo, ActivityIndicator, FlatList, Modal, Pressable, Text, TextInput, View, useWindowDimensions } from "react-native";
import { PressableScale } from "@/components/ui/pressable-scale";
import { useWindowInsets } from "@/lib/layout/window-insets";
import { useAndroidKeyboardHeight } from "@/lib/layout/android-keyboard-height";
import { X } from "lucide-react-native";
import { cn } from "@/lib/cn";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useKeyboardAppearance } from "@/lib/theme/resolved-scheme";
import { TRACKING, typeSize, typeStep } from "@/lib/typography";
import { useModalAnimation } from "@/lib/motion";
import { SelectCheck } from "@/components/ui/elo-system/selection";
import { Label } from "@/components/ui/elo-system/label";
import { MetaTag } from "@/components/ui/elo-system/meta-tag";

/** The overlay header's side padding (`px-4`, 14pt) and the gap between the title and Done (`gap-3`, 10.5pt). */
const HEADER_SIDE_PADDING = 14;
const HEADER_GAP = 10.5;
/** An upper bound on a DM Sans Bold capital's advance: 0.8em. */
const CAPS_ADVANCE_EM = 0.8;
/** Done at 1x, erring wide: four callout capitals plus `tracking-caps-l` after each. */
const HEADER_DONE_AT_1X = 4 * (CAPS_ADVANCE_EM * typeStep("callout").fontSize + TRACKING["caps-l"]);

/**
 * The overlay header's Dynamic Type cap (jits-643p.22): the largest scale,
 * rounded down to hundredths, at which the caps title (small, `tracking-caps-l`)
 * and Done (callout) fit one row with the gap between them, so at the largest
 * text sizes "HOME GYM" never runs into "DONE". Widths err wide (0.8em a
 * capital). At 1x nothing changes; never below 1 (`maxFontSizeMultiplier`
 * ignores values under 1). The title may still wrap (it can shrink), so even a
 * title too long for the cap never touches Done.
 */
export function searchSelectHeaderFontScaleCap(title: string, windowWidth: number): number {
  const titleAt1x = title.length * (CAPS_ADVANCE_EM * typeStep("small").fontSize + TRACKING["caps-l"]);
  const room = windowWidth - 2 * HEADER_SIDE_PADDING - HEADER_GAP;
  const fit = Math.floor((room / (titleAt1x + HEADER_DONE_AT_1X)) * 100 + 1e-6) / 100;
  return Math.max(1, fit);
}

export interface SearchSelectOption {
  label: string;
  value: string;
  /**
   * Section this row belongs to (e.g. "In your city \u00b7 Toronto, ON"). A
   * caps header is drawn above the first row of each run of consecutive rows
   * that share a section, so pass rows already grouped in display order.
   * Rows without a section get no header.
   */
  section?: string;
  /** Second line under the label (e.g. a gym's city label). */
  subtitle?: string;
  /** Small caps tag after the label (e.g. "Not listed yet"; drawn uppercase). */
  tag?: string;
  /** Leading glyph (e.g. a plus box on a "new gym" row). */
  leading?: React.ReactNode;
  /**
   * Draw this row as selected even though its `value` is not the picker's
   * `value` (a pinned row whose value is namespaced, e.g. the inviter's gym).
   */
  selected?: boolean;
}

/** Pinned rows: a fixed list, or computed from the trimmed query. */
export type SearchSelectPinned =
  | SearchSelectOption[]
  | ((query: string) => SearchSelectOption[]);

type SearchSelectSource =
  | {
      /**
       * Compute the rows for a (trimmed, possibly empty) query. Should return
       * already-ranked options. Keep it memoized by the parent so the
       * per-keystroke filter does not re-run needlessly.
       */
      getOptions: (query: string) => SearchSelectOption[];
      options?: never;
    }
  | {
      /**
       * Rows shown verbatim, for async sources: the parent fetches on
       * `onQueryChange` and passes the latest results here (no local filter).
       */
      options: SearchSelectOption[];
      getOptions?: never;
    };

type SearchSelectProps = SearchSelectSource & {
  /** Current selected value (an option value, or free-text string for cities). */
  value: string;
  /**
   * Label shown in the closed trigger. For option lists pass the selected
   * option's label; for free-text fields (city) leave undefined to show `value`.
   */
  displayLabel?: string;
  onSelect: (value: string) => void;
  /** Header shown at the top of the overlay (e.g. "City", "Home Gym"). */
  title: string;
  /** Closed-trigger placeholder. */
  placeholder: string;
  /** Overlay search-input placeholder. */
  searchPlaceholder?: string;
  /** Allow committing the typed text verbatim as the value (cities). */
  allowFreeText?: boolean;
  /** Hint shown when there is nothing to pick yet (empty query, no results). */
  emptyHint?: string;
  /**
   * Neutral note drawn under the search input, above the results, in every
   * state of this opening (`-hint`, `ink-2`, announced politely), e.g. the
   * signup location card's "No problem. Type your city." Never an error.
   */
  hint?: string | null;
  /** Fired when the overlay opens, e.g. to lazy-load a dataset. */
  onOpen?: () => void;
  disabled?: boolean;
  /**
   * Base testID. The trigger gets it verbatim; overlay parts derive from it:
   * `-search`, `-clear`, `-close` (its label `-done-label`), `-empty`, `-option-<value>`.
   */
  testID?: string;
  /**
   * Field name for the closed trigger (defaults to `title`). The accessible
   * label is `<name>, <selected label or placeholder>`.
   */
  accessibilityLabel?: string;
  /** Copy shown when a non-empty query matches nothing. */
  noMatchesText?: string;
  /** Options still offered under the no-matches copy (e.g. an "Other" catch-all). */
  noMatchesOptions?: SearchSelectOption[];
  /**
   * Rows always drawn after the results, in every state: empty query, results,
   * zero results, loading and error. They are never filtered by the query.
   * Their testIDs are `-pinned-<value>`.
   */
  pinnedOptions?: SearchSelectPinned;
  /**
   * Fired with the trimmed query on every change, and when the overlay opens
   * with the query it opens on (`initialQuery`, else ""). For async sources;
   * the parent debounces.
   */
  onQueryChange?: (query: string) => void;
  /**
   * Controlled open state. Leave undefined for the default (the trigger opens
   * the overlay; Done, a pick or Android back close it). When set, the parent
   * owns it: every open or close request goes through `onOpenChange`.
   */
  open?: boolean;
  /** Fired with the requested open state (trigger, Done, pick, Android back), in both modes. */
  onOpenChange?: (open: boolean) => void;
  /**
   * Query the overlay opens on (default ""), e.g. to reopen a picker with
   * what the athlete had typed after a sheet on top of it is cancelled.
   */
  initialQuery?: string;
  /**
   * Dynamic Type cap on the closed trigger's text (default: none, the OS
   * scale). The trigger is a fixed 42pt row, so a caller that must hold the
   * largest sizes passes about 2 (callout's line is then 36pt, inside it).
   */
  triggerMaxFontSizeMultiplier?: number;
  /** Async results are in flight: a spinner (`-loading`) shows above the results. */
  loading?: boolean;
  /**
   * Async search failed: this copy (`-error`) replaces the results and the
   * empty hint. Pinned rows stay.
   */
  errorText?: string;
  /**
   * A second pane drawn INSIDE the open overlay in place of the search
   * header and results (e.g. the New gym form). Swapping panes never
   * dismisses or presents a Modal, so there is no modal-to-modal handoff
   * (iOS refuses a present while another Modal is still dismissing). The
   * query is kept while the pane shows. Android back calls `onBack`.
   */
  pane?: { content: React.ReactNode; onBack: () => void } | null;
  /**
   * The overlay has finished dismissing (iOS only: the RN Modal's
   * `onDismiss`). For a parent that presents another Modal next and must not
   * do it while this one is still animating out.
   */
  onDismiss?: () => void;
  /**
   * Focus the search input when the overlay opens (default true). False
   * keeps the keyboard down so the first rows stay in view, e.g. a picker
   * the app opens by itself on a ready list.
   */
  autoFocusSearch?: boolean;
};

type Row =
  | { kind: "free"; label: string; value: string }
  | ({ kind: "option" } & SearchSelectOption)
  | { kind: "section"; label: string; value: string };

/**
 * Single search-overlay primitive shared by every long picker on mobile (the
 * city field and the gym field). Tapping the trigger opens a full-screen Modal
 * with the search input pinned to the top and a results list filling the space
 * between it and the keyboard, the standard mobile autocomplete pattern.
 *
 * This pattern (rather than an inline dropdown) is deliberate: on the React
 * Native New Architecture an inline list opens behind the keyboard at the bottom
 * of a form and nests a second vertical scroller inside the screen scroll. The
 * overlay sidesteps all of that and scales to large option lists via FlatList
 * virtualization.
 *
 * The Modal MUST be `transparent` (not `presentationStyle="fullScreen"`): a
 * full-screen modal presents in a separate native window where the root
 * ThemeProvider's NativeWind CSS variables never cascade in, so every themed
 * class (`bg-surface`, `text-ink`, ...) resolves to nothing and the overlay
 * renders blank. A transparent modal stays in the same window (proven by the
 * DOB picker); we paint the opaque full-screen surface ourselves via an inline
 * token background so it never depends on a className var resolving.
 */
export function SearchSelect({
  value,
  displayLabel,
  onSelect,
  title,
  placeholder,
  searchPlaceholder = "Start typing to search",
  getOptions,
  options: staticOptions,
  allowFreeText = false,
  emptyHint = "Start typing to search.",
  hint,
  onOpen,
  disabled,
  testID,
  accessibilityLabel,
  noMatchesText,
  noMatchesOptions,
  pinnedOptions,
  onQueryChange,
  loading = false,
  errorText,
  open: openProp,
  onOpenChange,
  initialQuery,
  triggerMaxFontSizeMultiplier,
  pane,
  onDismiss,
  autoFocusSearch = true,
}: SearchSelectProps) {
  const tokens = useThemedTokens();
  const keyboardAppearance = useKeyboardAppearance();
  const animationType = useModalAnimation("slide");
  const insets = useWindowInsets();
  const { width: windowWidth } = useWindowDimensions();
  const headerCap = searchSelectHeaderFontScaleCap(title, windowWidth);
  const [openState, setOpenState] = React.useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : openState;
  const keyboardHeight = useAndroidKeyboardHeight(open);
  const requestOpen = (next: boolean) => {
    if (!controlled) setOpenState(next);
    onOpenChange?.(next);
  };
  const [query, setQuery] = React.useState(() => (open ? (initialQuery ?? "") : ""));

  // Every opening (trigger or parent) starts on `initialQuery`; set during
  // render so the first open frame never shows the previous query.
  const [wasOpen, setWasOpen] = React.useState(open);
  // The hint this opening started with: the open-edge effect announces it,
  // so its row must not ALSO be a live region (TalkBack would read it twice).
  const [hintAtOpen, setHintAtOpen] = React.useState(open ? (hint ?? null) : null);
  if (open !== wasOpen) {
    setWasOpen(open);
    setHintAtOpen(open ? (hint ?? null) : null);
    if (open) setQuery(initialQuery ?? "");
  }

  const trimmed = query.trim();
  const rows = React.useMemo<Row[]>(() => {
    if (errorText) return [];
    const options = staticOptions ?? getOptions?.(trimmed) ?? [];
    const list: Row[] = [];
    let section: string | undefined;
    for (const o of options) {
      if (o.section && o.section !== section) {
        list.push({ kind: "section", label: o.section, value: o.section });
      }
      section = o.section;
      list.push({ kind: "option", ...o });
    }
    if (
      allowFreeText &&
      trimmed.length > 0 &&
      !options.some((o) => o.label.toLowerCase() === trimmed.toLowerCase())
    ) {
      list.unshift({ kind: "free", label: trimmed, value: trimmed });
    }
    return list;
  }, [getOptions, staticOptions, trimmed, allowFreeText, errorText]);

  const pinned = React.useMemo(
    () => (typeof pinnedOptions === "function" ? pinnedOptions(trimmed) : (pinnedOptions ?? [])),
    [pinnedOptions, trimmed],
  );

  // Report the trimmed query only when it actually changes (typing a trailing
  // space is not a new search).
  const lastReported = React.useRef<string | null>(null);
  const reportQuery = (next: string) => {
    if (!onQueryChange || lastReported.current === next) return;
    lastReported.current = next;
    onQueryChange(next);
  };
  const changeQuery = (next: string) => {
    setQuery(next);
    reportQuery(next.trim());
  };

  // Exactly one onQueryChange report per opening, with the query it opens on
  // (the dedupe is reset first, so reopening on the same query reports again).
  // A trigger open reports synchronously in openPicker, in the same event as
  // the open, so a parent that derives rows from the query (CityAutocomplete)
  // never renders one frame of the previous query's rows; the open-edge effect
  // then skips its report. A parent-driven open is reported by the effect.
  const reportedThisOpen = React.useRef(false);
  const reportOpening = () => {
    lastReported.current = null;
    reportQuery((initialQuery ?? "").trim());
  };
  // Starts false so a picker mounted open still reports and fires onOpen.
  const opened = React.useRef(false);
  React.useEffect(() => {
    if (open && !opened.current) {
      // The hint is drawn above the results, but focus lands on the search
      // input, so VoiceOver would never reach it: say it, queued behind the
      // focus announcement.
      if (hint) AccessibilityInfo.announceForAccessibilityWithOptions(hint, { queue: true });
      const start = (initialQuery ?? "").trim();
      // Skip only the report the trigger already made for this same query.
      if (!(reportedThisOpen.current && lastReported.current === start)) reportOpening();
      onOpen?.();
    }
    // An open or close edge consumes the trigger's report either way.
    if (open !== opened.current) reportedThisOpen.current = false;
    opened.current = open;
    // Only the open edge matters; the callbacks are read at that moment.
  }, [open]);
  // Controlled: a parent that ignored the trigger's request leaves the picker
  // closed; drop the pending flag on the next commit so a later
  // parent-driven open still reports.
  React.useEffect(() => {
    if (!open) reportedThisOpen.current = false;
  });

  const openPicker = () => {
    if (disabled) return;
    reportOpening();
    reportedThisOpen.current = true;
    requestOpen(true);
  };
  const close = () => requestOpen(false);
  const select = (next: string) => {
    onSelect(next);
    requestOpen(false);
  };

  const shown = displayLabel || value;
  const tid = (suffix: string) => (testID ? `${testID}-${suffix}` : undefined);

  const renderOption = (item: Row, pinnedRow = false) => {
    if (item.kind === "section") {
      return (
        <View
          testID={tid(`section-${item.value}`)}
          accessible
          accessibilityRole="header"
          className="px-4 pt-4 pb-1.5"
        >
          <Label weight="bold" tracking="caps-xl">
            {item.label}
          </Label>
        </View>
      );
    }
    const option = item.kind === "option" ? item : undefined;
    const selected = !!option && (option.selected ?? option.value === value);
    const a11y =
      item.kind === "free"
        ? `Use ${item.label}`
        : [option?.label, option?.tag, option?.subtitle].filter(Boolean).join(", ");
    const rowTestID =
      item.kind === "free"
        ? tid("free")
        : tid(`${pinnedRow ? "pinned" : "option"}-${item.value}`);
    return (
      <Pressable
        key={`${pinnedRow ? "pinned" : item.kind}:${item.value}`}
        testID={rowTestID}
        onPress={() => select(item.value)}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityState={{ selected }}
        // Selected = the plate-bright step + an ink check, never red (WP2, R3 ST-2).
        className={cn(
          "px-4 flex-row items-center justify-between border-b border-hairline",
          // 44pt touch target at least (rem 14, so min-h-11 would be 38.5).
          option?.subtitle ? "min-h-14" : "min-h-[44px]",
          selected ? "bg-surface-4 active:bg-surface-3" : "active:bg-surface-3",
        )}
      >
        {option?.leading ? <View className="mr-2.5">{option.leading}</View> : null}
        <View className="flex-1 py-3 gap-0.5">
          <View className="flex-row items-center gap-2">
            <Text
              className="text-callout font-body text-ink flex-shrink"
              numberOfLines={1}
            >
              {item.kind === "free" ? `Use "${item.label}"` : item.label}
            </Text>
            {option?.tag ? <MetaTag>{option.tag}</MetaTag> : null}
          </View>
          {option?.subtitle ? (
            <Text className="text-small font-body text-ink-3" numberOfLines={1}>
              {option.subtitle}
            </Text>
          ) : null}
        </View>
        {selected ? (
          <View className="ml-2">
            <SelectCheck size={16} />
          </View>
        ) : null}
      </Pressable>
    );
  };

  const statusRow = errorText ? (
    <View className="px-4 py-6">
      <Text
        testID={tid("error")}
        accessibilityLiveRegion="polite"
        className="font-body text-body text-ink-2"
      >
        {errorText}
      </Text>
    </View>
  ) : null;
  const loadingRow = loading && !errorText ? (
    <View className="px-4 py-4 items-start">
      <ActivityIndicator
        testID={tid("loading")}
        accessibilityLabel="Loading"
        size="small"
        color={tokens.textTertiary}
      />
    </View>
  ) : null;
  const hintRow = hint ? (
    <View className="px-4 pt-4 pb-1">
      <Text
        testID={tid("hint")}
        // Announced at the open edge; only a hint that arrives later is a live region.
        accessibilityLiveRegion={hint === hintAtOpen ? "none" : "polite"}
        className="font-body text-body text-ink-2"
      >
        {hint}
      </Text>
    </View>
  ) : null;
  const pinnedFooter =
    pinned.length > 0 ? (
      <View className="mt-2 border-t border-hairline-strong">
        {pinned.map((o) => renderOption({ kind: "option", ...o }, true))}
      </View>
    ) : null;

  return (
    <>
      {/*
       * The press-feedback variant (active:) MUST live on the Pressable, not on a
       * child View. On NativeWind v4 an interaction variant on a nested non-press
       * component makes css-interop attach a press responder to that View, which
       * swallows the touch so the parent Pressable's onPress never fires (the
       * trigger looks dead). This mirrors the working ui/select.tsx trigger.
       */}
      <Pressable
        testID={testID}
        onPress={openPicker}
        disabled={disabled}
        accessibilityRole="button"
        // The value lives in the name (not only the hint): hints are optional on
        // iOS and read after a pause, so the current selection must be spoken first.
        accessibilityLabel={`${accessibilityLabel ?? title}, ${shown || placeholder}`}
        accessibilityHint="Opens search"
        accessibilityState={{ disabled: !!disabled }}
        className="active:opacity-70"
      >
        <View
          className={cn(
            "bg-surface-3 border border-hairline-strong rounded-xs h-12 px-4 flex-row items-center justify-between",
            disabled && "opacity-50",
          )}
        >
          <Text
            className={cn(
              "text-callout font-body flex-1",
              shown ? "text-ink" : "text-ink-3",
            )}
            numberOfLines={1}
            maxFontSizeMultiplier={triggerMaxFontSizeMultiplier}
          >
            {shown || placeholder}
          </Text>
          <Text maxFontSizeMultiplier={triggerMaxFontSizeMultiplier} className="text-callout text-ink-3 ml-2">
            {"⌕"}
          </Text>
        </View>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType={animationType}
        onRequestClose={pane ? pane.onBack : close}
        onDismiss={onDismiss}
        statusBarTranslucent
      >
        <View
          style={{
            flex: 1,
            paddingTop: insets.top,
            backgroundColor: tokens.bgPrimary,
          }}
        >
          {pane ? (
            <View testID={tid("pane")} style={{ flex: 1 }}>
              {pane.content}
            </View>
          ) : (
            <>
          <View className="px-4 pt-2 pb-3 gap-3 border-b border-hairline">
            <View className="flex-row items-center justify-between gap-3">
              <Text
                testID={tid("title")}
                maxFontSizeMultiplier={headerCap}
                className="flex-shrink font-heading text-small text-ink uppercase tracking-caps-l"
              >
                {title}
              </Text>
              <PressableScale
                testID={tid("close")}
                onPress={close}
                accessibilityLabel="Done"
                hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
                accessibilityRole="button"
              >
                <Text testID={tid("done-label")} maxFontSizeMultiplier={headerCap} className="font-heading text-callout text-ink-2 uppercase tracking-caps-l">
                  Done
                </Text>
              </PressableScale>
            </View>
            <View className="justify-center">
              <TextInput
                testID={tid("search")}
                accessibilityLabel={`Search ${title}`}
                value={query}
                onChangeText={changeQuery}
                placeholder={searchPlaceholder}
                placeholderTextColor={tokens.textTertiary}
                keyboardAppearance={keyboardAppearance}
                autoFocus={autoFocusSearch}
                autoCapitalize="words"
                autoCorrect={false}
                returnKeyType={allowFreeText ? "done" : "search"}
                onSubmitEditing={() => {
                  if (allowFreeText && trimmed) select(trimmed);
                }}
                className="bg-surface-3 border border-hairline-strong rounded-xs pl-4 pr-11 py-3 font-body text-ink"
                style={typeSize("callout")}
              />
              {query.length > 0 ? (
                <Pressable
                  testID={tid("clear")}
                  onPress={() => changeQuery("")}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  className="absolute right-3 h-7 w-7 items-center justify-center active:opacity-70"
                >
                  <X size={16} color={tokens.textTertiary} />
                </Pressable>
              ) : null}
            </View>
          </View>

          <FlatList
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingBottom: insets.bottom + 24 + keyboardHeight }}
              data={rows}
              // Index-based: a section may repeat out of order and a value may
              // sit in two sections, so kind:value alone is not unique.
              keyExtractor={(r, i) => `${i}:${r.kind}:${r.value}`}
              keyboardShouldPersistTaps="always"
              keyboardDismissMode="none"
              // Input is pinned at the top, but the results list runs to the
              // bottom; track the keyboard so the lowest matches stay reachable
              // (iOS-only, no-op elsewhere) since there is no KeyboardAvoidingView.
              // Android pads by the keyboard height instead (jits-mafl.2 M9).
              automaticallyAdjustKeyboardInsets
              ListHeaderComponent={
                hintRow ? (
                  <>
                    {hintRow}
                    {statusRow ?? loadingRow}
                  </>
                ) : (
                  (statusRow ?? loadingRow)
                )
              }
              ListFooterComponent={pinnedFooter}
              ListEmptyComponent={
                errorText || loading ? null : (
                <View>
                  <View className="px-4 py-6">
                    <Text testID={tid("empty")} className="font-body text-body text-ink-3">
                      {trimmed.length === 0
                        ? emptyHint
                        : allowFreeText
                          ? "No matches. Press Done to keep what you typed."
                          : (noMatchesText ?? "No matches.")}
                    </Text>
                  </View>
                  {trimmed.length > 0
                    ? noMatchesOptions?.map((o) => renderOption({ kind: "option", ...o }))
                    : null}
                </View>
                )
              }
              renderItem={({ item }) => renderOption(item)}
            />
            </>
          )}
        </View>
      </Modal>
    </>
  );
}
