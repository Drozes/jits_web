import {
  clockText,
  dayHeading,
  durationSpoken,
  durationText,
  methodText,
  newHighlightsLabel,
  ratingSpoken,
  relationTag,
  sessionLine,
  titleParts,
  titleText,
  watchLabel,
} from "@/lib/home-feed/copy";
import { homePost } from "../../support/home-feed";

describe("home feed copy", () => {
  it("says who beat whom from the viewer's side", () => {
    expect(titleText(homePost({ id: "1" }))).toBe("Nico Ferrowick beat Oz Quillfeather");
    expect(titleText(homePost({ id: "2", athletes: ["me", "kit"] }))).toBe("You beat Kit Vale");
    expect(titleText(homePost({ id: "3", athletes: ["bram", "me"] }))).toBe("Bram Tindall beat you");
    expect(titleText(homePost({ id: "4", outcome: "draw" }))).toBe("Nico Ferrowick drew with Oz Quillfeather");
    expect(titleText(homePost({ id: "5", outcome: "draw", athletes: ["kit", "me"] }))).toBe("You drew with Kit Vale");
  });

  it("links the other athletes' names, not the word you", () => {
    expect(titleParts(homePost({ id: "1", athletes: ["me", "kit"] })).filter((p) => p.athleteId)).toEqual([
      { text: "Kit Vale", athleteId: "kit" },
    ]);
  });

  it("writes the method and time with fallbacks", () => {
    expect(methodText(homePost({ id: "1" }))).toBe("Rear naked choke at 3:51");
    expect(methodText(homePost({ id: "2", method: null }))).toBe("Finished at 3:51");
    expect(methodText(homePost({ id: "3", elapsed: null }))).toBe("Rear naked choke");
    expect(methodText(homePost({ id: "4", method: null, elapsed: null }))).toBeNull();
    expect(methodText(homePost({ id: "5", outcome: "draw", method: null, elapsed: 600 }))).toBe("Draw at 10:00");
    expect(methodText(homePost({ id: "6", outcome: "draw", elapsed: null }))).toBe("Draw");
    expect(clockText(5)).toBe("0:05");
    expect(clockText(-1)).toBeNull();
  });

  it("tags only friends and timed matches", () => {
    expect(relationTag("friend")).toBe("Friend");
    expect(relationTag("timed_by_you")).toBe("You timed");
    expect(relationTag("gym_mate")).toBeNull();
    expect(relationTag("own")).toBeNull();
  });

  it("speaks lengths and rating moves", () => {
    expect(durationText(35)).toBe("35s");
    expect(durationText(65)).toBe("1:05");
    expect(durationText(0)).toBeNull();
    expect(durationSpoken(1)).toBe("1 second");
    expect(durationSpoken(61)).toBe("1 minute 1 second");
    expect(durationSpoken(120)).toBe("2 minutes");
    expect(ratingSpoken(14)).toBe("Your rating went up 14");
    expect(ratingSpoken(-30)).toBe("Your rating went down 30");
    expect(ratingSpoken(0)).toBe("Your rating did not change");
  });

  it("labels the media with what the card shows", () => {
    expect(watchLabel(homePost({ id: "1", relation: "friend" }), { durationS: 24, unseen: true })).toBe(
      "Watch Nico Ferrowick beat Oz Quillfeather, Rear naked choke at 3:51, 24 seconds. Friend. New",
    );
    expect(
      watchLabel(homePost({ id: "2", athletes: ["me", "kit"], relation: "own", delta: 14 }), {
        durationS: 24,
        unseen: false,
      }),
    ).toBe("Watch your reel: you beat Kit Vale, Rear naked choke at 3:51, 24 seconds. Your rating went up 14");
  });

  it("labels a draw by naming both, never \"Watch X drew with Y\"", () => {
    const reel = { durationS: 24, unseen: false };
    expect(watchLabel(homePost({ id: "1", outcome: "draw", method: null, elapsed: null }), reel)).toBe(
      "Watch Nico Ferrowick and Oz Quillfeather, a draw, 24 seconds",
    );
    expect(watchLabel(homePost({ id: "2", outcome: "draw", athletes: ["kit", "me"], elapsed: 600 }), reel)).toBe(
      "Watch you and Kit Vale, a draw at 10:00, 24 seconds",
    );
    expect(watchLabel(homePost({ id: "3", outcome: "draw", athletes: ["me", "kit"], relation: "own", elapsed: null }), reel)).toBe(
      "Watch your reel: you and Kit Vale, a draw, 24 seconds",
    );
  });

  it("heads days and sessions", () => {
    const now = new Date(2026, 11, 21, 12);
    expect(dayHeading("2026-12-21", now)).toBe("Today");
    expect(dayHeading("2026-12-20", now)).toBe("Yesterday");
    expect(dayHeading("2026-12-19", now)).toBe("Saturday, December 19");
    expect(dayHeading("2025-12-19", now)).toBe("Friday, December 19, 2025");
    expect(sessionLine(homePost({ id: "1", highlights: 3 }).session)).toBe("10th Lantern Marrowby, 3 highlights");
    expect(sessionLine(homePost({ id: "2", gym: null }).session)).toBe("1 highlight");
    expect(newHighlightsLabel(1)).toBe("1 new highlight");
    expect(newHighlightsLabel(4)).toBe("4 new highlights");
  });
});
