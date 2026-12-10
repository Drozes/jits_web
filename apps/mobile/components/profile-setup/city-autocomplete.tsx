import * as React from "react";
import {
  SearchSelect,
  type SearchSelectOption,
} from "@/components/ui/search-select";
import { loadCityDataset } from "@/lib/profile-setup/load-city-dataset";

type SearchFn = (query: string, limit?: number) => string[];

interface CityDataset {
  search: SearchFn;
  /** Every label in the bundled list, for strict-mode membership checks. */
  labels: ReadonlySet<string>;
}

interface CityAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /**
   * Priority suggestions (e.g. the cities of active gyms) shown before the user
   * types. The full US + Canada dataset powers matches once they start typing.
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
   * Fired with the trimmed query each time a new query of 2+ characters
   * matches no city in the list (once per distinct query). The parent dedupes
   * further (e.g. once per sheet session).
   */
  onNoMatch?: (query: string) => void;
  /** Copy shown when a typed query matches nothing (strict mode default: "No matches."). */
  noMatchesText?: string;
  /** Base testID passed through to SearchSelect. */
  testID?: string;
}

const LIMIT = 30;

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
  suggestions = [],
  strict = false,
  onNoMatch,
  noMatchesText,
  testID,
}: CityAutocompleteProps) {
  const [dataset, setDataset] = React.useState<CityDataset | null>(null);
  const [query, setQuery] = React.useState("");
  const mounted = React.useRef(true);
  React.useEffect(() => () => void (mounted.current = false), []);

  const loadDataset = React.useCallback(() => {
    if (dataset) return;
    void loadCityDataset().then((m) => {
      if (mounted.current) {
        setDataset({ search: m.searchCities, labels: new Set(m.NA_CITIES) });
      }
    });
  }, [dataset]);

  // Strict mode never offers a suggestion that is not a list label (gym
  // cities can be free text); until the list loads it offers none.
  const shownSuggestions = React.useMemo(
    () =>
      strict
        ? dataset
          ? suggestions.filter((s) => dataset.labels.has(s))
          : []
        : suggestions,
    [strict, dataset, suggestions],
  );

  const getOptions = React.useCallback(
    (q: string): SearchSelectOption[] => {
      const labels =
        q.length < 2
          ? shownSuggestions.slice(0, LIMIT)
          : dataset
            ? dataset.search(q, LIMIT)
            : // Dataset still loading: filter the priority suggestions for now.
              shownSuggestions
                .filter((s) => s.toLowerCase().includes(q.toLowerCase()))
                .slice(0, LIMIT);
      return labels.map((l) => ({ label: l, value: l }));
    },
    [dataset, shownSuggestions],
  );

  // Report a no-match once per distinct query, and only against the loaded
  // list (a query typed before the list arrives is checked when it lands).
  const lastNoMatch = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!onNoMatch || !dataset || query.length < 2) return;
    if (dataset.search(query, 1).length > 0) return;
    if (lastNoMatch.current === query) return;
    lastNoMatch.current = query;
    onNoMatch(query);
  }, [onNoMatch, dataset, query]);

  const handleSelect = React.useCallback(
    (next: string) => {
      // Belt and braces: strict mode rejects anything that is not a list label.
      if (strict && !dataset?.labels.has(next)) return;
      onChange(next);
    },
    [strict, dataset, onChange],
  );

  return (
    <SearchSelect
      value={value}
      onSelect={handleSelect}
      title="City"
      placeholder={placeholder}
      searchPlaceholder="Start typing your city"
      getOptions={getOptions}
      allowFreeText={!strict}
      emptyHint="Start typing to search US and Canada cities."
      noMatchesText={noMatchesText}
      onOpen={loadDataset}
      onQueryChange={setQuery}
      testID={testID}
    />
  );
}
