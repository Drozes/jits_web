/**
 * Explains the location ask before the system prompt, or, once the phone has
 * permanently refused it, points at the phone's settings.
 */
import * as React from "react";
import { Linking, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EyeOff, MapPin, Smartphone, X, type LucideIcon } from "lucide-react-native";
import { FormSheet } from "@/components/ui/form-sheet";
import { PressableScale } from "@/components/ui/pressable-scale";
import { SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/elo-system/button";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { HOME_MAT_COPY } from "@/lib/home-mat/copy";
import type { AskKind } from "@/lib/home-mat/model";

function Fact({ icon: Icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
  const tokens = useThemedTokens();
  return (
    <View accessible className="flex-row gap-[16px] px-[12px]">
      <Icon size={20} color={tokens.textSecondary} />
      <View className="flex-1">
        <Text className="font-heading text-callout text-ink">{title}</Text>
        <Text className="font-body text-small text-ink-2">{body}</Text>
      </View>
    </View>
  );
}

export interface AskSheetProps {
  open: boolean;
  /** Which note: the explanation, or the way into Settings. */
  ask: AskKind;
  onClose: () => void;
  /** "Continue": the system prompt comes next. */
  onContinue: () => void;
  onNotNow: () => void;
}

export function AskSheet({ open, ask, onClose, onContinue, onNotNow }: AskSheetProps) {
  const tokens = useThemedTokens();
  const insets = useSafeAreaInsets();
  const settings = ask === "settings";
  const title = settings ? HOME_MAT_COPY.settingsSheet.title : HOME_MAT_COPY.askSheet.title;

  const primary = () => {
    onClose();
    if (settings) void Linking.openSettings();
    else onContinue();
  };
  const notNow = () => {
    onNotNow();
    onClose();
  };

  return (
    <FormSheet open={open} busy={false} onClosed={onClose}>
      <View testID="home-mat-ask-sheet" className="gap-[16px] px-[16px]" style={{ paddingBottom: 16 + insets.bottom }}>
        <View className="flex-row items-center justify-between">
          <SheetTitle>{title}</SheetTitle>
          <PressableScale
            testID="home-mat-ask-close"
            accessibilityRole="button"
            accessibilityLabel={HOME_MAT_COPY.close}
            onPress={onClose}
            className="h-[44px] w-[44px] items-end justify-center"
          >
            <X size={20} color={tokens.textPrimary} />
          </PressableScale>
        </View>

        {settings ? (
          <Text className="font-body text-callout text-ink-2">{HOME_MAT_COPY.settingsSheet.body}</Text>
        ) : (
          <>
            <View accessible className="flex-row gap-[16px] rounded-md border border-hairline-strong bg-surface-3 p-[16px]">
              <View className="h-[48px] w-[48px] items-center justify-center rounded-xs border border-hairline-strong">
                <MapPin size={20} color={tokens.textPrimary} />
              </View>
              <View className="flex-1">
                <Text className="font-heading text-subhead text-ink">{HOME_MAT_COPY.askSheet.lead}</Text>
                <Text className="font-body text-body text-ink-2">{HOME_MAT_COPY.askSheet.leadBody}</Text>
              </View>
            </View>
            <Fact icon={EyeOff} title={HOME_MAT_COPY.askSheet.privateTitle} body={HOME_MAT_COPY.askSheet.privateBody} />
            <Fact icon={Smartphone} title={HOME_MAT_COPY.askSheet.openTitle} body={HOME_MAT_COPY.askSheet.openBody} />
          </>
        )}

        <View className="gap-[8px]">
          <Button
            testID="home-mat-ask-primary"
            label={settings ? HOME_MAT_COPY.settingsSheet.open : HOME_MAT_COPY.askSheet.continue}
            onPress={primary}
          />
          {settings ? null : (
            <Text className="text-center font-body text-small text-ink-2">{HOME_MAT_COPY.askSheet.next}</Text>
          )}
          <Button
            testID="home-mat-ask-sheet-not-now"
            variant="ghost"
            height={44}
            label={HOME_MAT_COPY.notNow}
            onPress={notNow}
          />
        </View>
      </View>
    </FormSheet>
  );
}
