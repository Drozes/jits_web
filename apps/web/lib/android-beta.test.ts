import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ANDROID_PACKAGE } from "./app-links";
import { ANDROID_SIGNING_CERT_SHA256, androidApkUrl, DEFAULT_ANDROID_APK_URL } from "./android-beta";

describe("androidApkUrl", () => {
  it.each([undefined, "", "  "])("uses the release asset when unset (%j)", (raw) => {
    expect(androidApkUrl(raw)).toBe(DEFAULT_ANDROID_APK_URL);
  });

  it("takes an https override", () => {
    expect(androidApkUrl(" https://example.com/a.apk ")).toBe("https://example.com/a.apk");
  });

  it.each(["http://example.com/a.apk", "javascript:alert(1)", "not a url", "https://user:pw@example.com/a.apk", "/relative.apk"])(
    "ignores an unsafe or invalid override %s",
    (raw) => {
      expect(androidApkUrl(raw)).toBe(DEFAULT_ANDROID_APK_URL);
    },
  );
});

describe("assetlinks.json", () => {
  const file = path.resolve(__dirname, "../public/.well-known/assetlinks.json");
  const links = JSON.parse(readFileSync(file, "utf8")) as Array<{
    relation: string[];
    target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] };
  }>;

  it("lists the beta signing certificate for the app, with no placeholder", () => {
    expect(links).toHaveLength(1);
    expect(links[0].relation).toEqual(["delegate_permission/common.handle_all_urls"]);
    expect(links[0].target.namespace).toBe("android_app");
    expect(links[0].target.package_name).toBe(ANDROID_PACKAGE);
    expect(links[0].target.sha256_cert_fingerprints).toContain(ANDROID_SIGNING_CERT_SHA256);
    expect(readFileSync(file, "utf8")).not.toContain("PLACEHOLDER");
  });

  it("uses uppercase colon-separated SHA-256 fingerprints", () => {
    for (const fp of links[0].target.sha256_cert_fingerprints) expect(fp).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  });
});
