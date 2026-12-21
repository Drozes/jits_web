import * as React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { Navigation } from "lucide-react-native";
import { CityAutocomplete } from "@/components/profile-setup/city-autocomplete";
import { SIGNUP_LOCATION_COPY } from "@/components/profile-setup/signup-location-card";
import { InsetFormGroup } from "@/components/ui/elo-system/inset-form-group";
import { StatePressable } from "@/components/ui/state-pressable";
import { FROM_YOUR_LOCATION, type SignupLocationState } from "@/lib/profile-setup/signup-location/use-signup-location";
import { useThemedTokens } from "@/lib/theme/use-theme";

interface TrainCityGroupProps {
  city: string;
  onCity: (city: string) => void;
  cities: string[];
  location: SignupLocationState;
  onCityDismiss: () => void;
}

/**
 * Dynamic Type cap on the closed City field (jits-643p.15): the field is a
 * fixed 42pt row, and past 2x the city name no longer fits it and is clipped.
 */
export const TRAIN_CITY_MAX_FONT_SCALE = 2;

/**
 * GK-07's City, first on the screen: "Use my location" (only while the
 * device can still be asked, `useSignupLocation`), then the City search.
 * A city the location filled reads "From your location" under it.
 */
export function TrainCityGroup({ city, onCity, cities, location, onCityDismiss }: TrainCityGroupProps) {
  const tokens = useThemedTokens();
  const locating = location.phase === "locating";
  const fromLocation = !!location.prefilledCity && city === location.prefilledCity;
  return (
    <View className="gap-3">
      {location.showCard ? (
        <InsetFormGroup>
          <StatePressable
            testID="train-use-location"
            onPress={location.requestLocation}
            disabled={locating}
            dim
            accessibilityRole="button"
            accessibilityLabel={SIGNUP_LOCATION_COPY.use}
            accessibilityState={{ busy: locating, disabled: locating }}
            className="min-h-[52px] flex-row items-center gap-3 px-4"
          >
            <Navigation size={16} strokeWidth={2} color={tokens.textPrimary} />
            <Text className="flex-1 font-body-medium text-callout text-ink">{SIGNUP_LOCATION_COPY.use}</Text>
            {locating ? <ActivityIndicator size="small" color={tokens.textTertiary} /> : null}
          </StatePressable>
        </InsetFormGroup>
      ) : null}
      <CityAutocomplete
        value={city}
        onChange={onCity}
        suggestions={cities}
        testID="train-city"
        open={location.cityOpen}
        onOpenChange={location.setCityOpen}
        hint={location.cityHint}
        onDismiss={onCityDismiss}
        triggerMaxFontSizeMultiplier={TRAIN_CITY_MAX_FONT_SCALE}
      />
      {fromLocation ? (
        <Text testID="train-city-from-location" className="font-body text-small text-ink-3">
          {FROM_YOUR_LOCATION}
        </Text>
      ) : null}
    </View>
  );
}
