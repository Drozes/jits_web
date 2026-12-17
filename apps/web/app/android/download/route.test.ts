// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  // connection() needs a live request scope; outside Next it is a no-op here.
  connection: () => Promise.resolve(),
}));

import { DEFAULT_ANDROID_APK_URL } from "@/lib/android-beta";
import { GET } from "./route";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /android/download", () => {
  it("302s to the android-beta release APK with no-store", async () => {
    vi.stubEnv("NEXT_PUBLIC_ANDROID_APK_URL", "");
    const res = await GET();
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(
      "https://github.com/Drozes/jits_web/releases/download/android-beta/elorated-android-beta.apk",
    );
    expect(res.headers.get("location")).toBe(DEFAULT_ANDROID_APK_URL);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("follows NEXT_PUBLIC_ANDROID_APK_URL when it is an https URL", async () => {
    vi.stubEnv("NEXT_PUBLIC_ANDROID_APK_URL", "https://example.com/beta/app.apk");
    const res = await GET();
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://example.com/beta/app.apk");
  });
});
