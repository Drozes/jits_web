import { act, fireEvent, render, renderHook } from "@testing-library/react-native";
import {
  IDLE_ARENA_STATE,
  __resetArenaStoreForTests,
  publishArenaState,
  useArenaMatchScreen,
} from "@/lib/arena/arena-store";
import { OtaUpdateBootstrap } from "@/components/updates/ota-update-bootstrap";
import { useScreenCovered } from "@/lib/layout/screen-cover";
import type { OtaUpdateState } from "@/lib/updates/use-ota-update";
import type { StoreVersionGateState } from "@/lib/updates/use-store-version-gate";
import type { StoreGate } from "@/lib/updates/store-version-policy";

let mockState: OtaUpdateState;
let mockStore: StoreVersionGateState;
jest.mock("@/lib/updates/use-ota-update", () => ({
  useOtaUpdate: () => mockState,
}));
jest.mock("@/lib/updates/use-store-version-gate", () => ({
  useStoreVersionGate: () => mockStore,
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("@/lib/theme/use-theme", () => ({
  useThemedTokens: () => ({ mutedForeground: "#999" }),
}));

function state(prompt: OtaUpdateState["prompt"]): OtaUpdateState {
  return {
    prompt,
    notice: null,
    restarting: false,
    restartError: null,
    restart: jest.fn(),
    dismiss: jest.fn(),
  };
}

function store(gate: StoreGate, message: string | null = null): StoreVersionGateState {
  return { gate, message, openStore: jest.fn(), dismissRecommended: jest.fn() };
}

function raiseChallengePrompt() {
  act(() =>
    publishArenaState({ ...IDLE_ARENA_STATE, incoming: { challengeId: "c1" } as never }),
  );
}

function MatchScreen() {
  useArenaMatchScreen();
  return null;
}

beforeEach(() => {
  __resetArenaStoreForTests();
  mockStore = store("none");
});

it("shows the banner, and hides it while the challenge prompt sheet is up", () => {
  mockState = state("banner");
  const { queryByText } = render(<OtaUpdateBootstrap suppressed={false} />);
  expect(queryByText(/Update ready/)).toBeTruthy();
  raiseChallengePrompt();
  expect(queryByText(/Update ready/)).toBeNull();
  act(() => publishArenaState(IDLE_ARENA_STATE));
  expect(queryByText(/Update ready/)).toBeTruthy();
});

it("never hides the critical modal for a challenge prompt", () => {
  mockState = state("modal");
  const { queryByText } = render(<OtaUpdateBootstrap suppressed={false} />);
  raiseChallengePrompt();
  expect(queryByText("Update ready")).toBeTruthy();
});

it("renders nothing for none", () => {
  mockState = state("none");
  const { toJSON } = render(<OtaUpdateBootstrap suppressed={false} />);
  expect(toJSON()).toBeNull();
});

it.each([
  ["the critical modal", "modal", "none", true],
  ["store required", "none", "required", true],
  ["store recommended", "none", "recommended", true],
  ["the banner", "banner", "none", false],
  ["nothing", "none", "none", false],
] as const)("says whether %s covers the screen below", (_name, prompt, gate, covers) => {
  mockState = state(prompt);
  mockStore = store(gate);
  const covered = renderHook(() => useScreenCovered());
  const { unmount } = render(<OtaUpdateBootstrap suppressed={false} />);
  expect(covered.result.current).toBe(covers);
  unmount();
  expect(covered.result.current).toBe(false);
});

describe("App Store gate", () => {
  it("store required beats the OTA critical modal, and only one shows", () => {
    mockState = state("modal");
    mockStore = store("required", "Server says update.");
    const { queryByText, getByText } = render(<OtaUpdateBootstrap suppressed={false} />);
    expect(getByText("Update required")).toBeTruthy();
    expect(getByText("Server says update.")).toBeTruthy();
    expect(queryByText("Update ready")).toBeNull();
    expect(queryByText("Restart")).toBeNull();
  });

  it("the OTA critical modal beats store recommended", () => {
    mockState = state("modal");
    mockStore = store("recommended");
    const { queryByText, getByText } = render(<OtaUpdateBootstrap suppressed={false} />);
    expect(getByText("Update ready")).toBeTruthy();
    expect(queryByText("New version available")).toBeNull();
  });

  it("store recommended beats the OTA banner, and the banner follows Later", () => {
    mockState = state("banner");
    mockStore = store("recommended");
    const { queryByText, getByText, rerender } = render(<OtaUpdateBootstrap suppressed={false} />);
    expect(getByText("New version available")).toBeTruthy();
    expect(queryByText("Update ready")).toBeNull();
    fireEvent.press(getByText("Later"));
    expect(mockStore.dismissRecommended).toHaveBeenCalledTimes(1);
    mockStore = store("none");
    rerender(<OtaUpdateBootstrap suppressed={false} />);
    expect(queryByText("New version available")).toBeNull();
    expect(getByText("Update ready")).toBeTruthy();
  });

  it("Update opens the store from both prompts", () => {
    mockState = state("none");
    mockStore = store("required");
    const req = render(<OtaUpdateBootstrap suppressed={false} />);
    fireEvent.press(req.getByText("Update"));
    expect(mockStore.openStore).toHaveBeenCalledTimes(1);
    req.unmount();

    mockStore = store("recommended");
    const rec = render(<OtaUpdateBootstrap suppressed={false} />);
    fireEvent.press(rec.getByText("Update"));
    expect(mockStore.openStore).toHaveBeenCalledTimes(1);
  });

  it("is deferred while a match screen is mounted and shows once it ends", () => {
    mockState = state("none");
    mockStore = store("required");
    const match = render(<MatchScreen />);
    const { queryByText } = render(<OtaUpdateBootstrap suppressed={false} />);
    expect(queryByText("Update required")).toBeNull();
    act(() => match.unmount());
    expect(queryByText("Update required")).toBeTruthy();
  });

  it("defers recommended mid-match too", () => {
    mockState = state("none");
    mockStore = store("recommended");
    render(<MatchScreen />);
    const { queryByText } = render(<OtaUpdateBootstrap suppressed={false} />);
    expect(queryByText("New version available")).toBeNull();
  });

  it("stays hidden behind the splash", () => {
    mockState = state("none");
    mockStore = store("required");
    const { queryByText, rerender } = render(<OtaUpdateBootstrap suppressed />);
    expect(queryByText("Update required")).toBeNull();
    rerender(<OtaUpdateBootstrap suppressed={false} />);
    expect(queryByText("Update required")).toBeTruthy();
  });

  it("recommended steps aside for the challenge prompt; required does not", () => {
    mockState = state("none");
    mockStore = store("recommended");
    const rec = render(<OtaUpdateBootstrap suppressed={false} />);
    raiseChallengePrompt();
    expect(rec.queryByText("New version available")).toBeNull();
    rec.unmount();

    mockStore = store("required");
    const req = render(<OtaUpdateBootstrap suppressed={false} />);
    expect(req.queryByText("Update required")).toBeTruthy();
  });
});
