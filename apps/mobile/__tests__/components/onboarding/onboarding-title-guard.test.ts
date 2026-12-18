/**
 * jits-643p.15: every signup screen title goes through `OnboardingTitle`, so
 * the Dynamic Type cap that keeps headings wrapping at word boundaries at the
 * largest sizes cannot be skipped by a new screen. The 30pt heading style is
 * written only there.
 */
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../../..");
const DIRS = ["app/onboarding", "components/onboarding"];
const FILES = ["app/reset-password.tsx"];
const OWNER = "components/onboarding/onboarding-title.tsx";

function sources(): string[] {
  const out = [...FILES];
  for (const dir of DIRS) {
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      if (f.endsWith(".tsx")) out.push(`${dir}/${f}`);
    }
  }
  return out;
}

it("text-headline-2xl is written only by OnboardingTitle in the signup screens", () => {
  const offenders = sources().filter(
    (f) => f !== OWNER && fs.readFileSync(path.join(ROOT, f), "utf8").includes("text-headline-2xl"),
  );
  expect(offenders).toEqual([]);
});

it("the owner caps the scale and is announced as a header", () => {
  const src = fs.readFileSync(path.join(ROOT, OWNER), "utf8");
  expect(src).toContain("maxFontSizeMultiplier={ONBOARDING_TITLE_MAX_FONT_SCALE}");
  expect(src).toContain('accessibilityRole="header"');
});
