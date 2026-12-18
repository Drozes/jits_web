/**
 * jits-643p.8 (S9, specs/signup-gk 5.2): the invite path through the new
 * signup. The provider on the `/onboarding` stack records the invite
 * attribution once for the whole flow (as app/invite-setup.tsx does, through
 * useInviteAttribution), only once a step after Agreement passes the guard
 * (the guard decides which steps may; see onboarding-guard.test), then reads the
 * inviter's gym. It writes no gym: the only gym write is Finish on Where you
 * train, so Your game can never activate an invitee early. Where you train
 * reads the inviter's gym through useTrainInviterGym, decided once.
 *
 * Source: apps/mobile/lib/onboarding/use-invite-onboarding.ts
 */
import * as React from "react";
import { Text } from "react-native";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { PENDING_INVITE_KEY, makePendingInvite } from "@/lib/invites/pending-invite";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace, push: jest.fn() }) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
let mockUser: { id: string } | null = { id: "u1" };
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => ({ user: mockUser }) }));
const mockAttribution = jest.fn();
jest.mock("@jits/shared/api/invites", () => ({
  recordInviteAttribution: (...a: unknown[]) => mockAttribution(...a),
}));
const mockInviterGym = jest.fn();
const mockSetMyHomeGym = jest.fn();
jest.mock("@jits/shared/api/gyms", () => ({
  ...jest.requireActual("@jits/shared/api/gyms"),
  getMyInviterGym: (...a: unknown[]) => mockInviterGym(...a),
  setMyHomeGym: (...a: unknown[]) => mockSetMyHomeGym(...a),
}));

import {
  INVITER_GYM_ATTRIBUTION_CAP_MS,
  InviteOnboardingProvider,
  useInviteOnboarding,
  useTrainInviterGym,
} from "@/lib/onboarding/use-invite-onboarding";
import { INVITER_GYM_WAIT_MS } from "@/lib/profile-setup/use-invite-home-gym";

const TOKEN = "Ab3_dE-fGhIjKlMnOpQrSt";
const INVITER = {
  inviter_athlete_id: "a-sam",
  inviter_first_name: "Sam",
  gym: { id: "g-tor", name: "Toronto BJJ Academy", status: "active", city_label: "Toronto, ON, Canada" },
};

/** A step screen after Agreement: it passes the guard (marks the flow ready) on mount. */
function Step({ name }: { name: string }) {
  const flow = useInviteOnboarding();
  const markFlowReady = flow?.markFlowReady;
  React.useEffect(() => markFlowReady?.(), [markFlowReady]);
  return <Text>{name}</Text>;
}

function TrainProbe() {
  const { ready, inviter } = useTrainInviterGym();
  return <Text testID="train-probe">{ready ? (inviter?.gym.name ?? "standard") : "waiting"}</Text>;
}

async function withPending(input: { token?: string; code?: string }, gateway: "universal_link" | "code") {
  await AsyncStorage.setItem(PENDING_INVITE_KEY, JSON.stringify(makePendingInvite(input, gateway)));
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockUser = { id: "u1" };
  mockAttribution.mockResolvedValue({ ok: true, data: { ok: true, result: "attributed" } });
  mockInviterGym.mockResolvedValue({ ok: true, data: INVITER });
});

