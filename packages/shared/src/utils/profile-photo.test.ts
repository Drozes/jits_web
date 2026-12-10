import { describe, it, expect } from "vitest";
import {
  buildProfilePhotoPath,
  isUploadedProfilePhoto,
  profilePhotoStorageKey,
  resolveProfilePhotoUrl,
  toProfilePhotoMimeType,
  upsizeGooglePhotoUrl,
  versionedProfilePhotoPath,
} from "./profile-photo";

const SB = "https://proj.supabase.co";
const GOOGLE = "https://lh3.googleusercontent.com/a/ACg8ocKxYz123=s96-c";

describe("toProfilePhotoMimeType", () => {
  it("accepts the bucket types, normalising image/jpg and case", () => {
    expect(toProfilePhotoMimeType("image/jpeg")).toBe("image/jpeg");
    expect(toProfilePhotoMimeType("image/jpg")).toBe("image/jpeg");
    expect(toProfilePhotoMimeType("IMAGE/PNG")).toBe("image/png");
    expect(toProfilePhotoMimeType("image/webp")).toBe("image/webp");
  });
  it("rejects anything else", () => {
    expect(toProfilePhotoMimeType("image/heic")).toBeNull();
    expect(toProfilePhotoMimeType("video/mp4")).toBeNull();
    expect(toProfilePhotoMimeType("")).toBeNull();
    expect(toProfilePhotoMimeType(null)).toBeNull();
    expect(toProfilePhotoMimeType(undefined)).toBeNull();
  });
});

describe("buildProfilePhotoPath / versionedProfilePhotoPath", () => {
  it("keys under the athlete's own folder by extension", () => {
    expect(buildProfilePhotoPath("ath-1")).toBe("ath-1/profile.jpg");
    expect(buildProfilePhotoPath("ath-1", "image/png")).toBe("ath-1/profile.png");
    expect(buildProfilePhotoPath("ath-1", "image/webp")).toBe("ath-1/profile.webp");
  });
  it("appends a cache-busting version", () => {
    expect(versionedProfilePhotoPath("ath-1/profile.jpg", 1700)).toBe("ath-1/profile.jpg?v=1700");
  });
});

describe("profilePhotoStorageKey / isUploadedProfilePhoto", () => {
  it("strips the version from an uploaded key", () => {
    expect(profilePhotoStorageKey("ath-1/profile.jpg?v=1700")).toBe("ath-1/profile.jpg");
    expect(profilePhotoStorageKey("ath-1/profile.png")).toBe("ath-1/profile.png");
    expect(isUploadedProfilePhoto("ath-1/profile.jpg?v=1")).toBe(true);
  });
  it("is null for SSO URLs and empty values", () => {
    expect(profilePhotoStorageKey(GOOGLE)).toBeNull();
    expect(profilePhotoStorageKey("http://example.com/a.jpg")).toBeNull();
    expect(profilePhotoStorageKey(null)).toBeNull();
    expect(profilePhotoStorageKey("")).toBeNull();
    expect(profilePhotoStorageKey("?v=1")).toBeNull();
    expect(isUploadedProfilePhoto(GOOGLE)).toBe(false);
  });
});

describe("upsizeGooglePhotoUrl", () => {
  it("swaps Google's 96 px directive for a larger square crop", () => {
    expect(upsizeGooglePhotoUrl(GOOGLE)).toBe("https://lh3.googleusercontent.com/a/ACg8ocKxYz123=s256-c");
    expect(upsizeGooglePhotoUrl("https://lh3.googleusercontent.com/a/x=s96")).toBe(
      "https://lh3.googleusercontent.com/a/x=s256-c",
    );
    expect(upsizeGooglePhotoUrl(GOOGLE, 400)).toMatch(/=s400-c$/);
  });
  it("rewrites the /a-/ account path too", () => {
    expect(upsizeGooglePhotoUrl("https://lh3.googleusercontent.com/a-/AOh14Gj=s96-c")).toBe(
      "https://lh3.googleusercontent.com/a-/AOh14Gj=s256-c",
    );
  });
  it("never appends a size to a URL without one", () => {
    expect(upsizeGooglePhotoUrl("https://lh3.googleusercontent.com/a/x")).toBe("https://lh3.googleusercontent.com/a/x");
  });
  it("leaves other paths, other directives and other hosts alone", () => {
    const complex = "https://lh3.googleusercontent.com/a/x=w100-h100-p";
    expect(upsizeGooglePhotoUrl(complex)).toBe(complex);
    const notAvatar = "https://lh3.googleusercontent.com/p/AF1QipM=s96-c";
    expect(upsizeGooglePhotoUrl(notAvatar)).toBe(notAvatar);
    const legacy = "https://lh3.googleusercontent.com/-abc/AAAA/photo.jpg?sz=50";
    expect(upsizeGooglePhotoUrl(legacy)).toBe(legacy);
    expect(upsizeGooglePhotoUrl("https://example.com/a/x=s96-c")).toBe("https://example.com/a/x=s96-c");
    expect(upsizeGooglePhotoUrl("not a url")).toBe("not a url");
  });
});

describe("resolveProfilePhotoUrl", () => {
  it("builds a public bucket URL for a key, keeping the version", () => {
    expect(resolveProfilePhotoUrl("ath-1/profile.jpg?v=9", SB)).toBe(
      `${SB}/storage/v1/object/public/athlete-photos/ath-1/profile.jpg?v=9`,
    );
    expect(resolveProfilePhotoUrl("ath-1/profile.png", SB)).toBe(
      `${SB}/storage/v1/object/public/athlete-photos/ath-1/profile.png`,
    );
  });
  it("passes absolute URLs through (Google upsized)", () => {
    expect(resolveProfilePhotoUrl(GOOGLE, SB)).toBe("https://lh3.googleusercontent.com/a/ACg8ocKxYz123=s256-c");
    expect(resolveProfilePhotoUrl("https://cdn.example.com/a.jpg", SB)).toBe("https://cdn.example.com/a.jpg");
  });
  it("is null without a value", () => {
    expect(resolveProfilePhotoUrl(null, SB)).toBeNull();
    expect(resolveProfilePhotoUrl(undefined, SB)).toBeNull();
    expect(resolveProfilePhotoUrl("", SB)).toBeNull();
  });
});
