/**
 * The drawn states of the Home "On the mat now" strip. All sit in one fixed
 * height (`lib/home-mat/layout.ts`), so the feed under the strip does not move
 * when the state changes.
 */
import * as React from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { ChevronRight, MapPin, Users } from "lucide-react-native";
import type { HomeMatPerson } from "@jits/shared/api/home-mat";
import { Avatar } from "@/components/ui/avatar";
import { PressableScale } from "@/components/ui/pressable-scale";
import { SkeletonBlock, SkeletonProvider } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/elo-system/button";
import { Label } from "@/components/ui/elo-system/label";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { cn } from "@/lib/cn";
import { HOME_MAT_COPY, NOBODY_COPY } from "@/lib/home-mat/copy";
import {
  faceSpokenLabel,
  firstNameOf,
  relationLabel,
  type AskKind,
  type NobodyReason,
} from "@/lib/home-mat/model";
import {
  COLUMN_WIDTH,
  FACE_SIZE,
  INVITE_GAP,
  INVITE_HEIGHT,
  inviteBelow,
  STRIP_MAX_FONT_SCALE as MAX_FONT_SCALE,
  stripLines,
  stripTextScale,
} from "@/lib/home-mat/layout";

/** A face column widens with the text in it. */
function useColumnWidth(): number {
  const { fontScale } = useWindowDimensions();
  return Math.round(COLUMN_WIDTH * Math.max(1, stripTextScale(fontScale)));
}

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
  const width = useColumnWidth();
  return (
    <View testID="home-mat-skeleton" className="pt-[6px]">
      <SkeletonProvider>
        <View className="flex-row gap-[8px] px-[16px]">
          {SKELETON_COLUMNS.map((i) => (
            <View key={i} style={{ width }} className="gap-[6px]">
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
  const width = useColumnWidth();
  const copy = HOME_MAT_COPY.square[ask];
  return (
    <PressableScale
      testID="home-mat-ask-square"
      accessibilityRole="button"
      accessibilityLabel={copy.spoken}
      onPress={() => onPress(ask)}
      style={{ width }}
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
  const width = useColumnWidth();
  return (
    <ScrollView
      testID="home-mat-faces"
      horizontal
      showsHorizontalScrollIndicator={false}
      // Left on, iOS sees two scroll views and the status bar tap does nothing.
      scrollsToTop={false}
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
          style={{ width }}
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
  const { fontScale } = useWindowDimensions();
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
        <Text
          numberOfLines={stripLines(fontScale)}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          className="font-heading text-subhead text-ink"
        >
          {HOME_MAT_COPY.onePerson(firstNameOf(person))}
        </Text>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          className="font-body text-small text-ink-2"
        >
          {relationLabel(person.relation)}
        </Text>
      </View>
      <ChevronRight size={18} color={tokens.textSecondary} />
    </PressableScale>
  );
}

/** Keeps "on the mat" together, so a wrapped line never leaves "mat" on its own. */
const keepEnding = (line: string) => line.replace(/on the mat$/, "on\u00a0the\u00a0mat");

/** Where the sentence starts: the row's side padding, the square and the gap. */
const SENTENCE_LEFT = 16 + FACE_SIZE + 12;

function NobodySquare() {
  const tokens = useThemedTokens();
  return (
    <View
      style={{ width: FACE_SIZE, height: FACE_SIZE }}
      className="items-center justify-center rounded-xs border border-dashed border-hairline-strong"
    >
      <Users size={18} color={tokens.textTertiary} />
    </View>
  );
}

function NobodyLine({ line, className }: { line: string; className?: string }) {
  return (
    <Text
      numberOfLines={2}
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      className={cn("font-body text-callout text-ink-2", className)}
    >
      {keepEnding(line)}
    </Text>
  );
}

/**
 * The quiet row. With `onInvite`, a button takes the chevron's place: beside
 * the sentence, or under it for larger text and on narrow phones. The button
 * is a sibling of the row, never inside it, so each is its own target.
 */
export function NobodyRow({
  reason,
  onPress,
  onInvite,
}: {
  reason: NobodyReason;
  onPress: () => void;
  onInvite?: () => void;
}) {
  const tokens = useThemedTokens();
  const { width, fontScale } = useWindowDimensions();
  const line = NOBODY_COPY[reason];
  const below = !!onInvite && inviteBelow(width, fontScale);
  const row = {
    testID: "home-mat-nobody",
    accessibilityRole: "button",
    accessibilityLabel: `${line}. ${HOME_MAT_COPY.openArenaSuffix}`,
    onPress,
  } as const;
  const invite = onInvite ? (
    <Button
      testID="home-mat-invite"
      variant="secondary"
      height={INVITE_HEIGHT}
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      label={HOME_MAT_COPY.invite}
      accessibilityLabel={HOME_MAT_COPY.inviteSpoken}
      onPress={onInvite}
    />
  ) : null;

  if (!invite) {
    return (
      <PressableScale {...row} className="flex-row items-center gap-[12px] px-[16px] py-[12px]">
        <NobodySquare />
        <NobodyLine line={line} className="flex-1" />
        <ChevronRight size={18} color={tokens.textTertiary} />
      </PressableScale>
    );
  }
  if (below) {
    return (
      <View testID="home-mat-nobody-stacked">
        <PressableScale {...row} className="flex-row items-start gap-[12px] px-[16px] py-[6px]">
          <NobodySquare />
          <View className="flex-1">
            <NobodyLine line={line} />
            {/* The room the button is laid over. */}
            <View style={{ height: INVITE_GAP + INVITE_HEIGHT }} />
          </View>
        </PressableScale>
        <View style={{ position: "absolute", left: SENTENCE_LEFT, bottom: 6 }}>{invite}</View>
      </View>
    );
  }
  return (
    <View className="flex-row items-center">
      <PressableScale {...row} className="flex-1 flex-row items-center gap-[12px] py-[12px] pl-[16px] pr-[12px]">
        <NobodySquare />
        <NobodyLine line={line} className="flex-1" />
      </PressableScale>
      <View className="pr-[16px]">{invite}</View>
    </View>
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
  const { fontScale } = useWindowDimensions();
  const lines = stripLines(fontScale);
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
          <Text
            accessibilityRole="header"
            // Two lines even at the default size: narrow phones wrap the title.
            numberOfLines={2}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            className="font-heading text-subhead text-ink"
          >
            {HOME_MAT_COPY.askTitle}
          </Text>
          <Text
            numberOfLines={lines}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            className="font-body text-small text-ink-2"
          >
            {HOME_MAT_COPY.askBody}
          </Text>
        </View>
      </View>
      <View className="flex-row items-center gap-[8px]">
        <Button
          testID="home-mat-ask-on"
          className="flex-1"
          variant="secondary"
          height={44}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          label={ask === "turn_on" ? HOME_MAT_COPY.turnOn : HOME_MAT_COPY.openSettingsAsk}
          onPress={() => onAsk(ask)}
        />
        <Button
          testID="home-mat-ask-not-now"
          variant="ghost"
          height={44}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          label={HOME_MAT_COPY.notNow}
          onPress={onNotNow}
        />
      </View>
    </View>
  );
}
