/**
 * Admin > Unlisted gyms copy (jits-6mk1.7, spec 9.2 AQ-1 to AQ-13): the
 * literal deck strings and the AQ-4 pluralization.
 */
import {
  athletesLabel,
  entriesLabel,
  groupsLabel,
  waitingLabel,
  UNLISTED_GYMS_COPY as C,
} from "@/lib/admin/unlisted-gyms-copy";

describe("AQ-4 pluralization", () => {
  it("singular, plural and waiting today", () => {
    expect(athletesLabel(1)).toBe("1 athlete");
    expect(athletesLabel(0)).toBe("0 athletes");
    expect(athletesLabel(5)).toBe("5 athletes");
    expect(entriesLabel(1)).toBe("1 entry");
    expect(entriesLabel(3)).toBe("3 entries");
    expect(groupsLabel(1)).toBe("1 group");
    expect(groupsLabel(2)).toBe("2 groups");
    expect(waitingLabel(0)).toBe("waiting today");
    expect(waitingLabel(1)).toBe("waiting 1 day");
    expect(waitingLabel(9)).toBe("waiting 9 days");
  });

  it("the group meta line, with and without a city", () => {
    expect(C.groupMeta({ city: "Toronto, ON", athletes: 5, entries: 3, days: 4 })).toBe(
      "Toronto, ON · 5 athletes · 3 entries · waiting 4 days",
    );
    expect(C.groupMeta({ city: null, athletes: 1, entries: 1, days: 0 })).toBe("1 athlete · 1 entry · waiting today");
    expect(C.summary(2, 6)).toBe("2 groups · 6 athletes");
  });
});

describe("deck strings", () => {
  it("AQ-1 to AQ-8", () => {
    expect(C.hubLabel).toBe("UNLISTED GYMS");
    expect(C.title).toBe("Unlisted gyms");
    expect(C.intro).toBe(
      "Gyms athletes typed at signup. Not in the public list until you publish them. Similar names in the same province or state are grouped.",
    );
    expect(C.likelyMatch("Ronin Grappling Academy")).toBe("Likely match: Ronin Grappling Academy");
    expect(C.staffTag).toBe("OWNER OR COACH");
    expect(C.ownerOrCoach("Jordan Lee")).toBe("Owner or coach: Jordan Lee");
    expect(C.empty).toBe("No unlisted gyms waiting.");
    expect([C.publicName, C.city, C.instagram, C.optional, C.keepEntry]).toEqual([
      "Public name",
      "City",
      "Instagram",
      "Optional",
      "Keep this entry",
    ]);
    expect([C.publish, C.merge, C.rename]).toEqual(["Publish as new gym", "Merge into existing gym", "Rename only"]);
  });

  it("AQ-9 drops the merge sentence when nothing merges", () => {
    expect(C.publishTitle("Ronin BJJ")).toBe("Publish Ronin BJJ?");
    expect(C.publishBody(2, 5)).toBe("Everyone can pick it. 2 other entries merge into it. 5 athletes get a push.");
    expect(C.publishBody(0, 3)).toBe("Everyone can pick it. 3 athletes get a push.");
    expect(C.publishBody(1, 1)).toBe("Everyone can pick it. 1 other entry merges into it. 1 athlete gets a push.");
    expect(C.makeManager("Jordan Lee")).toBe("Make Jordan Lee a manager");
    expect(C.publishBody(0, 0)).toBe("Everyone can pick it.");
    expect(C.publishBody(2, 0)).toBe("Everyone can pick it. 2 other entries merge into it.");
  });

  it("AQ-10 to AQ-13", () => {
    expect(C.mergeTitle("Ronin GA")).toBe("Merge into Ronin GA?");
    expect(C.mergeBody(5, 3, "Ronin GA")).toBe(
      "Move 5 athletes to Ronin GA. The 3 entries become redirects. Athletes get a push. You can undo this.",
    );
    expect(C.pushMerged("Ronin GA")).toBe("We linked you to Ronin GA.");
    expect(C.mergeBody(1, 1, "Ronin GA")).toBe("Move 1 athlete to Ronin GA. The entry becomes a redirect. Athletes get a push. You can undo this.");
    expect(C.removeManagerBody("Jordan Lee", "Ronin GA")).toBe("Jordan Lee is back on the unlisted entry but is still a manager of Ronin GA.");
    expect(C.searchFailed).toBe("Couldn't search gyms.");
    expect([C.recentMerges, C.undo, C.undoTitle]).toEqual(["Recent merges", "Undo", "Undo this merge?"]);
    expect(C.detachTitle("Sam")).toBe("Detach Sam?");
    expect(C.detachBody("Sam")).toBe("Sam becomes a free agent and gets a push asking them to pick their gym again.");
    expect([C.published("X"), C.merged("Y"), C.renamed, C.mergeUndone, C.detached("Sam"), C.failed]).toEqual([
      "Published X",
      "Merged into Y",
      "Renamed",
      "Merge undone",
      "Detached Sam",
      "Couldn't save. Try again.",
    ]);
  });

  it("no string has an em dash or an exclamation mark", () => {
    const all = JSON.stringify(
      Object.values(C).map((v) => (typeof v === "function" ? (v as (...a: unknown[]) => string)("A", 2, "B") : v)),
    );
    expect(all).not.toMatch(/—|!/);
  });
});
