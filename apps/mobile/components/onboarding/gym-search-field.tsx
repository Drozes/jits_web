import * as React from "react";
import { Plus } from "lucide-react-native";
import { formatGymCityLabel } from "@jits/shared/gyms";
import type { GymSearchRow } from "@jits/shared/api/gyms";
import { selectedFromRow } from "@/components/profile-setup/gym-picker";
import { FREE_AGENT_OPTION, NEW_GYM_OPTION, type SelectedGym } from "@/components/profile-setup/types";
import { SearchSelect, type SearchSelectOption } from "@/components/ui/search-select";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { GYM_SEARCH_MIN_CHARS, useGymSearch } from "@/lib/profile-setup/use-gym-search";
import { GYM_COPY, inYourCitySection, useAsNewGym } from "@/lib/profile-setup/gym-copy";

export const SEARCH_GYMS = "Search gyms";

const SECTION: Record<GymSearchRow["tier"], (city: string) => string> = {
  city: inYourCitySection,
  nearby: () => GYM_COPY.nearby,
  other: () => GYM_COPY.otherCities,
};

export interface GymSearchFieldProps {
  /** The chosen gym id (marks its row); the trigger always reads "Search gyms". */
  gymId: string;
  city: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  autoFocusSearch: boolean;
  initialQuery: string;
  pane: { content: React.ReactNode; onBack: () => void } | null;
  onPickGym: (gym: SelectedGym) => void;
  onPickFreeAgent: () => void;
  onNewGym: (typed: string) => void;
}

/**
 * The "Search gyms" trigger of GK-07 and its overlay: the old GymPicker's
 * `search_gyms` sections and pinned rows (`Use "{typed}" as a new gym`, Free
 * agent) with the board's trigger copy. The choice itself shows in the Home
 * gym group under it, so the trigger keeps its placeholder. Disabled until
 * City has a value (the search is tiered by City, GS-1).
 */
export function GymSearchField(props: GymSearchFieldProps) {
  const { gymId, city, onPickGym, onPickFreeAgent, onNewGym } = props;
  const tokens = useThemedTokens();
  const search = useGymSearch({ city, enabled: props.open });
  const options = React.useMemo<SearchSelectOption[]>(
    () =>
      search.rows.map((row) => ({
        value: row.id,
        label: row.name,
        section: SECTION[row.tier](city),
        subtitle: formatGymCityLabel(row.city_label) ?? undefined,
        tag: row.is_listed ? undefined : GYM_COPY.notListedTag,
        selected: row.id === gymId,
      })),
    [search.rows, city, gymId],
  );
  const pinned = (query: string): SearchSelectOption[] => [
    ...(query.length >= GYM_SEARCH_MIN_CHARS
      ? [{ value: NEW_GYM_OPTION, label: useAsNewGym(query), subtitle: GYM_COPY.newGymSub, leading: <Plus size={16} color={tokens.textSecondary} /> }]
      : []),
    { value: FREE_AGENT_OPTION, label: GYM_COPY.freeAgent, selected: gymId === FREE_AGENT_OPTION },
  ];
  const onSelect = (next: string) => {
    if (next === FREE_AGENT_OPTION) return onPickFreeAgent();
    if (next === NEW_GYM_OPTION) return onNewGym(search.query.trim());
    const row = search.rows.find((r) => r.id === next);
    if (row) onPickGym(selectedFromRow(row));
  };
  const browsing = search.query.trim().length < GYM_SEARCH_MIN_CHARS;
  return (
    <SearchSelect
      testID="train-gym"
      value=""
      onSelect={onSelect}
      title={GYM_COPY.pickerTitle}
      accessibilityLabel={GYM_COPY.pickerTitle}
      placeholder={SEARCH_GYMS}
      searchPlaceholder={GYM_COPY.searchPlaceholder}
      options={options}
      pinnedOptions={pinned}
      onQueryChange={search.setQuery}
      loading={search.loading}
      errorText={search.error ? GYM_COPY.searchError : undefined}
      emptyHint={GYM_COPY.emptyCity}
      noMatchesText={browsing ? GYM_COPY.emptyCity : "No matches."}
      disabled={!city.trim()}
      open={props.open}
      onOpenChange={props.onOpenChange}
      autoFocusSearch={props.autoFocusSearch}
      initialQuery={props.initialQuery}
      pane={props.pane}
    />
  );
}
