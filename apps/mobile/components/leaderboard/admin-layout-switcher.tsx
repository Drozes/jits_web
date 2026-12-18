import { Text, View } from "react-native";
import { Chip } from "@/components/ui/elo-system";
import type { RankingsLayoutChoice } from "@/lib/leaderboard/use-rankings-layout";

const OPTIONS: { value: RankingsLayoutChoice; label: string }[] = [
  { value: "classic", label: "Classic" },
  { value: "a", label: "A" },
  { value: "b", label: "B" },
  { value: "c", label: "C" },
  { value: "server", label: "Server" },
];

/**
 * Admins only (the screen renders it only for them; PFA M-2): a small
 * segmented control that overrides the Rankings layout on this phone.
 * `Server` clears the override and follows the server setting, which admins
 * change through admin tooling, never from here.
 */
export function AdminLayoutSwitcher({ choice, onChange }: { choice: RankingsLayoutChoice; onChange: (c: RankingsLayoutChoice) => void }) {
  return (
    <View testID="rankings-layout-switcher" className="flex-row items-center flex-wrap" style={{ gap: 6 }}>
      <Text className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps">Layout</Text>
      {OPTIONS.map((o) => (
        <Chip
          key={o.value}
          testID={`rankings-layout-option-${o.value}`}
          active={choice === o.value}
          onPress={() => onChange(o.value)}
          accessibilityLabel={`Rankings layout ${o.label}`}
          className="px-2 py-1"
        >
          {o.label}
        </Chip>
      ))}
    </View>
  );
}
