/**
 * Settings > Connect Claude (jr_be spec 027, contracts 12.2, 12.3, 15.5):
 * the whole screen over a fake `supabase.rpc`, so the RPC names and arguments
 * are checked too.
 *
 * Also amendments 3 and 5: lost answers, stale reads, the two-section list and the
 * screen capture switch.
 *
 * Source: app/(app)/settings/connect-claude.tsx,
 * components/settings/connect-claude/*, lib/staff/*
 */
import * as React from "react";
import * as fs from "fs";
import * as path from "path";
import {
  Alert,
  AppState,
  Dimensions,
  ScrollView,
  View,
  type AlertButton,
  type AppStateStatus,
} from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

const mockRpc = jest.fn();
const mockAuthListeners: ((event: string, session: unknown) => void)[] = [];
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    auth: {
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        mockAuthListeners.push(cb);
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
  },
}));

const mockSetScreenCaptureAllowed = jest.fn();
jest.mock("@/lib/error-tracking/sentry", () => ({
  setScreenCaptureAllowed: (allowed: boolean) => mockSetScreenCaptureAllowed(allowed),
}));

let mockUser: { id: string } | null = { id: "user-1" };
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ user: mockUser }) }));

const mockFocused = new Set<{ run: () => void; blur: () => void }>();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => {
  const R = require("react");
  const RN = require("react-native");
  return {
    useFocusEffect: (effect: () => void | (() => void)) => {
      R.useEffect(() => {
        let cleanup = effect();
        const entry = {
          run: () => {
            cleanup = effect();
          },
          blur: () => {
            cleanup?.();
            cleanup = undefined;
          },
        };
        mockFocused.add(entry);
        return () => {
          entry.blur();
          mockFocused.delete(entry);
        };
      }, [effect]);
    },
    useLocalSearchParams: () => mockParams,
    useGlobalSearchParams: () => mockParams,
    Redirect: ({ href }: { href: string }) => R.createElement(RN.Text, { testID: "redirect" }, href),
  };
});
jest.mock("lucide-react-native", () => {
  const RN = require("react-native");
  const R = require("react");
  const stub = () => R.createElement(RN.View);
  return new Proxy({}, { get: (_t, p) => (p === "__esModule" ? true : stub) });
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock("@/components/layout/app-header", () => {
  const R = require("react");
  const RN = require("react-native");
  return { AppHeader: ({ title }: { title: string }) => R.createElement(RN.Text, { testID: "header" }, title) };
});

const mockHaptics = { resultRecorded: jest.fn(), error: jest.fn(), press: jest.fn() };
jest.mock("@/lib/motion/haptics", () => ({
  haptics: new Proxy({}, { get: (_t, p: string) => (mockHaptics as Record<string, jest.Mock>)[p] ?? jest.fn() }),
}));

import ConnectClaudeScreen from "@/app/(app)/settings/connect-claude";
import { codeFontSize } from "@/components/settings/connect-claude/code-entry";
import { revealOffset } from "@/components/settings/connect-claude/reveal";
import { reloadConnectClaudeOnTop } from "@/lib/staff/connect-claude-on-top";
import { loadFontMetrics, measureLine, resolveFromNodeModules } from "../../../support/ttf-advance";
import { __resetPendingLinkForTests } from "@/lib/staff/use-connect-claude";

const D1 = "00000000-0000-4000-8000-0000000000d1";
const D2 = "00000000-0000-4000-8000-0000000000d2";
const E1 = "00000000-0000-4000-8000-0000000000e1";
const MAC = {
  link_id: D1,
  name: "Test Mac",
  os: "mac",
  connected_at: "2026-12-24T12:00:00+00:00",
  last_used_at: null,
  expires_at: "2027-03-24T12:00:00+00:00",
  mine: true,
  owner_name: null,
};
const DESKTOP = {
  link_id: D2,
  name: "DESKTOP-1",
  os: "windows",
  connected_at: "2026-12-20T12:00:00+00:00",
  last_used_at: "2026-12-20T12:00:00+00:00",
  expires_at: "2027-03-20T12:00:00+00:00",
  mine: false,
  owner_name: "Thomas",
};
const REQUEST = {
  request_id: E1,
  name: "Test Mac",
  os: "mac",
  started_seconds_ago: 30,
  expires_in_seconds: 570,
  same_name_connected_at: null as string | null,
  scopes: ["data.read", "highlight.read", "audit.read", "footage.download"],
  link_expires_at: "2027-03-24T12:00:00+00:00",
};

type Answer = { data: unknown; error: unknown };
const ok = (data: unknown): Answer => ({ data, error: null });
const refused = (reason: string) => ok({ ok: false, reason });
const offline: Answer = { data: null, error: { code: "", message: "TypeError: Network request failed" } };
const missing: Answer = { data: null, error: { code: "PGRST202", message: "not found" } };

let answers: Record<string, Answer | Promise<Answer>>;
const calls = (fn: string) => mockRpc.mock.calls.filter((c) => c[0] === fn);
const status = (over: Record<string, unknown> = {}) =>
  ok({ staff: true, blocker: null, computers: [], ...over });

const appStateListeners = new Set<(s: AppStateStatus) => void>();
const appState = async (state: AppStateStatus) => {
  await act(async () => appStateListeners.forEach((l) => l(state)));
};
const blur = () => act(async () => mockFocused.forEach((f) => f.blur()));
const focus = () => act(async () => mockFocused.forEach((f) => f.run()));

const CONFIRM_UNKNOWN = "We could not confirm that. The computer may be connected. Try again.";
const ELSEWHERE_UNKNOWN = "We could not confirm that. Check Connected computers below, or try again.";
const MAY_BE_CONNECTED =
  "This computer may be connected. Check Connected computers and disconnect it if you do not want it.";
const LIST_UNKNOWN = "We could not confirm that. Check the list or try again.";
const unknown: Answer = { data: null, error: { code: "57014", message: "canceling statement" } };

/** Every string on screen, top to bottom. */
function textsInOrder(s: Screen): string[] {
  const out: string[] = [];
  const walk = (node: unknown) => {
    if (typeof node === "string") out.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object") walk((node as { children?: unknown }).children);
  };
  walk(s.toJSON());
  return out;
}
const claimsNothingChanged = (s: Screen) =>
  textsInOrder(s).filter((x) => /Nothing changed|Nothing was connected|still connected\./.test(x));

function deferred() {
  let resolve!: (a: Answer) => void;
  const promise = new Promise<Answer>((r) => (resolve = r));
  return { promise, resolve };
}

beforeEach(() => {
  __resetPendingLinkForTests();
  mockAuthListeners.length = 0;
  mockFocused.clear();
  mockUser = { id: "user-1" };
  mockParams = {};
  Object.values(mockHaptics).forEach((m) => m.mockClear());
  mockSetScreenCaptureAllowed.mockClear();
  appStateListeners.clear();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    appStateListeners.add(listener as (s: AppStateStatus) => void);
    return { remove: () => void appStateListeners.delete(listener as (s: AppStateStatus) => void) } as never;
  });
  answers = {
    staff_link_status: status(),
    staff_link_lookup: ok({ ok: true, request: REQUEST }),
    staff_link_approve: ok({ ok: true, computer: MAC }),
    staff_link_deny: ok({ ok: true }),
    staff_link_revoke: ok({ ok: true }),
    staff_link_revoke_all: ok({ ok: true, count: 1 }),
  };
  mockRpc.mockReset();
  mockRpc.mockImplementation(async (fn: string) => answers[fn]);
});
afterEach(() => jest.restoreAllMocks());

async function open() {
  const screen = render(<ConnectClaudeScreen />);
  await act(async () => {});
  return screen;
}
type Screen = Awaited<ReturnType<typeof open>>;

const press = async (s: Screen, testID: string) => {
  await act(async () => {
    fireEvent.press(s.getByTestId(testID));
  });
};
const type = (s: Screen, text: string) => fireEvent.changeText(s.getByTestId("connect-claude-code"), text);
const disabled = (s: Screen, testID: string) => s.getByTestId(testID).props.accessibilityState?.disabled;

async function toConfirm(request: Partial<typeof REQUEST> = {}) {
  answers.staff_link_lookup = ok({ ok: true, request: { ...REQUEST, ...request } });
  const s = await open();
  type(s, "ABCD1234");
  await press(s, "connect-claude-continue");
  expect(s.getByTestId("connect-claude-confirm")).toBeTruthy();
  return s;
}
const turnOn = async (s: Screen) => {
  await act(async () => {
    fireEvent(s.getByTestId("connect-claude-switch"), "valueChange", true);
  });
};

