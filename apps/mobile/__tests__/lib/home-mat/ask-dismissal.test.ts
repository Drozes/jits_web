/** "Not now" on the nearby ask: 14 days, per athlete, fail closed. */
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ASK_DISMISSAL_MS,
  __resetAskDismissalForTests,
  askDismissalKey,
  isAskDismissed,
  rememberAskDismissed,
} from "@/lib/home-mat/ask-dismissal";

const NOW = 1_800_000_000_000;

beforeEach(async () => {
  __resetAskDismissalForTests();
  await AsyncStorage.clear();
  jest.restoreAllMocks();
});

it("is not dismissed until Not now", async () => {
  expect(await isAskDismissed("me", NOW)).toBe(false);
});

it("lasts 14 days, for that athlete only", async () => {
  expect(ASK_DISMISSAL_MS).toBe(14 * 86_400_000);
  await rememberAskDismissed("me", NOW);
  expect(await isAskDismissed("me", NOW + ASK_DISMISSAL_MS - 1)).toBe(true);
  expect(await isAskDismissed("me", NOW + ASK_DISMISSAL_MS)).toBe(false);
  expect(await isAskDismissed("someone-else", NOW)).toBe(false);
  expect(await AsyncStorage.getItem(askDismissalKey("me"))).toBe(String(NOW));
});

it("counts an unreadable store as dismissed, and never throws on write", async () => {
  jest.spyOn(AsyncStorage, "getItem").mockRejectedValueOnce(new Error("disk"));
  expect(await isAskDismissed("me", NOW)).toBe(true);
  jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("disk"));
  await expect(rememberAskDismissed("me", NOW)).resolves.toBeUndefined();
});

it("stays dismissed in this session when the write fails", async () => {
  jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("disk"));
  await rememberAskDismissed("me", NOW);
  expect(await isAskDismissed("me", NOW + 1)).toBe(true);
  expect(await isAskDismissed("me", NOW + ASK_DISMISSAL_MS)).toBe(false);
});
