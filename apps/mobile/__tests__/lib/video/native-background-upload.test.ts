/**
 * Tests for the JS face of the local EloBackgroundUpload module.
 *
 * WHAT THESE PROVE: that the wrapper is safe to ship on a binary without the
 * native half (the 1.0 build an OTA can land on, Android, Expo Go, Jest),
 * that it passes calls through and normalises what comes back when the
 * native half is present, and that the module is still DORMANT (no app code
 * imports it, and the capability check still says false).
 *
 * WHAT THESE DO NOT PROVE: anything about the Swift half. Whether iOS keeps
 * the transfer going while the app is suspended, re-attaches after a
 * relaunch and wakes the app on completion can only be shown on a physical
 * device (bead jits-n2im.9).
 */
import * as fs from "fs";
import * as path from "path";

const mockRequireOptional = jest.fn();
const mockPlatformOS = { current: "ios" };

jest.mock("react-native", () => ({
  Platform: {
    get OS() {
      return mockPlatformOS.current;
    },
  },
}));

jest.mock("expo-modules-core", () => ({
  requireOptionalNativeModule: (...args: unknown[]) => mockRequireOptional(...(args as [])),
}));

type Wrapper = typeof import("@/lib/video/native-background-upload");

/** Fresh import each time: the native half is resolved ONCE, at import. */
function load(native: unknown): Wrapper {
  mockRequireOptional.mockReturnValue(native);
  let mod!: Wrapper;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require("@/lib/video/native-background-upload");
  });
  return mod;
}

function makeNative() {
  const listeners = new Map<string, (event: unknown) => void>();
  const remove = jest.fn();
  return {
    sessionIdentifier: "com.elorated.mobile.bgupload",
    startUpload: jest.fn().mockResolvedValue(undefined),
    getUploads: jest.fn().mockResolvedValue([]),
    cancelUpload: jest.fn().mockResolvedValue(true),
    consumeFinishedUploads: jest.fn().mockResolvedValue([]),
    peekFinishedUploads: jest.fn().mockResolvedValue([]),
    acknowledgeFinishedUploads: jest.fn().mockResolvedValue(0),
    addListener: jest.fn((name: string, listener: (event: unknown) => void) => {
      listeners.set(name, listener);
      return { remove };
    }),
    emit: (name: string, event: unknown) => listeners.get(name)?.(event),
    remove,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPlatformOS.current = "ios";
});

describe("when the native module is absent", () => {
  it("imports without throwing and reports itself unavailable", () => {
    const mod = load(null);
    expect(mod.isNativeBackgroundUploadAvailable()).toBe(false);
    expect(mod.getNativeBackgroundUploadSessionIdentifier()).toBeNull();
    expect(mockRequireOptional).toHaveBeenCalledWith("EloBackgroundUpload");
  });

  it("rejects a start with the unavailable code instead of pretending it started", async () => {
    const mod = load(null);
    await expect(
      mod.startNativeBackgroundUpload("job-1", "file:///clip.mp4", "https://example.com/u"),
    ).rejects.toMatchObject({ code: mod.NATIVE_BACKGROUND_UPLOAD_ERROR.UNAVAILABLE });
  });

  it("returns empty results and inert subscriptions", async () => {
    const mod = load(null);
    await expect(mod.getNativeBackgroundUploads()).resolves.toEqual([]);
    await expect(mod.consumeFinishedNativeBackgroundUploads()).resolves.toEqual([]);
    await expect(mod.cancelNativeBackgroundUpload("job-1")).resolves.toBe(false);
    await expect(mod.peekFinishedNativeBackgroundUploads()).resolves.toEqual([]);
    await expect(mod.acknowledgeFinishedNativeBackgroundUploads(["job-1"])).resolves.toBe(0);
    const onProgress = jest.fn();
    const onComplete = jest.fn();
    expect(() => mod.addNativeBackgroundUploadProgressListener(onProgress).remove()).not.toThrow();
    expect(() => mod.addNativeBackgroundUploadCompletionListener(onComplete).remove()).not.toThrow();
    expect(onProgress).not.toHaveBeenCalled();
    expect(onComplete).not.toHaveBeenCalled();
  });
});