describe("code entry", () => {
  it("shows the contract copy and the empty list", async () => {
    const s = await open();
    for (const text of [
      "Let Claude on your computer use your staff access. Run the login command on that computer, then type the code it shows.",
      "Code",
      "ELO RATED and Claude will never send you a code. If someone sent you one, do not type it.",
      "Continue",
      "Connected computers",
      "No computers connected.",
      "Connected computers stay connected when you sign out of this app.",
    ]) {
      expect(s.getByText(text)).toBeTruthy();
    }
    expect(s.getByTestId("header").props.children).toBe("Connect Claude");
    expect(calls("staff_link_status")).toHaveLength(1);
  });

  it("is typed by hand: no paste menu or button, no autofill, no suggestions", async () => {
    const s = await open();
    const input = s.getByTestId("connect-claude-code");
    expect(input.props.contextMenuHidden).toBe(true);
    expect(input.props.autoCorrect).toBe(false);
    expect(input.props.spellCheck).toBe(false);
    expect(input.props.autoComplete).toBe("off");
    expect(input.props.textContentType).toBe("none");
    expect(input.props.accessibilityLabel).toBe("Code");
    expect(s.queryByText(/paste/i)).toBeNull();
  });

  it("shows XXXX-XXXX and enables Continue only at 8 characters", async () => {
    const s = await open();
    type(s, "abcd 123");
    expect(s.getByTestId("connect-claude-code").props.value).toBe("ABCD-123");
    expect(disabled(s, "connect-claude-continue")).toBe(true);
    await press(s, "connect-claude-continue");
    await act(async () => {
      fireEvent(s.getByTestId("connect-claude-code"), "submitEditing");
    });
    expect(calls("staff_link_lookup")).toHaveLength(0);
    type(s, "abcd-1234");
    expect(disabled(s, "connect-claude-continue")).toBe(false);
    await press(s, "connect-claude-continue");
    expect(calls("staff_link_lookup")).toEqual([["staff_link_lookup", { p_code: "ABCD1234" }]]);
  });

  it("looks up once on a double submit", async () => {
    const pending = deferred();
    answers.staff_link_lookup = pending.promise;
    const s = await open();
    type(s, "ABCD1234");
    const input = s.getByTestId("connect-claude-code");
    await act(async () => {
      input.props.onSubmitEditing();
      input.props.onSubmitEditing();
    });
    await press(s, "connect-claude-continue");
    expect(calls("staff_link_lookup")).toHaveLength(1);
    await act(async () => pending.resolve(ok({ ok: true, request: REQUEST })));
  });

  it("ignores every route parameter", async () => {
    mockParams = { code: "ABCD1234", user_code: "ABCD1234" };
    const s = await open();
    expect(s.getByTestId("connect-claude-code").props.value).toBe("");
    expect(calls("staff_link_lookup")).toHaveLength(0);
  });

  it("forgets the typed code when the screen loses focus", async () => {
    const s = await open();
    type(s, "ABCD12");
    await act(async () => mockFocused.forEach((f) => f.blur()));
    expect(s.getByTestId("connect-claude-code").props.value).toBe("");
  });

  it.each([
    ["code_not_valid", "That code did not work. Codes change every minute. Type the code the computer shows now."],
    ["locked", "Too many wrong codes. Try again in 10 minutes."],
    ["computer_gone", "The computer stopped waiting. Run the login command again on it."],
    ["not_allowed", "This account cannot connect a computer."],
    ["sign_in_method", "To connect a computer, sign out, then sign in with Google or Apple."],
    ["linking_off", "Connecting new computers is turned off right now."],
    ["too_many", "You already have 3 computers. Disconnect one first."],
  ])("lookup refused with %s says so and stays", async (reason, message) => {
    answers.staff_link_lookup = refused(reason);
    const s = await open();
    type(s, "ABCD1234");
    await press(s, "connect-claude-continue");
    expect(s.getByText(message)).toBeTruthy();
    expect(s.queryByTestId("connect-claude-confirm")).toBeNull();
    expect(mockHaptics.error).toHaveBeenCalledTimes(1);
  });

  it("offline lookup says nothing changed; typing clears the line", async () => {
    answers.staff_link_lookup = offline;
    const s = await open();
    type(s, "ABCD1234");
    await press(s, "connect-claude-continue");
    expect(s.getByText("You are offline. Nothing changed. Try again.")).toBeTruthy();
    type(s, "ABCD123");
    expect(s.queryByText("You are offline. Nothing changed. Try again.")).toBeNull();
  });

  it("says a refusal once when the re-read turns it into the blocker", async () => {
    answers.staff_link_lookup = refused("linking_off");
    const s = await open();
    answers.staff_link_status = status({ blocker: "linking_off" });
    type(s, "ABCD1234");
    await press(s, "connect-claude-continue");
    expect(s.getByTestId("connect-claude-blocker")).toBeTruthy();
    expect(s.getAllByText("Connecting new computers is turned off right now.")).toHaveLength(1);
  });

  it.each([
    ["not_allowed", "This account cannot connect a computer."],
    ["sign_in_method", "To connect a computer, sign out, then sign in with Google or Apple."],
    ["linking_off", "Connecting new computers is turned off right now."],
    ["too_many", "You already have 3 computers. Disconnect one first."],
  ])("blocker %s replaces the field and button; the list stays", async (blocker, message) => {
    answers.staff_link_status = status({ blocker, computers: [MAC] });
    const s = await open();
    expect(s.getByText(message)).toBeTruthy();
    expect(s.queryByTestId("connect-claude-code")).toBeNull();
    expect(s.queryByTestId("connect-claude-continue")).toBeNull();
    expect(s.getByTestId(`connect-claude-computer-${D1}`)).toBeTruthy();
  });
});

