import { describe, expect, it } from "vitest";
import { normalizeScreenName } from "../screen-name";

describe("normalizeScreenName", () => {
  it.each<[string[], string | null]>([
    // Groups dropped; the (home) tab root maps to /home.
    [["(app)", "(tabs)", "(home)"], "/home"],
    [["(app)", "(tabs)", "(home)", "index"], "/home"],
    [["(app)", "(tabs)", "arena"], "/arena"],
    [["(app)", "(tabs)", "matches"], "/matches"],
    [["(app)", "(tabs)", "leaderboard"], "/leaderboard"],
    [["(app)", "(tabs)", "profile"], "/profile"],
    [["(app)", "(tabs)", "profile", "stats"], "/profile/stats"],
    // Dynamic templates kept verbatim.
    [["(app)", "athlete", "[id]"], "/athlete/[id]"],
    [["(app)", "match", "[matchId]"], "/match/[matchId]"],
    [["(app)", "match", "[matchId]", "timekeep"], "/match/[matchId]/timekeep"],
    [["(app)", "match-detail", "[matchId]"], "/match-detail/[matchId]"],
    [["(app)", "highlight", "[id]"], "/highlight/[id]"],
    [["(app)", "challenge", "[challengeId]"], "/challenge/[challengeId]"],
    [["c", "[token]"], "/c/[token]"],
    [["legal", "[doc]"], "/legal/[doc]"],
    [["(app)", "docs", "[...rest]"], "/docs/[...rest]"],
    // Index routes are their folder's screen.
    [["(app)", "invite"], "/invite"],
    [["(app)", "invite", "index"], "/invite"],
    [["(app)", "invite", "claim"], "/invite/claim"],
    // Nested settings routes.
    [["(app)", "settings"], "/settings"],
    [["(app)", "settings", "notifications"], "/settings/notifications"],
    [["(app)", "settings", "admin", "timekeeper-reviews"], "/settings/admin/timekeeper-reviews"],
    // Auth and root-level screens.
    [["(auth)", "login"], "/login"],
    [["(auth)", "signup"], "/signup"],
    [["(auth)", "forgot-password"], "/forgot-password"],
    [["(auth)", "invite-code"], "/invite-code"],
    [["profile-setup"], "/profile-setup"],
    [["invite-setup"], "/invite-setup"],
    // Id guard: a raw value never reaches a screen name.
    [["(app)", "match", "3f6e51e1-bd4a-4ca5-bd34-441815b0783c"], "/match/[id]"],
    [["(app)", "athlete", "athlete12345"], "/athlete/[id]"],
    [["(app)", "match", "123456"], "/match/[id]"],
    // Short or digit-light segments are not ids.
    [["(app)", "v2"], "/v2"],
    [["(app)", "abc123"], "/abc123"],
    // Untracked routes.
    [[], null],
    [["(app)"], null],
    [["(app)", "(tabs)"], null],
    [["(app)", "film-room"], null],
    [["+native-intent"], null],
    [["+not-found"], null],
  ])("%j -> %s", (segments, expected) => {
    expect(normalizeScreenName(segments)).toBe(expected);
  });
});
