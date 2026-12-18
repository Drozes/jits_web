/** Copy of the signup agreement step (G·K board GK-02 / GK-03, spec section 4). */
export const CONSENT_COPY = {
  waiverLabel: "Injury waiver",
  waiver:
    "Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO\u00A0RATED from claims, including for negligence. Read ",
  terms: "I agree to the Terms of Service and Privacy Policy",
  release: "I accept the injury waiver and release (Section 5)",
  error: "Tick both boxes to continue",
  /** Read on an unticked box after a failed tap, where focus lands (no separate announcement on iOS). */
  requiredHint: "Required. Tick both boxes to continue",
  version: "We save the version you accept and the time.",
} as const;