describe("on Android", () => {
  it("never looks the module up, so it is unavailable even if one were registered", async () => {
    mockPlatformOS.current = "android";
    const native = makeNative();
    const mod = load(native);
    expect(mockRequireOptional).not.toHaveBeenCalled();
    expect(mod.isNativeBackgroundUploadAvailable()).toBe(false);
    await expect(mod.getNativeBackgroundUploads()).resolves.toEqual([]);
    expect(native.getUploads).not.toHaveBeenCalled();
    await expect(mod.peekFinishedNativeBackgroundUploads()).resolves.toEqual([]);
    await expect(mod.acknowledgeFinishedNativeBackgroundUploads(["job-1"])).resolves.toBe(0);
    expect(native.peekFinishedUploads).not.toHaveBeenCalled();
    expect(native.acknowledgeFinishedUploads).not.toHaveBeenCalled();
  });
});

describe("when the native module is present", () => {
  it("reports itself available with the fixed session identifier", () => {
    const mod = load(makeNative());
    expect(mod.isNativeBackgroundUploadAvailable()).toBe(true);
    expect(mod.getNativeBackgroundUploadSessionIdentifier()).toBe("com.elorated.mobile.bgupload");
  });

  it("starts with PUT and no headers by default", async () => {
    const native = makeNative();
    const mod = load(native);
    await mod.startNativeBackgroundUpload("job-1", "file:///clip.mp4", "https://example.com/u");
    expect(native.startUpload).toHaveBeenCalledWith("job-1", "file:///clip.mp4", "https://example.com/u", {
      httpMethod: "PUT",
      headers: {},
      allowsCellularAccess: true,
      allowsExpensiveNetworkAccess: true,
      allowsConstrainedNetworkAccess: true,
    });
  });

  it("passes the method and headers through", async () => {
    const native = makeNative();
    const mod = load(native);
    await mod.startNativeBackgroundUpload("job-1", "file:///clip.mp4", "https://example.com/u", {
      httpMethod: "POST",
      headers: { apikey: "anon", "content-type": "video/mp4" },
    });
    expect(native.startUpload).toHaveBeenCalledWith("job-1", "file:///clip.mp4", "https://example.com/u", {
      httpMethod: "POST",
      headers: { apikey: "anon", "content-type": "video/mp4" },
      allowsCellularAccess: true,
      allowsExpensiveNetworkAccess: true,
      allowsConstrainedNetworkAccess: true,
    });
  });

  it("passes per-upload network limits through and defaults the unset ones to allowed", async () => {
    const native = makeNative();
    const mod = load(native);
    await mod.startNativeBackgroundUpload("job-1", "file:///clip.mp4", "https://example.com/u", {
      allowsCellularAccess: false,
      allowsConstrainedNetworkAccess: false,
    });
    expect(native.startUpload).toHaveBeenCalledWith("job-1", "file:///clip.mp4", "https://example.com/u", {
      httpMethod: "PUT",
      headers: {},
      allowsCellularAccess: false,
      allowsExpensiveNetworkAccess: true,
      allowsConstrainedNetworkAccess: false,
    });
  });

  it("peeks at stored completions without consuming them", async () => {
    const native = makeNative();
    native.peekFinishedUploads.mockResolvedValue([
      {
        id: "job-1",
        error: "cancelled",
        errorCode: -999,
        errorDomain: "NSURLErrorDomain",
        cancelled: true,
        cancelReason: 0,
        finishedAt: 5,
      },
      { nope: true },
    ]);
    const mod = load(native);
    const peeked = await mod.peekFinishedNativeBackgroundUploads();
    expect(peeked).toEqual([
      {
        id: "job-1",
        httpStatus: null,
        error: "cancelled",
        errorCode: -999,
        errorDomain: "NSURLErrorDomain",
        cancelled: true,
        cancelReason: mod.NATIVE_BACKGROUND_UPLOAD_CANCEL_REASON.USER_FORCE_QUIT,
        responseBody: null,
        finishedAt: 5,
      },
    ]);
    expect(native.consumeFinishedUploads).not.toHaveBeenCalled();
    native.peekFinishedUploads.mockResolvedValue(null);
    await expect(mod.peekFinishedNativeBackgroundUploads()).resolves.toEqual([]);
  });

  it("acknowledges ids and reports how many were removed", async () => {
    const native = makeNative();
    native.acknowledgeFinishedUploads.mockResolvedValue(2);
    const mod = load(native);
    await expect(mod.acknowledgeFinishedNativeBackgroundUploads(["job-1", "job-2"])).resolves.toBe(2);
    expect(native.acknowledgeFinishedUploads).toHaveBeenCalledWith(["job-1", "job-2"]);
    native.acknowledgeFinishedUploads.mockResolvedValue(undefined);
    await expect(mod.acknowledgeFinishedNativeBackgroundUploads(["job-3"])).resolves.toBe(0);
  });

  it("does not call native to acknowledge nothing", async () => {
    const native = makeNative();
    const mod = load(native);
    await expect(mod.acknowledgeFinishedNativeBackgroundUploads([])).resolves.toBe(0);
    expect(native.acknowledgeFinishedUploads).not.toHaveBeenCalled();
  });

  it("lets a native rejection through with its code", async () => {
    const native = makeNative();
    native.startUpload.mockRejectedValue(Object.assign(new Error("dup"), { code: "ERR_BG_UPLOAD_DUPLICATE" }));
    const mod = load(native);
    await expect(
      mod.startNativeBackgroundUpload("job-1", "file:///clip.mp4", "https://example.com/u"),
    ).rejects.toMatchObject({ code: mod.NATIVE_BACKGROUND_UPLOAD_ERROR.DUPLICATE });
  });

  it("normalises in-flight uploads and drops malformed entries", async () => {
    const native = makeNative();
    native.getUploads.mockResolvedValue([
      { id: "job-1", bytesSent: 10, bytesTotal: 100, state: "running" },
      { id: "job-2", state: "something-new" },
      { bytesSent: 1 },
      null,
    ]);
    const mod = load(native);
    await expect(mod.getNativeBackgroundUploads()).resolves.toEqual([
      { id: "job-1", bytesSent: 10, bytesTotal: 100, state: "running" },
      { id: "job-2", bytesSent: 0, bytesTotal: 0, state: "unknown" },
    ]);
  });

  it("returns an empty list when native hands back something that is not a list", async () => {
    const native = makeNative();
    native.getUploads.mockResolvedValue(undefined);
    native.consumeFinishedUploads.mockResolvedValue("nope");
    const mod = load(native);
    await expect(mod.getNativeBackgroundUploads()).resolves.toEqual([]);
    await expect(mod.consumeFinishedNativeBackgroundUploads()).resolves.toEqual([]);
  });

  it("fills the keys a stored completion omits with null", async () => {
    const native = makeNative();
    native.consumeFinishedUploads.mockResolvedValue([
      { id: "job-1", httpStatus: 200, cancelled: false, finishedAt: 1_700_000_000_000 },
      {
        id: "job-2",
        error: "The network connection was lost.",
        errorCode: -1005,
        errorDomain: "NSURLErrorDomain",
        cancelled: false,
        finishedAt: 1_700_000_000_500,
      },
      {
        id: "job-3",
        error: "cancelled",
        errorCode: -999,
        errorDomain: "NSURLErrorDomain",
        cancelled: true,
        cancelReason: 0,
        finishedAt: 1,
      },
      { id: "job-4", httpStatus: 400, responseBody: '{"message":"jwt expired"}', finishedAt: 2 },
    ]);
    const mod = load(native);
    await expect(mod.consumeFinishedNativeBackgroundUploads()).resolves.toEqual([
      {
        id: "job-1",
        httpStatus: 200,
        error: null,
        errorCode: null,
        errorDomain: null,
        cancelled: false,
        cancelReason: null,
        responseBody: null,
        finishedAt: 1_700_000_000_000,
      },
      {
        id: "job-2",
        httpStatus: null,
        error: "The network connection was lost.",
        errorCode: -1005,
        errorDomain: "NSURLErrorDomain",
        cancelled: false,
        cancelReason: null,
        responseBody: null,
        finishedAt: 1_700_000_000_500,
      },
      {
        id: "job-3",
        httpStatus: null,
        error: "cancelled",
        errorCode: -999,
        errorDomain: "NSURLErrorDomain",
        cancelled: true,
        cancelReason: 0,
        responseBody: null,
        finishedAt: 1,
      },
      {
        id: "job-4",
        httpStatus: 400,
        error: null,
        errorCode: null,
        errorDomain: null,
        cancelled: false,
        cancelReason: null,
        responseBody: '{"message":"jwt expired"}',
        finishedAt: 2,
      },
    ]);
  });

  it("reports whether a cancel found the upload", async () => {
    const native = makeNative();
    const mod = load(native);
    await expect(mod.cancelNativeBackgroundUpload("job-1")).resolves.toBe(true);
    expect(native.cancelUpload).toHaveBeenCalledWith("job-1");
    native.cancelUpload.mockResolvedValue(false);
    await expect(mod.cancelNativeBackgroundUpload("job-9")).resolves.toBe(false);
  });

  it("delivers progress and completion events and ignores malformed ones", () => {
    const native = makeNative();
    const mod = load(native);
    const onProgress = jest.fn();
    const onComplete = jest.fn();
    const progressSub = mod.addNativeBackgroundUploadProgressListener(onProgress);
    mod.addNativeBackgroundUploadCompletionListener(onComplete);
    expect(native.addListener).toHaveBeenCalledWith("onUploadProgress", expect.any(Function));
    expect(native.addListener).toHaveBeenCalledWith("onUploadComplete", expect.any(Function));

    native.emit("onUploadProgress", { id: "job-1", bytesSent: 5, bytesTotal: 50 });
    native.emit("onUploadProgress", { bytesSent: 5 });
    native.emit("onUploadComplete", { id: "job-1", httpStatus: 200, error: null, cancelled: false, finishedAt: 7 });
    native.emit("onUploadComplete", null);

    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress).toHaveBeenCalledWith({ id: "job-1", bytesSent: 5, bytesTotal: 50 });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith({
      id: "job-1",
      httpStatus: 200,
      error: null,
      errorCode: null,
      errorDomain: null,
      cancelled: false,
      cancelReason: null,
      responseBody: null,
      finishedAt: 7,
    });

    progressSub.remove();
    expect(native.remove).toHaveBeenCalledTimes(1);
  });
});

