/**
 * About you, 2 of 4 (specs/signup-gk section 5 row 2; boards GK-04, GK-05):
 * names prefill from Google, the 18+ rule gates Continue, the Google photo
 * is preset with Change photo / Remove while Apple and email get Add photo,
 * the save writes names, display_name and date of birth (never status), and
 * Back returns to Agreement.
 *
 * Source: apps/mobile/app/onboarding/about.tsx, components/onboarding/about-fields.tsx,
 * components/onboarding/dob-chip.tsx
 */
import * as React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import DateTimePicker from "@react-native-community/datetimepicker";

let mockAuth: Record<string, unknown> = {};
jest.mock("@/lib/auth/hooks", () => ({ useAuth: () => mockAuth }));
let mockHasInvite = false;
jest.mock("@/lib/onboarding/use-onboarding-guard", () => ({
  useOnboardingGuard: () => ({ status: "ready", resolved: "about", hasInvite: mockHasInvite }),
}));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));
jest.mock("@/lib/layout/window-insets", () => ({ useWindowInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));
const mockPush = jest.fn();
const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, dismissTo: mockDismissTo, replace: jest.fn() }) }));
const mockUpdate = jest.fn();
jest.mock("@jits/shared/api/athlete-profile", () => ({ updateMyAthleteProfile: (...a: unknown[]) => mockUpdate(...a) }));
const mockPick = jest.fn();
const mockRemove = jest.fn();
let mockPhotoBusy = false;
jest.mock("@/lib/profile/use-profile-photo-upload", () => ({
  useProfilePhotoUpload: () => ({ pickAndUpload: mockPick, remove: mockRemove, busy: mockPhotoBusy }),
}));

import OnboardingAboutScreen from "@/app/onboarding/about";
import { DOB_CHIP_MAX_FONT_SCALE, dobChipTextWidth } from "@/components/onboarding/dob-chip";
import { formatDobLong } from "@/lib/onboarding/dob";
import { ONBOARDING_TITLE_MAX_FONT_SCALE } from "@/components/onboarding/onboarding-title";
import { INSET_ROW_LABEL_MAX_FONT_SCALE } from "@/components/ui/elo-system/inset-form-group";

const GOOGLE_PHOTO = "https://lh3.googleusercontent.com/a/abc=s96-c";
const refreshAthlete = jest.fn();

function signIn(athlete: Record<string, unknown>, meta: Record<string, unknown> = {}) {
  mockAuth = { user: { id: "u1", user_metadata: meta }, athlete: { id: "a1", status: "pending", ...athlete }, refreshAthlete };
}

const continueButton = () => screen.getByTestId("onboarding-about-continue");
const isDisabled = () => continueButton().props.accessibilityState?.disabled === true;

beforeEach(() => {
  jest.clearAllMocks();
  mockHasInvite = false;
  mockPhotoBusy = false;
  refreshAthlete.mockResolvedValue(true);
  mockUpdate.mockImplementation(async (_c, id, fields) => ({ ok: true, data: { id, ...fields } }));
});

it("Google: prefills the names, shows the account photo with Change photo and Remove", () => {
  signIn({ profile_photo_url: GOOGLE_PHOTO }, { given_name: "Ana", family_name: "Silva" });
  render(<OnboardingAboutScreen />);
  expect(screen.getByTestId("onboarding-about")).toBeTruthy();
  expect(screen.getByTestId("about-first-name").props.value).toBe("Ana");
  expect(screen.getByTestId("about-last-name").props.value).toBe("Silva");
  expect(screen.getByTestId("about-photo-source")).toBeTruthy();
  expect(within(screen.getByTestId("about-photo-pick")).getByText("Change photo")).toBeTruthy();
  fireEvent.press(screen.getByTestId("about-photo-remove"));
  expect(mockRemove).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId("about-photo-optional")).toBeNull();
});