describe("confirm", () => {
  it("shows exactly the contract's facts and warnings", async () => {
    const s = await toConfirm();
    for (const text of [
      "Connect this computer?",
      "Name given by the computer",
      "Test Mac",
      "System reported by the computer",
      "Mac",
      "Started",
      "Less than a minute ago",
      "It will be able to",
      "Read staff data",
      "Read highlight data",
      "Read the audit log",
      "Download match footage",
      "Stays connected",
      "90 days, or until unused for 30 days",
      "Look at the computer. It should now say: Your phone opened this request. If it does not, this is not your computer.",
      "Only continue if you typed the login command yourself. Claude will never ask you to connect a computer.",
      "This computer is in front of me and I started this just now.",
      "Connect computer",
      "Not now",
      "I did not start this",
    ]) {
      expect(s.getByText(text)).toBeTruthy();
    }
    expect(s.queryByText(/already connected a computer/)).toBeNull();
    expect(s.queryByTestId("connect-claude-code")).toBeNull();
  });

  it("warns about the same name", async () => {
    const s = await toConfirm({ same_name_connected_at: "2027-01-03T17:00:00+00:00" });
    expect(s.getByText("You already connected a computer with this name on 3 January.")).toBeTruthy();
  });

  it("a long, hostile name stays two lines and pushes nothing away", async () => {
    const s = await toConfirm({ name: `Safe\n\n\n\n\u202E${"very long ".repeat(60)}` });
    const name = s.getByTestId("connect-claude-name");
    expect(name.props.numberOfLines).toBe(2);
    expect(name.props.children).not.toMatch(/[\n\u202E]/);
    expect(name.props.children.length).toBeLessThanOrEqual(81);
    expect(s.getByText(/Only continue if you typed/)).toBeTruthy();
    for (const id of ["connect-claude-connect", "connect-claude-not-now", "connect-claude-not-me"]) {
      expect(s.getByTestId(id)).toBeTruthy();
    }
  });

  it("the switch starts off and gates Connect computer", async () => {
    const s = await toConfirm();
    expect(s.getByTestId("connect-claude-switch").props.value).toBe(false);
    expect(s.getByTestId("connect-claude-switch").props.accessibilityLabel).toBe(
      "This computer is in front of me and I started this just now.",
    );
    expect(disabled(s, "connect-claude-connect")).toBe(true);
    await press(s, "connect-claude-connect");
    expect(calls("staff_link_approve")).toHaveLength(0);
    await turnOn(s);
    expect(disabled(s, "connect-claude-connect")).toBe(false);
  });

  it("a double tap approves once, and success waits for the server", async () => {
    const pending = deferred();
    answers.staff_link_approve = pending.promise;
    const s = await toConfirm();
    await turnOn(s);
    const success = "Computer connected. Claude can use your staff access on this computer until 24 March.";
    const button = s.getByTestId("connect-claude-connect");
    await act(async () => {
      fireEvent.press(button);
      fireEvent.press(button);
    });
    await press(s, "connect-claude-connect");
    expect(calls("staff_link_approve")).toEqual([["staff_link_approve", { p_request_id: E1, p_confirm_version: 1 }]]);
    expect(s.queryByText(success)).toBeNull();
    expect(mockHaptics.resultRecorded).not.toHaveBeenCalled();
    // The other answers are locked out while it is in flight.
    expect(disabled(s, "connect-claude-not-now")).toBe(true);
    expect(disabled(s, "connect-claude-not-me")).toBe(true);
    await press(s, "connect-claude-not-me");
    expect(calls("staff_link_deny")).toHaveLength(0);

    answers.staff_link_status = status({ computers: [MAC] });
    await act(async () => pending.resolve(ok({ ok: true, computer: MAC })));
    expect(s.getByText(success)).toBeTruthy();
    expect(s.queryByTestId("connect-claude-confirm")).toBeNull();
    expect(s.getByTestId(`connect-claude-computer-${D1}`)).toBeTruthy();
    expect(mockHaptics.resultRecorded).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["offline", offline],
    ["unknown", unknown],
  ])("a lost approve (%s) does not say nothing changed, and can be tried again", async (_case, answer) => {
    answers.staff_link_approve = answer;
    const s = await toConfirm();
    await turnOn(s);
    await press(s, "connect-claude-connect");
    expect(s.getByText(CONFIRM_UNKNOWN)).toBeTruthy();
    expect(claimsNothingChanged(s)).toEqual([]);
    expect(s.queryByText(/Computer connected\./)).toBeNull();
    expect(s.getByTestId("connect-claude-confirm")).toBeTruthy();
    answers.staff_link_approve = ok({ ok: true, computer: MAC });
    await press(s, "connect-claude-connect");
    expect(s.getByText(/Computer connected\./)).toBeTruthy();
    expect(s.queryByText(CONFIRM_UNKNOWN)).toBeNull();
  });

  it.each([
    ["a lost answer", offline],
    ["a refusal", refused("alerts_not_ready")],
  ])("reads the status again after a failed approve (%s)", async (_case, answer) => {
    answers.staff_link_approve = answer;
    const s = await toConfirm();
    await turnOn(s);
    const before = calls("staff_link_status").length;
    await press(s, "connect-claude-connect");
    expect(calls("staff_link_status")).toHaveLength(before + 1);
  });

  it.each([
    ["request_gone", "This request ended. Run the login command again on the computer.", false],
    ["computer_gone", "The computer stopped waiting. Run the login command again on it.", false],
    ["update_app", "Update the app to connect a computer.", true],
    ["alerts_not_ready", "Alerts cannot be delivered, so connecting is paused. Check that notifications are on for every staff member.", true],
    [
      "account_check",
      "This account has a sign-in method we do not recognise. Nothing was connected. If you did not add it, change your password and tell Mattie.",
      true,
    ],
  ])("approve refused with %s", async (reason, message, stays) => {
    answers.staff_link_approve = refused(reason as string);
    const s = await toConfirm();
    await turnOn(s);
    await press(s, "connect-claude-connect");
    expect(s.getByText(message as string)).toBeTruthy();
    expect(!!s.queryByTestId("connect-claude-confirm")).toBe(stays);
    expect(s.queryByText(/Computer connected\./)).toBeNull();
  });

  it("Not now denies without the alert and goes back with no message", async () => {
    const s = await toConfirm();
    await press(s, "connect-claude-not-now");
    expect(calls("staff_link_deny")).toEqual([["staff_link_deny", { p_request_id: E1, p_not_me: false }]]);
    expect(s.getByTestId("connect-claude-code").props.value).toBe("");
    expect(s.queryByTestId("connect-claude-notice")).toBeNull();
    expect(s.queryByTestId("connect-claude-error")?.props.children).toBeFalsy();
  });

  it("Not now still goes back when the deny does not arrive", async () => {
    answers.staff_link_deny = offline;
    const s = await toConfirm();
    await press(s, "connect-claude-not-now");
    expect(s.queryByTestId("connect-claude-confirm")).toBeNull();
    expect(s.queryByText(/offline/)).toBeNull();
  });

  it("I did not start this refuses and says an alert was sent", async () => {
    const s = await toConfirm();
    await press(s, "connect-claude-not-me");
    expect(calls("staff_link_deny")).toEqual([["staff_link_deny", { p_request_id: E1, p_not_me: true }]]);
    expect(s.getByText("Request refused. Nothing was connected. An alert was sent.")).toBeTruthy();
    expect(s.queryByTestId("connect-claude-confirm")).toBeNull();
  });

  it("I did not start this never claims an alert the server did not confirm", async () => {
    answers.staff_link_deny = offline;
    const s = await toConfirm();
    await press(s, "connect-claude-not-me");
    expect(s.queryByText(/alert was sent/)).toBeNull();
    expect(s.getByText(CONFIRM_UNKNOWN)).toBeTruthy();
    expect(claimsNothingChanged(s)).toEqual([]);
    expect(s.getByTestId("connect-claude-confirm")).toBeTruthy();
  });

  it("I did not start this answered request_gone, with no approve in doubt, says the request ended", async () => {
    answers.staff_link_deny = refused("request_gone");
    const s = await toConfirm();
    await press(s, "connect-claude-not-me");
    expect(s.getByText("This request ended. Run the login command again on the computer.")).toBeTruthy();
    expect(s.queryByText(MAY_BE_CONNECTED)).toBeNull();
  });
});

describe("rejecting takes back \"I started this just now\"", () => {
  const switchIsOn = (s: Screen) => s.getByTestId("connect-claude-switch").props.value;
  /** The confirm screen is still up, its switch is off and Connect does nothing. */
  async function expectDisarmed(s: Screen) {
    expect(s.getByTestId("connect-claude-confirm")).toBeTruthy();
    expect(switchIsOn(s)).toBe(false);
    expect(disabled(s, "connect-claude-connect")).toBe(true);
    const before = calls("staff_link_approve").length;
    await press(s, "connect-claude-connect");
    expect(calls("staff_link_approve")).toHaveLength(before);
  }
  async function rejectWith(answer: Answer | Promise<Answer>) {
    answers.staff_link_deny = answer;
    const s = await toConfirm();
    await turnOn(s);
    expect(disabled(s, "connect-claude-connect")).toBe(false);
    await press(s, "connect-claude-not-me");
    return s;
  }

  it.each([
    ["offline", offline],
    ["unknown", unknown],
  ])("disables Connect after a lost \"not me\" (%s)", async (_case, answer) => {
    const s = await rejectWith(answer);
    expect(s.getByText(CONFIRM_UNKNOWN)).toBeTruthy();
    await expectDisarmed(s);
  });

  it.each(["not_allowed", "account_check", "update_app"])(
    "disables Connect after a refused \"not me\" (%s)",
    async (reason) => {
      await expectDisarmed(await rejectWith(refused(reason)));
    },
  );

  it("turns the switch off before the answer is back", async () => {
    const pending = deferred();
    const s = await rejectWith(pending.promise);
    expect(switchIsOn(s)).toBe(false);
    expect(disabled(s, "connect-claude-connect")).toBe(true);
    await act(async () => pending.resolve(offline));
    await expectDisarmed(s);
  });

  it("disables Connect when an approve was lost first and then \"not me\" was lost too", async () => {
    answers.staff_link_approve = offline;
    answers.staff_link_deny = offline;
    const s = await toConfirm();
    await turnOn(s);
    await press(s, "connect-claude-connect");
    expect(switchIsOn(s)).toBe(true);
    await press(s, "connect-claude-not-me");
    await expectDisarmed(s);
  });

  it.each([
    ["lost", offline],
    ["refused", refused("not_allowed")],
  ])("can be turned on again deliberately after a %s \"not me\"", async (_case, answer) => {
    const s = await rejectWith(answer);
    await expectDisarmed(s);
    await turnOn(s);
    expect(switchIsOn(s)).toBe(true);
    expect(disabled(s, "connect-claude-connect")).toBe(false);
    await press(s, "connect-claude-connect");
    expect(calls("staff_link_approve")).toHaveLength(1);
    expect(s.getByText(/Computer connected\./)).toBeTruthy();
  });

  it("a double tap rejects once, and a Connect tapped with it approves nothing", async () => {
    const pending = deferred();
    answers.staff_link_deny = pending.promise;
    const s = await toConfirm();
    await turnOn(s);
    const reject = s.getByTestId("connect-claude-not-me");
    const connect = s.getByTestId("connect-claude-connect");
    // All in one frame, before the screen has drawn the switch off.
    await act(async () => {
      fireEvent.press(reject);
      fireEvent.press(reject);
      fireEvent.press(connect);
    });
    await press(s, "connect-claude-not-me");
    await press(s, "connect-claude-connect");
    await act(async () => pending.resolve(offline));
    expect(calls("staff_link_deny")).toHaveLength(1);
    expect(calls("staff_link_approve")).toHaveLength(0);
    // Both taps of a double tap on Connect, after the answer was lost.
    await press(s, "connect-claude-connect");
    await expectDisarmed(s);
  });
});