it("attributes once for the whole flow after a step passes the guard, reads the inviter gym, writes no gym", async () => {
  await withPending({ token: TOKEN }, "universal_link");
  const view = render(
    <InviteOnboardingProvider>
      <Text>loading</Text>
    </InviteOnboardingProvider>,
  );
  // Nothing before a step screen passes the guard (a run sent to the old flow never counts).
  await act(async () => {});
  expect(mockAttribution).not.toHaveBeenCalled();

  view.rerender(
    <InviteOnboardingProvider>
      <Step name="about" />
    </InviteOnboardingProvider>,
  );
  await waitFor(() => expect(mockInviterGym).toHaveBeenCalledTimes(1));
  expect(mockAttribution).toHaveBeenCalledTimes(1);
  expect(mockAttribution).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ token: TOKEN }));

  // The next steps mount and unmount under the same provider: no second attribution.
  for (const name of ["game", "train", "done"]) {
    view.rerender(
      <InviteOnboardingProvider>
        <Step key={name} name={name} />
      </InviteOnboardingProvider>,
    );
    await act(async () => {});
  }
  expect(mockAttribution).toHaveBeenCalledTimes(1);
  expect(mockInviterGym).toHaveBeenCalledTimes(1);
  expect(mockSetMyHomeGym).not.toHaveBeenCalled();
});

it("waits for a signed-in user (a session restored under a ready step attributes then)", async () => {
  await withPending({ token: TOKEN }, "universal_link");
  mockUser = null;
  const view = render(
    <InviteOnboardingProvider>
      <Step name="about" />
    </InviteOnboardingProvider>,
  );
  await act(() => new Promise<void>((r) => setTimeout(r, 30)));
  expect(mockAttribution).not.toHaveBeenCalled();
  mockUser = { id: "u1" };
  view.rerender(
    <InviteOnboardingProvider>
      <Step name="about" />
    </InviteOnboardingProvider>,
  );
  await waitFor(() => expect(mockAttribution).toHaveBeenCalledTimes(1));
});

it("a user change resets flowReady: no attribution for the next user until its own step passes the guard (jits-643p.9)", async () => {
  await withPending({ token: TOKEN }, "universal_link");
  function ReadyProbe() {
    return <Text testID="flow-ready">{useInviteOnboarding()?.flowReady ? "ready" : "not-ready"}</Text>;
  }
  const tree = (step: string) => (
    <InviteOnboardingProvider>
      <ReadyProbe />
      <Step key={step} name={step} />
    </InviteOnboardingProvider>
  );
  const view = render(tree("about"));
  await waitFor(() => expect(mockAttribution).toHaveBeenCalledTimes(1));
  expect(screen.getByTestId("flow-ready").props.children).toBe("ready");

  // Another account on the same provider, same step still mounted (its guard pass was the last user's).
  mockUser = { id: "u2" };
  view.rerender(tree("about"));
  expect(screen.getByTestId("flow-ready").props.children).toBe("not-ready");
  await act(() => new Promise<void>((r) => setTimeout(r, 30)));
  expect(mockAttribution).toHaveBeenCalledTimes(1);

  // The next user's own step passes the guard: attribution runs for them.
  view.rerender(tree("game"));
  await waitFor(() => expect(mockAttribution).toHaveBeenCalledTimes(2));
  expect(screen.getByTestId("flow-ready").props.children).toBe("ready");
});

it("sign-out resets flowReady", async () => {
  await withPending({ token: TOKEN }, "universal_link");
  function ReadyProbe() {
    return <Text testID="flow-ready">{useInviteOnboarding()?.flowReady ? "ready" : "not-ready"}</Text>;
  }
  const view = render(
    <InviteOnboardingProvider>
      <ReadyProbe />
      <Step name="about" />
    </InviteOnboardingProvider>,
  );
  await waitFor(() => expect(screen.getByTestId("flow-ready").props.children).toBe("ready"));
  mockUser = null;
  view.rerender(
    <InviteOnboardingProvider>
      <ReadyProbe />
      <Step name="about" />
    </InviteOnboardingProvider>,
  );
  expect(screen.getByTestId("flow-ready").props.children).toBe("not-ready");
});

