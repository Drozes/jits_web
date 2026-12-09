/**
 * Every host of the one-time filming setup renders the consent sheet it waits on (harness TS-31 run 177: the
 * finder's offer did not, so Set up filming spun for good). `useFilmingSetup` documents the rule: the host renders
 * `<AiConsentSheet {...setup.sheet} />`. A source scan, so a new host that forgets the sheet fails here.
 */
import { readdirSync, readFileSync } from "fs";
import { join } from "path";

const APP = join(__dirname, "../../..");

function sources(dir: string): string[] {
  return readdirSync(join(APP, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => /\.(ts|tsx)$/.test(f))
    .map((f) => join(dir, f));
}

const files = [...sources("components"), ...sources("app")].map((rel) => ({ rel, text: readFileSync(join(APP, rel), "utf8") }));

describe("filming setup hosts render their consent sheet", () => {
  it("every component that calls useFilmingSetup renders <AiConsentSheet> in the same file", () => {
    const hosts = files.filter((f) => /\buseFilmingSetup\(/.test(f.text));
    expect(hosts.map((f) => f.rel).sort()).toEqual(
      ["components/match-flow/crew/filming-setup-card.tsx", "components/match-flow/faceoff/own-weight-film-card.tsx"].sort(),
    );
    for (const f of hosts) expect([f.rel, /<AiConsentSheet\b/.test(f.text)]).toEqual([f.rel, true]);
  });

  it("every component that calls useFilmingSetupOffer renders <FilmingSetupCard>, which renders the offer's sheet", () => {
    const hosts = files.filter((f) => /\buseFilmingSetupOffer\(/.test(f.text) && !f.rel.endsWith("filming-setup-card.tsx"));
    expect(hosts.map((f) => f.rel)).toEqual(["components/match-flow/crew/crew-step.tsx"]);
    for (const f of hosts) expect([f.rel, /<FilmingSetupCard\b/.test(f.text)]).toEqual([f.rel, true]);
    const card = files.find((f) => f.rel.endsWith("crew/filming-setup-card.tsx"))!;
    expect(card.text).toMatch(/<AiConsentSheet \{\.\.\.offer\.sheet\} \/>/);
  });

  it("the pattern catches a host without the sheet (negative)", () => {
    const host = "const setup = useFilmingSetup(athleteId);\nreturn <View />;";
    expect(/\buseFilmingSetup\(/.test(host) && !/<AiConsentSheet\b/.test(host)).toBe(true);
  });
});