describe("an approve with no definite answer", () => {
  /** Approve is sent, the server may have committed it, the answer never arrives. */
  async function lose(answer: Answer = offline) {
    answers.staff_link_approve = answer;
    const s = await toConfirm();
    await turnOn(s);
    await press(s, "connect-claude-connect");
    return s;
  }
  const onMainScreen = (s: Screen) => {
    expect(s.queryByTestId("connect-claude-confirm")).toBeNull();
    expect(s.getByText(MAY_BE_CONNECTED)).toBeTruthy();
  };

  it("Not now while still offline says the computer may be connected, and nothing says otherwise", async () => {
    const s = await lose();
    answers.staff_link_deny = offline;
    answers.staff_link_status = offline;
    await press(s, "connect-claude-not-now");
    onMainScreen(s);
    expect(claimsNothingChanged(s)).toEqual([]);
    expect(s.queryByText("No computers connected.")).toBeNull();
    expect(s.getByText("You are offline.")).toBeTruthy();
  });

  it.each([
    ["ok", ok({ ok: true })],
    ["request_gone", refused("request_gone")],
    ["not_allowed", refused("not_allowed")],
    ["unknown", unknown],
  ])("Not now says so whatever deny returns (%s)", async (_case, answer) => {
    const s = await lose(unknown);
    answers.staff_link_deny = answer;
    await press(s, "connect-claude-not-now");
    onMainScreen(s);
  });

  it("back online, I did not start this answered request_gone says it may be connected", async () => {
    const s = await lose();
    answers.staff_link_deny = refused("request_gone");
    answers.staff_link_status = status({ computers: [MAC] });
    await press(s, "connect-claude-not-me");
    onMainScreen(s);
    expect(s.queryByText(/alert was sent/)).toBeNull();
    expect(s.queryByText(/This request ended/)).toBeNull();
    expect(s.getByTestId(`connect-claude-computer-${D1}`)).toBeTruthy();
  });

  it("I did not start this that the server takes still says refused", async () => {
    const s = await lose();
    await press(s, "connect-claude-not-me");
    expect(s.getByText("Request refused. Nothing was connected. An alert was sent.")).toBeTruthy();
    expect(s.queryByText(MAY_BE_CONNECTED)).toBeNull();
  });

  /** The refusals the server gives before its replay check (amendment 5). */
  const BEFORE_REPLAY = [
    {
      reason: "not_allowed",
      first: "This account cannot connect a computer.",
      inDoubt: "This account cannot connect a computer.",
    },
    {
      reason: "sign_in_method",
      first: "To connect a computer, sign out, then sign in with Google or Apple.",
      inDoubt: "To connect a computer, sign out, then sign in with Google or Apple.",
    },
    {
      reason: "account_check",
      first:
        "This account has a sign-in method we do not recognise. Nothing was connected. If you did not add it, change your password and tell Mattie.",
      inDoubt:
        "This account has a sign-in method we do not recognise. The computer may be connected. If you did not add it, change your password and tell Mattie.",
    },
    {
      reason: "update_app",
      first: "Update the app to connect a computer.",
      inDoubt: "Update the app to connect a computer.",
    },
  ];

  it.each(BEFORE_REPLAY)("$reason after a lost approve keeps the doubt", async ({ reason, inDoubt }) => {
    const s = await lose();
    answers.staff_link_approve = refused(reason);
    await press(s, "connect-claude-connect");
    expect(s.getByText(inDoubt)).toBeTruthy();
    expect(claimsNothingChanged(s)).toEqual([]);
    expect(s.getByTestId("connect-claude-confirm")).toBeTruthy();
    // Still in doubt on a reopened screen, and when the request is put away.
    s.unmount();
    const again = await open();
    expect(again.getByText(CONFIRM_UNKNOWN)).toBeTruthy();
    await press(again, "connect-claude-not-now");
    onMainScreen(again);
  });

  it.each(BEFORE_REPLAY)("$reason as a first refusal creates no doubt", async ({ reason, first }) => {
    const s = await lose(refused(reason));
    expect(s.getByText(first)).toBeTruthy();
    s.unmount();
    const again = await open();
    expect(again.getByTestId("connect-claude-confirm")).toBeTruthy();
    expect(again.queryByText(CONFIRM_UNKNOWN)).toBeNull();
    await press(again, "connect-claude-not-now");
    expect(again.queryByTestId("connect-claude-confirm")).toBeNull();
    expect(again.queryByText(MAY_BE_CONNECTED)).toBeNull();
  });

  it("any other definite answer to a later approve ends the doubt", async () => {
    const s = await lose();
    answers.staff_link_approve = refused("alerts_not_ready");
    await press(s, "connect-claude-connect");
    await press(s, "connect-claude-not-now");
    expect(s.queryByTestId("connect-claude-confirm")).toBeNull();
    expect(s.queryByText(MAY_BE_CONNECTED)).toBeNull();
  });

  it("the doubt outlives the screen", async () => {
    (await lose()).unmount();
    const s = await open();
    expect(s.getByText(CONFIRM_UNKNOWN)).toBeTruthy();
    await press(s, "connect-claude-not-now");
    onMainScreen(s);
  });

  it("covers an approve still in flight when the screen is left and reopened", async () => {
    const pending = deferred();
    answers.staff_link_approve = pending.promise;
    const first = await toConfirm();
    await turnOn(first);
    await press(first, "connect-claude-connect");
    first.unmount();
    const s = await open();
    await press(s, "connect-claude-not-now");
    onMainScreen(s);
    await act(async () => pending.resolve(offline));
  });

  it("away from the confirm screen, points at Connected computers", async () => {
    const pending = deferred();
    answers.staff_link_approve = pending.promise;
    const s = await toConfirm();
    await turnOn(s);
    await press(s, "connect-claude-connect");
    // The request expires while the answer is out: coming back shows the main screen.
    jest.spyOn(Date, "now").mockReturnValue(Date.now() + 571_000);
    await blur();
    await focus();
    expect(s.queryByTestId("connect-claude-confirm")).toBeNull();
    await act(async () => pending.resolve(offline));
    expect(s.getByText(ELSEWHERE_UNKNOWN)).toBeTruthy();
    expect(s.queryByText(CONFIRM_UNKNOWN)).toBeNull();
    expect(claimsNothingChanged(s)).toEqual([]);
  });
});

