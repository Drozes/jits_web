/**
 * DEV-ONLY (native spikes, slice N). Plain controls for the spike screen. No
 * brand review: this UI never ships (it is required under `__DEV__` only).
 * Inline styles from the themed tokens, because Tailwind's content globs do
 * not scan this folder.
 */
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { useThemedTokens } from "@/lib/theme/use-theme";

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const t = useThemedTokens();
  return (
    <View style={{ marginBottom: 20, borderRadius: 4, borderWidth: 1, borderColor: t.borderHairline, backgroundColor: t.bgSecondary, padding: 14 }}>
      <Text style={{ marginBottom: 10, fontSize: 16, fontWeight: "700", color: t.textPrimary }}>{title}</Text>
      {children}
    </View>
  );
}

export function Btn({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  const t = useThemedTokens();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={{
        marginBottom: 8,
        borderRadius: 3,
        borderWidth: 1,
        borderColor: t.borderHairlineStrong,
        backgroundColor: t.bgElevatedHover,
        paddingHorizontal: 12,
        paddingVertical: 12,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Text style={{ fontSize: 14, fontWeight: "700", color: t.textPrimary }}>{label}</Text>
    </Pressable>
  );
}

export function Choice<T extends string | number>({ options, value, onChange }: { options: { label: string; value: T }[]; value: T; onChange: (v: T) => void }) {
  const t = useThemedTokens();
  return (
    <View style={{ marginBottom: 10, flexDirection: "row", flexWrap: "wrap" }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={{
              marginRight: 8,
              marginBottom: 8,
              borderRadius: 3,
              borderWidth: 1,
              borderColor: on ? t.borderHairlineStrong : t.borderHairline,
              backgroundColor: on ? t.bgElevatedHover : t.bgPrimary,
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: on ? "700" : "400", color: on ? t.textPrimary : t.textSecondary }}>
              {on ? "[x] " : ""}
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Mono({ children }: { children: React.ReactNode }) {
  const t = useThemedTokens();
  return <Text style={{ fontFamily: "Menlo", fontSize: 11, color: t.textSecondary }}>{children}</Text>;
}

export function LogLines({ lines }: { lines: string[] }) {
  const t = useThemedTokens();
  return (
    <View style={{ marginTop: 8, borderRadius: 3, backgroundColor: t.bgPrimary, padding: 8 }}>
      {lines.length === 0 ? <Mono>no events yet</Mono> : lines.map((l, i) => <Mono key={i}>{l}</Mono>)}
    </View>
  );
}
