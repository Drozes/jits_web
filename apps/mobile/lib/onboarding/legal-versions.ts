/**
 * The legal versions this bundle shows and records (S1 contract rule 1): always
 * the EN canonical `TERMS_EN.version` / `PRIVACY_EN.version`, whatever language
 * the Agreement screen displays, because the server seeds only the EN
 * versions. S5's Agreement passes these to `recordLegalAcceptance`, and the
 * onboarding guard compares a recorded acceptance against them (rule 2).
 */
import type { BundleLegalVersions } from "@jits/shared/api/onboarding";
import { PRIVACY_EN, TERMS_EN } from "@jits/shared/legal";

export const BUNDLE_LEGAL_VERSIONS: BundleLegalVersions = {
  termsVersion: TERMS_EN.version,
  privacyVersion: PRIVACY_EN.version,
};