describe("the kept lookup", () => {
  async function leaveAndReopen(between?: () => void | Promise<void>) {
    const first = await toConfirm();
    await turnOn(first);
    first.unmount();
    await between?.();
    mockRpc.mockClear();
    return open();
  }

  it("reopens on the confirm screen with the switch off and no second lookup", async () => {
    const s = await leaveAndReopen();
    expect(s.getByTestId("connect-claude-confirm")).toBeTruthy();
    expect(s.getByTestId("connect-claude-switch").props.value).toBe(false);
    expect(calls("staff_link_lookup")).toHaveLength(0);
  });

  it("turns the switch off when the screen only loses focus", async () => {
    const s = await toConfirm();
    await turnOn(s);
    await act(async () => mockFocused.forEach((f) => f.blur()));
    await act(async () => mockFocused.forEach((f) => f.run()));
    expect(s.getByTestId("connect-claude-switch").props.value).toBe(false);
  });

  it("keeps the Started time true", async () => {
    const later = Date.now() + 200_000;
    const s = await leaveAndReopen(() => void jest.spyOn(Date, "now").mockReturnValue(later));
    expect(s.getByText("3 minutes ago")).toBeTruthy();
  });

  it("is dropped once the request has expired", async () => {
    const later = Date.now() + 571_000;
    const s = await leaveAndReopen(() => void jest.spyOn(Date, "now").mockReturnValue(later));
    expect(s.queryByTestId("connect-claude-confirm")).toBeNull();
    expect(s.getByTestId("connect-claude-code")).toBeTruthy();
  });

  it("is never shown to another user", async () => {
    const s = await leaveAndReopen(() => void (mockUser = { id: "user-2" }));
    expect(s.queryByTestId("connect-claude-confirm")).toBeNull();
  });

  it("is dropped on sign-out, even when the same user signs back in", async () => {
    const s = await leaveAndReopen(() => mockAuthListeners.forEach((cb) => cb("SIGNED_OUT", null)));
    expect(s.queryByTestId("connect-claude-confirm")).toBeNull();
  });

  it("survives a token refresh of the same user", async () => {
    const s = await leaveAndReopen(() =>
      mockAuthListeners.forEach((cb) => cb("TOKEN_REFRESHED", { user: { id: "user-1" } })),
    );
    expect(s.getByTestId("connect-claude-confirm")).toBeTruthy();
  });

  it("is dropped after Not now", async () => {
    const first = await toConfirm();
    await press(first, "connect-claude-not-now");
    first.unmount();
    const s = await open();
    expect(s.queryByTestId("connect-claude-confirm")).toBeNull();
  });
});

describe("the computer list", () => {
  const alertButtons = () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    return {
      alert,
      choose: async (text: string) => {
        const buttons = alert.mock.calls.at(-1)![2] as AlertButton[];
        await act(async () => {
          buttons.find((b) => b.text === text)?.onPress?.();
        });
      },
    };
  };
  beforeEach(() => {
    answers.staff_link_status = status({ computers: [MAC, DESKTOP] });
  });

  it("shows each computer, whose it is, and when it ends", async () => {
    const s = await open();
    expect(s.getByText("Test Mac")).toBeTruthy();
    expect(s.getByText("Connected 24 December · Never used")).toBeTruthy();
    expect(s.getByText("Ends 24 March")).toBeTruthy();
    expect(s.getByText("Thomas's computer")).toBeTruthy();
    expect(s.getByLabelText("Disconnect Test Mac")).toBeTruthy();
    expect(s.getByTestId("connect-claude-disconnect-all")).toBeTruthy();
  });

  it("names nobody it was not told about, and offers Disconnect all only for your own", async () => {
    answers.staff_link_status = status({ computers: [{ ...DESKTOP, owner_name: null }] });
    const s = await open();
    expect(s.getByText("Another staff member's computer")).toBeTruthy();
    expect(s.queryByTestId("connect-claude-disconnect-all")).toBeNull();
  });

  it("asks first, and Cancel does nothing", async () => {
    const { alert, choose } = alertButtons();
    const s = await open();
    await press(s, `connect-claude-disconnect-${D1}`);
    expect(alert.mock.calls[0][0]).toBe("Disconnect this computer?");
    expect(alert.mock.calls[0][1]).toBe(
      "Claude on it stops working on its next request. A download already running can finish.",
    );
    expect((alert.mock.calls[0][2] as AlertButton[]).map((b) => [b.text, b.style])).toEqual([
      ["Cancel", "cancel"],
      ["Disconnect", "destructive"],
    ]);
    await choose("Cancel");
    expect(calls("staff_link_revoke")).toHaveLength(0);
  });

  it("removes the row only after the server confirms, once", async () => {
    const pending = deferred();
    answers.staff_link_revoke = pending.promise;
    const { choose } = alertButtons();
    const s = await open();
    await press(s, `connect-claude-disconnect-${D1}`);
    await choose("Disconnect");
    await choose("Disconnect");
    expect(calls("staff_link_revoke")).toEqual([["staff_link_revoke", { p_link_id: D1 }]]);
    expect(s.getByTestId(`connect-claude-computer-${D1}`)).toBeTruthy();
    // A stale re-read must not bring it back.
    await act(async () => pending.resolve(ok({ ok: true })));
    expect(s.queryByTestId(`connect-claude-computer-${D1}`)).toBeNull();
    expect(s.getByTestId(`connect-claude-computer-${D2}`)).toBeTruthy();
    expect(calls("staff_link_status")).toHaveLength(2);
  });

  it.each([
    ["offline", offline],
    ["unknown", unknown],
  ])("a lost disconnect (%s) claims neither way and keeps the row", async (_case, answer) => {
    answers.staff_link_revoke = answer;
    const { choose } = alertButtons();
    const s = await open();
    await press(s, `connect-claude-disconnect-${D1}`);
    await choose("Disconnect");
    expect(s.getByText(LIST_UNKNOWN)).toBeTruthy();
    expect(claimsNothingChanged(s)).toEqual([]);
    expect(s.getByTestId(`connect-claude-computer-${D1}`)).toBeTruthy();
  });

  it("Disconnect all removes your own only, after the server confirms", async () => {
    const { alert, choose } = alertButtons();
    const s = await open();
    await press(s, "connect-claude-disconnect-all");
    expect(alert.mock.calls[0][0]).toBe("Disconnect all your computers?");
    expect(alert.mock.calls[0][1]).toBe(
      "Claude on them stops working on its next request. A download already running can finish. Other staff members' computers stay connected.",
    );
    expect((alert.mock.calls[0][2] as AlertButton[]).map((b) => b.text)).toEqual(["Cancel", "Disconnect all"]);
    await choose("Disconnect all");
    expect(calls("staff_link_revoke_all")).toHaveLength(1);
    expect(s.queryByTestId(`connect-claude-computer-${D1}`)).toBeNull();
    expect(s.getByTestId(`connect-claude-computer-${D2}`)).toBeTruthy();
  });

  it("a lost Disconnect all claims neither way", async () => {
    answers.staff_link_revoke_all = offline;
    const { choose } = alertButtons();
    const s = await open();
    await press(s, "connect-claude-disconnect-all");
    await choose("Disconnect all");
    expect(s.getByText(LIST_UNKNOWN)).toBeTruthy();
    expect(claimsNothingChanged(s)).toEqual([]);
    expect(s.getByTestId(`connect-claude-computer-${D1}`)).toBeTruthy();
  });

  it("a refused disconnect keeps the row and says nothing changed", async () => {
    answers.staff_link_revoke = refused("not_allowed");
    const { choose } = alertButtons();
    const s = await open();
    await press(s, `connect-claude-disconnect-${D1}`);
    await choose("Disconnect");
    expect(s.getByText("This account cannot connect a computer.")).toBeTruthy();
    expect(s.getByTestId(`connect-claude-computer-${D1}`)).toBeTruthy();
  });

  it("shows your own, then Disconnect all my computers, then other staff computers", async () => {
    answers.staff_link_status = status({ computers: [DESKTOP, MAC] });
    const s = await open();
    const wanted = [
      "Connected computers",
      "Test Mac",
      "Disconnect all my computers",
      "Other staff computers",
      "DESKTOP-1",
      "Thomas's computer",
      "Connected computers stay connected when you sign out of this app.",
    ];
    expect(textsInOrder(s).filter((x) => wanted.includes(x))).toEqual(wanted);
    expect(s.getByTestId(`connect-claude-disconnect-${D2}`)).toBeTruthy();
  });

  it("has no other-staff heading or extra sentence when every computer is yours", async () => {
    answers.staff_link_status = status({ computers: [MAC] });
    const { alert } = alertButtons();
    const s = await open();
    expect(s.queryByText("Other staff computers")).toBeNull();
    await press(s, "connect-claude-disconnect-all");
    expect(alert.mock.calls[0][1]).toBe(
      "Claude on them stops working on its next request. A download already running can finish.",
    );
  });

  it("says you have none of your own above other staff computers", async () => {
    answers.staff_link_status = status({ computers: [DESKTOP] });
    const s = await open();
    const wanted = ["No computers connected.", "Other staff computers"];
    expect(textsInOrder(s).filter((x) => wanted.includes(x))).toEqual(wanted);
    expect(s.queryByText("Disconnect all my computers")).toBeNull();
  });

  it("puts a failed disconnect's line with the rows it is about", async () => {
    answers.staff_link_revoke = offline;
    const { choose } = alertButtons();
    const s = await open();
    await press(s, `connect-claude-disconnect-${D2}`);
    await choose("Disconnect");
    let order = textsInOrder(s);
    expect(order.indexOf(LIST_UNKNOWN)).toBeGreaterThan(order.indexOf("DESKTOP-1"));
    await press(s, `connect-claude-disconnect-${D1}`);
    await choose("Disconnect");
    order = textsInOrder(s);
    expect(order.indexOf(LIST_UNKNOWN)).toBeLessThan(order.indexOf("Other staff computers"));
  });

  it("disconnecting drops what was said before, which may no longer be so", async () => {
    const { choose } = alertButtons();
    answers.staff_link_status = status();
    const s = await toConfirm();
    answers.staff_link_status = status({ computers: [MAC] });
    await turnOn(s);
    await press(s, "connect-claude-connect");
    expect(s.getByText(/Computer connected\./)).toBeTruthy();
    await press(s, `connect-claude-disconnect-${D1}`);
    await choose("Disconnect");
    expect(s.queryByText(/Computer connected\./)).toBeNull();
  });

  it("disconnecting drops an earlier code error", async () => {
    const { choose } = alertButtons();
    answers.staff_link_lookup = refused("too_many");
    const s = await open();
    type(s, "ABCD1234");
    await press(s, "connect-claude-continue");
    expect(s.getByText("You already have 3 computers. Disconnect one first.")).toBeTruthy();
    await press(s, `connect-claude-disconnect-${D1}`);
    await choose("Disconnect");
    expect(s.queryByText("You already have 3 computers. Disconnect one first.")).toBeNull();
  });
});

