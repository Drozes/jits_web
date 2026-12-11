import { describe, it, expect } from "vitest";
import {
  getInitials,
  extractGymName,
} from "@jits/shared/utils";
import { getProfilePhotoUrl } from "./utils";

describe("getInitials", () => {
  it("returns two-letter initials from full name", () => {
    expect(getInitials("John Doe")).toBe("JD");
  });

  it("returns single letter for single name", () => {
    expect(getInitials("John")).toBe("J");
  });

  it("truncates to 2 characters for 3+ names", () => {
    expect(getInitials("John Michael Doe")).toBe("JM");
  });

  it("uppercases lowercase input", () => {
    expect(getInitials("jane doe")).toBe("JD");
  });
});

describe("extractGymName", () => {
  it("extracts name from FK join object (to-one)", () => {
    expect(extractGymName({ name: "Gracie Barra" })).toBe("Gracie Barra");
  });

  it("extracts name from FK join array (legacy)", () => {
    expect(extractGymName([{ name: "Gracie Barra" }])).toBe("Gracie Barra");
  });

  it("returns null for null input", () => {
    expect(extractGymName(null)).toBeNull();
  });

  it("returns null for empty array", () => {
    expect(extractGymName([])).toBeNull();
  });
});

describe("getProfilePhotoUrl", () => {
  const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/athlete-photos`;
  it("resolves storage keys, keeping an upload version", () => {
    expect(getProfilePhotoUrl("a1/profile.jpg?v=3")).toBe(`${base}/a1/profile.jpg?v=3`);
    expect(getProfilePhotoUrl("a1/profile.jpg", 7)).toBe(`${base}/a1/profile.jpg?t=7`);
    expect(getProfilePhotoUrl("a1/profile.jpg?v=3", 7)).toBe(`${base}/a1/profile.jpg?v=3&t=7`);
  });
  it("passes SSO URLs through (Google upsized) and ignores the cache buster", () => {
    expect(getProfilePhotoUrl("https://lh3.googleusercontent.com/a/x=s96-c", 7)).toBe(
      "https://lh3.googleusercontent.com/a/x=s256-c",
    );
  });
  it("is null without a photo", () => {
    expect(getProfilePhotoUrl(null)).toBeNull();
  });
});
