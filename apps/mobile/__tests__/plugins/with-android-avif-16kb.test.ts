/**
 * libavif never resolves to a 4 KB aligned 0.x release (Google Play 16 KB
 * page size). These tests check the Gradle text the plugin writes; the
 * resolved graph and the APK alignment were checked on a release assemble
 * (see the plugin's header and the CHANGELOG entry).
 *
 * Source: apps/mobile/plugins/with-android-avif-16kb.js
 */
import withAndroidAvif16kb, { addAvifFloor, GROUP, MARKER, MIN_VERSION, MODULE } from "../../plugins/with-android-avif-16kb";

const ROOT_GRADLE = `buildscript {
  repositories { google() }
}

allprojects {
  repositories { google() }
}

apply plugin: "expo-root-project"
`;

const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

describe("addAvifFloor", () => {
  it("raises only avif 0.x requests to the 16 KB aligned 1.1.1 build, in every project", () => {
    expect(GROUP).toBe("org.aomedia.avif.android");
    expect(MODULE).toBe("avif");
    expect(MIN_VERSION).toBe("1.1.1.14d8e3c4");
    const out = addAvifFloor(ROOT_GRADLE);
    expect(out.startsWith(ROOT_GRADLE.trimEnd())).toBe(true);
    const block = out.slice(out.indexOf(MARKER));
    expect(block).toMatch(/^\/\/ @elo with-android-avif-16kb/);
    expect(block).toContain("allprojects {");
    expect(block).toContain("configurations.all {");
    expect(block).toContain("resolutionStrategy.eachDependency { details ->");
    expect(block).toContain("details.requested.group == 'org.aomedia.avif.android'");
    expect(block).toContain("details.requested.name == 'avif'");
    expect(block).toContain("details.requested.version.startsWith('0.')");
    expect(block).toContain("details.useVersion '1.1.1.14d8e3c4'");
    // A floor, not a pin: no force, no exclusion of Glide's AVIF integration.
    expect(block).not.toContain("force");
    expect(block).not.toContain("exclude");
  });

  it("is idempotent on a second run", () => {
    const once = addAvifFloor(ROOT_GRADLE);
    const twice = addAvifFloor(once);
    expect(twice).toBe(once);
    expect(count(twice, MARKER)).toBe(1);
  });

  it("registers an Android project build.gradle mod", () => {
    const cfg = withAndroidAvif16kb({ name: "x", slug: "x" } as never) as unknown as {
      mods?: { android?: { projectBuildGradle?: unknown } };
    };
    expect(typeof cfg.mods?.android?.projectBuildGradle).toBe("function");
  });
});

describe("app.json", () => {
  it("runs the plugin", () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { expo } = require("../../app.json") as { expo: { plugins: unknown[] } };
    expect(expo.plugins).toContain("./plugins/with-android-avif-16kb");
  });
});
