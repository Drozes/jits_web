import * as React from "react";
import { TextInput, View } from "react-native";
import { Search } from "lucide-react-native";
import { usePalette } from "@/lib/theme/palette";
import { typeSize } from "@/lib/typography";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { FIGHT_RADIUS } from "../fight/fight-tokens";

/**
 * The finder's search (P-TKS-01 frames 2 and 6): "Search by name (3+
 * letters)" (deck TKS-A003, placeholder and label). From 3 letters the
 * server search runs (B-17). The clear control is the platform's own
 * (`clearButtonMode`). Focused, its edge is `ink-2` (the brand's focused
 * input), never red; otherwise the strong hairline.
 */
export function CrewSearch({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const p = usePalette();
  const [focused, setFocused] = React.useState(false);
  return (
    <View
      testID="crew-search-field"
      style={{
        height: 44,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingLeft: 12,
        backgroundColor: p.plate,
        borderWidth: 1,
        borderColor: focused ? p.text2 : p.strong,
        borderRadius: FIGHT_RADIUS.button,
      }}
    >
      <Search size={16} color={p.text3} />
      <TextInput
        testID="crew-search"
        accessibilityLabel={C["TKS-A003"]}
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={C["TKS-A003"]}
        placeholderTextColor={p.text3}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="while-editing"
        className="font-body"
        style={[typeSize("callout"), { flex: 1, height: 44, paddingRight: 8, color: p.text }]}
      />
    </View>
  );
}
