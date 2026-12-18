/**
 * Validation for the consolidated A2 signup form.
 * POUNDS IS CANONICAL: the backend stores athletes.current_weight in lbs, so
 * weight is captured in pounds (50-400 range) with no conversion.
 */

import { checkDateOfBirth, MIN_AGE, UNDERAGE_COPY } from "@jits/shared/utils";

export interface SignupFormValues {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: "M" | "F" | "";
  weight: string;
  city: string;
  gymId: string;
}

export const EMPTY_SIGNUP_VALUES: SignupFormValues = {
  email: "",
  password: "",
  firstName: "",
  lastName: "",
  dateOfBirth: "",
  gender: "",
  weight: "",
  city: "",
  gymId: "",
};

/** Signup copy for a date of birth under `MIN_AGE` (the invite path uses `UNDERAGE_COPY`). */
export const MIN_AGE_COPY = `You must be at least ${MIN_AGE} years old.`;

/**
 * `MIN_AGE` (18) or older on the UTC calendar date: the shared check that
 * mobile and the claim RPC use too, so they agree on the birthday whatever
 * the browser's time zone.
 */
export function isAtLeastMinAge(isoDate: string, today: Date = new Date()): boolean {
  if (!isoDate) return false;
  return checkDateOfBirth(isoDate, today) === "ok";
}

export function isEmailValid(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isPasswordValid(password: string): boolean {
  return password.length >= 8;
}

export function isValidWeight(weight: string): boolean {
  const n = parseFloat(weight);
  return Number.isFinite(n) && n >= 50 && n <= 400;
}

/**
 * `invite`: the invite path (016) sets free agent automatically and defers
 * city, so neither is required there, and the age copy matches contract 7.
 */
export function validateSignupForm(
  values: SignupFormValues,
  options: { invite?: boolean } = {},
): {
  valid: boolean;
  error: string | null;
} {
  if (!isEmailValid(values.email)) {
    return { valid: false, error: "Enter a valid email address." };
  }
  if (!isPasswordValid(values.password)) {
    return { valid: false, error: "Password must be at least 8 characters." };
  }
  if (!values.firstName.trim() || !values.lastName.trim()) {
    return { valid: false, error: "First and last name are required." };
  }
  if (!values.dateOfBirth || !isAtLeastMinAge(values.dateOfBirth)) {
    return {
      valid: false,
      error: options.invite ? UNDERAGE_COPY : MIN_AGE_COPY,
    };
  }
  if (values.gender !== "M" && values.gender !== "F") {
    return { valid: false, error: "Select a gender." };
  }
  if (!isValidWeight(values.weight)) {
    return { valid: false, error: "Enter a valid weight in pounds (50-400)." };
  }
  if (options.invite) return { valid: true, error: null };
  if (!values.city.trim()) {
    return { valid: false, error: "Enter your city." };
  }
  if (!values.gymId) {
    return { valid: false, error: "Select a home gym." };
  }
  return { valid: true, error: null };
}