describe("who gets the screen", () => {
  it.each([
    ["not staff", ok({ staff: false })],
    ["a backend without the functions", missing],
  ])("%s is sent back to Settings", async (_case, answer) => {
    answers.staff_link_status = answer as Answer;
    const s = await open();
    expect(s.getByTestId("redirect").props.children).toBe("/settings");
    expect(s.queryByText(/Claude/)).toBeNull();
  });

  it("shows a spinner and no title while the status is unknown", async () => {
    answers.staff_link_status = new Promise<Answer>(() => {});
    const s = await open();
    expect(s.getByTestId("connect-claude-loading")).toBeTruthy();
    expect(s.getByTestId("header").props.children).toBe("");
  });

  it("offline, offers to try again", async () => {
    answers.staff_link_status = offline;
    const s = await open();
    expect(s.getByText("You are offline.")).toBeTruthy();
    expect(s.getByTestId("header").props.children).toBe("Connect Claude");
    expect(claimsNothingChanged(s)).toEqual([]);
    expect(s.queryByTestId("connect-claude-code")).toBeNull();
    answers.staff_link_status = status();
    await act(async () => {
      fireEvent.press(s.getByText("Try again"));
    });
    expect(s.getByTestId("connect-claude-code")).toBeTruthy();
  });

  it("keeps what it had when a later read fails", async () => {
    answers.staff_link_status = status({ computers: [MAC] });
    const s = await open();
    answers.staff_link_status = offline;
    await act(async () => mockFocused.forEach((f) => f.run()));
    expect(s.getByTestId(`connect-claude-computer-${D1}`)).toBeTruthy();
    const order = textsInOrder(s);
    expect(order.indexOf("You are offline.")).toBeGreaterThan(-1);
    expect(order.indexOf("Try again")).toBeGreaterThan(order.indexOf("You are offline."));
    expect(order.indexOf("Connected computers")).toBeGreaterThan(order.indexOf("Try again"));
  });

  it("never shows a kept empty list as current after a failed read", async () => {
    const s = await open();
    expect(s.getByText("No computers connected.")).toBeTruthy();
    answers.staff_link_status = unknown;
    await focus();
    expect(s.getByText("Something went wrong.")).toBeTruthy();
    expect(s.queryByText("No computers connected.")).toBeNull();
    expect(claimsNothingChanged(s)).toEqual([]);
    answers.staff_link_status = status();
    await act(async () => {
      fireEvent.press(s.getByText("Try again"));
    });
    expect(s.getByText("No computers connected.")).toBeTruthy();
    expect(s.queryByTestId("connect-claude-unavailable")).toBeNull();
  });

  it("does not say there are no computers while the read after a change is out", async () => {
    const s = await toConfirm();
    await turnOn(s);
    const read = deferred();
    answers.staff_link_status = read.promise;
    await press(s, "connect-claude-connect");
    expect(s.getByTestId("connect-claude-list")).toBeTruthy();
    expect(s.queryByText("No computers connected.")).toBeNull();
    await act(async () => read.resolve(status({ computers: [MAC] })));
    expect(s.getByTestId(`connect-claude-computer-${D1}`)).toBeTruthy();
  });

  it("reads again when the app comes back to the front", async () => {
    const s = await open();
    answers.staff_link_status = status({ computers: [MAC] });
    await appState("inactive");
    expect(calls("staff_link_status")).toHaveLength(1);
    await appState("active");
    expect(calls("staff_link_status")).toHaveLength(2);
    expect(s.getByTestId(`connect-claude-computer-${D1}`)).toBeTruthy();
  });
});

