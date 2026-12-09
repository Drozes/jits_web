import {
  compareVersions,
  decideStoreGate,
  decideUpdateSurface,
  isStoreGateEnabled,
  normalizeStoreVersionPolicy,
  parseVersion,
  storeUrlsFor,
  STORE_GATE_MESSAGE_MAX_LENGTH,
  type StoreVersionPolicy,
} from "@/lib/updates/store-version-policy";

describe("parseVersion", () => {
  it.each([
    ["1", [1]],
    ["1.0", [1, 0]],
    [" 1.10.3 ", [1, 10, 3]],
    ["01.002", [1, 2]],
  ])("parses %p", (v, out) => expect(parseVersion(v)).toEqual(out));

  it.each([
    [""],
    [" "],
    ["1."],
    [".1"],
    ["1..2"],
    ["v1.0"],
    ["1.0-beta"],
    ["1.0.0.0.0.0.0"],
    ["99999999999999999999"],
    ["-1"],
    [null],
    [undefined],
    [1.1],
    [{}],
  ])("rejects %p", (v) => expect(parseVersion(v)).toBeNull());
});

describe("compareVersions", () => {
  it("compares numerically, not lexically", () => {
    expect(compareVersions("1.10", "1.9")).toBe(1);
    expect(compareVersions("1.9", "1.10")).toBe(-1);
    expect(compareVersions("2.0", "10.0")).toBe(-1);
  });

  it("treats missing segments as zeros", () => {
    expect(compareVersions("1.1", "1.1.0")).toBe(0);
    expect(compareVersions("1", "1.0.0")).toBe(0);
    expect(compareVersions("1.0.1", "1.0")).toBe(1);
  });

  it("is equal for identical versions", () => {
    expect(compareVersions("1.0", "1.0")).toBe(0);
  });

  it("returns null (unknown) for garbage on either side", () => {
    expect(compareVersions("abc", "1.0")).toBeNull();
    expect(compareVersions("1.0", "")).toBeNull();
    expect(compareVersions(null, null)).toBeNull();
    expect(compareVersions("1.0", undefined)).toBeNull();
  });
});

describe("normalizeStoreVersionPolicy", () => {
  it("is null without a row", () => {
    expect(normalizeStoreVersionPolicy(null)).toBeNull();
    expect(normalizeStoreVersionPolicy(undefined)).toBeNull();
    expect(normalizeStoreVersionPolicy("x")).toBeNull();
  });

  it("keeps valid versions and a trimmed message", () => {
    expect(
      normalizeStoreVersionPolicy({
        min_supported_version: " 1.0 ",
        recommended_version: "1.1",
        message: "  Please update.  ",
      }),
    ).toEqual({ minSupported: "1.0", recommended: "1.1", message: "Please update." });
  });

  it("drops malformed versions and blank or non-string messages", () => {
    expect(
      normalizeStoreVersionPolicy({
        min_supported_version: "latest",
        recommended_version: 2,
        message: "   ",
      }),
    ).toEqual({ minSupported: null, recommended: null, message: null });
    expect(normalizeStoreVersionPolicy({})).toEqual({
      minSupported: null,
      recommended: null,
      message: null,
    });
  });

  it("caps a long message", () => {
    const p = normalizeStoreVersionPolicy({ message: "x".repeat(1000) });
    expect(p?.message).toHaveLength(STORE_GATE_MESSAGE_MAX_LENGTH);
  });
});

