/**
 * The status read behind Connect Claude: answers that arrive out of order, and
 * a read asked for after a change.
 *
 * Source: lib/staff/use-staff-link-status.ts
 */
import { act, renderHook } from "@testing-library/react-native";

const mockRpc = jest.fn();
jest.mock("@/lib/supabase/client", () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));

let mockUser: { id: string } | null = { id: "user-1" };
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("expo-router", () => ({
  useFocusEffect: (effect: () => void) => require("react").useEffect(() => effect(), [effect]),
}));

import { useStaffLinkStatus } from "@/lib/staff/use-staff-link-status";

type Answer = { data: unknown; error: unknown };
const answerWith = (blocker: string | null): Answer => ({
  data: { staff: true, blocker, computers: [] },
  error: null,
});
const offline: Answer = { data: null, error: { code: "", message: "Network request failed" } };

let reads: ((a: Answer) => void)[] = [];
beforeEach(() => {
  mockUser = { id: "user-1" };
  reads = [];
  mockRpc.mockReset();
  mockRpc.mockImplementation(() => new Promise<Answer>((resolve) => reads.push(resolve)));
});

const answer = (index: number, a: Answer) => act(async () => reads[index](a));
const reload = (hook: { result: { current: ReturnType<typeof useStaffLinkStatus> } }) =>
  act(async () => hook.result.current.reload());
const blockerOf = (data: ReturnType<typeof useStaffLinkStatus>["data"]) => (data?.staff ? data.blocker : undefined);

describe("useStaffLinkStatus", () => {
  it("keeps the newer answer when an older one arrives after it", async () => {
    const hook = renderHook(() => useStaffLinkStatus());
    await reload(hook);
    await answer(1, answerWith("too_many"));
    await answer(0, answerWith(null));
    expect(blockerOf(hook.result.current.data)).toBe("too_many");
    expect(hook.result.current.outdated).toBe(false);
  });

  it("ignores an older failure that arrives after a newer success", async () => {
    const hook = renderHook(() => useStaffLinkStatus());
    await reload(hook);
    await answer(1, answerWith(null));
    await answer(0, offline);
    expect(hook.result.current.error).toBeNull();
    expect(blockerOf(hook.result.current.data)).toBeNull();
  });

  it("is outdated until the read asked for after a change answers, not an older one", async () => {
    const hook = renderHook(() => useStaffLinkStatus());
    await answer(0, answerWith(null));
    await reload(hook);
    await reload(hook);
    expect(hook.result.current.outdated).toBe(true);
    await answer(1, answerWith(null));
    expect(hook.result.current.outdated).toBe(true);
    await answer(2, answerWith(null));
    expect(hook.result.current.outdated).toBe(false);
  });

  it("keeps the last answer and reports a failed read", async () => {
    const hook = renderHook(() => useStaffLinkStatus());
    await answer(0, answerWith("linking_off"));
    await reload(hook);
    await answer(1, offline);
    expect(blockerOf(hook.result.current.data)).toBe("linking_off");
    expect(hook.result.current.error?.code).toBe("STAFF_LINK_OFFLINE");
    expect(hook.result.current.outdated).toBe(false);
  });

  it("never shows one user's answer to another", async () => {
    const hook = renderHook(() => useStaffLinkStatus());
    await answer(0, answerWith(null));
    mockUser = { id: "user-2" };
    hook.rerender({});
    expect(hook.result.current.data).toBeNull();
  });
});
