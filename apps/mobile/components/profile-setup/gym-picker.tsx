import * as React from "react";
import { Plus } from "lucide-react-native";
import { SearchSelect, type SearchSelectOption } from "@/components/ui/search-select";
import { formatGymCityLabel } from "@jits/shared/gyms";
import type { GymSearchRow, InviterGym } from "@jits/shared/api/gyms";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { useGymSearch, GYM_SEARCH_MIN_CHARS } from "@/lib/profile-setup/use-gym-search";
import { GYM_COPY, inYourCitySection, joinInviterAt, useAsNewGym } from "@/lib/profile-setup/gym-copy";
import { FREE_AGENT_OPTION, NEW_GYM_OPTION, type SelectedGym } from "./types";

/** Picker value of the inviter's gym row (a gym id may also be a result row). */
const INVITER_PREFIX = "inviter:";

interface GymPickerProps {
  /** The wizard's `gymId` (a gym id, FREE_AGENT_OPTION, NEW_GYM_OPTION or ""). */
  value: string;
  /** Closed-trigger text (GS-21, or the free agent label). */
  displayLabel: string;
  /** The step's City: the search's reference city and the GS-4 section label. */
  city: string;
  disabled: boolean;
  inviter: InviterGym | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Query the picker reopens on (after the New gym sheet is cancelled). */
  initialQuery: string;
  onPickGym: (gym: SelectedGym) => void;
  onPickFreeAgent: () => void;
  /** `Use "{typed}" as a new gym`: open the New gym sheet. */
  onNewGym: (typed: string) => void;
  /** The New gym pane, drawn inside this picker's overlay (SearchSelect `pane`). */
  pane?: { content: React.ReactNode; onBack: () => void } | null;
  /** Focus the search on open (default true); false when the app opened it itself. */
  autoFocusSearch?: boolean;
}

const SECTION: Record<GymSearchRow["tier"], (city: string) => string> = {
  city: inYourCitySection,
  nearby: () => GYM_COPY.nearby,
  other: () => GYM_COPY.otherCities,
};

export function selectedFromRow(row: GymSearchRow): SelectedGym {
  return {
    id: row.id,
    name: row.name,
    cityLabel: row.city_label,
    listed: row.is_listed,
    instagramHandle: row.instagram_handle,
  };
}

export function selectedFromInviter(inviter: InviterGym): SelectedGym {
  return {
    id: inviter.gym.id,
    name: inviter.gym.name,
    cityLabel: inviter.gym.city_label,
    listed: inviter.gym.status === "active",
    instagramHandle: null,
    handleUnknown: true,
  };
}

/**
 * The Home Gym picker (spec 5.1 step 2, board P-GS-E1 frame 1): `search_gyms`
 * rows in server order under `In your city`, `Nearby` and `Other cities`,
 * each with its city line and `NOT LISTED YET` on unlisted rows. Pinned under
 * the results in every state (zero results, loading, error): `Use "{typed}"
 * as a new gym` once 2+ characters are typed, the inviter's gym when there is
 * one, and `Free agent (no gym)`, so the picker never dead-ends.
 */
export function GymPicker(props: GymPickerProps) {
  const { value, city, inviter, onPickGym, onPickFreeAgent, onNewGym } = props;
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
      })),
    [search.rows, city],
  );

  const pinned = React.useCallback(
    (query: string): SearchSelectOption[] => {
      const rows: SearchSelectOption[] = [];
      if (query.length >= GYM_SEARCH_MIN_CHARS) {
        rows.push({
          value: NEW_GYM_OPTION,
          label: useAsNewGym(query),
          subtitle: GYM_COPY.newGymSub,
          leading: <Plus size={16} color={tokens.textSecondary} />,
        });
      }
      if (inviter) {
        rows.push({
          value: `${INVITER_PREFIX}${inviter.gym.id}`,
          label: joinInviterAt(inviter.inviter_first_name, inviter.gym.name),
          subtitle: formatGymCityLabel(inviter.gym.city_label) ?? undefined,
          tag: inviter.gym.status === "active" ? undefined : GYM_COPY.notListedTag,
          selected: value === inviter.gym.id,
        });
      }
      rows.push({ value: FREE_AGENT_OPTION, label: GYM_COPY.freeAgent });
      return rows;
    },
    [inviter, value, tokens.textSecondary],
  );

  const onSelect = (next: string) => {
    if (next === FREE_AGENT_OPTION) return onPickFreeAgent();
    if (next === NEW_GYM_OPTION) return onNewGym(search.query.trim());
    if (inviter && next === `${INVITER_PREFIX}${inviter.gym.id}`) return onPickGym(selectedFromInviter(inviter));
    const row = search.rows.find((r) => r.id === next);
    if (row) onPickGym(selectedFromRow(row));
  };

  const browsing = search.query.trim().length < GYM_SEARCH_MIN_CHARS;
  return (
    <SearchSelect
      testID="setup-gym"
      value={value}
      displayLabel={props.displayLabel}
      onSelect={onSelect}
      title={GYM_COPY.pickerTitle}
      accessibilityLabel={GYM_COPY.pickerTitle}
      placeholder="Select your gym"
      searchPlaceholder={GYM_COPY.searchPlaceholder}
      options={options}
      pinnedOptions={pinned}
      onQueryChange={search.setQuery}
      loading={search.loading}
      errorText={search.error ? GYM_COPY.searchError : undefined}
      emptyHint={GYM_COPY.emptyCity}
      noMatchesText={browsing ? GYM_COPY.emptyCity : "No matches."}
      disabled={props.disabled}
      open={props.open}
      onOpenChange={props.onOpenChange}
      initialQuery={props.initialQuery}
      pane={props.pane}
      autoFocusSearch={props.autoFocusSearch}
    />
  );
}
