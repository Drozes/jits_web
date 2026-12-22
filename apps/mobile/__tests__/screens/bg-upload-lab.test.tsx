/**
 * Staff-only background upload lab (bead jits-oibe.4): the route redirects
 * non-staff before anything of the lab mounts, the Settings entry row is
 * drawn for staff only, and a build without the native module shows
 * "Not available on this build" and touches nothing.
 */
import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";

let mockIsAdmin = true;
let mockIsLoading = false;
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ isLoading: mockIsLoading, athlete: { id: "a-1" }, user: { email: "a@b.c" }, signOut: jest.fn() }),
  useIsAdmin: () => mockIsAdmin,
  useRequireAthlete: () => ({ athlete: { id: "a-1", practice_match_offered_at: null } }),
}));
jest.mock("@/components/layout/app-header", () => ({ AppHeader: () => null }));
jest.mock("@/components/layout/page-container", () => ({
  PageContainer: ({ children }: { children: React.ReactNode }) => {
    const RN = require("react-native");
    return <RN.View>{children}</RN.View>;
  },
}));
const mockRedirect = jest.fn();
jest.mock("expo-router", () => {
  const R = require("react");
  return {
    Redirect: (p: { href: string }) => {
      mockRedirect(p.href);
      return null;
    },
    useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
    Link: ({ href, children }: { href: string; children: React.ReactElement }) =>
      R.cloneElement(children, { testID: `link-${href}` }),
  };
});
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  const stub = () => R.createElement(RN.View);
  return new Proxy({}, { get: (_t, p) => (p === "__esModule" ? true : stub) });
});
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/lib/error-tracking/sentry", () => ({ isSentryEnabled: () => false, showFeedback: jest.fn() }));

// No native module: what Android and binaries without the module see.
jest.mock("expo-modules-core", () => ({
  ...jest.requireActual("expo-modules-core"),
  requireOptionalNativeModule: jest.fn(() => null),
}));
jest.mock("expo-file-system", () => require("../support/memory-file-system").memoryFileSystem());
jest.mock("@/modules/backup-exclusion", () => ({ excludeFromBackup: jest.fn() }));
jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
  UIImagePickerPreferredAssetRepresentationMode: { Current: "current" },
  VideoExportPreset: { Passthrough: 0 },
}));
const mockAppendLabLog = jest.fn();
jest.mock("@/lib/video/bg-upload-lab/lab-log", () => ({
  ...jest.requireActual("@/lib/video/bg-upload-lab/lab-log"),
  appendLabLog: (...args: unknown[]) => mockAppendLabLog(...args),
  readLabLog: () => [],
}));
jest.mock("@/lib/video/bg-upload-lab/lab-storage", () => ({
  ...jest.requireActual("@/lib/video/bg-upload-lab/lab-storage"),
  loadLabAttempts: () => [],
}));

import BgUploadLabRoute from "@/app/(app)/settings/bg-upload-lab";
import SettingsScreen from "@/app/(app)/settings/index";
import { FileSection } from "@/components/settings/bg-upload-lab/lab-sections";
import type { BgUploadLab } from "@/lib/video/bg-upload-lab/use-bg-upload-lab";

beforeEach(() => {
  jest.clearAllMocks();
  mockIsAdmin = true;
  mockIsLoading = false;
});

describe("bg upload lab route gate", () => {
  it("redirects a non-staff athlete home and mounts nothing of the lab", () => {
    mockIsAdmin = false;
    const r = render(<BgUploadLabRoute />);
    expect(mockRedirect).toHaveBeenCalledWith("/");
    expect(r.queryByTestId("lab-unavailable")).toBeNull();
    expect(r.queryByTestId("lab-file")).toBeNull();
    expect(mockAppendLabLog).not.toHaveBeenCalled();
  });

  it("renders nothing while auth is still loading", () => {
    mockIsLoading = true;
    mockIsAdmin = false;
    const r = render(<BgUploadLabRoute />);
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(r.toJSON()).toBeNull();
  });

  it("shows staff 'Not available on this build' without the native module, and does nothing", () => {
    const r = render(<BgUploadLabRoute />);
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(r.getByTestId("lab-unavailable")).toBeTruthy();
    expect(r.getByText("Not available on this build")).toBeTruthy();
    expect(r.queryByTestId("lab-start")).toBeNull();
    expect(mockAppendLabLog).not.toHaveBeenCalled();
  });
});

describe("Settings entry row", () => {
  it("is drawn for staff, linking to the lab", () => {
    const s = render(<SettingsScreen />);
    expect(s.getByText("BG UPLOAD LAB")).toBeTruthy();
    expect(s.getByTestId("link-/settings/bg-upload-lab")).toBeTruthy();
  });

  it("is not drawn for anyone else", () => {
    mockIsAdmin = false;
    const s = render(<SettingsScreen />);
    expect(s.queryByText("BG UPLOAD LAB")).toBeNull();
    expect(s.queryByTestId("link-/settings/bg-upload-lab")).toBeNull();
  });
});

describe("file section", () => {
  it("offers Delete local test files, wired to the hook, and disables it while busy", () => {
    const deleteLocalFiles = jest.fn().mockResolvedValue(undefined);
    const lab = { file: null, generating: null, busy: null, deleteLocalFiles } as unknown as BgUploadLab;
    const r = render(<FileSection lab={lab} />);
    fireEvent.press(r.getByTestId("lab-delete-files"));
    expect(deleteLocalFiles).toHaveBeenCalledTimes(1);
    r.rerender(<FileSection lab={{ ...lab, busy: "start" } as BgUploadLab} />);
    fireEvent.press(r.getByTestId("lab-delete-files"));
    expect(deleteLocalFiles).toHaveBeenCalledTimes(1);
  });
});
