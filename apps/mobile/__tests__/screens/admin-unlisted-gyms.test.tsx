/**
 * Admin > Unlisted gyms screens (jits-6mk1.7; spec 5.5, AQ-1 to AQ-13,
 * section 10 J7): the hub entry at the top; the queue (rows, empty,
 * loading, retry, Recent merges with Undo and the kept-manager prompt);
 * group detail (ticks, survivor, publish confirm with the manager switch,
 * gym_exists into the merge confirm, merge picker and confirm with the push
 * preview, rename, detach with its confirm); and the non-admin redirect on
 * both screens, before any admin RPC.
 */
import * as React from "react";
import { Alert, type AlertButton } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";

let mockIsAdmin = true;
jest.mock("@/lib/auth/hooks", () => ({
  useAuth: () => ({ isLoading: false }),
  useIsAdmin: () => mockIsAdmin,
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: { tag: "client" } }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ textTertiary: "#8D929D", textOnAccent: "#0D0F14", textPrimary: "#fff", bgPrimary: "#000" }),
  useResolvedColorScheme: () => "dark",
}));
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  return new Proxy({}, { get: (_t: Record<string, unknown>, p: string) => (p === "__esModule" ? true : () => R.createElement(RN.View, { testID: `icon-${p}` })) });
});
jest.mock("@/components/layout/app-header", () => ({
  AppHeader: ({ title }: { title: string }) => {
    const RN = require("react-native");
    return <RN.Text testID="app-header-title">{title}</RN.Text>;
  },
}));
jest.mock("@/components/layout/page-container", () => ({
  PageContainer: ({ children, ...rest }: { children: React.ReactNode }) => {
    const RN = require("react-native");
    return (
      <RN.View testID="page-container" {...rest}>
        {children}
      </RN.View>
    );
  },
}));
jest.mock("@/components/profile-setup/city-autocomplete", () => ({
  CityAutocomplete: ({ value, testID }: { value: string; testID: string }) => {
    const RN = require("react-native");
    return <RN.Text testID={testID}>{value}</RN.Text>;
  },
}));
const mockRedirect = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockLinkHrefs: string[] = [];
jest.mock("expo-router", () => ({
  Redirect: (p: { href: string }) => {
    mockRedirect(p.href);
    return null;
  },
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => {
    mockLinkHrefs.push(href);
    return children;
  },
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useLocalSearchParams: () => ({ gymId: "u1" }),
  useFocusEffect: (cb: () => void) => {
    const R = require("react");
    R.useEffect(cb, [cb]);
  },
}));
const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock("@/components/ui/toast", () => ({
  get toast() {
    return mockToast;
  },
}));
const mockApi = {
  list: jest.fn(),
  merges: jest.fn(),
  undo: jest.fn(),
  get: jest.fn(),
  publish: jest.fn(),
  merge: jest.fn(),
  rename: jest.fn(),
  detach: jest.fn(),
  search: jest.fn(),
};
jest.mock("@jits/shared/api/gyms", () => ({
  ADMIN_GYM_ERROR_MESSAGE: "Couldn't save. Try again.",
  GYM_HINTS: { gym_name_invalid: { code: "GYM_NAME_INVALID", message: "Enter a gym name (2 to 80 characters, no links)." } },
  adminListUnlistedGymGroups: (...a: unknown[]) => mockApi.list(...a),
  adminListGymMerges: (...a: unknown[]) => mockApi.merges(...a),
  adminUndoGymMerge: (...a: unknown[]) => mockApi.undo(...a),
  adminGetUnlistedGymGroup: (...a: unknown[]) => mockApi.get(...a),
  adminPublishGym: (...a: unknown[]) => mockApi.publish(...a),
  adminMergeGyms: (...a: unknown[]) => mockApi.merge(...a),
  adminRenameUnlistedGym: (...a: unknown[]) => mockApi.rename(...a),
  adminDetachAthlete: (...a: unknown[]) => mockApi.detach(...a),
  searchGyms: (...a: unknown[]) => mockApi.search(...a),
}));
const mockRemove = jest.fn();
jest.mock("@jits/shared/api/mutations", () => ({ removeGymManager: (...a: unknown[]) => mockRemove(...a) }));

import AdminScreen from "@/app/(app)/settings/admin";
import QueueScreen from "@/app/(app)/settings/admin/unlisted-gyms";
import GroupScreen from "@/app/(app)/settings/admin/unlisted-gyms/[gymId]";

