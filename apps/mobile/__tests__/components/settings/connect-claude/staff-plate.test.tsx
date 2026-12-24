/**
 * The Settings "Staff" row (jr_be spec 027): there only when the server says
 * staff, and everyone else's Settings is as it was.
 *
 * Source: components/settings/connect-claude/staff-plate.tsx,
 * app/(app)/settings/index.tsx
 */
import * as React from "react";
import { act, render } from "@testing-library/react-native";

const mockRpc = jest.fn();
jest.mock("@/lib/supabase/client", () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));
let mockUser: { id?: string; email: string } | null = { id: "user-1", email: "a@b.c" };
let mockAdmin = false;
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ user: mockUser, athlete: { platform_role: null }, signOut: jest.fn() }),
  useIsAdmin: () => mockAdmin,
  useRequireAthlete: () => ({ athlete: { practice_match_offered_at: null } }),
}));
const mockFocus: (() => void)[] = [];
jest.mock("expo-router", () => {
  const R = require("react");
  return {
    useFocusEffect: (effect: () => void) => {
      R.useEffect(() => {
        mockFocus.push(effect);
        effect();
      }, [effect]);
    },
    useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
    Link: ({ href, children }: { href: string; children: React.ReactElement }) => {
      const RN = require("react-native");
      return R.createElement(RN.View, { testID: `link-${href}` }, children);
    },
  };
});
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  const stub = () => R.createElement(RN.View);
  return new Proxy({}, { get: (_t, p) => (p === "__esModule" ? true : stub) });
});
jest.mock("@/components/layout/app-header", () => ({ AppHeader: () => null }));
jest.mock("@/components/layout/page-container", () => ({
  PageContainer: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/lib/error-tracking/sentry", () => ({ isSentryEnabled: () => false, showFeedback: jest.fn() }));
jest.mock("@/lib/video/sign-out-guard", () => ({
  SIGN_OUT_UPLOAD_TITLE: "Upload in progress",
  pendingUploadSignOutMessage: async () => null,
}));

import SettingsScreen from "@/app/(app)/settings/index";

const STAFF = { data: { staff: true, blocker: null, computers: [] }, error: null };

async function open() {
  const screen = render(<SettingsScreen />);
  await act(async () => {});
  return screen;
}

beforeEach(() => {
  mockRpc.mockReset();
  mockFocus.length = 0;
  mockUser = { id: "user-1", email: "a@b.c" };
  mockAdmin = false;
});

it("staff get the Staff plate with Connect Claude, app admin or not", async () => {
  mockRpc.mockResolvedValue(STAFF);
  const s = await open();
  expect(s.getByText("Staff")).toBeTruthy();
  expect(s.getByText("Connect Claude")).toBeTruthy();
  expect(s.getByTestId("link-/settings/connect-claude")).toBeTruthy();
  expect(s.getByLabelText("Connect Claude")).toBeTruthy();
  expect(s.queryByText("ADMIN")).toBeNull();
});

it("staff with a blocker still get the row", async () => {
  mockRpc.mockResolvedValue({ data: { staff: true, blocker: "linking_off", computers: [] }, error: null });
  expect((await open()).getByText("Connect Claude")).toBeTruthy();
});

it.each([
  ["not staff", () => mockRpc.mockResolvedValue({ data: { staff: false }, error: null })],
  ["no function on the server", () => mockRpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } })],
  ["no function (42883)", () => mockRpc.mockResolvedValue({ data: null, error: { code: "42883" } })],
  ["offline", () => mockRpc.mockResolvedValue({ data: null, error: { code: "" } })],
  ["a server error", () => mockRpc.mockResolvedValue({ data: null, error: { code: "42501" } })],
  ["junk", () => mockRpc.mockResolvedValue({ data: "yes", error: null })],
  ["a thrown call", () => mockRpc.mockRejectedValue(new Error("boom"))],
  ["a call that never answers", () => mockRpc.mockReturnValue(new Promise(() => {}))],
])("%s: no Staff plate, and the rest of Settings is there, even for an app admin", async (_case, arrange) => {
  mockAdmin = true;
  arrange();
  const s = await open();
  expect(s.queryByText("Staff")).toBeNull();
  expect(s.queryByText(/Claude/)).toBeNull();
  expect(s.queryByTestId("settings-staff")).toBeNull();
  expect(s.getByText("SIGN OUT")).toBeTruthy();
  expect(s.getByText("ADMIN")).toBeTruthy();
});

it("reads the status again on focus, and hides the row once it fails or is withdrawn", async () => {
  mockRpc.mockResolvedValue(STAFF);
  const s = await open();
  expect(s.getByText("Connect Claude")).toBeTruthy();
  mockRpc.mockResolvedValue({ data: null, error: { code: "" } });
  await act(async () => mockFocus.at(-1)!());
  expect(s.queryByText("Connect Claude")).toBeNull();
  mockRpc.mockResolvedValue(STAFF);
  await act(async () => mockFocus.at(-1)!());
  expect(s.getByText("Connect Claude")).toBeTruthy();
  mockRpc.mockResolvedValue({ data: { staff: false }, error: null });
  await act(async () => mockFocus.at(-1)!());
  expect(s.queryByText("Connect Claude")).toBeNull();
});

it("one user's answer is not shown to the next", async () => {
  mockRpc.mockResolvedValue(STAFF);
  const s = await open();
  mockRpc.mockReturnValue(new Promise(() => {}));
  mockUser = { id: "user-2", email: "c@d.e" };
  s.rerender(<SettingsScreen />);
  await act(async () => {});
  expect(s.queryByText("Connect Claude")).toBeNull();
});

it("asks nothing without a signed-in user id", async () => {
  mockUser = null;
  await open();
  expect(mockRpc).not.toHaveBeenCalled();
});
