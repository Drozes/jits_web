import * as React from "react";
import { ScrollView, Text } from "react-native";
import { StatePressable } from "@/components/ui/state-pressable";
import { usePalette, type Palette } from "@/lib/theme/palette";
import { TABULAR, TRACKING, typeStep } from "@/lib/typography";
import type { LibraryFilter, OutcomeFilter } from "@/lib/film-room/rows";

const OUTCOMES: { id: OutcomeFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "win", label: "Wins" },
  { id: "loss", label: "Losses" },
  { id: "draw", label: "Draws" },
];

/**
 * The kit Chip's selected treatment (`components/ui/elo-system/chip.tsx`,
 * DESIGN.md Open decision 14) on this row's 36 pt mono chip: selected =
 * `plate-bright` fill + `hairline-strong` edge + `ink` label; unselected =
 * `plate` fill + `hairline-strong` edge + `ink-2` label. Never inverted and
 * never red. The kit Chip itself is not used here: it is a 10px DM Sans
 * chip with no fixed height, and this row keeps its 36 pt mono chips.
 */
export function filterChipColors(p: Palette, on: boolean): { fill: string; edge: string; label: string } {
  return on ? { fill: p.panel, edge: p.strong, label: p.text } : { fill: p.plate, edge: p.strong, label: p.text2 };
}

function Chip({ label, on, onPress, testID, a11y, role = "tab" }: { label: string; on: boolean; onPress: () => void; testID: string; a11y?: string; role?: "tab" | "button" }) {
  const c = filterChipColors(usePalette(), on);
  return (
    <StatePressable
      dim
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      // 36 pt chip + 4 pt slop above and below = a 44 pt target.
      hitSlop={{ top: 4, bottom: 4 }}
      style={{
        height: 36,
        paddingHorizontal: 14,
        borderRadius: 2,
        justifyContent: "center",
        borderWidth: 1,
        borderColor: c.edge,
        backgroundColor: c.fill,
      }}
    >
      <Text className="font-mono-bold uppercase" style={[typeStep("caption"), { letterSpacing: TRACKING["caps-l"], color: c.label }, TABULAR]}>
        {label}
      </Text>
    </StatePressable>
  );
}

interface FilterChipsProps {
  filter: LibraryFilter;
  /** Display name of the picked opponent, when one is picked. */
  opponentName: string | null;
  onOutcome: (outcome: OutcomeFilter) => void;
  onOpenOpponents: () => void;
}

/** All / Wins / Losses / Draws, then the opponent picker chip. */
export function FilterChips({ filter, opponentName, onOutcome, onOpenOpponents }: FilterChipsProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel="Filter matches"
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
      style={{ marginHorizontal: -16 }}
    >
      {OUTCOMES.map((o) => (
        <Chip key={o.id} testID={`film-filter-${o.id}`} label={o.label} on={filter.outcome === o.id} onPress={() => onOutcome(o.id)} />
      ))}
      <Chip
        testID="film-filter-opponent"
        label={opponentName ? `vs ${opponentName} ▾` : "Opponent ▾"}
        a11y={opponentName ? `Opponent filter, ${opponentName}` : "Filter by opponent"}
        on={!!filter.opponentId}
        // Opens a picker rather than selecting a tab.
        role="button"
        onPress={onOpenOpponents}
      />
    </ScrollView>
  );
}
