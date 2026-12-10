import { describe, expect, it } from "vitest";
import cases from "./normalize-cases.json";
import parity from "./__fixtures__/parity-cases.json";
import {
  buildGymCityLabel,
  canPickGym,
  cleanGymName,
  foldGymText,
  formatGymCityLabel,
  formatGymOptionLabel,
  gymCityKey,
  gymCoreKey,
  gymCoreStrip,
  gymDisplayName,
  gymRefCity,
  isGymNameSane,
  isGymStatus,
  isListedGym,
  isMergedGym,
  isUnlistedGym,
  newGymEntryProblem,
  normalizeGymName,
  parseCityLabel,
  rankDidYouMean,
  rankGyms,
  resolveGymId,
  resolveMergedGym,
  titleCaseGymName,
  trigramSimilarity,
  trigramWordSimilarity,
  type RankableGym,
} from "./index";

describe("normalize-cases.json (shared with jr_be pgTAP 189)", () => {
  it.each(cases.cases)("$name / $city", ({ name, city, normalized, core }) => {
    expect(normalizeGymName(name, city)).toBe(normalized);
    expect(gymCoreKey(name, city)).toBe(core);
  });
});

describe("parity with the SQL normalizer (parity-cases.json)", () => {
  it.each(parity.normalize)("normalize %#: $name / $city", (c) => {
    expect(normalizeGymName(c.name, c.city)).toBe(c.normalized);
    expect(gymCoreKey(c.name, c.city)).toBe(c.core);
    expect(gymCoreStrip(c.normalized)).toBe(c.core_strip);
    expect(foldGymText(c.name)).toBe(c.fold);
  });

  it.each(parity.cityKey)("gym_city_key and _gym_label %#", (c) => {
    expect(gymCityKey(c.city, c.region, c.country)).toBe(c.key);
    expect(buildGymCityLabel(c.city, c.region, c.country)).toBe(c.label);
  });

  it.each(parity.labels)("parse_city_label and _gym_ref_city: '$label'", (c) => {
    expect(parseCityLabel(c.label)).toEqual(c.parsed);
    expect(gymRefCity(c.label)).toEqual(c.ref);
  });

  it.each(parity.sane)("_gym_name_sane %#", (c) => {
    expect(isGymNameSane(c.name)).toBe(c.sane);
  });

  it.each(parity.entry)("_gym_new_entry_problem %#", (c) => {
    expect(newGymEntryProblem(c.name, c.cityLabel)).toBe(c.problem);
  });

  it.each(parity.similarity)("pg_trgm '$a' vs '$b'", (c) => {
    expect(trigramSimilarity(c.a, c.b)).toBe(Math.fround(c.sim));
    expect(trigramWordSimilarity(c.a, c.b)).toBe(Math.fround(c.word));
  });
});

/** The seeded gyms as the caller sees them (what search_gyms can return). */
function visibleGyms(caller: string | null, listedOnly: boolean): RankableGym[] {
  const me = parity.callerAthlete;
  return parity.gyms
    .filter((g) => g.status === "active" || (g.status === "unlisted" && caller && !listedOnly))
    .map((g) => {
      const mine = !!caller && (g.created_by === me.id || g.id === me.primary_gym_id);
      return { ...g, is_listed: g.status === "active", is_mine: mine };
    })
    .filter((g) => g.is_listed || g.is_mine);
}

describe("rankGyms mirrors search_gyms (order, tier, score)", () => {
  it.each(parity.search)("q='$query' city=$city caller=$caller listedOnly=$listedOnly", (s) => {
    const athleteCity = s.caller ? parity.callerAthlete.city : null;
    const ranked = rankGyms(visibleGyms(s.caller, s.listedOnly), s.query, { city: s.city, athleteCity, limit: 50 });
    expect(ranked.map((r) => ({ id: r.gym.id, tier: r.tier, score: r.score }))).toEqual(
      // The SQL emits float4 in its shortest text form; fround restores the float4.
      s.results.map((r) => ({ id: r.id, tier: r.tier, score: Math.fround(r.score) })),
    );
  });
});