const JO = { id: "p1", display_name: "Jordan Lee" };
const SAM = { id: "a1", display_name: "Sam Okafor", status: "active" };
const DEV = { id: "a2", display_name: "Dev Patel", status: "active" };
const entry = (id: string, name: string, athletes: number, extra: Record<string, unknown> = {}) => ({
  gym_id: id,
  name,
  city_label: "Toronto, ON, Canada",
  instagram_handle: null,
  athlete_count: athletes,
  waiting_days: 4,
  created_at: null,
  staff_claim: null,
  ...extra,
});
const LIKELY = { gym_id: "l1", name: "Ronin Grappling Academy", city_label: "Toronto, ON, Canada", similarity: 0.6, same_city: true };
const QUEUE_GROUP = {
  group_id: "u1",
  entries: [entry("u1", "Ronin BJJ", 4), entry("u2", "ronin bjj etobicoke", 1)],
  athlete_count: 5,
  entry_count: 2,
  waiting_days: 4,
  has_staff_claim: true,
  city_label: "Toronto, ON, Canada",
  likely_match: LIKELY,
};
const DETAIL = {
  ...QUEUE_GROUP,
  entries: [
    entry("u1", "ronin bjj", 4, { staff_claim: JO, athletes: [SAM, { ...JO, status: "active" }] }),
    entry("u2", "ronin bjj etobicoke", 1, { athletes: [DEV], city_label: "Etobicoke, ON, Canada" }),
  ],
};
const MERGE = {
  merge_log_id: 7,
  merged_gym_id: "u9",
  merged_gym_name: "lotus club",
  merged_city_label: null,
  target_gym_id: "l2",
  target_gym_name: "Lotus Club Ottawa",
  via: "merge",
  athlete_count: 1,
  actor_athlete_id: null,
  actor_display_name: null,
  created_at: null,
  undone_at: null,
  can_undo: true,
};

let alertSpy: jest.SpyInstance;
const lastAlert = () => alertSpy.mock.calls[alertSpy.mock.calls.length - 1] as [string, string | undefined, AlertButton[]];
const press = (label: string) => act(async () => lastAlert()[2].find((b) => b.text === label)?.onPress?.());

async function settle() {
  await act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLinkHrefs.length = 0;
  mockIsAdmin = true;
  alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  mockApi.list.mockResolvedValue({ ok: true, data: [QUEUE_GROUP] });
  mockApi.merges.mockResolvedValue({ ok: true, data: [MERGE] });
  mockApi.undo.mockResolvedValue({
    ok: true,
    data: { merge_log_id: 7, gym_id: "u9", target_gym_id: "l2", status: "unlisted", athletes_moved_back: 1, cleared_staff_claim_athlete_id: null, claimant_manager_kept: false },
  });
  mockApi.get.mockResolvedValue({ ok: true, data: DETAIL });
  mockApi.publish.mockResolvedValue({ ok: true, data: { gym_id: "u1", manager_granted: true } });
  mockApi.merge.mockResolvedValue({ ok: true, data: { target_gym_id: "l1" } });
  mockApi.rename.mockResolvedValue({ ok: true, data: { gym_id: "u1" } });
  mockApi.detach.mockResolvedValue({ ok: true, data: { athlete_id: "a1", gym_id: "u1", already_detached: false } });
  mockApi.search.mockResolvedValue({
    ok: true,
    data: [{ id: "l1", name: "Ronin Grappling Academy", city: "Toronto", region: "ON", is_listed: true }],
  });
});
afterEach(() => alertSpy.mockRestore());

describe("hub", () => {
  it("UNLISTED GYMS is the top entry (AQ-1)", () => {
    const r = render(<AdminScreen />);
    expect(r.getByText("UNLISTED GYMS")).toBeTruthy();
    expect(mockLinkHrefs[0]).toBe("/settings/admin/unlisted-gyms");
  });
});