describe("a user change resets the lookup and attribution progress (review N2)", () => {
  function StateProbe() {
    const flow = useInviteOnboarding();
    const text = flow
      ? [
          flow.flowReady ? "ready" : "not-ready",
          flow.lookupStarted ? "lookup" : "no-lookup",
          flow.attributionSettled ? "settled" : "unsettled",
          flow.home.status,
          flow.home.inviter?.gym.name ?? "none",
        ].join("|")
      : "none";
    return <Text testID="flow-state">{text}</Text>;
  }
  const tree = (step: string) => (
    <InviteOnboardingProvider>
      <StateProbe />
      <Step key={step} name={step} />
    </InviteOnboardingProvider>
  );
  const state = () => screen.getByTestId("flow-state").props.children;

  it("another account starts from scratch: no last user's lookup, settle or inviter gym", async () => {
    await withPending({ token: TOKEN }, "universal_link");
    const view = render(tree("about"));
    await waitFor(() => expect(state()).toBe("ready|lookup|settled|done|Toronto BJJ Academy"));

    mockUser = { id: "u2" };
    // u2's attribution does not answer yet: nothing of u1's may stand in for it.
    mockAttribution.mockReturnValue(new Promise(() => {}));
    view.rerender(tree("about"));
    expect(state()).toBe("not-ready|no-lookup|unsettled|pending|none");

    view.rerender(tree("game"));
    await waitFor(() => expect(mockAttribution).toHaveBeenCalledTimes(2));
    await act(() => new Promise<void>((r) => setTimeout(r, 30)));
    expect(state()).toBe("ready|no-lookup|unsettled|pending|none");
    expect(mockInviterGym).toHaveBeenCalledTimes(1);
  });

  it("the last user's lookup answering after the change is dropped; the next user's own lookup runs", async () => {
    await withPending({ token: TOKEN }, "universal_link");
    let answerU1!: (v: unknown) => void;
    mockInviterGym.mockReturnValueOnce(new Promise((r) => (answerU1 = r)));
    const view = render(tree("about"));
    await waitFor(() => expect(state()).toBe("ready|lookup|settled|pending|none"));

    mockUser = { id: "u2" };
    view.rerender(tree("about"));
    await act(async () => answerU1({ ok: true, data: INVITER }));
    expect(state()).toBe("not-ready|no-lookup|unsettled|pending|none");

    mockInviterGym.mockResolvedValueOnce({ ok: true, data: null });
    view.rerender(tree("game"));
    await waitFor(() => expect(state()).toBe("ready|lookup|settled|done|none"));
    expect(mockInviterGym).toHaveBeenCalledTimes(2);
  });

  it("the last user's attribution answering after the change starts no lookup and settles nothing for the next user", async () => {
    await withPending({ token: TOKEN }, "universal_link");
    let answerU1!: (v: unknown) => void;
    mockAttribution.mockReturnValueOnce(new Promise((r) => (answerU1 = r)));
    const view = render(tree("about"));
    await waitFor(() => expect(mockAttribution).toHaveBeenCalledTimes(1));
    expect(state()).toBe("ready|no-lookup|unsettled|pending|none");

    mockUser = { id: "u2" };
    // u2's own attribution never answers, so anything that moves is u1's.
    mockAttribution.mockReturnValue(new Promise(() => {}));
    view.rerender(tree("game"));
    await waitFor(() => expect(mockAttribution).toHaveBeenCalledTimes(2));
    expect(state()).toBe("ready|no-lookup|unsettled|pending|none");

    await act(async () => answerU1({ ok: true, data: { ok: true, result: "attributed" } }));
    await act(() => new Promise<void>((r) => setTimeout(r, 30)));
    expect(state()).toBe("ready|no-lookup|unsettled|pending|none");
    expect(mockInviterGym).not.toHaveBeenCalled();
  });

  it("sign-out resets them too", async () => {
    await withPending({ token: TOKEN }, "universal_link");
    const view = render(tree("about"));
    await waitFor(() => expect(state()).toBe("ready|lookup|settled|done|Toronto BJJ Academy"));
    mockUser = null;
    view.rerender(tree("about"));
    expect(state()).toBe("not-ready|no-lookup|unsettled|pending|none");
  });
});