describe("rankDidYouMean mirrors preview_new_gym.did_you_mean", () => {
  const listed = parity.gyms.filter((g) => g.status === "active").map((g) => ({ ...g, is_listed: true }));
  it.each(parity.preview)("'$name' in $cityLabel", (p) => {
    const cleaned = cleanGymName(p.name) ?? "";
    expect(normalizeGymName(cleaned, parseCityLabel(p.cityLabel)?.city ?? (p.cityLabel ?? "").split(",")[0])).toBe(
      p.normalized_name,
    );
    const ids = rankDidYouMean(listed, p.name, { cityLabel: p.cityLabel, excludeId: p.listed_exact_id }).map((g) => g.id);
    expect(ids).toEqual(p.did_you_mean_ids);
    expect(newGymEntryProblem(p.name, p.cityLabel)).toBe(p.blocked);
  });
});

describe("B4 _gym_clean_name (verified mismatches from the J1 review)", () => {
  const NBSP = String.fromCharCode(0xa0);
  const TO = "Toronto, ON, Canada";
  it("cleans the whole input before validating", () => {
    expect(newGymEntryProblem(`A${" ".repeat(218)}Gym`, TO)).toBeNull();
    expect(cleanGymName(`A${" ".repeat(218)}Gym`)).toBe("A Gym");
  });
  it("refuses raw input over 2000 characters", () => {
    expect(cleanGymName(`Ronin BJJ${" ".repeat(2000)}`)).toBeNull();
    expect(newGymEntryProblem(`Ronin BJJ${" ".repeat(2000)}`, TO)).toBe("gym_name_invalid");
    expect(newGymEntryProblem(`Ronin BJJ${" ".repeat(1991)}`, TO)).toBeNull();
  });
  it("keeps no-break spaces, as PostgreSQL's \\s does", () => {
    expect(cleanGymName(`${NBSP}A${NBSP}`)).toBe(`${NBSP}A${NBSP}`);
    expect(newGymEntryProblem(`${NBSP}A${NBSP}`, TO)).toBeNull();
    expect(cleanGymName(`Ronin${String.fromCharCode(0x3000)}${String.fromCharCode(0x2028)}BJJ`)).toBe("Ronin BJJ");
    expect(cleanGymName(`Ronin${String.fromCharCode(0x202f)}BJJ`)).toBe(`Ronin${String.fromCharCode(0x202f)}BJJ`);
  });
  it("treats letters after a TLD as one word, like PostgreSQL's \\y", () => {
    expect(isGymNameSane("ronin.caé")).toBe(true);
    expect(isGymNameSane("ronin.ca")).toBe(false);
    expect(isGymNameSane("ronin.ca-x")).toBe(false);
  });
  it.each([
    ["superscript two", "ronin.ca\u00b2"],
    ["circled one", "ronin.ca\u2460"],
    ["vulgar fraction", "ronin.ca\u00bc"],
  ])("does not count a No digit (%s) as a word character after a TLD, like \\y", (_label, name) => {
    expect(isGymNameSane(name)).toBe(false);
  });
  it("did you mean searches with the whole cleaned name", () => {
    const listed = [{ id: "1", name: "Ronin BJJ", city: "Toronto", region: "ON" }];
    expect(rankDidYouMean(listed, `${" ".repeat(150)}Ronin${" ".repeat(150)}BJJ`, { cityLabel: TO }).map((g) => g.id)).toEqual(["1"]);
  });
});

