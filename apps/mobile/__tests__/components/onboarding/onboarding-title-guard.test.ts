/**
 * jits-643p.15: every signup screen title goes through `OnboardingTitle`, so
 * the Dynamic Type cap that keeps headings wrapping at word boundaries at the
 * largest sizes cannot be skipped by a new screen. The 30pt heading style is
 * written only there.
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../../..");
const DIRS = ["app/onboarding", "components/onboarding"];
const FILES = ["app/reset-password.tsx"];
const OWNER = "components/onboarding/onboarding-title.tsx";

/** Every .tsx under `dir` (relative to `root`), subfolders included (review N3, jits-643p.9). */
function walk(root: string, dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...walk(root, rel));
    else if (entry.name.endsWith(".tsx")) out.push(rel);
  }
  return out;
}

function sources(): string[] {
  return [...FILES, ...DIRS.flatMap((d) => walk(ROOT, d))];
}

it("the scan reaches .tsx files in nested folders", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "title-guard-"));
  try {
    fs.mkdirSync(path.join(tmp, "screens/nested/deeper"), { recursive: true });
    fs.writeFileSync(path.join(tmp, "screens/top.tsx"), "");
    fs.writeFileSync(path.join(tmp, "screens/skip.ts"), "");
    fs.writeFileSync(path.join(tmp, "screens/nested/mid.tsx"), "");
    fs.writeFileSync(path.join(tmp, "screens/nested/deeper/leaf.tsx"), "");
    expect(walk(tmp, "screens").sort()).toEqual([
      "screens/nested/deeper/leaf.tsx",
      "screens/nested/mid.tsx",
      "screens/top.tsx",
    ]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  expect(sources()).toContain(OWNER);
});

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
