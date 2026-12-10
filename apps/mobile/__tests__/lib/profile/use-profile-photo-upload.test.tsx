/**
 * Own profile photo (mobile): pick with a square crop, upload through the
 * shared helper, refresh the auth athlete, and the cancel, permission,
 * invalid, failed and remove paths.
 *
 * Source: lib/profile/use-profile-photo-upload.ts, lib/profile/profile-photo-pick.ts
 */
import { Alert, Linking } from "react-native";
import { act, renderHook } from "@testing-library/react-native";

const mockLaunch = jest.fn();
jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: (...a: unknown[]) => mockLaunch(...a),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "sb" } }));
const mockUpload = jest.fn();
const mockRemove = jest.fn();
jest.mock("@jits/shared/api/profile-photo", () => ({
  uploadProfilePhoto: (...a: unknown[]) => mockUpload(...a),
  removeProfilePhoto: (...a: unknown[]) => mockRemove(...a),
}));
const mockToastError = jest.fn();
const mockToastSuccess = jest.fn();
jest.mock("@/components/ui/toast", () => ({
  toast: {
    error: (...a: unknown[]) => mockToastError(...a),
    success: (...a: unknown[]) => mockToastSuccess(...a),
  },
}));
const mockRefresh = jest.fn(async () => undefined);
let mockAthlete: { id: string; profile_photo_url: string | null } | null = null;
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ athlete: mockAthlete, refreshAthleteSoft: mockRefresh }),
}));

import { useProfilePhotoUpload, PROFILE_PHOTO_COPY } from "@/lib/profile/use-profile-photo-upload";
import {
  PROFILE_PHOTO_PICK_OPTIONS,
  isPhotoPermissionError,
  isPickTooLarge,
  pickedPhotoMime,
} from "@/lib/profile/profile-photo-pick";

const BYTES = new ArrayBuffer(16);
const ASSET = { uri: "file:///tmp/crop.jpg", mimeType: "image/jpeg", width: 1000, height: 1000 };

beforeEach(() => {
  jest.clearAllMocks();
  mockAthlete = { id: "ath-1", profile_photo_url: null };
  (global as { fetch: unknown }).fetch = jest.fn(async () => ({ arrayBuffer: async () => BYTES }));
  mockLaunch.mockResolvedValue({ canceled: false, assets: [ASSET] });
  mockUpload.mockResolvedValue({ ok: true, profilePhotoUrl: "ath-1/profile.jpg?v=1" });
  mockRemove.mockResolvedValue({ ok: true, profilePhotoUrl: null });
});

describe("profile-photo-pick helpers", () => {
  it("picks images only, square crop, compressed, no EXIF", () => {
    expect(PROFILE_PHOTO_PICK_OPTIONS).toMatchObject({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      exif: false,
    });
    expect(PROFILE_PHOTO_PICK_OPTIONS.quality).toBeGreaterThan(0);
    expect(PROFILE_PHOTO_PICK_OPTIONS.quality).toBeLessThan(1);
  });

  it("takes the picker's MIME type, else the extension, else JPEG", () => {
    expect(pickedPhotoMime({ uri: "file:///a.png", mimeType: "image/webp" })).toBe("image/webp");
    expect(pickedPhotoMime({ uri: "file:///a.PNG" })).toBe("image/png");
    expect(pickedPhotoMime({ uri: "file:///a.jpeg?x=1" })).toBe("image/jpeg");
    expect(pickedPhotoMime({ uri: "file:///a.heic" })).toBe("image/heic");
    expect(pickedPhotoMime({ uri: "content://media/123" })).toBe("image/jpeg");
  });

  it("flags a pick over the limit only when the size is known", () => {
    expect(isPickTooLarge({ fileSize: 6_000_000 }, 5_242_880)).toBe(true);
    expect(isPickTooLarge({ fileSize: 5_242_880 }, 5_242_880)).toBe(false);
    expect(isPickTooLarge({}, 5_242_880)).toBe(false);
  });

  it("recognises permission errors by message or code", () => {
    expect(isPhotoPermissionError(new Error("Missing camera roll permission."))).toBe(true);
    expect(isPhotoPermissionError({ code: "ERR_MISSING_PERMISSION", message: "x" })).toBe(true);
    expect(isPhotoPermissionError(new Error("Network"))).toBe(false);
    expect(isPhotoPermissionError(null)).toBe(false);
  });
});

