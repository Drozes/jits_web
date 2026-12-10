import * as React from "react";
import { Text, View } from "react-native";
import type { GymPreview, GymPreviewListed } from "@jits/shared/api/gyms";
import { formatGymCityLabel } from "@jits/shared/gyms";
import { Button } from "@/components/ui/elo-system/button";
import { Label } from "@/components/ui/elo-system/label";
import { alreadyListed, GYM_COPY, joinThemCard } from "@/lib/profile-setup/gym-copy";

interface NewGymPreviewCardsProps {
  preview: GymPreview;
  /** "Use this" on the listed exact match or a "Did you mean?" row. */
  onUseListed: (gym: GymPreviewListed) => void;
  /** "Join them" (the sheet's primary while the card shows). */
  onJoin: () => void;
  /** "Edit name": back to the name field. */
  onEditName: () => void;
  /** The card is the last preview while a newer one is pending: no join yet. */
  joinDisabled?: boolean;
}

/**
 * The New gym sheet's preview cards (spec 5.1 step 4, GS-17 to GS-19), in
 * priority order: the listed exact match (a refusal: "Use this"), "Join
 * them?" for an unlisted entry in the same city, then up to 3 "Did you
 * mean?" listed gyms in server order. `blocked` is drawn by the sheet under
 * the name field.
 */
export function NewGymPreviewCards({ preview, onUseListed, onJoin, onEditName, joinDisabled }: NewGymPreviewCardsProps) {
  const exact = preview.listed_exact;
  const join = exact ? null : preview.join_match;
  const others = preview.did_you_mean.filter((g) => g.id !== exact?.id);
  if (!exact && !join && others.length === 0) return null;

  return (
    <View className="gap-3">
      {exact ? (
        <View testID="new-gym-listed-exact" className="bg-surface-3 border border-hairline-strong rounded-md p-4 gap-3">
          <Text accessibilityLiveRegion="polite" className="font-body text-callout text-ink">
            {alreadyListed(exact.name, exact.city_label)}
          </Text>
          <Button
            variant="secondary"
            height={44}
            label={GYM_COPY.useThis}
            accessibilityLabel={`${GYM_COPY.useThis}: ${exact.name}`}
            onPress={() => onUseListed(exact)}
            testID="new-gym-listed-exact-use"
          />
        </View>
      ) : null}

      {join ? (
        <View testID="new-gym-join" className="bg-surface-3 border border-hairline-strong rounded-md p-4 gap-3">
          <View className="gap-1">
            <Text accessibilityLiveRegion="polite" className="font-body text-callout text-ink">
              {joinThemCard(join.name, join.athlete_count)}
            </Text>
            {formatGymCityLabel(join.city_label) ? (
              <Text className="font-body text-small text-ink-3">{formatGymCityLabel(join.city_label)}</Text>
            ) : null}
          </View>
          <Button height={44} label={GYM_COPY.joinThem} onPress={onJoin} disabled={joinDisabled} testID="new-gym-join-them" />
          <Button variant="secondary" height={44} label={GYM_COPY.editName} onPress={onEditName} testID="new-gym-edit-name" />
        </View>
      ) : null}

      {others.length > 0 ? (
        <View testID="new-gym-did-you-mean" className="gap-2">
          <Label weight="bold" tracking="caps-xl" accessibilityRole="header">
            {GYM_COPY.didYouMean}
          </Label>
          {others.map((g) => (
            <View
              key={g.id}
              className="flex-row items-center justify-between gap-3 bg-surface-3 border border-hairline-strong rounded-md px-4 py-2"
            >
              <View className="flex-1 gap-0.5">
                <Text className="font-body text-callout text-ink" numberOfLines={1}>
                  {g.name}
                </Text>
                {formatGymCityLabel(g.city_label) ? (
                  <Text className="font-body text-small text-ink-3" numberOfLines={1}>
                    {formatGymCityLabel(g.city_label)}
                  </Text>
                ) : null}
              </View>
              <Button
                variant="secondary"
                height={44}
                label={GYM_COPY.useThis}
                accessibilityLabel={`${GYM_COPY.useThis}: ${g.name}`}
                onPress={() => onUseListed(g)}
                testID={`new-gym-dym-${g.id}`}
              />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
