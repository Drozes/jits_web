/**
 * GS-18 Join card copy (owner decision 2026-12-10, jits-6mk1.4): the server
 * counts only active members, so with none the count is dropped rather than
 * reading "0 athletes".
 */
import { GYM_COPY, joinInviterAt, joinThemCard } from "@/lib/profile-setup/gym-copy";

describe("joinThemCard (GS-18)", () => {
  it.each([
    [0, "Ronin BJJ · not listed yet. Join them?"],
    [1, "Ronin BJJ · 1 athlete · not listed yet. Join them?"],
    [3, "Ronin BJJ · 3 athletes · not listed yet. Join them?"],
  ])("%i athletes", (n, out) => {
    expect(joinThemCard("Ronin BJJ", n)).toBe(out);
  });

  it("a missing or negative count reads like zero", () => {
    expect(joinThemCard("Ronin BJJ", Number.NaN)).toBe("Ronin BJJ · not listed yet. Join them?");
    expect(joinThemCard("Ronin BJJ", -1)).toBe("Ronin BJJ · not listed yet. Join them?");
  });
});

it("GS-24 and the GS-26 / GS-27 strings match the copy deck", () => {
  expect(joinInviterAt("Alex", "Ronin BJJ")).toBe("Join Alex at Ronin BJJ");
  expect(joinInviterAt(" ", "Ronin BJJ")).toBe("Join Ronin BJJ");
  expect(GYM_COPY.emptyCity).toBe("No listed gyms in your city yet. Start typing to search, or add yours.");
  expect(GYM_COPY.gymSaveFailed).toBe("Couldn't save your gym. Check your connection and try again.");
});