/**
 * The native module ships dormant for real uploads. Wiring it into the
 * upload manager is bead jits-n2im.9, after a physical-device test, and
 * whoever does that updates this guard on purpose. The one allowed importer
 * is the staff-only background upload lab (jits-oibe.4), which is that
 * device test; it keeps to `lab-` ids.
 */
describe("dormancy guard", () => {
  const mobileRoot = path.resolve(__dirname, "../../..");

  function sourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(full);
      return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
    });
  }

  /**
   * The staff lab's files, the only app files allowed to import the wrapper
   * (only the hook does) or to name the native module (the others, in
   * comments).
   */
  const LAB_IMPORTERS = [
    "app/(app)/settings/bg-upload-lab.tsx",
    "components/settings/bg-upload-lab/bg-upload-lab-screen.tsx",
    "lib/video/bg-upload-lab/lab-ids.ts",
    "lib/video/bg-upload-lab/use-bg-upload-lab.ts",
  ];

  it("no app code but the staff lab imports the wrapper or names the native module", () => {
    const self = path.join(mobileRoot, "lib/video/native-background-upload.ts");
    const offenders = ["app", "components", "hooks", "lib"]
      .map((dir) => path.join(mobileRoot, dir))
      .filter((dir) => fs.existsSync(dir))
      .flatMap(sourceFiles)
      .filter((file) => file !== self)
      .filter((file) => /native-background-upload|EloBackgroundUpload/.test(fs.readFileSync(file, "utf8")));
    expect(offenders.map((file) => path.relative(mobileRoot, file))).toEqual(LAB_IMPORTERS);
  });

  it("the real upload path never imports the staff lab", () => {
    const offenders = sourceFiles(path.join(mobileRoot, "lib/video"))
      .filter((file) => !file.includes(`${path.sep}bg-upload-lab${path.sep}`))
      .filter((file) => /bg-upload-lab/.test(fs.readFileSync(file, "utf8").replace(/^\s*(\/\/|\*).*$/gm, "")));
    expect(offenders.map((file) => path.relative(mobileRoot, file))).toEqual([]);
  });

  it("the capability check still reports background upload as unsupported", () => {
    const { isBackgroundUploadSupported } = jest.requireActual<typeof import("@/lib/video/upload-capabilities")>(
      "@/lib/video/upload-capabilities",
    );
    expect(isBackgroundUploadSupported()).toBe(false);
  });
});