describe("decideStoreGate", () => {
  const prodSeed: StoreVersionPolicy = { minSupported: "1.0", recommended: "1.1", message: null };
  const raised: StoreVersionPolicy = { minSupported: "1.1", recommended: "1.1", message: null };

  it("prod seed: 1.0 is recommended, 1.1 and later are none", () => {
    expect(decideStoreGate("1.0", prodSeed, null)).toBe("recommended");
    expect(decideStoreGate("1.1", prodSeed, null)).toBe("none");
    expect(decideStoreGate("1.1.0", prodSeed, null)).toBe("none");
    expect(decideStoreGate("1.2", prodSeed, null)).toBe("none");
  });

  it("required when installed < min, even if recommended was dismissed", () => {
    expect(decideStoreGate("1.0", raised, null)).toBe("required");
    expect(decideStoreGate("1.0", raised, "1.1")).toBe("required");
    expect(decideStoreGate("0.5.0", prodSeed, null)).toBe("required");
  });

  it("not required at exactly min", () => {
    expect(decideStoreGate("1.1", raised, null)).toBe("none");
    expect(decideStoreGate("1.1.0", raised, null)).toBe("none");
  });

  it("1.10 is newer than 1.9", () => {
    expect(decideStoreGate("1.10", { minSupported: "1.9", recommended: null, message: null }, null)).toBe("none");
    expect(decideStoreGate("1.9", { minSupported: "1.10", recommended: null, message: null }, null)).toBe("required");
  });

  it("a dismissed recommended version is not offered again; a newer one is", () => {
    expect(decideStoreGate("1.0", prodSeed, "1.1")).toBe("none");
    expect(decideStoreGate("1.0", prodSeed, "1.1.0")).toBe("none");
    expect(decideStoreGate("1.0", prodSeed, "1.2")).toBe("none");
    expect(decideStoreGate("1.0", { ...prodSeed, recommended: "1.2" }, "1.1")).toBe("recommended");
    expect(decideStoreGate("1.0", prodSeed, "garbage")).toBe("recommended");
  });

  it("fails open: unknown installed, missing policy or malformed values are none", () => {
    expect(decideStoreGate(null, raised, null)).toBe("none");
    expect(decideStoreGate("", raised, null)).toBe("none");
    expect(decideStoreGate("1.0 (27)", raised, null)).toBe("none");
    expect(decideStoreGate("1.0", null, null)).toBe("none");
    expect(decideStoreGate("1.0", { minSupported: null, recommended: null, message: null }, null)).toBe("none");
  });
});

describe("isStoreGateEnabled", () => {
  it("is off in dev and Expo Go", () => {
    expect(isStoreGateEnabled({ isDev: false, isExpoGo: false })).toBe(true);
    expect(isStoreGateEnabled({ isDev: true, isExpoGo: false })).toBe(false);
    expect(isStoreGateEnabled({ isDev: false, isExpoGo: true })).toBe(false);
  });
});

describe("storeUrlsFor", () => {
  it("iOS opens the App Store app first, the web page second", () => {
    expect(storeUrlsFor("ios")).toEqual({
      primary: "itms-apps://apps.apple.com/app/id6774629438",
      fallback: "https://apps.apple.com/app/id6774629438",
    });
  });

  it("is iOS only for now: other platforms have none (gate off)", () => {
    expect(storeUrlsFor("android")).toBeNull();
    expect(storeUrlsFor("web")).toBeNull();
  });
});

describe("decideUpdateSurface", () => {
  const base = { inMatch: false, suppressed: false, challengePromptUp: false };

  it("precedence: store required > OTA critical > store recommended > OTA banner", () => {
    expect(decideUpdateSurface({ ...base, store: "required", ota: "modal" })).toBe("store-required");
    expect(decideUpdateSurface({ ...base, store: "recommended", ota: "modal" })).toBe("ota-critical");
    expect(decideUpdateSurface({ ...base, store: "none", ota: "modal" })).toBe("ota-critical");
    expect(decideUpdateSurface({ ...base, store: "recommended", ota: "banner" })).toBe("store-recommended");
    expect(decideUpdateSurface({ ...base, store: "none", ota: "banner" })).toBe("ota-banner");
    expect(decideUpdateSurface({ ...base, store: "none", ota: "none" })).toBe("none");
  });

  it("defers everything mid-match and behind the splash", () => {
    expect(decideUpdateSurface({ ...base, inMatch: true, store: "required", ota: "modal" })).toBe("none");
    expect(decideUpdateSurface({ ...base, inMatch: true, store: "recommended", ota: "none" })).toBe("none");
    expect(decideUpdateSurface({ ...base, suppressed: true, store: "required", ota: "none" })).toBe("none");
  });

  it("dismissible surfaces step aside for the challenge prompt; blocking ones do not", () => {
    const up = { ...base, challengePromptUp: true };
    expect(decideUpdateSurface({ ...up, store: "recommended", ota: "banner" })).toBe("none");
    expect(decideUpdateSurface({ ...up, store: "none", ota: "banner" })).toBe("none");
    expect(decideUpdateSurface({ ...up, store: "required", ota: "none" })).toBe("store-required");
    expect(decideUpdateSurface({ ...up, store: "recommended", ota: "modal" })).toBe("ota-critical");
  });
});