it("largest text sizes: row labels cap at 2x, the DOB chip at 1.6x on one line; the title caps at 2x (jits-643p.15)", () => {
  signIn({});
  render(<OnboardingAboutScreen />);
  for (const label of ["First name", "Last name", "Date of birth"]) {
    expect(screen.getByText(label, { includeHiddenElements: true }).props.maxFontSizeMultiplier).toBe(
      INSET_ROW_LABEL_MAX_FONT_SCALE,
    );
  }
  const date = screen.getByText("Select date", { includeHiddenElements: true });
  expect(date.props.maxFontSizeMultiplier).toBe(DOB_CHIP_MAX_FONT_SCALE);
  expect(DOB_CHIP_MAX_FONT_SCALE).toBe(1.6);
  expect(date.props.numberOfLines).toBe(1);
  expect(screen.getByRole("header").props.maxFontSizeMultiplier).toBe(ONBOARDING_TITLE_MAX_FONT_SCALE);
});

it("the DOB chip text is callout size, centred, and never shrinks (iOS drew Select date at 4pt, low and left)", async () => {
  signIn({});
  render(<OnboardingAboutScreen />);
  const placeholder = screen.getByText("Select date", { includeHiddenElements: true });
  expect(placeholder.props.adjustsFontSizeToFit).toBeUndefined();
  expect(placeholder.props.minimumFontScale).toBeUndefined();
  expect(placeholder.props.className).toContain("text-callout");
  expect(placeholder.props.className).toContain("text-center");
  expect(placeholder.props.className).not.toMatch(/text-\[\d+px\]/);
  // One stable width for "Select date" and a date, sized from the system text scale.
  const minWidth = (el: { props: { style?: unknown } }) =>
    (Array.isArray(el.props.style) ? Object.assign({}, ...el.props.style.flat()) : el.props.style ?? {}).minWidth;
  expect(minWidth(placeholder)).toBeGreaterThan(0);
  fireEvent.press(screen.getByTestId("about-dob"));
  fireEvent(screen.UNSAFE_getByType(DateTimePicker), "onChange", { type: "set" }, new Date(1996, 2, 14, 12));
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  const date = await screen.findByText("Mar 14, 1996", { includeHiddenElements: true });
  expect(date.props.adjustsFontSizeToFit).toBeUndefined();
  expect(date.props.className).toContain("text-callout");
  expect(minWidth(date)).toBe(minWidth(placeholder));
});

describe("dobChipTextWidth", () => {
  it("fits 12 mono cells of callout (14pt x 0.6em) at the text scale, capped at 1.6x", () => {
    expect(dobChipTextWidth(1)).toBe(Math.ceil(12 * 14 * 0.6));
    expect(dobChipTextWidth(0.85)).toBe(Math.ceil(12 * 14 * 0.6 * 0.85));
    expect(dobChipTextWidth(1.6)).toBe(Math.ceil(12 * 14 * 0.6 * 1.6));
    expect(dobChipTextWidth(3.1)).toBe(dobChipTextWidth(1.6));
  });

  it("at the cap the chip (text + 10.5pt padding each side + 1pt edges) fits the 201pt value column of a 375pt phone", () => {
    // 375 - 2 x 16 screen padding - 2 x 1 group edge - 2 x 14 row padding - 112 label column.
    const column = 375 - 32 - 2 - 28 - 112;
    expect(dobChipTextWidth(DOB_CHIP_MAX_FONT_SCALE) + 21 + 2).toBeLessThanOrEqual(column);
  });
});

it("Apple or email (or a Google signup whose photo never arrived): initials, Add photo and the Optional line", () => {
  signIn({ profile_photo_url: null });
  render(<OnboardingAboutScreen />);
  expect(within(screen.getByTestId("about-photo-pick")).getByText("Add photo")).toBeTruthy();
  expect(screen.queryByTestId("about-photo-remove")).toBeNull();
  expect(screen.getByText("Optional. Athletes see it in the Arena and on rankings.")).toBeTruthy();
  fireEvent.press(screen.getByTestId("about-photo-pick"));
  expect(mockPick).toHaveBeenCalledTimes(1);
});