describe("what goes stale on the screen", () => {
  it("turns the switch off when the app goes to the background, not for a passing interruption", async () => {
    const s = await toConfirm();
    await turnOn(s);
    await appState("inactive");
    expect(s.getByTestId("connect-claude-switch").props.value).toBe(true);
    await appState("background");
    expect(s.getByTestId("connect-claude-switch").props.value).toBe(false);
    expect(disabled(s, "connect-claude-connect")).toBe(true);
  });

  it("does not restate a result after the screen was left", async () => {
    const s = await toConfirm();
    await turnOn(s);
    await press(s, "connect-claude-connect");
    expect(s.getByText(/Computer connected\./)).toBeTruthy();
    await blur();
    await focus();
    expect(s.queryByText(/Computer connected\./)).toBeNull();
  });

  it("does not restate an error after the screen was left", async () => {
    answers.staff_link_lookup = refused("too_many");
    const s = await open();
    type(s, "ABCD1234");
    await press(s, "connect-claude-continue");
    expect(s.getByText("You already have 3 computers. Disconnect one first.")).toBeTruthy();
    await blur();
    await focus();
    expect(s.queryByText("You already have 3 computers. Disconnect one first.")).toBeNull();
  });

  it("keeps the doubt about a lost approve across leaving, and never invents it mid-flight", async () => {
    const pending = deferred();
    answers.staff_link_approve = pending.promise;
    const s = await toConfirm();
    await turnOn(s);
    await press(s, "connect-claude-connect");
    await blur();
    await focus();
    expect(s.queryByText(CONFIRM_UNKNOWN)).toBeNull();
    await act(async () => pending.resolve(offline));
    await blur();
    await focus();
    expect(s.getByText(CONFIRM_UNKNOWN)).toBeTruthy();
  });

  it("keeps Started true while the confirm screen sits", async () => {
    jest.useFakeTimers();
    try {
      const s = await toConfirm();
      expect(s.getByText("Less than a minute ago")).toBeTruthy();
      await act(async () => {
        jest.advanceTimersByTime(3 * 60_000);
      });
      expect(s.getByText("3 minutes ago")).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("screen capture by error reporting", () => {
  const asked = () => mockSetScreenCaptureAllowed.mock.calls.map((c) => c[0]);

  it("is off while the screen is focused, and back on after blur", async () => {
    await open();
    expect(asked()).toEqual([false]);
    await blur();
    expect(asked()).toEqual([false, true]);
    await focus();
    expect(asked()).toEqual([false, true, false]);
  });

  it("is back on after unmount", async () => {
    const s = await open();
    s.unmount();
    expect(asked()).toEqual([false, true]);
  });
});

describe("the code never leaves the lookup", () => {
  it("is in no log line and no other RPC", async () => {
    const spies = (["log", "warn", "error", "info", "debug"] as const).map((level) => jest.spyOn(console, level));
    for (const answer of [refused("code_not_valid"), offline, ok({ ok: true, request: REQUEST })]) {
      answers.staff_link_lookup = answer;
      const s = await open();
      type(s, "WXYZ7890");
      await press(s, "connect-claude-continue");
      s.unmount();
    }
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls));
    expect(logged).not.toMatch(/WXYZ-?7890/);
    const elsewhere = mockRpc.mock.calls.filter((c) => c[0] !== "staff_link_lookup");
    expect(JSON.stringify(elsewhere)).not.toMatch(/WXYZ-?7890/);
  });

  it("no file of this feature imports analytics, error tracking, the clipboard, storage, links or the offline queue", () => {
    const root = path.resolve(__dirname, "../../../..");
    const files = [
      "app/(app)/settings/connect-claude.tsx",
      ...["components/settings/connect-claude", "lib/staff"].flatMap((dir) =>
        fs.readdirSync(path.join(root, dir)).map((f) => `${dir}/${f}`),
      ),
    ];
    expect(files.length).toBe(11);
    // The one exception, by its exact line: the screen turns capture OFF.
    const allowed = 'import { setScreenCaptureAllowed } from "@/lib/error-tracking/sentry";\n';
    for (const file of files) {
      let text = fs.readFileSync(path.join(root, file), "utf8");
      if (file === "app/(app)/settings/connect-claude.tsx") {
        expect(text.split(allowed)).toHaveLength(2);
        text = text.replace(allowed, "");
      }
      const imports = [...text.matchAll(/from\s+"([^"]+)"/g)].map((m) => m[1]).join(" ");
      expect([file, imports]).toEqual([
        file,
        expect.not.stringMatching(/analytics|error-tracking|sentry|posthog|clipboard|mutation-queue|async-storage|secure-store|linking|paste/i),
      ]);
      expect(text).not.toMatch(/console\.|useLocalSearchParams|useGlobalSearchParams/);
    }
  });
});

describe("a tapped push while this is the screen on top", () => {
  it("reads the list again, and only while the screen has focus", async () => {
    const s = await open();
    const reads = calls("staff_link_status").length;
    answers.staff_link_status = status({ computers: [MAC] });
    await act(async () => {
      expect(reloadConnectClaudeOnTop()).toBe(true);
    });
    expect(calls("staff_link_status")).toHaveLength(reads + 1);
    expect(s.getByText("Test Mac")).toBeTruthy();

    await blur();
    expect(reloadConnectClaudeOnTop()).toBe(false);
    await focus();
    await act(async () => {
      expect(reloadConnectClaudeOnTop()).toBe(true);
    });
    s.unmount();
    expect(reloadConnectClaudeOnTop()).toBe(false);
  });
});

/** Gives the page and the lines on it a place in the window, and records each scroll. */
function layout() {
  const at = { pageTop: 100, pageHeight: 600, lineTop: 200, lineHeight: 40 };
  const scrolls: { y: number; animated: boolean }[] = [];
  const view = View.prototype as unknown as Record<string, unknown>;
  const page = ScrollView.prototype as unknown as Record<string, unknown>;
  const kept = [view.measureInWindow, page.measureInWindow, page.scrollTo];
  view.measureInWindow = (cb: (...n: number[]) => void) => cb(0, at.lineTop, 300, at.lineHeight);
  page.measureInWindow = (cb: (...n: number[]) => void) => cb(0, at.pageTop, 390, at.pageHeight);
  page.scrollTo = (to: { y: number; animated: boolean }) => scrolls.push(to);
  restore.push(() => {
    [view.measureInWindow, page.measureInWindow, page.scrollTo] = kept;
  });
  return { at, scrolls };
}
const restore: (() => void)[] = [];
/** The frame in which a new line is measured. */
const frame = () => act(async () => new Promise<void>((done) => setTimeout(done, 50)));
const TOP = { y: 0, animated: false };
const scrolledTo = (s: Screen, y: number) =>
  act(async () => {
    fireEvent.scroll(s.UNSAFE_getByType(ScrollView), { nativeEvent: { contentOffset: { y } } });
  });
/** Below the page: 240 past its end, so the least that shows it is 256. */
const BELOW = 900;

describe("what is said is in sight at large text sizes", () => {
  afterEach(() => restore.splice(0).forEach((r) => r()));

  it("moves only as far as it must", () => {
    const page = { top: 100, height: 600 };
    expect(revealOffset(0, page, { top: 200, height: 40 })).toBeNull();
    expect(revealOffset(0, page, { top: 900, height: 40 })).toBe(256);
    expect(revealOffset(500, page, { top: 20, height: 40 })).toBe(404);
    expect(revealOffset(10, page, { top: 20, height: 40 })).toBe(0);
    // A line taller than the page: its first words, not its last.
    expect(revealOffset(0, page, { top: 500, height: 900 })).toBe(384);
  });

  it("starts the confirm screen, the result and the way back at the top", async () => {
    const { scrolls } = layout();
    const s = await open();
    await frame();
    scrolls.length = 0;
    type(s, "ABCD1234");
    await press(s, "connect-claude-continue");
    await frame();
    expect(scrolls).toEqual([TOP]);

    await turnOn(s);
    await press(s, "connect-claude-connect");
    await frame();
    expect(s.getByTestId("connect-claude-notice")).toBeTruthy();
    expect(scrolls).toEqual([TOP, TOP]);
  });

  it("starts at the top after Not now, which says nothing", async () => {
    const { scrolls } = layout();
    const s = await toConfirm();
    await frame();
    scrolls.length = 0;
    await press(s, "connect-claude-not-now");
    await frame();
    expect(scrolls).toEqual([TOP]);
  });

  it("starts at the top for a notice on the same view", async () => {
    const { at, scrolls } = layout();
    answers.staff_link_approve = unknown;
    const s = await toConfirm();
    await turnOn(s);
    await press(s, "connect-claude-connect");
    answers.staff_link_deny = refused("request_gone");
    await frame();
    scrolls.length = 0;
    at.lineTop = BELOW;
    await press(s, "connect-claude-not-me");
    await frame();
    expect(s.getByText(MAY_BE_CONNECTED)).toBeTruthy();
    expect(scrolls).toEqual([TOP]);
  });

  it("starts at the top, then shows the error that came with the change of view", async () => {
    const { at, scrolls } = layout();
    answers.staff_link_approve = refused("request_gone");
    const s = await toConfirm();
    await turnOn(s);
    await frame();
    scrolls.length = 0;
    at.lineTop = BELOW;
    await press(s, "connect-claude-connect");
    await frame();
    expect(s.queryByTestId("connect-claude-confirm")).toBeNull();
    expect(s.getByTestId("connect-claude-error")).toBeTruthy();
    expect(scrolls).toEqual([TOP, { y: 256, animated: true }]);
  });

  it("scrolls to a new error below the page, and above it", async () => {
    const { at, scrolls } = layout();
    answers.staff_link_approve = unknown;
    const s = await toConfirm();
    await turnOn(s);
    await frame();
    scrolls.length = 0;
    at.lineTop = BELOW;
    await press(s, "connect-claude-connect");
    await frame();
    expect(s.getByText(CONFIRM_UNKNOWN)).toBeTruthy();
    expect(scrolls).toEqual([{ y: 256, animated: true }]);

    await scrolledTo(s, 500);
    at.lineTop = 20;
    scrolls.length = 0;
    // As on a device, the line is gone while the next answer is out.
    const later = deferred();
    answers.staff_link_approve = later.promise;
    await press(s, "connect-claude-connect");
    await act(async () => later.resolve(unknown));
    await frame();
    expect(scrolls).toEqual([{ y: 404, animated: true }]);
  });

  it("leaves the page alone when the new error is in view", async () => {
    const { scrolls } = layout();
    answers.staff_link_lookup = offline;
    const s = await open();
    await frame();
    scrolls.length = 0;
    type(s, "ABCD1234");
    await press(s, "connect-claude-continue");
    await frame();
    expect(s.getByTestId("connect-claude-error")).toBeTruthy();
    expect(scrolls).toEqual([]);
  });

  it.each([
    ["a code error", "staff_link_lookup", refused("code_not_valid")],
    ["a failed status read", "staff_link_status", offline],
  ])("scrolls to %s that is out of view", async (_what, fn, answer) => {
    const { at, scrolls } = layout();
    const s = await open();
    await frame();
    scrolls.length = 0;
    at.lineTop = BELOW;
    answers[fn] = answer;
    if (fn === "staff_link_lookup") {
      type(s, "ABCD1234");
      await press(s, "connect-claude-continue");
    } else {
      await appState("active");
    }
    await frame();
    expect(scrolls).toEqual([{ y: 256, animated: true }]);
  });

  it("scrolls to the blocker that takes the code field's place", async () => {
    const { at, scrolls } = layout();
    const s = await open();
    await frame();
    scrolls.length = 0;
    at.lineTop = BELOW;
    answers.staff_link_status = status({ blocker: "linking_off" });
    await appState("active");
    await frame();
    expect(s.getByTestId("connect-claude-blocker")).toBeTruthy();
    expect(scrolls).toEqual([{ y: 256, animated: true }]);
  });

  it("scrolls to a failed disconnect's line, and a later failed read does not take it away", async () => {
    const { at, scrolls } = layout();
    jest.spyOn(Alert, "alert").mockImplementation((_t, _b, buttons) => (buttons as AlertButton[])[1].onPress?.());
    answers.staff_link_status = status({ computers: [MAC] });
    answers.staff_link_revoke = unknown;
    const s = await open();
    await frame();
    scrolls.length = 0;
    at.lineTop = BELOW;
    answers.staff_link_status = offline;
    await press(s, `connect-claude-disconnect-${D1}`);
    await frame();
    expect(s.getByText(LIST_UNKNOWN)).toBeTruthy();
    expect(s.getByTestId("connect-claude-unavailable")).toBeTruthy();
    expect(scrolls).toEqual([{ y: 256, animated: true }]);
  });

  it("a failed status read does not move the page off the result", async () => {
    const { at, scrolls } = layout();
    const s = await toConfirm();
    await turnOn(s);
    await frame();
    scrolls.length = 0;
    at.lineTop = BELOW;
    answers.staff_link_status = offline;
    await press(s, "connect-claude-connect");
    await frame();
    await appState("active");
    await frame();
    expect(s.getByTestId("connect-claude-notice")).toBeTruthy();
    expect(s.getByTestId("connect-claude-unavailable")).toBeTruthy();
    expect(scrolls).toEqual([TOP]);
  });

  it("opens a kept confirm screen at the top, whatever error it already has", async () => {
    const { at, scrolls } = layout();
    answers.staff_link_approve = unknown;
    const s = await toConfirm();
    await turnOn(s);
    await press(s, "connect-claude-connect");
    await frame();
    s.unmount();
    scrolls.length = 0;
    at.lineTop = BELOW;
    const again = await open();
    await frame();
    expect(again.getByTestId("connect-claude-error")).toBeTruthy();
    expect(textsInOrder(again).join(" ")).toContain("We could not confirm that.");
    expect(scrolls).toEqual([]);
  });
});

describe("the whole code is readable at any text size", () => {
  const font = loadFontMetrics(
    resolveFromNodeModules("@expo-google-fonts/jetbrains-mono/400Regular/JetBrainsMono_400Regular.ttf"),
  );
  const window = Dimensions.get("window");
  afterEach(() => act(() => Dimensions.set({ window })));

  it.each([320, 375, 390, 430])("fits at %i wide, up to the largest text size", (width) => {
    const field = width - 60;
    for (const fontScale of [0.823, 1, 1.353, 2, 3.119, 3.571]) {
      const size = codeFontSize(field, fontScale);
      // The field's padding and border, and `tracking-code` after every glyph.
      expect(measureLine(font, "XXXX-XXXX", size, 4)).toBeLessThanOrEqual(field - 30);
      expect(size).toBeLessThanOrEqual(Math.floor(28 * fontScale));
    }
    expect(codeFontSize(field, 1)).toBe(28);
    // Still large where the screen is narrow and the text size is not.
    expect(codeFontSize(field, 3.571)).toBeGreaterThanOrEqual(34);
  });

  it("sizes the field itself, from the width it is given", async () => {
    Dimensions.set({ window: { width: 390, height: 844, scale: 3, fontScale: 3.119 } });
    const s = await open();
    const input = () => s.getByTestId("connect-claude-code");
    expect(input().props.allowFontScaling).toBe(false);
    expect(input().props.style).toEqual(expect.objectContaining({ fontSize: codeFontSize(330, 3.119) }));
    await act(async () => {
      fireEvent(input(), "layout", { nativeEvent: { layout: { width: 250 } } });
    });
    expect(input().props.style).toEqual(expect.objectContaining({ fontSize: codeFontSize(250, 3.119) }));
  });
});

describe("after Try again reads the list", () => {
  beforeEach(() => {
    jest.spyOn(Alert, "alert").mockImplementation((_t, _b, buttons) => (buttons as AlertButton[])[1].onPress?.());
  });
  const listError = (s: Screen) => s.queryByText(LIST_UNKNOWN);
  const retry = async (s: Screen) => {
    await act(async () => {
      fireEvent.press(s.getByText("Try again"));
    });
  };

  /** A disconnect whose answer is lost, then a read that fails too. */
  async function lostOffline() {
    answers.staff_link_status = status({ computers: [MAC] });
    answers.staff_link_revoke = unknown;
    const s = await open();
    answers.staff_link_status = offline;
    await press(s, `connect-claude-disconnect-${D1}`);
    expect(listError(s)).toBeTruthy();
    return s;
  }

  it("takes away the unconfirmed disconnect line, and not before", async () => {
    const s = await lostOffline();
    await retry(s);
    expect(listError(s)).toBeTruthy();
    answers.staff_link_status = status({ computers: [MAC] });
    await retry(s);
    expect(s.queryByTestId("connect-claude-unavailable")).toBeNull();
    expect(listError(s)).toBeNull();
    expect(s.getByText("Test Mac")).toBeTruthy();
  });

  it("keeps a new disconnect's line that no Try again has answered", async () => {
    const s = await lostOffline();
    // Try again fails, then the next disconnect's own read is the one that lands.
    await retry(s);
    answers.staff_link_status = status({ computers: [MAC] });
    await press(s, `connect-claude-disconnect-${D1}`);
    expect(s.queryByTestId("connect-claude-unavailable")).toBeNull();
    expect(listError(s)).toBeTruthy();
  });

  it("keeps the line when the list was read without Try again", async () => {
    answers.staff_link_status = status({ computers: [MAC] });
    answers.staff_link_revoke = unknown;
    const s = await open();
    await press(s, `connect-claude-disconnect-${D1}`);
    await appState("active");
    expect(listError(s)).toBeTruthy();
  });

  it("keeps a definite refusal's line", async () => {
    answers.staff_link_status = status({ computers: [MAC] });
    answers.staff_link_revoke = refused("not_allowed");
    const s = await open();
    answers.staff_link_status = offline;
    await press(s, `connect-claude-disconnect-${D1}`);
    const said = "This account cannot connect a computer.";
    expect(s.getByText(said)).toBeTruthy();
    answers.staff_link_status = status({ computers: [MAC] });
    await retry(s);
    expect(s.queryByTestId("connect-claude-unavailable")).toBeNull();
    expect(s.getByText(said)).toBeTruthy();
  });

  it("never takes away the doubt about a lost approve", async () => {
    const pending = deferred();
    answers.staff_link_approve = pending.promise;
    const s = await toConfirm();
    await turnOn(s);
    await press(s, "connect-claude-connect");
    // The request expires while the answer is out: the main screen holds the doubt.
    jest.spyOn(Date, "now").mockReturnValue(Date.now() + 571_000);
    await blur();
    await focus();
    answers.staff_link_status = offline;
    await act(async () => pending.resolve(offline));
    expect(s.getByText(ELSEWHERE_UNKNOWN)).toBeTruthy();
    expect(s.getByTestId("connect-claude-unavailable")).toBeTruthy();
    answers.staff_link_status = status();
    await retry(s);
    expect(s.queryByTestId("connect-claude-unavailable")).toBeNull();
    expect(s.getByText(ELSEWHERE_UNKNOWN)).toBeTruthy();
  });
});

describe("an old, empty list", () => {
  it("has no heading with nothing under it", async () => {
    const s = await open();
    expect(s.getByText("Connected computers")).toBeTruthy();
    answers.staff_link_status = offline;
    await appState("active");
    expect(s.getByTestId("connect-claude-unavailable")).toBeTruthy();
    expect(s.queryByText("Connected computers")).toBeNull();
    expect(s.queryByText("No computers connected.")).toBeNull();
    answers.staff_link_status = status();
    await appState("active");
    expect(s.getByText("Connected computers")).toBeTruthy();
  });

  it("keeps the heading over kept computers", async () => {
    answers.staff_link_status = status({ computers: [MAC] });
    const s = await open();
    answers.staff_link_status = offline;
    await appState("active");
    expect(s.getByText("Connected computers")).toBeTruthy();
  });
});
