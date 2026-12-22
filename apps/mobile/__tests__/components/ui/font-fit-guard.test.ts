/**
 * jits-643p.22: `adjustsFontSizeToFit` on iOS (RN 0.81, New Architecture)
 * measures a Text without shrinking and re-fits it at draw time against its
 * final rounded frame. With a fixed line height a smaller font is never
 * shorter, so a sub-point shortfall fails every candidate size and the text
 * is drawn at the 4pt floor (the DOB chip's tiny placeholder, jits-643p.19).
 *
 * Every remaining live use is listed here with why it is allowed. A new one
 * fails until it is reviewed: prefer a width-aware `maxFontSizeMultiplier`
 * cap (see `dobChipFontScaleCap`, `startingNumberFontScaleCap`), or give the
 * Text a definite width AND no fixed line height (`typeSize`, never a
 * `text-<step>` class or `typeStep`).
 */
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../../..");
const SCAN = ["app", "components", "lib", "hooks", "modules"];

const ALLOWED: Record<string, { count: number; why: string }> = {
  "app/legal/[doc].tsx": {
    count: 1,
    why: "the document switch label spans its pill (self-stretch) and sets only fontSize (typeSize), so the fit can shrink its height",
  },
  "components/ui/elo-system/elo-tile.tsx": {
    count: 2,
    why: "the compact before/after pair is the risky shape, but no screen renders it today (only WeightTile, single-value, no fit); listed on jits-643p.22",
  },
};

/** Code lines only: comment lines are skipped. */
function codeLines(text: string): string[] {
  return text.split("\n").filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line));
}

/** Live JSX uses of a prop. */
function uses(text: string, prop = "adjustsFontSizeToFit"): number {
  return codeLines(text).filter((line) => new RegExp(`\\b${prop}\\b`).test(line)).length;
}

function sources(): { file: string; text: string }[] {
  const out: { file: string; text: string }[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === "__tests__") continue;
        walk(p);
      } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
        out.push({ file: path.relative(ROOT, p), text: fs.readFileSync(p, "utf8") });
      }
    }
  };
  for (const d of SCAN) walk(path.join(ROOT, d));
  return out;
}

it("every adjustsFontSizeToFit is an allowlisted, reviewed use", () => {
  const found: Record<string, number> = {};
  for (const { file, text } of sources()) {
    const n = uses(text);
    if (n > 0) found[file] = n;
  }
  const expected = Object.fromEntries(Object.entries(ALLOWED).map(([file, { count }]) => [file, count]));
  expect(found).toEqual(expected);
});

it("the signup screens and the DOB, You're in, gym search and Your numbers fixes use none", () => {
  for (const file of [
    "components/onboarding/starting-number.tsx",
    "components/onboarding/dob-chip.tsx",
    "components/onboarding/dob-sheet.tsx",
    "components/onboarding/gym-search-field.tsx",
    "components/ui/search-select.tsx",
    "components/layout/your-numbers-sheet.tsx",
  ]) {
    const text = fs.readFileSync(path.join(ROOT, file), "utf8");
    expect([file, uses(text)]).toEqual([file, 0]);
    expect([file, uses(text, "minimumFontScale")]).toEqual([file, 0]);
  }
});