describe("queue", () => {
  it("redirects a non-admin without calling the admin RPCs", async () => {
    mockIsAdmin = false;
    render(<QueueScreen />);
    await settle();
    expect(mockRedirect).toHaveBeenCalledWith("/");
    expect(mockApi.list).not.toHaveBeenCalled();
  });

  it("redirects when the server refuses the caller as not an admin", async () => {
    mockApi.list.mockResolvedValue({ ok: false, error: { code: "ADMIN_GYM_ACTION_FAILED", hint: "not_admin" } });
    render(<QueueScreen />);
    await settle();
    expect(mockRedirect).toHaveBeenCalledWith("/");
  });

  it("shows the summary, intro and a group row (AQ-2 to AQ-5) that opens the group", async () => {
    const r = render(<QueueScreen />);
    await settle();
    expect(r.getByText("1 group · 5 athletes")).toBeTruthy();
    expect(r.getByText(/Gyms athletes typed at signup\./)).toBeTruthy();
    expect(r.getByText("Ronin BJJ")).toBeTruthy();
    expect(r.getByText("Toronto, ON · 5 athletes · 2 entries · waiting 4 days")).toBeTruthy();
    expect(r.getByText("Likely match: Ronin Grappling Academy")).toBeTruthy();
    expect(r.getByText("OWNER OR COACH")).toBeTruthy();
    fireEvent.press(r.getByTestId("unlisted-group-u1"));
    expect(mockPush).toHaveBeenCalledWith("/settings/admin/unlisted-gyms/u1");
  });

  it("shows the empty state (AQ-6) and hides Recent merges when there are none", async () => {
    mockApi.list.mockResolvedValue({ ok: true, data: [] });
    mockApi.merges.mockResolvedValue({ ok: true, data: [] });
    const r = render(<QueueScreen />);
    await settle();
    expect(r.getByTestId("unlisted-empty")).toHaveTextContent("No unlisted gyms waiting.");
    expect(r.queryByText("Recent merges")).toBeNull();
  });

  it("shows a spinner while loading and Retry after a failed read", async () => {
    let resolve: (v: unknown) => void = () => {};
    mockApi.list.mockReturnValueOnce(new Promise((x) => (resolve = x)));
    const r = render(<QueueScreen />);
    expect(r.getByTestId("unlisted-loading")).toBeTruthy();
    await act(async () => resolve({ ok: false, error: { code: "UNKNOWN" } }));
    await settle();
    fireEvent.press(r.getByTestId("unlisted-retry"));
    await settle();
    expect(mockApi.list).toHaveBeenCalledTimes(2);
  });

  it("Undo confirms first (AQ-11), then undoes and toasts", async () => {
    const r = render(<QueueScreen />);
    await settle();
    expect(r.getByText("lotus club into Lotus Club Ottawa")).toBeTruthy();
    fireEvent.press(r.getByTestId("gym-merge-undo-7"));
    expect(lastAlert()[0]).toBe("Undo this merge?");
    expect(mockApi.undo).not.toHaveBeenCalled();
    await press("Undo");
    await settle();
    expect(mockApi.undo).toHaveBeenCalledWith({ tag: "client" }, 7);
    expect(mockToast.success).toHaveBeenCalledWith("Merge undone");
    expect(alertSpy).toHaveBeenCalledTimes(1);
  });

  it("after an undo that kept the claimant's manager grant, offers to remove it", async () => {
    mockApi.undo.mockResolvedValue({
      ok: true,
      data: { merge_log_id: 7, gym_id: "u9", target_gym_id: "l2", status: "unlisted", athletes_moved_back: 1, cleared_staff_claim_athlete_id: "p1", claimant_manager_kept: true },
    });
    mockApi.get.mockResolvedValue({ ok: true, data: { ...DETAIL, entries: [{ ...DETAIL.entries[0], athletes: [{ id: "p1", display_name: "Jordan Lee", status: "active" }] }] } });
    mockRemove.mockResolvedValue({ ok: true, data: undefined });
    const r = render(<QueueScreen />);
    await settle();
    fireEvent.press(r.getByTestId("gym-merge-undo-7"));
    await press("Undo");
    await settle();
    expect(lastAlert()[0]).toBe("Remove Jordan Lee as manager?");
    await press("Remove");
    await settle();
    expect(mockRemove).toHaveBeenCalledWith({ tag: "client" }, { gymId: "l2", athleteId: "p1" });
    expect(mockToast.success).toHaveBeenCalledWith("Removed Jordan Lee as manager");
  });

  it("a failed manager removal toasts AQ-12", async () => {
    mockApi.undo.mockResolvedValue({
      ok: true,
      data: { merge_log_id: 7, gym_id: "u9", target_gym_id: "l2", status: "unlisted", athletes_moved_back: 1, cleared_staff_claim_athlete_id: "p1", claimant_manager_kept: true },
    });
    mockApi.get.mockResolvedValue({ ok: true, data: { ...DETAIL, entries: [{ ...DETAIL.entries[0], athletes: [{ id: "p1", display_name: "Jordan Lee", status: "active" }] }] } });
    mockRemove.mockResolvedValue({ ok: false, error: { code: "UNKNOWN" } });
    const r = render(<QueueScreen />);
    await settle();
    fireEvent.press(r.getByTestId("gym-merge-undo-7"));
    await press("Undo");
    await settle();
    expect(lastAlert()[1]).toBe("Jordan Lee is back on the unlisted entry but is still a manager of Lotus Club Ottawa.");
    await press("Remove");
    await settle();
    expect(mockToast.error).toHaveBeenCalledWith("Couldn't save. Try again.");
    expect(mockToast.success).not.toHaveBeenCalledWith("Removed Jordan Lee as manager");
  });

  it("a re-read keeps the list on screen (spinner on the first load only)", async () => {
    const r = render(<QueueScreen />);
    await settle();
    let resolve: (v: unknown) => void = () => {};
    mockApi.list.mockReturnValueOnce(new Promise((x) => (resolve = x)));
    fireEvent.press(r.getByTestId("unlisted-refresh"));
    expect(r.queryByTestId("unlisted-loading")).toBeNull();
    expect(r.getByTestId("unlisted-group-u1")).toBeTruthy();
    await act(async () => resolve({ ok: true, data: [QUEUE_GROUP] }));
    await settle();
  });

  it("a merge already undone shows UNDONE and no Undo", async () => {
    mockApi.merges.mockResolvedValue({ ok: true, data: [{ ...MERGE, can_undo: false, undone_at: "2026-12-10T00:00:00Z" }] });
    const r = render(<QueueScreen />);
    await settle();
    expect(r.queryByTestId("gym-merge-undo-7")).toBeNull();
    expect(r.getByText("UNDONE")).toBeTruthy();
  });
});

