/**
 * The drawn states of the Home "On the mat now" strip. All share one minimum
 * height, so the feed under the strip does not move when the state changes.
 */
import * as React from "react";
import { ScrollView, Text, View } from "react-native";
import { ChevronRight, MapPin, Users } from "lucide-react-native";
import type { HomeMatPerson } from "@jits/shared/api/home-mat";
import { Avatar } from "@/components/ui/avatar";
import { PressableScale } from "@/components/ui/pressable-scale";
import { SkeletonBlock, SkeletonProvider } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/elo-system/button";
import { Label } from "@/components/ui/elo-system/label";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { HOME_MAT_COPY, NOBODY_COPY } from "@/lib/home-mat/copy";
import {
  faceSpokenLabel,
  firstNameOf,
  relationLabel,
  type AskKind,
  type NobodyReason,
} from "@/lib/home-mat/model";

/** Header (44) + face column (about 90) + padding. */
export const STRIP_MIN_HEIGHT = 146;
const FACE_SIZE = 48;
const COLUMN_WIDTH = 64;
/** Text in the strip stops growing here, so a face column stays one column. */
const MAX_FONT_SCALE = 1.4;

export function StripHeader({ onPress }: { onPress: () => void }) {
  const tokens = useThemedTokens();
  return (
    <PressableScale
      testID="home-mat-header"
      accessibilityRole="button"
      accessibilityLabel={HOME_MAT_COPY.headerSpoken}
      onPress={onPress}
      className="h-[44px] flex-row items-center justify-between px-[16px] pt-[8px]"
    >
      <Label weight="bold" className="text-ink-2" maxFontSizeMultiplier={MAX_FONT_SCALE}>
        {HOME_MAT_COPY.header}
      </Label>
      <View className="flex-row items-center gap-[2px]">
        <Label className="text-ink-2" maxFontSizeMultiplier={MAX_FONT_SCALE}>
          {HOME_MAT_COPY.arena}
        </Label>
        <ChevronRight size={12} color={tokens.textSecondary} />
      </View>
    </PressableScale>
  );
}

const SKELETON_COLUMNS = [0, 1, 2, 3];

/** Face columns at the size the real ones have. */
export function FacesSkeleton() {
  return (
    <View testID="home-mat-skeleton" className="pt-[6px]">
      <SkeletonProvider>
        <View className="flex-row gap-[8px] px-[16px]">
          {SKELETON_COLUMNS.map((i) => (
            <View key={i} style={{ width: COLUMN_WIDTH }} className="gap-[6px]">
              <SkeletonBlock width={FACE_SIZE} height={FACE_SIZE} radius="xs" />
              <SkeletonBlock width={44} height={11} radius="xs" />
              <SkeletonBlock width={52} height={9} radius="xs" />
            </View>
          ))}
        </View>
      </SkeletonProvider>
    </View>
  );
}

function ColumnText({ top, bottom }: { top: string; bottom: string }) {
  return (
    <View>
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        className="font-heading text-body text-ink"
      >
        {top}
      </Text>
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        className="font-body text-caption text-ink-2"
      >
        {bottom}
      </Text>
    </View>
  );
}

function AskSquare({ ask, onPress }: { ask: AskKind; onPress: (ask: AskKind) => void }) {
  const tokens = useThemedTokens();
  const copy = HOME_MAT_COPY.square[ask];
  return (
    <PressableScale
      testID="home-mat-ask-square"
      accessibilityRole="button"
      accessibilityLabel={copy.spoken}
      onPress={() => onPress(ask)}
      style={{ width: COLUMN_WIDTH }}
      className="gap-[6px]"
    >
      <View
        style={{ width: FACE_SIZE, height: FACE_SIZE }}
        className="items-center justify-center rounded-xs border border-dashed border-hairline-strong"
      >
        <MapPin size={18} color={tokens.textSecondary} />
      </View>
      <ColumnText top={copy.top} bottom={copy.bottom} />
    </PressableScale>
  );
}

export interface FacesRowProps {
  people: readonly HomeMatPerson[];
  ask: AskKind | null;
  onFace: (person: HomeMatPerson) => void;
  onAsk: (ask: AskKind) => void;
}

