/**
 * The profile avatar plate: a photo (storage key resolved, Google SSO URL
 * upsized) or initials; on the own profile it is a "Change profile photo"
 * button with a busy overlay; elsewhere it is not pressable.
 *
 * Sources: components/profile/profile-avatar.tsx, components/profile/profile-header.tsx
 */
import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("expo-image", () => {
  const R = require("react");
  const RN = require("react-native");
  return { Image: (props: Record<string, unknown>) => R.createElement(RN.View, { ...props, testID: "avatar-image" }) };
});
jest.mock("@/lib/env", () => ({ env: { supabaseUrl: "https://example.supabase.co" } }));

import { ProfileAvatar } from "@/components/profile/profile-avatar";
import { ProfileHeader } from "@/components/profile/profile-header";

describe("ProfileAvatar", () => {
  it("renders an uploaded photo from its versioned storage key", () => {
    render(<ProfileAvatar displayName="Ana Silva" profilePhotoUrl="a1/profile.jpg?v=5" />);
    expect(screen.getByTestId("avatar-image").props.source).toEqual({
      uri: "https://example.supabase.co/storage/v1/object/public/athlete-photos/a1/profile.jpg?v=5",
    });
  });

  it("renders a Google SSO photo at a sharper size", () => {
    render(<ProfileAvatar displayName="Ana" profilePhotoUrl="https://lh3.googleusercontent.com/a/ACg8oc=s96-c" />);
    expect(screen.getByTestId("avatar-image").props.source).toEqual({
      uri: "https://lh3.googleusercontent.com/a/ACg8oc=s256-c",
    });
  });

  it("falls back to initials and is not a button without onPress", () => {
    render(<ProfileAvatar displayName="Ana Silva" profilePhotoUrl={null} />);
    expect(screen.queryByTestId("avatar-image")).toBeNull();
    expect(screen.getByText("A·S")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("is a labelled button on the own profile, inert while busy", () => {
    const onPress = jest.fn();
    const { rerender } = render(
      <ProfileAvatar testID="pa" displayName="Ana" profilePhotoUrl={null} onPress={onPress} />,
    );
    fireEvent.press(screen.getByLabelText("Add profile photo"));
    expect(onPress).toHaveBeenCalledTimes(1);

    rerender(<ProfileAvatar testID="pa" displayName="Ana" profilePhotoUrl="a1/profile.jpg" onPress={onPress} busy />);
    expect(screen.getByTestId("pa-busy")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Change profile photo"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe("ProfileHeader photo", () => {
  const athlete = {
    display_name: "Demo Blue",
    current_elo: 1016,
    highest_elo: 1016,
    current_weight: 170,
    profile_photo_url: null,
    gender: "male",
  };

  it("makes the avatar tappable only when given a photo handler", () => {
    const onPress = jest.fn();
    const { rerender } = render(<ProfileHeader athlete={athlete} gymName={null} />);
    expect(screen.queryByLabelText("Add profile photo")).toBeNull();
    rerender(<ProfileHeader athlete={athlete} gymName={null} photo={{ onPress, busy: false }} />);
    fireEvent.press(screen.getByLabelText("Add profile photo"));
    expect(onPress).toHaveBeenCalled();
  });
});