it("the initials follow the typed name", () => {
  signIn({});
  render(<OnboardingAboutScreen />);
  fireEvent.changeText(screen.getByTestId("about-first-name"), "Ana");
  fireEvent.changeText(screen.getByTestId("about-last-name"), "Moreira");
  expect(within(screen.getByTestId("about-photo-square")).getByText("AM")).toBeTruthy();
});

it("Continue waits for both names and a date of birth, never for the photo", () => {
  signIn({});
  render(<OnboardingAboutScreen />);
  expect(isDisabled()).toBe(true);
  fireEvent.changeText(screen.getByTestId("about-first-name"), "Ana");
  fireEvent.changeText(screen.getByTestId("about-last-name"), "Silva");
  expect(isDisabled()).toBe(true);
  expect(screen.getByTestId("about-age-help")).toBeTruthy();
});

it("picking a date on the iOS sheet fills the chip; Done without moving the wheels sets nothing", async () => {
  signIn({ first_name: "Ana", last_name: "Silva" });
  render(<OnboardingAboutScreen />);
  const chip = screen.getByTestId("about-dob");
  expect(chip.props.accessibilityLabel).toBe("Date of birth, not set");
  fireEvent.press(chip);
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(screen.getByTestId("about-dob").props.accessibilityLabel).toBe("Date of birth, not set");

  fireEvent.press(screen.getByTestId("about-dob"));
  fireEvent(screen.UNSAFE_getByType(DateTimePicker), "onChange", { type: "set" }, new Date(1996, 2, 14, 12));
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  await waitFor(() => expect(screen.getByTestId("about-dob").props.accessibilityLabel).toBe("Date of birth, Mar 14, 1996"));
  expect(isDisabled()).toBe(false);
});

it("a spin then Done never silently saves an empty value or the cutoff: Done saves what the label shows (jits-643p.12, .19)", () => {
  signIn({ first_name: "Ana", last_name: "Silva" });
  const { unmount } = render(<OnboardingAboutScreen />);
  // First open, a fling still coasting (nothing reported): the label reads
  // Select date, and Done closes with the chip still unset (never the cutoff).
  fireEvent.press(screen.getByTestId("about-dob"));
  expect(screen.getByTestId("dob-sheet-label").props.children).toBe("Select date");
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(screen.queryByTestId("dob-sheet-done")).toBeNull();
  expect(screen.getByTestId("about-dob").props.accessibilityLabel).toBe("Date of birth, not set");

  // A wheel came to rest on 2006, then a second fling is still coasting: Done saves 2006, the label's date.
  fireEvent.press(screen.getByTestId("about-dob"));
  fireEvent(screen.UNSAFE_getByType(DateTimePicker), "onChange", { type: "set" }, new Date(2006, 11, 19, 12));
  expect(screen.getByTestId("dob-sheet-label").props.children).toBe(formatDobLong(new Date(2006, 11, 19, 12)));
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(screen.getByTestId("about-dob").props.accessibilityLabel).toBe("Date of birth, Dec 19, 2006");
  unmount();

  // A later open: Done mid-spin with nothing reported keeps the held date.
  signIn({ first_name: "Ana", last_name: "Silva", date_of_birth: "1957-02-19" });
  render(<OnboardingAboutScreen />);
  fireEvent.press(screen.getByTestId("about-dob"));
  expect(screen.getByTestId("dob-sheet-label").props.children).toBe(formatDobLong(new Date(1957, 1, 19, 12)));
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(screen.getByTestId("about-dob").props.accessibilityLabel).toBe("Date of birth, Feb 19, 1957");
});

it("reopening after a commit shows the committed date on the label and the wheels", () => {
  signIn({ first_name: "Ana", last_name: "Silva" });
  render(<OnboardingAboutScreen />);
  fireEvent.press(screen.getByTestId("about-dob"));
  fireEvent(screen.UNSAFE_getByType(DateTimePicker), "onChange", { type: "set" }, new Date(1994, 2, 14, 12));
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  fireEvent.press(screen.getByTestId("about-dob"));
  expect(screen.getByTestId("dob-sheet-label").props.children).toBe(formatDobLong(new Date(1994, 2, 14, 12)));
  expect(screen.UNSAFE_getByType(DateTimePicker).props.value).toEqual(new Date(1994, 2, 14, 12));
});

