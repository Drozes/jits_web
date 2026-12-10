import { isReelsGuardEvent, scrubTelemetryUser } from "@/lib/error-tracking/sentry";

/** m7: funnel telemetry carries the athlete id only; error events are untouched. */
const USER = { id: "athlete-1", email: "kai@example.com", username: "kai", name: "kai" };

describe("scrubTelemetryUser", () => {
  it("keeps only the id on a playback session event", () => {
    const event = { message: "Video playback session", tags: { "video.playback.surface": "match" }, user: { ...USER } };
    expect(scrubTelemetryUser(event).user).toEqual({ id: "athlete-1", ip_address: null });
  });

  it("keeps only the id on upload telemetry events", () => {
    const event = { message: "Match video uploaded", tags: { "video.upload.outcome": "uploaded" }, user: { ...USER } };
    expect(scrubTelemetryUser(event).user).toEqual({ id: "athlete-1", ip_address: null });
  });

  it("keeps only the id on timekeeper-mode telemetry (the tk. prefix, CONTRACT.md part 2 section 11)", () => {
    const event = { message: "tk.film_card_at_ready", tags: { "tk.card_state": "on" }, user: { ...USER } };
    expect(scrubTelemetryUser(event).user).toEqual({ id: "athlete-1", ip_address: null });
  });

  it("keeps only the id on the stories viewer funnel (the reels. prefix, specs/matches-tab 8.10)", () => {
    const event = {
      message: "reels.viewer_closed",
      tags: { "reels.lane": "home", "reels.reason": "button", "reels.transition": "zoom" },
      user: { ...USER },
    };
    expect(scrubTelemetryUser(event).user).toEqual({ id: "athlete-1", ip_address: null });
  });

  it("leaves error events alone, even with a telemetry tag", () => {
    const event = { exception: { values: [] }, tags: { "video.upload.outcome": "abandoned" }, user: { ...USER } };
    expect(scrubTelemetryUser(event).user).toEqual(USER);
  });

  it("keeps only the id on the stories viewer's guarded-callback errors (jits-19w7.3 C4, review m6)", () => {
    const event = { exception: { values: [] }, tags: { "reels.guard": "player.time_update" }, user: { ...USER } };
    expect(scrubTelemetryUser(event).user).toEqual({ id: "athlete-1", ip_address: null });
    expect(isReelsGuardEvent(event)).toBe(true);
    expect(isReelsGuardEvent({ tags: { "app.build": "25" } })).toBe(false);
  });

  it("leaves other messages (feedback, bug reports) alone", () => {
    const event = { message: "something", tags: { "app.build": "25" }, user: { ...USER } };
    expect(scrubTelemetryUser(event).user).toEqual(USER);
  });
});
