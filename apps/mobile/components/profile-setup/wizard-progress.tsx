import { Text, View } from "react-native";
import { cn } from "@/lib/cn";

interface WizardProgressProps {
  currentIdx: number;
  total: number;
  label: string;
}

/**
 * ELO design system step indicator. Mono caps step counter + label,
 * with a track of 2x12 pips coloured cta for completed/current and
 * hairline-strong for upcoming.
 */
export function WizardProgress({ currentIdx, total, label }: WizardProgressProps) {
  return (
    <View className="gap-3">
      <View className="items-center gap-1">
        <Text className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-xl">
          Step {currentIdx + 1} of {total}
        </Text>
        <Text className="font-heading text-callout text-ink uppercase tracking-caps-l">
          {label}
        </Text>
      </View>
      <WizardPips currentIdx={currentIdx} total={total} accessibilityLabel="Profile setup progress" />
    </View>
  );
}

interface WizardPipsProps {
  currentIdx: number;
  total: number;
  accessibilityLabel: string;
  className?: string;
}

/**
 * The pip track alone (a `progressbar`): `h-1 w-12` segments `gap-2` apart,
 * Signal Red for done and current (brand chrome, kit decision 12),
 * `hairline-strong` for upcoming. Shared by `WizardProgress` and the signup
 * `StepBar` so both draw the same pips.
 */
export function WizardPips({ currentIdx, total, accessibilityLabel, className }: WizardPipsProps) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 1, max: total, now: currentIdx + 1 }}
      accessibilityLabel={accessibilityLabel}
      className={cn("flex-row justify-center gap-2", className)}
    >
      {Array.from({ length: total }).map((_, i) => (
        <View
          key={i}
          className={cn(
            "h-1 w-12",
            i <= currentIdx ? "bg-cta" : "bg-hairline-strong",
          )}
        />
      ))}
    </View>
  );
}