it("a stored date past the 18-year cutoff (clamped) opens like a first open: Done untouched saves nothing, a reported date saves", () => {
  // An under-18 date saved before the cutoff rule: the wheels open on the
  // cutoff, which is never kept untouched.
  signIn({ first_name: "Ana", last_name: "Silva", date_of_birth: "2015-06-01" });
  render(<OnboardingAboutScreen />);
  fireEvent.press(screen.getByTestId("about-dob"));
  expect(screen.getByTestId("dob-sheet-label").props.children).toBe("Select date");
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(screen.getByTestId("about-dob").props.accessibilityLabel).toBe("Date of birth, Jun 1, 2015");

  fireEvent.press(screen.getByTestId("about-dob"));
  fireEvent(screen.UNSAFE_getByType(DateTimePicker), "onChange", { type: "set" }, new Date(1990, 0, 5, 12));
  fireEvent.press(screen.getByTestId("dob-sheet-done"));
  expect(screen.getByTestId("about-dob").props.accessibilityLabel).toBe("Date of birth, Jan 5, 1990");
});

it("a stored date under 18 shows the age error and blocks Continue", () => {
  signIn({ first_name: "Ana", last_name: "Silva", date_of_birth: "2010-01-01" });
  render(<OnboardingAboutScreen />);
  expect(screen.getByTestId("about-age-error")).toBeTruthy();
  expect(isDisabled()).toBe(true);
});

it("Continue saves names, display_name and date of birth (no status), refreshes auth, then goes to Your game", async () => {
  signIn({ first_name: " Ana ", last_name: "Silva", date_of_birth: "1996-03-14" });
  render(<OnboardingAboutScreen />);
  fireEvent.press(continueButton());
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/onboarding/game"));
  expect(mockUpdate).toHaveBeenCalledWith({}, "a1", {
    first_name: "Ana",
    last_name: "Silva",
    display_name: "Ana Silva",
    date_of_birth: "1996-03-14",
  });
  expect(mockUpdate.mock.calls[0][2]).not.toHaveProperty("status");
  expect(refreshAthlete).toHaveBeenCalledWith(expect.objectContaining({ id: "a1", display_name: "Ana Silva" }));
  expect(refreshAthlete.mock.invocationCallOrder[0]).toBeLessThan(mockPush.mock.invocationCallOrder[0]);
});

it("a failed save shows the inline error and stays on the step", async () => {
  mockUpdate.mockResolvedValue({ ok: false, error: { code: "UNKNOWN", message: "x" } });
  signIn({ first_name: "Ana", last_name: "Silva", date_of_birth: "1996-03-14" });
  render(<OnboardingAboutScreen />);
  fireEvent.press(continueButton());
  expect(await screen.findByText("Couldn't save. Check your connection and try again.")).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
});

it("Back returns to Agreement", () => {
  signIn({});
  render(<OnboardingAboutScreen />);
  expect(screen.getByText("2 of 4")).toBeTruthy();
  fireEvent.press(screen.getByTestId("onboarding-about-step-bar-back"));
  expect(mockDismissTo).toHaveBeenCalledWith("/onboarding/agreement");
});

it("no field autofocuses", () => {
  signIn({});
  render(<OnboardingAboutScreen />);
  expect(screen.getByTestId("about-first-name").props.autoFocus).toBeFalsy();
  expect(screen.getByTestId("about-last-name").props.autoFocus).toBeFalsy();
});

describe("invite banner (jits-643p.8 S9, spec 5.2)", () => {
  it("with a pending invite, shows the challenge banner", () => {
    mockHasInvite = true;
    render(<OnboardingAboutScreen />);
    expect(screen.getByTestId("invite-banner").props.accessibilityLabel).toBe("Your training partner challenged you. Create your account to accept.");
    expect(screen.getByText("Your training partner challenged you.")).toBeTruthy();
  });

  it("without one, no banner", () => {
    render(<OnboardingAboutScreen />);
    expect(screen.queryByTestId("invite-banner")).toBeNull();
  });
});
