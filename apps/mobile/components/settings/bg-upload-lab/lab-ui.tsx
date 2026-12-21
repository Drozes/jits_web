import * as React from "react";
import { Text, View } from "react-native";
import { Button } from "@/components/ui/elo-system/button";
import { Plate } from "@/components/ui/elo-system/plate";

/**
 * Plain building blocks of the staff-only background upload lab (bead
 * jits-oibe.4). A diagnostic screen for staff, not a product surface: ELO
 * tokens only, no motion, secondary buttons except the one start CTA.
 */

export function LabSection({ title, children, testID }: { title: string; children: React.ReactNode; testID?: string }) {
  return (
    <Plate testID={testID} className="gap-2">
      <Text className="font-mono tabular-nums text-micro text-ink-3 uppercase tracking-caps-l">{title}</Text>
      {children}
    </Plate>
  );
}

export function LabLine({ children, testID }: { children: React.ReactNode; testID?: string }) {
  return (
    <Text testID={testID} selectable className="font-mono tabular-nums text-caption text-ink">
      {children}
    </Text>
  );
}

export function LabNote({ children }: { children: React.ReactNode }) {
  return <Text className="font-body text-caption text-ink-2 leading-relaxed">{children}</Text>;
}

export function LabButton({
  label,
  onPress,
  disabled,
  busy,
  primary,
  testID,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  primary?: boolean;
  testID?: string;
}) {
  return (
    <Button
      label={label}
      onPress={onPress}
      disabled={disabled}
      busy={busy}
      variant={primary ? "primary" : "secondary"}
      height={44}
      testID={testID}
      className="w-full"
    />
  );
}

export function LabRow({ children }: { children: React.ReactNode }) {
  return <View className="flex-row gap-2">{children}</View>;
}