describe("useProfilePhotoUpload", () => {
  it("picks, uploads the bytes with the previous value, refreshes the athlete and toasts", async () => {
    mockAthlete = { id: "ath-1", profile_photo_url: "https://lh3.googleusercontent.com/a/x=s96-c" };
    const { result } = renderHook(() => useProfilePhotoUpload());
    await act(async () => {
      await result.current.pickAndUpload();
    });
    expect(mockLaunch).toHaveBeenCalledWith(PROFILE_PHOTO_PICK_OPTIONS);
    expect(global.fetch).toHaveBeenCalledWith(ASSET.uri);
    expect(mockUpload).toHaveBeenCalledWith(
      { tag: "sb" },
      {
        athleteId: "ath-1",
        body: BYTES,
        contentType: "image/jpeg",
        size: 16,
        previous: "https://lh3.googleusercontent.com/a/x=s96-c",
      },
    );
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(mockToastSuccess).toHaveBeenCalledWith(PROFILE_PHOTO_COPY.updated);
    expect(result.current.status).toBe("idle");
  });

  it("does nothing when the picker is cancelled", async () => {
    mockLaunch.mockResolvedValue({ canceled: true, assets: null });
    const { result } = renderHook(() => useProfilePhotoUpload());
    await act(async () => {
      await result.current.pickAndUpload();
    });
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockRefresh).not.toHaveBeenCalled();
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it("offers Settings when photo access is denied", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const open = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
    mockLaunch.mockRejectedValue(new Error("Missing media library permission"));
    const { result } = renderHook(() => useProfilePhotoUpload());
    await act(async () => {
      await result.current.pickAndUpload();
    });
    expect(alert).toHaveBeenCalledWith(
      PROFILE_PHOTO_COPY.permissionTitle,
      PROFILE_PHOTO_COPY.permissionBody,
      expect.any(Array),
    );
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    buttons.find((b) => b.text === "Open Settings")?.onPress?.();
    expect(open).toHaveBeenCalled();
    expect(mockUpload).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it("toasts when the picker fails for another reason", async () => {
    mockLaunch.mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useProfilePhotoUpload());
    await act(async () => {
      await result.current.pickAndUpload();
    });
    expect(mockToastError).toHaveBeenCalledWith(PROFILE_PHOTO_COPY.pickFailed);
  });

  it("shows the helper's message for an invalid photo and a generic one for a failed upload", async () => {
    const { result } = renderHook(() => useProfilePhotoUpload());
    mockUpload.mockResolvedValueOnce({ ok: false, stage: "invalid", message: "That photo is over 5 MB. Choose a smaller one." });
    await act(async () => {
      await result.current.pickAndUpload();
    });
    expect(mockToastError).toHaveBeenLastCalledWith("That photo is over 5 MB. Choose a smaller one.");
    mockUpload.mockResolvedValueOnce({ ok: false, stage: "upload", message: "rls" });
    await act(async () => {
      await result.current.pickAndUpload();
    });
    expect(mockToastError).toHaveBeenLastCalledWith(PROFILE_PHOTO_COPY.uploadFailed);
    expect(mockRefresh).not.toHaveBeenCalled();
    expect(result.current.status).toBe("idle");
  });

  it("refuses a pick over 5 MB before reading or uploading it", async () => {
    mockLaunch.mockResolvedValue({ canceled: false, assets: [{ ...ASSET, fileSize: 9_000_000 }] });
    const { result } = renderHook(() => useProfilePhotoUpload());
    await act(async () => {
      await result.current.pickAndUpload();
    });
    expect(mockToastError).toHaveBeenCalledWith(PROFILE_PHOTO_COPY.tooLarge);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockUpload).not.toHaveBeenCalled();
    expect(result.current.status).toBe("idle");
  });

  it("toasts when the picked file cannot be read", async () => {
    (global as { fetch: unknown }).fetch = jest.fn(async () => {
      throw new Error("read failed");
    });
    const { result } = renderHook(() => useProfilePhotoUpload());
    await act(async () => {
      await result.current.pickAndUpload();
    });
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockToastError).toHaveBeenCalledWith(PROFILE_PHOTO_COPY.uploadFailed);
  });

  it("ignores a second tap while an upload is in flight", async () => {
    let release: (v: unknown) => void = () => undefined;
    mockUpload.mockReturnValueOnce(new Promise((r) => (release = r)));
    const { result } = renderHook(() => useProfilePhotoUpload());
    let first: Promise<void> = Promise.resolve();
    await act(async () => {
      first = result.current.pickAndUpload();
      await Promise.resolve();
    });
    await act(async () => {
      await result.current.pickAndUpload();
    });
    expect(mockLaunch).toHaveBeenCalledTimes(1);
    await act(async () => {
      release({ ok: true, profilePhotoUrl: "ath-1/profile.jpg?v=2" });
      await first;
    });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it("removes the photo and refreshes", async () => {
    mockAthlete = { id: "ath-1", profile_photo_url: "ath-1/profile.jpg?v=1" };
    const { result } = renderHook(() => useProfilePhotoUpload());
    expect(result.current.hasPhoto).toBe(true);
    await act(async () => {
      await result.current.remove();
    });
    expect(mockRemove).toHaveBeenCalledWith({ tag: "sb" }, { athleteId: "ath-1", current: "ath-1/profile.jpg?v=1" });
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(mockToastSuccess).toHaveBeenCalledWith(PROFILE_PHOTO_COPY.removed);
  });

  it("toasts a failed removal", async () => {
    mockAthlete = { id: "ath-1", profile_photo_url: "ath-1/profile.jpg" };
    mockRemove.mockResolvedValue({ ok: false, stage: "remove", message: "x" });
    const { result } = renderHook(() => useProfilePhotoUpload());
    await act(async () => {
      await result.current.remove();
    });
    expect(mockToastError).toHaveBeenCalledWith(PROFILE_PHOTO_COPY.removeFailed);
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it("changePhoto goes straight to the library without a photo, else asks", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const { result, rerender } = renderHook(() => useProfilePhotoUpload());
    await act(async () => {
      result.current.changePhoto();
    });
    expect(alert).not.toHaveBeenCalled();
    expect(mockLaunch).toHaveBeenCalledTimes(1);

    mockAthlete = { id: "ath-1", profile_photo_url: "ath-1/profile.jpg" };
    rerender({});
    await act(async () => {
      result.current.changePhoto();
    });
    expect(alert).toHaveBeenCalledWith(PROFILE_PHOTO_COPY.sheetTitle, undefined, expect.any(Array));
    const buttons = alert.mock.calls[0][2] as { text: string; style?: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual([PROFILE_PHOTO_COPY.choose, PROFILE_PHOTO_COPY.remove, "Cancel"]);
    expect(buttons[1].style).toBe("destructive");
    await act(async () => {
      buttons[1].onPress?.();
    });
    expect(mockRemove).toHaveBeenCalled();
    alert.mockRestore();
  });

  it("does nothing without an athlete", async () => {
    mockAthlete = null;
    const { result } = renderHook(() => useProfilePhotoUpload());
    await act(async () => {
      await result.current.pickAndUpload();
      await result.current.remove();
    });
    expect(mockLaunch).not.toHaveBeenCalled();
    expect(mockRemove).not.toHaveBeenCalled();
  });
});
