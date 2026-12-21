import { describe, expect, expectTypeOf, it } from "vitest";
import {
  ANALYTICS_EVENT_NAMES,
  type AnalyticsEventMap,
  type AnalyticsEventName,
  type AnalyticsValue,
} from "../index";

describe("analytics event catalog", () => {
  it("has the 24 first-ship events plus the 2 upload reliability events (spec section 7)", () => {
    expect(ANALYTICS_EVENT_NAMES).toHaveLength(26);
  });

  it("names are snake_case with at least two words", () => {
    for (const name of ANALYTICS_EVENT_NAMES) {
      expect(name).toMatch(/^[a-z]+(_[a-z]+)+$/);
    }
  });

  it("names are unique", () => {
    expect(new Set(ANALYTICS_EVENT_NAMES).size).toBe(ANALYTICS_EVENT_NAMES.length);
  });

  it("the runtime list is exactly the map's keys", () => {
    expectTypeOf<(typeof ANALYTICS_EVENT_NAMES)[number]>().toEqualTypeOf<AnalyticsEventName>();
    expectTypeOf<AnalyticsEventName>().toEqualTypeOf<keyof AnalyticsEventMap>();
  });

  it("every property value is an AnalyticsValue (no objects or arrays)", () => {
    type AllValues = {
      [E in AnalyticsEventName]: AnalyticsEventMap[E][keyof AnalyticsEventMap[E]];
    }[AnalyticsEventName];
    expectTypeOf<AllValues>().toExtend<AnalyticsValue>();
  });

  it("does not ship any phase 2 name", () => {
    for (const reserved of [
      "went_offline",
      "challenge_outgoing_closed",
      "match_result_confirmed",
      "timekeeper_requested",
      "recording_blocked",
      "highlight_shared",
      "athlete_profile_opened",
      "rankings_filter_changed",
      "practice_match_completed",
      "invite_link_opened",
    ]) {
      expect(ANALYTICS_EVENT_NAMES).not.toContain(reserved);
    }
  });
});
