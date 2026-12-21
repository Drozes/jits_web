import * as React from "react";
import {
  SearchSelect,
  type SearchSelectOption,
} from "@/components/ui/search-select";
import { loadCityDataset } from "@/lib/profile-setup/load-city-dataset";

interface CityDataset {
  search: (query: string, limit?: number) => string[];
  /** Every label in the bundled list. */
  all: readonly string[];
}

interface CityAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /**
   * Priority suggestions (the busiest gym cities, `gym_city_suggestions`, or a static
   * list of major metros when it has none) shown before the user types. The full US + Canada dataset powers matches once they start typing.
   * In strict mode only suggestions that are list labels are shown.
   */
  suggestions?: string[];
  /**
   * List-only picker: no free text, no `Use "..."` row, and Done never commits
   * the typed text. `onChange` only ever receives a label from the bundled
   * US + Canada list. Default false (free text allowed, as the setup step).
   */
  strict?: boolean;
  /**
   * Fired with the trimmed query when a query of 2+ characters matches no
   * city in the loaded list (a query typed before the list loads is checked
   * when it lands). It is not repeated for the same query twice in a row, but
   * every new unmatched query fires again (typing on past a no-match), so the
   * parent dedupes, e.g. once per sheet session.
   */
  onNoMatch?: (query: string) => void;
  /** Copy shown when a typed query matches nothing (default "No matches."). */
  noMatchesText?: string;
  /** Base testID passed through to SearchSelect. */
  testID?: string;
  /** Controlled open state (see SearchSelect); leave unset for the default. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Neutral note above the results (SearchSelect `hint`). */
  hint?: string | null;
  /** The search overlay finished dismissing (SearchSelect `onDismiss`, iOS only). */
  onDismiss?: () => void;
  /** Dynamic Type cap on the closed field (SearchSelect `triggerMaxFontSizeMultiplier`). */
  triggerMaxFontSizeMultiplier?: number;
}

const LIMIT = 30;
const EMPTY: string[] = [];

/**
 * City field for the profile-setup wizard. A thin wrapper over the shared
 * {@link SearchSelect} overlay: it lazy-loads the bundled offline US + Canada
 * dataset (`@jits/shared/geo`) on first open so the ~18k-entry list stays off
 * the cold-start path. By default it allows free text so a user can commit a
 * city we do not list (the setup field must never block activation); `strict`
 * turns that off for places that need a list label (the New gym sheet).
 */
export function CityAutocomplete({
  value,
  onChange,
  placeholder = "Select your city",
  suggestions = EMPTY,
  strict = false,
  onNoMatch,
  noMatchesText,
  testID,
  open,
  onOpenChange,
  hint,
  onDismiss,
  triggerMaxFontSizeMultiplier,
}: CityAutocompleteProps) {
  const [dataset, setDataset] = React.useState<CityDataset | null>(null);
  const [query, setQuery] = React.useState("");
  const mounted = React.useRef(true);
  React.useEffect(() => () => void (mounted.current = false), []);

  const loadDataset = React.useCallback(() => {
    if (dataset) return;
    void loadCityDataset().then((m) => {
      if (mounted.current) setDataset({ search: m.searchCities, all: m.NA_CITIES });
    });
  }, [dataset]);

  // The membership set is only needed (and only built) in strict mode.
  const labels = React.useMemo(
    () => (strict && dataset ? new Set(dataset.all) : null),
    [strict, dataset],
  );

  // Strict mode never offers a suggestion that is not a list label (gym
  // cities can be free text); until the list loads it offers none.
  const shownSuggestions = React.useMemo(
    () => (strict ? (labels ? suggestions.filter((s) => labels.has(s)) : EMPTY) : suggestions),
    [strict, labels, suggestions],
  );

  // One scan of the list per query, shared by the rows and the no-match check.
  const matches = React.useMemo(
    () => (query.length >= 2 && dataset ? dataset.search(query, LIMIT) : null),
    [query, dataset],
  );

  const options = React.useMemo<SearchSelectOption[]>(() => {
    const list =
      query.length < 2
        ? shownSuggestions.slice(0, LIMIT)
        : (matches ??
          // Dataset still loading: filter the priority suggestions for now.
          shownSuggestions
            .filter((s) => s.toLowerCase().includes(query.toLowerCase()))
            .slice(0, LIMIT));
    return list.map((l) => ({ label: l, value: l }));
  }, [query, matches, shownSuggestions]);

  const lastNoMatch = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!onNoMatch || !matches || matches.length > 0) return;
    if (lastNoMatch.current === query) return;
    lastNoMatch.current = query;
    onNoMatch(query);
  }, [onNoMatch, matches, query]);

  const handleSelect = React.useCallback(
    (next: string) => {
      // Belt and braces: strict mode rejects anything that is not a list label.
      if (strict && !labels?.has(next)) return;
      onChange(next);
    },
    [strict, labels, onChange],
  );

  return (
    <SearchSelect
      value={value}
      onSelect={handleSelect}
      title="City"
      placeholder={placeholder}
      searchPlaceholder="Start typing your city"
      options={options}
      allowFreeText={!strict}
      emptyHint="Start typing to search US and Canada cities."
      noMatchesText={noMatchesText}
      // Strict: a typed query waits for the list instead of saying "no match".
      loading={strict && !dataset && query.length >= 2}
      onOpen={loadDataset}
      onQueryChange={setQuery}
      testID={testID}
      open={open}
      onOpenChange={onOpenChange}
      hint={hint}
      onDismiss={onDismiss}
      triggerMaxFontSizeMultiplier={triggerMaxFontSizeMultiplier}
    />
  );
}
