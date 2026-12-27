/** One person on the mat: face, name, rating, gym, and the two ways on. */
import * as React from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { HomeMatPerson } from "@jits/shared/api/home-mat";
import { Avatar } from "@/components/ui/avatar";
import { FormSheet } from "@/components/ui/form-sheet";
import { Button } from "@/components/ui/elo-system/button";
import { Label } from "@/components/ui/elo-system/label";
import { HOME_MAT_COPY } from "@/lib/home-mat/copy";
import { fullNameOf, relationLabel } from "@/lib/home-mat/model";

export interface FaceSheetProps {
  open: boolean;
  /** Kept while the sheet animates out; null before the first face is opened. */
  person: HomeMatPerson | null;
  onClose: () => void;
  onProfile: (athleteId: string) => void;
  onArena: () => void;
}

export function FaceSheet({ open, person, onClose, onProfile, onArena }: FaceSheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <FormSheet open={open} busy={false} onClosed={onClose}>
      {person ? (
        <View
          testID="home-mat-face-sheet"
          className="gap-[16px] px-[16px] pt-[4px]"
          style={{ paddingBottom: 16 + insets.bottom }}
        >
          <View className="flex-row items-center gap-[16px]">
            <Avatar
              size={80}
              name={person.display_name}
              firstName={person.first_name}
              lastName={person.last_name}
              photoUrl={person.profile_photo_url}
              live
              decorative
            />
            <View className="flex-1 gap-[2px]">
              <Text accessibilityRole="header" className="font-heading text-title-l text-ink">
                {fullNameOf(person)}
              </Text>
              <Text className="font-body text-small text-ink-2">{relationLabel(person.relation)}</Text>
              {person.gym_name ? (
                <Text className="font-body text-body text-ink-2">{person.gym_name}</Text>
              ) : null}
            </View>
          </View>
          {person.current_elo != null ? (
            <View
              accessible
              accessibilityLabel={`${HOME_MAT_COPY.faceSheet.rating} ${person.current_elo}`}
              className="gap-[2px]"
            >
              <Label>{HOME_MAT_COPY.faceSheet.rating}</Label>
              <Text className="font-mono-bold text-headline tabular-nums text-ink">{person.current_elo}</Text>
            </View>
          ) : null}
          <View className="gap-[8px]">
            <Button
              testID="home-mat-face-profile"
              label={HOME_MAT_COPY.faceSheet.profile}
              onPress={() => onProfile(person.athlete_id)}
            />
            <Button
              testID="home-mat-face-arena"
              variant="secondary"
              label={HOME_MAT_COPY.faceSheet.arena}
              onPress={onArena}
            />
          </View>
        </View>
      ) : null}
    </FormSheet>
  );
}
