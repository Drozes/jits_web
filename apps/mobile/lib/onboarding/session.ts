/**
 * In-memory onboarding session state (specs/signup-gk 7.2 rule 3): You're in
 * shows only straight after the new flow activated the athlete in this app
 * session. A cold start forgets it, so an already-active athlete never sees
 * You're in again.
 *
 * S7 calls `markJustActivated()` after Finish activates the athlete (before
 * refreshing the auth athlete), and `clearJustActivated()` when You're in
 * hands off to Home or the invite claim.
 */
let justActivated = false;

export function markJustActivated(): void {
  justActivated = true;
}

export function clearJustActivated(): void {
  justActivated = false;
}

export function wasJustActivated(): boolean {
  return justActivated;
}
