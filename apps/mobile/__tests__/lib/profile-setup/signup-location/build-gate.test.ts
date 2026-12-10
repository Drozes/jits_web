/**
 * jits-6mk1.10 / .11: the signup location card shows only on a binary whose
 * Info.plist carries the signup purpose string (iOS build 30 and up).
 */
import appJson from "../../../../app.json";
import {
  SIGNUP_LOCATION_MIN_IOS_BUILD,
  signupLocationBuildSupported as ok,
} from "@/lib/profile-setup/signup-location/build-gate";

describe("signupLocationBuildSupported", () => {
  it("hides the card on iOS builds without the new string (29 and older)", () => {
    expect(ok({ os: "ios", buildNumber: "29", isDev: false })).toBe(false);
    expect(ok({ os: "ios", buildNumber: "25", isDev: false })).toBe(false);
    expect(ok({ os: "ios", buildNumber: "1", isDev: false })).toBe(false);
  });

  it("shows it from build 30", () => {
    expect(SIGNUP_LOCATION_MIN_IOS_BUILD).toBe(30);
    expect(ok({ os: "ios", buildNumber: "30", isDev: false })).toBe(true);
    expect(ok({ os: "ios", buildNumber: "31", isDev: false })).toBe(true);
    expect(ok({ os: "ios", buildNumber: "30.1", isDev: false })).toBe(true);
  });

  it("fails closed on an unknown or garbled build number", () => {
    expect(ok({ os: "ios", buildNumber: null, isDev: false })).toBe(false);
    expect(ok({ os: "ios", buildNumber: "", isDev: false })).toBe(false);
    expect(ok({ os: "ios", buildNumber: "abc", isDev: false })).toBe(false);
  });

  it("does not gate Android (no purpose string), never shows on web, always in dev", () => {
    expect(ok({ os: "android", buildNumber: "1", isDev: false })).toBe(true);
    expect(ok({ os: "web", buildNumber: null, isDev: true })).toBe(false);
    expect(ok({ os: "ios", buildNumber: "1", isDev: true })).toBe(true);
  });

  it("the binary it waits for asks with the signup wording", () => {
    const loc = (appJson.expo.plugins as unknown[]).find(
      (p) => Array.isArray(p) && p[0] === "expo-location",
    ) as [string, { locationWhenInUsePermission: string }];
    expect(loc[1].locationWhenInUsePermission).toMatch(/fill in your city and show gyms near you when you sign up/);
  });
});