export function FacesRow({ people, ask, onFace, onAsk }: FacesRowProps) {
  return (
    <ScrollView
      testID="home-mat-faces"
      horizontal
      showsHorizontalScrollIndicator={false}
      // The top padding keeps the live dot inside the scroll view's bounds.
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, gap: 8 }}
    >
      {people.map((person) => (
        <PressableScale
          key={person.athlete_id}
          testID={`home-mat-face-${person.athlete_id}`}
          accessibilityRole="button"
          accessibilityLabel={faceSpokenLabel(person)}
          onPress={() => onFace(person)}
          style={{ width: COLUMN_WIDTH }}
          className="gap-[6px]"
        >
          <Avatar
            size={FACE_SIZE}
            name={person.display_name}
            firstName={person.first_name}
            lastName={person.last_name}
            photoUrl={person.profile_photo_url}
            live
            decorative
          />
          <ColumnText top={firstNameOf(person)} bottom={relationLabel(person.relation)} />
        </PressableScale>
      ))}
      {ask ? <AskSquare ask={ask} onPress={onAsk} /> : null}
    </ScrollView>
  );
}

export function OnePersonRow({
  person,
  onPress,
}: {
  person: HomeMatPerson;
  onPress: (person: HomeMatPerson) => void;
}) {
  const tokens = useThemedTokens();
  return (
    <PressableScale
      testID={`home-mat-one-${person.athlete_id}`}
      accessibilityRole="button"
      accessibilityLabel={faceSpokenLabel(person)}
      onPress={() => onPress(person)}
      className="flex-row items-center gap-[12px] px-[16px] py-[12px]"
    >
      <Avatar
        size={FACE_SIZE}
        name={person.display_name}
        firstName={person.first_name}
        lastName={person.last_name}
        photoUrl={person.profile_photo_url}
        live
        decorative
      />
      <View className="flex-1">
        <Text className="font-heading text-subhead text-ink">{HOME_MAT_COPY.onePerson(firstNameOf(person))}</Text>
        <Text className="font-body text-small text-ink-2">{relationLabel(person.relation)}</Text>
      </View>
      <ChevronRight size={18} color={tokens.textSecondary} />
    </PressableScale>
  );
}

export function NobodyRow({ reason, onPress }: { reason: NobodyReason; onPress: () => void }) {
  const tokens = useThemedTokens();
  const line = NOBODY_COPY[reason];
  return (
    <PressableScale
      testID="home-mat-nobody"
      accessibilityRole="button"
      accessibilityLabel={`${line}. ${HOME_MAT_COPY.openArenaSuffix}`}
      onPress={onPress}
      className="flex-row items-center gap-[12px] px-[16px] py-[12px]"
    >
      <View
        style={{ width: FACE_SIZE, height: FACE_SIZE }}
        className="items-center justify-center rounded-xs border border-dashed border-hairline-strong"
      >
        <Users size={18} color={tokens.textTertiary} />
      </View>
      <Text className="flex-1 font-body text-callout text-ink-2">{line}</Text>
      <ChevronRight size={18} color={tokens.textTertiary} />
    </PressableScale>
  );
}

/** The full-width location ask, shown when nobody is on. */
export function AskBlock({
  ask,
  onAsk,
  onNotNow,
}: {
  ask: AskKind;
  onAsk: (ask: AskKind) => void;
  onNotNow: () => void;
}) {
  const tokens = useThemedTokens();
  return (
    <View testID="home-mat-ask" className="gap-[10px] px-[16px] py-[12px]">
      <View className="flex-row items-center gap-[12px]">
        <View
          style={{ width: FACE_SIZE, height: FACE_SIZE }}
          className="items-center justify-center rounded-xs border border-dashed border-hairline-strong"
        >
          <MapPin size={18} color={tokens.textSecondary} />
        </View>
        <View className="flex-1">
          <Text accessibilityRole="header" className="font-heading text-subhead text-ink">
            {HOME_MAT_COPY.askTitle}
          </Text>
          <Text className="font-body text-small text-ink-2">{HOME_MAT_COPY.askBody}</Text>
        </View>
      </View>
      <View className="flex-row items-center gap-[8px]">
        <Button
          testID="home-mat-ask-on"
          className="flex-1"
          variant="secondary"
          height={44}
          label={ask === "turn_on" ? HOME_MAT_COPY.turnOn : HOME_MAT_COPY.openSettingsAsk}
          onPress={() => onAsk(ask)}
        />
        <Button
          testID="home-mat-ask-not-now"
          variant="ghost"
          height={44}
          label={HOME_MAT_COPY.notNow}
          onPress={onNotNow}
        />
      </View>
    </View>
  );
}