it("no pending invite: no attribution and no inviter lookup (the old wizard never asks either)", async () => {
  render(
    <InviteOnboardingProvider>
      <Step name="about" />
      <TrainProbe />
    </InviteOnboardingProvider>,
  );
  await waitFor(() => expect(screen.getByTestId("train-probe").props.children).toBe("standard"));
  expect(mockAttribution).not.toHaveBeenCalled();
  expect(mockInviterGym).not.toHaveBeenCalled();
});

it("a wrong code clears the invite and goes back to code entry", async () => {
  mockAttribution.mockResolvedValue({ ok: true, data: { ok: true, result: "invalid" } });
  await withPending({ code: "K7Q4M2" }, "code");
  render(
    <InviteOnboardingProvider>
      <Step name="about" />
    </InviteOnboardingProvider>,
  );
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: "/invite-code",
      params: { msg: "That code didn't match. Check it and try again." },
    }),
  );
  expect(await AsyncStorage.getItem(PENDING_INVITE_KEY)).toBeNull();
  expect(mockInviterGym).not.toHaveBeenCalled();
});

describe("useTrainInviterGym", () => {
  it("waits for the lookup in flight, then gives the inviter's gym", async () => {
    let resolve!: (v: unknown) => void;
    mockInviterGym.mockReturnValue(new Promise((r) => (resolve = r)));
    await withPending({ token: TOKEN }, "universal_link");
    render(
      <InviteOnboardingProvider>
        <Step name="train" />
        <TrainProbe />
      </InviteOnboardingProvider>,
    );
    await waitFor(() => expect(mockInviterGym).toHaveBeenCalled());
    expect(screen.getByTestId("train-probe").props.children).toBe("waiting");
    await act(async () => resolve({ ok: true, data: INVITER }));
    expect(screen.getByTestId("train-probe").props.children).toBe("Toronto BJJ Academy");
  });

  it("a lookup slower than the wait falls back to the standard step and never swaps it later", async () => {
    jest.useFakeTimers();
    try {
      let resolve!: (v: unknown) => void;
      mockInviterGym.mockReturnValue(new Promise((r) => (resolve = r)));
      await withPending({ token: TOKEN }, "universal_link");
      render(
        <InviteOnboardingProvider>
          <Step name="train" />
          <TrainProbe />
        </InviteOnboardingProvider>,
      );
      await waitFor(() => expect(mockInviterGym).toHaveBeenCalled());
      expect(screen.getByTestId("train-probe").props.children).toBe("waiting");
      await act(async () => {
        jest.advanceTimersByTime(INVITER_GYM_WAIT_MS);
      });
      expect(screen.getByTestId("train-probe").props.children).toBe("standard");
      await act(async () => resolve({ ok: true, data: INVITER }));
      expect(screen.getByTestId("train-probe").props.children).toBe("standard");
    } finally {
      jest.useRealTimers();
    }
  });

  it("the wait starts only once the lookup has started: a slow attribution does not eat it", async () => {
    jest.useFakeTimers();
    try {
      let attribute!: (v: unknown) => void;
      mockAttribution.mockReturnValue(new Promise((r) => (attribute = r)));
      await withPending({ token: TOKEN }, "universal_link");
      render(
        <InviteOnboardingProvider>
          <Step name="train" />
          <TrainProbe />
        </InviteOnboardingProvider>,
      );
      for (let i = 0; i < 5 && !mockAttribution.mock.calls.length; i++) await act(async () => {});
      expect(mockAttribution).toHaveBeenCalledTimes(1);
      // Attribution still running past the whole wait: no lookup yet, and no timeout.
      await act(async () => {
        jest.advanceTimersByTime(INVITER_GYM_WAIT_MS + 1000);
      });
      expect(mockInviterGym).not.toHaveBeenCalled();
      expect(screen.getByTestId("train-probe").props.children).toBe("waiting");
      await act(async () => attribute({ ok: true, data: { ok: true, result: "attributed" } }));
      for (let i = 0; i < 5; i++) await act(async () => {});
      expect(mockInviterGym).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("train-probe").props.children).toBe("Toronto BJJ Academy");
    } finally {
      jest.useRealTimers();
    }
  });

  it("attribution that ends without starting the lookup (a wrong code) decides the standard step at once", async () => {
    jest.useFakeTimers();
    try {
      let attribute!: (v: unknown) => void;
      mockAttribution.mockReturnValue(new Promise((r) => (attribute = r)));
      await withPending({ code: "K7Q4M2" }, "code");
      render(
        <InviteOnboardingProvider>
          <Step name="train" />
          <TrainProbe />
        </InviteOnboardingProvider>,
      );
      for (let i = 0; i < 5 && !mockAttribution.mock.calls.length; i++) await act(async () => {});
      expect(screen.getByTestId("train-probe").props.children).toBe("waiting");
      // No timer advanced: the decision does not wait for INVITER_GYM_WAIT_MS.
      await act(async () => attribute({ ok: true, data: { ok: true, result: "invalid" } }));
      expect(screen.getByTestId("train-probe").props.children).toBe("standard");
      expect(mockInviterGym).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("a rejected attribution call decides the standard step at once", async () => {
    jest.useFakeTimers();
    try {
      let fail!: (e: unknown) => void;
      mockAttribution.mockReturnValue(new Promise((_, rej) => (fail = rej)));
      await withPending({ token: TOKEN }, "universal_link");
      render(
        <InviteOnboardingProvider>
          <Step name="train" />
          <TrainProbe />
        </InviteOnboardingProvider>,
      );
      for (let i = 0; i < 5 && !mockAttribution.mock.calls.length; i++) await act(async () => {});
      expect(screen.getByTestId("train-probe").props.children).toBe("waiting");
      // No timer advanced: a thrown call settles attribution, nothing to wait for.
      await act(async () => fail(new Error("network down")));
      expect(screen.getByTestId("train-probe").props.children).toBe("standard");
      expect(mockInviterGym).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it("attribution that never answers is capped: the standard step after INVITER_GYM_ATTRIBUTION_CAP_MS, never swapped later", async () => {
    jest.useFakeTimers();
    try {
      let attribute!: (v: unknown) => void;
      mockAttribution.mockReturnValue(new Promise((r) => (attribute = r)));
      await withPending({ token: TOKEN }, "universal_link");
      render(
        <InviteOnboardingProvider>
          <Step name="train" />
          <TrainProbe />
        </InviteOnboardingProvider>,
      );
      for (let i = 0; i < 5 && !mockAttribution.mock.calls.length; i++) await act(async () => {});
      expect(INVITER_GYM_ATTRIBUTION_CAP_MS).toBe(10_000);
      await act(async () => {
        jest.advanceTimersByTime(INVITER_GYM_ATTRIBUTION_CAP_MS - 1);
      });
      expect(screen.getByTestId("train-probe").props.children).toBe("waiting");
      await act(async () => {
        jest.advanceTimersByTime(1);
      });
      expect(screen.getByTestId("train-probe").props.children).toBe("standard");
      expect(mockInviterGym).not.toHaveBeenCalled();
      // A late attribution still starts the lookup, but the step stays decided.
      await act(async () => attribute({ ok: true, data: { ok: true, result: "attributed" } }));
      for (let i = 0; i < 5; i++) await act(async () => {});
      expect(screen.getByTestId("train-probe").props.children).toBe("standard");
    } finally {
      jest.useRealTimers();
    }
  });

  it("the cap stands down once the lookup starts: the 3 s wait runs from there, past the cap", async () => {
    jest.useFakeTimers();
    try {
      let attribute!: (v: unknown) => void;
      let resolve!: (v: unknown) => void;
      mockAttribution.mockReturnValue(new Promise((r) => (attribute = r)));
      mockInviterGym.mockReturnValue(new Promise((r) => (resolve = r)));
      await withPending({ token: TOKEN }, "universal_link");
      render(
        <InviteOnboardingProvider>
          <Step name="train" />
          <TrainProbe />
        </InviteOnboardingProvider>,
      );
      for (let i = 0; i < 5 && !mockAttribution.mock.calls.length; i++) await act(async () => {});
      // Attribution answers at 9 s; the lookup starts and its own 3 s wait runs to 12 s.
      await act(async () => {
        jest.advanceTimersByTime(9_000);
      });
      await act(async () => attribute({ ok: true, data: { ok: true, result: "attributed" } }));
      for (let i = 0; i < 5; i++) await act(async () => {});
      expect(mockInviterGym).toHaveBeenCalledTimes(1);
      await act(async () => {
        jest.advanceTimersByTime(2_000);
      });
      // Past the 10 s cap, still waiting on the lookup.
      expect(screen.getByTestId("train-probe").props.children).toBe("waiting");
      await act(async () => resolve({ ok: true, data: INVITER }));
      for (let i = 0; i < 3; i++) await act(async () => {});
      expect(screen.getByTestId("train-probe").props.children).toBe("Toronto BJJ Academy");
    } finally {
      jest.useRealTimers();
    }
  });

  it("before a step passes the guard nothing is decided and no lookup wait runs", async () => {
    jest.useFakeTimers();
    try {
      await withPending({ token: TOKEN }, "universal_link");
      const view = render(
        <InviteOnboardingProvider>
          <TrainProbe />
        </InviteOnboardingProvider>,
      );
      for (let i = 0; i < 5; i++) await act(async () => {});
      await act(async () => {
        jest.advanceTimersByTime(INVITER_GYM_WAIT_MS * 2);
      });
      expect(mockAttribution).not.toHaveBeenCalled();
      expect(screen.getByTestId("train-probe").props.children).toBe("waiting");
      view.rerender(
        <InviteOnboardingProvider>
          <Step name="train" />
          <TrainProbe />
        </InviteOnboardingProvider>,
      );
      for (let i = 0; i < 8; i++) await act(async () => {});
      expect(mockInviterGym).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("train-probe").props.children).toBe("Toronto BJJ Academy");
    } finally {
      jest.useRealTimers();
    }
  });

  it("the attribution cap counts from the flow being ready, not from Where you train's mount", async () => {
    jest.useFakeTimers();
    try {
      mockAttribution.mockReturnValue(new Promise(() => {}));
      await withPending({ token: TOKEN }, "universal_link");
      const view = render(
        <InviteOnboardingProvider>
          <TrainProbe />
        </InviteOnboardingProvider>,
      );
      for (let i = 0; i < 5; i++) await act(async () => {});
      await act(async () => {
        jest.advanceTimersByTime(INVITER_GYM_ATTRIBUTION_CAP_MS * 2);
      });
      expect(screen.getByTestId("train-probe").props.children).toBe("waiting");
      view.rerender(
        <InviteOnboardingProvider>
          <Step name="train" />
          <TrainProbe />
        </InviteOnboardingProvider>,
      );
      for (let i = 0; i < 5; i++) await act(async () => {});
      await act(async () => {
        jest.advanceTimersByTime(INVITER_GYM_ATTRIBUTION_CAP_MS - 1);
      });
      expect(screen.getByTestId("train-probe").props.children).toBe("waiting");
      await act(async () => {
        jest.advanceTimersByTime(1);
      });
      expect(screen.getByTestId("train-probe").props.children).toBe("standard");
    } finally {
      jest.useRealTimers();
    }
  });

  it("outside the onboarding stack: the standard step at once", () => {
    render(<TrainProbe />);
    expect(screen.getByTestId("train-probe").props.children).toBe("standard");
  });
});
