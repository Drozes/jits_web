/**
 * Incoming system URL rewriting (app/+native-intent.tsx).
 *
 * expo-router routes every link itself; this hook may only rewrite the URLs it
 * cannot route as they come (removed session/gym routes, the reset-password
 * recovery link) and must hand every other URL back byte for byte, or
 * expo-router routes something else.
 *
 * Source: apps/mobile/lib/deep-links/system-path.ts, app/+native-intent.tsx
 */
import { resolveSystemPath } from "@/lib/deep-links/system-path";
import { isRetiredRoute } from "@/lib/deep-links/retired-routes";
import { redirectSystemPath } from "@/app/+native-intent";

const both = (path: string) => [
  `elorated://${path}`,
  `https://elorated.com/${path}`,
];

describe("resolveSystemPath", () => {
  it.each([
    ...both("session/s-1"),
    ...both("session/s-1/lobby"),
    ...both("session/s-1/join?ref=share"),
    ...both("gyms"),
    ...both("gyms/g-1"),
    ...both("gym-manager/roster"),
    "https://www.elorated.com/session/s-1",
    "/session/s-1/lobby",
    "exp://192.168.1.2:8081/--/gyms/g-1",
  ])("sends retired %s Home", (url) => {
    expect(resolveSystemPath(url)).toBe("/");
  });

  it.each([
    ...both("film-room"),
    ...both("film-room/"),
    "elorated://(app)/film-room",
    "/film-room",
    "/(app)/film-room",
    "exp://192.168.1.2:8081/--/film-room",
  ])("sends the retired Film Room %s to the Matches tab", (url) => {
    expect(resolveSystemPath(url)).toBe("/matches");
  });

  it.each(["elorated://film-room-archive", "/film-room/x", "/athlete/film-room"])("leaves %s (not the Film Room) unchanged", (url) => {
    expect(resolveSystemPath(url)).toBe(url);
  });

  it.each([
    ...both("athlete/abc-123"),
    "elorated://login",
    "elorated://",
    "https://elorated.com",
    "https://elorated.com/",
    "elorated://match/m-1",
    "elorated://sessions-archive",
    // Dev client launcher: must reach expo-router untouched, including the
    // encoded inner URL, whatever that inner URL points at.
    "exp+elorated://expo-development-client/?url=http%3A%2F%2F192.168.1.2%3A8081",
    "exp+elorated://expo-development-client/?url=elorated%3A%2F%2Fsession%2Fs-1",
    "/athlete/a-1",
    "not a url",
  ])("leaves %s unchanged", (url) => {
    expect(resolveSystemPath(url)).toBe(url);
  });

  it.each([
    ["elorated://reset-password", "/reset-password"],
    ["elorated://reset-password/", "/reset-password"],
    ["elorated://reset-password?code=abc-123", "/reset-password?code=abc-123"],
    [
      "elorated://reset-password#access_token=t.o.k&refresh_token=r&type=recovery",
      "/reset-password#access_token=t.o.k&refresh_token=r&type=recovery",
    ],
    [
      "elorated://reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid",
      "/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid",
    ],
    [
      "https://elorated.com/reset-password?code=a%2Bb#type=recovery",
      "/reset-password?code=a%2Bb#type=recovery",
    ],
    ["exp://192.168.1.2:8081/--/reset-password?token_hash=h&type=recovery", "/reset-password?token_hash=h&type=recovery"],
  ])("routes %s to the reset password screen with its params untouched", (url, expected) => {
    expect(resolveSystemPath(url)).toBe(expected);
  });

  it.each(["elorated://reset-password-old", "/reset-password/extra", "elorated://login?next=reset-password"])(
    "leaves %s (not the recovery link) unchanged",
    (url) => {
      expect(resolveSystemPath(url)).toBe(url);
    },
  );

  it("never sends a recovery link to Sign in", () => {
    expect(resolveSystemPath("elorated://reset-password#access_token=a&refresh_token=b")).not.toMatch(/^\/login/);
  });
});

describe("redirectSystemPath", () => {
  it.each([true, false])("applies the mapping (initial: %s)", (initial) => {
    expect(redirectSystemPath({ path: "elorated://session/s-1", initial })).toBe("/");
    expect(
      redirectSystemPath({ path: "https://elorated.com/athlete/a-1", initial }),
    ).toBe("https://elorated.com/athlete/a-1");
  });
});

describe("isRetiredRoute", () => {
  it.each([
    "/session/s-1/lobby",
    "session/s-1",
    "/(app)/session/s-1/join",
    "/gyms",
    "/gyms/g-1",
    "/(app)/gyms/g-1",
    "/gym-manager",
    "/gym-manager/stats-by-elo",
    "/session?x=1",
  ])("flags %s", (route) => {
    expect(isRetiredRoute(route)).toBe(true);
  });

  it.each([
    "/",
    "/arena",
    "/athlete/a-1",
    "/(app)/athlete/a-1",
    "/match/m-1",
    "/settings",
    "/sessions-archive",
    "/gymsx",
  ])("leaves %s alone", (route) => {
    expect(isRetiredRoute(route)).toBe(false);
  });
});

// Highlight Reels phase 2 (jr_be spec 015 section 16.6.4): the viewer route is
// not retired, so push payloads and links reach it untouched.
describe("resolveSystemPath: highlight viewer", () => {
  it.each([
    "/highlight/x",
    "/highlight/x?source=push",
    "elorated://highlight/x?source=push",
  ])("returns %s unchanged", (url) => {
    expect(resolveSystemPath(url)).toBe(url);
  });

  it("is not a retired route", () => {
    expect(isRetiredRoute("/highlight/x")).toBe(false);
  });
});