describe("rankGyms basics", () => {
  const g = (id: string, name: string, city: string, region: string): RankableGym => ({ id, name, city, region });
  it("drops unlisted gyms that are not the caller's own", () => {
    const rows = [{ ...g("a", "Ronin BJJ", "Toronto", "ON"), is_listed: false, is_mine: false }];
    expect(rankGyms(rows, "ronin", { city: "Toronto, ON, Canada" })).toEqual([]);
  });
  it("clamps the limit to 1..50", () => {
    const rows = Array.from({ length: 60 }, (_, i) => g(`id${String(i).padStart(2, "0")}`, "Ronin", "Toronto", "ON"));
    expect(rankGyms(rows, "ronin", { limit: 0 })).toHaveLength(1);
    expect(rankGyms(rows, "ronin", { limit: 500 })).toHaveLength(50);
    expect(rankGyms(rows, "ronin")).toHaveLength(20);
  });
  it("ronin bjj does not suggest Elite BJJ on the shared word", () => {
    const rows = [g("1", "Elite BJJ", "Toronto", "ON"), g("2", "Ronin BJJ", "Toronto", "ON")];
    expect(rankGyms(rows, "ronin bjj").map((r) => r.gym.id)).toEqual(["2"]);
  });
});

describe("titleCaseGymName (spec 8.4)", () => {
  it.each([
    ["ronin bjj", "Ronin BJJ"],
    ["GRACIE BARRA north york", "Gracie Barra North York"],
    ["10TH planet austin", "10th Planet Austin"],
    ["academy of the arts", "Academy of the Arts"],
    ["the gym", "The Gym"],
    ["escola de jiu-jitsu", "Escola de Jiu-Jitsu"],
    ["ufc gym usa", "UFC Gym USA"],
    ["gb mma", "GB MMA"],
    // y counts as a vowel, so "gym" never becomes "GYM" (the cost: "nyc" reads "Nyc").
    ["my gym jj club", "My Gym JJ Club"],
    ["dc bjj", "DC BJJ"],
    ["  ronin    bjj  ", "Ronin BJJ"],
    ["école québec", "École Québec"],
    ["da silva bjj", "Da Silva BJJ"],
    ["", ""],
    // Owner decision 2026-12-10 (review S1): deliberate capitals (one after
    // the first letter) are kept as typed...
    ["McDonald bjj", "McDonald BJJ"],
    ["McDONALD bjj", "McDONALD BJJ"],
    ["CrossFit north york", "CrossFit North York"],
    ["iSport grappling", "iSport Grappling"],
    ["D'Arce Academy", "D'Arce Academy"],
    // ...but the keyboard's autoCapitalize="words" output is re-cased.
    ["Atos Bjj", "Atos BJJ"],
    ["Gracie Barra Of Toronto", "Gracie Barra of Toronto"],
    ["O'neil's Bjj", "O'Neil's BJJ"],
    ["Ronin Bjj", "Ronin BJJ"],
    ["Academy Of The Arts", "Academy of the Arts"],
    ["Gb Mma", "GB MMA"],
    ["Escola De Jiu-Jitsu", "Escola de Jiu-Jitsu"],
    ["10th Planet Austin", "10th Planet Austin"],
    ["ACADEMY OF THE ARTS", "Academy of the Arts"],
    ["jiu-JITSU Gb", "Jiu-Jitsu GB"],
    ["10TH planet", "10th Planet"],
    // Capitalise after an elision apostrophe, never in a possessive.
    ["o'neil's bjj", "O'Neil's BJJ"],
    ["O'NEIL'S BJJ", "O'Neil's BJJ"],
    ["d'arce academy", "D'Arce Academy"],
    ["joe's gym", "Joe's Gym"],
    ["Joe's Gym", "Joe's Gym"],
    // Street-style abbreviations are words, not acronyms.
    ["Mt Royal bjj", "Mt Royal BJJ"],
    ["MT ROYAL BJJ", "Mt Royal BJJ"],
    ["st clair grappling", "St Clair Grappling"],
    ["Ft York Mma", "Ft York MMA"],
    ["o\u2019neil grappling", "O\u2019Neil Grappling"],
    ["l'école", "L'École"],
  ])("%s -> %s", (input, out) => {
    expect(titleCaseGymName(input)).toBe(out);
  });
});