describe("group detail", () => {
  async function open() {
    const r = render(<GroupScreen />);
    await settle();
    return r;
  }

  it("redirects a non-admin without reading the group", async () => {
    mockIsAdmin = false;
    render(<GroupScreen />);
    await settle();
    expect(mockRedirect).toHaveBeenCalledWith("/");
    expect(mockApi.get).not.toHaveBeenCalled();
  });

  it("shows ticked entries, athletes, the claimant, the prefilled form and the likely match", async () => {
    const r = await open();
    expect(mockApi.get).toHaveBeenCalledWith({ tag: "client" }, "u1");
    expect(r.getByTestId("unlisted-entry-tick-u1").props.accessibilityState).toMatchObject({ checked: true });
    expect(r.getByTestId("unlisted-entry-tick-u2").props.accessibilityState).toMatchObject({ checked: true });
    expect(r.getByText("Toronto, ON · 4 athletes · waiting 4 days")).toBeTruthy();
    expect(r.getByText("Owner or coach: Jordan Lee")).toBeTruthy();
    expect(r.getByText("Sam Okafor")).toBeTruthy();
    expect(r.getByTestId("unlisted-form-name").props.value).toBe("Ronin BJJ");
    expect(r.getByTestId("unlisted-form-city")).toHaveTextContent("Toronto, ON, Canada");
    expect(r.getByTestId("unlisted-group-likely")).toBeTruthy();
    // The busiest ticked entry is the survivor by default.
    expect(r.getByTestId("unlisted-entry-keep-u1").props.accessibilityState).toMatchObject({ checked: true });
  });

  it("publish confirm (AQ-9) with the manager switch sends the atomic grant and goes back", async () => {
    const r = await open();
    fireEvent.press(r.getByTestId("unlisted-publish"));
    expect(r.getByText("Publish Ronin BJJ?")).toBeTruthy();
    expect(r.getByText("Everyone can pick it. 1 other entry merges into it. 5 athletes get a push.")).toBeTruthy();
    expect(r.getByText("Make Jordan Lee a manager")).toBeTruthy();
    expect(r.getByTestId("unlisted-publish-manager").props.value).toBe(true);
    fireEvent.press(r.getByTestId("unlisted-publish-confirm"));
    await settle();
    expect(mockApi.publish).toHaveBeenCalledWith(
      { tag: "client" },
      { gymId: "u1", name: "Ronin BJJ", cityLabel: "Toronto, ON, Canada", instagram: null, mergeEntryIds: ["u2"], grantManager: true },
    );
    expect(mockToast.success).toHaveBeenCalledWith("Published Ronin BJJ");
    expect(mockBack).toHaveBeenCalled();
  });

  it("an unticked entry is left out, the switch can be turned off, and Keep this entry moves the survivor", async () => {
    const r = await open();
    fireEvent.press(r.getByTestId("unlisted-entry-keep-u2"));
    fireEvent.press(r.getByTestId("unlisted-publish"));
    expect(r.getByText("Make Jordan Lee a manager")).toBeTruthy();
    fireEvent(r.getByTestId("unlisted-publish-manager"), "valueChange", false);
    fireEvent.press(r.getByTestId("unlisted-publish-confirm"));
    await settle();
    expect(mockApi.publish.mock.calls[0][1]).toMatchObject({ gymId: "u2", mergeEntryIds: ["u1"], grantManager: false });

    mockApi.publish.mockClear();
    const r2 = await open();
    fireEvent.press(r2.getByTestId("unlisted-entry-tick-u2"));
    fireEvent.press(r2.getByTestId("unlisted-publish"));
    expect(r2.getByText("Everyone can pick it. 4 athletes get a push.")).toBeTruthy();
    fireEvent.press(r2.getByTestId("unlisted-publish-confirm"));
    await settle();
    expect(mockApi.publish.mock.calls[0][1]).toMatchObject({ gymId: "u1", mergeEntryIds: [] });
  });

  it("a publish refused with gym_exists opens the merge confirm on that listed gym", async () => {
    mockApi.publish.mockResolvedValue({ ok: false, error: { code: "GYM_EXISTS", hint: "gym_exists", existingGymId: "l9" } });
    const r = await open();
    fireEvent.press(r.getByTestId("unlisted-publish"));
    fireEvent.press(r.getByTestId("unlisted-publish-confirm"));
    await settle();
    expect(mockBack).not.toHaveBeenCalled();
    expect(r.getByText("Ronin BJJ is already listed in this city.")).toBeTruthy();
    expect(r.getByText("Merge into Ronin BJJ?")).toBeTruthy();
    fireEvent.press(r.getByTestId("unlisted-merge-confirm"));
    await settle();
    expect(mockApi.merge).toHaveBeenCalledWith({ tag: "client" }, { entryIds: ["u1", "u2"], targetGymId: "l9" });
  });

  it("merge: search listed gyms, pick, confirm with the push preview (AQ-10)", async () => {
    jest.useFakeTimers();
    const r = await open();
    fireEvent.press(r.getByTestId("unlisted-merge"));
    expect(r.getByTestId("unlisted-merge-search").props.value).toBe("Ronin Grappling Academy");
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await settle();
    jest.useRealTimers();
    expect(mockApi.search).toHaveBeenCalledWith({ tag: "client" }, expect.objectContaining({ listedOnly: true }));
    expect(r.getByText("Ronin Grappling Academy (Toronto, ON)")).toBeTruthy();
    expect(r.getByText("LISTED")).toBeTruthy();
    fireEvent.press(r.getByTestId("unlisted-merge-option-l1"));
    expect(r.getByText("Merge into Ronin Grappling Academy?")).toBeTruthy();
    expect(
      r.getByText("Move 5 athletes to Ronin Grappling Academy. The 2 entries become redirects. Athletes get a push. You can undo this."),
    ).toBeTruthy();
    expect(r.getByTestId("unlisted-merge-push-preview")).toHaveTextContent("We linked you to Ronin Grappling Academy.");
    fireEvent.press(r.getByTestId("unlisted-merge-confirm"));
    await settle();
    expect(mockApi.merge).toHaveBeenCalledWith({ tag: "client" }, { entryIds: ["u1", "u2"], targetGymId: "l1" });
    expect(mockToast.success).toHaveBeenCalledWith("Merged into Ronin Grappling Academy");
    expect(mockBack).toHaveBeenCalled();
  });

  it("offers Make Alice a manager when she claimed one ticked entry and moved to another", async () => {
    const ALICE = { id: "al", display_name: "Alice" };
    mockApi.get.mockResolvedValue({
      ok: true,
      data: {
        ...DETAIL,
        entries: [
          entry("u1", "ronin bjj", 4, { athletes: [SAM, { ...ALICE, status: "active" }] }),
          entry("u2", "ronin bjj etobicoke", 1, { staff_claim: ALICE, athletes: [DEV], city_label: "Etobicoke, ON, Canada" }),
        ],
      },
    });
    const r = await open();
    fireEvent.press(r.getByTestId("unlisted-publish"));
    expect(r.getByText("Make Alice a manager")).toBeTruthy();
    fireEvent.press(r.getByTestId("unlisted-publish-confirm"));
    await settle();
    expect(mockApi.publish.mock.calls[0][1]).toMatchObject({ gymId: "u1", grantManager: true });
  });

  it("Cancel on the merge pane returns to the form without writing", async () => {
    const r = await open();
    fireEvent.press(r.getByTestId("unlisted-merge"));
    fireEvent.press(r.getByTestId("unlisted-merge-back"));
    expect(r.getByTestId("unlisted-publish")).toBeTruthy();
    expect(mockApi.merge).not.toHaveBeenCalled();
  });

  it("rename only renames each ticked entry and stays on the group", async () => {
    const r = await open();
    fireEvent.changeText(r.getByTestId("unlisted-form-name"), "Ronin Jiu Jitsu");
    fireEvent.press(r.getByTestId("unlisted-rename"));
    await settle();
    expect(mockApi.rename.mock.calls.map((c) => c[1].gymId)).toEqual(["u1", "u2"]);
    expect(mockApi.rename.mock.calls[0][1]).toMatchObject({ name: "Ronin Jiu Jitsu", cityLabel: "Toronto, ON, Canada" });
    expect(mockToast.success).toHaveBeenCalledWith("Renamed");
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("an invalid name disables publish and rename", async () => {
    const r = await open();
    fireEvent.changeText(r.getByTestId("unlisted-form-name"), "x");
    expect(r.getByText("Enter a gym name (2 to 80 characters, no links).")).toBeTruthy();
    fireEvent.press(r.getByTestId("unlisted-publish"));
    fireEvent.press(r.getByTestId("unlisted-rename"));
    await settle();
    expect(r.queryByTestId("unlisted-publish-pane")).toBeNull();
    expect(mockApi.rename).not.toHaveBeenCalled();
  });

  it("Detach confirms (AQ-13), then detaches, toasts and re-reads", async () => {
    const r = await open();
    fireEvent.press(r.getByTestId("unlisted-detach-a2"));
    expect(lastAlert()[0]).toBe("Detach Dev Patel?");
    expect(lastAlert()[1]).toBe("Dev Patel becomes a free agent and gets a push asking them to pick their gym again.");
    expect(mockApi.detach).not.toHaveBeenCalled();
    await press("Detach");
    await settle();
    expect(mockApi.detach).toHaveBeenCalledWith({ tag: "client" }, { gymId: "u2", athleteId: "a2" });
    expect(mockToast.success).toHaveBeenCalledWith("Detached Dev Patel");
    expect(mockApi.get).toHaveBeenCalledTimes(2);
  });

  it("a failed group read offers Retry", async () => {
    mockApi.get.mockResolvedValueOnce({ ok: false, error: { code: "ADMIN_GYM_ACTION_FAILED", hint: "invalid_arguments" } });
    const r = await open();
    fireEvent.press(r.getByTestId("unlisted-group-retry"));
    await settle();
    expect(r.getByTestId("unlisted-publish")).toBeTruthy();
  });

  it("a group handled elsewhere (gym_not_unlisted) toasts and goes back to the queue", async () => {
    mockApi.get.mockResolvedValueOnce({ ok: false, error: { code: "ADMIN_GYM_ACTION_FAILED", hint: "gym_not_unlisted" } });
    const r = await open();
    expect(mockToast.info).toHaveBeenCalledWith("This group was already handled.");
    expect(mockBack).toHaveBeenCalled();
    expect(r.queryByTestId("unlisted-group-failed")).toBeNull();
  });

  it("a failed re-read after a detach shows the failed plate with Retry above the group", async () => {
    const r = await open();
    mockApi.get.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN" } });
    fireEvent.press(r.getByTestId("unlisted-detach-a2"));
    await press("Detach");
    await settle();
    expect(r.getByTestId("unlisted-group-failed")).toBeTruthy();
    expect(r.getByTestId("unlisted-publish")).toBeTruthy();
    fireEvent.press(r.getByTestId("unlisted-group-retry"));
    await settle();
    expect(r.queryByTestId("unlisted-group-failed")).toBeNull();
  });

  it("a re-read that finds the group handled after a detach goes back", async () => {
    const r = await open();
    mockApi.get.mockResolvedValueOnce({ ok: false, error: { code: "ADMIN_GYM_ACTION_FAILED", hint: "gym_not_found" } });
    fireEvent.press(r.getByTestId("unlisted-detach-a2"));
    await press("Detach");
    await settle();
    expect(mockBack).toHaveBeenCalled();
    expect(r.queryByTestId("unlisted-publish")).toBeNull();
  });

  it("gym_exists searches the typed name and switches to the listed gym's stored name", async () => {
    mockApi.publish.mockResolvedValue({ ok: false, error: { code: "GYM_EXISTS", hint: "gym_exists", existingGymId: "l9" } });
    mockApi.search.mockResolvedValue({ ok: true, data: [{ id: "l9", name: "Ronin BJJ Toronto", city: "Toronto", region: "ON", is_listed: true }] });
    jest.useFakeTimers();
    const r = await open();
    fireEvent.press(r.getByTestId("unlisted-publish"));
    fireEvent.press(r.getByTestId("unlisted-publish-confirm"));
    await settle();
    expect(r.getByTestId("unlisted-merge-search").props.value).toBe("Ronin BJJ");
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await settle();
    jest.useRealTimers();
    expect(mockApi.search.mock.calls[0][1]).toMatchObject({ query: "Ronin BJJ", listedOnly: true });
    expect(r.getByTestId("unlisted-merge-exists")).toHaveTextContent("Ronin BJJ Toronto is already listed in this city.");
    expect(r.getByText("Merge into Ronin BJJ Toronto?")).toBeTruthy();
    expect(r.getByTestId("unlisted-merge-push-preview")).toHaveTextContent("We linked you to Ronin BJJ Toronto.");
    fireEvent.press(r.getByTestId("unlisted-merge-confirm"));
    await settle();
    expect(mockApi.merge).toHaveBeenCalledWith({ tag: "client" }, { entryIds: ["u1", "u2"], targetGymId: "l9" });
    expect(mockToast.success).toHaveBeenCalledWith("Merged into Ronin BJJ Toronto");
  });

  it("a failed listed-gym search says so and Retry searches again", async () => {
    mockApi.search.mockResolvedValueOnce({ ok: false, error: { code: "UNKNOWN" } });
    jest.useFakeTimers();
    const r = await open();
    fireEvent.press(r.getByTestId("unlisted-merge"));
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await settle();
    expect(r.getByTestId("unlisted-merge-search-failed")).toHaveTextContent(/^Couldn't search gyms\./);
    fireEvent.press(r.getByTestId("unlisted-merge-search-retry"));
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    await settle();
    jest.useRealTimers();
    expect(mockApi.search).toHaveBeenCalledTimes(2);
    expect(r.getByTestId("unlisted-merge-option-l1")).toBeTruthy();
  });

  it("the scroll view lifts the form above the keyboard", async () => {
    const r = await open();
    const sv = r.getByTestId("page-container");
    expect(sv.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(sv.props.keyboardShouldPersistTaps).toBe("handled");
  });

  it("Keep this entry is a round radio mark, and ticks lock while a write is in flight", async () => {
    let resolve: (v: unknown) => void = () => {};
    mockApi.detach.mockReturnValueOnce(new Promise((x) => (resolve = x)));
    const r = await open();
    expect(r.getByTestId("unlisted-keep-radio-on")).toBeTruthy();
    fireEvent.press(r.getByTestId("unlisted-detach-a2"));
    await press("Detach");
    expect(r.getByTestId("unlisted-entry-tick-u1").props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(r.getByTestId("unlisted-entry-tick-u1"));
    expect(r.getByTestId("unlisted-entry-tick-u1").props.accessibilityState).toMatchObject({ checked: true });
    await act(async () => resolve({ ok: true, data: { athlete_id: "a2", gym_id: "u2", already_detached: false } }));
    await settle();
    expect(r.getByTestId("unlisted-entry-tick-u1").props.accessibilityState).toMatchObject({ disabled: false });
  });
});