describe("labels", () => {
  it("formatGymCityLabel takes parts or a label", () => {
    expect(formatGymCityLabel({ city: "Toronto", region: "ON" })).toBe("Toronto, ON");
    expect(formatGymCityLabel("Toronto, ON, Canada")).toBe("Toronto, ON");
    expect(formatGymCityLabel("Toronto")).toBe("Toronto");
    expect(formatGymCityLabel({ city: null, region: null })).toBeNull();
    expect(formatGymCityLabel(" , ")).toBeNull();
    expect(formatGymCityLabel(null)).toBeNull();
  });
  it("formatGymOptionLabel is GS-21", () => {
    expect(formatGymOptionLabel({ name: "Ronin BJJ", city: "Toronto", region: "ON" })).toBe("Ronin BJJ (Toronto, ON)");
    expect(formatGymOptionLabel({ name: "Ronin BJJ", city: null })).toBe("Ronin BJJ");
  });
});

describe("status helpers", () => {
  const active = { id: "t", name: "Ronin Grappling Academy", status: "active", merged_into_id: null };
  const merged = { id: "m", name: "Ronin", status: "merged", merged_into_id: "t" };
  const unlisted = { id: "u", name: "Ronin BJJ", status: "unlisted", created_by: "me" };
  const lookup = (id: string) => [active, merged].find((g) => g.id === id);

  it("classifies statuses", () => {
    expect(isGymStatus("unlisted")).toBe(true);
    expect(isGymStatus("private")).toBe(false);
    expect(isListedGym(active)).toBe(true);
    expect(isUnlistedGym(unlisted)).toBe(true);
    expect(isMergedGym(merged)).toBe(true);
    expect(isMergedGym({ status: "merged", merged_into_id: null })).toBe(false);
    expect(isListedGym(null)).toBe(false);
  });
  it("resolves merged redirects", () => {
    expect(resolveGymId(merged)).toBe("t");
    expect(resolveGymId(active)).toBe("t");
    expect(resolveMergedGym(merged, lookup)).toBe(active);
    expect(resolveMergedGym(merged, () => undefined)).toBe(merged);
    const loop = { id: "x", name: "X", status: "merged", merged_into_id: "x" };
    expect(resolveMergedGym(loop, () => loop)).toBe(loop);
  });
  it("shows every gym's name; merged shows the target when known", () => {
    expect(gymDisplayName(unlisted)).toBe("Ronin BJJ");
    expect(gymDisplayName({ id: "i", name: "Closed", status: "inactive" })).toBe("Closed");
    expect(gymDisplayName(merged, lookup)).toBe("Ronin Grappling Academy");
    expect(gymDisplayName(merged)).toBe("Ronin");
    expect(gymDisplayName(null)).toBeNull();
  });
  it("canPickGym mirrors set_my_home_gym existing (B4 84b3aa3)", () => {
    const inactive = { id: "i", name: "Closed", status: "inactive" };
    expect(canPickGym(active, { athleteId: "x" })).toBe(true);
    expect(canPickGym(unlisted, { athleteId: "me" })).toBe(true);
    expect(canPickGym(unlisted, { athleteId: "other" })).toBe(false);
    expect(canPickGym(unlisted, { athleteId: "other", currentGymId: "u" })).toBe(true);
    expect(canPickGym(unlisted, { athleteId: "other", inviterGymId: "u" })).toBe(true);
    expect(canPickGym({ ...unlisted, created_by: null, is_mine: true }, { athleteId: "other" })).toBe(true);
    expect(canPickGym({ ...unlisted, created_by: null, is_mine: false }, { athleteId: "other" })).toBe(false);
    expect(canPickGym(inactive, { athleteId: "x", currentGymId: "i" })).toBe(true);
    expect(canPickGym(inactive, { athleteId: "x", currentGymId: "other" })).toBe(false);
    expect(canPickGym(inactive, { athleteId: "x", inviterGymId: "i" })).toBe(false);
    expect(canPickGym(merged, { athleteId: "x" })).toBe(false);
    expect(canPickGym(null, { athleteId: "x" })).toBe(false);
  });
});
